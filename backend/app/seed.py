from __future__ import annotations

import shutil
from pathlib import Path

from sqlalchemy import select
from sqlalchemy.orm import Session

from .analysis import analyze_motion
from .auth import hash_password
from .bvh_parser import parse_bvh
from .config import settings
from .csv_parser import parse_csv
from .models import AnalysisResult, DataPoint, MotionFile, Project, User


def seed_database(db: Session) -> None:
    admin = db.scalar(select(User).where(User.email == "admin@motionlab.cn"))
    if admin is None:
        salt, password_hash = hash_password("123456")
        admin = User(
            username="admin",
            email="admin@motionlab.cn",
            password_hash=password_hash,
            salt=salt,
            role="admin",
        )
        db.add(admin)
        db.commit()
        db.refresh(admin)

    project = db.scalar(select(Project).where(Project.user_id == admin.id))
    if project is None:
        project = Project(
            user_id=admin.id,
            name="示例动作分析项目",
            description="系统初始化时自动生成的示例项目，包含 CSV 与 BVH 两种数据。",
        )
        db.add(project)
        db.commit()
        db.refresh(project)

    uploads_dir = Path(settings.upload_dir)
    uploads_dir.mkdir(parents=True, exist_ok=True)
    seed_dir = Path(__file__).resolve().parent.parent / "seed_data"

    for source_name in ("sample_walk.csv", "sample_walk.bvh"):
        existing_file = db.scalar(
            select(MotionFile).where(
                MotionFile.project_id == project.id,
                MotionFile.original_name == source_name,
            )
        )
        if existing_file is not None:
            continue
        source_path = seed_dir / source_name
        if not source_path.exists():
            continue
        target_path = uploads_dir / source_name
        shutil.copyfile(source_path, target_path)
        try:
            parsed = parse_csv(target_path) if source_name.endswith(".csv") else parse_bvh(target_path)
        except ValueError as exc:
            raise ValueError(f"示例文件 {source_name} 解析失败：{exc}") from exc
        motion_file = MotionFile(
            project_id=project.id,
            filename=source_name,
            original_name=source_name,
            file_type="csv" if source_name.endswith(".csv") else "bvh",
            status="已解析",
            storage_path=str(target_path),
            summary=parsed.summary,
        )
        db.add(motion_file)
        db.commit()
        db.refresh(motion_file)

        db.add_all(
            [
                DataPoint(
                    file_id=motion_file.id,
                    frame_number=item["frame_number"],
                    joint_name=item["joint_name"],
                    x=item["x"],
                    y=item["y"],
                    z=item["z"],
                    timestamp=item["timestamp"],
                )
                for item in parsed.points
            ]
        )
        analysis = analyze_motion(parsed.points, parsed.summary.get("帧时间"))
        db.add(AnalysisResult(file_id=motion_file.id, analysis_type="基础规则分析", result_data=analysis))
        db.commit()

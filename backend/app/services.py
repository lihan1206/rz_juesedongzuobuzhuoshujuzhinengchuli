from __future__ import annotations

import shutil
import uuid
from pathlib import Path

from fastapi import UploadFile
from sqlalchemy import select
from sqlalchemy.orm import Session

from .analysis import analyze_motion
from .bvh_parser import parse_bvh
from .config import settings
from .csv_parser import parse_csv
from .models import AnalysisResult, DataPoint, MotionFile


def _ensure_upload_dir() -> Path:
    upload_dir = Path(settings.upload_dir)
    upload_dir.mkdir(parents=True, exist_ok=True)
    return upload_dir


def save_upload_file(upload_file: UploadFile) -> Path:
    upload_dir = _ensure_upload_dir()
    suffix = Path(upload_file.filename or "").suffix.lower()
    target_name = f"{uuid.uuid4().hex}{suffix}"
    target_path = upload_dir / target_name
    with target_path.open("wb") as target:
        shutil.copyfileobj(upload_file.file, target)
    return target_path


def parse_motion_file(file_path: Path):
    suffix = file_path.suffix.lower()
    if suffix == ".csv":
        return parse_csv(file_path)
    if suffix == ".bvh":
        return parse_bvh(file_path)
    raise ValueError("仅支持 CSV 和 BVH 文件")


def ingest_motion_file(db: Session, project_id: int, upload_file: UploadFile) -> MotionFile:
    if not upload_file.filename:
        raise ValueError("文件名不能为空")
    file_path = save_upload_file(upload_file)
    parsed = parse_motion_file(file_path)
    motion_file = MotionFile(
        project_id=project_id,
        filename=file_path.name,
        original_name=upload_file.filename,
        file_type=parsed.format_name,
        status="已解析",
        storage_path=str(file_path),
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
    db.refresh(motion_file)
    return motion_file


def get_latest_analysis(db: Session, file_id: int) -> dict | None:
    analysis = db.scalar(
        select(AnalysisResult).where(AnalysisResult.file_id == file_id).order_by(AnalysisResult.created_at.desc())
    )
    return analysis.result_data if analysis else None


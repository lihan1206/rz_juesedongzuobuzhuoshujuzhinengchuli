from __future__ import annotations

from pathlib import Path

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from fastapi.responses import HTMLResponse
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .analysis import analyze_motion
from .auth import create_access_token, get_current_user, hash_password, verify_password
from .database import get_db
from .models import AnalysisResult, DataPoint, MotionFile, Project, User
from .report import build_report_html
from .schemas import (
    AnalysisOut,
    DashboardOut,
    FileOut,
    FilePreviewResponse,
    ProjectCreate,
    ProjectOut,
    ProjectUpdate,
    TokenResponse,
    UserCreate,
    UserLogin,
    UserOut,
)
from .services import get_latest_analysis, ingest_motion_file


router = APIRouter(prefix="/api")


def _project_belongs_to_user(user: User, project: Project) -> bool:
    return user.role == "admin" or project.user_id == user.id


def _file_belongs_to_user(user: User, motion_file: MotionFile) -> bool:
    return user.role == "admin" or motion_file.project.user_id == user.id


@router.get("/health")
def health():
    return {"message": "服务运行正常"}


@router.post("/auth/register", response_model=TokenResponse)
def register(user_in: UserCreate, db: Session = Depends(get_db)):
    if db.scalar(select(User).where((User.email == user_in.email) | (User.username == user_in.username))):
        raise HTTPException(status_code=400, detail="用户名或邮箱已存在")
    salt, password_hash = hash_password(user_in.password)
    user = User(
        username=user_in.username,
        email=user_in.email,
        password_hash=password_hash,
        salt=salt,
        role="user",
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return {"access_token": create_access_token(user), "user": user}


@router.post("/auth/login", response_model=TokenResponse)
def login(login_in: UserLogin, db: Session = Depends(get_db)):
    user = db.scalar(select(User).where((User.email == login_in.account) | (User.username == login_in.account)))
    if user is None or not verify_password(login_in.password, user.salt, user.password_hash):
        raise HTTPException(status_code=401, detail="账号或密码错误")
    return {"access_token": create_access_token(user), "user": user}


@router.get("/auth/me", response_model=UserOut)
def me(current_user: User = Depends(get_current_user)):
    return current_user


@router.get("/dashboard", response_model=DashboardOut)
def dashboard(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    project_query = select(Project).order_by(Project.created_at.desc())
    file_query = select(MotionFile).order_by(MotionFile.upload_time.desc())
    user_count_query = select(func.count(User.id))
    project_count_query = select(func.count(Project.id))
    file_count_query = select(func.count(MotionFile.id))
    analysis_count_query = select(func.count(AnalysisResult.id))
    if current_user.role != "admin":
        project_query = project_query.where(Project.user_id == current_user.id)
        file_query = file_query.join(Project).where(Project.user_id == current_user.id)
        user_count_query = select(func.count(User.id)).where(User.id == current_user.id)
        project_count_query = project_count_query.where(Project.user_id == current_user.id)
        file_count_query = file_count_query.join(Project).where(Project.user_id == current_user.id)
        analysis_count_query = analysis_count_query.join(MotionFile).join(Project).where(Project.user_id == current_user.id)
    recent_projects = db.scalars(project_query.limit(5)).all()
    recent_files = db.scalars(file_query.limit(5)).all()
    return {
        "user_count": db.scalar(user_count_query) or 0,
        "project_count": db.scalar(project_count_query) or 0,
        "file_count": db.scalar(file_count_query) or 0,
        "analysis_count": db.scalar(analysis_count_query) or 0,
        "recent_projects": recent_projects,
        "recent_files": recent_files,
    }


@router.get("/projects", response_model=list[ProjectOut])
def list_projects(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    query = select(Project).order_by(Project.created_at.desc())
    if current_user.role != "admin":
        query = query.where(Project.user_id == current_user.id)
    return db.scalars(query).all()


@router.post("/projects", response_model=ProjectOut)
def create_project(project_in: ProjectCreate, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    project = Project(user_id=current_user.id, name=project_in.name, description=project_in.description)
    db.add(project)
    db.commit()
    db.refresh(project)
    return project


@router.patch("/projects/{project_id}", response_model=ProjectOut)
def update_project(project_id: int, project_in: ProjectUpdate, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    project = db.get(Project, project_id)
    if project is None or not _project_belongs_to_user(current_user, project):
        raise HTTPException(status_code=404, detail="项目不存在")
    project.name = project_in.name
    project.description = project_in.description
    db.commit()
    db.refresh(project)
    return project


@router.delete("/projects/{project_id}")
def delete_project(project_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    project = db.get(Project, project_id)
    if project is None or not _project_belongs_to_user(current_user, project):
        raise HTTPException(status_code=404, detail="项目不存在")
    db.delete(project)
    db.commit()
    return {"message": "项目已删除"}


@router.get("/projects/{project_id}/files", response_model=list[FileOut])
def list_files(project_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    project = db.get(Project, project_id)
    if project is None or not _project_belongs_to_user(current_user, project):
        raise HTTPException(status_code=404, detail="项目不存在")
    query = select(MotionFile).where(MotionFile.project_id == project_id).order_by(MotionFile.upload_time.desc())
    return db.scalars(query).all()


@router.post("/projects/{project_id}/files", response_model=FileOut)
def upload_file(
    project_id: int,
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    project = db.get(Project, project_id)
    if project is None or not _project_belongs_to_user(current_user, project):
        raise HTTPException(status_code=404, detail="项目不存在")
    suffix = Path(file.filename or "").suffix.lower()
    if suffix not in {".csv", ".bvh"}:
        raise HTTPException(status_code=400, detail="只支持 CSV 和 BVH 文件")
    try:
        motion_file = ingest_motion_file(db, project_id, file)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return motion_file


@router.get("/files/{file_id}/preview", response_model=FilePreviewResponse)
def preview_file(file_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    motion_file = db.get(MotionFile, file_id)
    if motion_file is None or not _file_belongs_to_user(current_user, motion_file):
        raise HTTPException(status_code=404, detail="文件不存在")
    points = db.scalars(select(DataPoint).where(DataPoint.file_id == file_id).order_by(DataPoint.frame_number.asc())).all()
    analysis_items = db.scalars(select(AnalysisResult).where(AnalysisResult.file_id == file_id).order_by(AnalysisResult.created_at.desc())).all()
    joints = sorted({item.joint_name for item in points})
    frames = sorted({item.frame_number for item in points})
    metrics = {
        "总点数": len(points),
        "关节数量": len(joints),
        "总帧数": len(frames),
        "文件类型": motion_file.file_type.upper(),
    }
    if motion_file.file_type == "csv":
        summary_text = "CSV 文件已完成解析，系统已提取时间序列和关节坐标。"
    else:
        summary_text = "BVH 文件已完成解析，系统已提取层级骨架和动作帧。"
    return {
        "file": motion_file,
        "joints": joints,
        "frames": frames,
        "points": points,
        "analysis": analysis_items,
        "metrics": metrics,
        "summary_text": summary_text,
    }


@router.post("/files/{file_id}/analysis", response_model=AnalysisOut)
def run_analysis(file_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    motion_file = db.get(MotionFile, file_id)
    if motion_file is None or not _file_belongs_to_user(current_user, motion_file):
        raise HTTPException(status_code=404, detail="文件不存在")
    points = db.scalars(select(DataPoint).where(DataPoint.file_id == file_id).order_by(DataPoint.frame_number.asc())).all()
    parsed_points = [
        {
            "frame_number": point.frame_number,
            "joint_name": point.joint_name,
            "x": point.x,
            "y": point.y,
            "z": point.z,
            "timestamp": point.timestamp,
        }
        for point in points
    ]
    analysis = analyze_motion(parsed_points, motion_file.summary.get("帧时间"))
    analysis_row = AnalysisResult(file_id=file_id, analysis_type="基础规则分析", result_data=analysis)
    db.add(analysis_row)
    db.commit()
    db.refresh(analysis_row)
    return analysis_row


@router.get("/files/{file_id}/analysis/history", response_model=list[AnalysisOut])
def list_analysis(file_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    motion_file = db.get(MotionFile, file_id)
    if motion_file is None or not _file_belongs_to_user(current_user, motion_file):
        raise HTTPException(status_code=404, detail="文件不存在")
    query = select(AnalysisResult).where(AnalysisResult.file_id == file_id).order_by(AnalysisResult.created_at.desc())
    return db.scalars(query).all()


@router.get("/files/{file_id}/report", response_class=HTMLResponse)
def report(file_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    motion_file = db.get(MotionFile, file_id)
    if motion_file is None or not _file_belongs_to_user(current_user, motion_file):
        raise HTTPException(status_code=404, detail="文件不存在")
    points = db.scalars(select(DataPoint).where(DataPoint.file_id == file_id).order_by(DataPoint.frame_number.asc())).all()
    analysis = get_latest_analysis(db, file_id)
    if analysis is None:
        analysis = analyze_motion(
            [
                {
                    "frame_number": point.frame_number,
                    "joint_name": point.joint_name,
                    "x": point.x,
                    "y": point.y,
                    "z": point.z,
                    "timestamp": point.timestamp,
                }
                for point in points
            ],
            motion_file.summary.get("帧时间"),
        )
    html = build_report_html(motion_file.original_name, motion_file.summary, analysis)
    return HTMLResponse(content=html)


@router.delete("/files/{file_id}")
def delete_file(file_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    motion_file = db.get(MotionFile, file_id)
    if motion_file is None or not _file_belongs_to_user(current_user, motion_file):
        raise HTTPException(status_code=404, detail="文件不存在")
    path = Path(motion_file.storage_path)
    db.delete(motion_file)
    db.commit()
    if path.exists():
        path.unlink(missing_ok=True)
    return {"message": "文件已删除"}

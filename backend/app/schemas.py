from __future__ import annotations

from datetime import datetime
from pydantic import BaseModel, Field


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: "UserOut"


class UserCreate(BaseModel):
    username: str = Field(min_length=2, max_length=64)
    email: str = Field(pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
    password: str = Field(min_length=6, max_length=128)


class UserLogin(BaseModel):
    account: str
    password: str


class UserOut(BaseModel):
    id: int
    username: str
    email: str
    role: str
    created_at: datetime

    model_config = {"from_attributes": True}


class ProjectCreate(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    description: str = Field(default="", max_length=1000)


class ProjectUpdate(ProjectCreate):
    pass


class ProjectOut(ProjectCreate):
    id: int
    user_id: int
    created_at: datetime

    model_config = {"from_attributes": True}


class FileOut(BaseModel):
    id: int
    project_id: int
    filename: str
    original_name: str
    file_type: str
    status: str
    summary: dict
    upload_time: datetime

    model_config = {"from_attributes": True}


class DataPointOut(BaseModel):
    frame_number: int
    joint_name: str
    x: float
    y: float
    z: float
    timestamp: float | None

    model_config = {"from_attributes": True}


class AnalysisOut(BaseModel):
    id: int
    file_id: int
    analysis_type: str
    result_data: dict
    created_at: datetime

    model_config = {"from_attributes": True}


class FilePreviewResponse(BaseModel):
    file: FileOut
    joints: list[str]
    frames: list[int]
    points: list[DataPointOut]
    analysis: list[AnalysisOut]
    metrics: dict
    summary_text: str


class DashboardOut(BaseModel):
    user_count: int
    project_count: int
    file_count: int
    analysis_count: int
    recent_projects: list[ProjectOut]
    recent_files: list[FileOut]


TokenResponse.model_rebuild()

from datetime import datetime
from typing import Optional

from pydantic import BaseModel, ConfigDict, Field


class ProgressCreate(BaseModel):
    video_id: int
    completed: Optional[bool] = False
    watched_time: Optional[int] = Field(default=0, ge=0)


class ProgressUpdate(BaseModel):
    completed: Optional[bool] = None
    watched_time: Optional[int] = Field(default=None, ge=0)


class ProgressResponse(BaseModel):
    id: int
    user_id: int
    video_id: int
    completed: bool
    watched_time: int
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


class ProgressWithVideo(ProgressResponse):
    video_title: Optional[str] = None
    course_id: Optional[int] = None
    video_duration: Optional[int] = None


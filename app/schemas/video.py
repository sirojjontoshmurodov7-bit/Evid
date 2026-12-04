from typing import Optional

from pydantic import BaseModel, ConfigDict, Field


class VideoBase(BaseModel):
    title: str = Field(min_length=3, max_length=160)
    description: Optional[str] = None
    video_url: str = Field(min_length=4, max_length=500)
    duration: Optional[int] = Field(default=None, ge=0, le=86400)
    position: int = Field(default=1, ge=1, le=5000)
    is_preview: bool = False


class VideoCreate(VideoBase):
    course_id: int


class VideoUpdate(BaseModel):
    title: Optional[str] = None
    description: Optional[str] = None
    video_url: Optional[str] = None
    duration: Optional[int] = None
    position: Optional[int] = None
    is_preview: Optional[bool] = None


class VideoResponse(VideoBase):
    id: int
    course_id: int

    model_config = ConfigDict(from_attributes=True)

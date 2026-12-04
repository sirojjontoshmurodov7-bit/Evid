from datetime import datetime
from typing import Optional

from pydantic import BaseModel, ConfigDict, Field

from app.schemas.video import VideoResponse


class CourseBase(BaseModel):
    title: str = Field(min_length=3, max_length=120)
    category: str = Field(min_length=2, max_length=80)
    short_description: str = Field(min_length=10, max_length=240)
    description: Optional[str] = None
    instructor_name: str = Field(default="EViD Academy", min_length=2, max_length=120)
    level: str = Field(default="Beginner", min_length=2, max_length=40)
    accent_color: str = Field(default="#0f766e", min_length=4, max_length=16)
    estimated_hours: int = Field(default=1, ge=1, le=500)
    enrollment_count: int = Field(default=0, ge=0)


class CourseCreate(CourseBase):
    slug: Optional[str] = None


class CourseUpdate(BaseModel):
    title: Optional[str] = None
    category: Optional[str] = None
    short_description: Optional[str] = None
    description: Optional[str] = None
    instructor_name: Optional[str] = None
    level: Optional[str] = None
    accent_color: Optional[str] = None
    estimated_hours: Optional[int] = Field(default=None, ge=1, le=500)
    enrollment_count: Optional[int] = Field(default=None, ge=0)


class CourseSummary(BaseModel):
    id: int
    slug: str
    title: str
    category: str
    short_description: str
    description: Optional[str] = None
    instructor_name: str
    level: str
    accent_color: str
    estimated_hours: int
    enrollment_count: int
    video_count: int
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class CourseDetail(CourseSummary):
    videos: list[VideoResponse] = Field(default_factory=list)

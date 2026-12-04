from sqlalchemy import Boolean, Column, Integer, String, ForeignKey, Text
from sqlalchemy.orm import relationship
from app.database import Base


class Video(Base):
    __tablename__ = "videos"

    id = Column(Integer, primary_key=True, index=True)
    course_id = Column(Integer, ForeignKey("courses.id"), nullable=False)
    position = Column(Integer, nullable=False, default=1)
    title = Column(String, nullable=False)
    description = Column(Text, nullable=True)
    video_url = Column(String, nullable=False)
    duration = Column(Integer, nullable=True)  # seconds
    is_preview = Column(Boolean, nullable=False, default=False)

    course = relationship("Course", back_populates="videos")
    progress = relationship("Progress", back_populates="video", cascade="all, delete-orphan")

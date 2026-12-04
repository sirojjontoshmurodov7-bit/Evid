from sqlalchemy import Column, Integer, String, DateTime, Text
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func
from app.database import Base


class Course(Base):
    __tablename__ = "courses"

    id = Column(Integer, primary_key=True, index=True)
    slug = Column(String, unique=True, index=True, nullable=False)
    title = Column(String, nullable=False)
    category = Column(String, nullable=False)
    short_description = Column(String, nullable=False)
    description = Column(Text, nullable=True)
    instructor_name = Column(String, nullable=False, default="EViD Academy")
    level = Column(String, nullable=False, default="Beginner")
    accent_color = Column(String, nullable=False, default="#0f766e")
    estimated_hours = Column(Integer, nullable=False, default=1)
    enrollment_count = Column(Integer, nullable=False, default=0)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    videos = relationship(
        "Video",
        back_populates="course",
        cascade="all, delete-orphan",
        order_by="Video.position",
    )

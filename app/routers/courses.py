from typing import List

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session, selectinload

from app.database import get_db
from app.models.course import Course
from app.schemas.course import CourseDetail, CourseSummary
from app.schemas.video import VideoResponse


router = APIRouter(prefix="/api/courses", tags=["Courses"])


def _serialize_course_summary(course: Course) -> CourseSummary:
    return CourseSummary(
        id=course.id,
        slug=course.slug,
        title=course.title,
        category=course.category,
        short_description=course.short_description,
        description=course.description,
        instructor_name=course.instructor_name,
        level=course.level,
        accent_color=course.accent_color,
        estimated_hours=course.estimated_hours,
        enrollment_count=course.enrollment_count,
        video_count=len(course.videos),
        created_at=course.created_at,
    )


def _serialize_course_detail(course: Course) -> CourseDetail:
    summary = _serialize_course_summary(course)
    return CourseDetail(
        **summary.model_dump(),
        videos=[VideoResponse.model_validate(video) for video in course.videos],
    )


@router.get("/", response_model=List[CourseSummary])
def list_courses(
    skip: int = 0,
    limit: int = 50,
    db: Session = Depends(get_db),
):
    courses = (
        db.query(Course)
        .options(selectinload(Course.videos))
        .order_by(Course.category.asc(), Course.title.asc())
        .offset(skip)
        .limit(limit)
        .all()
    )
    return [_serialize_course_summary(course) for course in courses]


@router.get("/{course_id}", response_model=CourseDetail)
def get_course(course_id: int, db: Session = Depends(get_db)):
    course = (
        db.query(Course)
        .options(selectinload(Course.videos))
        .filter(Course.id == course_id)
        .first()
    )
    if not course:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Course not found")
    return _serialize_course_detail(course)

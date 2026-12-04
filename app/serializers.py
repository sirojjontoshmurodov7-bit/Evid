"""Turn ORM objects into API payloads, hiding locked lesson links."""

from app.models.course import Course
from app.models.video import Video
from app.schemas.course import CourseDetail, CourseSummary
from app.schemas.video import VideoResponse


def serialize_video(video: Video, can_watch_all: bool) -> VideoResponse:
    """Preview lessons are open to everyone; the rest only to logged-in users."""
    unlocked = can_watch_all or bool(video.is_preview)
    return VideoResponse(
        id=video.id,
        course_id=video.course_id,
        position=video.position,
        title=video.title,
        description=video.description,
        video_url=video.video_url if unlocked else None,
        duration=video.duration,
        is_preview=bool(video.is_preview),
        locked=not unlocked,
    )


def serialize_course_summary(course: Course) -> CourseSummary:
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


def serialize_course_detail(course: Course, can_watch_all: bool) -> CourseDetail:
    return CourseDetail(
        **serialize_course_summary(course).model_dump(),
        videos=[serialize_video(video, can_watch_all) for video in course.videos],
    )

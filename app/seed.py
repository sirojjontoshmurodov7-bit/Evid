from copy import deepcopy

from sqlalchemy.orm import Session

from app.auth.security import hash_password
from app.models.course import Course
from app.models.progress import Progress
from app.models.user import User, UserRole
from app.models.video import Video


DEMO_COURSES = [
    {
        "title": "Matematika Foundation",
        "slug": "matematika-foundation",
        "category": "Matematika",
        "short_description": "Algebra, tenglamalar va mantiqiy masalalarni tizimli ravishda o'rganing.",
        "description": "Bu kurs boshlang'ich va o'rta darajadagi o'quvchilar uchun mo'ljallangan. Har bir dars ketma-ket qurilgan bo'lib, formulani yodlashdan ko'ra uni tushunishga urg'u beradi.",
        "instructor_name": "Dilshod Ustoz",
        "level": "Boshlang'ich",
        "accent_color": "#0f766e",
        "estimated_hours": 14,
        "enrollment_count": 1260,
        "videos": [
            {
                "title": "Algebra asoslari",
                "description": "Sonlar, ifodalar va oddiy algebraik yozuvlarni tushuntiramiz.",
                "video_url": "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4",
                "duration": 596,
                "position": 1,
                "is_preview": True,
            },
            {
                "title": "Tenglamalarni yechish",
                "description": "Bir noma'lumli tenglamalarni bosqichma-bosqich yechamiz.",
                "video_url": "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ElephantsDream.mp4",
                "duration": 653,
                "position": 2,
                "is_preview": False,
            },
            {
                "title": "Funksiya va grafiklar",
                "description": "Funksiya, koordinata tekisligi va grafik o'qish amaliyoti.",
                "video_url": "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4",
                "duration": 900,
                "position": 3,
                "is_preview": False,
            },
        ],
    },
    {
        "title": "Fizika Start",
        "slug": "fizika-start",
        "category": "Fizika",
        "short_description": "Harakat, kuch va energiya mavzularini real misollar bilan o'zlashtiring.",
        "description": "Fizika qonunlari kundalik hayotdagi oddiy jarayonlar bilan bog'lab tushuntiriladi. Shu sababli kurs tez esda qoladi va amaliy fikrlashni kuchaytiradi.",
        "instructor_name": "Sevara Rahimova",
        "level": "Boshlang'ich",
        "accent_color": "#1d4ed8",
        "estimated_hours": 12,
        "enrollment_count": 980,
        "videos": [
            {
                "title": "Harakat va tezlik",
                "description": "Yo'l, vaqt va tezlik orasidagi bog'lanishni ko'ramiz.",
                "video_url": "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ElephantsDream.mp4",
                "duration": 653,
                "position": 1,
                "is_preview": True,
            },
            {
                "title": "Kuch va massa",
                "description": "Nyuton qonunlariga kirish va kuch tushunchasi.",
                "video_url": "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4",
                "duration": 596,
                "position": 2,
                "is_preview": False,
            },
            {
                "title": "Energiya turlari",
                "description": "Potensial va kinetik energiyani misollar bilan tahlil qilamiz.",
                "video_url": "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4",
                "duration": 900,
                "position": 3,
                "is_preview": False,
            },
        ],
    },
    {
        "title": "Programming Essentials",
        "slug": "programming-essentials",
        "category": "Programming",
        "short_description": "Python asoslari, funksiyalar va product fikrlashi bilan codingni boshlang.",
        "description": "Nol darajadan boshlovchilar uchun ishlab chiqilgan kurs. Har bir darsdan keyin o'quvchi real mini-loyiha qurishga yaqinlashadi va backend-frontend mantiqini tushunadi.",
        "instructor_name": "Azizbek Developer",
        "level": "O'rta",
        "accent_color": "#ea580c",
        "estimated_hours": 18,
        "enrollment_count": 2310,
        "videos": [
            {
                "title": "Python ga kirish",
                "description": "Sintaksis, o'zgaruvchilar va dasturlash mantig'iga kirish.",
                "video_url": "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4",
                "duration": 596,
                "position": 1,
                "is_preview": True,
            },
            {
                "title": "Funksiyalar bilan ishlash",
                "description": "Qayta ishlatiladigan kod yozish va parametrlar bilan ishlash.",
                "video_url": "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ElephantsDream.mp4",
                "duration": 653,
                "position": 2,
                "is_preview": False,
            },
            {
                "title": "API va loyiha oqimi",
                "description": "Frontend, backend va request-response tushunchalari orqali kichik platforma quramiz.",
                "video_url": "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4",
                "duration": 900,
                "position": 3,
                "is_preview": False,
            },
        ],
    },
    {
        "title": "English Momentum",
        "slug": "english-momentum",
        "category": "Ingliz tili",
        "short_description": "Speaking, grammar va listening ko'nikmalarini bir yo'nalishda rivojlantiring.",
        "description": "Kurs kundalik suhbatlar, grammatik bazalar va eshitib tushunishni birlashtiradi. O'qish ritmini ushlab turish uchun darslar ixcham va ketma-ket joylashtirilgan.",
        "instructor_name": "Madina Teacher",
        "level": "Boshlang'ich",
        "accent_color": "#c2410c",
        "estimated_hours": 10,
        "enrollment_count": 1475,
        "videos": [
            {
                "title": "Everyday English",
                "description": "Salomlashish, tanishish va oddiy suhbatlar.",
                "video_url": "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ElephantsDream.mp4",
                "duration": 653,
                "position": 1,
                "is_preview": True,
            },
            {
                "title": "Grammar Essentials",
                "description": "Present Simple va eng ko'p ishlatiladigan gap tuzilmalari.",
                "video_url": "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4",
                "duration": 596,
                "position": 2,
                "is_preview": False,
            },
            {
                "title": "Listening Practice",
                "description": "Qisqa audio va video parchalardan ma'no olish ko'nikmasi.",
                "video_url": "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4",
                "duration": 900,
                "position": 3,
                "is_preview": False,
            },
        ],
    },
]


def seed_database(db: Session) -> None:
    admin_user = db.query(User).filter(User.email == "admin@evid.uz").first()
    if not admin_user:
        admin_user = User(
            full_name="EViD Admin",
            email="admin@evid.uz",
            password=hash_password("admin12345"),
            role=UserRole.admin,
        )
        db.add(admin_user)

    demo_user = db.query(User).filter(User.email == "demo@evid.uz").first()
    if not demo_user:
        demo_user = User(
            full_name="Demo Student",
            email="demo@evid.uz",
            password=hash_password("demo12345"),
            role=UserRole.student,
        )
        db.add(demo_user)

    db.commit()
    db.refresh(admin_user)
    db.refresh(demo_user)

    if db.query(Course).count() == 0:
        for raw_course in DEMO_COURSES:
            course_data = deepcopy(raw_course)
            videos = course_data.pop("videos")

            course = Course(**course_data)
            db.add(course)
            db.flush()

            for video_data in videos:
                db.add(Video(course_id=course.id, **video_data))

        db.commit()

    programming_course = db.query(Course).filter(Course.slug == "programming-essentials").first()
    if programming_course:
        first_video = next((video for video in programming_course.videos if video.position == 1), None)
        second_video = next((video for video in programming_course.videos if video.position == 2), None)

        if first_video and not db.query(Progress).filter(
            Progress.user_id == demo_user.id,
            Progress.video_id == first_video.id,
        ).first():
            db.add(
                Progress(
                    user_id=demo_user.id,
                    video_id=first_video.id,
                    watched_time=286,
                    completed=False,
                )
            )

        if second_video and not db.query(Progress).filter(
            Progress.user_id == demo_user.id,
            Progress.video_id == second_video.id,
        ).first():
            db.add(
                Progress(
                    user_id=demo_user.id,
                    video_id=second_video.id,
                    watched_time=653,
                    completed=True,
                )
            )

        db.commit()

# EViD

EViD — bu online o‘qish uchun video platforma. Loyiha FastAPI backend va build tool talab qilmaydigan zamonaviy SPA frontend bilan yozilgan.

## Nimalar tayyor

- Landing page, login/register va guest mode
- Personal dashboard
- Kurslar ro‘yxati va course detail page
- Video lesson player va progress saqlash
- Admin panel: course yaratish, video URL qo‘shish, local MP4 upload, user role boshqaruvi
- Seed qilingan demo kurslar va demo accountlar

## Ishga tushirish

1. Virtual environment faollashtiring:

```powershell
.\.venv\Scripts\Activate.ps1
```

2. Dependency o‘rnating:

```powershell
pip install -r requirements.txt
```

3. `.env` faylini tayyorlang: `.env.example` dan nusxa oling va `SECRET_KEY` ga tasodifiy kalit qo‘ying. Kalit bo‘sh yoki shablon qiymatida bo‘lsa, server ishga tushmaydi.

```powershell
Copy-Item .env.example .env
python -c "import secrets; print(secrets.token_urlsafe(48))"
```

Local ishlash uchun `.env` da `SEED_DEMO_DATA=true` qo‘ying, shunda demo accountlar va kurslar yaratiladi.

4. Serverni ishga tushiring:

```powershell
uvicorn app.main:app --reload
```

5. Brauzerda oching:

```text
http://127.0.0.1:8000
```

## Demo accountlar

Faqat `SEED_DEMO_DATA=true` bo‘lganda yaratiladi va login oynasida ko‘rsatiladi:

- Student: `demo@evid.uz` / `demo12345`
- Admin: `admin@evid.uz` / `admin12345`

Production’da `SEED_DEMO_DATA=false` qoldiring va demo accountlar bor bazani ishlatmang.

## Xavfsizlik

- Preview bo‘lmagan darslarning video linki faqat login qilgan foydalanuvchiga beriladi.
- Bir email+IP dan 15 daqiqada 5 ta, bir IP dan 20 ta noto‘g‘ri login urinishidan keyin login vaqtincha bloklanadi (`LOGIN_*` sozlamalari).
- CORS default holatda yopiq; boshqa domendan API kerak bo‘lsa `CORS_ORIGINS` ga yozing.

## Testlar

```powershell
pip install -r requirements-dev.txt
python -m pytest
```

## Storage

- Default database: `sqlite:///./evid.db`
- Upload qilingan videolar: `app/uploads/videos/`

## Izoh

Demo ma’lumotlarda sample streaming videolar ishlatilgan. Admin panel orqali local MP4 fayl yuklab, to‘liq server-side storage oqimiga o‘tishingiz mumkin.

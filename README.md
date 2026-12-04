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

3. Serverni ishga tushiring:

```powershell
uvicorn app.main:app --reload
```

4. Brauzerda oching:

```text
http://127.0.0.1:8000
```

## Demo accountlar

- Student: `demo@evid.uz` / `demo12345`
- Admin: `admin@evid.uz` / `admin12345`

## Storage

- Default database: `sqlite:///./evid.db`
- Upload qilingan videolar: `app/uploads/videos/`

## Izoh

Demo ma’lumotlarda sample streaming videolar ishlatilgan. Admin panel orqali local MP4 fayl yuklab, to‘liq server-side storage oqimiga o‘tishingiz mumkin.

# Demian Combat Universe

[نقشهٔ ۵۰ مرحله](DCU-MASTER-ROADMAP.md) · [بررسی مخزن](DCU-REPOSITORY-READINESS-AUDIT.md) · [نگهبان کوکی](boss-design/clockwork-guardian.md) · [نسخهٔ تمرینی Boss Arena](game-design/boss-arena.md) · [پذیرش](acceptance/DCU-PREVIEW-ACCEPTANCE.md)

نسخهٔ بازبینی با متغیر ساخت فعال می‌شود. از دایرکتوری `demian/` اجرا کنید.

```bash
npm ci
VITE_DEMIAN_COMBAT_PREVIEW=1 npm run build:static -- --helia-preview
python3 -m http.server 8080 --directory _site
```

کارت **نگهبان کوکی** را در انتخاب بازی‌ها باز کنید. ورودی دوم در راهروی آغاز Open World قرار دارد. برای آزمون آفلاین، browser QA بستهٔ جداگانهٔ مبارزه را از worker دریافت می‌کند.

```bash
npm run test:js
python3 tools/combat/pack_guardian.py --verify
node tools/combat/check_boss_arena.mjs
```

اسکریپت مرورگر یک build پیش‌نمایش می‌خواهد و مرورگر Chromium Playwright را اجرا می‌کند. مسیر مرورگر و پوشهٔ نتیجه با `DEMIAN_BROWSER_EXECUTABLE` و `DEMIAN_QA_REPORT_DIR` قابل تنظیم‌اند. ساخت عادی و CI انتشار با پرچم خاموش فقط هفت بازی فعلی را عرضه می‌کنند. خروجی پیش‌فرض قابل بازی از همین ساخت عادی به‌روز می‌شود.

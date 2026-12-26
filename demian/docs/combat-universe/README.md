# Demian Combat Universe

[مسیر فانوس و معیار جاری هر ۵۰ فاز](CLASSIC-2D.fa.md) · شخصیت، باس و محیط دوبعدی. نسخه‌های آزمایشی کنار وضعیت پذیرش رسمی نگهداری می‌شوند.

[نقشهٔ ۵۰ مرحله](DCU-MASTER-ROADMAP.md) · [بررسی مخزن](DCU-REPOSITORY-READINESS-AUDIT.md) · [نگهبان کوکی](boss-design/clockwork-guardian.md) · [نسخهٔ تمرینی Boss Arena](game-design/boss-arena.md) · [پذیرش](acceptance/DCU-PREVIEW-ACCEPTANCE.md)

انتشار Pages Practice حالت تمرینی Boss Arena را در فهرست بازی‌ها عرضه می‌کند. برای ساخت محلی همان حالت، متغیر ساخت را فعال کنید. از دایرکتوری `demian/` اجرا کنید.

```bash
npm ci
python3 -m pip install -r tools/requirements-ci-art.txt
VITE_DEMIAN_COMBAT_PREVIEW=1 npm run build:static -- --helia-v16-6-preview
python3 -m http.server 8080 --directory _site
```

کارت **نگهبان کوکی** را در انتخاب بازی‌ها باز کنید. ورودی دوم در راهروی آغاز Open World قرار دارد. برای آزمون آفلاین، browser QA بستهٔ جداگانهٔ مبارزه را از worker دریافت می‌کند.

```bash
npm run test:js
python3 tools/combat/pack_guardian_v2.py --verify
node tools/combat/check_boss_arena.mjs
```

اسکریپت مرورگر یک build پیش‌نمایش می‌خواهد و مرورگر Chromium Playwright را اجرا می‌کند. مسیر مرورگر و پوشهٔ نتیجه با `DEMIAN_BROWSER_EXECUTABLE` و `DEMIAN_QA_REPORT_DIR` قابل تنظیم‌اند. ساخت با پرچم خاموش بسته و ورودی Boss Arena را حذف می‌کند. [دامنه و شواهد DCU-18](acceptance/DCU-18-BOSS-ARENA.md).

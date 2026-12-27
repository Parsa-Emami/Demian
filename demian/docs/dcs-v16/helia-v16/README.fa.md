# بازطراحی هلیا با DCS V16 Ultimate

<div dir="rtl">

هشت نمای تازهٔ هلیا از تصویر مرجع این بازطراحی ساخته شده‌اند. موهای کوتاه و موج‌دار نامتقارن، لباس و شلوار مشکی، گردنبند و سگک نقره‌ای در طرح تازه حفظ شده‌اند. شیت با مقیاس مشترک و اتکای کف پا در هر هشت نما آماده و روی سلول‌های ۱۶۰ پیکسلی تنظیم شده است. این بسته برای بازبینی در مخزن قرار دارد. نسخهٔ فعال بازی در مبنای این تغییر V15 است.

- [مقایسهٔ هشت نما با V15 در اندازهٔ بازی](turnaround-comparison.webp)
- [شیت شفاف هشت‌جهته](pack/source-v16/turnaround.png)
- [پیش‌نمایش اسپرینت هشت‌جهتهٔ Open World](open-world-sprint.webp)
- [پیش‌نمایش اسپرینت دوطرفهٔ Dino Run](dino-run-sprint.webp)
- [مطالعهٔ هشت‌فریمی راه‌رفتن روبه‌رو](south-walk-study.webp)

| بخش | نتیجهٔ بازطراحی |
| --- | --- |
| Open World، After Hours و Café Rush | نمای ایستادن و تنفس از شیت تازه ساخته شده، اسپرینت ۱۶ فریمی در هر جهت از پایلوت قبلی V16 استفاده می‌کند. هر کیفیت ۵۶۲ فریم منطقی دارد. راه‌رفتن، دویدن عادی و تعدادی از حالت‌های دیگر همچنان از حرکت‌های اختصاصی قبلی هلیا استفاده می‌کنند. |
| Dino Run | اطلس جانبی با نمای ایستادن تازه و بازسازی توالی فرود. دویدن و اسپرینت مجزا، هر کدام ۳۲ فریم در هر جهت. برخاستن، پرش، سقوط، فرود و اسلاید از منابع پایلوت قبلی بازسازی شده‌اند. |
| Café Critters، Coffee Crash و Café Drift | پرترهٔ تمام‌قد از نمای روبه‌روی تازه. |
| حرکت‌ها و بازی‌های آینده | راه‌رفتن روبه‌رو، Fighting و Platformer در مرحلهٔ مطالعهٔ هنری هستند. |

تصاویر قبلی پایلوت در [PR #141](https://github.com/Parsa-Emami/Demian/pull/141) منشأ انیمیشن‌های بازاستفاده‌شده‌اند. هش مرجع تازه و منبع هر شیت در [layout.json](pack/source-v16/layout.json)، [اندازه‌گیری‌های هنری](art-measurements.json) و [گزارش تولید تصاویر](generation-record.md) ثبت شده است. خود تصویر ارسالی در تاریخچهٔ عمومی درج نشده است. مطالعهٔ راه‌رفتن هشت فریم متمایز دارد. پیوستگی حلقه و تغییر تکیه‌گاه پا هنوز به بازبینی نیاز دارد.

برای هر شش کیفیت Open World و اطلس Dino Run، اعتبارسنجی هندسه، آلفا، ارجاع فریم و حافظه پاس شد. هر ۹۴۳ آزمون JavaScript، ساخت خروجی استاتیک، بررسی PWA و اعتبارسنجی بسته‌های V14/V15/V16 در نسخهٔ پیش‌نمایش پاس شدند. [شواهد مرورگر](browser-checks.json) · [گزارش پذیرش و هش فایل‌ها](acceptance-report.json) · [برنامهٔ اجرا و معیارهای V16](execution-plan.json)

پذیرش مستقل هنری، آزمون دستگاه واقعی و تمرین مهاجرت و بازگشت قبل از فعال‌سازی عمومی لازم‌اند. [پروندهٔ آزمون دستگاه واقعی](https://github.com/Parsa-Emami/Demian/issues/7) · [مستر پرامپت و معیارهای انتشار](../../character-standards/DCS-V16-ULTIMATE-MASTER-PROMPT.md)

</div>

## Reproduce the isolated preview

The review pack contains the tested asset bytes. The historical preview runtime provides the V16 renderer and test harness. Use a disposable worktree so the live V15 character and the public PWA continue to resolve the original paths.

```bash
review_dir="$PWD/demian/docs/dcs-v16/helia-v16"
git fetch origin refs/pull/141/head
git worktree add --detach ../demian-helia-v16-preview fbd39efb36177c5630c69388b1399d79a7217178
cd ../demian-helia-v16-preview
cp -R "$review_dir/pack/." demian/public/assets/characters/helia/
git apply "$review_dir/browser-fixture.patch"
cd demian
python -m pip install -r tools/requirements-character-art.txt
python tools/validate_helia_v16.py
npm ci
npm run build:static
npx playwright install chromium
DEMIAN_QA_SITE=_site npm run test:helia:browser
```

The optional source rebuild is `python tools/build_helia_v16.py` followed by `python tools/validate_helia_v16.py --write-report`. Verify hashes against the staged bytes when reproducing with a different art toolchain. The browser fixture starts each directional walk and crawl at the café spawn so screenshot and renderer timing cannot leave the actor pinned to a wall. It releases each idle-test key chord in a single browser task so intermediate cardinal directions do not replace the captured diagonal. Gameplay and frame assertions still run against the live preview.

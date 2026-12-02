# بازطراحی هلیا برای DCS V16 Ultimate

<div dir="rtl">

هلیا از شیت ارسالی بازطراحی شد. موهای کوتاه و موج‌دار قهوه‌ای، لباس مشکی با یقهٔ دکمه‌دار، شلوار گشاد، گردنبند و سگک نقره‌ای در نماهای تازه حفظ شده‌اند. نماهای ایستاده و حرکت با محور اتکای مشترک `(0.50, 0.94)` تنظیم شده‌اند. شناسهٔ هلیا در فهرست بازی و دادهٔ انتخاب بازیکن `helia` است.

- [مقایسهٔ هشت نمای V15 و V16](turnaround-comparison.webp)
- [پیش‌نمایش متحرک راه‌رفتن، دویدن و اسپرینت](movement-preview.webp)
- [نمای اجرا روی عرض ۳۹۰ پیکسل در Chromium](chromium-mobile.webp)

| کاربرد | محتوای بستهٔ V16 |
| --- | --- |
| Open World، After Hours و Café Rush | هشت نمای ایستاده، هشت چرخهٔ راه‌رفتن و حرکت‌های تازهٔ دویدن، آماده‌شدن برای پرش، اوج و فرود. اسپرینت از ژست‌های اختصاصی هلیا و حالت‌های میانی تازه ساخته شده. سلام و جشن روبه‌رو دوباره طراحی شده‌اند. خزیدن، اسلاید کافه و برخی ژست‌های اجتماعی از هنر قبلی هلیا استفاده می‌کنند. |
| Dino Run | اطلس مستقل چپ و راست. ایستادن و راه‌رفتن از شیت تازه. دویدن و اسپرینت هر کدام ۳۲ فریم تصویری در هر جهت دارند. برخاستن، پرش، سقوط، فرود و اسلاید از ژست‌های پایلوت اختصاصی هلیا بازسازی شده‌اند. |
| Café Critters، Coffee Crash و Café Drift | پرترهٔ تمام‌قد از نمای روبه‌روی تازه. |
| Fighting و Platformer | مطالعات ژست در منابع هنری پایلوت. تکمیل بسته‌های انیمیشن این دو حالت در انتظار است. |

منبع هشت‌جهته و کلیدهای حرکت در سلول‌های ۱۶۰ پیکسلی تنظیم شده‌اند. اطلس‌های Open World هر شش کیفیت در مجموع ۷۸۹ شناسهٔ فریم در هر کیفیت دارند. ابعاد سلول‌های Lite، Compact، Runtime، Mobile، Desktop و Detail به‌ترتیب ۳۷، ۵۵، ۶۴، ۷۳، ۱۰۰ و ۱۰۸ پیکسل است. این اندازه‌ها از بودجهٔ حافظه و سقف ۲۰۴۸ برای ضلع اطلس‌های موبایل به دست آمده‌اند. Lite با نمونه‌برداری نزدیک‌ترین پیکسل رسم می‌شود تا لبه‌های پیکسلی در درشت‌نمایی خواناتر بمانند.

با درخواست انتشار هلیا، نسخهٔ فعال برای انتخاب `helia` به V16 تغییر کرد. پوستهٔ Web/PWA و بستهٔ آفلاین Dino Run مسیرهای V16 را انتخاب می‌کنند. فایل‌های اجرایی V15 با همان هش روی مسیرهای نسخه‌دار قبلی باقی می‌مانند تا جلسه‌های باز بتوانند همان اطلس را دریافت کنند. اندازهٔ بدن در کیفیت Lite از سیلوئت ۲۷ پیکسلی اطلس ۳۷ پیکسلی کالیبره شده است.

بازبینی مستقل هنری و آزمون روی Android و iPhone واقعی در پروندهٔ پذیرش باز هستند. [پروندهٔ دستگاه‌های واقعی](https://github.com/Parsa-Emami/Demian/issues/7)

## شواهد

انتشار V16 با ۹۴۵ آزمون JavaScript، اعتبارسنجی بسته‌های V14/V15/V16 و بررسی یکپارچگی PWA آزموده شد. هر هفت بازی در Chromium 158 روی ۱۴۴۰×۹۰۰ و موبایل شبیه‌سازی‌شدهٔ ۳۹۰×۸۴۴ اجرا شدند. Dino Run اطلس V16 را از بستهٔ آفلاین بارگذاری کرد. در آزمایش جابه‌جایی بین دو ساخت، انتخاب هلیا از V15 به V16 منتقل شد و بازگشت، همان شناسه و هش تصویر V15 را بازیابی کرد.

- [آزمون مرورگر انتشار V16](browser-release-v16.json)
- [آزمون مرورگر پایلوت V16](browser-v16.json)
- [آزمون پایهٔ V15](browser-v15.json)
- [آزمایش ارتقا و بازگشت انتشار](rollover-release-v16.json)
- [فهرست هش‌های V15](legacy-inventory.json)
- [پرامپت‌های تولید و منابع](generation-record.json)
- [اندازه‌گیری اطلس‌ها و تعداد فریم‌ها](../../../public/assets/characters/helia/manifests/helia_qa_status_v16.json)

</div>

## Rebuild and rollback

Use `python3 demian/tools/validate_helia_v16.py` from the repository root to verify the active manifest, saved V15 inventory and V16 atlases. Build the portable release with the current registry to test all games.

```bash
cd demian
npm ci
python3 -m pip install Pillow
npm run build:static
npx playwright install chromium --only-shell
DEMIAN_QA_SITE=_site DEMIAN_QA_REPORT_DIR=storage/app/qa/helia-v16 npm run test:helia:browser
```

Reverting the activation commit restores V15 selection and triggers a new PWA export with the same character ID. The published source and portable V15 pack files are pinned by [legacy-inventory.json](legacy-inventory.json). The image source inputs are normalized rasters in `public/assets/characters/helia/source-v16/`. To regenerate the V16 atlases from those sources, install `tools/requirements-character-art.txt`, run `python3 tools/build_helia_v16.py`, and run `python3 tools/validate_helia_v16.py --write-report`. The original submitted poster is represented by its SHA-256 in the source layout. Reused Helia pilot artwork is attributed to [PR 142](https://github.com/Parsa-Emami/Demian/pull/142).

Project workflows recorded for the audit include `create-game-assets` for raster normalization, staging and visual validation, and the shared static export and Playwright gameplay checks.

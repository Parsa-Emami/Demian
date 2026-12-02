# هلیا V16.1 در دمیان

<div dir="rtl">

هلیا با موهای کوتاه و موج‌دار قهوه‌ای، لباس مشکی، شلوار گشاد، گردنبند و سگک نقره‌ای از روی شیت تأییدشده بازسازی شده است. اطلس‌های حرکت از محور اتکای مشترک `(0.50, 0.94)` استفاده می‌کنند و انتخاب ذخیره‌شدهٔ بازیکن با شناسهٔ `helia` بارگذاری می‌شود.

| کاربرد | اصلاحات V16.1 |
| --- | --- |
| Dino Run | دویدن و اسپرینت هریک ۳۲ فریم متمایز در هر جهت دارند. کاراکتر بازیکن رو به مسیر سمت راست می‌دود. نمای چپ برای مهاجم‌هایی که از راست وارد می‌شوند آماده است. سرعت حرکت نمایشی با پروفایل تمرینی و مسابقه هماهنگ می‌شود. فرود به اولین تماس دویدن می‌رسد. ورود، نگه‌داشتن و خروج از اسلاید ژست‌های جدا دارند. |
| Open World، After Hours و Café Rush | حرکات زمینی و هوایی، خزیدن، اسلاید، سلام و جشن از هنر V16 در هشت جهت استفاده می‌کنند. جهت‌های آینه‌شده در اطلاعات منشأ ثبت شده‌اند. |
| Café Critters، Coffee Crash و Café Drift | تصویر تمام‌قد هلیا از نمای روبه‌روی مرجع. |
| Fighting و Platformer | مطالعات ژست در منابع طراحی. بستهٔ کامل این دو حالت هنوز آمادهٔ استفاده در بازی نیست. |

اطلس‌های Lite، Compact، Runtime، Mobile، Desktop و Detail سلول‌هایی به‌ترتیب ۴۱، ۵۵، ۶۶، ۷۵، ۱۰۰ و ۱۱۱ پیکسلی دارند. Lite چند فریم میانجی حرکت را کوتاه‌مدت نگه می‌دارد تا سلول ۴۱ پیکسلی در بودجهٔ ۴ مگابایتی جا شود. بازنمونه‌گیری نزدیک‌ترین پیکسل هنگام رسم هلیا فعال است. در Dino Run، ارتفاع اندازه‌گیری‌شدهٔ تصویر در تمام فریم‌های اسلاید و ورود به آن حداکثر ۴۰٫۰۶ واحد است. پایین‌ترین مانع هوایی در ارتفاع ۴۲ واحد قرار دارد.

- [گزارش آزمون V16.1 در مرورگر](browser-release-v16.1.json)
- [اندازه‌گیری اطلس‌ها و فریم‌ها](../../../public/assets/characters/helia/manifests/helia_qa_status_v16.json)
- [Dino Run در عرض ۳۹۰ پیکسل](runner-v16.1-mobile.webp)
- [Open World در عرض ۳۹۰ پیکسل](world-v16.1-mobile.webp)

## سوابق انتشار V16

- [مقایسهٔ هشت نمای V15 و V16](turnaround-comparison.webp)
- [پیش‌نمایش متحرک راه‌رفتن، دویدن و اسپرینت](movement-preview.webp)
- [نمای اجرا روی عرض ۳۹۰ پیکسل در Chromium](chromium-mobile.webp)

پوستهٔ Web/PWA و بستهٔ آفلاین Dino Run مسیرهای V16 را انتخاب می‌کنند. فایل‌های اجرایی V15 با هش‌های ثبت‌شده روی مسیرهای نسخه‌دار قبلی در دسترس‌اند.

بازبینی مستقل هنری و آزمون روی Android و iPhone واقعی در پروندهٔ پذیرش باز هستند. [پروندهٔ دستگاه‌های واقعی](https://github.com/Parsa-Emami/Demian/issues/7)

## شواهد

انتشار V16 با ۹۴۵ آزمون JavaScript، اعتبارسنجی بسته‌های V14/V15/V16 و بررسی یکپارچگی PWA آزموده شد. هر هفت بازی در Chromium 158 روی ۱۴۴۰×۹۰۰ و موبایل شبیه‌سازی‌شدهٔ ۳۹۰×۸۴۴ اجرا شدند. Dino Run اطلس V16 را از بستهٔ آفلاین بارگذاری کرد. در آزمایش جابه‌جایی بین دو ساخت، انتخاب هلیا از V15 به V16 منتقل شد و بازگشت، همان شناسه و هش تصویر V15 را بازیابی کرد.

- [آزمون مرورگر انتشار V16](browser-release-v16.json)
- [آزمون مرورگر پایلوت V16](browser-v16.json)
- [آزمون پایهٔ V15](browser-v15.json)
- [آزمایش ارتقا و بازگشت انتشار](rollover-release-v16.json)
- [فهرست هش‌های V15](legacy-inventory.json)
- [پرامپت‌های تولید و منابع](generation-record.json)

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

Reverting the refinement commit restores the previous V16 artwork. The published source and portable V15 pack files are pinned by [legacy-inventory.json](legacy-inventory.json). To rebuild the refined atlases, install `tools/requirements-character-art.txt`, run `python3 tools/build_helia_v16.py`, and run `python3 tools/validate_helia_v16.py --write-report`. The source layout records the SHA-256 of the submitted poster and the source boards. The V16.1 boards are normalized, transparent character rasters and use a shared scale per board. The west runner gait and selected world directions use mirrored input poses. Reused Helia pilot artwork is attributed to [PR 142](https://github.com/Parsa-Emami/Demian/pull/142).

Project workflows recorded for the audit include `create-game-assets` for raster normalization, staging and visual validation, and the shared static export and Playwright gameplay checks.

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

نسخهٔ فعال انتشار عمومی V15 است. پیکربندی V16 در وضعیتی ثبت شده که برای بازبینی در ساخت جداگانه قابل اجراست. تأیید هنری مستقل و آزمون روی Android و iPhone واقعی برای فعال‌سازی عمومی باز هستند. [پروندهٔ دستگاه‌های واقعی](https://github.com/Parsa-Emami/Demian/issues/7)

## شواهد

تمام ۹۴۴ آزمون JavaScript، بررسی بسته‌های V14/V15/V16، ساخت و اعتبارسنجی خروجی استاتیک، PWA، لایه‌های رابط و سازگاری فایل‌های نسخه‌دار پاس شدند. هر هفت بازی با V16 در Chromium 158 روی ۱۴۴۰×۹۰۰ و موبایل شبیه‌سازی‌شدهٔ ۳۹۰×۸۴۴ اجرا شدند. Dino Run با همان اطلس V16 از بستهٔ آفلاین بارگذاری شد. در آزمایش مستقل جابه‌جایی بین دو ساخت، انتخاب هلیا از V15 به V16 منتقل شد و بازگشت، همان شناسه و هش تصویر V15 را بازیابی کرد.

- [آزمون مرورگر V16](browser-v16.json)
- [آزمون پایهٔ V15](browser-v15.json)
- [آزمایش بازگشت](rollover.json)
- [فهرست هش‌های V15](legacy-inventory.json)
- [پرامپت‌های تولید و منابع](generation-record.json)
- [اندازه‌گیری اطلس‌ها و تعداد فریم‌ها](../../../public/assets/characters/helia/manifests/helia_qa_status_v16.json)

</div>

## Rebuild and preview

Use `python3 demian/tools/validate_helia_v16.py` from the repository root to verify the committed candidate and the V15 inventory. The candidate uses the shipped character registry, shared motion controller, runtime asset selector and PWA exporter. The review fixture adjusts the Helia entry and manifest in a disposable worktree.

```bash
preview_dir="$(mktemp -d)"
git worktree add --detach "$preview_dir" HEAD
cd "$preview_dir"
git apply demian/docs/dcs-v16/helia/preview.patch
cd demian
npm ci
python3 -m pip install Pillow
npm run build:static
npx playwright install chromium --only-shell
DEMIAN_QA_SITE=_site DEMIAN_QA_REPORT_DIR=storage/app/qa/helia-v16 npm run test:helia:browser
```

To rehearse rollback in the same worktree, reverse `preview.patch`, rebuild the site and repeat the browser check. The published source and portable V15 pack files are pinned by [legacy-inventory.json](legacy-inventory.json). The image source inputs are normalized rasters in `public/assets/characters/helia/source-v16/`. To regenerate the candidate from those sources, install `tools/requirements-character-art.txt`, run `python3 tools/build_helia_v16.py`, and run `python3 tools/validate_helia_v16.py --write-report` on the default checkout. The original submitted poster is represented by its SHA-256 in the source layout. Reused Helia pilot artwork is attributed to [PR 142](https://github.com/Parsa-Emami/Demian/pull/142).

Project workflows recorded for the audit include `create-game-assets` for raster normalization, staging and visual validation, and the shared static export and Playwright gameplay checks.

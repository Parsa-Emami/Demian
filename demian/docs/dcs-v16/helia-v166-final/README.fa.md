# Helia V16.6 Final

[بیلد قابل‌بازی Final RC1 و وضعیت پذیرش](RC1.fa.md) ادامهٔ این کار است. اطلاعات زیر خط مبنای Practice و مرحلهٔ اولیهٔ مطالعهٔ ژست‌ها را ثبت می‌کند.

وضعیت کاندید در این خط مبنا `pilot-studies` بود. خط مبنا Helia V16.6 در کانال Practice و نسخهٔ بازی ۲٫۴٫۰ است. بیلد محلی Practice از کامیت `0b064d077637940a05a8be0f9fb058e38a2d9904` شناسهٔ `87b77feebffdd717` را ثبت کرد. صفحهٔ [انتشار Practice](../helia-v166/README.fa.md) مسیر قبلی را مستند می‌کند.

## هلیا و آرت

سه مطالعهٔ ژست با هویت turnaround موجود ساخته شدند. [روبرو و مورب جلو](../../../sources/helia-v16-rebuild/final-studies/open-world-front-diagonal.webp)، [دینو از راست](../../../sources/helia-v16-rebuild/final-studies/runner-right.webp) و [مورب پشت](../../../sources/helia-v16-rebuild/final-studies/open-world-rear-diagonal.webp). این ۲۲ تصویرِ کلیدی به شکل صفحهٔ شفافِ بازبینی بسته‌بندی شده‌اند. هنوز روی بوم منطقیِ آرت بازی ثبت نشده‌اند. Master Face و turnaround تأییدشدهٔ قبلی به‌عنوان منبع هویت با هش‌های اصلی ثبت شده‌اند. [منابع و هش مطالعات](../../../sources/helia-v16-rebuild/final-studies/studies.json)

در بازبینی اولیهٔ صفحه‌ها، تماس پای گام، دست‌ها در جاخالی و پیکسل‌های مرزی مو به اصلاح نیاز دارند. برای تبدیل مطالعهٔ ژست به آرت قابل‌پخش، هر ژست باید به لندمارک‌های Master همان نما، pivot و تماس‌های مشترک ثبت شود و سپس توالی در موتور آزمایش شود. فعلاً دربارهٔ کیفیت حرکت Final یا میزان بهبود آن اندازه‌گیری نداریم.

## استاندارد مشترک و گیت‌ها

| گیت | مشاهده | وضعیت کاندید |
| --- | --- | --- |
| ابعاد و هویت | اعتبارسنج هفت پروفایل را با pivot، بوم، پیکسل‌های بازسازی‌شده، هش و نقش دو پای تکیه‌گاه می‌سنجد. تست‌های منفی، scale و pivot نادرست، تغییر نسبت کاننیکال و جابه‌جایی trim داخل و بیرون بوم را رد می‌کنند. نسخه‌های ثبت‌شده ارتفاع و عرض مشترک را از همان قرارداد می‌گیرند. | قرارداد در مرحلهٔ پیشنهاد است. تغییر مقیاس ناشی از خود آرت و مختصات پای کاشته‌شده در دنیای بازی `NOT_TESTED`. |
| حرکت | در Practice، همهٔ ۱۸ آزمون پیوستگی موفق شدند. ممیزی جدید در هفت پروفایل مجموعاً ۷۲ مورد کمبود فریم متمایز یافت. در Open World حرکت salute در Runtime به ۳ فریم از حد ۸ رسید. در Runner حالت ready برای هر جهت ۲ فریم از حد ۴ داشت. | بازسازی کامل و رندر همان آرت `BLOCKED`. |
| پوشش بازی‌ها | Chromium 151 دو اندازهٔ ۳۹۰×۸۴۴ و ۱۴۴۰×۹۰۰ را با انتخاب هلیا از UI آزمایش کرد. Open World، Dino Run، After Hours و Café Rush اطلس رسم کردند. Café Critters، Coffee Crash و Café Drift پرترهٔ انتخاب‌شده را نشان دادند. | رندر آر‌ت Final و شاهد مسیرهای چپ، راست و حالت‌های اجرایی از همان revision `NOT_TESTED`. |
| تغییر کیفیت | در Practice مقدار ارتفاع بوم رندر Lite برابر ۵٫۱۲۵ و سایر پروفایل‌های Open World برابر ۵٫۳۵۷ واحد دنیا بود. اختلاف محاسبه‌شده ۰٫۲۳۲ واحد است. قرارداد پیشنهادشده این مسیر متفاوت را برای پروفایل‌های ثبت‌شده حذف می‌کند و تست در هفت پروفایل یک مقدار یکسان می‌گیرد. | تغییر کیفیت در مرورگر با بستهٔ Final `NOT_TESTED`. |
| کارایی، انتشار و پذیرش | در Practice نسخه‌های ۱۶٫۵ ← ۱۶٫۶ ← ۱۶٫۵ با حفظ انتخاب، هش آرت و Ultimate Double Jump لمسی در Chromium آزمایش شدند. | بار سرد و گرم Final، دستگاه کم‌حافظهٔ فیزیکی Android/iOS و بازبین هنری مستقل هنوز باز است. فعال‌سازی Final در Pages، Portable، Production و Ranked مسدود است. |

[نسخه و هش‌ هفت اطلس، پهنای سیلوئت و ردیف‌های ممیزی](baseline.json) · [آزمون مرورگر Practice](practice-browser.json) · [ارتقا و بازگشت Practice](practice-rollover.json) · [مستر پرامپت §۶۳٫۱۲](../../character-standards/DCS-V16-ULTIMATE-MASTER-PROMPT.md#6312-proposed-common-dimensions-for-playable-humans)

## انتقال به فهرست کاراکترها

فهرست جاری شامل ۲۷ کاراکتر پایه و حنانه در Practice است. هلیا و دریا روی اطلس واقعی بررسی شدند. قرارداد برای دریا هنوز برقرار نیست. برای نمونه نسبت عرض اعلام‌شدهٔ Runner و Runtime در بستهٔ دریا ۰٫۷۸ است و قراردادِ پیشنهادی ۰٫۳۵۶۲۵ را برای آرت ثبت‌شده می‌سنجد. یک fixture در نسخهٔ ایزوله از کامپایلر و registry واقعی عبور کرد. Runner اختصاصی همان شناسه بارگیری شد و نسخهٔ قدیمی به خطای یکپارچگی رسید. هیچ انسانی با این تحویل به قرارداد جدید مهاجرت نکرد. [فهرست و شواهد دریا و fixture](roster.json)

## خروجی قابل بازی برای بازبینی

خروجی Portable شاخه برای بازبینی استاندارد با ۶ نسل سازگاری PWA ساخته شد. هلیا در این خروجی همان آرت Practice نسخهٔ ۱۶٫۶ را دارد. ۱٬۰۱۵ آزمون JavaScript، سه آزمون بسته‌بندی Python و ۱۸ آزمون پیوستگی روی فایل‌های خروجی موفق شدند. بررسی Chunk rollover و انتخاب هلیا در هفت بازی در دو اندازهٔ مرورگر نیز موفق شد. [شناسهٔ بیلد، SHA منبع و شواهد Portable](portable-review.json)

## بازتولید و بازگشت

فرمان‌ها از `demian/` اجرا می‌شوند. نسخهٔ Pillow اجرای خط مبنا ۱۳٫۰٫۰، OpenCV برابر ۵٫۱٫۰٫۹۵ و Node برابر ۲۴٫۲۲٫۳ بود.

```sh
python tools/build_helia_v165.py --out /tmp/demian-helia-v165
python tools/build_helia_v166.py --out /tmp/demian-helia-v166
python tools/verify_helia_v166.py --baseline /tmp/demian-helia-v165 --candidate /tmp/demian-helia-v166
python tools/audit_playable_human_animation.py /tmp/demian-helia-v166 --character helia --major 16 --revision 16.6 --report-only
python tests/test_playable_human_animation.py
npm run build:static -- --helia-v16-6-preview
DEMIAN_QA_HELIA_ASSETS=_site/assets/characters/helia node --test tests/js/HeliaMotionContinuity.test.js
DEMIAN_QA_SITE=_site npm run test:helia:browser
npm run build:static -- --helia-v16-5-preview --out=/tmp/demian-practice-v165
DEMIAN_QA_BASE_SITE=/tmp/demian-practice-v165 DEMIAN_QA_SITE=_site node tools/check_helia_v16_rollover.mjs helia --world-motion --runner-motion
```

برای بازگشت عملیاتی Practice از همان گزینهٔ `--helia-v16-5-preview` در مسیر انتشار مجاز مخزن استفاده می‌شود. Referenceهای کیفی روی این پایلوت‌ها اعمال می‌شوند. [جهت‌خوانی CrossCode](https://www.radicalfishgames.com/?p=1833) · [ژست‌های کلیدی Dead Cells](https://www.gamedeveloper.com/production/art-design-deep-dive-using-a-3d-pipeline-for-2d-animation-in-i-dead-cells-i-) · [ورودی پرش Celeste](https://threadreaderapp.com/thread/1238338574220546049.html) · [قوس حرکت و دنبال‌حرکت](https://www.gamedeveloper.com/production/the-12-principles-of-animation-in-video-games)

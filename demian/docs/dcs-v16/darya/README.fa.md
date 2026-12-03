# دریا V16.0

دریا از روی شیت آرکید ارسالی با چهرهٔ تازه در هشت نما، موهای موج‌دار قهوه‌ای، تی‌شرت سرمه‌ای دمیان، شلوار گشاد زغالی و کفش‌های مشکی با زیرهٔ روشن بازطراحی شد. شیت چرخش، چهرهٔ بومی و ژست‌های مرجع با ImageGen تولید شدند. فریم‌های اجرایی با بافت‌های همان شیت و حرکت مفصل‌ها ساخته می‌شوند. هشت نمای چهره منبع مجزا دارند. [نمای چرخش بومی](../../../sources/darya-v16/turnaround.webp) · [مرجع چهره در هشت نما](../../../sources/darya-v16/master-face.webp) · [هش و جایگاه برش‌های منبع](../../../sources/darya-v16/layout.json)

| محل استفاده | دارایی V16 |
| --- | --- |
| Open World، After Hours و Café Rush | هشت جهت، ۱۲ فریم راه‌رفتن، ۱۶ فریم دویدن و ۱۶ فریم اسپرینت در هر جهت. شروع و توقف، تغییر گام، پرش، سقوط، فرود، خزیدن، اسلاید و ژست‌های اجتماعی |
| Dino Run | اطلس اختصاصی نمای جانبی راست و چپ. هر جهت ۱۶ فریم راه‌رفتن، ۲۴ فریم دویدن، ۲۴ فریم اسپرینت و ۸ فریم اسلاید دارد. هنگام رهاکردن اسلاید، بازگشت از همان ژست آغاز می‌شود |
| Café Critters، Coffee Crash، Café Drift و منوی بازی | پرترهٔ نسخهٔ جدید با شناسهٔ قبلی `darya` |
| پیشی | اطلس مستقل هشت‌جهته برای ایستادن، راه‌رفتن و دویدن در کافه و پرترهٔ سرنخ در Café Critters |

مقیاس بدن، نقطهٔ اتکا `(0.50, 0.94)` و زمان چرخهٔ گام با قرارداد فعال V15 سازگارند. ارتفاع و زمان پرش، برخورد و امتیاز در موتور مشترک تعیین می‌شوند. در Dino Run، رأس سیلوئت اسلاید در هر دو جهت زیر مانع ۴۲ پیکسلی اندازه‌گیری شد. اطلس‌های Desktop، Mobile، Compact، Runtime، Lite و Detail و اطلس جداگانهٔ Runner با حاشیهٔ شفاف، امتداد یک‌پیکسلی و هش تصویر کنترل می‌شوند. [مانیفست V16](../../../public/assets/characters/darya/manifests/character_manifest_v4-v16.json) · [شواهد دارایی](asset-checks.json)

[مقایسهٔ هشت نمای V15 و V16 در یک مقیاس](turnaround-comparison.webp) · [ژست‌های Dino Run از اطلس اجرایی](dino-run-poses.webp)

## انتشار و بازگشت

بستهٔ قابل‌بازی مخزن و خروجی تمرینی GitHub Pages از V16 استفاده می‌کنند. خروجی عادی cPanel و ساخت متصل به API نسخهٔ معتبر V15 را انتخاب می‌کنند. بازگشت مستقل دریا در خروجی وب با `--helia-preview --no-darya-preview` انجام می‌شود. فایل‌های V14 و V15 و نسخهٔ قبلی پیشی با هش ثبت‌شده در دسترس‌اند. خروجی PWA مانیفست، پرتره، فریم‌های Lite و اطلس اختصاصی Runner را از یک نسخه می‌گیرد. [موجودی و بازگشت V15](legacy-inventory.json)

در Chromium با موبایل شبیه‌سازی‌شده، مسیر V15 → V16.0 → V15 از دکمهٔ به‌روزرسانی PWA اجرا شد. انتخاب دریا و هش اطلس V15 بعد از بازگشت بازیابی شدند. پرش دوم در Dino Run Ultimate با ورودی لمس شبیه‌سازی‌شده هم اجرا شد. [گزارش به‌روزرسانی و بازگشت](pwa-rollover.json)

هر هفت بازی در Chromium 156 با نمای ۱۴۴۰×۹۰۰ و نمای موبایل ۳۹۰×۸۴۴ و DPR ۲ اجرا شدند. آزمون مرورگر انتخاب دریا، شروع و توقف حرکت، راه‌رفتن و خزیدن در هشت جهت، دنبال‌کردن پیشی، اسپرینت، پرش، فرود، عبور از زیر مانع و Dino Run آفلاین را ثبت کرد. همهٔ ۹۸۱ آزمون JavaScript و اعتبارسنجی‌های بستهٔ استاتیک، PWA و حرکت مشترک گذشتند. [گزارش مرورگر](browser-checks.json) · [حرکت در Open World](open-world-mobile.webp) · [اسلاید در Dino Run](dino-run-mobile.webp)

ضربهٔ Cat Swipe و Companion Boost روی شیت مرجع، نشانه‌های تصویری کاراکتر هستند. بررسی سازگاری با پیوست Combat Universe در محدودهٔ ظاهر و مسیر دارایی انجام شده است. پیاده‌سازی مکانیک و موازنهٔ آن‌ها در دامنهٔ این نسخه قرار ندارد.

تأیید هنری مستقل، آزمون روی Android و iPhone فیزیکی، و بررسی تطبیقی کامل چهره و حرکت برای گواهی نهایی تولید باز هستند. وضعیت پیش‌نمایش بر بررسی خودکار اطلس‌ها و شواهد مرورگر رومیزی و موبایل شبیه‌سازی‌شده تکیه دارد.

## بازتولید

```sh
npm ci
npm run build:darya:v16
npm run build:static -- --darya-preview
DEMIAN_QA_SITE=_site npm run test:darya:browser
```

`build:darya:v16` با Pillow اجرا می‌شود. شیت‌های مرجع حرکت Open World و Dino Run در کنار Master نگهداری شده‌اند. اندازه، تعداد فریم‌های متمایز در هر کیفیت، مسیر اتصال ژست‌ها، راستای صورت و ارتفاع اسلاید از پیکسل‌های دیکدشده اندازه‌گیری می‌شوند.

## Integration notes

The static practice build resolves Darya V16, its runner atlas, and Pishi together. The default source roster resolves V15. The preview reuses the movement, collision, and scoring contracts, and the prior portable V15 files remain available to older clients. The production art gate requires independent review and physical Android and iPhone evidence.

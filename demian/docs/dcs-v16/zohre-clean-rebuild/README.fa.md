<div dir="rtl">

# زهره DCS V16.2

طرح زهره از شیت `Zohre Retro Arcade Character Sheet.webp` بازسازی شد. موهای موج‌دار قهوه‌ای تیره با چتری، چشم‌های قهوه‌ای، یقهٔ سفید زیر بافت قرمز یقه‌هفت، شلوار زغالی و کفش‌های مشکی از همان مرجع می‌آیند. تصویر ورودی با هش موجود در پروندهٔ زهره مطابقت دارد. توصیف بسته، هش مرجع و منشأ هر ژست را ثبت می‌کند. شناسهٔ بازی `zohre` و شمارهٔ بستهٔ اجرایی ۱۶ هستند. ۱۶٫۲ شناسهٔ بازبینی هنری است. [شیت‌ها و منشأ](../../../sources/zohre-v16-rebuild/layout.json) · [توصیف بسته](../../../sources/zohre-v16-rebuild/runtime/candidate.json)

| مسیر | خروجی قابل بازبینی |
| --- | --- |
| Open World، After Hours و Café Rush | حرکت هشت‌جهته، ایستادن، چشمک، راه‌رفتن، دویدن، اسپرینت، برخاستن، اوج، سقوط، فرود، خم‌شدن، اسلاید، خزیدن و ژست‌های تعامل، سلام و جشن |
| Dino Run | ۲۴ ژست متمایز برای هر چرخهٔ دویدن و اسپرینت در هر جهت، هشت ژست اسلاید، پرش، فرود و بازگشت به اولین تماس دویدن |
| Café Critters، Coffee Crash و Café Drift | پرترهٔ تمام‌قد تازه در رابط و انتخاب زهره در هر بازی |
| چهره و کیفیت نمایش | برش چهره در وضوح منبع و شش کیفیت Lite، Compact، Runtime، Mobile، Desktop و Detail |

۱۵ شیت شفاف شامل ۲۸۰ ژست منبع از ImageGen تولید شد. چرخه‌های راه‌رفتن، دویدن و اسپرینت Open World هرکدام هشت ژست متمایز در هر جهت دارند. جهت‌های چپِ حرکت از قرینهٔ نمای مربوط به راست ساخته شدند. در چرخش ایستاده، نماهای جنوب‌غربی، غربی و شمال‌غربی در شیت منبع وجود دارند. نمای شرقی ایستاده از قرینهٔ نیم‌رخ تولیدشده به چپ می‌آید. پروندهٔ منشأ، قرینه‌ها و زمان نگه‌داشتن ژست‌های مشترک را قابل بررسی می‌کند. [مقایسهٔ هشت نما](turnaround-comparison.webp) · [ژست‌های Dino Run](runner-poses.webp)

محور اتکای `(0.50, 0.94)`، دورهٔ زمانی کلیپ‌های موجود، قواعد حرکت، برخورد و امتیازدهی از V16 فعلی حفظ شده‌اند. ارتفاع نمایان اسلاید Dino Run در هر دو جهت ۳۲٫۹۴ واحد است و در ارتفاع ۳۵ واحدی برخورد جا می‌شود. مصرف رمزگشایی اطلس Lite حدود ۰٫۹۲ MiB و اطلس Dino Run حدود ۱٫۶۹ MiB است. این مقادیر از پیکسل‌های اطلس محاسبه شده‌اند. [اندازه‌ها و شمار ژست‌ها](atlas.json)

## آزمون و پذیرش

- اجرای هر هفت بازی در Chromium 158 با رندر نرم‌افزاری در نمای رومیزی ۱۴۴۰×۹۰۰ و نمای لمسی شبیه‌سازی‌شدهٔ ۳۹۰×۸۴۴ گذشت. آزمون شامل هشت جهت Open World، ورودی صفحه‌کلید و لمس برای پرش و اسلاید، انتخاب پایدار زهره و مکث/ادامه بود. [گزارش مرورگر](browser.json)
- ارتقا و بازگشت روی یک مبدأ در هر دو نما هش اطلس قبلی Open World را بازیابی کردند. دوازده دارایی V14 در هر نما با هش ثبت‌شده مطابقت داشتند. دانلود آفلاین Dino Run در نشست تازه و اجرای آن پس از قطع شبکه گذشت. [تصویر Open World موبایل](world-390.webp) · [تصویر Dino Run موبایل](runner-390.webp)
- اعتبارسنجی V16، لایه‌های رابط، نسخهٔ ابزارهای پروژه، motion، ساخت و خروجی پایهٔ PWA گذشتند. از ۹۷۹ آزمون JavaScript، ۹۷۰ گذشتند. ۹ آزمون استقرار cPanel و PHP در محیط محلی خطا دادند. CI بررسی مستقل همان کامیت را اجرا می‌کند. [پروندهٔ پذیرش](acceptance.json)

نسخهٔ ۱۶٫۲ برای بازبینی آماده است. بازبینی مستقل چهره و هم‌خوانی نماها، آزمون فیزیکی Android Chrome و iPhone Safari/PWA، کارایی و زمان‌بندی روی دستگاه و تکمیل شمار ژست‌ها و ماتریس گذار Open World برای پذیرش باقی مانده‌اند. هدف راه‌رفتن ۱۲ تا ۱۶ و هدف دویدن و اسپرینت ۱۶ تا ۲۴ ژست در هر جهت است. [معیارهای V16](../../character-standards/DCS-V16-ULTIMATE-MASTER-PROMPT.md) · [پروندهٔ پذیرش](acceptance.json)

پسوند DCS-V16-C برای بازبینی استاندارد مطالعه شد. توسعهٔ بستهٔ مبارزه زیر همان مسیر جداگانه دنبال می‌شود. [استاندارد Combat](../../character-standards/DCS-V16-C-ULTIMATE-COMBAT-MASTER-PROMPT.md)

</div>

## Build and play the review candidate

Run from `demian/`. The preview lives in a separate static build with the regular game loaders and the candidate assets.

```sh
npm ci
python3 -m pip install Pillow
python3 tools/build_zohre_v16_rebuild.py --verify
npm run build:static
python3 tools/build_zohre_v16_rebuild.py --preview /tmp/demian-zohre-v16-2
npx playwright install chromium --only-shell
DEMIAN_QA_ZOHRE_ART_REVISION=16.2 node tools/check_zohre_v16.mjs /tmp/demian-zohre-v16-2 storage/app/qa/zohre-v16-2 _site 16
python3 -m http.server 8000 --directory /tmp/demian-zohre-v16-2
```

Repack the committed source boards with `python3 tools/build_zohre_v16_rebuild.py`. The candidate stays outside the production registry and the portable release until DCS acceptance.

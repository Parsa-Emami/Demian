# DCU-19 — طراحی و حرکت رزمی در Practice

نسخهٔ قابل‌بازی `2.23.0`، بستهٔ `640a69306ccb7f28`، منبع `b4f0d23f6888c418c0ef7ed36a2cebe2df2e0b73`. مبنای مقایسه `3ec82732ef5f8f57f4521ff57077bd0d4b9cc861` است. این تغییر از کار قبلی در PR #278 برای زیرساخت لایه‌ای و آزمون‌های بازی استفاده می‌کند و با هلیا ۱۶٫۷ در main سازگار است.

## طراحی شخصیت‌ها

هلیا ۱۶٫۷، ارسل و دریا از اطلس‌های اختصاصی فعلی خودشان استفاده می‌کنند. برای ۲۳ شخصیت دیگر، [مشخصات اختصاصی](../../../sources/combat/roster-v2/fighters.json) شامل تناسب، پوشش، ویژگی چهره، گارد و ترکیب ۹ حمله است. کد تولید تصویر، چهره و مو را برای هر سمت با سه حالت صورت، لایهٔ پشت مو و همراه دندلوکس از روی طرح پیکسلی می‌سازد. اطلس عمومیِ شخصیت‌ها فقط مرجع هویت و هش است. در این بسته هیچ پیکسل صورت از فریم قدیمی بریده نمی‌شود.

- کلیدهای حمله برحسب سبک، دست یا پای پیشرو، میزان خم‌شدن، جمع‌کردن بدن و زمان بازگشت تعیین می‌شوند. زمان برخورد، لغو حرکت و آسیب از قوانین موجود می‌آید. دامنه و قدرت مبارزه بین شخصیت‌ها برابر مانده‌اند.
- مسیرهای پرش، راه‌رفتن و واکنش‌ها از اسکلت و منحنی‌های پایهٔ مشترک استفاده می‌کنند. شکل مفاصل، بال، آستین، وضعیت دست و طول گام به تنظیمات شخصیت وابسته‌اند. افکت تماس از دست یا پای فعال تا انتهای برد حرکت ترسیم می‌شود.
- پایان دور، حرکت پیروزی یا شکست را در ۳۶ گام نمایشی کامل می‌کند. ساعت مبارزه و دادهٔ بازپخش در این گام‌ها متوقف‌اند. با کاهش حرکت، ژست نهایی مستقیماً نمایش داده می‌شود.
- برای مصرف حافظه، در زمان اجرا تنها ۲۴ فریم هر مبارز روی بوم کش می‌شوند. بستهٔ اختیاری از فهرست فشردهٔ داده‌های لازم سه شخصیت مرجع استفاده می‌کند. داده‌های اصلی و هش‌های مرجع هلیا دست‌نخورده‌اند. اگر تصویر رزمی بارگذاری نشود، راه جایگزین قبلی فعال می‌ماند.

## اطلس و فایل‌های بازبینی

[گروه اول در دو جهت](dcu19-masters/roster-1.webp) · [گروه دوم در دو جهت](dcu19-masters/roster-2.webp) · [اجرای آفلاین تیام](dcu19-masters/mobile-offline-roster.jpg)

[راهنمای شیت‌ها](dcu19-masters/sheets/index.json) شامل هندسهٔ خانه‌ها و زمان‌بندی نسخه‌های ۱ و ۲ است. هر شیت ۸۹۰ فریم در پروفایل lite دارد. ابتدا ۴۴۵ فریم چپ و سپس ۴۴۵ فریم راست، به ترتیب شمارهٔ خانه از صفر در ۳۰ ستون. هر ردیف داده مختصات محلی دو دست، محل افکت و صفر تا دو نقطهٔ تماس پا را ثبت می‌کند. پوشهٔ شیت‌ها فقط برای بازبینی است. در خروجی بازی، همین فریم‌ها از دادهٔ لایه‌ای روی دستگاه ساخته می‌شوند.

| شخصیت | تصویر کامل | ثبت فریم‌ها |
| --- | --- | --- |
| ainaz | [WebP](dcu19-masters/sheets/ainaz.webp) | [JSON](dcu19-masters/sheets/ainaz.json) |
| amin | [WebP](dcu19-masters/sheets/amin.webp) | [JSON](dcu19-masters/sheets/amin.json) |
| amirreza | [WebP](dcu19-masters/sheets/amirreza.webp) | [JSON](dcu19-masters/sheets/amirreza.json) |
| dandelox | [WebP](dcu19-masters/sheets/dandelox.webp) | [JSON](dcu19-masters/sheets/dandelox.json) |
| elaheh | [WebP](dcu19-masters/sheets/elaheh.webp) | [JSON](dcu19-masters/sheets/elaheh.json) |
| hanna | [WebP](dcu19-masters/sheets/hanna.webp) | [JSON](dcu19-masters/sheets/hanna.json) |
| hannaneh | [WebP](dcu19-masters/sheets/hannaneh.webp) | [JSON](dcu19-masters/sheets/hannaneh.json) |
| hossein | [WebP](dcu19-masters/sheets/hossein.webp) | [JSON](dcu19-masters/sheets/hossein.json) |
| iman | [WebP](dcu19-masters/sheets/iman.webp) | [JSON](dcu19-masters/sheets/iman.json) |
| kiana | [WebP](dcu19-masters/sheets/kiana.webp) | [JSON](dcu19-masters/sheets/kiana.json) |
| marjan | [WebP](dcu19-masters/sheets/marjan.webp) | [JSON](dcu19-masters/sheets/marjan.json) |
| mobina | [WebP](dcu19-masters/sheets/mobina.webp) | [JSON](dcu19-masters/sheets/mobina.json) |
| mohana | [WebP](dcu19-masters/sheets/mohana.webp) | [JSON](dcu19-masters/sheets/mohana.json) |
| mojtaba | [WebP](dcu19-masters/sheets/mojtaba.webp) | [JSON](dcu19-masters/sheets/mojtaba.json) |
| mori | [WebP](dcu19-masters/sheets/mori.webp) | [JSON](dcu19-masters/sheets/mori.json) |
| negar | [WebP](dcu19-masters/sheets/negar.webp) | [JSON](dcu19-masters/sheets/negar.json) |
| rez | [WebP](dcu19-masters/sheets/rez.webp) | [JSON](dcu19-masters/sheets/rez.json) |
| sadro | [WebP](dcu19-masters/sheets/sadro.webp) | [JSON](dcu19-masters/sheets/sadro.json) |
| setayesh | [WebP](dcu19-masters/sheets/setayesh.webp) | [JSON](dcu19-masters/sheets/setayesh.json) |
| tiam | [WebP](dcu19-masters/sheets/tiam.webp) | [JSON](dcu19-masters/sheets/tiam.json) |
| uzudi | [WebP](dcu19-masters/sheets/uzudi.webp) | [JSON](dcu19-masters/sheets/uzudi.json) |
| yalda | [WebP](dcu19-masters/sheets/yalda.webp) | [JSON](dcu19-masters/sheets/yalda.json) |
| zohre | [WebP](dcu19-masters/sheets/zohre.webp) | [JSON](dcu19-masters/sheets/zohre.json) |

## آزمون و بازتولید

- [گزارش رندر](dcu19-masters/rig-report.json) برای ۲۳ شخصیت، دو جهت، ۴۴۵ فریم در هر سمت و شش کیفیت، ۱۲۲٬۸۲۰ نمونه دارد. فریم خالی یا چسبیده به لبه دیده نشد. بیشترین اختلاف عمودی لبهٔ پایین تصویر با تکیه‌گاه در فریم‌های دارای تماس یک پیکسل بود. سقف آزمون دو پیکسل است. این مقدار سنجهٔ لغزش افقی پا نیست. بزرگ‌ترین بوم کش ۴٬۸۵۲٬۲۲۴ بایت از سقف ۵ میبی‌بایت بود.
- [خواندن مجدد شیت‌ها](dcu19-masters/sheet-report.json) محتوای ۲۰٬۴۷۰ خانه، مختصات و هش‌ها را پس از فشرده‌سازی بدون افت آزمود. ۴۶ توالی جهت‌دار متفاوت بودند. ۴۲ توالی شامل حرکات هنری ذخیره‌شده نیز هست.
- در ۵٬۷۰۴ فریم از هشت حملهٔ زمینی در دو جهت، مختصات نقطهٔ اتکای پای عقب نسبت به محور شخصیت جابه‌جایی نداشت. برای هر فریم، در بازهٔ دو پیکسل بالای خط زمین تا خود خط، در همان ستون پیکسل با آلفای بالاتر از ۱۰۰ وجود داشت. این آزمون مربوط به شیت lite است. خطای عمودی یک پیکسلی برای نمونه در [خانهٔ صفر آیناز](dcu19-masters/sheets/ainaz.webp)، حالت ایستاده به چپ، ثبت شد. این بررسی شامل جابه‌جایی پا در مختصات جهانی هنگام دویدن نیست.
- [آزمون مرز برخورد](dcu19-masters/contact.json) برای هر ۲۶ شخصیت در هر دو سمت، در نسخهٔ اول ۷۲۸ و در نسخهٔ دوم ۹۳۶ سناریو دارد. فاصله بر اساس مرکز دو مبارز با واحد صحیح جهان است. آخرین فاصلهٔ مؤثر برابر مجموع برد و نیم‌عرض باس منهای یک است. تماس دقیق لبه‌ها آسیب ندارد. برای نمونه ضربهٔ سبک از فاصلهٔ ۸۹ با اولین فریم فعال شمارهٔ ۳ آسیب می‌زند و در فاصلهٔ ۹۰ خطا می‌رود. زمان برخورد نسبت به شروع حمله است و شمارهٔ فریم از صفر آغاز می‌شود. آزمون، وضعیت حمله را مستقیماً برای داوری در شبیه‌ساز تنظیم می‌کند، یک گام قبل و هنگام برخورد را می‌سنجد، از تکرار آسیب جلوگیری می‌کند و نقطهٔ افکت را با دادهٔ شیت‌های جدید تطبیق می‌دهد. این آزمون از هندسهٔ اطلس‌های سه مرجع استفاده می‌کند. تصاویر واقعی جداگانه در مرورگر آزموده شدند.
- [گزارش بازی](dcu19-masters/browser-report.json) شامل ۷۸ پرش، پنج حرکت رو به چپ برای هر شخصیت، لمس هم‌زمان، دستهٔ شبیه‌سازی‌شده، صفحه‌کلید، بازپخش، فریم پایانی، بازگشت به جهان و بارگذاری مجدد آفلاین است.
- برای ۲۳ شخصیت و هلیای مرجع، ۱۶۸ جفت نمونه با ورودی و بذر ۴۲ در نسخهٔ پایه و فعلی مقایسه شدند. موقعیت و جهت در تمام جفت‌ها یکسان بود. هر جفت تصویر از لایهٔ ترسیم بازیکن در مقیاس دوبرابر و با محور ثابت گرفته شده است. [گروه اول](dcu19-masters/matched-1.webp) · [گروه دوم](dcu19-masters/matched-2.webp) · [گروه سوم](dcu19-masters/matched-3.webp) · [گروه چهارم](dcu19-masters/matched-4.webp)
- ۶۱ آزمون رزمی موفق. از ۱۱۰۸ آزمون اجرای کامل محلی، ۱۰۹۹ مورد موفق و ۹ آزمون بسته‌بندی و استقرار به علت نبود PHP CLI ناموفق بودند. هر ۹ مورد در [اجرای ۸۰ آزمون روی GitHub](https://github.com/Parsa-Emami/Demian/actions/runs/49069217625/job/150938629383) برای کامیت `db127984` موفق شدند. آزمون‌های بستهٔ نهایی، لایه‌های رابط، حرکت، صحت فایل‌ها، PWA و بارگذاری تب قدیمی و جدید جداگانه اجرا شدند.

### کارایی

[اندازه‌گیری تیام](dcu19-masters/performance.json) با Chromium نرم‌افزاری در اندازهٔ ۳۹۰×۸۴۴، DPR 2، سرور محلی و Service Worker غیرفعال انجام شد. هر بار ۲۴۰ گام برای سه پرش، دو ضربه و یک جاخالی اجرا شد. آماده‌سازی از شروع پیمایش تا آماده‌شدن شخصیت است. حافظه فقط heap جاوااسکریپت است. برای هر نسخه یک اجرای سرد و یک اجرای گرم انجام شد. این نمونه برای نتیجه‌گیری آماری و تأیید دستگاه فیزیکی کافی نیست.

| شاخص | 2.21.0 | 2.23.0 |
| --- | ---: | ---: |
| هستهٔ آفلاین، بایت | 23,625,907 | 23,625,907 |
| بستهٔ مبارزه، بایت | 2,025,371 | 1,733,128 |
| آماده‌سازی سرد / گرم، میلی‌ثانیه | 743 / 668 | 693 / 820 |
| فریم در ثانیه سرد / گرم | 60 / 60 | 59.75 / 59.75 |
| صدک ۹۵ زمان گام و ترسیم سرد / گرم، میلی‌ثانیه | 3.7 / 3.7 | 4 / 3.7 |
| حافظهٔ سرد / گرم، بایت | 8,558,593 / 8,298,536 | 8,783,224 / 8,784,243 |

برای بازتولید در پوشهٔ demian وابستگی‌های مخزن و Chromium، Pillow و PHP CLI را آماده کنید. BASELINE مسیر پوشهٔ playable از کامیت مبناست. برای ساخت، آرشیو ماژول‌های منتشرشده مانند روند انتشار لازم است.

```sh
python tools/combat/pack_roster_rigs.py --verify
node --test tests/js/combat/*.test.js
npm run test:ci
npm run validate:final
npm run validate:ui-layers
npm run validate:motion
npm run validate:skills
VITE_DEMIAN_COMBAT_PREVIEW=1 DEMIAN_PUBLIC_ORIGIN=https://demiancafe.ir DEMIAN_REQUIRE_COMPAT_ARCHIVE=true npm run build:static -- --helia-v16-7-preview
python tools/check_helia_v167.py --site _site
npm run validate:static-assets
npm run validate:build
npm run test:versioned-rollover:browser
export DEMIAN_QA_REPORT_DIR="$PWD/storage/app/qa/masters"
DEMIAN_QA_SITE="$PWD/_site" node tools/combat/check_roster_rigs.mjs --all --sheets
python docs/combat-universe/acceptance/dcu19-masters/verify_sheets.py
node docs/combat-universe/acceptance/dcu19-masters/contact.mjs
node tools/combat/check_boss_arena.mjs
node docs/combat-universe/acceptance/dcu19-masters/measure.mjs "$BASELINE" _site
```

Applied project guidance includes router, create-game-assets, threejs-scene-setup, game-feel and performance-optimization. Fixed-step gameplay, Canvas 2D, shared semantic controls and the existing three.js version are retained.

## معیارهای پذیرش در Boss Arena Practice

| معیار | وضعیت | شواهد و محدوده |
| --- | --- | --- |
| DCU-NEXT-01 | PASS | [ورودی مشترک](DCU-19-JOYSTICK-FOUNDATION.md)، لمس هم‌زمان، صفحه‌کلید و دستهٔ شبیه‌سازی‌شده |
| DCU-NEXT-02 | PASS | آزمون‌های خودکار و [گزارش مرورگر](dcu19-masters/browser-report.json) برای برگشت جهت، لغو لمس و پرش |
| DCU-NEXT-03 | PASS | دو نسخهٔ بازپخش در ۶۰ هرتز، گام‌های پایان دور و [مرز اصابت](dcu19-masters/contact.json) |
| DCU-NEXT-04 | BLOCKED | [دادهٔ فریم‌ها](dcu19-masters/sheets/index.json) و آزمون شش پروفایل موجود است. پذیرش مستقل تناسب و هویت تمام شخصیت‌ها باقی است. |
| DCU-NEXT-05 | BLOCKED | [اندازه‌گیری تکیه‌گاه](dcu19-masters/sheet-report.json) و مقایسه با هلیا موجود است. داوری حرکت، از جمله گام‌برداری در مقیاس جهان، باقی است. |
| DCU-NEXT-06 | BLOCKED | آزمون محل افکت و کاهش حرکت موفق است. خوانایی تصویر و صدا در پلی‌تست مستقل بررسی نشده است. |
| DCU-NEXT-07 | BLOCKED | [مقایسهٔ کارایی مرورگر](dcu19-masters/performance.json) موجود است. وضعیت آزمون گوشی فیزیکی و داوری مستقل NOT_TESTED است. |

## موارد باز

این بسته مربوط به مبارزهٔ دوبعدی در Practice است. طراحی هشت‌جهتهٔ جهان و Runner تغییری نکرده‌اند. بررسی هنری مستقل، پلی‌تست انسانی نگهبان و اجرای همین نسخه روی Android و iPhone فیزیکی همچنان باز است. پذیرش DCU-17 و بنیادهای DCU-19 برای گسترش به ده باس طبق [نقشهٔ راه](../DCU-MASTER-ROADMAP.md) لازم است. Ranked، امتیاز، دادهٔ مالی و سرور تغییر نکرده‌اند.

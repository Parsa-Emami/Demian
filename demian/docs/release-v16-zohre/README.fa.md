<div dir="rtl">

# زهره · نامزد DCS V16

بازطراحی از شیت ارسالی `42846.webp` انجام شد. موهای موج‌دار قهوه‌ای تیره با چتری، چشم‌های قهوه‌ای، بافت قرمز یقه‌هفت روی یقهٔ سفید، شلوار زغالی و کفش مشکی پلتفرم ویژگی‌های ثابت طرح‌اند. هش فایل ارسالی در [توصیف بسته](../../public/assets/characters/zohre/candidate-v16/candidate.json) ثبت شده است. تصویر ارسالی در خروجی وب قرار ندارد.

![نمای هشت‌جهتهٔ زهره در دو نسخه](turnaround.png)

## پوشش

| مسیر | دارایی و شواهد |
|---|---|
| انتخاب کاراکتر | پرترهٔ V16 و شناسهٔ ثابت `zohre`. انتخاب پس از بازگشت به V14 در مرورگر حفظ شد. |
| Open World | نمای ایستادن، راه‌رفتن، دویدن و خزیدن هشت‌جهته، ژست‌های تازهٔ سلام، تعامل و برد، و ژست‌های اختصاصی Dash در شرق و غرب. هشت جهت راه‌رفتن در بازی مشاهده شد. |
| Dino Run | اطلس اختصاصی برای نمای جانبی چپ و راست با دویدن و اسپرینت مجزا و ژست‌های پرش، فرود و سرخوردن. پرش و سرخوردن با کیبورد دسکتاپ و لمس شبیه‌سازی‌شده اجرا شد. |
| After Hours و Café Rush | اطلس V16 بازیکن با هش یکسان تصویر و اطلس در هر دو نما بارگذاری شد. |
| Café Critters، Coffee Crash و Café Drift | راه‌اندازی و بازگشت به منو با انتخاب زهره آزموده شد. شواهد این سه بازی محدود به راه‌اندازی و بازگشت به منوست. |
| Fighting و Platformer | در فهرست بازی‌های فعال کاتالوگ وجود ندارند. بسته‌های کامل این دو حالت تولید نشده‌اند. |

ژست‌های تازهٔ زهره از شش شیت جدید استخراج شده‌اند. برش بر اساس اجزای متصل کانال آلفا انجام می‌شود و برای هر شیت یک مقیاس ثابت اعمال می‌شود. معکوس‌سازی نماهای لازم پس از بررسی پوشش و نبود اکسسوری نامتقارن انتخاب شد. شناسهٔ شیت و سلول، جهت قرینه، مقیاس و شناسهٔ فریم‌های قدیمی در توصیف بسته ثبت شده‌اند. بخشی از حرکات Open World، از جمله چشمک، پرش، فرود، بعضی جهت‌های Dash و سرخوردن، از ژست‌های زهرهٔ V14 استفاده می‌کنند. تعداد ژست‌های فیزیکی جدید و استفاده‌های مجدد در همان توصیف جداگانه قابل بررسی است.

محور کف پا `(0.5, 0.94)` و مقیاس ایستادهٔ زهره حفظ شده‌اند. تنظیمات فیزیک، برخورد و امتیاز از همان قرارداد بازی استفاده می‌کنند. کنترل‌های بازنشستهٔ مبارزه در بازی فعال نیستند.

[پیش‌نمایش متحرک دویدن، اسپرینت، پرش و سرخوردن](runner-motion.gif) از فریم‌های اطلس Dino Run ساخته شده است.

## آزمون و وضعیت انتشار

- اعتبارسنجی فنی، شش کیفیت Open World، بستهٔ Dino Run، آلفا، فاصلهٔ لبه از سلول، منابع، هش تصویر و اطلس، محور پا و همسانی توالی فریم‌ها را بررسی کرد. بلندترین فریم سرخوردن ۳۷ پیکسل در سلول ۹۶ پیکسلی است.
- [نتایج مرورگر](browser.json) مربوط به Chromium با رندر نرم‌افزاری در اندازه‌های ۱۴۴۰×۹۰۰ و ۳۹۰×۸۴۴ است. این آزمون‌ها دستگاه فیزیکی را پوشش نمی‌دهند. تصویرهای بازی در [Open World](world-390.webp) و [Dino Run](runner-390.webp) ثبت شده‌اند.
- ساخت استاتیک، صحت بستهٔ PWA، سازگاری ماژول‌های هش‌شده، کنترل لایهٔ رابط و اعتبارسنجی بسته‌های V14 و V15 پاس شدند. بازبینی فنی بستهٔ نامزد هلیا نیز پس از ادغام تغییرات هم‌زمان پاس شد. مجموعهٔ محلی JavaScript شامل ۹۳۶ قبولی و همان ۹ شکست محیطی نسخهٔ مبنا در آزمون‌های PHP و cPanel بود.
- قطع پیش‌نمایش در بارگذاری مجدد مرورگر، اطلس V14 را با همان انتخاب زهره بازیابی کرد. توصیف بسته شامل هش و اندازهٔ دارایی‌های قبلی و SHA مبناست. آزمون بازگشت آفلاین و آزمون کش مختلط انجام نشده‌اند.
- وضعیت بسته `active: false` است. خروجی عادی `playable/` با V14 ساخته می‌شود و دارایی‌های نامزد را منتشر نمی‌کند. آزمون گوشی فیزیکی، تأیید هنری مستقل، ارزیابی کارایی روی دستگاه واقعی، پوشش کامل انیمیشن‌های هدف و تأیید کامل مهاجرت برای فعال‌سازی باقی مانده‌اند.

</div>

## Reproduce locally

From `demian/`, install the character-art dependencies and the package-lock dependencies. Rebuild and validate the candidate. Run the optional build on loopback and open it with the V16 preview query.

```sh
python3 -m pip install -r tools/requirements-character-art.txt
npm ci
python3 tools/build_zohre_v16.py
python3 tools/validate_zohre_v16.py --comparison docs/release-v16-zohre/turnaround.png
VITE_DEMIAN_ZOHRE_V16_PREVIEW=1 npm run build:static
python3 -m http.server --bind 127.0.0.1 --directory _site 8080
```

Use [the local V16 preview](http://127.0.0.1:8080/?zohre-pack=v16) and select زهره. Reload the root URL to use V14. The preview build is opt-in and only resolves V16 on loopback. For browser evidence, run `node tools/check_zohre_v16.mjs _site` with Playwright Chromium installed or set `DEMIAN_BROWSER_EXECUTABLE` to a Chromium executable.

Artwork batches used the supplied reference for the eight views and character identity, then used the turnaround for matching front/back, diagonal, runner and café poses. Each generation prompt locked the face, hair, costume, pixel style and silhouette and asked for isolated sets on transparent backgrounds. The candidate build performs deterministic cropping, frame placement and atlas packing from the archived batches.

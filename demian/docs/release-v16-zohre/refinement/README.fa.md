<div dir="rtl">

# بازطراحی زهره بر اساس DCS V16 Ultimate

زهره با همان شناسهٔ `zohre` و از روی شیت مرجع کاربر بازطراحی شد. موهای موج‌دار قهوه‌ای تیره، چتری، چشم‌های قهوه‌ای، بافت قرمز یقه‌هفت روی پیراهن سفید، شلوار زغالی و کفش مشکی در شیت‌های جدید حفظ شده‌اند. هش مرجع، پرامپت‌های تولید، برش هر سلول و مقیاس هر شیت در [اطلاعات منابع](../../../public/assets/characters/zohre/source-v16/refinement/layout.json) ثبت شده‌اند.

| مسیر | تغییر در طرح تازه |
| --- | --- |
| Open World، After Hours و Café Rush | اسپرینت، ژست‌های پرش و فرود، خم‌شدن و اسلاید در هشت جهت. چشمک در نماهای روبه‌رو و سه‌رخ، ژست برد، سلام و برداشتن شیء. ایستادن، راه‌رفتن، دویدن و خزیدن فریم‌های ثبت‌شدهٔ V16 را بازاستفاده می‌کنند. |
| Dino Run | دویدن و اسپرینت هرکدام ۸ ژست متمایز روبه‌راست و ۸ قرینهٔ روبه‌چپ دارند. برخاستن، اوج، سقوط، فرود و سه ژست اسلاید در اطلس جانبی ثبت شده‌اند. آخرین فریم فرود، اولین تماس دویدن است. |
| Café Critters، Coffee Crash و Café Drift | تصویر تمام‌قد روبه‌رو از شیت جدید. |
| Fighting و Platformer | بسته‌های کامل در این بازبینی تولید نشده‌اند. رجیستری فعلی بازی قابل‌اجرایی با این دو موتور ندارد. |

![مقایسهٔ دویدن و اسپرینت زهره](runner-comparison.webp)

![هشت جهت اسپرینت، پرش، فرود و اسلاید](world-poses.webp)

[مقایسهٔ دوبرابری برش سر در شش کیفیت](face-detail-2x.webp) از پیکسل‌های واقعی اطلس در نمای روبه‌رو استفاده می‌کند. این نمونه برای مرور بصری آماده است. حداقل جزئیات قابل‌قبول و پایداری ویژگی‌های چهره در هر فریم طبق بخش ۵۹ هنوز تأیید نشده‌اند.

برای Dino Run، ژست‌های بلندتر اسلاید کنار گذاشته شدند. بلندترین ژست باقی‌مانده ۴۰ پیکسل در سلول ۹۶ پیکسلی است، معادل حدود ۳۴٫۵ واحد نمایش بازی در برابر ارتفاع ۳۵ واحدی برخورد اسلاید. مقیاس مرجع ایستاده و محور `(0.50, 0.94)` در تمام کیفیت‌ها ثابت‌اند. ابعاد و شمار ناحیه‌های واقعی از [توصیف بسته](../../../public/assets/characters/zohre/candidate-v16/refinement/candidate.json) قابل بررسی است. تخمین حافظهٔ رمزگشایی Lite برابر ۲٬۵۰۶٬۷۵۲ بایت است. این مقدار از ابعاد اطلس به دست آمده و اندازه‌گیری روی دستگاه نیست.

## وضعیت پذیرش

طرح تازه در مسیر کاندیدای V16 و با وضعیت غیرفعال ثبت شده است. انتشار عمومی همچنان از بازبینی قبلی V16 استفاده می‌کند. ۱۸ فایل اصلی آن بازبینی در توصیف بازگشت با هش دقیق ثبت شده‌اند. ساخت قابل‌حمل و بستهٔ انتشار برای بررسی نسخهٔ فعال بازتولید شدند. بازتولید محلیِ پوشهٔ قابل‌حمل با آرشیو ناقص، ماژول‌های هش‌دار قدیمی را حذف می‌کرد. فایل‌های قابل‌حمل ثبت‌شده همان نسخهٔ سازگار را حفظ می‌کنند.

بازبینی مستقل هنری، آزمون Android و iPhone فیزیکی، اندازه‌گیری کارایی و پوشش همهٔ حرکت‌های هدف V16 هنوز بازند. تعداد فریم‌های اسپرینت Dino Run به هدف DCS نرسیده است. در جهت‌هایی با یک ژست اسلاید، آن ژست به اندازهٔ زمان ثبت‌شده نگه داشته می‌شود. جهت‌های آینه‌شده و فریم‌های بازاستفاده‌شده در منشأ فریم‌ها مشخص‌اند.

۶ کیفیت، اطلس Dino Run، هش منابع، برش و آلفا، هش‌های بازگشت و تولید دوبارهٔ عین فایل‌ها در محیط محلی تأیید شدند.

- [گزارش Chromium](browser.json) اجرای هفت بازی، راه‌رفتن در هشت جهت، ورودی پرش و اسلاید و بازگشت دقیق به بازبینی قبلی را در اندازه‌های ۱۴۴۰×۹۰۰ و ۳۹۰×۸۴۴ ثبت می‌کند.
- Dino Run با نسخهٔ کاندیدا در یک نشست تازه دانلود و پس از قطع شبکه اجرا شد. آزمون قبلی دانلود در همان نشست جابه‌جایی دو خروجی آزمایشی که مسیرهای یکسان داشتند، ناسازگاری اندازهٔ فایل را تشخیص داد. دانلود در نشست مهاجرت با URLهای غیرقابل‌تغییر همچنان نیاز به آزمون دارد.
- [Open World در موبایل شبیه‌سازی‌شده](world-390.webp) و [اسلاید Dino Run در موبایل شبیه‌سازی‌شده](runner-390.webp).

 اجرای سراسری JavaScript در نسخهٔ مبنا و نسخهٔ تغییر‌یافته، هرکدام ۹۳۶ قبولی و ۹ خطای یکسان مربوط به وابستگی‌های محیط PHP و cPanel داشتند.

</div>

## Reproduce the candidate

Run from `demian/` at the candidate commit.

```sh
python3 -m pip install -r tools/requirements-character-art.txt
python3 tools/build_zohre_v16_refinement.py
npm run validate:characters:v16
npm run build:static
git worktree add --detach /tmp/demian-zohre-preview HEAD
python3 tools/build_zohre_v16_refinement.py --preview-public /tmp/demian-zohre-preview/demian/public
(cd /tmp/demian-zohre-preview/demian && npm ci && npm run build:static)
npx playwright install chromium --only-shell
node tools/check_zohre_v16.mjs /tmp/demian-zohre-preview/demian/_site storage/app/qa/zohre-refinement _site 16
```

The preview uses local copies of the candidate with the existing runtime loaders. The static release excludes the candidate and the five source boards. Production promotion will need immutable revision URLs, a pointer change, and the remaining DCS acceptance evidence. The current public files also retain V14 rollback references.

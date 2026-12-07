# معماری و قرارداد اجرای مبارزه

## ADR-01 · مرز شبیه‌سازی

`GameRuntime` تنها ساعت بازی است. ورودی در هر تیک به یک mask با دو جهت مانعةالجمع و هفت عمل تبدیل می‌شود. `CombatSimulation` از seed، قوانین نسخه‌دار و فرمان همان تیک نتیجه می‌گیرد. مختصات برخورد، HP، توان، فشار، انرژی و شمارندهٔ تیک در دستگاه مختصات میدان نگه‌داری می‌شوند. کد شبیه‌سازی هیچ دسترسی به DOM، اندازهٔ نمایشگر، زمان سیستم، صدا یا انیمیشن ندارد.

```mermaid
flowchart TD
    Entry["Lobby / Open World"] --> Registry["GameRegistry"]
    Registry --> Session["BossArenaGame"]
    Input["InputRouter"] --> Clock["GameRuntime · 60 Hz"]
    Clock --> Sim["CombatSimulation"]
    Session --> Clock
    Sim --> AI["Guardian pattern data"]
    Sim --> Events["State and events"]
    Events --> Presentation["Canvas, HUD, audio"]
    Events --> Replay["Bounded local replay"]
    Replay --> Session
```

- ترتیب تیک: بافر ورودی و حرکت بازیکن، مشاهدهٔ فاصله و اجرای رفتار باس، جداسازی بدن‌ها، برخورد بازیکن، تغییر مرحله، برخورد باس، پرتابه، نتیجه. برخورد برندهٔ بازیکن اولویت دارد.
- مرحلهٔ برخورد از startup، active و recovery با تیک صحیح و بازهٔ نیمه‌باز تشکیل می‌شود. هر نمونهٔ حمله فقط یک برخورد مؤثر دارد. ورود به مرحله پرتابه را پاک و نبرد را برای ۷۲ تیک در حالت گذار نگه می‌دارد.
- ارتفاع و دامنهٔ ضربه در شبیه‌سازی تعریف می‌شوند. کلید ژست بصری از مرحلهٔ شبیه‌سازی خوانده می‌شود. تصویر نمی‌تواند damage یا invulnerability فعال کند.
- یک پرتابه، ۱۶ افکت صحنه و شش صدای کوتاه هم‌زمان سقف نسخهٔ تمرینی هستند. رندر از موقعیت گام قبلی و جاری استفاده می‌کند و نشانه‌ها را در کاهش حرکت حفظ می‌کند.

## ADR-02 · ثبت Preview و ماندگاری نسخه

`VITE_DEMIAN_COMBAT_PREVIEW=1` تنها راه ساخت ورودی تمرینی است. build عادی، مسیر کابینت و chunk و کپی استاتیک دارایی Preview را حذف می‌کند. مجوز هستهٔ بازی مستقل از رندر است. ثبت در GameRegistry یا GameCatalog مجوز مالی ایجاد نمی‌کند. تنظیمات شعبه یا `window` نمی‌توانند یک build عمومی را به Preview تبدیل کنند.

میدان از UI مشترک برای Pause، Restart، نمایش نتیجه و بازپخش استفاده می‌کند. کاراکتر از رجیستری و بستهٔ Lite بارگیری می‌شود. انتخاب داخل مبارزه به همان دور تعلق دارد. ورود از دنیا با `SavePointSystem` موقعیت را نگه می‌دارد. مسیر بازگشت به دنیا، مختصات ذخیره‌شده را با شبکهٔ مسیریابی و نقاط امن موجود بررسی می‌کند.

Export استاتیک از حضور chunk در Vite manifest برای بستهٔ اختیاری استفاده می‌کند. فایل‌های بسته فقط هنگام درخواست بازی دریافت می‌شوند، با کلید release توسط worker نگه‌داری می‌شوند و با «ذخیرهٔ بسته» برای تمرین آفلاین قابل استفاده‌اند. build عادی همان بسته‌های هفت بازی ثبت‌شده را عرضه می‌کند.

## ADR-03 · بازپخش، امتیاز و مرز اعتماد

فرمت `clockwork-practice-v1` یک شناسهٔ قوانین، seed صحیح ۳۲ بیتی، سختی مجاز، شمار تیک، هویت بصری کاراکتر و فهرستی از جفت‌های `[count, mask]` دارد. شمار تیک از ۱۰٬۸۰۰ بیشتر نمی‌شود. دو ردیف متوالی mask برابر و طول کوتاه/بلند رد می‌شوند. نتیجه با اجرای دوبارهٔ فرمان‌ها تا حالت پایان به دست می‌آید. نسخهٔ پخش محلی هیچ nonce، شمارهٔ بازیکن یا وضعیت رقابتی حمل نمی‌کند.

مرحلهٔ آیندهٔ Ranked مستلزم DTO، مالکیت نشست، seed سرور و نسخهٔ قوانین تحت کنترل Laravel است. پیاده‌سازی PHP باید با fixtureهای JS برای تمام نتیجه‌ها و مرز تیک‌ها مقایسه شود. پردازش خارج از سرویس موجود باید پیش از پذیرش روی cPanel اندازه‌گیری شود.

## مرزهای توسعه

| سیستم | مالک داده و رفتار |
| --- | --- |
| الگوی حمله و سختی | `ClockworkGuardian.js` و `CombatRules.js` |
| وضعیت نبرد و امتیاز | `CombatSimulation.js` |
| برخورد بدنه و ضربه | `CombatGeometry.js` |
| ورودی ثبت‌شده و بازسازی نتیجه | `CombatReplay.js` |
| مرحلهٔ نوبتی | قرارداد بر مبنای کنش و پنجرهٔ واکنش. ساعت مبارزهٔ نوبتی باید مستقل طراحی شود |
| پلتفرمر | هندسه و رویداد از هسته قابل استفاده است. اتاق، سکو، نقطهٔ ذخیره و کنترل هوایی به موتور مکان مجزا نیاز دارند |
| بقا و Bullet Hell | تعداد زیاد موجودیت به تست‌ هزینه و ظرفیت ثابت مستقل نیاز دارد |


## ADR-04 - Future joystick and character presentation contract (planned)

Status: accepted design direction; implementation and validation pending from the DCU-19 foundation pilot. Use the existing InputRouter and input contexts as the only device adapter boundary. Touch joystick owns one pointer ID, supports simultaneous independent action buttons and resets on cancellation, lifecycle interruption and disconnect. Physical gamepad stick and keyboard map into the same semantic direction/action representation. Apply radial deadzone and vector normalization before simulation sampling; project onto the legal horizontal axis for the existing Boss Arena. Do not silently change the existing binary movement mask or old replay outcomes. Analog speed or 2D vector semantics that affect simulation require an explicit new version, bounded quantized values, deterministic fixtures and compatibility validation.

Use existing fixed-step GameRuntime and CombatSimulation as the sole authority; the presentation resolves phase-aware character clips from state/events with stable logical canvas and identity. Separate bounded effects, interpolation and camera feedback from collision, damage, scoring and input windows. New combat packs must conform to DCS-V16-U 63.17 and DCS-V16-C DCU-NEXT-01..07. No new framework, engine upgrade, backend or Ranked activation is implied by this ADR.

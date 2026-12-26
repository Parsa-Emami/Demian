# نقشهٔ اجرایی Demian Combat Universe

[مسیر فانوس و معیار جاری هر ۵۰ فاز](CLASSIC-2D.fa.md) · شخصیت، باس و محیط دوبعدی. نسخه‌های آزمایشی کنار وضعیت پذیرش رسمی نگهداری می‌شوند.

برای ساخت و بازطراحی شخصیت از [مرجع نهایی هلیا در ۳٫۱۸٫۴](../character-standards/cqa-01/helia-3.18.4.json) و [فرایند شیت تا بازی](../character-standards/SHEET-TO-GAME.fa.md) استفاده کن. تناسبات هر شخصیت از شیت خودش می‌آید. اندازهٔ دست‌ها در دویدن به شمال و جنوب و پیوستگی مفصل‌ها در تغییر سرعت باید جداگانه بررسی شوند.

[ممیزی مبنا](DCU-REPOSITORY-READINESS-AUDIT.md) · [تحقیق](research/DCU-WORLD-CLASS-RD.md) · [معماری](architecture/DCU-ARCHITECTURE.md) · [استاندارد رزمی کاراکتر](../character-standards/DCS-V16-C-ULTIMATE-COMBAT-MASTER-PROMPT.md) · [شواهد و پذیرش](acceptance/DCU-PREVIEW-ACCEPTANCE.md)

هر شماره وضعیت همان مرحله را ثبت می‌کند. TESTED یعنی شواهد آزمونِ پیاده‌سازی فعلی در دسترس است. علامت BLOCKED یعنی پذیرش مرحله به یک پیش‌نیاز مشخص وابسته است. هدف تمام ۱۵ بازی و ۱۰ باس حفظ شده است. مرحله‌های وابسته پس از پذیرش هنر، کنترل و قابلیت بازی Guardian وارد توسعهٔ گسترده می‌شوند.

| مرحله | خروجی | پیش‌نیاز | وضعیت |
| --- | --- | --- | --- |
| DCU-01 | ممیزی مخزن، Git، جریان اجرا، بسته و عملیات | — | ACCEPTED |
| DCU-02 | تحقیق ۲۰ مرجع و تصمیم‌های قابل انتقال | 01 | IMPLEMENTED |
| DCU-03 | ADRها، طرح تجربه، مرز شبیه‌سازی، ماتریس شواهد | 01، 02 | IMPLEMENTED |
| DCU-04 | فرمان، رویداد، وضعیت و نتیجهٔ دامنه | 03 | TESTED |
| DCU-05 | شبیه‌سازی ثابت و seedدار در چرخهٔ اصلی | 04 | TESTED |
| DCU-06 | جعبهٔ برخورد، جداسازی بدن، زمین و برخورد پرتابه | 05 | TESTED |
| DCU-07 | حرکت، گارد، ضربه، بازیابی، وضعیت پایانی | 06 | TESTED |
| DCU-08 | استاندارد تکمیلی DCS-V16-C با حفظ DCS-V16 | 01 | IMPLEMENTED |
| DCU-09 | [بستهٔ رزمی مرجع دریا و ارسل](acceptance/DCU-09-REFERENCE-CHARACTERS.md) در پیش‌نمایش آزموده شد. مالک پروژه پذیرش این فاز را اعلام کرد | 08 | OWNER_ACCEPTED |
| DCU-10 | ضربهٔ سبک زنجیره‌ای، سنگین، هوایی، ویژه، ضدحمله | 04، 07 | TESTED |
| DCU-11 | جاخالی، گارد و دفع دقیق و معمولی | 06، 07 | TESTED |
| DCU-12 | جان، فشار، توان، انرژی و بازیابی | 04، 07 | TESTED |
| DCU-13 | [مهارت نسخه‌دار، شارژ، ویژه، نهایی، اثر و cooldown](acceptance/DCU-13-ADVANCED-SKILLS.md) | 10، 12 | TESTED |
| DCU-14 | انتخاب وزن‌دار با مرحله، فاصله و تاریخچه | 04، 07 | TESTED |
| DCU-15 | چهار الگوی Guardian با زمان‌بندی و پاسخ | 11، 14 | TESTED |
| DCU-16 | بازخورد تصویری و صوتی، کاهش حرکت | 12، 15 | TESTED |
| DCU-17 | [Guardian سه‌مرحله‌ای، کلیپ‌های جهت‌دار، موسیقی تطبیقی و میدان اختصاصی](acceptance/DCU-17-CLOCKWORK-GUARDIAN.md) | 09، 10–16 | BLOCKED |
| DCU-18 | [فهرست بازی‌های Practice، انتخاب Guardian، آموزش و چالش‌ها](acceptance/DCU-18-BOSS-ARENA.md). Ranked در انتظار 40 | 17، 40 | PRACTICE_IMPLEMENTED |
| DCU-19 | تولید و پذیرش ده باس دمیان | 17، بنیاد A/B/C | [PRACTICE_TESTED](acceptance/DCU-19-LANTERN-COURT.md) · [Practice joystick foundation](acceptance/DCU-19-JOYSTICK-FOUNDATION.md) · [پرش جهت‌دار](acceptance/DCU-19-DIRECTIONAL-JUMP-ART.md) |
| DCU-20 | Boss Rush و زنجیرهٔ باس‌ها | 18، 19 | PRACTICE_ROUTE_TESTED |
| DCU-21 | Perfect Blade و آزمون دفع زنجیره‌ای | 11، 17 | NOT_STARTED |
| DCU-22 | موتور نوبتی واکنشی و ترتیب کنش‌ها | 04، 17 | NOT_STARTED |
| DCU-23 | Echo Expedition، گروه، AP، شکست و قصد دشمن | 22 | NOT_STARTED |
| DCU-24 | موتور پلتفرمر با سکو، اتاق و حرکت هوایی | 06، 17 | NOT_STARTED |
| DCU-25 | Shadow Descent، سه محیط و پیوند اتاق‌ها | 24 | NOT_STARTED |
| DCU-26 | Nightmare Arena، موج دشمن و ارتقای موقت | 18، 19 | NOT_STARTED |
| DCU-27 | Crimson Duel، حالت مبارزه و چند دور | 17، 19 | NOT_STARTED |
| DCU-28 | Titan Hunt، نقطهٔ ضعیف و پنجرهٔ حل | 19 | NOT_STARTED |
| DCU-29 | Shadow Trials، زمان‌سنجی اتاق و Retry | 24 | NOT_STARTED |
| DCU-30 | Last Stand، بقا و تعامل ارتقاها | 26 | NOT_STARTED |
| DCU-31 | Dead Café، انتخاب رویه‌ای اتاق و ریسک | 26، 30 | NOT_STARTED |
| DCU-32 | Bullet Abyss، آرایش پرتابه و بار پردازش | 15، 26 | NOT_STARTED |
| DCU-33 | Soul Trials، نبرد توان‌محور و checkpoint | 17، 24 | NOT_STARTED |
| DCU-34 | Phantom Tower، مسیر عمودی و باس طبقات | 24، 25 | NOT_STARTED |
| DCU-35 | Colosseum، براکت برابر و قهرمان | 19، 27، 41 | NOT_STARTED |
| DCU-36 | مهاجرت هنر رزمی همهٔ کاراکترهای فعال | 09، 17 | NOT_STARTED |
| DCU-37 | هاب مبارزه، ناوبری، تنظیمات و آمار کامل | 18، 36 | IN_PROGRESS |
| DCU-38 | ورود از Open World و بازگشت از طریق ذخیرهٔ امن | 37 | TESTED |
| DCU-39 | بازپخش نسخهٔ تمرینی و لایهٔ سازگاری آینده | 05، 10 | TESTED |
| DCU-40 | بازسازی Ranked در سرور و محدودیت منابع | 17، 39 | NOT_STARTED |
| DCU-41 | رتبه‌بندی معتبر با Tie-Break و مهلت نشست | 40 | NOT_STARTED |
| DCU-42 | ده گونهٔ رقابت هفتگی و چرخش | 41 | NOT_STARTED |
| DCU-43 | جایزهٔ idempotent، تراکنشی و دارای مجوز | 42، #117 | NOT_STARTED |
| DCU-44 | تنظیم موبایل، PWA و تست دستگاه | 17، 37 | IN_PROGRESS |
| DCU-45 | دسترس‌پذیری بازی‌ها، کاهش حرکت و کنترل | 37، 44 | IN_PROGRESS |
| DCU-46 | توازن و شاخص‌های Difficulty در پلی‌تست | 17–35 | NOT_STARTED |
| DCU-47 | پذیرش امنیتی و کنترل مرز مالی | 40، 43 | NOT_STARTED |
| DCU-48 | پذیرش عملکرد دستگاه‌ها و بار ۵۰ و ۱۰۰ نشست | 44، 46 | NOT_STARTED |
| DCU-49 | رگرسیون تصویری و رفتاری همهٔ بازی‌ها | 36، 38، 45–48 | NOT_STARTED |
| DCU-50 | ممیزی مستقل، شواهد استقرار و مجوز انتشار | 49 | BLOCKED |

ردیف‌های TESTED نسبت به قرارداد میدان تمرینی‌اند. برای نمونه بخش فیزیک در DCU-06، هندسهٔ محلی میدان را دارد و پلتفرم‌های چندسطحی در DCU-24 دنبال می‌شوند. پیاده‌سازی تمرینی DCU-17 کلیپ‌های راست و چپ، نشانه‌های اختصاصی حمله، ورود و خاموشی و موسیقی سه‌مرحله‌ای دارد. پذیرش رسمی آن به DCU-09، داوری هنری، پلی‌تست انسانی و شواهد دستگاه واقعی وابسته است.

## ۱۰ باس هدف

| باس | مکانیک محوری | شمار مرحله و سختی هدف | وضعیت |
| --- | --- | --- | --- |
| The Hollow Barista | ضربهٔ نزدیک و موج | ۲ · ۴ | PRACTICE_TESTED |
| Clockwork Guardian | وزن، ریتم و دفع | ۳ · ۵ | TESTED · candidate |
| Crimson Duchess | سرعت و تغییر فاصله | ۳ · ۶ | PRACTICE_TESTED |
| Glass Phantom | خطای دید و موقعیت | ۳ · ۶ | PRACTICE_TESTED |
| Iron Waiter | شکستن گارد | ۳ · ۷ | PRACTICE_TESTED |
| Frost Monarch | کنترل ناحیه | ۳ · ۷ | PRACTICE_TESTED |
| Dream Weaver | تغییر الگو | ۴ · ۸ | PRACTICE_TESTED |
| Twin Shadows | هماهنگی دو دشمن | ۳ · ۸٫۵ | PRACTICE_TESTED |
| Eclipse Dragon | پرواز و خطر محیطی | ۴ · ۹ | PRACTICE_TESTED |
| The Final Echo | ترکیب مکانیک‌ها | ۵ · ۱۰ | PRACTICE_TESTED |

## ۱۵ بازی هدف

| بازی | قرارداد هسته | وضعیت |
| --- | --- | --- |
| Boss Arena | نبرد سه‌مرحله‌ای تمرینی، سه سختی، آواتار و بازپخش. آموزش و دو چالش Practice. تالار فانوس با ده باس تمرینی. Ranked در انتظار فاز ۴۰ | PRACTICE_IMPLEMENTED |
| Boss Rush | ده نبرد دنباله‌دار با بازیابی محدود در تمرین | PRACTICE_ROUTE_TESTED |
| Shadow Descent | سه محیط، شش دشمن، سه باس و اتاق‌های متصل | NOT_STARTED |
| Echo Expedition | ترتیب نوبت، گروه، AP و دفاع واکنشی | NOT_STARTED |
| Perfect Blade | حفظ زنجیرهٔ دفاع و ضدحمله | NOT_STARTED |
| Nightmare Arena | موج عادی، Elite و باس، ارتقای موقت | NOT_STARTED |
| Crimson Duel | دوئل چنددوره‌ای و انتخاب stance | NOT_STARTED |
| Titan Hunt | الگوی نقطهٔ ضعیف و تعامل محیطی | NOT_STARTED |
| Shadow Trials | اتاق کوتاه، زمان‌سنجی و Perfect Clear | NOT_STARTED |
| Last Stand | بقای پیوسته، ارتقا و افزایش موج | NOT_STARTED |
| Dead Café | مسیر روگ‌لایت، ریسک و جایزه و سلاح | NOT_STARTED |
| Bullet Abyss | آرایش پرتابه، جاخالی و الگوی باس | NOT_STARTED |
| Soul Trials | توان، بازیابی، درمان محدود و checkpoint | NOT_STARTED |
| Phantom Tower | حرکت عمودی، خطر طبقات و باس | NOT_STARTED |
| Demian Colosseum | براکت هوش مصنوعی، تیپ‌های رقیب و قهرمان | NOT_STARTED |


## Mandatory foundation uplift before DCU-19 expansion

Owner directive 2026-12-07: apply [DCS-V16-U section 63.17](../character-standards/DCS-V16-ULTIMATE-MASTER-PROMPT.md#6317-mandatory-clean-sheet-redesign-and-future-dcu-quality-uplift-2026-12-07) and [DCU-NEXT-01..07](../character-standards/DCS-V16-C-ULTIMATE-COMBAT-MASTER-PROMPT.md#mandatory-dcu-clean-sheet-art-and-joystick-foundation-dcu-19-onward) to every subsequent phase. This is a new prerequisite, not an implementation or acceptance result.

| Work package | Scope | Required by | Status |
| --- | --- | --- | --- |
| DCU-19 foundation A | Retrofit Boss Arena Practice: virtual joystick, physical gamepad stick, semantic movement, action-button concurrency, input cancellation, responsive HUD, replay parity | Before new real-time game expansion | PRACTICE_IMPLEMENTED · [automated and emulated evidence](acceptance/DCU-19-JOYSTICK-FOUNDATION.md) |
| DCU-19 foundation B | Clean-sheet combat character/boss art pipeline, original directional key poses, Helia structural floor for humans, phase-aware transitions and matched art/motion captures | Before scaling ten-boss production; carried into DCU-36 | IN_PROGRESS · [directional jump poses for Darya and Arsal](acceptance/DCU-19-DIRECTIONAL-JUMP-ART.md) · full art and independent review pending |
| DCU-19 foundation C | Real-render and input evidence, measurable performance baseline, regression and device review; protect existing Practice and Ranked boundaries | Before foundation acceptance | IN_PROGRESS · [78 rendered jumps and comparative browser measurements](acceptance/DCU-19-DIRECTIONAL-JUMP-ART.md) · physical and independent evidence pending |

DCU-19 retains its ten-boss objective and DCU-17 prerequisites; add foundation A/B/C acceptance before expansion. DCU-20 through DCU-35 inherit applicable controls and art/motion gates; DCU-22/23 use appropriate turn-based navigation. DCU-36 applies clean-sheet redesign to every character actually selected for migration. DCU-37/44/45 inherit shared joystick/HUD accessibility and device acceptance. DCU-39/40 retain replay compatibility and authoritative trust boundaries; DCU-46/48/49/50 validate gameplay, physical-device budgets, regression and release. Preserve all existing phase numbers, statuses, dependencies and evidence. No existing phase is newly marked complete by this policy.

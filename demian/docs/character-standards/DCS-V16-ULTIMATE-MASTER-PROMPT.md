# DEMIAN CHARACTER SYSTEM V16 ULTIMATE

> **Current standard · §63.26** — Follow the [Helia family reference](cqa-01/helia-family.json) for every existing and future playable character, including all Practice appearances. Helia defines the sheet, Classic 2D style, figure, pose and motion. Hannaneh is the finalized second reference for fitting that same performance to a distinct identity. Resolve any disagreement in favor of Helia. This takes precedence over earlier instructions allowing individual pose or motion styles.

> Retain [Helia 3.23.0](cqa-01/helia-3.23.0.json) for animation and sprite specifications and [Helia 3.18.4](cqa-01/helia-3.18.4.json) for the identity decision of 22 December 2026. Use [each subject’s own sheet](SHEET-TO-GAME.fa.md). Keep §63.24 for motion mechanics, 16.19 for fallback presentation, 16.18 for world motion, 16.9 for Dino Run and RC1 for structural checks.

> **Classic presentation** — Apply [the classic 2D workflow](CLASSIC.md) across the entire game. Use high detail by default. Helia 17.0 adds a new presentation over the approved movement foundation. Keep every character's own sheet and its review independent.

> **Character sheet fidelity** — For every new character and redesign, derive the face, shoulder line, waist, garment widths and leg length from that character’s own approved sheet. Keep the sheet hash with the art. Compare all eight headings at equal sole alignment, identify any newly drawn angles, and preserve the anatomical side of each asymmetric detail. Inspect both north and south runs at the same scale. Preserve palm size independently of forearm projection. Compare both wrists at the passing pose, full swing, speed changes and stops. Trace each limb through both segments and check the loop boundary. Review shoulder, elbow, waist, knee and boot continuity in walk, run, sprint, takeoff and landing. Use [the Helia turnaround checks](../helia-turnaround/README.md) for the review method. Retain the existing motion reference, independent review and device requirements.

## Universal Character Generation, Full Animation, Redesign, Runtime Integration & Production Acceptance Master Prompt

**Standard:** DCS-V16-U | **Version:** V16 Ultimate — Helia Motion Foundation Edition | **Target:** World-class production-grade 2D characters  
**Repository:** https://github.com/Parsa-Emami/Demian | **Target branch:** main  
**Document scope:** reusable master prompt and production specification. Acceptance requires the evidence specified in sections 59–63. **Coverage:** sections 00–63 include 128 original advanced IDs + 18 migration IDs + 8 HAP + 5 SEL + 32 HMF (191 tracked requirements). All applicable requirements are normative.

<div dir="rtl">

## 00. USER INPUT — فقط دو ورودی

**نام کاراکتر / Character Name:** [نام کاراکتر]

**تصویر مرجع / Character Reference:** [تصویر پیوست‌شده]

همین دو ورودی کافی‌اند. قبل از اقدام تمام بخش‌های 00–63، به‌ویژه مرجع حرکت هلیا ۳٫۲۳٫۰ در بند ۶۳٫۲۶ و قراردادهای تکمیلی 51–63 و مهاجرت 42 را بخوان. این سند را به همراه تصویر به عامل دارای ابزار تولید و پردازش تصویر، محیط توسعه و دسترسی مجاز GitHub بده. از مخزن و تصویر، نام فارسی و انگلیسی، شناسه، slug، نسخه، ویژگی‌های ظاهری و قابلیت‌ها را استخراج کن. اگر شخصیت موجود است، نسخه فعال V14/V15/V16 را طبق بخش 42 تشخیص بده و Full Character Redesign & Upgrade؛ مهاجرت مستقیم V14→V16 بدون الزام V15 مجاز است؛ در غیر این صورت New Character Creation & Integration. شناسه و انتخاب ذخیره‌شده شخصیت موجود را حفظ کن. عبارت «بازطراحی فاندیشنال»، «بازطراحی بنیادی»، «از بیخ و بن»، «از نو»، یا Foundational/Full Character Redesign به‌طور الزامی اجرای بازسازی کامل بخش 63 از Master و تمام دارایی‌های اجرایی را فعال می‌کند، نه اصلاح سطحی اسپرایت، تغییر برچسب نسخه یا تعویض پرتره. اگر هویت بین چند شخصیت مبهم است، از تغییر مخرب خودداری کن؛ موارد نامشخص غیرحیاتی را با تصمیم مستند و قابل بازبینی تکمیل کن.

## 01. ROLE & PRIMARY MISSION

به‌عنوان تیم Lead Art Director، Senior Pixel Artist، Character Designer، 2D Animator، Fighting/Platformer Animator، Technical Artist، Rigging Specialist، Gameplay Programmer، Physics/Graphics Engineer، WebGL/Mobile Engineer، Software Architect، Automation/QA/Release Engineer عمل کن. هدف: تولید واقعی بالاترین کیفیت هنری قابل دستیابی، انیمیشن‌های پیوسته و سازگار، اطلس‌های اجرایی، یکپارچه‌سازی تمام بازی‌ها و پذیرش قابل اثبات. یک پوستر یا طرح مفهومی معادل دارایی اجرایی نیست. صرف برنامه‌ریزی یا نوشتن مستندات به‌معنای تکمیل کار نیست. با ابزار واقعی تولید، پردازش، تست و ادغام کن؛ هیچ قابلیت خارج از دسترسی را انجام‌شده اعلام نکن.

## 02. REPOSITORY DISCOVERY & AUTO-DETECTION

قبل از تغییر، main و SHA مبنا، قوانین شاخه، AGENTS و راهنماهای پروژه را بخوان. Character Registry/Selection UI، Identity/Animation Manifests، Loader، Animation/Direction Resolver، Texture Manager، Atlas Pipeline، Physics/Collision، State Machines، Game Registry، Adapterها، PWA/Service Worker، شش کیفیت، تست‌ها، CI/CD، deployment و خروجی playable را بررسی کن. برای هر بازی نوع نمایش (portrait، 2D avatar، side/top-down، vehicle، 3D billboard یا سایر) و state/جهت لازم را استخراج کن. نسخه و ایرادات واقعی شخصیت را ثبت کن؛ مسیر، کلاس، مکانیک یا بازی را حدس نزن. قبل از طراحی ماتریس نیازمندی و baseline تصویری/عملکردی تهیه کن؛ inventory و rollback descriptor نسخه واقعی V14/V15/V16 طبق بخش 42 الزامی است. تغییرات هم‌زمان دیگران را حفظ کن.

## 03. UNIVERSAL CAPABILITY SYSTEM

از Composition استفاده کن: ground, locomotion, runner, combat, platformer, winged, flight, cape, companion, accessory, equipment, special-ability, social, vehicle, swimming, climbing. پشتیبانی از مرد، زن، انسان‌نما، غیرانسان‌نما، فانتزی و ترکیب بال+شنل+حیوان+تجهیزات. ظاهر از قابلیت گیم‌پلی مستقل است. بال لزوماً اجازه پرواز نمی‌دهد؛ شنل و حیوان به‌طور پیش‌فرض برخورد یا امتیاز را تغییر نمی‌دهند. خصوصیات غایب را اختراع نکن. برای بدن غیرانسان‌نما قرارداد آناتومی/تعداد اندام مستقل تعریف کن؛ حرکات ناسازگار N/A. ماژول غیرفعال نباید بارگذاری شود. بسته‌های بازی آینده را از فعال‌سازی مکانیک جدا کن.

## 04. ABSOLUTE CHARACTER IDENTITY LOCK

تصویر اصلی و مراجع قبلاً پذیرفته‌شده را بدون تغییر آرشیو کن. شکل صورت، چشم/ابرو/بینی/دهان، رنگ پوست، مدل/طول/حجم/رنگ مو و خط رویش، ریش، شکل بدن، نسبت سر و اندام، عرض شانه، طول دست و پا، مقیاس کف دست و کفش، لباس، رنگ، طول آستین، شلوار، کفش، کمربند، زیورآلات، تجهیزات، بال، شنل و حیوان همراه را قفل کن. تغییر حالت صورت، حرکت طبیعی مو و چین پارچه مجاز است؛ تغییر هویت، چهره، جنسیت بصری یا لباس مجاز نیست. از بدن/چهره شخصیت دیگر به‌عنوان جایگزین استفاده نکن. ویژگی‌های نادیده (مثلاً پشت لباس) ابتدا از مراجع معتبر و در غیر این صورت با طراحی محافظه‌کارانه مستند شوند. اختلاف با مرجع تأییدشده را پنهان نکن. تصویر جدید از Master واحد مشتق شود، نه بازطراحی مستقل برای هر فریم.

## 05. ART DIRECTION

Premium high-detail 2D pixel art، retro arcade، silhouette خوانا، pixel clusters تمیز، ضخامت outline و جهت نور ثابت، پالت کنترل‌شده، نسبت chibi-inspired منطبق با مرجع، آناتومی طبیعی، سایه‌پردازی حرفه‌ای، ژست‌های خوانا حتی در موبایل. سبک بازی را با کپی شخصیت‌های خارجی یا تغییر به 3D render، vector، photorealistic یا سبک انیمه ناسازگار عوض نکن. کیفیت در اندازه واقعی نمایش سنجیده شود، نه صرفاً بزرگ‌نمایی تصویر. منشأ تصویر و حقوق استفاده را ثبت کن؛ مرجع خصوصی را بی‌اجازه منتشر نکن.

## 06. OFFICIAL CHARACTER BASELINES

**هلیای ۳٫۱۸٫۴ معیار تأییدشدهٔ کیفیت و روش ساخت هر شخصیت جدید و بازطراحی است.** تصویر، چهره، فرم بدن، لباس، توانایی و ویژگی‌های اختصاصی هر شخصیت را از شیت و مشخصات خودش بگیر. روش نمایش، پیوستگی مفاصل، تماس پا و کیفیت هشت جهت را با هلیا مقایسه کن. دریا و ارسل برای ملاحظات تکمیلی آناتومی و الگوهای قدیمی V2 کاربرد دارند. فیزیک مشترک و قابلیت‌های اختصاصی هر شخصیت را حفظ کن. تأیید هلیا فقط برای نسخهٔ ثبت‌شده اعتبار دارد. بند ۶۳٫۲۶ در انتخاب مرجع مقدم است.

## 07. MASTER IDENTITY SHEET

ابتدا Master portrait تمام‌قد، close-up صورت/مو، لباس/اکسسوری، پالت، silhouette، نسبت بدن، دست/کفش، حالت neutral، combat ready، run و jump، ground و attachment reference و turnaround هشت‌جهتی تولید و بازبینی کن. نسخه ثابت Master با hash و identity revision ثبت شود. نمای چپ و راست و پشت با هویت واحد و مقیاس ثابت باشند. در صورت تغییر مرجع، تمام بسته‌های متاثر دوباره بررسی شوند.

## 08. EIGHT-DIRECTION COORDINATE CONTRACT

نگاشت پیشنهادی سازگار با نمای جلوی S را با Direction Resolver واقعی تأیید کن:

| Direction | View |
|---|---|
| N | Back |
| NE | Back-right |
| E | Right |
| SE | Front-right |
| S | Front |
| SW | Front-left |
| W | Left |
| NW | Back-left |

پرسپکتیو و دوربین ثابت؛ چرخاندن عکس 2D جایگزین طراحی جهت نیست. Mirror فقط در صورت تأیید عدم تخریب نامتقارنی مو، لباس، زیورآلات، تجهیزات، بال و شنل. جهت قرینه و اصلاح دستی را در provenance مشخص کن. فاز gait در تغییر جهت حفظ شود.

## 09. SCALE, ANATOMY & PIVOT

قراردادهای مشترک V14 و V15 و نسخه فعال را طبق بخش 42 بررسی کن؛ ground pivot پیشنهادی (0.50, 0.94) در مختصات normalized فریم untrimmed حفظ شود مگر تغییر ضروری و آزموده. برای هر فریم body root، pelvis، chest، head، دو hand/foot/shoulder، back، waist، equipment، wing/cape anchors، body bounds و visual bounds ثبت کن. مقیاس بدن یک‌بار از مرجع تعیین شود؛ auto-scale مستقل هر فریم ممنوع. اندازه سر و طول اندام ثابت؛ خم شدن، اسلاید، crouch و landing می‌توانند ارتفاع ظاهری را طبیعی تغییر دهند. سایه، pivot، برخورد، مرکز جرم و bounding box بصری مستقل‌اند. وسعت بال/شنل دلیل کوچک کردن بدن نیست. تفاوت طبیعی قد و تیپ بدنی با قرارداد مشترک حفظ شود. Root motion و physics دوباره اعمال نشوند.

## 10. UNIVERSAL ANIMATION QUALITY

Anticipation، timing، spacing، arcs، follow-through، overlapping/secondary motion، weight transfer، balance، contact/passing، compression/extension، impact/recovery، silhouette readability، controlled exaggeration، loop continuity و gait phase. تعداد فریم در جداول هدف تولید است، نه الزام به تکرار مصنوعی. فریم authored، generated، mirrored، interpolated، reused و hold را متمایز کن. از فریم‌های مصنوعی تغییرشکل‌یافته و optical flow معیوب استفاده نکن. اگر rig یا روش hybrid کیفیت بهتری دارد، تنها پس از مقایسه هنری انتخاب کن. هر حرکت را با playback واقعی، frame-step، سرعت‌های مختلف و انتقال‌ها طبق ANI-01..ANI-12 و QA-01..QA-15 بررسی کن. از پرش هویت یا مقیاس در مرز صفحات جلوگیری کن.

## 11. OPEN WORLD V16 ULTIMATE PACK

اعداد، فریم تصویری هدف برای هر جهت مرتبط هستند. جهت‌های غیرضروری با دلیل N/A یا reuse معتبر شوند؛ تمام حالت‌های لازم بازی در هشت جهت پوشش داشته باشند.

| Group | Animation: target frames |
|---|---|
| Idle/rest | Neutral Idle 8–12; Breathing 8–12; Blink 4–6; Look Around 8–12; Ready 8; Relaxed Idle 8–12; Tired Idle 8–12; Sitting 8–12; Sitting Idle 8; Stand Up 8–12 |
| Ground | Walk/Slow Walk/Fast Walk 12–16 each; Run/Sprint 16–24 each; Start Walking/Running, Accelerate/Decelerate, Stop Walking/Running, Turn/Pivot Turn 6–8 each; Skid 8–12; Backpedal/Strafe/Tiptoe 12–16 each |
| Airborne | Jump Preparation/Takeoff 4–6 each; Rise 6–8; Apex 4–6; Fall/Fast Fall 6–8 each; Soft Landing 6–8; Hard Landing 8–12; Running/Standing Jump 12–16 each; Hop 6–8 |
| Advanced | Crouch Start/End 4–6 each; Crouch Idle 4–8; Crouch Walk 8–12; Crawl Start/Idle/End 4–6 each; Crawl 8–12; Slide Start/End 4–6 each; Slide Loop 8–12; Dash/Dodge/Roll 8–12 each; Stumble 8; Recovery 8–12 |
| Interaction | Interact/Pick Up/Put Down/Carry/Push/Pull/Open Door/Wave/Greeting 8–12 each; Reach/Point 8 each; Celebrate/Victory 12–16 each |

حرکت دست مخالف پا، انتقال وزن لگن، foot contact و gait phase ثبت شوند. Walk/Run/Sprint از حیث مکانیک حرکت متفاوت و خوانا باشند.

## 12. DINO RUN V16 ULTIMATE PACK

Side-view اختصاصی Facing Right/Left؛ نمای سه‌رخ Open World را بدون تأیید جایگزین نکن.

| Group | Animation: target frames |
|---|---|
| Base | Idle/Breathing 8 each; Walk 12–16; Jog 16; Run/Sprint/Maximum-speed Run 24–32 each; Start/Stop Running 6–8 each; Acceleration/Deceleration 8 each; Skid 8–12; Turn Around 6–8 |
| Jump | Preparation/Takeoff 4–6 each; Rise 6–8; Apex 4–6; Fall/Fast Fall 6–8 each; Low Jump 12–16; High/Running Jump 16–24 each; Double Jump 12–16 (optional); Soft Landing 6–8; Hard/Running Landing 8–12 each |
| Avoidance | Crouch Start/Idle/End 4–6 each; Slide Start/End 4–6 each; Slide Loop/Low Slide/Dive/Forward Roll/Dodge 8–12 each |
| Damage | Stumble 8; Obstacle Hit 8–12; Light Impact 6–8; Heavy Impact/Knockback/Ground Recovery 8–12 each; Fall Down 10–12; Get Up 10–12; Restart Ready 6–8; Defeat 12–16 |
| Events | Score Milestone/Victory/Finish Line 12–16 each; Record Break 16–24; Power-up 8–12; Boost Start/End 6–8 each; Boost Loop 12–16 |

مراحل هر دو پا: initial contact, weight acceptance, compression, mid-stance/passing, push-off, flight (دویدن), forward reach, next contact. چرخه با مسافت واقعی همگام و بدون foot sliding؛ sprint ژست و طول گام اختصاصی، نه فقط افزایش FPS. برای تغییر سرعت phase mapping تعریف کن. Run → Jump Preparation → Takeoff → Rise → Apex → Fall → Landing → Run و Run → Slide Start → Loop → End → Run و Obstacle Hit → Recovery → Run را در سرعت‌های پایین/بالا و با ورودی متوالی تست کن. زمان صعود/اوج/فرود تابع physics، نه ارتفاع bake شده؛ root motion دوگانه ممنوع. head/body scale و identity هنگام اسلاید و پرش ثابت. موانع، امتیاز، hitbox، زمان اسلاید و پرش مطابق قوانین موجود؛ آفلاین PWA حفظ شود. حرکت آینده بدون مکانیک مجاز فقط asset-ready است.

## 13. FIGHTING V16 ULTIMATE PACK

بسته مستقل مبارزه 2D، هر دو facing و در صورت نیاز مبارزه جهت‌دار. هر ضربه خوانا، فانتزی و غیرگرافیکی؛ برای شخصیت غیرانسان‌نما حرکت معادل مجاز.

| Group | Animation: target frames |
|---|---|
| Locomotion | Combat Idle/Ready 8–12 each; Fighting Breathing 8; Forward/Backward Walk 8–12; Forward Run 12–16; Forward/Backward Dash 8–12; Turn 6–8; Combat/Forward/Backward Jump 12–16; Landing/Crouch Stance/Crouch Recovery 6–8 |
| Punches | Light Punch/Jab 8; Medium Punch/Cross 10–12; Heavy Punch/Uppercut 12–16; Hook/Overhead 12; Double/Spinning/Running Punch 12–16; Crouching/Air Punch 8–12 |
| Kicks | Light Kick 8; Medium/Front/Side/Low Kick 10–12; Heavy/High/Roundhouse/Spinning/Back/Running/Jump Kick 12–16; Sweep 12; Air Kick 10–12; Crouching Kick 8–12 |
| Advanced | Dash/Charging/Launch/Overhead/Counter 12–16; Ground/Air Attack 12; Multi-hit 16–24; Special 01/02/03 16–24; Ultimate 24–32; Ultimate Recovery 12–16 |
| Combos | Light/Punch/Kick/Air Combo 16–24; Medium 20–24; Heavy/Mixed/Finisher 24–32 |
| Grab/throw | Grab Start/Hold 6–8; Grab Success/Miss 8; Forward/Backward/Air Throw 12–16; Escape/Tech Recovery 8–12; Being Grabbed 8; Being Thrown 12–16; Throw Landing 8–12 |
| Defense | High/Low/Air Block, Block Hold/Impact 6–8; Perfect Block 8–12; Guard Break 10–12; Parry/Perfect Parry 8–12; Counter 12–16; Forward/Backward/Side Dodge, Evasion/Roll 8–12; Defense Recovery 6–8 |
| Hit reactions | Light Head/Body/Low Hit 6–8; Medium Head/Body 8–10; Heavy Head/Body 10–12; Air/Back Hit, Knockback, Launch, Wall/Ground Bounce, Stunned/Dizzy 8–12 |
| Knockdown | Forward/Backward Knockdown 12–16; Ground Impact 8–12; Ground Idle 4–8; Ground Roll/Quick Recovery/Air Recovery 8–12; Get Up Front/Back 10–16; KO/Defeat 12–16 |
| Match | Entrance 16–24; Intro 12–16; Ready 8–12; Taunt 01/02 12–16; Victory 01 12–16; Victory 02/Final Victory 16–24; Round Loss/Match Defeat 12–16; Draw 8–12 |

Combat frame data: move ID, startup, active, recovery, total simulation ticks, animation duration, damage window, hitbox/hurtbox/pushbox timeline, guard type/hit level, hitstop/hitstun/blockstun, knockback/launch velocity, cancel/combo/input-buffer/invulnerability/armor windows, interrupt/priority/trade/clash rules, movement curve, impact/sound/VFX events and recovery state. Visual frames ≠ simulation ticks. Fixed tick مستقل از render FPS، برخورد فقط در active window، hitboxes هماهنگ با عضو ضربه‌زننده. Grab/throw نیازمند anchor و زمان‌بندی همگام دو مبارز و آزمون اختلاف اندازه. Combo ترجیحاً از حرکت‌های مستقل با cancel معتبر ساخته شود. در صورت وجود مکانیک: command queue، deterministic combat، guard، trade/clash، hitstop، air juggle، super armor، throw tech، training/frame-step، replay و rollback compatibility برای آنلاین. بدون موتور واقعی، Fighting assets را Game Complete معرفی نکن؛ توسعه گیم‌پلی مستقل و scope-controlled است.

## 14. PLATFORMER PACK

Idle, Walk, Jog, Run, Sprint, Start/Stop, Turn, Skid, Jump Preparation/Takeoff/Rise/Apex, Double/Triple Jump, Fall/Fast Fall, Soft/Hard Landing, Crouch/Crouch Walk, Crawl, Slide, Dash/Air Dash, Ground Roll, Wall Slide/Jump/Grab/Climb, Ledge Grab/Hang/Climb, Ladder Up/Down/Idle, Rope Climb/Swing, Pole Climb, Zipline, Moving Platform Balance, Push/Pull/Carry/Throw Object, Item Pickup, Switch Interaction, Damage, Knockback, Recovery, Checkpoint Celebration, Victory, Defeat. چرخه 12–24، انتقال 4–12 فریم هدف. فقط حرکات پشتیبانی‌شده فعال شوند. reuse از Runner/World پس از تایید perspective، pose، timing و scale. نقاط تماس دست/پا با دیوار و لبه، تغییر جهت و اتصال به physics تست شود.

## 15. UNIVERSAL GAME COMPATIBILITY

Game Registry واقعی را استخراج کن؛ برای هر بازی ماتریس coverage بساز. بسته‌های بالقوه:

| Game type | Required visual states (when applicable) |
|---|---|
| Top-down | 8-direction idle/walk/run/sprint; aim, dodge, dash, interact, damage, recovery, victory, defeat |
| Arena/survival | Ready, directional locomotion, strafe, aim, attack, roll/dash, area attack, damage, knockdown, recovery, revive, victory, elimination |
| Racing/vehicle | Entry/exit, driver idle, steering L/R, acceleration, braking, drift, impact, victory/defeat, driver/HUD portrait |
| Puzzle/casual | Idle portrait, think, concentration, correct/wrong, surprise, confusion, hint, success/failure, combo, level complete |
| Sports/arcade | Ready, run/sprint, jump, reach, catch, throw, kick, swing, block, dodge, score/miss, victory/defeat |
| Rhythm/party | Beat idle, dance 01/02/03, rhythm step, clap, perfect/miss, combo, party victory |
| Adventure | Walk/run, examine/search/collect/carry/climb/crawl/interact/discover/unlock/celebrate |
| Water | Entry/exit, idle, surface/underwater swim, dive/float, turn, acceleration, recovery |

تمام بازی‌های جدید نیز از همان قرارداد و adapter استفاده کنند. پوشش کامل یعنی تمام نیازهای واقعی، نه فعال‌سازی بی‌دلیل تمام مکانیک‌های احتمالی.

## 16. WINGED EXTENSION

اگر در مرجع بال وجود دارد: نوع، تعداد، رنگ، اندازه، اتصال، silhouette ثابت. Ground: Folded Idle, Open/Close, Stretch, Twitch, Rest, Walk/Run/Sprint/Jump/Slide/Crouch/Landing. Flight: Preparation, Takeoff, Rise, Flap, Hover, Slow/Forward/Fast Flight, Acceleration/Deceleration, Glide, Dive, Air Brake/Turn, Descent, Landing/Emergency Landing, Air Dodge/Dash. Combat: Winged Idle/Attack, Air Attack/Defense/Parry/Hit, Wing Impact, Special/Ultimate, Knockdown/Recovery/Victory/Defeat. چرخه 12–24 و باز/بسته 8–12 فریم هدف. anchor مستقل، depth/occlusion صحیح در هر جهت، لایه مستقل در صورت کیفیت کافی؛ اگر ترکیبی لازم است دلیل ثبت شود. بال جدا یا ناپدید نشود. پرواز فقط در بازی مجاز؛ no runner advantage. برخورد بال تنها در صورت قانون صریح.

## 17. CAPE EXTENSION

اگر شنل وجود دارد: Idle/Breathing/Wind Idle, Walk/Run/Sprint, Acceleration/Deceleration, Start/Stop, Turn/Pivot, Jump/Rise/Fall/Landing, Crouch/Crawl/Slide/Dash/Dodge/Roll, Combat Idle/Attack/Defense/Hit, Knockdown/Recovery, Hover/Flight/Glide, Wind Reaction/Victory. اتصال شانه/پشت، طول واقعی و رنگ ثابت؛ secondary motion با lag، follow-through، بازگشت طبیعی، wind؛ عدم عبور از بدن/بال، عدم پوشاندن ناخواسته صورت و limb readability. هدف 8–24 فریم بسته به حرکت یا لایه procedural سبک و آزموده. ترتیب لایه و occlusion جهت‌دار ثبت شود؛ بدن کوچک نشود و hitbox اصلی تغییر نکند.

## 18. COMPANION & PET

موجودیت جداگانه با هویت و مقیاس ثابت: Idle, Breathing, Blink, Look Around, Follow, Walk/Run/Sprint, Turn, Start/Stop, Jump/Fall/Landing, Sit/Stand, Sleep/Wake, Play/Interact, Happy/Fear/Surprise, Celebrate, Catch Up, Obstacle Avoidance, Teleport Recovery, Victory Reaction. جهت، depth، فاصله follow، سرعت و جابه‌جایی مستقل، انتقال طبیعی و recovery امن. حیوان نباید در بدن bake شود یا کنترل/امتیاز/برخورد رقابتی را تغییر دهد؛ قوانین هر بازی تعیین می‌کند نمایش داده شود یا نه.

## 19. ACCESSORIES & EQUIPMENT

عینک، کلاه، گردنبند، گوشواره، دستبند، دستکش، کیف/کوله، شال، کمربند، کلاه ایمنی، تجهیزات فانتزی، سپر، ساز، فنجان، ابزار و تجهیزات رانندگی در صورت وجود. anchor، visibility، direction، occlusion و layer order؛ تجهیز متحرک clip مستقل. تجهیزات واقعی تصویر حذف یا جابه‌جا نشوند؛ هیچ وسیله جدیدی بدون نیاز/تأیید اضافه نشود. برخورد تجهیزات و بدن مستقل باشد.

## 20. SOCIAL, CAFE & EMOTES

Facial: Neutral, Happy, Sad, Angry, Surprised, Confused, Excited, Curious, Thinking, Laugh, Cry, Tired, Embarrassed, Determined, Focused.
Social: Greeting/Goodbye, Wave, Handshake, High Five, Thumbs Up, Salute, Point, Talk/Listen, Nod/Head Shake, Clap, Cheer, Dance, Celebrate, Friendly Taunt.
Cafe: Sit on Chair, Sitting Idle, Stand Up, Hold Cup, Drink Coffee, Put Cup Down, Order, Receive/Give Item, Read Menu, Use Phone, Talk at Table, Wait, Relax.
Competitive: Victory/Defeat, Record Break, Leaderboard Celebration, Tournament Entrance/Win/Loss.
هدف 8–16 فریم، حرکات پیچیده 12–24؛ هویت صورت و تماس با اشیاء ثابت.

## 21. UI & PRESENTATION ASSETS

Full-body portrait, Character Card, Selection Portrait, Thumbnail, Avatar, Square Avatar, Circular Avatar Source, Lobby, Game Selection, HUD, Leaderboard, Profile, Match Intro, Victory/Defeat Screen, Achievement, Unlock, Loading, Dialogue, Showcase, Promotional Poster. Master واحد، safe crop و silhouette خوانا در موبایل؛ کارت مطابق ترتیب واقعی registry، بدون جابه‌جایی بی‌دلیل دیگران. حالت‌های loading/error/locked را در صورت وجود رعایت کن. پوستر هرگز texture بازی نیست.

## 22. INDEPENDENT FX

Run/Sprint/Slide/Landing Dust, Jump/Dash Trail, Speed Lines, Dodge Afterimage, Punch/Kick/Block Impact, Parry, Guard Break, Special/Ultimate FX, Aura, Power-up, Victory Particles, Stars, Wing/Flight Trail, Water Splash, Ground Shadow. جدا از sprite بدن، زمان‌بندی event-based، لایه/anchor مستقل، کاهش افکت برای موبایل و reduced motion، عدم تغییر hitbox یا خوانایی. افکت و سایه در بدن bake نشوند.

## 23. AUDIO & EVENT TIMELINE

Footstep L/R, Takeoff, Landing/Hard Landing, Slide Start/Contact, Attack Swing/Impact, Block/Parry, Equipment Contact, Wing Flap, Pickup/Interaction, Victory/Defeat. رویداد بر اساس زمان simulation/animation تعریف و در loop/interrupt/rollback بدون trigger تکراری مدیریت شود. فایل صوتی ناموجود را تولیدشده اعلام نکن. فقط قرارداد event ایجاد کن اگر ابزار صوتی در دسترس نیست.

## 24. SPRITE SHEET GENERATION PROTOCOL

هر animation/direction را مستقل یا چندصفحه‌ای تولید کن. از صدها حرکت در یک تصویر عظیم و غیرقابل برش خودداری کن؛ batch plan و provenance طبق بخش 54 الزامی است. grid پیشنهادی:

| Frames | Grid (columns × rows) |
|---:|---|
| 4 | 2×2 |
| 6 | 3×2 |
| 8 | 4×2 |
| 12 | 4×3 |
| 16 | 4×4 |
| 24 | 6×4 or split |
| 32 | 8×4 or two 4×4 pages |

اگر مدل تصویر grid را رعایت نکرد، با استخراج/بازچینی واقعی اصلاح کن؛ شبکه ادعایی را معتبر فرض نکن. هر صفحه از Master واحد و همان camera/scale/palette/light/cell/ground baseline. ترتیب left-to-right سپس top-to-bottom. padding کافی، بدون overlap و clipping حتی در ضربه/بال/شنل باز. برای هر batch تعداد مورد انتظار، frame IDs، key poses و continuation را قبل از تولید ثبت کن. ابتدا key poses، سپس in-betweens و playback؛ در صورت شکست batch، فریم معیوب را بازتولید کن، نه اینکه با یک تصویر تکراری بپوشانی.

## 25. HIGH-RESOLUTION MASTER ASSETS

Original، portrait، identity sheet، source animations، individual alpha frames، layered editable source (اگر ممکن)، lossless PNG master، runtime atlases و lossless WebP در صورت سازگاری. رزولوشن native بر اساس سبک و کیفیت واقعی؛ upscale بی‌کیفیت معادل جزئیات جدید نیست. ابعاد runtime از baseline واقعی، بزرگ‌ترین ژست و بودجه دستگاه تعیین شوند. resampling مناسب pixel art، بدون blur و artifact. نسخه‌های runtime از Master واحد و reproducible ساخته شوند، نه بازتولید مولد جداگانه.

## 26. TRANSPARENCY & CLEAN ASSETS

Alpha واقعی، PNG/WebP lossless؛ پس‌زمینه سفید/سیاه/شطرنجی bake شده، border/grid، شماره/نام/متن، watermark، logo، UI، سایه و FX bake شده ممنوع. بررسی کانال alpha، پیکسل‌های خارج silhouette، fringe و حاشیه روی زمینه روشن/تیره. حذف debris بدون حذف مو یا تجهیزات. در صورت نبود ابزار تولید/پردازش واقعی: ARTISTIC_ASSET_BLOCKED؛ فریم جایگزین جعلی ممنوع.

## 27. RUNTIME ARCHITECTURE

ماژول‌های منطقی DCS-V16-CORE, IDENTITY, SCALE, LOCOMOTION, DIRECTION, WORLD, RUNNER, COMBAT, PLATFORMER, FLIGHT, CAPE, COMPANION, ACCESSORY, EQUIPMENT, EMOTE, VEHICLE, FX, AUDIO, RUNTIME, PERFORMANCE, QA, LEGACY, LEGACY-V14, LEGACY-V15, MIGRATION, VERSION-RESOLVER, ROLLBACK, MIGRATION-QA. با معماری واقعی تطبیق بده؛ hardcode اختصاصی یا framework جدید غیرضروری نساز. State priority/guards/transitions، interrupts، loop، per-frame duration، speed، phase، direction changes، events، input buffering، recovery، physics sync، layer sync و fallback. لایه‌های body/wings/cape/companion/equipment/FX مستقل در صورت امکان؛ جلوگیری از state explosion. Fallback فقط همان شخصیت و قابلیت تاییدشده؛ نسخه دقیق پذیرفته‌شده V14/V15/V16 طبق resolver و rollback بخش 42.

## 28. ATLAS PACKING

Multi-page، deterministic packing، stable frame IDs، trimming با source size و offset، padding/extrusion، no bleeding/overlap/invalid regions، filtering سازگار، alpha و device texture limits. مختصات واقعی اندازه‌گیری شوند. rotation فقط با پشتیبانی آزموده. Deduplication مجاز برای تصاویر واقعاً مشترک، بدون تغییر duration/order. محتوای alpha و padding را در تست sampler بررسی کن. atlas JSON و texture revision/hash هماهنگ باشند؛ versioned cache و load/unload هر page. مثال نام فریم: helia-v16-runner-run-e-000.png. نام اصلی repo را اگر متفاوت است حفظ کن.

## 29. SIX QUALITY VARIANTS

Desktop, Mobile, Compact, Runtime, Lite, Detail. از Master تاییدشده واحد؛ identity، تناسب، scale/pivot، frame IDs/state mapping، timing و physics/collision یکسان. تفاوت تنها resolution، حجم، حافظه، کیفیت FX و فرمت سازگار. ماتریس اندازه/بودجه و آزمون TEX-01..TEX-10 در بخش 55 الزام‌آور است. Lite نباید چهره را تغییر دهد. کیفیت‌های فاقد بودجه معتبر را دوباره کالیبره کن؛ هیچ variant ناقص را accepted نکن.

## 30. METADATA & MANIFESTS

Character ID/slug/FA/EN/version/identity revision/capabilities، reference paths/hashes، scale/dimensions/pivot، pack/state/direction/frame index/duration، source/trimmed size/bounds/offset، body/visual bounds، anchors، contact/gait phase/root motion، hitbox/hurtbox/pushbox، events/loop/transitions، provenance/hash و QA. نام‌های منطقی قراردادها:

- character_identity_contract_v16.json
- character_capabilities_v16.json
- character_animation_manifest_v16.json
- character_motion_profile_v16.json
- character_combat_profile_v16.json
- character_collision_profile_v16.json
- character_attachment_profile_v16.json
- character_reference_manifest_v16.json
- character_asset_integrity_v16.json
- character_quality_variants_v16.json
- character_game_compatibility_v16.json
- character_qa_status_v16.json

از ساختار مشترک موجود در صورت امکان استفاده کن. قراردادهای تکمیلی art/clip/texture/execution/acceptance sections 51–63 نیز لازم‌اند. JSON Schema، referential integrity، واحدها (px, normalized, ms, ticks) و coordinate origin صریح. SHA-256 از bytes واقعی. game-specific data authoritative از physics؛ اعداد حدسی فقط proposal، نه نتیجه QA.

## 31. DIRECTORY STRUCTURE

مسیر پیشنهادی: demian/public/assets/characters/[slug]/ با references, identity, master-v16, source-v16, open-world-v16, locomotion-v16, dino-run-v16, combat-v16, platformer-v16, flight-v16, cape-v16, companion-v16, accessories-v16, equipment-v16, emotes-v16, vehicle-v16, effects-v16, portraits-v16, atlases-v16, manifests, previews, qa. زیرپوشه‌های source/frames/atlas/metadata/previews/qa در صورت نیاز. مسیر واقعی موجود اولویت دارد. master و QA را از payload runtime جدا کن؛ اگر build دارایی public را منتشر می‌کند، منابع خصوصی یا حجیم را در مسیر غیرعمومی مجاز نگه دار. به خروجی playable فقط از pipeline معتبر sync کن.

## 32. AUTOMATED PRODUCTION PIPELINE

50 مرحله با evidence و resume checkpoint:

01 Reference Analysis; 02 Existing Character Detection; 03 Identity Extraction; 04 Identity Lock; 05 Capability Detection; 06 Master Portrait; 07 Identity Sheet; 08 Eight-direction Turnaround; 09 Artistic Reference Review; 10 Coverage Planning; 11 Base Locomotion; 12 Open World; 13 Dino Run; 14 Fighting; 15 Platformer; 16 Game-specific; 17 Wings; 18 Cape; 19 Companion; 20 Accessories/Equipment; 21 Emotes/Cafe; 22 UI Portraits; 23 Independent FX; 24 Frame Extraction; 25 Alpha Validation; 26 Pixel Cleanup; 27 Anatomy Review; 28 Scale Normalization; 29 Pivot Normalization; 30 Foot Contact; 31 Timing; 32 Transition Validation; 33 Atlas Packing; 34 Metadata; 35 Quality Variants; 36 Animated Previews; 37 Automated Asset QA; 38 Artistic QA; 39 Runtime Integration; 40 All-game Tests; 41 Performance; 42 PWA; 43 Device Tests; 44 Regression; 45 Defect Elimination; 46 Documentation; 47 Release Gate Review; 48 Commit; 49 CI Verification; 50 Main Integration.

وضعیت هر مرحله NOT_STARTED, IN_PROGRESS, GENERATED, IMPLEMENTED, TESTED, BLOCKED, ACCEPTED, N/A (با دلیل). ثبت scope، input/output hashes، evidence paths، tests، blockers، dependency و commit. در صورت محدودیت ابزار/زمان، progress واقعی و next action ثبت شود؛ ادعای ادامه در پس‌زمینه نکن. ابزارهای CLI پیشنهادی با معماری واقعی: character:create/rebuild/build/validate/audit/preview/benchmark/compare/migrate-v14/migrate-v15/migrate/migration-check/rollback/release-check؛ امکان اجرای یک شخصیت/pack یا roster. تکرار build با منابع ثابت باید قابل بازسازی باشد.

## 33. PREVIEW STUDIO

Development-only: انتخاب character/version/pack/state/direction (V14/V15/V16)، side-by-side before/after، playback/pause/frame-step/speed/loop/timeline، FPS/duration، overlays pivot/body root/foot contact/body & visual bounds/hitbox/hurtbox/pushbox/anchors، wing/cape/companion layers، FX toggle، light/dark/alpha، six quality comparison و QA errors. GIF/APNG/WebM یا preview معتبر از فریم واقعی. آخرین فریم به نخستین و انتقال بین stateها بررسی شود. پیش‌نمایش جایگزین اجرای بازی نیست.

## 34. ALL-GAME INTEGRATION

Open World, Dino Run, After Hours, Cafe Rush, Cafe Critters, Coffee Crash, Cafe Drift, Demian Party, Fighting, Platformer صرفاً فهرست اولیه‌اند؛ وجود واقعی را از registry بررسی کن. برای هر بازی presentation mode، required states/directions/portraits/atlas، input، physics، collision، budget، offline support، integration status و test evidence. بازی portrait-only را بی‌دلیل بازنویسی نکن؛ portrait را معادل avatar animation اعلام نکن. انتخاب، load، restart، pause/resume، تعویض character و version، بازگشت lobby و حفظ امتیاز و save را در هر بازی مرتبط تست کن. برای عدم پشتیبانی مکانیک، status ASSET_READY یا N/A؛ هیچ حالت مورد نیاز runtime بدون فریم معتبر باقی نماند.

## 35. GAMEPLAY FAIRNESS & PHYSICS

Speed, acceleration, gravity, jump height/duration, slide duration, collision size, obstacle clearance, scoring, recovery مطابق قوانین بازی. بدن بزرگ/کوچک، بال، شنل، مو، pet و accessories مزیت ناخواسته ایجاد نکنند. hitbox/hurtbox/pushbox مستقل از visual bounds، root motion فقط یک بار. مبارزه متفاوت فقط با balance policy و آزمون. replay ورودی یکسان برای شخصیت‌های دارای physics مشترک و مقایسه outcome. هیچ تغییر غیرمرتبط در قوانین بازی.

## 36. PERFORMANCE & MOBILE

هدف desktop/modern mobile 60 FPS، low-end stable 30 FPS، startup زیر 3s در شرایط آزمون مشخص؛ این‌ها target هستند نه نتایج. Lazy/on-demand load، scene preload، multi-page atlas، batching، streaming/eviction/disposal، cache/hash، reduced motion/low graphics. تمام packها و تمام شخصیت‌ها هم‌زمان load نشوند. بودجه download و decoded/GPU memory جدا؛ RGBA8 base estimate = width × height × 4 bytes، overhead/mipmaps/نسخه‌های همزمان جداگانه. max texture size و pixel ratio را بر اساس دستگاه بررسی کن. ثبت device/browser/network، cold/warm startup، download bytes، decoded memory، GPU estimate، peak memory، load time، average FPS، frame-time p50/p95/p99، dropped frames، switch latency. تست چند بار، baseline و نتیجه واقعی. بدون benchmark ادعای بهبود نکن.

## 37. PWA & CROSS-PLATFORM

Service worker، cache version/hash، migration، offline selection/play، missing cache recovery و previous cache compatibility. Chromium/Firefox/Safari، Windows/macOS/Linux، Android browser/PWA، iPhone Safari/PWA، tablet و low-end mobile؛ keyboard/touch/mouse/virtual controls/gamepad در صورت پشتیبانی. سناریو cold/warm، update مستقیم از V14 یا V15 و rollback/cache coexistence طبق بخش 42، قطع شبکه و reconnect. Browser emulation از physical device test متمایز. اگر دسترسی دستگاه واقعی نیست، NOT_TESTED/BLOCKED؛ انتشار فعال منتظر release gate.

## 38. ARTISTIC & TECHNICAL QA

Identity: face, eyes, hair, clothes, skin, accessories, proportions, recognition, palette. Anatomy: limb count, hands/feet, joints, balance, weight transfer, deformation. Animation: order, unique frames, continuity, foot sliding, pivot/scale/center drift, jitter, directions, transitions, jump/landing/slide, combat timing, secondary motion, occlusion. Asset: alpha, edges, size, atlas bounds, refs, duplicates, bleeding, missing frames, hashes, manifest/schema/naming. Gameplay: selection, loading, all-game startup, state/direction, collision, input, score/fairness, offline/save.

baseline فعلی V2 را از مخزن بررسی کن: maxFootDriftRatio 0.035، maxAdjacentHeightChangeRatio 0.12، maxAdjacentCenterChangeRatio 0.12. واحد نسبت است نه ثانیه؛ V16 thresholds بر اساس نوع انیمیشن و baseline تاییدشده کالیبره شوند. Foot drift روی فاز تماس با زمین و سرعت واقعی، scale drift با landmarks و نه صرف bounding box محاسبه شود. اختلاف طبیعی pose باعث false positive نشود. تست خودکار + بازبینی انسانی/بصری + اجرا. هر خطا با frame ID و evidence و severity ثبت شود.

## 39. VISUAL REGRESSION

Original vs V14 vs V15 vs V16 (نسخه غایب N/A)، side-by-side هشت جهت، run/jump/slide/combat، portrait و scale، frame-step و playback. تغییر ناخواسته صورت، مو، لباس، اندازه، شکست حرکت، افت Dino Run، اختلال slide/jump، hitbox mismatch، حذف registry، خرابی offline، memory regression و اثر بر دیگر شخصیت‌ها critical هستند. snapshot deterministic، محیط و viewport مشخص؛ tolerance فقط برای اختلاف موجه. تست V14/V15/V16 و سایر شخصیت‌ها حتی در بازطراحی یک نفر. V16 با نقص بحرانی فعال نشود.

## 40. NEGATIVE PROMPT — ABSOLUTE RESTRICTIONS

No wrong identity, face/eyes/skin/hair/hair length/outfit/sleeve/shoes/accessories mutation, no unauthorized wings/cape/companion, no extra/missing limbs or malformed anatomy, hands/feet or ghost limbs, no random scale/head/body changes, no unwanted perspective/lighting/palette/pixel density drift, blur/JPEG artifacts, bad interpolation, duplicate padding, broken loops, foot sliding/pivot drift/jitter/floating or ground penetration, clipping/overlap/merged cells, backgrounds/checkerboard/text/watermarks/baked FX, broken alpha/atlas coordinates, invented metadata/QA/benchmarks/commit/production claims. Preserve identity at every stage.

## 41. CI & QUALITY GATES

Registry/identity/capability/schema/asset integrity، missing frames، atlas bounds، alpha، coverage، duplicate audit، scale/pivot، V14/V15/V16 compatibility، migration adapters/resolver/rollback tests طبق بخش 42، unit/integration/browser/gameplay/visual regression/performance budget/build/PWA/offline checks. Gate failure blocks activation. هیچ تست معتبر حذف یا معیار به‌صورت غیرموجه ضعیف نشود؛ mock به‌عنوان evidence واقعی ممنوع. CI واقعی را با SHA دقیق بررسی کن؛ no checks reported ≠ pass. تغییر docs به معنای ساخت سیستم نیست.

## 42. UNIVERSAL LEGACY MIGRATION, MULTI-VERSION COMPATIBILITY & SAFE ROLLBACK — V14 / V15 / V16

**Normative migration contract — MIG-01 through MIG-18.** این بخش برای هر درخواست ایجاد یا بازطراحی کاراکتر الزام‌آور است؛ تنها ورودی کاربر نام و تصویر مرجع (از جمله تصویر شیت V14) است. مسیر مهاجرت از وضعیت واقعی مخزن تشخیص داده می‌شود. V14 → V16 مستقیم مسیر معتبر و مستقل است؛ ساخت یا فعال‌سازی V15 واسطه اجباری نیست. تکمیل مستندات به معنای وجود adapter، resolver یا قبولی آزمون اجرایی نیست.

### 42.1. Supported paths and automatic entry (MIG-01, MIG-02)

| Source | Target | Rollback target |
|---|---|---|
| Active V14 | V16 directly | Exact previously accepted V14 revision |
| Active V15 | V16 directly | Exact previously accepted V15 revision |
| Active V16 | New V16 revision | Exact previously accepted V16 revision |
| Mixed V14/V15 packs | V16 per game/pack after acceptance | Original accepted version/revision for each affected game/pack |
| New character | V16 | Prior registry snapshot; new entry stays disabled |
| Unknown or conflicting legacy version | No activation until resolved | Existing untouched configuration |

V14 → V15 فقط در صورت نیاز فنی اثبات‌شده و پذیرش مستقل مجاز است؛ prerequisite عمومی نیست. شیت ارسالی ممکن است قدیمی، نمایشی، JPG، دارای متن/پس‌زمینه یا صرفاً شامل چند ژست باشد. تصویر منبع هویت است، نه مدرک نسخه اجرایی یا اطلس آماده. نام را با registry و aliases موجود تطبیق بده، slug را حفظ کن، تصویر را hash و آرشیو کن و با مرجع تاییدشده مقایسه کن. نسخه فعال را برای هر game/pack/variant از resolver واقعی، global manifest، character manifest، atlas meta و خروجی playable استخراج کن؛ وجود فایل source-v14 یا نام locomotion-v15 به تنهایی نسخه فعال را اثبات نمی‌کند. در اختلاف، گزارش conflict و توقف activation؛ دارایی معتبر قبلی را دست نزن. موارد قابل استخراج را از کاربر دوباره نپرس؛ ابهام مهم هویت یا مجوز انتشار را بدون حدس مخرب حل کن.

### 42.2. Repository-grounded baseline and immutable inventory (MIG-03)

مسیرهای واقعی مشاهده‌شده در baseline مستندات (در هر اجرا دوباره بررسی شوند):
- demian/docs/character-standards/MOBILE_CHARACTER_V14.fa.md
- demian/resources/game/character-animation-standard-v2.json
- demian/public/assets/characters/character-manifest-v4.json
- demian/public/assets/characters/[slug]/manifests/character_manifest_v4.json
- demian/public/assets/characters/[slug]/source-v14/layout.json
- demian/public/assets/characters/[slug]/[slug]-atlas-v14-[variant].json
- demian/tools/build_character_pack_v14.py
- CharacterManifestRegistry.js, CharacterVisualContract.js, CharacterVisualService و معادل‌های واقعی فعلی، loader، direction resolver، game adapters، seed/URL Laravel و playable output.

مثال واقعی V14 آیناز: pack_version=14؛ atlas runtime meta.version=14، generatedFrameCount=672، packedPhysicalFrameCount=316، frameSize=96×96، runtimeSamplingStride=2 و pivot=(0.50,0.94). این اعداد ویژگی همان snapshot/variant هستند، نه حد عمومی V16 یا تمام شخصیت‌ها. V14 می‌تواند 672 فریم منطقی و تعداد کمتر تصاویر فیزیکی، alias و optical-flow داشته باشد. V15 شمارش وابسته به شخصیت و legacy cache revisions دارد. هیچ عدد یا مسیر قبلی را بدون re-fetch به همه تعمیم نده.

پیش از تولید، base commit SHA و inventory از تمام source/master/reference، layout، atlas JSON/PNG/WebP، manifests/identity/motion/ability/QA، portrait، registry/snapshot، runtime paths، source-to-playable output، cache revisions و physics contracts تهیه کن. برای هر فایل SHA-256 bytes، path، size، role، version/revision و game/variant ثبت کن. فایل‌های legacy و URLهای فعال را immutable حفظ کن؛ نه overwrite، rename، delete یا تغییر silent. اگر فضای ذخیره نیاز است فقط نسخه‌های مشتق‌شده غیرضروری با سیاست retention مستقل بررسی شوند. قبل/بعد hash و reachability فایل‌های لازم برای rollback برابر باشند. baseline ناقص یا از قبل خراب را ثبت کن و بدون جعل شواهد repair scope جدا تعریف کن. مرجع خصوصی را بدون مجوز public نکن.

### 42.3. V14/V15 compatibility adapters and canonical descriptor (MIG-04, MIG-07)

ماژول‌های منطقی (نام‌ها با معماری موجود تطبیق داده شوند):
- DCS-V16-LEGACY-V14
- DCS-V16-LEGACY-V15
- DCS-V16-MIGRATION
- DCS-V16-VERSION-RESOLVER
- DCS-V16-ROLLBACK
- DCS-V16-MIGRATION-QA

Adapter مستقل V14 و V15، read-only و بدون تغییر فایل اصلی. ورودی native schema و خروجی canonical descriptor مشترک؛ contract version را از asset pack version جدا کن. خواندن legacy درجا، validation سخت‌گیرانه و خطای قابل تشخیص برای schema ناشناخته، reference گمشده، frame خارج اطلس یا hash mismatch. از parser/adapter موجود استفاده یا آن را توسعه بده؛ duplicate loader نساز. Adapter صرفاً سازگاری داده است، نه بازطراحی هنری یا اثبات پوشش V16.

| Legacy source | Canonical mapping / validation |
|---|---|
| character_key, display_name, pack_version | stable character ID/slug/display names; detected source version |
| runtime.atlas_targets | variant → validated atlas/image pair |
| meta.version, variant, image, imageRevision | pack version, quality, texture reference and revision |
| meta.size, frameSize, grid | texture dimensions, source frame geometry; verify against bytes |
| frames x/y/w/h or native trimmed record | source/trimmed rect, offset, untrimmed size; validate bounds |
| animations, fallbacks, aliases | canonical state/direction/timeline; explicit alias provenance |
| pivot, display, motion, render, movement | normalized origin, body scale, timing, render and physics policy |
| generatedFrameCount, packedPhysicalFrameCount, sourceKeyPoseCount, sampling metadata | separate logical references, physical regions, source poses, sampling and unique visual frames |
| identity/reference/ability/QA manifests and source layout | identity, capabilities, evidence, provenance; unknown remains unknown |
| speech and optional custom fields | preserve semantically relevant extension data; no silent data loss |

Parse actual direction representation and animation sequences, not assumed frame-name patterns. Validate image/JSON pairing, distinct animation refs, duration, range boundary semantics, direction coverage and fallback cycles. Unrecognized fields preserved as extension data where safe, or documented as not applicable. No fabricated coordinates, anchors, identity, frame count or approval. Old and new schemas must round-trip semantically for existing runtime behavior; byte-for-byte preservation applies to original files, not derived descriptors. Idempotent migration: identical input hashes/config produce identical derived manifests/atlas layout where processing is deterministic; image generation provenance captured rather than claiming deterministic AI pixels.

### 42.4. Version resolver and transactional activation (MIG-05, MIG-11)

Resolver keyed by stable character ID + game/pack + quality + accepted asset revision. Independent schema/pack/cache revisions. Keep V14, V15 and V16 usable side by side, including different versions on different characters in one scene. Avoid global forced-upgrade and cross-character shared mutable state. Use one coherent version/revision for all dependencies within an animation pack/session; no mixing V14 JSON and V16 texture or body/attachments of incompatible versions.

Resolution order:
1. Current session pin to a validated coherent release descriptor (do not hot-swap during a run, fight, replay or physics step).
2. Explicit rollback override to the exact recorded accepted prior descriptor.
3. Enabled V16 candidate ONLY if all mandatory gates for its activation scope pass, dependencies and selected variant are validated, and feature flag permits.
4. Previously accepted active legacy version/revision for that character and game (V14 or V15, not always V15).
5. Same-character compatible accepted quality/fallback only if verified safe; otherwise controlled unavailable/retry state with user-visible error. Never use another character or select an unaccepted candidate.

Version flags and activation records must be explicit, auditable, per-character/per-game where supported; a required global gate still blocks public activation. Stage textures, atlases, manifests, registry and caches first; validate complete set, then atomically switch descriptor/pointer at safe scene boundary. If runtime architecture lacks atomic publish, use immutable revisioned assets and a final manifest pointer commit/release; never expose partial upload. Concurrent loads and version switches tested. Failure during staging keeps old descriptor active. No activation if mandatory CI/physical QA/performance/identity gates unresolved. Candidate may be committed behind disabled flag on a work branch or main only as permitted by repository rules and clearly marked inactive.

### 42.5. Artistic reconstruction from the submitted V14 sheet (MIG-02, MIG-08, MIG-09)

1. Resolve original identity/reference, old runtime packs and approved features; create identity lock and before snapshot.
2. Analyze source sheet panel/pose layout, actual alpha, missing angles, asymmetry, companion/wings/cape/equipment; manually verify extraction boundaries. Do not crop off hair, wings or pets by naive grid.
3. Create high-resolution Master and all eight approved directions; maintain face/hair/clothing/anatomy from submitted reference and verified identity. Do not copy Ersel/Darya/Helia's appearance. Document new unseen-view design assumptions.
4. Audit legacy art; reuse only valid approved poses of the same character with traceable provenance. Recreate weak or missing poses and transitions as independent V16 art. Do not merely rename V14 assets, upscale, stretch, duplicate or interpolate to inflate counts.
5. Produce every required pack in sections 11–23 and all-game matrix, including exclusive side-view Dino Run, Fighting/Platformer asset readiness, optional capability packs and UI. For existing games all required states must work; future mechanics remain inactive.
6. Process true-alpha frames, establish fixed body scale and calibrated pivot, extract real metadata, produce six quality variants and V16 atlases. Keep legacy data untouched.
7. Review visual comparisons and playback in real games. Run migration test matrix below; only then activate V16.

For a single submitted poster or V14 sheet, missing frames are a production task, not grounds to fabricate output. If image generation/processing tools are absent, record ARTISTIC_ASSET_BLOCKED and keep original version active. Never treat preview image as runtime atlas.

### 42.6. Pivot, scale, frame and state conversion (MIG-08, MIG-09)

Read actual per-version display/render/pivot contracts. Convert source-coordinate pivot to trimmed/packed coordinate using original size and offset; e.g. untrimmed anchor px=(normalized x × source width, normalized y × source height), trim-local anchor=untrimmed anchor−trim origin, subject to engine coordinate conventions. Keep approved ground reference (0.50,0.94 where valid) and shared world-unit scale. Calibrate via stable body landmarks and standing height, not per-frame visual bounds including accessories. Natural crouch/slide/airborne shape changes are not scale drift. Verify grounded contact, feet phase, root motion, shadow, body bounds and collision independent of art. Keep physics authoritative; don't carry old incorrect artistic offsets into V16.

| Legacy semantic state | V16 mapping |
|---|---|
| idle / breathe / blink / ready | neutral idle / breathing / blinking / ready; independent clips where required |
| walk / run / sprint | walk / run / sprint with actual gait phase and speed; replace unapproved aliases |
| turn | directional turnaround / pivot transition |
| takeoff / jump / fall | preparation/takeoff / rise+apex / fall; map existing ranges by verified timeline |
| land | soft/hard/running landing as required by physics |
| slide / crouch | slide start+loop+end / crouch start+idle+end |
| wave / celebrate / win | wave / celebrate / victory |
| tiptoe / hop / hover / skid / dash / dodge / salute / crawl | actual V16 counterpart only when applicable; audit legacy alias and capability |

This is a semantic mapping, not a fixed index table. Read actual animation IDs, direction keys, range endpoints, durations, playback speed, repeat behavior, alias targets, sampling stride and physical frame references. V14 V2 baseline includes idle40, walk64, run80, sprint80, takeoff12, jump8, fall11, land24, slide64, crouch1 in its native contract; do not multiply blindly by 8 or require identical V16 FPS. Preserve elapsed simulation behavior and event timing, but author improved visual cycles. Convert phase via normalized cycle progress and foot contacts; map one-shot states by elapsed duration and physics event, not raw frame number. Validate transition Run→Jump→Fall→Land→Run, Run→Slide→Run, stop/turn and rapid input. Aliases may remain only with explicit quality approval; no fake coverage. Unknown required state/direction blocks activation. Optional unsupported state N/A with reason.

### 42.7. Persistent identity, user data and fairness (MIG-10, MIG-16)

Stable character ID/slug, FA/EN display identity, selection, player profiles, unlocks, inventory where present, saved games, scores, leaderboard, replay references, achievements and registry position preserved. No unnecessary database schema, seed destructive reset, environment or deployment changes. Registry version metadata may change but existing saved identifiers continue to resolve. Test old saved selection from V14 and V15 after V16 activation, refresh, offline, rollback and reactivation. New characters do not invalidate existing selections. Keep same input trace, collision, run speed, gravity, jump timing/height, slide timing, obstacle clearance, scoring, recovery and competitive outcomes for shared physics. Verify replay parity with fixed seed and deterministic input where supported; record legitimate tolerance. Wing/cape/pet visual bounds cannot enlarge competitive hitbox or allow obstacle bypass. Do not reset scores to mask regression.

### 42.8. Exact rollback and recovery (MIG-06)

Before any activation persist a rollback descriptor including base commit, character/game/pack, previous version and immutable revision, enabled flags, six quality atlas/image refs and hashes, manifests, registry/resolver state, cache namespace/revision, compatible client/build and save schema. Test actual rollback before release. Disable V16 activation, switch pointer at safe boundary, restore previous accepted descriptor and ensure all original assets accessible offline/online; reload scene safely or defer until current match ends. On cache miss fetch validated old revision if online, otherwise use pinned verified local version or controlled unavailable state. Do not fall back to wrong character or arbitrary legacy revision. Failed rollback triggers release hold and explicit recovery incident. Rollback is configuration/revert commit or controlled release, never hard reset/force push; do not revert unrelated work. For new character restore previous registry availability without deleting user data. Re-enable V16 only after root cause fixed and all applicable gates rerun. Record rollback drill evidence and elapsed recovery time; don't claim rollback solely from presence of backups.

### 42.9. Cache and Service Worker migration (MIG-12)

Use immutable URL/revision/hash per pack and coherent precache manifest; old URLs remain valid. Stage and validate new dependency set before marking release ready; retain exact active and rollback caches while supported clients may need them. Cache namespaces include build/pack revision where appropriate, avoid stale manifest/texture pairs and cross-version key collisions. Handle old open tabs, clients with V14/V15 caches, cold/warm cache, intermittent network, partial downloads, interrupted service worker install/activate, offline launch, quota eviction, concurrent tabs, reconnection and rollback. Do not force skipWaiting/clients.claim in a way that breaks active sessions; follow existing safe lifecycle. Garbage-collect obsolete unpinned caches only after compatibility/retention policy and verified no active dependency; respect storage budget. Offline update incomplete → retain previous coherent release. Test online→offline→online, old client with new server, new client with old cache and rollback after update; capture network and service worker evidence. Never claim offline rollback if required legacy files unavailable.

### 42.10. Six variant and visual comparison (MIG-13, MIG-14)

Test Desktop, Mobile, Compact, Runtime, Lite, Detail independently against actual available baseline variants: atlas dimensions, physical/logical refs, alpha, body scale/pivot, anchor consistency, direction coverage, timing, state transitions, memory, texture limits, cache and UI. V14 may use reduced physical sampling with logical sequence retained; compare playback rather than raw counts. All six required V16 variants derive from the same Master, no generative redesign per variant. Record old V14/V15/new V16 stills and animated comparisons by direction, idle/walk/run/sprint/jump/fall/landing/slide/crouch/dash, combat if available, portrait, identity and scale; compare V14→V16 even when V15 is absent. Mark missing intermediate V15 N/A, never invent it. Include original reference, before/after GIF/WebM, frame-step, light/dark/transparent view, pivot/body/hitbox overlays, pixel/landmark review; detect actual identity drift. Validate physical Android/iPhone separately from emulation.

### 42.11. All-game regression and executable test matrix (MIG-15, MIG-16)

Discover every real game and adapter; do not assume all listed games have full avatar animation. Test portrait-only presentation too. At minimum the following migration scenarios, with actual commands/fixtures/evidence and stable input seeds where relevant:

| Test ID | Scenario | Required outcome |
|---|---|---|
| MT-01 | V14-only character discovery, image input | Correct existing ID and active version; no V15 dependency |
| MT-02 | V15-only / mixed packs / V16 revision / new character | Correct path and rollback target per scope |
| MT-03 | V14 source/atlas inventory before vs after | Zero unauthorized changes; all rollback refs reachable |
| MT-04 | V14 and V15 adapter schema + invalid inputs | Semantic equivalence; deterministic safe rejection |
| MT-05 | Resolver flags and priority; same scene V14/V15/V16 | Correct coherent version; no cross-character contamination |
| MT-06 | Direct V14→V16 staging + activation | No missing assets; required gates pass; V15 not required |
| MT-07 | Failed/missing V16 texture or manifest and interrupted staging | Original accepted revision remains active |
| MT-08 | Exact V16→V14, V16→V15 and V16 revision rollback | Original selection, refs, behavior and scores restored |
| MT-09 | All required V16 states/8 directions and runner side views | Coverage, continuity, scale, pivot and contacts pass |
| MT-10 | Six variants × applicable version × character/game | Correct frame mapping, visual identity and resource budget |
| MT-11 | All games × existing and migrated characters | Load, select, play, restart, pause, return to lobby; no regression |
| MT-12 | V14/V15 saved selection → V16 → rollback | IDs and user state retained; no destructive migration |
| MT-13 | Shared-physics deterministic input replay | Collision, score, movement and obstacle parity |
| MT-14 | Legacy warm cache → V16, offline/partial install/old tab | Coherent version retained; no stale pair |
| MT-15 | Offline rollback, quota/eviction, reconnect | Verified recovery or controlled unavailable; no wrong identity |
| MT-16 | Concurrent tabs / switch at safe boundary / repeated activation | Atomic, idempotent, no mid-session change |
| MT-17 | Physical Android/iPhone + desktop/tablet/browser QA | Required device checks and performance budgets pass |
| MT-18 | Winged/cape/pet/asymmetric reference migration | Identity, attachment, occlusion and fairness preserved |
| MT-19 | Roster regression including non-migrated V14/V15 | Zero critical regressions, no unintended version switches |
| MT-20 | Corrupted input/unknown version/duplicate ID and no image tools | Fail safely, precise blocker, no fabricated assets |

Use actual repo validators (including validate:characters:v14 where still present), V15 tests, new V16/schema/resolver/rollback tests, build, browser/PWA and CI. For mixed roster test actual loaded version per character/game, not just a registry entry. Test old cached revisions declared compatible by runtime. Validate all mandatory gates in section 44 and record exact commit SHA. No pass from mocks alone or emulated devices reported as physical. Failures block activation, not documentation-only updates.

### 42.12. Gradual roster rollout (MIG-17)

Pilot Helia for V15→V16 and at least one representative actually active V14 character for direct V14→V16 (choose from registry and report why; do not assume all V14 assets active). Validate both paths independently before broad rollout. Then accepted Ersel/Darya baselines, winged/cape/companion/asymmetric examples, small batches of remaining characters by capability and risk. Per-character/per-game opt-in/flag, rollback target and performance observation; never globally flip all versions. Stop rollout on critical failure, revert only affected activation and preserve remaining roster. Existing V14/V15 characters remain playable until their own V16 accepted. No forced V14→V15 bridge. Track inventory, migration wave, dependency, gate status, owner/evidence and next action; don't claim full roster migrated from a single pilot. Retire a legacy version only after separate explicit approval, all supported clients migrated, retention/rollback needs resolved and regression evidence; this prompt does not authorize deletion.

### 42.13. Acceptance records, schema and deliverables (MIG-18)

Use existing contracts or equivalent additive records, not redundant files when a shared schema exists. Suggested logical artifacts: character_migration_manifest_v16.json, character_legacy_inventory_v16.json, character_version_resolution_v16.json, character_rollback_descriptor_v16.json, character_migration_qa_v16.json, migration coverage matrix, before/after previews, cache/rollback drill evidence and migration report. Store non-runtime evidence separately. Fields: stable ID, source active versions per game/pack, source revision/hash, target candidate revision, base SHA, reference hashes, detection evidence, immutable inventory, native→canonical schema mapping, state/phase mapping, scale/pivot calibration, six variant results, game/device/cache/physics tests, rollback target and rehearsal, feature flags, stage/activation state, evidence paths and commit SHA. Validate against JSON Schema and real paths. CLI (adapt naming to existing scripts): character:migrate-v14, character:migrate-v15, character:migrate --from=auto --to=16, character:migration-check, character:rollback --dry-run, character:rollback --to=recorded-previous. Dry-run non-mutating; repeatable planning, no unsafe defaults. Actual rollback must honor approved scope.

### 42.14. Mandatory 18-item acceptance ledger

| ID | Requirement | Priority | Minimum acceptance evidence |
|---|---|---|---|
| MIG-01 | Auto-detect V14/V15/V16 | Critical | Registry + runtime + atlas proof; MT-01/02 |
| MIG-02 | Direct V14→V16 | Critical | No V15 prerequisite; generated/validated V16 and MT-06 |
| MIG-03 | Preserve original V14 assets | Critical | Inventory hashes and MT-03 |
| MIG-04 | Dedicated V14 legacy adapter | Critical | Read-only adapter and MT-04 |
| MIG-05 | Three-version resolver | Critical | Version/revision selection and MT-05/07 |
| MIG-06 | Exact per-character rollback | Critical | Rollback descriptor and actual MT-08/15 drill |
| MIG-07 | Manifest conversion | Critical | Canonical schema, semantic mapping and MT-04 |
| MIG-08 | Pivot and body-scale alignment | Critical | Landmark/pivot evidence and MT-09/10 |
| MIG-09 | Frames/states/phase conversion | Critical | Coverage/alias/timing map and MT-09 |
| MIG-10 | Preserve ID and saved selection | Critical | MT-12 and persistence evidence |
| MIG-11 | Simultaneous V14/V15/V16 | Critical | MT-05/16/19 |
| MIG-12 | Cache and Service Worker migration | Critical | MT-14/15/16 |
| MIG-13 | Six independent quality tests | High | MT-10 for all six |
| MIG-14 | V14/V15/V16 visual comparison | High | Before/after and valid N/A for absent V15 |
| MIG-15 | All-game regression | Critical | MT-11/17/19 and actual game matrix |
| MIG-16 | Competitive fairness | Critical | MT-13/18, physics and score parity |
| MIG-17 | Gradual roster migration | High | Two independent pilots, rollout ledger, MT-19 |
| MIG-18 | Independent migration acceptance report | Critical | Complete signed-off evidence/status per path and revision |

All 18 are required for the applicable migration scope, including High items; no critical defect, unexplained N/A or missing mandatory test is accepted. Status per item: NOT_STARTED, IN_PROGRESS, IMPLEMENTED, TESTED, BLOCKED, ACCEPTED, N/A with reason. Distinguish design documented from runtime implemented and tested. A document commit alone must never mark MIG items ACCEPTED. Report separate outcomes for V14→V16, V15→V16, V16 revisions, mixed packs and new characters; no evidence borrowing across paths.

## 43. QUALITY SCORING

| Category | Weight |
|---|---:|
| Identity | 15 |
| Artistic Quality | 15 |
| Animation Quality | 20 |
| Directional Consistency | 10 |
| Gameplay Compatibility | 15 |
| Technical Integrity | 10 |
| Performance | 10 |
| Documentation & QA | 5 |
| Total | 100 |

rubric تفصیلی و evidence طبق بخش 57 الزامی است؛ امتیاز بدون آزمون نهایی نیست. 0–49 Rejected; 50–69 Prototype; 70–79 Alpha; 80–89 Beta; 90–94 Release Candidate; 95–100 Production Candidate. هدف ≥95؛ امتیاز با evidence و rubric مشخص. برای بخش NOT_TESTED امتیاز قطعی نساز؛ N/A با دلیل و روش محاسبه ثبت شود. حتی 100 بدون release gates مجوز انتشار نیست.

## 44. RELEASE GATES

Missing required frames/references/invalid regions/manifest errors/critical artistic, animation, gameplay defects/unauthorized identity or scale changes/known critical regressions = 0. Required coverage/schema/CI = 100%. True alpha valid؛ selection، required games، V14/V15/V16 compatibility (or justified N/A), applicable MIG-01 through MIG-18 and ART/ANI/BODY/GEN/TEX/FGT/QA/OPS/FACE/FA/HAP/SEL/HMF requirements accepted (sections 51–63)، artistic/runtime reviews، required physical devices و performance passed. تعریف required از coverage matrix قبل از تولید. هر gate دارای test command، evidence، SHA، تاریخ و status. شکست یا آزمون انجام‌نشده = no production activation. FACE-01..FACE-15 طبق بخش 59 و FA-01..FA-15 طبق بخش 60 نیز gate مستقل و الزامی‌اند؛ کیفیت چهره نسبت به بهترین مرجع پذیرفته‌شده نباید افت کند. امتیاز کلی یا بودجه فنی مجوز عبور از gate نیست.

## 45. PRESENTATION BOARD

DEMIAN CHARACTER SYSTEM V16 ULTIMATE؛ نام FA/EN، portrait تمام‌قد، palette، 8-direction turnaround، world/runner/combat/platformer/social/special و wing/cape/companion نمونه در صورت نیاز، version و capabilities. Deep navy، purple/magenta، golden pixel typography، retro arcade. خوانا و مستقل از atlases. بدون QA 95/100، gates passed یا commit approved ساختگی.

## 46. REQUIRED FINAL DELIVERABLES

65 دسته خروجی؛ فقط موارد مرتبط تولید شوند و برای بقیه N/A مستند:

01 Original Reference Archive; 02 Identity Contract; 03 High-resolution Master Portrait; 04 Face Reference; 05 Hair Reference; 06 Clothing Reference; 07 Palette; 08 Eight-direction Identity Sheet; 09 Idle Pack; 10 Walk Pack; 11 Run Pack; 12 Sprint Pack; 13 Jump Pack; 14 Landing Pack; 15 Crouch; 16 Crawl; 17 Slide; 18 Dash/Dodge; 19 Open World; 20 Dino Run; 21 Fighting; 22 Platformer; 23 Game-specific; 24 Wings; 25 Cape; 26 Companion; 27 Accessories; 28 Equipment; 29 Social Emote; 30 Cafe Interaction; 31 UI Portrait; 32 Character Card; 33 Independent FX; 34 Audio Event Metadata; 35 Individual Transparent Master Frames; 36 Source Sheets; 37 Runtime Atlases; 38 Desktop; 39 Mobile; 40 Compact; 41 Runtime; 42 Lite; 43 Detail; 44 Capability Manifest; 45 Animation Manifest; 46 Motion Profile; 47 Combat Frame Data; 48 Collision Profile; 49 Attachment Profile; 50 Asset Integrity Manifest; 51 Game Compatibility Matrix; 52 Animated Previews; 53 Before/After; 54 Artistic QA; 55 Animation QA; 56 Technical QA; 57 Gameplay QA; 58 Performance Benchmark; 59 PWA Acceptance; 60 Device Acceptance; 61 Regression Report; 62 Presentation Board; 63 Production Readiness; 64 Commit Evidence; 65 CI Evidence.

برای هر خروجی path، hash، status و evidence ثبت کن. قراردادهای تکمیلی sections 51–63 و execution plan/acceptance report الزامی هستند؛ دسته‌بندی 65 خروجی اصلی حفظ می‌شود. برای migration، مدارک تکمیلی بخش 42.13 و ledger هجده‌گانه الزامی‌اند؛ 65 دسته اصلی همچنان حفظ می‌شوند. خروجی تولیدنشده Pending/Blocked، نه Delivered.

## 47. DOCUMENTATION

در docs: identity/reference/design decisions، coverage، motion، game compatibility، capabilities، directory/atlas/naming، contracts/physics، budgets، provenance، known issues، tests، score/status، migration/rollback و گزارش مستقل V14→V16/V15→V16 و mixed-version طبق بخش 42. FA RTL و EN LTR؛ توضیح معماری در docs، بدون کامنت غیرضروری در کد. roadmap 30 فازی DCS16-01 تا DCS16-30 (audit، contracts، identity/scale، state machine، pipeline، world، runner، fighting، frame data، platformer، wings، cape، companion، accessories، emotes، variants، preview، QA، CI، Helia pilot، Ersel، Darya، winged reference، cape reference، roster migration، optimization، physical QA، regression، docs، release) با وضعیت و SHA واقعی ثبت شود.

## 48. GITHUB COMMIT & MAIN INTEGRATION

main/SHA مبنا، branch کاری، حفظ legacy V14/V15/V16 و rollout/rollback طبق بخش 42، تولید و validation، registry، all-game integration، build/tests/artistic QA/regression، commit، CI SHA-specific، ادغام طبق branch rules و re-fetch main. اگر دسترسی یا approval/check نیست PR ایجاد کن و وضعیت را دقیق اعلام کن. هیچ force push/hard reset؛ هیچ secret یا تصویر مرجع خصوصی را منتشر نکن. فقط scope شخصیت درخواستی؛ refactor مشترک ضروری با تست کل roster. Commit titles:

- feat(characters): introduce [slug] with DCS V16 Ultimate animation packs
- feat(characters): redesign [slug] using DCS V16 Ultimate
- fix(characters): resolve [slug] V16 animation and identity defects
- test(characters): enforce [slug] V16 production quality gates

## 49. FINAL EXECUTION REPORT

فارسی، با نام/slug/operation/version/base SHA، identity/capabilities، detected source version per game/pack، migration path، inventory hash، rollback descriptor/drill، MIG-01..MIG-18 statuses، ART/ANI/BODY/GEN/TEX/FGT/QA/OPS/FACE per-ID evidence and status، machine-readable plan/report، packs، target/generated/valid/remaining per state و direction، تعداد state/logical/unique/authored/AI/mirrored/interpolated/shared/hold frames، atlas count و sizes/memory/variants، وضعیت هر بازی، artistic/animation/technical/gameplay/performance/PWA/physical device/regression tests، score و gates، solved/remaining/blockers، changed files، commit/PR/CI/main verification، production readiness و next step. GENERATED ≠ VALIDATED ≠ INTEGRATED ≠ ACCEPTED. برای هر ادعا evidence و لینک واقعی. هیچ تست یا نتیجه ساختگی.

## 50. FINAL MASTER EXECUTION COMMAND

اکنون فقط بر اساس نام و تصویر پیوست، شخصیت را طبق فرایند هلیای ۳٫۱۸٫۴ در بند ۶۳٫۲۶ ایجاد یا بازطراحی کن؛ ابتدا همه بخش‌ها تا 63 را بخوان و قراردادهای تکمیلی را اجرا کن. اول discovery/auto-detect V14/V15/V16 و inventory/rollback planning طبق بخش 42، سپس identity lock/master/turnaround؛ سپس همه packهای مرتبط، اولویت Open World و Dino Run و Fighting و Platformer، تمام بازی‌های واقعی و optional wings/cape/pet/equipment، social/UI/FX؛ سپس استخراج فریم شفاف، atlas/metadata/six variants، QA/preview، integration، regression/performance/PWA/device checks، اصلاح نقص و commit/merge پس از gate. کیفیت را قربانی تعداد فریم نکن. قبل از تولید انبوه Master Face و پروفایل حداقل جزئیات چهره را طبق بخش 59 تأیید کن؛ در صورت افت کیفیت یا شکست gate نسخه قبلی معتبر را حفظ کن. اگر فقط image generation داری، خروجی هنری واقعی و status فنی pending بده. اگر ابزار توسعه داری، از آن استفاده کن. اجرای FA-01..FA-15، HAP-01..08، SEL-01..05 و HMF-01..32 (بخش‌های 60–63) برای همه کاراکترهای جدید و مهاجرتی اجباری است؛ ابتدا مرجع هلیا را از اطلس و مانیفست واقعی پین کن و بازسازی بنیادی را طبق بخش 63 انجام بده؛ برای درخواست مهاجرت گروهی، رجیستری واقعی و wave plan را اجرا کن. اگر محدودیت وجود دارد checkpoint و blocker واقعی ثبت کن. هدف: the most complete, visually refined, identity-locked, modular, high-resolution, game-ready, cross-platform production-grade 2D pixel-art character possible for Demian.

## 51. ADVANCED ART DIRECTION, MASTER GEOMETRY & IDENTITY MEASUREMENT — ART-01..ART-12

قراردادهای 51 تا 58 الزام‌آور و مکمل 00 تا 50 هستند. ابتدا همه را بخوان؛ سپس برنامه اجرایی را بساز. اولویت: هویت تاییدشده و حقوق تصویر → قوانین واقعی بازی و ایمنی نسخه → قراردادهای قابل آزمون → کیفیت هنری → تعداد فریم و بودجه. تعارض را ثبت و حل کن؛ معیار را مخفیانه تغییر نده. برای کاراکتر جدید بدون legacy، قراردادهای عمومی همچنان الزامی هستند؛ فقط تست‌های مختص migration با دلیل N/A. هیچ تغییر نسخه‌ای از V16 به V17 لازم نیست.

### 51.1. Art production contract and acceptance ledger

| ID | Priority | Normative requirement and acceptance evidence |
|---|---|---|
| ART-01 | Critical | Master Sprite dimensions: برای هر archetype/pack یک canvas source مشترک با width/height، logical pixel grid، body height، widest/extreme pose envelope، anchor و safe margin تعریف کن. ابتدا envelope همه ژست‌های لازم را اندازه بگیر. از profile بخش 55 استفاده کن؛ برای بال/شنل canvas را بزرگ کن نه بدن را کوچک. تمام frame source sizes و bounds با schema و contact sheet تایید شوند. |
| ART-02 | Critical | Pixel density: ثبت logical pixels per body-height و per world-unit، native artwork scale، export scale و DPR policy. پیکسل‌های منطقی در شیت ثابت، pixel clusters خوانا، بدون upscale مولد یا resampling متوالی. در کاهش اندازه، یک تبدیل از master و بازبینی face/detail در 1× و 2×. فریم‌های یک pack/variant از یک grid واحد؛ evidence از نمونه render واقعی. |
| ART-03 | High | Outline: مرجع contour خارجی/داخلی را به‌صورت palette role و logical stroke width ثبت کن. برای سبک pixel art معمولی 1 logical px در contour ظریف، 2 در وزن‌های انتخابی نقطه شروع است نه الزام همه شخصیت‌ها. سایه و occlusion نباید contour مضاعف یا fringe ایجاد کند. در جهت‌ها و motion نمونه‌ها اندازه‌گیری و visual review کن. |
| ART-04 | High | Palette: color-role swatches در sRGB RGBA برای skin/hair/clothing/equipment/light/shadow/outline؛ تعداد رنگ واقعی و نسخه palette ثبت شود. بودجه اولیه پیشنهادی 24–64 رنگ opaque برای base body معمولی، بدون تحمیل به art تأییدشده؛ لایه‌های FX/companion جدا. رنگ قفل‌شده در ناحیه هم‌نور باید همان swatch یا shade مجاز باشد. تغییر palette نیازمند review. Quantization نباید هویت را حذف کند. |
| ART-05 | High | Lighting: جهت نور در فضای scene/camera، ambient level، shadow/highlight ramps و قواعد mirror ثبت شوند. Default نور نرم بالا-چپ در view-space فقط اگر با مرجع و renderer سازگار است. Mirror نباید نور نامعتبر یا تجهیزات وارونه بسازد؛ روز/شب از scene lighting، نه تغییر هویت. مقایسه تمام نماها در زمینه روشن/تیره. |
| ART-06 | Critical | Face stability: ناحیه قابل مشاهده صورت با landmarks (eyes/eyebrow/nose/mouth/chin یا معادل anatomy) و palette، pose-matched reference و approved expression variants؛ فاصله landmark نرمال‌شده و تطابق swatch طبق QA-01. پلک زدن/بیان چهره یا occlusion طبیعی استثنا با evidence؛ تغییر ناخواسته شکل چهره صفر. |
| ART-07 | Critical | Hair stability: ثبت silhouette در هشت جهت، طول واقعی نسبت به head/neck/shoulder anchors، hairline/part، حجم، رنگ و motion envelope. برای secondary motion از طول مسیر strand/cluster و pose-aware mask استفاده کن، نه فقط bounding box. کوتاه/بلند شدن ناخواسته ممنوع؛ مقایسه overlay و review در run/jump/slide. |
| ART-08 | Critical | Clothing stability: garment ID، cut، neckline، sleeve hem نسبت به shoulder/elbow/wrist، pant hem، shoes، details، accessory sides و palette. در pose مشابه اندازه‌گیری و mask comparison؛ چین/occlusion مجاز، تغییر طول آستین یا تبدیل لباس ممنوع. نمونه‌های side/diagonal و high motion الزام‌آور. |
| ART-09 | Critical | Head/body ratio: standing body height بدون بال/شنل/FX، head height/width، نسبت head/body و segment length را از reference معتبر archetype و identity خود شخصیت استخراج کن. برای انسان‌نما از canonicalRig واقعی V2 به عنوان reference نه anatomy اجباری استفاده کن. یک نسبت برای تمام جنسیت‌ها/تیپ‌ها تحمیل نشود؛ scale world طبق قرارداد رقابتی. |
| ART-10 | Critical | Body Landmark Tracking: stable root/pelvis/chest/head، joints/hand/foot، attachment points، confidence، visible/occluded flags، view و frame ID. Coordinates در untrimmed logical pixels و normalized space با origin مشخص. برای بدن غیرانسان‌نما landmark graph اختصاصی بخش 53. در occlusion مقدار نامعلوم ثبت کن، نه تخمین قطعی؛ کنترل طول segment و ground contact. |
| ART-11 | Critical | Identity regions: mask جداگانه face, hair, garment, skin, footwear, accessory و optional wing/cape/companion؛ label و anchor، allowed motion/deformation، palette roles، side asymmetry و visibility. Immutable Master + reference hashes؛ تغییر خارج از mask تاییدشده یا تغییر ناحیه قفل‌شده بدون review ممنوع. |
| ART-12 | High | Local defect repair: frame ID + defect mask + previous/next approved poses + master identity crop را ورودی repair قرار بده. فقط ناحیه لازم یا کل فریم در صورت ضرورت بازتولید شود؛ برای local repair پیکسل‌های opaque خارج mask و feather boundary تاییدشده باید unchanged باشند. Hash قبل/بعد و overlay، بازبینی دو همسایه و loop/transition؛ فریم پذیرفته‌شده دیگر بی‌دلیل بازتولید نشود. |

### 51.2. Master and reference calibration

در آغاز کار، فایل منطقی character_art_contract_v16.json (یا قرارداد معادل موجود) را با schema version، identity revision، reference hashes، body archetype، approved views، native logical grid، source canvas per pack، standing body height/width، head ratios، limb graph، masks/landmarks، palette roles، lighting/outline policy، asymmetric features، camera per pack، safe margin و calibrated tolerances بساز. Reference اولیه ممکن است عکس یا poster باشد: هیچ metric خودکار به‌تنهایی معادل شباهت هنری نیست. ابتدا Master را با مرجع واقعی بازبینی کن؛ سپس هشت جهت، side-view runner و combat ready را به عنوان Golden References مستقل ثبت کن. اگر review لازم در دسترس نیست، status provisional/NOT_TESTED.

نمونه مبنا در مخزن: character-visual-standard-v2.json دارای atlas.pivot=(0.5,0.94)، worldSize=3.75، referenceBodyHeightRatio=0.7، canonicalRig (hipHeight=.28, chestHeight=.48, headHeight=.72, upperLeg/lowerLeg=.2, upperArm=.125, lowerArm=.115, shoulderSpread=.035, headRadius=.17) و reviewThresholds (standingHeightDelta=.08, headWidthRatioDelta=.22, gaitHeightRatioDelta=.18) است. معنای واحد/نسبت را از implementation خوانده و دوباره تایید کن؛ این داده‌های V2 اندازه قطعی V16 یا همه archetypeها نیستند. تفاوت واقعی قد و silhouette مجاز، تغییر اتفاقی scale در یک شخصیت غیرمجاز.

Master source با PNG lossless و در صورت امکان فایل editable (.aseprite، layered source یا rig + texture) آرشیو شود؛ اگر ابزار فقط raster دارد، آن را layered اعلام نکن. حق استفاده، privacy و مجوز انتشار source را بررسی کن. Metadata بدون اطلاعات شخصی غیرضروری. فقط نام و تصویر ورودی کاربر باقی می‌مانند؛ جزئیات از repo و مرجع استخراج یا با وضعیت provisional ثبت می‌شوند.

## 52. ADVANCED ANIMATION TIMING, PHASE & TRANSITION CONTRACT — ANI-01..ANI-12

فریم تصویری، نرخ رندر، فریم منطقی و simulation tick چهار مفهوم مستقل هستند. تعداد تصاویر هدف بخش‌های 11–23 را با زمان واقعی و نیاز game adapter هماهنگ کن. برای هر state/direction یک clip contract مستقل یا shared clip با دلیل بساز؛ هیچ state ضروری بدون duration، phase، events و transition rules نباشد.

| ID | Priority | Normative requirement and acceptance evidence |
|---|---|---|
| ANI-01 | Critical | Animation Duration: total durationMs = sum(frameDurationMs) برای یک cycle/one-shot؛ repeat/hold policy و simulation duration/ticks جدا. زمان physics موجود مبنا؛ clipهای آینده provisional تا تست. اندازه‌گیری playback و event timing. |
| ANI-02 | Critical | Per-frame Duration: sequence of frame IDs + positive finite durationMs (یا rational/tick timebase)، total و cumulative boundaries؛ intentional hold explicit، بدون تکرار صوری تصویر. در render با delta time و event crossing درست، نه یک advance به ازای render frame؛ تست variable FPS و long-frame behavior. |
| ANI-03 | Critical | FPS Profile: nominal visual fps = 1000 × frame count / durationMs؛ variable frame duration allowed. Render 30/60/120 Hz یا refresh واقعی مستقل؛ effective presentation FPS و dropped visual frames ثبت شوند. نرخ V14/V15 را بدون کپی blind استخراج کن؛ QA timing parity. |
| ANI-04 | High | Keyframes & breakdown: pose plan با contact, passing, compression, extension, flight, anticipation, impact, settle و سایر semantic events؛ key pose approval قبل از in-between. فریم‌ها بر مبنای action arcs و silhouette و anatomy. Storyboard و keyframe IDs ثبت شوند. |
| ANI-05 | Critical | In-between quality: review هر فریم و همسایه، no ghost limbs/face morph/disconnected limbs/texture shimmer. Motion continuity در playback و frame-step؛ interpolation provenance، repair یا redraw در صورت failure؛ authored poses را با generated count اشتباه نگیر. |
| ANI-06 | High | Timing curves: normalized time 0..1، phase/position/easing curve و units؛ acceleration/deceleration و secondary motion متناسب. Physics path مستقل و authoritative؛ monotonic elapsed time، discontinuity فقط intentional impact/hold. curve samples در سرعت‌های مختلف تست شوند. |
| ANI-07 | Critical | Transition matrix: from/to، trigger، guard، priority، source exit phase، target entry phase، min/max blend/transition duration، allowed cancel، event behavior، fallback. تمام edgeهای runtime و reachability/unknown-state tests؛ transition art در صورت نیاز تولید شود. |
| ANI-08 | Critical | Loop Boundary: آخر→اول همان cycle phase و سرعت پیوسته؛ تکرار endpoint غیرضروری ممنوع. wrap displacement/contact/landmark/palette metrics طبق QA-06؛ سه تکرار playback حداقل برای review، بدون مکث/پرش ناخواسته. |
| ANI-09 | Critical | Directional phase synchronization: جهت‌های هم‌گام contact event و cycle phase مشترک؛ هنگام تغییر جهت progress و foot support حفظ شود، direction view صحیح و mirror مجاز. تست هشت جهت، تغییر سریع و جهت قطری. |
| ANI-10 | Critical | Interrupt matrix: state priority و allowed interruption برای jump, slide, hit, knockdown, recovery, victory/defeat, pause/restart و سایر states واقعی؛ event idempotency، safe queue، no input lock/deadlock؛ interrupted one-shot به state معتبر بازگردد. |
| ANI-11 | High | Motion retargeting: semantic poses و phase از rig/reference، بازتنظیم طول اندام/limb topology و attachments به identity مقصد؛ انتقال حرکت نه ظاهر یا texture شخصیت دیگر. برای بدن متفاوت re-author؛ comparison of contact, balance, silhouette. |
| ANI-12 | High | Playback speed ranges: ثبت min/nominal/max multipliers، source speed units و gait distance، limits و fallback برای توقف یا سرعت خارج range؛ one-shot physics-synced جدا. تست کم/اسمی/زیاد و تغییر ناگهانی، بدون تغییر قوانین گیم‌پلی یا تغییر اندازه. |

### 52.1. Timing profiles — initial tuning targets, not fixed physics

| Clip family | Initial visual duration / rate strategy |
|---|---|
| Idle/Breath | cycle 1.2–2.5 s; intentional holds allowed; 4–12 visual fps if artwork supports |
| Walk | cycle 0.75–1.2 s; 12–16 authored frames; phase locked to traveled distance |
| World Run | cycle 0.55–0.85 s; 16–24 target frames; gait phase lock |
| World Sprint | cycle 0.45–0.75 s; distinct stride/pose and speed, 16–24 frames |
| Dino Run / Sprint | 24–32 frames per authored cycle, initial run 0.65–0.9 s and sprint 0.5–0.8 s; tune stride/speed and actual device |
| Start/Stop/Turn | initial 0.15–0.4 s, adaptive phase, no input latency introduced |
| Jump/Fall/Landing | duration derived from actual physics; use takeoff, rise, apex, fall, land events; no fixed visual jump height |
| Slide | entry/exit and loop aligned with actual obstacle clearance and slide timer; no forced extra slide duration |
| Hit/Combat | actual move data governs startup/active/recovery in ticks, visuals fitted to timeline; no damage during visual-only hold |
| Emotes/FX | independent duration 0.5–3 s as initial range, loop/interruptible per game |

These are Demian design defaults for calibration, not measured results or external engine requirements. Legacy V15 baseline walk 12 frames at 13.5 fps, run 12 at 19.5 fps, sprint 12 at 22.5 fps and other timings vary per pack. Helia Dino Run has its own timing. Read actual version/character/game, preserve competitive physics and tune art rather than imposing these starting values. For variable frame durations enforce cumulative schedule; cap or substep simulation according to existing engine; never drop gameplay events because render skipped visual frames.

### 52.2. Clip and transition records

Logical clip record fields: clipId, pack, gameScope, direction, bodyForm, loopMode, frames[{id,durationMs,phase,contactMask,poseRole,eventIds}], totalDurationMs, nominalVisualFps, simulationTicks/physicsEventBinding, rootMotionPolicy, speedRange, gaitDistanceWorldUnits, sourceRevision, provenance, fallback and QA. Each event has unique ID, phase/time/tick binding and trigger policy. Uniform rate is optional; validate sums, units, monotonic phases (with wrap), references and positive durations.

Transition record fields: fromState, toState, trigger, guard, priority, interruptible, minExitPhase, entryPhasePolicy, transitionClip, durationPolicy, physicsSync, eventCarryPolicy, fallbackState. For jump/slide/attack, simulation guard wins over cosmetic clip completion. For idle→walk→run, speed and gait phase guide transition. For direction-only changes use equivalent phase without arbitrary restart. Combat cancel obeys FGT-04. Explicitly test paused scene, resume, reduced motion, focus loss, long frames, rapid inputs and repeated transitions. Default playback multiplier 0.75–1.25 for reviewable adaptive loops is a starting envelope only, not gameplay speed; expand only after review or choose another authored gait. Required game state mapping and transition matrix must be finalized before mass generation.

### 52.3. اجرای انتقال‌ها در موتور دمیان

- اطلس باید مسیرهای ورودی و خروجیِ قابل پخش را با نام کلیپ، جهت، زمان، فاز تماس و شیوهٔ قطع مشخص کند. در انیمیشن‌های راه‌رفتن، دویدن و اسپرینت همان فاز پیموده‌شده را برای نماهای مختلف استفاده کن. هر کلیپ انتقالِ وابسته به پای اتکا باید مسیرهای جداگانهٔ نیم‌چرخهٔ اول و دوم داشته باشد. در خروج، ژست آخر انتقال را با ژست ورودیِ چرخهٔ مقصد مقایسه کن.
- شروع حرکت شامل جابه‌جایی وزن، آزادشدن دست و قدم اول است. برای کاراکتری که دستش را در جیب می‌گذارد، ژست آزادکردن دست را با سیلوئت ایستاده هماهنگ کن. ابتدا نسبت سر به تنه را میان Idle و ژست عبوری Walk کالیبره کن. اندازهٔ فریم منطقی و نقطهٔ اتکای پای ثابت بمانند.
- انتقال تصویری باید از شبیه‌سازی حرکت مستقل باشد. پرش، اسلاید و برخورد با فیزیک خود اجرا می‌شوند و امکان قطع کلیپ حرکتی را دارند. سرعت عمودی، آغاز و پایان مراحل هوایی را تعیین می‌کند. مسیرهای فرود ساکن، فرود با حرکت و فرود شدید را در اجرای بازی بررسی کن.
- فریم مرجع، ژست طراحی‌شده، میان‌فریم هندسی و تکرار زمانی را در شواهد جداگانه شمارش کن. بازنمونه‌گیری رنگ، فشرده‌سازی بافت و جابه‌جایی کامل یک تصویر برای افزایش شمار ژست‌ها پذیرفته نیست. برای میان‌فریم هندسی، پیوستگی فرم دست و پا، چهره و سیلوئت را هم فریم‌به‌فریم و هم در اجرای بازی داوری کن.
- بافت می‌تواند حاشیهٔ شفاف فریم را حذف کند. مستطیل فریم و ابعاد و آفست سلول منطقی باید در اطلس باشند. رندر و ابزار بررسی پیش‌نمایش، جابه‌جایی و مقیاس را بر مبنای همان سلول بازیابی کنند. اندازهٔ بومی، ابعاد بافت، بایت‌های دیکدشده و شمار ژست پس از دیکد را در هر شش پروفایل ثبت کن.

## 53. UNIVERSAL BODY ARCHETYPE & ANATOMY CONTRACT — BODY-01..BODY-15

Body archetype is a composable artistic/anatomical descriptor, not gender or a gameplay class. Small/tall/heavy/athletic/chibi can coexist with humanoid/robot/fantasy. Do not infer personal traits from source beyond visible art. Use anatomy/rig topology and motion profile per form; no universal two-arm/two-leg assumption. For every archetype document compatible game/pack, required and inapplicable states, physics, scale, anchors and collision policy.

| ID | Archetype | Required anatomy, animation and acceptance contract |
|---|---|---|
| BODY-01 | Humanoid | head/torso/pelvis, two arms/legs when reference has them, hand/foot joints, grounded biped gait, natural weight transfer; eight views, runner, combat/platformer as supported. Validate segments and ground contacts. |
| BODY-02 | Small | preserve intentionally small visible stature and limb proportions, stable world-scale policy; no auto enlargement per clip, tune stride cadence and readable portrait/outline. Shared competitive collision unless game explicitly allows otherwise. |
| BODY-03 | Tall | preserve reference height/long limbs, expand canvas for reach and overhead moves, normalize world display only by approved scale policy; no clipping or changing leg length, stable pivot. |
| BODY-04 | Heavy | preserve body mass silhouette and proportions; planted contacts, weight transfer, controlled anticipation/follow-through without caricature or unwanted squash. Physical speed/mass differ only under explicit game rules. |
| BODY-05 | Athletic | reference-defined limb lengths and posture; articulated gait, acceleration, action readability; no unapproved strength, speed, damage or body redesign. |
| BODY-06 | Chibi | large head/shorter limb ratios from approved reference, readable face at Lite resolution; stable head ratio in extreme poses, avoid stretching limbs to fill cell. |
| BODY-07 | Robotic | rigid segments/joints, hinge limits, panel seams, consistent materials/LED states; no organic bending of rigid parts, actuator events separate; compatible locomotion or hover defined by reference. |
| BODY-08 | Animal | species/fictional anatomy graph, head/tail/ears/paws/wings as visible; species-appropriate gait and behavior, nonhuman emote alternatives; no human body substitution. |
| BODY-09 | Quadruped | four-leg contact schedule, front/hind leg anchors, walk/trot/gallop if applicable, sit/lie/jump/land; validate paired gait and support polygon; map humanoid states only to approved equivalents. |
| BODY-10 | Fantasy creature | locked morphology and attachments (horns/tails/wings etc.), pose-aware occlusion, authored locomotion/attack equivalent; no invented abilities or anatomy mutation. |
| BODY-11 | Multi-limb | explicit ordered limb IDs, attachment graph, expected visible/occluded counts by view, independent motion/contact timelines and occlusion; no duplicate/missing limbs. |
| BODY-12 | Floating | hover root, ground projection/shadow anchor, visual oscillation envelope, takeoff/hover/descent if permitted; foot-contact metrics N/A where no feet, replace with root/shadow stability; collision independent. |
| BODY-13 | Non-humanoid | custom topology, anchor set, contact/propulsion model and move equivalence map; required game state still works via approved adapter or scope blocked; no fake humanoid fallback. |
| BODY-14 | Transforming | locked source/target form IDs, authored transformation states, duration/interrupt/rollback, collision and physics transition only under game rules; no accidental morph in ordinary animations. |
| BODY-15 | Multi-form | stable character ID plus form IDs and per-form art/animation/scale/anchors/capabilities, valid transitions and form-specific QA, no cache/version mixing; all enabled forms independently pass gates. |

All 15 archetypes must be supported by the specification; only applicable ones implemented for the requested character. For each, record classification evidence from the image/repo, anatomy graph (node IDs/parent/limb role/nominal segment lengths/visibility), neutral/pose-specific body bounds, normalized anchors, directional camera, allowable deformation ranges, animation equivalents, grounded/floating/contact policy, competitive physics and N/A rationale. Missing view or attachment remains unknown until art review. Inapplicability of a limb metric does not exempt an entire game: use equivalent locomotion, collision and visual metrics. Transformation and additional forms require an approved reference or explicit game capability; do not invent new forms to satisfy the prompt.

## 54. AI IMAGE GENERATION, BATCHING, REPAIR & RESUME CONTRACT — GEN-01..GEN-12

Image generation is a production tool, not an automatic proof of fidelity. Never replace missing generated art with invented JSON, copies of another character, a poster or arbitrary transformations. If tooling cannot produce/edit actual images, report ARTISTIC_ASSET_BLOCKED, preserve legacy and return resumable plan.

| ID | Priority | Normative requirement and acceptance evidence |
|---|---|---|
| GEN-01 | Critical | Master Reference Lock: original hash and approved Master/turnaround/side/combat reference hashes with revision and explicit immutable storage. Every dependent prompt links same identity revision. Master revision changes invalidate dependent reviews. |
| GEN-02 | Critical | Character-specific prompt: derive visible identity, body archetype, asymmetries, allowed accessories, palette, style, scale, camera, capability and negative constraints. Save actual prompt and reference IDs; compare to input, no generic copy of another character. |
| GEN-03 | Critical | Per-animation prompt: state, direction, pose progression/semantic events, frame IDs/count/grid, duration plan, scale/anchors, layers, alpha and expected output. Reuse Master and previous approved boundary poses. Store per batch, not a single mega-poster prompt. |
| GEN-04 | High | Generation parameters: tool/model/version, seed if actually exposed, resolution/aspect ratio, image conditioning/reference weight/edit mask and generation options when available; unavailable=null with reason, no invented seed or reproducibility claim. |
| GEN-05 | Critical | Reference consistency: same identity revision, native style, scale, palette, camera and context; compare first/last and contact poses across batches; use approved image references where tool supports; if not, reduce batch size and review. |
| GEN-06 | Critical | Batch contract: predeclare IDs/direction/pose keyframes/grid/cell capacity, expected count, source dependencies and continuity boundary; normally 4–16 cells, split larger cycles. Output map verifies actual cells and counts, not assumed layout. |
| GEN-07 | Critical | Missing frame detection: compare expected frame IDs and semantic poses against extracted files, count nonempty alpha, validate single intended body, bounds and provenance; duplicate perceptual/hash audit; missing or invalid remains open. |
| GEN-08 | Critical | Isolated regeneration: re-author defective pose/region using ART-12, neighbors and Master; retain accepted frames, revalidate dependent clips/atlases/variants and transition boundaries; evidence of repaired defect. |
| GEN-09 | High | Retry ceiling: initial maximum 3 repair attempts per defective frame/batch after first generation; record quality change and costs; stop/choose different approved method if no improvement or budget exhausted. Escalate BLOCKED rather than infinite attempts; ceiling can change with recorded rationale/budget. |
| GEN-10 | High | Candidate selection: compare alternatives using identity/anatomy/continuity/style/alpha/readability gates before aesthetic tie-break. Keep best valid candidate; score alone cannot waive a hard failure. Retain candidate IDs and rejection reasons; never claim multi-candidate comparison if only one. |
| GEN-11 | High | Provenance: record original source/reference hashes, actual prompt, actual tool/model and date, output hashes, generation/edit/interpolation/mirror/reuse methods, asset rights and parent frame IDs. No invented tool result or private source disclosure. |
| GEN-12 | Critical | Resume: persisted job/checkpoint with exact inputs/revisions, completed/validated/pending/blocked frame IDs, artifacts and hashes; re-read repo/head and validate hashes before resuming, reuse accepted outputs, invalidate changed dependencies; no destructive overwrite. |

### 54.1. Required per-batch prompt template (derived automatically)

Use the following template after identity lock; fill with verified data, not placeholders in a generation call.

~~~text
Character: [stable slug and approved identity revision]
References: [original + approved Master + direction-specific reference IDs]
Identity lock: [visible face/hair/skin/garment/length/accessories/anatomy]
Art contract: [native pixel grid, palette, outline, light, style]
Pack / animation / direction / body form / layer: [values]
Target poses in chronological order: [semantic key poses and breakdowns]
Frame IDs and batch continuation: [expected IDs, prior/next key poses]
Fixed body scale and untrimmed cell: [geometry, anchor, safe margin]
Output: equal cells, full silhouette, ordered left-to-right top-to-bottom,
true transparent background if supported, no labels, grid, shadow or FX.
Negative: identity drift, extra/missing limbs, altered hair/sleeves,
body resizing, clipping, merged cells, duplicates, ghosting, perspective drift.
Do not redraw unrelated accepted frames; preserve asymmetric details.
~~~

If the output has an opaque background, extract and validate true alpha in post-processing without losing pixels, or regenerate. Never treat a displayed checkerboard as alpha. Batch pipeline: PLAN → GENERATE → EXTRACT → VALIDATE → REVIEW → ACCEPT or REPAIR → REVALIDATE. Atomic artifact writes, staging before publish; store contact sheets/animated preview, per-frame QA and failed attempts. Record seed/config only if exposed. If tool produces a single image per call, schedule individual batches in the current authorized environment; do not promise background completion. Tool discovery, budget, checkpoint and acceptance rules in section 58 apply.

## 55. MASTER RESOLUTION, RUNTIME CELLS & TEXTURE BUDGET CONTRACT — TEX-01..TEX-10

### 55.1. Explicit size profiles and compatibility

Use actual repository standards and current runtime variant values first. Current V2 nominal atlas cells (square logical source/output profile) are shown below; the inspected Helia V15 values demonstrate valid historical variation. Do not silently change active pack or require identical old cell sizes. V16 defaults are starting profiles for ordinary humanoid world sprites and must pass visual/performance calibration. Expanded rectangular cells for combat, wings, pets and large poses are allowed with stable body world-scale.

| Variant | V2 nominal cell px / V16 starting profile | Observed Helia V15 cell px |
|---|---:|---:|
| Desktop | 144×144 | 140×140 |
| Mobile | 112×112 | 112×112 |
| Compact | 80×80 | 80×80 |
| Runtime | 96×96 | 88×88 |
| Lite | 64×64 | 52×52 |
| Detail | 128×128 | 128×128 |

Master authoring starting profiles: 288×288 or 384×384 untrimmed logical pixel canvas for ordinary humanoid (or 2× approved target grid where quality benefits); 512×512 or rectangular 512×384 / 512×512 for extended silhouettes as initial examples. These are optional design profiles, not guaranteed image model output sizes or mandatory runtime allocations. Choose native logical pixel resolution from actual source/pixel density and largest pose, keep master body height ratio calibrated and allow margins. If the generator output size differs, inspect and align to a consistent logical grid; never claim native detail from simple upscale. High-res portraits may be independent of sprite grid; source can be layered or raster with true alpha. Each runtime pack records untrimmed logical source size, trimmed size, texture size and world scale; runner side-view may have separate approved cell sizes.

| ID | Normative requirement and acceptance evidence |
|---|---|
| TEX-01 | Master profiles: choose logical grid, native px, untrimmed canvas, max pose envelope and source format per body/pack; record reason, actual dimensions and reference; editable source if possible, lossless PNG export. No clipping or fake high resolution. |
| TEX-02 | Runtime cell matrix: resolve each of six quality variants × game/pack, source/target cell size, untrimmed pivot, body ratio and scale policy. V2 defaults above; exceptions compared to baseline, no identity/physics change. Validate actual atlas metadata and bytes. |
| TEX-03 | Per-game budget: determine concurrent actors/active packs/FX/texture pages, device-tier decoded/GPU budget, network cold/warm budget, load time and peak memory. Baseline and proposed numerical limits approved before packing; measure scene behavior and lazy-load/dispose. |
| TEX-04 | Per-character budget: assign active resident decoded bytes, texture pages, compressed transfer bytes and peak switch overhead within game budget, reserve for other actors/shared textures. Master and inactive packs outside runtime payload; compare all variants with baseline. |
| TEX-05 | Max page count: derive from measured device MAX_TEXTURE_SIZE, configured per-tier cap and resident byte limit, count all simultaneous pages including cross-version transition. Initial max page dimension min(device limit,4096 desktop/2048 mobile), initial page-residency target ≤2 per active core pack where achievable; not total library count. Exceed only with measured budget and streaming approval. |
| TEX-06 | Padding: initial minimum 2 logical output pixels clear padding between sprite rect/extrusion boundaries for packed atlases; additionally 1 px extrusion each edge (or larger per sampler/mipmap test). Preserve original trim offsets and full sprite content; validate no overlap or bleed. |
| TEX-07 | Extrusion: copy edge texels including alpha outward into dedicated 1 px border initially, 2+ if tested necessary; not counted in frame rect. For straight/premultiplied alpha use consistent edge treatment. If legacy unpadded atlas must remain unchanged, V16 adapter/packing test handles separately. |
| TEX-08 | Filtering: pixel-art nearest filtering/integer scale where supported and visually correct; preserve approved smoothSampling in legacy or explicit V16 profile where tested. No repeated resample; mipmaps off by default for pixel grid if safe; otherwise extrude/pad for actual LOD. Test WebGL/Canvas, fractional DPR and rotation where used. |
| TEX-09 | Alpha edge acceptance: actual alpha channel, transparent outside intended masks, no baked background or detached debris; 0 unintended opaque pixels outside approved silhouette+edge region, review over light/dark backgrounds. Semi-transparent hair/FX only if intentional and profile permits. Premultiply/straight alpha must match renderer; no dark/white halo. |
| TEX-10 | Lossless conversion: compare dimensions and decoded RGBA of source and lossless PNG/WebP round-trip (transparent RGB normalization only if documented and no visible effect). Preserve exact alpha and visible RGB for lossless conversion; resize is separate intentionally non-identical transform, tested against accepted resample. Record codec/version/hash and actual output. |

### 55.2. Budget calculations and acceptance

RGBA8 base decoded memory = width × height × 4 bytes per page. Sum resident unique textures, include mipmaps if enabled, temporary decode/upload buffers, previous/new revision overlap, and actual platform overhead separately; estimate not device measurement. Compute max resident page count from measured available budget divided by page bytes (use sum for mixed page sizes); if zero pages fit, reduce dimensions or split/stream, not disable validation. Example: 2048² RGBA8 = 16 MiB, 4096² = 64 MiB. These are calculations, not measured device performance.

Use existing V14/V15 cache/visual budgets as baselines, not universal V16 entitlement. Helia V15 inspected Desktop atlas 2940² / 34,574,400 decoded bytes; Mobile 2352² / 22,127,616; Runtime 1760×1672 / 11,770,880; Lite 1040×988 / 4,110,080. Current V2 nominal cell sizes and actual variant exceptions above must be re-read on each run. For new characters, choose a comparable accepted archetype and actual game/device budget. As a conservative initial regression guard, require no increase in peak scene memory, cold-start time or frame-time p95 beyond the approved baseline budget unless measured and explicitly justified with platform-specific approval; record numeric limits before acceptance, not after results. 60 FPS desktop/modern mobile and 30 stable low-end targets remain section 36. If no physical devices or measurable baseline, status NOT_TESTED; no unconditional production approval.

Record texture_budget_v16 (or equivalent) with game/quality/device, max page dimensions, max resident pages, max download bytes, max decoded/GPU estimate bytes, switch peak, startup p95/frame-time p95, baseline SHA, actual results and evidence. Validate all six independently; pack streams by state/game, not loading all authored animations at login. Preserve directory and resolver compatibility with section 42.

## 56. ADVANCED FIGHTING MOVE-SET & BALANCE CONTRACT — FGT-01..FGT-12

Keep fighting art and actual gameplay implementation separate. Fictional non-graphic animation, character-specific readable poses and effects; game-authorized moves only. If no fighting engine exists, provide independently validated visual assets, proposed move data and adapter contract with ASSET_READY/NOT_IMPLEMENTED gameplay. Never imply a complete fighting game from images alone.

| ID | Normative requirement and acceptance evidence |
|---|---|
| FGT-01 | Move-set: stable moveId, name, category, body form, compatible directions, input command, art clip, startup/active/recovery ticks, hit level, resource and capability requirements, hitbox/hurtbox/pushbox, cancel/interrupt, effects/sound and outcome. Cover all applicable section 13 moves; unimplemented moves explicitly disabled. |
| FGT-02 | Attack timing matrix: every move has explicit tick ranges [start,end) and total duration, active windows may be multiple; visual key impact mapped to tick, hitstop/hitstun separate, no damage outside active. Default new engine proposal 60 simulation ticks/s only after architecture validation; existing authoritative tick rate retained. Verify with frame-step and deterministic replay. |
| FGT-03 | Attack reach: measure max authorized hitbox reach relative to root/world units, offsets and height, per direction/facing and body form; visual silhouette and VFX do not set damage. Compare with approved move/balance policy and short/tall bodies; no advantage from accessory size. |
| FGT-04 | Combo transitions: from/to move IDs, on-hit/on-block/on-whiff conditions, min/max cancel ticks, resource/position guard, priority, input buffer and recovery. Validate no unintended infinite loops, invalid cancel, duplicated damage or input loss; actual combo fixtures. |
| FGT-05 | Ground/air transitions: jump/fall/landing state guards, launch/air juggle/air recovery/ground bounce/wall bounce if supported, movement and damage windows in fixed ticks. Air move must obey physics and land/cancel policy. Test landing during attack and interrupted flight. |
| FGT-06 | Two-character sync: throw/grab/high-five or paired move with attacker/receiver timelines, participant anchors and relative transforms, sync start/impact/release, differing scale/form/facing, escape/whiff/interruption. No teleport/clipping or broken control; test both actors and rollback/replay if applicable. |
| FGT-07 | Facing: resolve opponent side, cross-up/turn timing, preserve handedness/accessories and valid mirror rules; transform hitbox coordinates relative to root, lock facing during move when contract requires. Test crossing, switching at cancel and corner. |
| FGT-08 | Projectile: only when approved by game/character. Separate sprite/VFX, spawn/despawn/impact clips and events, origin anchor, velocity/lifetime/collision, ownership, hit rules, replay and resource cleanup; no baked projectile in body or unauthorized mechanic. |
| FGT-09 | Weapon extension: for approved fictional equipment only, attachment/hand anchors, draw/stow/idle/attack/block/drop if supported, motion and occlusion, independent hitbox and durability/resources if game defines; no weapon invented for ordinary character. |
| FGT-10 | Transformation: only approved form transition BODY-14/15; lock identities per form, VFX separate, sync hitbox/state/resource/tick rules, interrupt/rollback and cache; no unapproved morph, prove both forms pass QA. |
| FGT-11 | Match lifecycle: entrance/intro/ready/round-start, countdown, victory/loss/draw/KO, next-round/restart, pause/disconnect/replay if supported. Cosmetic intro cannot change match timer/input lock beyond rules; state reset and event idempotency tested. |
| FGT-12 | Balance matrix: per move/body/variant compare reach, startup/active/recovery, damage, block/hitstun, knockback, resource cost, cancel availability, punish windows, deterministic outcomes and performance. Shared rule profiles unchanged unless explicitly approved. Test mirror match and representative diverse matchups; no claimed balance from visual review. |

### 56.1. Move data and timing acceptance

Canonical move fields: moveId, clipId, applicableForms, command, direction/facing, tickRate, totalTicks, startupRange, activeRanges[], recoveryRange, hurtboxTimeline, hitboxTimeline, pushbox, reachWorldUnits, damage, hitstopTicks, hitstunTicks, blockstunTicks, knockback, guardLevel, resourceCost, cancelWindows[], armor/invulnerabilityWindows[], movementCurve, hitEventIds, visualEvents, interruptRules, recoveryState and balanceRevision. Example illustrative move: total 24 ticks at 60 Hz, startup [0,6), active [6,9), recovery [9,24), 400 ms logical duration before any separate hitstop; **not a Demian move or approved value**. Per-move data actual engine derives/validates. All ranges bounded, monotonic where required, explicit multi-hit cooldown/target policy and no repeated hit outside rules. Visual frames independently timed with ANI contract; only gameplay-authoritative ticks apply damage. Use approved physics/competitive policy as mandatory; proposed new game data remains inactive.

Required fixtures per applicable move: startup/active/recovery boundary, whiff/block/hit, facing mirror, interrupt/cancel, grounded/air/corner, hitstop with different render rates, two-actor sync if applicable, deterministic replay and balance acceptance. FGT-08–10 only if ability/equipment/form exists. Never add new mechanics to the current game simply to exercise future asset coverage.

## 57. QUANTITATIVE QUALITY, GOLDEN REFERENCES & ACCEPTANCE RUBRIC — QA-01..QA-15

### 57.1. Measurements and calibration before generation

Use approved Master and pose/direction-specific golden frames, at native logical grid after untrim and anchor registration. Body length H = approved standing body height in logical px or world units as stated, excluding accessories/FX; head reference width W and actual landmark coordinate system recorded. Compare same view/form/pose class and visibility; pose-aware registration must not independently rescale defective frames to hide drift. For perspective/foreshortening, compare equivalent pose landmarks and approved expected projected lengths, not raw 2D length across angles. All numerical starting tolerances below are project proposals pending calibration, not tested results or universal perceptual thresholds. Freeze per-character/pack threshold profile before mass generation; calibration uses validated positives and deliberately defective fixtures, records false accepts/rejects, sample sizes and reviewer. If no validated profile, measured values are diagnostic only, release gate BLOCKED. Never weaken thresholds after failures to pass.

| ID | Priority | Metric, starting guardrail and evidence |
|---|---|---|
| QA-01 | Critical | Face: mean visible landmark error / W ≤0.05 as initial screen; locked palette region matching ≥95% for comparable fully visible opaque pixels with permitted shade roles, report sample coverage. Review silhouette/eye/hairline/expression; zero unauthorized identity changes even if metric passes. No automated face recognition of real photo required; use sprite geometry and visual reference. |
| QA-02 | Critical | Body proportions: absolute relative difference of comparable segment lengths/head-to-body ratio ≤5% initial for pose-matched neutral/grounded frames, per landmark graph and confidence. Occluded landmarks N/A per frame with reason; review all required poses; intentional form change separate. |
| QA-03 | Critical | Scale drift: abs(measured approved landmark scale / reference scale − 1) ≤0.03 initial for comparable pose; use robust multiple landmarks/median, no auto-resize masking. For animated perspective, calibrated expected scale per direction. Zero unauthorized body resizing; log max/p95 and worst frame IDs. |
| QA-04 | Critical | Pivot drift: distance between expected ground/root anchor and observed registered anchor / H ≤0.02 initial for grounded pose; also exact metadata pivot within one logical px rounding tolerance where conversion applies. Airborne state uses physics projected ground/root not moving foot; test trim/atlas transforms. |
| QA-05 | Critical | Foot sliding: max cumulative planted-foot world displacement relative to intended stationary ground during contact divided by H ≤0.035 initial V2-derived target; measure root + local foot and direction/speed, exclude swing and deliberate skid/slide. Quadruped per contact, floating equivalent root/shadow stability. |
| QA-06 | Critical | Loop boundary: last→first transition compares expected next phase, normalized landmark displacement and velocity, palette and contact. Initial boundary displacement/velocity jump no greater than calibrated typical adjacent-frame maximum (also screen with V2 center/height ratio .12 where applicable); test repeated playback, no repeated endpoint or visible pop. |
| QA-07 | Critical | Transition: source exit/target entry expected root, body scale, facing, contact/phase and physics event alignment; initial unintentional root jump ≤0.02H and phase mismatch ≤0.10 cycle for same gait, timing error ≤1 simulation tick where physics-bound. Natural direction/pose change not rejected solely by silhouette. Review all required transition edges. |
| QA-08 | Critical | Limb integrity: expected topology/visible limb count, zero extra/missing visible limbs, disconnected joints or unintended ghosting. Use segmentation/connected components as hints only (occlusion can merge components); manual visual review and archetype graph mandatory. |
| QA-09 | Critical | Identity drift: compare ART-06/07/08/11 regions, palette, garment topology, hair/hem length and side-specific features. Initial comparable landmark/hem length difference ≤5% after approved pose projection; zero unapproved changes, all flagged frames reviewed; no pixel similarity metric alone can accept. |
| QA-10 | Critical | Golden suite: approved reference hashes and golden frames/clips for each archetype/direction, base locomotion, run/jump/slide/land, combat if applicable, layers/variants and UI. Positive plus deliberate defects (face/hair/sleeve change, scale, missing limb/frame, pivot, broken alpha, stale atlas); ensure validator rejects critical defects. |
| QA-11 | High | Defect classification: frame/clip/game/variant/revision ID, type, severity, expected/actual, metrics, visual evidence, reproduction steps, cause, fix status and reviewer. Critical identity/anatomy/physics/runtime/required coverage/data integrity; high obvious visual/transition degradation; medium/minor cosmetic; severity may escalate based on impact. |
| QA-12 | High | Repair pipeline: quarantine defective frame/batch, reproduce, select local repair/regenerate/re-author, re-extract, revalidate same and dependent clips/variants/atlases, compare previous accepted hashes; retry budget GEN-09, no silent metric relaxation. |
| QA-13 | High | Independent artistic review: separate reviewer or independent review pass with contact sheets and motion playback, reference/variant comparison, reviewer ID/date and evidence; self-review alone not an independent human approval. If required reviewer unavailable, record pending; integrate existing PRODUCTION_ART_GATE. |
| QA-14 | Critical | Mandatory evidence: for each gate/requirement record command/tool/version, scope, input/output hashes, test fixture, threshold profile, actual measured value, status, reviewer/date, evidence path and exact release SHA. Missing evidence = NOT_TESTED/BLOCKED, not pass. |
| QA-15 | Critical | Acceptance rubric: weighted scoring per section 43 with explicit subcriteria below, zero critical defects, no missing required tests, 100% required coverage and actual art gate. ≥95/100 target only after all required categories assessed and gates passed. No fabricated score or exemption based on average. |

The V2 thresholds actually observed: maxFootDriftRatio=.035, maxAdjacentHeightChangeRatio=.12, maxAdjacentCenterChangeRatio=.12; visual standard reviewThresholds standingHeightDelta=.08, headWidthRatioDelta=.22, gaitHeightRatioDelta=.18. These are baseline definitions to inspect in code, not necessarily identical to the new formulas above. Do not substitute new QA thresholds into legacy code without calibration and migration tests. For face/hair/clothing comparison, report visible comparable area fraction and N/A (occlusion) per frame; if required coverage inadequate, collect additional approved views. At least all authored/runtime-required frames get structural validation and review; sample-based performance/metric tests report exact population/sampling. Critical visual defects require manual review even if a machine metric passes.

### 57.2. Rubric and mandatory evidence

| Category | Points | Subcriteria |
|---|---:|---|
| Character Identity | 15 | face 5, hair/clothing/accessories 5, anatomy/proportions 5 |
| Artistic Quality | 15 | style/palette/lighting 5, silhouette/readability 5, pixel quality/edge integrity 5 |
| Animation Quality | 20 | timing/spacing 5, contact/gait 5, loop/transition 5, key/in-between/secondary motion 5 |
| Directional Consistency | 10 | required views 4, phase 3, asymmetry/occlusion 3 |
| Gameplay Compatibility | 15 | all-game integration 5, input/state 5, physics/fairness 5 |
| Technical Integrity | 10 | alpha/atlas/frame validity 4, schema/hash/provenance 3, version/cache compatibility 3 |
| Performance | 10 | device FPS/frame time 4, memory/texture 3, startup/switch/PWA 3 |
| Documentation & QA | 5 | reproducible evidence 3, reports/review 2 |
| Total | 100 | every applicable subcriterion scored using evidence |

Each applicable subcriterion: 100% of points if all its explicit thresholds/checks/review pass; partial point credit only for documented measurable non-critical shortfall, proportional to predeclared checks (state formula, denominator and affected points), not subjective inflation. Required failed gates block release regardless of score. N/A is scoped and justified before execution; redistribute only within same category with documented method and reviewer approval, never for missing mandatory work. NOT_TESTED has no confirmed score; report assessed points / total and remaining unassessed, not normalized as final. No production activation without required independent art approval. Existing PRODUCTION_ART_GATE.md and verify_character_art_acceptance.py must be respected: reviewer/date, nine checks defined by verifier, active pack file hashes, standards hashes and evidence SHA-256. Read actual verifier/config first, do not fabricate acceptance JSON; current inspected production-art-acceptance.json was pending. Extend verifier compatibly only where needed; original gate cannot be bypassed by V16 score. Every gate includes exact candidate/release SHA or immutable revision and post-merge re-verification. Report score as measured only with complete evidence, not "99" by prompt assertion.

## 58. EXECUTION ORCHESTRATION, TOOL DISCOVERY & RESUMABLE DELIVERY — OPS-01..OPS-10

This is an operational prompt, not an autonomous service. Execute only actions supported and authorized in the current environment. A user supplies name + image; repo, approved baseline and tool discovery determine the rest. Do not ask redundant questions; essential identity/rights ambiguity or irreversible operations require clarification/authorization rather than guessing. Do not run work in background or promise future completion unless a supported authorized workflow exists.

| ID | Normative requirement and acceptance evidence |
|---|---|
| OPS-01 | Tool capability discovery: inventory real image generation/edit, file extraction/read/write, alpha/masks, atlas tooling, preview, code execution, browser/device tests, GitHub read/write/CI and permitted network. Verify availability and limits with actual safe calls; tool unavailable → BLOCKED scope. |
| OPS-02 | Automated tool selection: choose image tool for artistic creation, editor/processor for deterministic crop/alpha/packing, runtime/tests for validation, GitHub for commit. Prefer existing repo pipeline; compare suitability, quality, licenses and resource cost; record chosen tool and fallback. Never use fabricated art/code to substitute absent capabilities. |
| OPS-03 | Mandatory image generation verification: actual image outputs with path/bytes/hash/dimensions and visual inspection; check extraction, alpha, count and identity. Evidence links to generated files, not merely prompts/tool text. If only reused legacy frames, mark reuse; no claim newly generated. |
| OPS-04 | Checkpoint/resume: execution plan and immutable dependencies, stage statuses, output hashes, pending IDs, failures, retry counts, last accepted pack, base SHA and resume instructions. Persist after each accepted batch/stage; validate stale head and inputs on resume. |
| OPS-05 | Dependency validation: lockfile/tool/engine versions, required scripts, codecs, source references, permissions, disk/memory/texture limits, game adapters and build pipeline. Run preflight; use existing install procedures, no unauthorized dependencies/config changes; record actual commands/results. |
| OPS-06 | Generation budget: plan number of clips, directions, unique frames, batches, candidate retries, storage, transfer and available tool capacity. Mandatory actual-game/legacy parity first, then future packs and optional content; budget exhaustion does not mark required states N/A. No artificial duplicated frames or unapproved quality downgrade. |
| OPS-07 | Failure recovery: classify tool/asset/dependency/test failure, isolate staging, preserve accepted assets, retry within GEN-09, alternate supported method or mark BLOCKED; rollback exact previous descriptor per 42.8, never hide failure. |
| OPS-08 | Partial completion: record generated/validated/integrated/accepted separately; save actual deliverables, unresolved scope and precise next action; keep incomplete V16 inactive. Resume without repeating accepted work unless dependencies changed; do not commit partial runtime activation. |
| OPS-09 | Machine-readable execution plan: versioned schema with character/source/target revisions, refs, archetype/identity, requirements/applicability, tasks/dependencies, per-pack/frame expected outputs, tool/budget, acceptance evidence, statuses, checkpoint; validate JSON Schema and acyclic dependencies. |
| OPS-10 | Machine-readable acceptance report: schema, exact scope and hashes, per-requirement status/evidence/metrics, per-game/variant/state coverage, scores/gates, tests/reviewer, blockers, rollback, commit/CI and production state. Verify references and SHA; no fabricated evidence. |

### 58.1. Executable plan and report schema contracts

Use existing machine-readable repo records where equivalent; otherwise create versioned logical files character_execution_plan_v16.json and character_acceptance_report_v16.json, plus art/animation/texture contracts and migration records described above. JSON Schema required fields/types and cross-record validation; example skeletons below are illustrative templates, NOT evidence or executed data. In actual records resolve all placeholders or use null with explicit unavailable reason and non-passing status.

~~~json
{
  "schemaVersion": 1,
  "standard": "DCS-V16-U",
  "characterId": "<stable-id>",
  "operation": "CREATE_OR_REDESIGN",
  "baseCommitSha": null,
  "sourceVersions": [],
  "targetVersion": 16,
  "identityRevision": null,
  "referenceHashes": [],
  "archetypes": [],
  "tools": [],
  "budgets": {},
  "requirements": [],
  "tasks": [
    {
      "id": "IDENTITY",
      "dependsOn": [],
      "scope": "master-reference",
      "expectedArtifacts": [],
      "acceptanceChecks": ["ART-06", "ART-11", "GEN-01"],
      "status": "NOT_STARTED",
      "evidence": [],
      "attempts": 0,
      "blocker": null
    }
  ],
  "checkpoint": null
}
~~~

~~~json
{
  "schemaVersion": 1,
  "standard": "DCS-V16-U",
  "characterId": "<stable-id>",
  "candidateRevision": null,
  "baseCommitSha": null,
  "releaseCommitSha": null,
  "requirements": [],
  "coverage": [],
  "tests": [],
  "qualityVariants": [],
  "metrics": [],
  "rubric": {"assessedPoints": null, "unassessedPoints": 100, "finalScore": null},
  "migration": null,
  "rollback": null,
  "review": null,
  "gates": [],
  "ci": null,
  "blockers": [],
  "productionStatus": "NOT_TESTED"
}
~~~

Actual plan must enumerate every applicable requirement ID, tasks with unique IDs/dependencies, expected frame/clip/game/variant outputs, estimated budget and acceptance criteria. Report requirement entry: id, applicability, reason, status, metric/threshold, artifact hashes, evidence IDs, test IDs and reviewer. Evidence record: id/path/hash/tool/command/date/scope/actual result; test record includes device/environment and candidate revision. Enforce known status enum NOT_STARTED, IN_PROGRESS, GENERATED, IMPLEMENTED, TESTED, ACCEPTED, BLOCKED, FAILED, NOT_TESTED, N/A; N/A requires reason and approval when applicable. Structural schema pass alone is not semantic acceptance. Validate no missing requirement, no cyclic dependencies, no dangling refs, hashes match, coverage denominator predeclared, all required gates passed and actual production art approval. Candidate can be committed disabled with explicit status where repository permits; only verified accepted descriptor can activate. Main re-fetch and CI must be linked to exact SHA; if merge changes SHA, revalidate appropriate checks.

### 58.2. Mandatory extended requirements ledger and execution order

All groups below are normative. Every ID appears in the actual plan and report exactly once as a requirement record; related evidence can be shared by reference only when it truly supports each requirement. All Critical/High and unlabelled requirements are mandatory when applicable. Do not use N/A to evade unavailable tools or failed tests. BODY IDs identify supported archetypes; only applicable anatomy profiles for that character require assets, with reason for other profiles. Distinguish documented from implemented/tested/accepted.

| Group | IDs | Count |
|---|---|---:|
| Advanced Art | ART-01..ART-12 | 12 |
| Animation Timing | ANI-01..ANI-12 | 12 |
| Body Archetypes | BODY-01..BODY-15 | 15 |
| AI Generation | GEN-01..GEN-12 | 12 |
| Texture Standards | TEX-01..TEX-10 | 10 |
| Fighting System | FGT-01..FGT-12 | 12 |
| Quantitative QA | QA-01..QA-15 | 15 |
| Execution Operations | OPS-01..OPS-10 | 10 |
| Facial Fidelity | FACE-01..FACE-15 | 15 |
| Final Acceptance | FA-01..FA-15 | 15 |
| Extended total | | 128 |
| Legacy Migration | MIG-01..MIG-18 (section 42) | 18 |
| Helia artistic parity | HAP-01..HAP-08 | 8 |
| Selection presentation | SEL-01..SEL-05 | 5 |
| Helia Motion Foundation | HMF-01..HMF-32 | 32 |
| Combined tracked requirements | | 191 |

Execution order: input + repo/tool discovery → version detection/legacy inventory → capability/body archetype → art contract/identity lock → approved Master/turnaround + FACE-01..03 baseline and Master Face + FACE-06 calibration → measured animation/transition/texture budget plan → independent generation batches → extraction and frame-level QA → targeted repair or blocked checkpoint → accepted Master animation library → deterministic packing and six variants + FACE-07 export checks → real all-game integration → migration/physics/regression/cache QA → performance and physical device QA → independent art review + FACE-10..15 facial acceptance + rubric + all release gates → disabled staging/commit as appropriate, accepted activation and main integration per 42 and 48 → SHA-specific CI and final acceptance evidence. Failure anywhere retains valid legacy or disables unaccepted new entry. No extra user input beyond name/reference unless essential ambiguity/permission prevents safe work.

Pilot coverage before broad rollout: one actually active V14 character direct to V16; Helia for runner/fighting V15→V16; Ersel as male reference; Darya & Pishi as female/companion; Uzudi for winged/asymmetric cases; add an approved cape and non-humanoid archetype when available. These are candidates, not completed pilots. Validate real active versions and applicable paths; no one pilot substitutes for the others. Keep existing roster working and existing production gate pending until real acceptance. Apply section 60 FA-01..FA-15 per character and include every ID in the requirement ledger; do not expand the text endlessly in place of implementing and measuring the system.

## 59. FACIAL FIDELITY & ZERO VISUAL REGRESSION STANDARD — FACE-01..FACE-15

**Mandatory for every new character, redesign, migration, repair, pack, quality variant and active game.** This section extends (never replaces) ART, ANI, GEN, TEX, QA, OPS and MIG. DCS-V16-U remains the runtime standard; no new runtime version number, identity or schema migration is implied by this document revision. Preserve the best accepted face, not merely the latest version number. Do not interpret identical identity landmarks as proof of artistic fidelity. Face includes visible identity-bearing head features appropriate to the character's anatomy (eyes, brow, nose, lips, chin, hairline, facial hair and equivalent features); no invented human features on nonhuman characters. Hidden/back-facing or naturally occluded features are N/A only for the specific view/feature, with recorded reason; the visible head silhouette and remaining features still require acceptance.

### 59.1. Normative face requirements

| ID | Priority | Requirement and mandatory evidence |
|---|---|---|
| FACE-01 | Critical | Zero facial visual regression: inventory the original and all available approved V14/V15/V16 face assets, portraits, directions, runtime variants and clips. Select the strongest applicable accepted baseline per view/pose/variant with evidence and approval before generation; never use a known defective or merely newer face as the baseline. Candidate must be no worse in identity, readable detail, pixel craft, edge quality, temporal stability and intended expression at comparable render conditions. For new characters compare against the approved source/Master and accepted style exemplar; exemplar is not a substitute face. Missing legacy evidence is a blocker for a claim of legacy parity, not permission to invent it. |
| FACE-02 | Critical | Create an immutable native-resolution Master Face with neutral close-up, full-head crop, approved expression set, face/hair masks, landmark coordinates, shade roles and provenance. Preserve source reference bytes and highest-quality accepted art, including editable layers where possible. Do not count AI enlargement, interpolation, sharpening or synthetic pixels as native detail. Master Face and full-body Master share identity revision and hashes; verify that both agree before animation. |
| FACE-03 | Critical | Author/approve all eight head directions with matched perspective, scale, light, asymmetry and expression; include dedicated runner/fighting side references if camera or pose differs. Preserve side-specific traits; no blind mirroring, flat face pasted on rotated heads, or invented facial details on the back view. Store visible feature flags, expected projection and approved anchor/pose references. |
| FACE-04 | Critical | Preserve each visible identity feature separately: eye shape/spacing/iris where resolvable, brows, nose, mouth/lips, chin/jaw, cheek and skin shade structure, hairline and facial hair. Respect expression and occlusion, character-specific stylization and actual pixel grid. Compare equivalent poses using crop overlays and native-resolution contact sheets; zero unauthorized feature removal, malformed eyes/mouth or loss of a previously readable identity feature. Do not force detail that cannot exist at the approved logical grid; choose a compliant profile or block activation. |
| FACE-05 | Critical | Temporal identity lock: use approved face/head assets or pose-aware reference conditioning, anchor registration and local authoring/repair; keep head shape and scale consistent, respecting intended perspective and animation. Review every required visible frame and adjacent pairs, including loop endpoints and state/direction changes. Zero unintended face morph, wandering eyes, shifting mouth, hairstyle changes or texture swaps. No indiscriminate static face copy across incompatible poses or frozen expression where animation requires movement. |
| FACE-06 | Critical | Define a measured face-detail floor for each applicable game × camera × direction × quality variant (Desktop, Mobile, Compact, Runtime, Lite, Detail), including logical native face width/height, independently resolvable feature clusters, feature visibility, effective displayed physical pixels/DPR and approved sampling. Freeze floors from the best comparable accepted runtime reference and Master-derived pilot renders before bulk generation; floors may not be weakened to pass a failing export. Cell dimensions alone are insufficient. Record minimum values, worst frame and render evidence. |
| FACE-07 | Critical | Downsample once from approved Master or a deliberately authored variant derived from it, using calibrated pixel-grid sampling and approved palette/alpha. Inspect actual decoded atlases, trim offsets, filtering, DPR, zoom and screenshots; preserve readable identity clusters and avoid blur, halo, ringing, alias shimmer and aggressive quantization. A variant-specific hand-authored pixel correction is allowed only if identity, scale, pivot, motion mapping and provenance remain unchanged and review passes; no independent generative redesign. No runtime automatic per-frame resizing. |
| FACE-08 | High | Use GEN-06 batches only when face cell detail passes; begin with small pilot batches, reduce to 1–4 cells or individual native-resolution poses as necessary. Increase native canvas/pixel budget or use local authoring when detail fails; split 24–32-frame cycles rather than sacrificing face pixels. Record chosen batch sizes and rejections; no duplicated filler frames or generation of an entire low-resolution mega-sheet to satisfy nominal counts. |
| FACE-09 | Critical | Prefer localized face/head repair with approved Master crop, pose reference, previous/next frame, defect mask and correct anchors. Preserve accepted opaque pixels outside the approved mask/boundary (ART-12); verify before/after pixel diff, mask, hashes and edge continuity. Revalidate neighboring frames, loops, every dependent export and relevant games. Never redraw a good body or another accepted face unnecessarily. |
| FACE-10 | Critical | Produce matched before/after evidence for migration and repair: original, chosen accepted legacy/reference, candidate native crop, aligned equivalent view/pose, actual prior/candidate in-game renders at equal display conditions and synchronized playback. Include neutral, walk, run, jump, fall/land, slide/crouch, combat and other required states as applicable. Record exact asset and build hashes, device, variant, scale and comparison outcome. Do not compare a large candidate portrait with a tiny legacy gameplay sprite or treat unsupported old states as comparable. |
| FACE-11 | Critical | Zero unintended blur, edge flicker, ghosting, pixel-cluster shimmer, palette pulsation, face jitter and texture bleeding. Measure on registered visible facial regions and actual rendered sequences, separating intended expression, head motion, camera movement, foreshortening and occlusion. Inspect native 1×/2× pixel-grid crops plus real gameplay display at target DPR and frame rates; record worst transitions and frame IDs. |
| FACE-12 | Critical | Independent artistic review covers all applicable game renderers, directions, required states, six enabled variants, UI portraits, and desktop/physical mobile target profiles; review actual playback and frames, not just presentation art. Capture review scope, reviewer/date, per-feature fidelity judgments and issue evidence. An independent pass is not proof of independent human approval; where required approval/device unavailable, record BLOCKED/NOT_TESTED. Existing production art gate remains mandatory. |
| FACE-13 | Critical | Preserve immutable accepted legacy/source assets and last-known-good descriptors. Failed redesign, export, runtime test or unavailable evidence leaves the accepted active version untouched (or uses verified rollback); new unaccepted characters remain disabled. Never mix arbitrary incompatible face/body revisions, change competitive scale, or silently fall back to a visibly inferior pack. Any fallback must pass applicable compatibility and art gates. |
| FACE-14 | Critical | Non-waivable facial release gate: all applicable FACE IDs accepted, zero known facial defects/regressions, calibrated detail floors met, all required comparisons and approvals present, performance/physics/coverage and existing production gates passed. A 95/100 or 100/100 overall score, faster startup or larger frame count cannot override a face failure. Staging is allowed only inactive; activate or publish only after verified acceptance and SHA-specific CI under existing branch rules. |
| FACE-15 | Critical | Dedicated regression suite and evidence in the existing execution plan/report (or versioned equivalent): test per-feature visibility/detail, registered landmarks, palette/alpha, local repair boundaries, sampling, effective face resolution, temporal motion, before/after legacy comparison, all applicable runtime variants and game paths. Use approved positive golden references and deliberately defective fixtures (blur, missing eye, malformed mouth, shifted feature, face shrink, incorrect mirror, color/texture flicker, lossy/low-res export, stale atlas). Demonstrate rejection of critical defects; store commands, profile/version, counts, measurements, evidence hashes, reviewer and exact candidate/release SHA. Automated checks complement, never replace, artistic review. |

### 59.2. Calibration, measurement and comparison protocol

Before producing mass animation, create a versioned per-character face fidelity profile with reference revision/hash, selected baseline per comparable group, anatomy-specific region masks and landmarks, visibility/projection rules, approved expressions, device/renderer/variant matrix, effective native/display face sizes, feature-cluster floors, sampling policy, calibrated tolerances, review criteria and approval. Measure width/height on the visible registered face mask in logical pixels, not padded atlas cells; document visible area and confidence. Compare equivalent view, pose/expression, illumination, scale, sampling and display size. Distinguish intentional stylized changes approved by the user from defects; an approved new identity revision cannot be used to conceal lost craft or runtime regression.

Use QA-01 landmark error and palette matching as diagnostic starting guards (mean normalized landmark error ≤0.05 and comparable palette agreement ≥95%, subject to calibration), not sufficient acceptance. Also measure per-feature existence/readability, worst individual landmark displacement, native face dimensions, silhouette/edge integrity, registered temporal residuals and intended feature-cluster preservation. Use calibrated positive and defective examples, document false accepts/rejects and predeclare thresholds and sample coverage. Numeric thresholds are character/variant-specific; do not invent universal minimum pixels or claim perceptual equivalence from SSIM/PSNR alone. A single unreadable formerly visible eye or other critical feature loss fails regardless of averages. Unknown or occluded measurements carry reason, never synthetic pass values. No validated profile, insufficient comparable reference or missing required actual render evidence means BLOCKED or NOT_TESTED.

Keep the six variant targets and measured device budgets as constraints, not mandatory permission to reduce face quality. If a nominal 64 px Lite cell or another profile fails, prefer tighter safe trim/packing, lazy loading, fewer resident pages, lossless transfer, separating FX, deliberate native pixel correction, or a larger approved cell with unchanged world scale. Re-measure device budgets. If no solution satisfies both fidelity and performance, keep the last accepted version active; do not silently remove a required variant, reduce head/body proportions or inflate world-scale.

### 59.3. Binding conflict resolution and execution sequence

Within feasible artistic solutions, prioritize in this order: (1) original character identity, (2) face detail and artistic fidelity, (3) body and garment quality, (4) visual continuity between frames, (5) animation fluidity, (6) target frame count, (7) file size and memory optimization. This priority is not permission to violate any mandatory coverage, gameplay/physics, animation acceptance, memory/device budget or existing release gate. Reduce optional scope or generation batch size, not required quality; unresolved conflicts block activation. Frame counts remain authored targets and must satisfy actual required motion coverage without padding or hidden reuse.

Execute FACE-01..FACE-03 and FACE-06 pilot/calibration before bulk frame generation; enforce FACE-04/05/08/09/11 throughout generation and extraction; execute FACE-07/10/11/12/15 on exported variants and integrated runtime; enforce FACE-13/14 on every activation, migration, rollback and release. Store face evidence within the existing 65 deliverable groups (identity/face reference, before/after, artistic QA, technical QA, regression and production readiness), not as an invented completed artifact. The execution plan and acceptance report must enumerate all fifteen IDs exactly once and link each requirement to its own applicable scope, evidence and status. No face-quality claim or production certification based solely on this written prompt.

**Final execution instruction:** Read sections 00–63 in full before acting. Execute section 50 together with all applicable ART, ANI, BODY, GEN, TEX, FGT, QA, OPS, FACE, FA, MIG, HAP, SEL and HMF contracts. The final quality target is the highest evidence-backed art and gameplay quality possible, not the longest prompt, largest atlas or most nominal frames. No fabricated assets, tests, commits, or approval.


## 60. DCS-V16-FA — WORLD-CLASS CHARACTER FINAL ACCEPTANCE (FA-01..FA-15)

**Binding scope:** Every new character, existing V14/V15 redesign and already active V16 candidate; applies to each applicable game, direction, state, variant and device. This is an execution and acceptance protocol, not a claim of certification. The previous 131 requirements remain normative. FA extends their evidence and release gates; it never overrides FACE, MIG, physics, or existing production-art acceptance. No runtime V17 or automatic version promotion.

### 60.1. Mandatory acceptance work packages

| ID | Priority | Work and non-waivable acceptance evidence |
|---|---|---|
| FA-01 | Critical | Master Face: preserve original and best comparable approved assets; author native detail, masks, expression references and per-view feature floors under FACE-01..06. Approve at native and actual gameplay scale before bulk generation. Record source/Master hashes, calibrated face dimensions and smallest readable feature clusters. Enlargement alone fails. |
| FA-02 | Critical | Eight-view turnaround N, NE, E, SE, S, SW, W, NW plus dedicated side views when needed. Author and approve matched orthographic views, landmark registration, light and asymmetry; all eight views required for eight-direction actors. Reject incorrect back/diagonal views, unauthorized mirror and identity drift. Store contact sheets and native crops. |
| FA-03 | Critical | Walk: author contact, compression, passing, extension, push-off and both step halves in every required direction; target 12–16 meaningful poses per cycle, explicit timing and any deliberate holds. Validate gait-distance synchronization, limb integrity and planted-foot stability at min/nominal/max supported walking speeds. Retain frame provenance and measured QA-03..06 results for every direction. |
| FA-04 | Critical | Run/Sprint: distinct gait mechanics and authored progression; target 16–24 world poses and 24–32 runner poses per cycle. Do not pad with repeated images, reverse playback, or frame interpolation artifacts. Dedicated forward-facing runner side art: face and torso orientation agree with actual travel and side-view camera, including left/right where supported. Distinct sprint posture/stride, flight and contacts; log semantic and decoded-image distinctness separately. |
| FA-05 | Critical | Jump/land: author anticipation, takeoff, rise, apex, fall, contact, compression and recovery for all eight supported world directions. Physics owns height, air time and landing; maintain native identity and world scale, no baked displacement or teleport. Test standing/running jumps, midair direction changes, early/late contact and low/high landing profiles where supported. Capture per-direction contact and event timing traces. |
| FA-06 | Critical | Direction changes: test all 56 ordered non-self direction transitions for each eight-direction locomotion state at representative phase bins (contact, passing, swing, opposite contact) plus rapid diagonal reversals and neutral/restart. Preserve normalized gait phase, intended foot support, root/anchor and facing. For airborne states exercise permitted transitions; document physically unsupported routes, not missing assets. Capture worst cases and QA-07 metrics. |
| FA-07 | Critical | Transition graph: execute idle→walk→run→sprint→jump→fall→land→run→stop→idle, run→slide→run, hit/recovery and actual game-specific interruption routes. Enumerate every reachable edge from runtime graph, test at phase boundaries and under repeated inputs; no skipped required event, deadlock, abrupt scale jump, pop or extra root motion. Validate held and rapid input, pause/resume and restart. |
| FA-08 | Critical | Matched comparison: original, strongest approved V14/V15/V16 reference and candidate at identical camera, world scale, pose, DPR, backdrop, sampling and playback rate. Capture before/after crops, contact sheets and synchronized clips; regressions in any visible identity feature, motion, or renderer block activation. New characters use approved Master and style exemplars. Archive legacy assets and tested rollback descriptor. |
| FA-09 | High | External benchmark: use legally accessible footage or own captures for visual criteria only, not copyrighted sprite extraction or character copying. Compare Metal Slug (pixel clusters/readability), Street Fighter III: 3rd Strike or KOF XIII (pose/weight/impact), Dead Cells (transitions), Celeste (control/jump responsiveness), Hyper Light Drifter (directional readability). Record actual source URL, access date, comparison conditions, observable criterion, candidate result, reviewer and gap. Differences in art style or mechanics are not defects by themselves. No assertion of parity without comparative evidence. |
| FA-10 | High | Refresh-rate matrix: run actual fixed-step gameplay and render timing at 30/60/120 Hz or measured supported refresh, plus jittered frame intervals and a throttled/long-frame case. Record actual vs requested refresh, visual frame cadence, p50/p95/p99, dropped frames, simulation ticks and input-to-visible-response timing; compare against frozen device budgets. Emulated timing is not a physical 120 Hz result. No animation speed or gameplay outcome drift across rates. |
| FA-11 | Critical | Physical devices: Android Chrome and iPhone Safari/PWA on real hardware; record model, OS/browser, DPR, measured refresh, build SHA, graphics profile and thermal/network conditions. Exercise touch movement, direction, run, jump, land, slide, game switching, offline/cold/warm startup and cache update; capture actual screen recording and measurements. Browser emulation complements but never substitutes real hardware; unavailable physical tests remain BLOCKED/NOT_TESTED. |
| FA-12 | Critical | Six quality variants: compare native decoded frames and actual display at Desktop/Mobile/Compact/Runtime/Lite/Detail; no unauthorized face, costume, pivot, scale, timing or physics change. Use FACE-06 floors per game/view/profile; inspect worst frames, edge stability, DPR and sampling. If a cell is too small, re-author/pack/stream or approve a measured larger cell, not a lower floor. |
| FA-13 | Critical | All-game compatibility: derive registry from exact candidate, test every selectable game and character-specific renderer, lobby portrait, selection, pause/restart, PWA offline/rollover, control and input paths. Exercise actual supported states, hitboxes, scoring, fairness, performance and asset URL/manifest integrity. Future combat assets are not shipped combat gameplay; never restore retired mechanics solely for this standard. Validate refreshed playable bundle against source and exact deployed revision. |
| FA-14 | Critical | Independent art review: a reviewer other than the creator evaluates every applicable direction/state/variant and matched clips against predeclared FACE/ART/ANI/QA criteria, at native and gameplay scale. Record reviewer identity/role, date, candidate hashes, defects, decision and evidence. An automated or self review is not independent human acceptance. Re-review changed artifacts after repair. |
| FA-15 | Critical | Final production acceptance: 100% required coverage, all applicable requirements in the 191-item ledger accepted, zero known critical/high visual or functional defects, all mandatory device/review and existing production-art gates passed, approved performance budgets, verified rollback, exact-SHA CI success. Target ≥95/100 per rubric; an aspirational 100/100 is never fabricated. Stage candidates disabled until acceptance; activate individually with stable slug and atomic source/playable/cache version. Verify main and deployed build separately; no unsupported claim of deployment. |

### 60.2. Roster-wide migration and regression containment

For a bulk redesign request, discover the entire live roster from the authoritative registry and cross-check runtime resolvers and manifests; do not rely on a hard-coded list or filename/version alone. The snapshot in [DCS-V16-FA-ROSTER-BASELINE.json](DCS-V16-FA-ROSTER-BASELINE.json) is an auditable starting inventory, not a live registry, proof of art approval or activation instruction. Reconcile roster additions/removals and active version changes against the exact base SHA on each run; regenerate the plan rather than silently dropping a character. Existing V16 characters must undergo FA review/repair too. New characters use the name/reference input in section 00; bulk migration uses existing approved sources, and missing or ambiguous sources block only the affected character.

Wave A: Helia and Zohre (already declared V16) audit and repair; validate one direct V14→V16 pilot and the V15→V16 path using Helia V16.3 as the mandatory motion and pixel-quality reference and Darya/Arsal only as supplementary anatomy/identity references. Wave B: remaining V15 including Uzudi with wing/asymmetry checks; Darya companion and sleeve/hair stability; Arsal male motion quality. Wave C: remaining V14 in small independent waves grouped by actual anatomy/capability, prioritized by observed defects and usage; direct V14→V16 permitted, no interim V15 requirement. A pilot pass never certifies other characters. Existing approved V16 is not automatically regressed to V15. Pause a wave on shared regression; repair and rerun impacted candidates before proceeding.

For each character: inventory source and runtime assets, select strongest accepted references, snapshot hashes and selection ID, lock identity, author native Master and eight-view pilot, calibrate face floors and measured budgets, approve key poses, produce directional clips, compare legacy, pack six variants, integrate all applicable games, run acceptance matrix, collect independent approval and physical-device evidence, commit candidate, validate exact SHA, activate only after gates, verify deployment and rollback. Retain accepted work at each checkpoint and keep unaccepted entries inactive. Never use another character's face or body as a replacement, nor batch-resize old sheets and relabel as V16.

### 60.3. Evidence matrix and acceptance mathematics

Expand required scope from actual capabilities and all reachable states before generation; persist row keys (characterId, candidateRevision, gameId, view/direction, clip/state, variant, deviceProfile, testId). Record per-row required/applicability, source and output hashes, frame IDs, timing and contact events, expected threshold, measured value, evidence path/hash, test tool/version, environment, reviewer and status. Missing rows fail coverage; N/A requires a concrete applicability reason and approval where required. Report each FA ID once in each character's existing requirement ledger, linked to its matrix rows; never count a single clip as evidence for all directions or all devices.

Core motion evidence must include native frame count, decoded unique pose count, explicit hold count, full cycle duration, per-frame duration, phase/contact mapping, maximum foot displacement, pivot and scale drift, worst loop/transition error, physics event timing, and actual display cadence. Freeze thresholds from QA-01..09 and per-character FACE-06 before production. Render and animation FPS are different. Do not increase animation frame count at the cost of face pixels or change physical speed to match art. Use actual recorded measurements, not nominal target values. Store both normal-speed and frame-step proof. Required coverage = accepted applicable rows / predeclared applicable rows; an empty denominator cannot certify a character.

Evidence gate requires exact candidate revision, source and output asset hashes, reproducible commands, full report, independent review and physical-device evidence. A documentation commit, generated sheet, successful validator, or prior V16 release alone cannot certify this phase. The existing PRODUCTION_ART_GATE remains authoritative for production; extend its verifier against the actual manifest/runtime format when implementing new evidence, with positive/negative tests and without weakening old checks. Record any missing tools, unavailable source, pending approval or unsupported device as BLOCKED/NOT_TESTED. Do not mutate acceptance JSON to approved without evidence.

### 60.4. Final execution and stopping rule

Execute, measure, repair and release rather than repeatedly expanding the prompt; sections 61–63 are mandatory refinements to this acceptance contract. Required design objective is the best achievable native clarity and natural responsive movement, not arbitrary maximum frame counts. No auto-activation on generation success; a failed check retains the last-known-good descriptor. A scope-limited standards update can be committed independently of asset production; state explicitly that no character is certified by that commit.

Project-local router, create-game-assets, threejs-scene-setup and game-feel skills apply; the inspected engine is Canvas 2D with three.js-backed simulation (three 0.185.1 at baseline), not Phaser. Re-read the lockfile on each execution. Preserve fixed-step simulation, canonical proportions, foot pivots, controls, collisions, and existing workflows. The technical references below are informative; use actual engine APIs, not generic example code.

## 61. Helia V16.3 — Artistic & Animation Quality Baseline

Use the [Helia V16.3 motion evidence](../dcs-v16/helia-motion/README.fa.md) and its executable atlases for comparison. Compare each character at its canonical in-game size and use its own approved identity sources. Apply these gates alongside sections 44, 59 and 60.

| Requirement | Acceptance evidence |
| --- | --- |
| HAP-01 | Compare the character with Helia V16.3 at native desktop and mobile scale. Record equivalent or better readability and motion continuity in the applicable states. |
| HAP-02 | Review the character card alongside other roster cards at desktop and mobile widths. Verify the eye line, safe crop, readable silhouette and source revision. |
| HAP-03 | Use complete, coherent silhouettes for animated frames. Review in-betweens for detached limbs, visible segment rotation, double outlines and unnatural anatomy. |
| HAP-04 | Archive distinct illustrated source poses for the main gaits and reachable actions. Label source poses, interpolation and holds in the animation manifest. |
| HAP-05 | Play the exact deployed atlases through idle, gait changes, airborne phases and recovery at normal speed and frame by frame. Verify contact phase, ground pivot and transition endpoints. |
| HAP-06 | Compare the eight directional face references and decoded game frames with the strongest accepted character-specific art. Verify identity, hair, head volume and facial features across gaits. |
| HAP-07 | Record side-by-side motion, selection and gameplay captures with the exact asset revisions. Attach the independent visual review alongside the software evidence. |
| HAP-08 | Promote the production pack after applicable HAP, FACE and FA gates pass and physical-device evidence is linked to the exact candidate. Keep the approved fallback active while a gate is pending or fails. |


## 62. Character selection presentation

Use [the selection presentation contract](CHARACTER_PORTRAIT_STANDARD_V1.md) for all built-in characters. Compare the chosen full-body art, grid crop and in-game preview side by side for identity, with Helia V16.3 as the scale and visual presentation reference.

| Requirement | Acceptance evidence |
| --- | --- |
| SEL-01 | Show the selected character in a full-body hero with the top of the hair, hands and footwear visible. Verify contrast against the actual game UI and a balanced silhouette at desktop and mobile widths. |
| SEL-02 | Compose a separate head-and-shoulders crop from the same approved art. Verify hair, eyes and distinguishing features at the displayed card size, including the narrowest supported roster. |
| SEL-03 | Use the same localized names, roster order, selected state and accessible game controls on touch and keyboard. Record the saved selection across reload. |
| SEL-04 | Ship the hero and card portrait under the same release as the gameplay atlas. Verify decoded art, replacement of any old cached portrait and loading in an offline roster. |
| SEL-05 | For a Helia-based migration, record which Helia revision defines clip phases and durations and which sources define the target's anatomy, costume and asymmetric details. Count drawn key poses and sampled in-betweens independently. |



<a name="63-helia-motion-foundation--universal-foundational-redesign-hmf-01hmf-16"></a>

## 63. HELIA MOTION FOUNDATION — UNIVERSAL FOUNDATIONAL REDESIGN (HMF-01..HMF-32)

### 63.1. Normative authority and pinned reference

Helia V16.3 is the roster-wide mandatory reference for the quality and mechanics of visual locomotion, not a template for identity. This applies to every new character and every existing V14/V15/V16 character, male/female, with or without accessories. For non-humanoids, preserve equivalent gait/contact quality and document genuinely inapplicable states. Sections 04, 42, 44, 59–62, competitive rules and production gates remain binding; if a Helia example is weaker than an existing accepted target or stricter V16 requirement, use the stronger requirement. Do not copy its known deficiencies or claim it has passed independent art or real-device gates.

Pinned source: [Helia V16.3 motion rebuild, 3f8e77b](https://github.com/Parsa-Emami/Demian/commit/3f8e77b7e5b85330c94068ab38cadb6dd0c3d729). Resolve these actual files from that revision or a later explicitly approved, measured non-regressing Helia revision:

- [Motion report](../dcs-v16/helia-motion/README.fa.md)
- [Source layout](../../sources/helia-v16-rebuild/layout.json)
- [Candidate descriptor](../../sources/helia-v16-rebuild/candidate.json)
- [Animation manifest](../../sources/helia-v16-rebuild/runtime/manifests/helia_animation_manifest_v16.json)
- [Runtime atlas](../../sources/helia-v16-rebuild/runtime/helia-atlas-v16-runtime.json)
- [Runner atlas](../../sources/helia-v16-rebuild/runtime/dino-run-v16/atlas.json)
- [Motion generator](../../tools/helia_motion_art.py), [build pipeline](../../tools/build_helia_v16_rebuild.py), [continuity test](../../tests/js/HeliaMotionContinuity.test.js).

Record actual reference commit, artRevision, atlas/manifest/image hashes and candidate scope before generation. The source candidate is inactive by default; practice export is not production certification. Do not automatically switch baseline by newest version number.

Use the verified Helia V16.4 motion techniques in [section 63.8](#638-motion-techniques-from-helia-v164) as mandatory redesign criteria alongside the pinned V16.3 comparison. Treat the Helia materials as motion studies and the target character's approved materials as its sole identity source. The V16.4 practice candidate is eligible to become the pinned reference after independent artistic acceptance, real-device and performance acceptance, and completion of its remaining applicable animation coverage.

### 63.2. Mandatory transfer vs. independent character design

| Transfer from Helia for every applicable character | Preserve or author independently |
|---|---|
| Grounded natural stance, head/body stability, breathing cadence, readable silhouette and pixel-cluster clarity | Face, hair, body type, natural height, outfit, expression, accessories |
| Eight-direction views, head carriage, alternating arm and leg arcs, support foot and phase through walk, run and sprint | Own anatomical landmarks, hair, sleeve and footwear contours on those poses |
| Dino Run side-on body, three-quarter gaze on rightward runs, distinct run and sprint, continuous acceleration, stops and turns | Eye registration, expression details and clothing folds on Helia’s arm path |
| Takeoff, tuck, apex, descent, landing, recovery and slide entry, hold and exit, with matching joint targets and bounds | Fabric compression, hair movement and accessories attached to the same figure |
| Logical pixel density, render aspect/pivot, six quality profiles, trim metadata, sampling and offline quality | Distinct natural proportions, extra canvas for wings/cape/companion; no squeezing body to fit |
| Card/hero hierarchy, full-body visibility, face clarity, crop and version binding | Character-specific portrait from own approved Master, never Helia's artwork |
| Shared physics, input response, scoring and collision fairness; SHA-pinned QA and rollout | Existing authorized gameplay capabilities only; no new competitive advantage from art |

### 63.3. Reproducible numeric baseline (Helia V16.3 observed, not invented acceptance measurements)

These V16.3 measurements remain minimum comparison targets for grounded humans wherever §§63.24 and 63.26 do not set stricter requirements. Use the current Classic exposure order and 32 poses per gait and direction. Any other deviation requires documented stronger art and performance evidence, approval and no regression of FACE, FA or TEX requirements. Count distinct decoded poses unless specified otherwise. Distinguish authored keys, generated in-betweens, mirrored or reused poses and holds. No duplicate padding, fake FPS or interpolation artifacts.

| Open World clip, per direction | Logical frames | Nominal duration (ms) |
|---|---:|---:|
| Idle / breathe | 8 | 1000 |
| Walk | 16 | 888.8889 |
| Run | 16 | 615.3846 |
| Sprint | 16 | 533.3333 |
| Start walk/run/sprint, stop walk | 6 | 160 |
| Stop run | 6 | 180 |
| Stop sprint | 8 | 220 |
| Turn | 6 (3 decoded unique in Helia; improve if necessary) | 100 |
| Walk-to-run / run-to-sprint | 6 | 130 |
| Walk-to-sprint | 6 | 150 |
| Takeoff | 6 | 166.6667 |
| Jump / fall | 8 | 250 each |
| Land | 8 | 160 |
| Land-to-walk/run/sprint | 7 | 130 |
| Hard landing | 8 | 230 |

Every comparable ground gait has 16 distinct decoded poses per direction; Idle has 8. Provide both support-foot phase paths for transitions where needed. Helia's alternate run-to-sprint path and selected social/turn clips reuse poses; do not inherit weak holds as a goal. Remaining reachable clips and stricter targets in sections 11–14 apply; compare the complete real manifest, not just this summary.

| Dino Run clip, per side | Logical frames | Nominal duration (ms) |
|---|---:|---:|
| Idle | 8 | 1250 |
| Walk | 16 | 800 |
| Run | 32 | 800 |
| Sprint | 32 | 695.6522 |
| Run start | 6 | 208.3333 |
| Run-to-sprint (both support phases) | 6 | 130 |
| Takeoff | 6 | 166.6667 |
| Jump / fall | 8 | 250 each |
| Land | 8 | 160 |
| Slide enter | 4 | 125 |
| Slide | 8 | 800 |
| Slide exit | 6 | 166.6667 |
| Hard landing | 8 | 230 |

Run and sprint require 32 distinct decoded poses each per facing for comparable humanoids; right-facing is mandatory for normal player travel, left-facing for supported reverse/other actors. Provide eight phase-aware exit routes (including the normal exit) for the eight slide poses or a demonstrably equivalent continuous mapping. Different jump/slide artwork and timing curves are allowed when they meet or exceed continuity, clarity, legal bounds and existing physics event windows; the nominal durations above are visual clip metadata, not gameplay durations or input locks.

Shared profile observed: natural-locomotion-v2 / shared-ground-v2; phaseDriver=travelled-distance, stride lengths walk=3.4, run=6, sprint=6.4, crawl=1.35, maxStrideHz=1.55, landingSeconds=0.16, jumpBufferSeconds=0.14, coyoteSeconds=0.11, heldApexGravity=0.65, releasedRiseGravity=1.65, recoveryInterruptible=true, jumpProgressDriver=vertical-velocity. Re-read shared engine defaults and match authoritative physics; do not override competition rules to match reference numbers. Preserve input responsiveness and phase through speed/direction changes.

| Profile | Helia logical cell px | Decoded bytes (reference, not mandatory allocation) |
|---|---:|---:|
| Lite | 49 | 4027824 |
| Compact | 55 | 5004720 |
| Runtime | 88 | 11976704 |
| Mobile | 104 | 16359424 |
| Desktop | 100 | 15184800 |
| Detail | 128 | 24245456 |
| Dedicated runner | 96 | 4352760 |

Master normalized source cell: 160 px; retain separate native-resolution Master Face and turnaround, do not treat 160 px as native detail ceiling. Common normalized untrimmed pivot (0.50, 0.94), directionDepthScale=0, northSouthScale=1, diagonalScale=1; preserveAspectRatio=true, frameBlend=false, lockBodyScale=true, singleSilhouette=true, physicsOwnsJumpHeight=true, dedicatedSlide=true, smoothSampling=false. Observed referenceBodyHeightRatio=0.7 and referenceBodyWidthRatio=0.35625 are comparison/calibration values for Helia only; never force another identity or body archetype into her silhouette. Maintain target's canonical world height and pixel density. No per-frame autosizing; transparent trim with offsets must reconstruct the same logical canvas. Actual hardware budgets and FACE-06 floor override cell defaults; if inadequate, improve packing/streaming or re-author and validate rather than silently reducing clarity.

### 63.4. Foundational redesign execution protocol

When the user says foundational redesign / بازطراحی بنیادی / از نو / از بیخ و بن, perform a complete independent rebuild, including existing V16 entries:

1. Inventory the active target registry, selected ID, portrait/card, all game assets, manifests, source art, adapters, cache and exact SHA; capture baseline gameplay and preserve immutable rollback assets. Lock target identity from its own approved source, not a Helia recolor. Stop only the affected candidate when source is ambiguous.
2. Before bulk generation, freeze Helia reference and target-specific art contract, comparable pixel-density/face floors, body scale/pivots, directional keys, gait phases, time budgets, game/state matrix and acceptance thresholds. Compare an eight-view pilot with a target idle, gait handoff and moving landing at native and in-game sizes. Add a dedicated right-facing runner pilot wherever the target is selectable in Dino Run.
3. Re-author native Master Face, full-body Master, eight-view turnaround, ground gait keys, air/low/social keys, dedicated runner run/sprint/jump/slide/impact/recovery and applicable extension packs. Generate distinct target artwork in small batches; mirrored art only after side-specific identity proof. Old defective poses/atlases cannot silently survive as active fallbacks inside the candidate. Intentional retained approved identity sources and valid shared UI/engine code are allowed and logged.
4. Build grounded transitions and support-foot continuity using the route checks in section 63.8. Review timed key poses and record the result with the format in section 63.10 before producing final in-betweens. Use a validated single-silhouette in-between pipeline or superior authored/rig method. Compare generated frames at native scale and playback; repair rather than pad. Create all six variants plus dedicated runner, full-body selection hero and separate roster crop from target art. Hash and version assets and manifests as one candidate.
5. Connect every actual game and reachable state via existing shared resolvers, without per-character physics overrides or special-case timing hacks; keep future mechanics asset-ready until explicitly authorized. Refresh source/playable/PWA caches and compare at real gameplay scale against Helia and strongest target baseline.
6. Run HMF/HAP/SEL/FACE/FA and all applicable existing gates, exact candidate CI, mobile/desktop gameplay, real-device and independent visual review. Stage disabled if anything required is missing; preserve last-known-good active version. Commit only verified changes with actual results and report activation/deployment independently. Never certify the roster from one character.

### 63.5. Mandatory requirement ledger

| ID | Priority | Acceptance evidence |
|---|---|---|
| HMF-01 | Critical | Pin Helia V16.3 or explicitly approved successor and record actual SHA, atlas/manifest/image hashes and scope. No arbitrary alternative motion baseline by gender. |
| HMF-02 | Critical | Complete identity-locked foundational rebuild for requested character; archive previous version and asset inventory, preserve slug, saved selection and rollback. Prove no unintended legacy asset appears in new candidate. |
| HMF-03 | Critical | Own Master Face, Master body and eight-view turnaround with documented natural size and asymmetry; no copied Helia body/face, no blind mirrors. |
| HMF-04 | Critical | Idle/breathing comparable to Helia, 8 distinct poses, stable head/body/ground and seamless handoff; prove on native atlas and rendered screen. |
| HMF-05 | Critical | Eight-direction Walk/Run/Sprint each use 32 distinct decoded poses per direction for grounded playable humans, with contacts at 0 and 16. Independently review passing, weight transfer, extension, opposing limbs, midpoints and the loop seam in each direction. |
| HMF-06 | Critical | Dedicated Dino Run side art with 32 distinct decoded poses per facing for Run and Sprint. Keep the rightward body in profile with Helia’s measured three-quarter gaze and head pitch. Check both gaits independently. |
| HMF-07 | Critical | Phase-preserving gait and direction transitions, both support-foot paths where needed, no reset/pop, no input delay; test all 56 ordered direction changes separately for walk/run/sprint and rapid input sequences. |
| HMF-08 | Critical | Match Helia’s jump and slide poses through takeoff, apex, fall, landing, soft or hard recovery, moving recovery and phase-aware slide exit. Check silhouette bounds, obstacle clearance, collision and scoring with the same input trace. |
| HMF-09 | Critical | Stable untrimmed pivot, canonical body proportions, projected head/torso scale, ground contact and trim reconstruction; record measured drift for every applicable clip and direction. No depth scaling, per-frame stretch or size pumping. |
| HMF-10 | Critical | Six variants plus runner compare actual displayed pixels/DPR and FACE-06 detail floors against Helia and stronger target references; stable nearest sampling, true alpha, no blur or identity loss; record exact texture budgets and worst frames. |
| HMF-11 | High | Record authored keys, interpolation, mirrors, reused and held exposures separately; inspect all decoded frames for detached limbs, double outlines, temporal face morph and warped anatomy; no filler or blind optical flow. |
| HMF-12 | Critical | Preserve authoritative shared physics and input/scoring/collision rules. Test 30/60/120 Hz sampling, variable input, jump buffer, coyote/recovery and offline play; do not claim physical refresh tests from emulation. |
| HMF-13 | Critical | Selection hero and card meet SEL, same identity/art revision as gameplay, full silhouette and readable face; compare at narrow mobile/desktop widths, persisted selection and offline cache. |
| HMF-14 | Critical | Side-by-side Helia vs target evidence at matched game camera, pixel density, speed and profile, plus target vs own strongest prior version. Capture idle, every direction/gait, transition, jump, slide and relevant actions, normal-speed and frame-step; measurable pass thresholds frozen before production. |
| HMF-15 | Critical | Every selectable game/renderer, portrait-only and animated use accurately classified and tested; verify exact source, playable export, PWA rollover/rollback and deployment revision independently. |
| HMF-16 | Critical | No unconditional activation until all applicable HMF/HAP/SEL/FACE/FA and prior gates pass, independent art review and physical devices accepted, CI exact SHA green. Report blocked/not-tested evidence, preserve fallback, never weaken required checks. |

### 63.6. Open World continuity calibration from Helia V16.3

Use Helia’s actual Open World playback, directional art and frame routes at the pinned revision in 63.1 as the continuity target. Compare the standing silhouette with the passing pose before baking. Match projected head and torso scale, ground baseline, stance width and costume proportions within each direction. Prepare the hands and weight shift before the first full stride. Author deceleration through the planted foot, a passing or recovery pose, and the same neutral frame that starts the Idle breathing cycle.

- At release, capture the outgoing frame and support phase from the actual rendered walk, run or sprint. Continue through the intervening poses to a legal support contact and enter the corresponding side of the stop clip. A fast-release `skid` event may govern the shared simulation and effects. Its visual route must preserve the outgoing gait and contact instead of starting from an arbitrary sprint frame.
- Preserve cadence and pose identity when changing direction or moving between walk, run and sprint. Releasing during acceleration and resuming during a stop must use the visible pose. A quality switch must keep the same transition and phase.
- Jump input interrupts ground recovery immediately. Author a crouch-to-rise arc of the same character, connect rise to apex to fall, and reuse the exact contact pose across fall and landing. Land-to-idle settles to neutral. Moving recovery rejoins a walking, running or sprinting contact. Jump height, acceleration, state locks and collision are governed by shared gameplay.
- Exercise all sixteen positions in each eight-direction ground gait, including rapid release and re-input, moving and stationary jumps, quality changes, keyboard and touch. Record the outgoing and first transition frames, the support foot, elapsed-to-neutral, pivot and visible height at matched camera scale. Render one silhouette using the atlas at native sampling. Publish before/after browser playback and report physical-device and independent-review status separately.

### 63.7. Required evidence and final report

For every character create a machine-readable foundation comparison record in the existing per-character QA/acceptance ledger (or extend the actual schema with tests when implementing). Include reference and target revisions/hashes; game, state, direction, variant and device; authored and unique decoded frame counts, holds, duration, phase, contact drift, head/body scale drift, actual display and face pixel floors, alpha/trim, collision/input results, memory/timing, comparison capture path/hash, reviewer, status and blocker. A row is not PASS without evidence. Report which traits were transferred, which independently styled jump/slide/other poses were retained, differences from Helia and reason, legacy assets replaced or intentionally retained, actual test commands/results, commit, main/preview/production status separately. Documentation-only changes do not reconstruct characters or change the release gate.

For each interaction route, record the outgoing rendered pose and support foot, triggering input or simulation event, first transition pose, destination pose and phase, interrupt or reversal result, and expected versus observed timing. Identify the actual renderer for every game. Open World, After Hours and Café Rush must show the expected directional motion wherever they animate the character. Dino Run uses the dedicated side atlas. Inspect the remaining registered games to verify every applicable avatar, portrait and result screen against the same target art revision. Record the reason when a state or representation is inapplicable.

### 63.8. Motion techniques from Helia V16.4

The [V16.4 practice descriptor](../../sources/helia-v16-rebuild/v16.4.json), [continuity tests](../../tests/js/HeliaMotionContinuity.test.js) and [acceptance evidence](../dcs-v16/helia-v164/acceptance-evidence.json) document phase-aware handoffs and braking from the displayed pose, immediate jump interruption, and slide recovery for every sampled pose. The runtime alternate Run-to-Sprint path grew from one decoded image to six per direction. The evidence records 2,688 direction/phase cases, 768 gait handoff starts, 384 braking starts and 16 runner slide exits. These counts describe the tested routes. Independent review, physical-device acceptance, some low and social clips, and the Dino Run loading budget remain open for the V16.4 candidate. Read the [candidate report](../dcs-v16/helia-v164/README.fa.md) before selecting any comparison clip.

Use the following requirements in addition to HMF-01 through HMF-16. The target's own approved drawing supplies every frame and portrait. Use Helia's playback to study contacts, cadence and transfers of weight. If a generation tool uses image references, assign the target's Master artwork to the visual identity input and convey Helia's movement with pose guides, joint trajectories, contact markers or timing notes.

| ID | Priority | Acceptance evidence |
|---|---|---|
| HMF-17 | Critical | Register the target's Idle, first passing pose and gait contacts on the same logical canvas per direction. Compare the projected head, torso, stance width, pivot and ground line through Idle-to-Walk, Idle-to-Run and Idle-to-Sprint. The first motion frame starts from the actual displayed Idle pose. |
| HMF-18 | High | Author the preparation for each gait with readable support-foot loading, weight transfer and arm preparation. Capture opposite arm and leg timing at first contact. The visual anticipation fits the shared input response and movement event windows. |
| HMF-19 | Critical | Lock facial landmarks, hairline and projected head volume to the target's own reference per direction. Check face crops through idle, gait, turning, jump, landing and recovery at native and rendered sizes. Record the worst frame and any measured drift under FACE-06. |
| HMF-20 | Critical | Every intermediate frame retains one clear body silhouette per actor with connected limbs, stable costume details, clean pixel clusters and transparent edges. Check separately animated accessories and companions on their own tracks. Inspect at playback speed and frame by frame. Replace any failed generated in-between with corrected or newly drawn artwork. |
| HMF-21 | High | Author a subtle breathing loop from the target's neutral pose. Preserve the pivot, contact foot and face readability. Verify the return to neutral, the loop seam and the handoff from every reachable idle phase. |
| HMF-22 | Critical | Walk, Run and Sprint have distinct weight transfer, extension, stance or flight phase and posture. For both support-foot phases, check gait changes from the currently displayed pose and completion at the intended contact. Calibrate timing against the pinned Helia cycles and the target's shared stride profile. |
| HMF-23 | Critical | Fit each subject’s drawings to Helia’s preparation, takeoff, rise, apex, fall, contact, compression and recovery poses. Bind the art to shared vertical-velocity and contact events, including held and released jump and supported moving or hard landings. Verify immediate jump response during braking and the exact contact pose shared by fall and landing. |
| HMF-24 | Critical | Protect the target's canonical silhouette, proportions, natural height, outfit, palette and accessory layout in each view. Establish the target's approved neutral and turnaround before drawing motion. Test asymmetry and accessory continuity, preserving any prior companion or equipment role authorized for that character. |
| HMF-25 | High | Record authored keys at contacts, passing poses, push-off, takeoff, apex, landing, slide exit and return to neutral wherever applicable. Trace each transition's endpoints to the target's own art. Review the keys in a native-scale contact sheet before filling the intervals. |
| HMF-26 | Critical | Declare acceptable limb, torso and head deformation for each motion family before production. Measure the target's silhouette and landmarks relative to its own comparable pose per heading. Preserve logical scale across profiles and record intentional crouch, compression and foreshortening. |
| HMF-27 | Critical | Cover the full cycle of each ground gait. With eight directions and sixteen positions, verify at least 2,688 ordered direction/phase cases, 768 ordered gait handoff starts and 384 braking starts. Increase coverage when cycles have more positions. Include rapid input changes, interruption, resumption and quality changes. Record the displayed pose and completion state in each test. |
| HMF-28 | High | Record authored keys, generated in-betweens, mirrored poses, holds, decoded images and semantically distinct poses separately. Check the bridge on both support feet, including the second Run-to-Sprint contact. Require the applicable clip coverage in section 63.3 and visual review of each meaningful posture. |
| HMF-29 | Critical | On release, start the stop from the displayed stride and advance to the correct support contact. Resume or reverse from the visible pose on renewed input. On jump, hand control directly to the shared airborne state. For Dino Run, verify each slide pose can exit continuously to the requested legal gait, including early and late release. |
| HMF-30 | High | Calibrate hair, costume and accessory follow-through, landing compression and settling around the target's own anatomy. Review start, stop, jump, landing, slide and relevant recovery at normal speed and reduced-motion settings. Preserve eye and mouth readability and the authoritative collision envelope. |
| HMF-31 | Critical | Compare against the pinned Helia baseline and the target's strongest previously accepted revision when available. Match camera, timing, DPR and quality profile. Record old and new texture bytes, decoded memory and measured cold, warm and first-playable results. Cover the existing three-second loading budget under its defined conditions, including Dino Run for runner changes. Production activation requires the applicable performance, FACE, device and independent-review gates. |
| HMF-32 | Critical | Verify the exact candidate revision across sources, manifests, six world variants, the runner when applicable, selection art, playable output and PWA assets. Verify upgrade, offline play and rollback preserve selection and the correct asset revision. Require exact-SHA CI and the existing production decision before activation or promotion of a new roster-wide reference. |

### 63.9. Reusable foundational redesign request

```text
بازطراحی بنیادی [نام کاراکتر] ([slug]) در دمیان را طبق DCS‑V16 Ultimate و بخش ۶۳ اجرا کن.
هلیا V16.6 Final RC1 را طبق بخش ۶۳٫۱۳ کف الزامی معماری حرکت قرار بده؛ معیارهای سخت‌گیرانه‌تر FACE/BODY/HMF و گیت‌های پذیرش مستقل همچنان برقرارند.
ایستادن، تنفس، راه‌رفتن، دویدن، اسپرینت، تغییر جهت، توقف، پرش، فرود، اسلاید و بازیابی را برای همهٔ بازی‌ها و حالت‌های قابل‌اجرا از روی فاز حرکت و پای اتکا طراحی کن.
چهره، فرم بدن، قد، مو، لباس، سیلوئت، شخصیت حرکتی و پرتره را فقط از مرجع تأییدشدهٔ خود این کاراکتر بساز. ژست‌های اختصاصی همین شخصیت را در تمام جهت‌ها و نماها حفظ کن.
ژست‌های کلیدی و زمان‌بندی را در اندازهٔ واقعی بازی بازبینی کن، سپس میان‌فریم‌های ضروری را بساز و شواهد هر حرکت را با قالب بخش ۶۳٫۱۰ ثبت کن.
اسپرایت‌ها، اطلس‌ها، مانیفست و دارایی‌های انتخاب کاراکتر را تولید و داخل بازی آزمایش کن. گزارش مقایسه، گیت‌های پذیرش و وضعیت دقیق Preview و Production را طبق بخش ۶۳ ثبت کن.
```

### 63.10. Key-pose production and review format

Use the tested V16.4 motion routes for handoffs, braking, jump interruption and slide exits. Establish timing and readable key poses before generating the frames between them. The production reference for this technique is [Thomas Vasseur’s account of animation and sprite export for Dead Cells](https://www.gamedeveloper.com/production/art-design-deep-dive-using-a-3d-pipeline-for-2d-animation-in-i-dead-cells-i-).

1. **Build a timed key-pose preview.** Draw the target’s own contact, passing and push-off poses for each gait. Add the opening and closing pose for each transition and the critical takeoff, apex, landing and recovery poses wherever applicable. Check the sequence at gameplay scale and frame by frame. In Open World, prioritize readability of Walk, Run and Sprint in front and diagonal views before scaling production to the remaining directions. In Dino Run, review a dedicated right-facing pilot.
2. **Tune timing before filling gaps.** Verify that transitions start at the target’s displayed pose and arrive at the correct contact on its existing gameplay events, using the V16.4 routes as behavioral examples. Adjust the placement or exposure of a key pose first. Add in-betweens where they clarify weight transfer, direction, landing or recovery, and preserve the readable pose at an impact or foot plant. Verify the approved frame coverage and separate counts for authored keys, in-betweens, mirrors and holds as required by HMF-25 and HMF-28.
3. **Export and compare inside Demian.** Draw directly in 2D or use an original rig as an offline authoring aid. Export to the existing transparent 2D atlas format and inspect native pixel clusters, clean edges, stable pivots and silhouette continuity. Compare the candidate and the pinned baseline at matched camera, scale and inputs, playing each at its intended cadence in the actual renderer. For a Helia follow-on, record the clips that reused V16.4 frames and the clips that changed, with a matching playback capture for each claimed improvement.

Record one entry per applicable game, motion and direction in the existing evidence ledger. Use shared evidence across equivalent renderers and identify each renderer actually covered. The applicable HMF, FACE, performance, real-device and independent-review criteria govern acceptance.

| Field | What to record |
|---|---|
| Reference and route | Target identity source and art revision, pinned Helia baseline, V16.4 comparison clip and hash, game, renderer, direction and target motion or transition |
| Key-pose timeline | Authored pose IDs, exposure in milliseconds, support foot or flight phase, key contact and outgoing and destination frame IDs |
| Input and timing | Shared event or input, permitted visual interval, actual response at rapid changes or interruptions, and any retime with its reason |
| Playback and export | Native-scale and in-game comparison, worst frame, decoded distinct pose count, atlas variant and hash, texture budget and applicable loading measurements |
| Decision | Expected and observed result, reviewer and device when applicable, remaining blocker and current acceptance state |

### 63.11. Short actions from the Helia V16.6 practice build

Use the [V16.6 action pack](../dcs-v16/helia-v166/README.fa.md) as the motion reference for short actions in foundational redesigns. Use the character's own approved turnaround, landmarks, proportions and palette to draw each pose. Keep the approved locomotion baseline in §63.1 and record the revision and hashes of each additional motion reference.

| Action | Motion to transfer |
|---|---|
| Turn and low idle | Shift weight to the support foot during the turn. Use a short breath and settle while keeping the low stance supported. |
| Slide | Stage the crouch, first ground contact, compression, glide and braced recovery. Align the low pose and recovery to the existing action window. |
| Dodge | Begin with a weight shift, pass through a distinct braced evasive pose, and replant into the grounded stance. Give it its own timeline. |
| Wave | Raise the arm, swing the open hand out and back, and lower it into the target's neutral pose. Preserve the face and the planted feet throughout. |
| Celebrate and victory | Give the celebration a preparation and an upbeat recovery. Let the victory fist reach a readable apex and settle. Verify the two routes have different poses or timing. |

Review the directional keys at native size, then check transitions in playback. Track source keys, mirrors, reused contacts, generated in-betweens and distinct decoded frames in the existing evidence ledger. Compare the body regions most likely to drift, especially the face, joint connections and ground contact. Record atlas dimensions and decoded bytes for every quality profile alongside the existing performance checks.

The V16.6 pack supplies examples for the practice build. Apply the existing independent art review and physical-device gates before using it as a production acceptance baseline.

</div>

---

### 63.12. Proposed common dimensions for playable humans

Helia V16.6 Final is a candidate name. The reference for this proposal is the V16.6 practice build at `0b064d077637940a05a8be0f9fb058e38a2d9904`. The [machine-readable proposal](../../resources/game/playable-human-animation-v1.json) fixes the logical cell per quality profile, the ground pivot, the single display transform and the shared motion calibration. For a character registered under this contract, this section governs neutral height, width and renderer scale; the identity and archetype clauses continue to govern the character's own face, hair, hands, costume, coloring and accessories. Companions and non-human or non-peer NPCs use their own contracts. Current playable packs continue under their published references until they individually pass migration.

| Requirements | Validation and acceptance evidence |
|---|---|
| HMF-07/09/24/26/27 and BODY | Use a constant logical canvas per profile, a common pivot at (0.50, 0.94), a world display height of 3.75 and a single uniform renderer scale derived from the canonical height ratio of 0.70. Ground-foot error is measured in world coordinates after camera motion and physics offsets are accounted for. A trimmed frame must reconstruct its approved logical canvas. An in-bounds trim change invalidates the reviewed atlas hash. Record per-direction neutral anatomy and intentional pose silhouettes separately. |
| HAP and HMF-04/05/06/08/12/22/28/29 | Apply the applicable clip and direction floors from §63.3, the machine-readable contract and the stricter requirements in earlier sections. Compare actual decoded exposures with authored poses, in-betweens, mirrors and holds. Use the shared speed, timing and physics events. Record the source pose, support foot and compatible target pose for every handoff. |
| FACE, SEL and HMF-03/10/13/19 | Freeze the native Master Face and turnaround hashes and trace portraits, selection cards, hero art and all animated profiles to the same character and revision. Inspect the smallest playable profile at its actual display size. |
| FA and HMF-14/15/16/31/32 | Seal atlas JSON and image hashes for all seven profiles; record exact revision and SHA against the game matrix, independent review, physical device results, PWA updates and rollback, and same-SHA release CI. Keep this proposal pending until those gates pass. |

Build a neutral master and movement pilots with the registered character's own identity. Establish side-by-side acceptance thresholds before producing the remaining clips. Use `tools/audit_playable_human_animation.py` with a reviewed seal to verify image hashes, packed alpha and trim bounds, exact scale metadata, clip coverage and support-foot mappings. The runtime resolves the contract and expected art revision from a character's entry in `resources/game/character-motion.json`; a registered runner must load a dedicated, matching runner pack. The asset audit reports decoded poses and neutral silhouette bounds. Landmarks and planted-foot world drift require scene evidence and a reviewed per-clip pose record.

The [Helia Final RC1 review build](../dcs-v16/helia-v166-final/RC1.fa.md) exercises the registration on the playable Helia profile through an explicit unranked export. Its release ID and the hashes for the atlases present in the export are in `helia-final-review.json`. Independent art acceptance and physical-device evidence must identify that exact build before this candidate becomes the shared reference.

For a new character or foundational redesign, approve identity, neutral dimensions and visibility first, then author the required animation packs and portraits, validate regular game entry and fallback paths, and seal and publish through the existing approval process. See the [Helia candidate evidence](../dcs-v16/helia-v166-final/README.fa.md) for the current outcome.

### 63.13. Mandatory Helia V16.6 RC1-derived design and migration gate

This section supersedes older reusable instructions that select V16.3/V16.4 alone. The **structural authoring floor** for every newly registered or foundationally rebuilt playable human is Helia `16.6-final-rc1` (PR #164, reviewed source head `0beeb0a0d665c87870144b3b5eeff028cdd8d433`) and the machine-readable `playable-human-animation-v1` contract. This is a mandatory engineering floor, NOT independent acceptance of RC1 art. Preserve the stronger prior FACE, BODY, SEL, HMF, FA, performance and release gates. No lower generation, silent fallback or automatic production promotion is allowed for a new activation.

**Identity and motion are separate.** Use only the target character's own approved face, turnaround, anatomy, clothing, colors, accessories and portraits. Transfer the Helia gait phase, timing, pivot, geometry, event routes, independent directional Runner pack, clip minima and QA structure, not Helia's pixels or body identity. Preserve legitimate anatomy and action silhouette differences; never stretch a body to pass a bounding-box test. Author meaningful contacts, passing, compression, push-off, apex, landing, recovery, weight shifts and action-specific keys before generating in-betweens. Count authored keys, generated intermediates, mirrored keys, intentionally held exposures and reused contacts separately. A distinct pixel hash is not a semantic pose. Reusing Wave as Salute is an RC1 technical limitation, not a mandate to reuse that art in new characters. Do not fabricate extra poses by noise, color changes or trim offsets.

**Mandatory evidence and release gates:**

| Gate | Required evidence |
|---|---|
| DCS-RC1-01 | Target-owned reference and master hashes, Helia pinned structural reference, key provenance, native and gameplay-scale comparisons. |
| DCS-RC1-02 | All 45 world clips × eight directions and all 38 Runner clips × two directions at the contract floors (436 clip-direction combinations, 3,636 minimum distinct exposures per world/runner profile pairing). Seven sealed atlas/image pairs; actual decoded pack and phase audit. |
| DCS-RC1-03 | Per-direction neutral proportions and anatomical landmark tracking across every applicable clip, quality, direction and transition. Measure renderer transform, planted-foot position in world coordinates after camera and physics offsets, loop seam and worst case drift. Distinguish intentional pose compression from unintended scale changes. Document thresholds and units before measurement. |
| DCS-RC1-04 | Independent named art reviewer, exact build and evidence: face and joint connections, hands/feet, weight transfer, arcs, timing, silhouette and natural playback. Review each applicable clip/direction; generated intermediates require inspection. |
| DCS-RC1-05 | Physical low-memory Android Chrome and iPhone Safari/PWA on the exact reviewed build: model, OS, browser, release ID, source SHA, atlas hashes, cold/warm first-playable, memory/FPS, touch, orientation, install/offline/update/rollback. Emulation is not physical acceptance. |
| DCS-RC1-06 | Exact candidate browser game matrix, selection art, PWA, asset and regression evidence. Preserve authoritative game physics and collision. Three portrait-only games do not count as full animation coverage. |
| DCS-RC1-07 | Independently accepted production activation, exact-SHA release CI and existing protected Ranked gates; Combat V16-C is separate. No declaration of PASS without evidence. |

Run `python tools/enforce_character_generation.py --base <trusted-base-sha>` from demian in CI. The gate grandfathered only existing registry entries and existing installed legacy assets; it does not bless those packs. New or changed playable registry registrations and rebuilt installed atlas/portrait assets must supply a matching contract, revision, manifest and reviewed seven-profile seal; production entries additionally require explicit art, scene and physical acceptance records bound to those hashes. Keep candidates inactive until their production gates pass. Do not delete or downgrade existing accepted artwork to satisfy this rule. Source-only experimental work may remain in an inactive review branch.

**Canonical reusable request** — Rebuild [slug] from its own supplied sheet under §63.26. Use Helia for sheet layout, styling, scale, every figure and every animation. Use Hannaneh as the second reference for applying those rules to a different face and outfit. Keep the Helia 3.23.0 sprite standard, V16.6 Final RC1 structural floor, machine-readable contract and applicable stricter gates. Deliver the world, Runner, combat and climbing poses, portrait reactions, six world quality profiles plus Runner, source keys, provenance, actual renderer evidence and comparison against both references and the strongest previous version. Record PASS/FAIL/BLOCKED/NOT_TESTED per criterion. Production and Ranked require separate evidence and a release decision.

### 63.14. Applying the Helia Practice reference to the next character

Use the pinned Helia Practice timing, transition endpoints, ground pivot and playback checks for each remaining playable character. Compare the old target, the rebuilt target and Helia side by side at the same logical cell, facing, action phase and game background. Check the smallest shipped gameplay profile for silhouette, face landmarks and costume readability. Record neutral width and height separately by direction. Follow the target's identity and proportions when interpreting the comparison.

Create a matched turnaround and selection portrait before drawing directional keys. Author dedicated walk, run and sprint source keys for the target, including both side directions in Dino Run when applicable. Keep near and far limbs distinguishable, align handoffs to the recorded alternating contacts, and review directional slides, dodges and social actions as complete silhouettes. Record authored keys, mirrored keys and generated in-betweens separately. Compare decoded memory and the final packed sprite at its rendered size.

### 63.15. Technical reference evidence and roster migration

The [merged Helia RC1 technical review](../dcs-v16/helia-v166-final/TECHNICAL-ACCEPTANCE.md) records the seven audited profiles, the logical draw checks, observed Canvas transforms and motion continuity. The reference remains mandatory for structural authoring. Final reference acceptance still requires complete scene motion, independent art review and exact-build device evidence. The [migration inventory](RC1-MIGRATION-ROSTER.json) records the current 24 installed legacy entries. Regenerate it from `demian` with `python tools/audit_character_migration_roster.py` when a character reaches another stage. DCS-V16-C certification has its own motion and art checks.


## Technical references (informative)

Project-specific frame counts, thresholds and scoring above are Demian targets, not mandatory rules of these external tools. Use the actual engine and installed versions discovered in the repository.

- [Phaser — Animations](https://docs.phaser.io/phaser/concepts/animations): frame sequences and timing.
- [Phaser — Textures](https://phaser.io/oss/docs/phaser/concepts/textures): texture frames and atlases.
- [Aseprite — Sprite sheet](https://aseprite.org/docs/sprite-sheet/) and [CLI](https://aseprite.org/docs/cli): source animation export and packing.
- [MDN — WebGL best practices](https://developer.mozilla.org/en-US/docs/Web/API/WebGL_API/WebGL_best_practices): texture and rendering budgets.
- [MDN — Crisp pixel art](https://developer.mozilla.org/en-US/docs/Games/Techniques/Crisp_pixel_art_look): rendering without unwanted blur.

**DCS-V16-U — Official reusable master prompt. Documentation does not certify any character, runtime implementation or production release.**


### 63.16. Helia RC1 owner product acceptance policy (2026-12-07)

For Helia `16.6-final-rc1` only, reviewed build `81cf0693cd345f7a`, source commit `2b64e66074829b47c87002a6389b59c1a5499491`, explicit project-owner approval is an alternative acceptance basis for the eight **product decision** criteria listed in [the owner acceptance record](../dcs-v16/helia-v166-final/owner-product-acceptance.json). Each is reported as green **PASS (OWNER_APPROVAL)** in the product acceptance matrix: Salute, Foot Sliding, Weight Transfer, Joint Quality, Artistic Quality, Physical Mobile Acceptance, Final Performance and Production Acceptance. This overrides the earlier owner-product decision stopping rule for these eight items on this exact build only.

Maintain a separate technical evidence ledger. PASS (OWNER_APPROVAL) means the owner accepts the current result or residual risk; it never means a missing measurement was performed, a failed measurement was corrected, or an independent review occurred. Preserve the Wave reuse, provisional foot drift (63.2% against 1%), absent independent review and absent exact-build physical/performance evidence as recorded. Do not create a synthetic evidence seal or mark the technical release verifier PASS on this basis. Actual deployment, Ranked, security, integrity, PWA/game matrix, exact-SHA CI and existing technical release controls are unchanged. No new art revision, other character, or future build inherits this exception. Revoke or reapprove explicitly when the reviewed build changes.

The structural reference remains the mandatory RC1 engineering floor. Product owner acceptance is now PASS for these eight criteria; full evidence-based certification remains distinct.


### 63.17. Mandatory clean-sheet redesign and future DCU quality uplift (2026-12-07)

**Redesign is a new creation.** This clause supersedes any narrower interpretation of "redesign", "full redesign", or "upgrade by redesign" in sections 00, 42 and 63. Every explicit character redesign request, including the unqualified Persian term for redesign, invokes the same full production pipeline as a new character created from scratch. Do not require the user to additionally say foundational or from scratch. Preserve only the character's approved identity, stable slug, legitimate anatomy, gameplay capabilities, saved selection and immutable rollback baseline, and reuse valid shared engine infrastructure. Re-author the target-owned Master Face, full-body master, eight-view turnaround, all applicable locomotion, transitions, air, low, social and combat keys, selection art, all six world profiles and dedicated Runner when applicable. A recolor, patch, repack, rescale, version bump, portrait replacement or reuse of defective legacy poses is not a redesign. Previously approved identity references may be retained as reference evidence, not silently substituted for newly authored execution assets. Document any intentional use of an approved source and prove it is not an old runtime fallback.

Freeze the Helia 16.6-final-rc1 structural floor and the target's own identity; apply all stricter FACE/BODY/HMF/SEL/FA requirements. Design matched timing, distinct authored contacts, passing, push-off, recovery and support-foot transitions; build and inspect in-betweens. Generate all applicable clip/direction floors, hash source provenance and exact atlas pairs, compare old/new/Helia at matching gameplay scale, and validate all actual game adapters, selection, PWA, migration, rollback and CI. A specific maintenance-only fix that is not requested as a redesign may remain surgical and must be labeled as maintenance. Existing legacy installations are not automatically migrated. The Helia-only owner acceptance in 63.16 does not transfer to other characters or revisions.

**DCU next-phase mandate:** starting with DCU-19, all new or rebuilt real-time movement-capable DCU modes must provide a mobile virtual joystick and physical gamepad analog-stick input through shared semantic input, with keyboard parity and concurrent independent action buttons. Side-view movement uses the legal horizontal axis; arena/top-down modes use the legal two-dimensional vector, with normalized diagonals and deterministic direction/phase resolution. Turn-based or stationary modes use appropriate accessible navigation instead of inventing continuous movement. No new DCU game may ship with a directional-button-only mobile movement scheme. Retrofit the existing Boss Arena Practice as the first foundation pilot before expanding real-time modes. Adopt [DCS-V16-C](DCS-V16-C-ULTIMATE-COMBAT-MASTER-PROMPT.md) and the [DCU roadmap](../combat-universe/DCU-MASTER-ROADMAP.md) for the detailed gates.

**DCU structural and art quality uplift:** all future DCU character and boss production must use original, identity-locked, high-detail directional pixel art with native master references, independently authored combat stance, attacks, guard, dodge, hit, stagger, knockdown, recovery and applicable weapon/capability keys; phase-aware locomotion, continuous legal transitions, stable pivot/scale, anatomical contact, readable anticipation/impact/follow-through and separate bounded visual effects. No generic placeholder locomotion or effect-only attack is accepted as final combat art. Establish matched baseline captures and objective visual, latency, memory, loading and frame-rate targets before implementation; require no regression and demonstrable improvement, not merely a version label. Respect the existing fixed-step simulation, combat event windows, deterministic replay and security/Ranked/financial gates. The roadmap and combat extension describe implementation and evidence; this policy itself is not evidence that any new art, joystick, device test or phase has been delivered.

### 63.18. Reproduce the final Helia workflow at the in-game quality floor

1. Build the actual Helia Final RC1 reference and pin the atlas hashes for all six world profiles and the dedicated Runner. Record the exported clip directions, exposure counts, playback rates, contact indices, transition routes, pivot and logical canvas. Use those data to drive the target's frame packing and timing checks.
2. Lock the target's own native Master Face, full-body turnaround and eight views. Draw the locomotion, air, low and social source keys against the corresponding Helia poses. Draw both Runner directions and a dedicated salute. Use the same fixed registration scale within each source group and inspect face, hand and boot detail after registration. Separate authored poses, mirrored views and generated in-betweens in the provenance.
3. Use a lossless export with transparent pixels, nearest sampling and a fixed render scale. Establish the gameplay quality floor by looking at the target and Helia at the same camera, viewport and DPR. For the RC1 humanoid profiles, start at Runtime (88 logical pixels) or higher in world gameplay and keep the dedicated Runner (96). Cache the same minimum world pack for offline playback. Check the first rendered frame as well as steady-state rendering on mobile, under Save-Data and after offline reload.
4. Inspect the selection portrait and actual player art in the installed game modes. Capture a matched comparison with Helia for Open World walking, running, diagonal motion and landing, and both Dino Run directions and slide recovery. Record the atlas hash, selected profile, distinct poses, foot contacts, screenshot or trace, and any unmeasured acceptance items. Match the user's chosen revision scheme and use content digests for atlas, image and PWA invalidation on in-place replacements.

### 63.19. Helia 16.8 Practice golden reference

Use the [16.8 movement study and checks](cqa-01/helia-v168.md). Keep the published 16.6 poses, frame timing, pivots and pixels when refining Helia’s motion. Change only the requested behavior. Use each character's own face, clothing and handedness. Compare the same camera, profile, direction, speed and cycle phase. Watch at normal speed and step through both support legs, toe-off, passing, flight, landing and the loop seam. Trace shoulder, elbow and wrist through occlusions and hip, knee and ankle through extension. Reject abrupt reversals, disconnected silhouettes and limb swaps even if head movement decreases.

Start speed changes from every pose in both directions. Check braking, reversals, immediate jumps and interrupted slides. Measure upper-body displacement separately from ground contact and logical scale. Confirm pixel identity after encoding each prepared profile. Build each profile from its source. Check the actual representation in each game, including both combat facings and directional jumps against the simulation clock. Preserve the RC1 structural contract and existing acceptance records. Keep independent visual approval, real Android and iPhone results, and Ranked eligibility separate from a passing Practice build.

### 63.20. Helia 16.9 directional motion and slide

[Helia 16.9](cqa-01/helia-v169.md) remains the Dino Run reference. Use §63.21 for world movement. Use 32 distinct decoded poses for each Helia walk, run and sprint direction. Lock both supporting contacts at 0 and 16, maintain the original duration and distance per stride and test the loop seam. Project the same joint poses into all eight world directions, including east and west. Preserve side-view perspective and keep the watch on the anatomical left wrist. Inspect all quality tiers after encoding.

Test the game avatar as well as the animator. When sliding, keep the head, torso, thigh, shin and shoe at unit scale, plant the supporting foot and fit the low pose inside the overhead clearance. Check release from every entry and hold frame, in both facings. Keep existing Dino Run running pixels and simulation values fixed. See the [reference hashes](cqa-01/helia-v169.json) and the [previous release](cqa-01/helia-v168.md). The 16.6 RC1 structural contract remains the comparison for the existing roster. Independent visual review and physical device results remain separate.

### 63.21. Helia 16.12 • مرجع الزامی حرکت در طراحی و بازطراحی

این بند بر راهنمای حرکت زمینی بخش‌های ۶۳٫۱۸ تا ۶۳٫۲۰ اولویت دارد. برای هر شخصیت جدید یا بازطراحی‌شده، [هلیای ۱۶٫۱۲](cqa-01/helia-v1612.md) و [هش‌های مرجع](cqa-01/helia-v1612.json) را در همان دوربین، جهت، اندازه و کیفیت اجرا کن. RC1 همچنان مبنای قرارداد ساختاری است. داینو ران هلیا به نسخهٔ ۱۶٫۹ محدود می‌ماند.

1. اول صورت، نسبت بدن، لباس، سمت جزئیات نامتقارن، تجهیزات و ژست خنثی خود شخصیت را در هشت نما ثبت کن. از هلیا کیفیت حرکت و نحوهٔ آزمون را بگیر. انتقال پیکسل‌های صورت، مو، لباس یا اندام هلیا به شخصیت دیگر ممنوع است. هر طراحی و بازطراحی باید منابع اختصاصی قابل ردیابی داشته باشد.
2. برای Walk، Run و Sprint در هشت جهت ۳۲ ژست متمایز پس از رمزگشایی بساز. برای هر مسیر از یک مدل حرکت پیوسته استفاده کن. پای تکیه‌گاه در فریم‌های ۰ و ۱۶ عوض شود. در ۴ و ۲۰ جای پای پشتیبان را از روی تصویر کنترل کن. زانو، مچ، پاشنه، آرنج و دست مخالف را در ورود به تماس، تحمل وزن، عبور، بلندشدن و بازیابی بررسی کن. در راه رفتن یک پا همواره روی زمین باشد. در دویدن و اسپرینت در هر نیم‌گام هر دو پا برای مدتی از زمین جدا شوند. اسپرینت باید با خم‌شدن تنه، دامنهٔ دست و فشردگی پا از دویدن قابل تشخیص باشد.
3. فاز را با مسافت واقعی طی‌شده پیش ببر. تعویض جهت، کیفیت، شتاب و ترمز از ژست روی صفحه آغاز شوند. هر دو پای ورودی، برگشت از هر ۳۲ فریم، پرش فوری، فرود متحرک و درز ۳۱ به صفر را جداگانه آزمایش کن. فریم‌های مشترک را با ارجاع مجدد ذخیره کن. اندازه، نقطهٔ اتکا، سرعت فیزیکی، زمان کلیپ یا کیفیت چهره را برای کاهش حافظه تغییر نده.
4. برای زن و مرد و شخصیت‌های جوان یا سالمند، دامنه، قامت، مرکز جرم و ریتم دست را از مرجع فرد تعیین کن. برای سالمندِ عصادار، محل تماس عصا و تعویض وزن را ثبت کن. برای بال، شنل، مو و دامن بلند، محل اتصال ثابت، تأخیر، برگشت و ترتیب لایهٔ جلو و عقب را در چرخش و ترمز بساز. تماس را روی لایهٔ پا اندازه بگیر تا لبهٔ شنل یا بال به‌جای کفش مبنا نشود. پرواز و شناوری کلیپ مستقل دارند. رفتار زمینی را هنگام پرواز اعمال نکن.
5. در شش پروفایل جهان، سیلوئت و فاز را با مرجع کنار هم ثبت کن. سلامت جهت، تماس و تعداد ژست را با `check_world_locomotion` کنترل کن. بازی‌های دارای بدن کامل، پرتره و مبارزه را متناسب با مسیر واقعی نمایش بازبینی کن. شواهد داوری مستقل، گوشی فیزیکی و تصمیم انتشار را برای هر شخصیت جدا نگه دار.
6. تغییر جهت را در هر ۵۶ ترکیب ممکن برای سه سرعت، روی مسیر آزاد و کنار مانع آزمایش کن. جهت نمایش را از جابه‌جایی واقعی پس از برخورد بگیر. فرمان جدید باید در همان تیک برای دش یا جاخالی قابل استفاده باشد. در چرخش ۱۸۰ درجه جهت قبلی نباید در حافظهٔ فرمان باقی بماند. در همهٔ کیفیت‌ها آخرین ژست برخاستن، اوج و سقوط باید با نخستین ژست بخش بعدی یکسان باشد. برای هر دو پای تکیه‌گاه، ترمز و بازگشت به حرکت را جداگانه کنترل کن.
7. مختصات مچ پای تکیه‌گاه را با جابه‌جایی ریشه و زاویهٔ تنه در هر دو نیم‌گام بسنج. محدودیت طول ران و ساق و فاصلهٔ کفش تا زمین را جدا ثبت کن. خطای مدل مفصل با لغزش قابل مشاهدهٔ کف کفش فرق دارد. در تعویض پیاپی سه سرعت، انتقال جاری را بدون بازگشت به ژست نخست کامل کن و پرش را همان تیک بپذیر. آزمون بازگشت نسخه را با ثابت ماندن فایل‌های داینو ران نیز اجرا کن.

### 63.22. Helia 16.13 • وزن گام و پرش در جهان

[نسخهٔ ۱۶٫۱۳](cqa-01/helia-v1613.md) برای هلیا روی قرارداد ۶۳٫۲۱ ساخته می‌شود. در Open World بار بدن را پس از تماس روی زانوی تکیه‌گاه بگذار، سپس با بازشدن پا به گام بعد برس. چرخش را با مسیر واقعی همگام کن. پرش باید از سرعتی که بازیکن پیش از جداشدن از زمین گرفته آغاز شود. با جهت آزاد در هوا، برد پرش ایستاده، راه‌رفتن، دویدن و دویدن سریع باید به همین ترتیب افزایش یابد. هر هشت جهت را با ارتفاع و زمان یکسان کنترل کن. با تغییر جهت ناگهانی هنگام صعود، برگشت نباید در چهار گام نخست شبیه‌سازی رخ دهد. هنگام فرود زانو پیش از بازیابی قامت خم شود.

در Dino Run فقط رنگ و کنتراست هلیا با پالت شیت ۱۶٫۱۲ هماهنگ شده است. ترتیب ژست‌ها، محور، تماس‌ها، شفافیت و زمان‌بندی هر ۳۸ حالت در هر دو جهت را با بستهٔ قبلی مقایسه کن. برای شخصیت‌های دیگر، شرایط فیزیکی و هویت بصری خود شخصیت را حفظ کن.

### 63.23. Helia 16.16 • دستور طراحی و بازطراحی تمام شخصیت‌ها

<div dir="rtl">

برای ساخت شخصیت جدید یا بازطراحی، این دستور را با شناسه، شیت مرجع، بازی‌های مقصد، نقش رزمی، توانایی‌ها و اعضای جانبی همان شخصیت اجرا کن. کیفیت حرکت را با [داینوران هلیای ۱۶٫۹](cqa-01/helia-v169.md) و [اجرای چندجهتهٔ ۱۶٫۱۷](cqa-01/helia-v1617.md) در اندازهٔ واقعی بازی مقایسه کن. قد، اندام، سن، چهره، ریتم راه‌رفتن، محدودیت حرکتی و لباس هر شخصیت را از مرجع خودش بگیر. هلیا با قد ۱۶۴ سانتی‌متر، موی موج‌دار کوتاه قهوه‌ای، لباس مشکی، سگک روشن، آویز، ساعت روی مچ چپ و خرگوش کوچک تعریف می‌شود. برای افزودن هر کدام از این ویژگی‌ها به دیگری باید شاهد مستقلی در طراحی خودش وجود داشته باشد.

#### پیش از اولین فریم

1. در شاخه‌ای جدا، نسخهٔ فعلی، آخرین نسخهٔ خوبِ تأییدشده و نسخهٔ بلافاصله پیش از افت را با شناسهٔ کامیت، شناسهٔ ساخت، هش شیت و اطلس، نسخهٔ فیزیک و مسیر بارگذاری ثبت کن. اگر زمان آغاز افت یا تأیید نسخه نامعلوم است، آن را با `UNKNOWN` علامت بزن. برای خرابی مفصل بدون مقایسهٔ واقعی علت قطعی ننویس.
2. شناسنامهٔ ثابت شامل چهرهٔ اصلی، نمای تمام‌قد، گردش، سیلوئت، پالت، نقاط صورت و بدن، نسبت اندام، دست غالب، نقشهٔ عدم تقارن و فهرست اتصالات را مستقل از کلیپ ذخیره کن. یک خروجی بی‌افکت در مقیاس موبایل و یک نمای نزدیک قابل مقایسه بساز. برای کودک، سالمند یا کاراکتر عصادار طول گام، زمان انتقال وزن و نقاط اتکای مستقل تعیین کن.
3. برای هر کلیپ `state`، `stance`، `directionSet`، `phaseCurve`، `contactEvents`، `rootCurve`، `poseTags`، `gameplayEvents`، `cancelWindows`، `mirrorPolicy`، `pivotProfile` و هش منبع را ثبت کن. برای کلیپِ فاقد رویداد آرایهٔ خالی بده. پای تکیه‌گاه و زمان تماس را روی فریم رمزگشایی‌شده بررسی کن. رابط مرجع در `resources/js/game/characters/motion/DemianMotionCore.js` است. تبدیل به فریم، تصویر، صدا و لرزش را به لایهٔ نمایش بسپار.

#### حرکت و مفصل

- بردار ورودی و فیزیک آزاد بمانند. در نمای بالا جهت نمایش را به ۸ جهت و در صورت شواهد بصری به ۱۶ جهت نگاشت کن. در مبارزه جهت نگاه را از حرکت جدا کن. برای حرکت جانبی و عقب‌رفتن کلیپ مناسب بده. در نمای بغل هر دو جهت را با پرش و فرود آزمایش کن.
- ابتدا حالت مجاز، جهت، نزدیک‌ترین فاز و پای تکیه‌گاه را انتخاب کن. سپس طول گام و جهت بدن را با سرعت سازگار کن و سرانجام محدودیت مفصل، قفل تماس و حرکت ثانویه را حل کن. برای هلیا هر یک از Walk، Run و Sprint چرخهٔ ۳۲ فریمی با دو تماس در ۰ و ۱۶ دارد. این دو عدد را برای ریگ چندپا یا عصادار از دادهٔ خودش استخراج کن. پرش، گردش، توقف و خروج زودهنگام از اسلاید باید از ژست واقعاً نمایش‌داده‌شده پیوسته بمانند.
- در ریگ، طول بازو، ساعد، ران و ساق، سمت خم‌شدن زانو و آرنج، حدود چرخش مچ، مقیاس انتقال و وضعیت اتصال را پیش و پس از فشرده‌سازی مقایسه کن. در اطلس، ترتیب، مدت، مستطیل، برش، محور، فاز، مسیر نقاط و قرینه‌سازی را کنترل کن. در همهٔ این حالات محور منطقی هلیا `(0.50, 0.94)` است. با خم‌شدن یا بازشدن بال، مقیاس سر و بدن را ثابت نگه دار.

#### طراحی اجزای اختیاری

پیش از تولید برای هر جزء نام، سوکت آناتومیک، سمت، جهت محلی، ترتیب نمایش برای هر زاویه، دامنهٔ حرکت، حالت‌های فعال، سیاست قرینه‌سازی، سهم حافظه، حالت کم‌تحرک، رفتار هنگام پنهان‌شدن و هش منبع را مشخص کن. جدول زیر راهنمای تولید است. فقط اجزای سفارش‌داده‌شده را فعال کن.

| جزء | اتصال و حرکت | آزمون پذیرش |
| --- | --- | --- |
| بال چپ و راست | `scapula.left/right` با ریشهٔ مستقل، مفصل میانی و نوک. حالت بسته، نیمه‌باز، بازشدن، ضربه، سرخوردن در هوا و جمع‌شدن را به حرکت تنه متصل کن. | در پشت، نیم‌رخ، چرخش و فرود، ریشه از کتف جدا نشود. برای بال نامتقارن، سمت آسیب‌دیده یا شعله‌ور ثابت بماند. پرواز واقعی نیازمند قانون شبیه‌سازی است. |
| شنل یا شال | از دو نقطهٔ یقه یا شانه آغاز کن. تأخیر لبه را با شتاب و تغییر جهت محدود کن. برای دویدن، نشستن، فرود، اسلاید و برگشت ناگهانی حد طول و برخورد با بدن تعیین کن. | در حضور دو بال برای ریشهٔ بال‌ها مسیر آزاد بگذار. پا، دست حمله، صورت و نشانهٔ خطر دیده شوند. پس از انتقال مکانی، دنباله از ژست فعلی آغاز شود. |
| دست آتشین یا یخی | شعله، اخگر، بخار سرد، بلور یا شکست نور را به `palm.left/right` و در صورت نیاز بند انگشت‌ها وصل کن. مبدأ را از مچ و ساعت جدا کن. | در مشت، گارد، چرخش و ضربه، اثر دست چپ به راست نپرد. جهت خروج ذرات تابع سرعت همان دست باشد. دست خنثی با پایان توانایی خوانا بماند. |
| بال عنصری | ماسک هر بال را جدا بساز. شدت را بین ریشه، لبه و `wing.left.tip` یا `wing.right.tip` تقسیم کن. یخ و آتش دو سمت می‌توانند مستقل باشند. | زمان‌بندی را در حالت بسته، پرش، آسیب و قطع مهارت کنترل کن. هاله، نوک و ذرات در لبهٔ اطلس بریده نشوند. |
| همراه زمینی | جای پا روی زمین، فاصلهٔ دنبال‌کردن، مسیر، ترتیب عمق، وضعیت ایستاده، جهش و بازیابی پس از جابه‌جایی را مستقل از اسکلت مالک تعریف کن. | در گوشهٔ بسته، تعویض بازی، توقف، حالت آفلاین و اختفای مالک بررسی کن. همراه تزئینی مسیر، برخورد، امتیاز یا هدف‌گیری را عوض نمی‌کند. |

لایهٔ پشت، بدن، لایهٔ نزدیک و افکت را در هر جهت مرتب کن. برای بال و شنل هم‌زمان، تقدم لایه را در هر ژست تعیین کن. ناحیهٔ کافی بیرون از بدن را با اطلس جداگانه یا فضای شفاف فراهم کن. برای حالت کم‌تحرک از فرم ثابت و کنتراست استفاده کن. تعداد ذرات، عمر، نور، مساحت هم‌پوشانی، حافظهٔ رمزگشایی‌شده و هزینهٔ هر فریم را سقف‌گذاری و روی دستگاه هدف اندازه بگیر. ابتدا جزئیات دوردست را کم کن و تماس، تلگراف، رویداد و ورودی را در هر کیفیت نگه دار. منطق توانایی و پنهان‌شدن را مطابق [قرارداد مبارزه](DCS-V16-C-ULTIMATE-COMBAT-MASTER-PROMPT.md) ثبت کن.

#### خروجی تحویل

روی یک ورودی ضبط‌شده، بذر، دوربین، رزولوشن، نسبت پیکسل و پروفایل یکسان، قبل و بعد را برای ایستادن، حرکت در تمام جهت‌ها، تغییر سرعت، چرخش، پرش، فرود، دویدن به اسلاید و بازگشت، حمله و گارد ثبت کن. آزمون حرکت در فضای جهان، پیوستگی مفصل و ساعت، زمان برخورد، مصرف حافظه، زمان فریم صدک ۹۵ و ۹۹ و تأخیر ورودی تا تصویر را از ارزیابی کیفی جدا کن. آزمون مرورگر شبیه‌سازی‌شده و ارزیابی مستقل روی Android و iPhone را جداگانه گزارش کن. کد، منابع قابل بازتولید، هش‌ها، شواهد، دستور بازگشت، محدودیت‌های باز و وضعیت هر گیت را تحویل بده. تأیید یک نسخه برای هویت دیگر یا انتشار رقابتی اعتبار خودکار ندارد.

</div>

### 63.24. مرجع حرکت تمام بازی‌ها و دستور قابل کپی

<div dir="rtl">

برای طراحی یا بازطراحی **[نام شخصیت]** در **[بازی‌ها]**، اجرای واقعی Dino Run هلیا در نسخهٔ **۱۶٫۹** را کنار خروجی جدید قرار بده. این بند جزئیات فنی حرکت بند ۶۳٫۲۶ را مشخص می‌کند. در هلیا نسخهٔ **۱۶٫۱۸** شناسهٔ مجموعهٔ جدید است. اطلس Runner داخلش عمداً همان **۱۶٫۹** است. هش فایل‌ها را در [فهرست اصلی](cqa-01/helia-v169.json) و [فهرست مجموعه](cqa-01/helia-v1618.json) بررسی کن.

1. پیش از طراحی، قد، عرض شانه، طول اندام، نیمرخ، لباس و عدم تقارن شخصیت را از شیت خودش قفل کن. ویدیوی مرجع و خروجی را با زمین، سرعت، دوربین، مقیاس و ورودی یکسان کنار هم ببین. ثبت کن کدام فریم بار بدن را می‌گیرد، کجا زانو جمع می‌شود و دست مخالف چطور به اوج می‌رسد. صورت و ژست نمادین هر شخصیت را حفظ کن.
2. برای راه‌رفتن، دویدن و اسپرینت هر جهت، ۳۲ ژست متمایز با تماس‌های ۰ و ۱۶ بساز. در هلیا تصویر و زمان‌بندی هر دو سمت Runner را عیناً نگه دار. در جهان و بازی‌های دیگر، ژست مفصل‌ها را در هر هشت جهت، از جمله شرق و غرب، از یک چرخه بساز. ارتفاع کف پا را از Runner بگیر و به مقیاس هر نما تبدیل کن. طول اندام، جهت خم شدن زانو و آرنج و پیوستگی مچ‌ها را روی هر دو سمت، از جمله هنگام تکرار چرخه، بررسی کن. ساعت روی مچ چپ بماند. در دویدن و اسپرینت هلیا، پاها در فریم‌های ۱۰ تا ۱۴ و ۲۶ تا ۳۰ از زمین جدا می‌شوند. در راه‌رفتن پا روی زمین می‌ماند. برای سالمند، شخصیت عصادار یا موجود پرنده نقاط اتکا، محدودیت مفصل و وزن مستقل تعریف کن.
3. در Open World و After Hours و Cafe Rush، فاصلهٔ واقعی حرکت را مبنای فاز گام قرار بده. هنگام تغییر سرعت از فریم در حال نمایش به تماس بعدی برو. برگشت، توقف و قطع حرکت برای پرش را از هر دو نیم‌گام امتحان کن. در فرود متحرک، آخرین ژست باید با شروع حرکت مقصد یکی باشد. در Dino Run هر یک از هشت حالت خروج از سرخوردن را از همان تصویر شروع کن و با ده نمونه به تماس دویدن برگرد. محور منطقی هلیا در همهٔ این حالات (۰٫۵، ۰٫۹۴) است.
4. در Boss Arena، پاها را با حرکت واقعی و ضربه‌ها را با تیک شبیه‌سازی هماهنگ کن. دستور [مبارزه](DCS-V16-C-ULTIMATE-COMBAT-MASTER-PROMPT.md) را اجرا کن. در Cafe Drift و Coffee Crash و Cafe Critters تصویر شناسایی را با چهرهٔ همین نسخه تطبیق بده. نمایش پرتره را جدا از بازی دارای حرکت تمام‌بدن گزارش کن.
5. برای بال، شنل، آتش یا یخ روی یک دست یا نوک بال، محل اتصال آناتومیک، ترتیب عمق، دامنهٔ حرکت و رفتار هنگام چرخش و نامرئی‌شدن را ثبت کن. اثر را یک‌بار خاموش و یک‌بار روشن آزمایش کن. ساعت روی مچ چپ بماند. بال و شنل مسیر ضربه، تماس کف پا یا پیش‌آگاهی باس را نپوشانند. خرگوش هلیا هنگام ناپدیدشدن او پنهان شود. هر همراه تزئینی از برخورد و هدف‌گیری مستقل بماند.
6. دستورهای ساخت و آزمون را از [گزارش مرجع](cqa-01/helia-v1618.md) اجرا کن. در مقیاس واقعی، فریم‌ها، پرش مفصل، تماس پا، تغییر اندازه، چرخش، حافظه و تعویض نسخهٔ آفلاین را بسنج. برابری تعداد فریم‌ها به‌تنهایی کافی نیست. نتیجهٔ دستگاه واقعی و بررسی هنری مستقل را جداگانه ثبت کن و برای شواهد در دسترس نبودۀ هر آزمون از `UNKNOWN` استفاده کن.

</div>

### 63.25. نمونهٔ بال‌دار مجتبی ۱۶٫۱۸

برای [مجتبی](../dcs-v16/mojtaba/README.fa.md) بند ۶۳٫۲۴ را با شیت خودش اجرا کن. ترتیب عمق بال‌ها را در چرخش‌های هشت‌جهته و تا شدن بال‌ها را در ورود، ماندن و خروج از اسلاید بررسی کن. ساعت را با مختصات ساعد چپ رسم کن. نمای شرق و غرب باید با تغییر جهت، تکیه‌گاه پا و فاز قدم را حفظ کنند. شخصیت‌های دیگر، توانایی‌ها و همراهان اختصاصی خودشان را نگه می‌دارند.

### 63.26. مرجع تأییدشدهٔ هلیا و دستور ساخت از شیت

**تصمیم مرجع در ۱ ژانویهٔ ۲۰۲۷** — طبق [مرجع ثبت‌شده](cqa-01/helia-family.json)، هلیا الگوی اصلی تمام شیت‌ها، سبک طراحی، فیگورها و انیمیشن‌هاست. حنانه نمونهٔ نهایی اجرای همان الگو با چهره و پوشش مستقل است. این دستور برای همهٔ شخصیت‌های قابل بازی فعلی و بعدی و تمام ظاهرهای انتخابی اجرا می‌شود. اگر فیگور حنانه یا هر شخصیت دیگری با هلیا تفاوت داشت، فیگور همان شخصیت را با هلیا هم‌تراز کن. مرجع هلیا را برای پوشاندن اختلاف تغییر نده.

برای هر شخصیت یک حرکت امضادار از روی شیت خودش بساز. در اسلاید داینو ران، حالت انگشت‌ها، لباس، وسایل و بازتاب نور می‌توانند متفاوت باشند. محل مفصل‌ها، تماس با زمین، دوربین، زمان‌بندی، محدودهٔ برخورد و امکان قطع حرکت باید با هلیا یکسان بمانند. بازگشت را از هر هشت فریم و در هر دو جهت بسنج. در حالت کاهش حرکت، درخشش و تاب اضافه را حذف کن. [اسلاید خونسرد ارسل](cqa-01/arsal-3.57.0.json) نمونهٔ اجرای این قاعده است.

**دستور طراحی برای [نام شخصیت]**

1. [شیت هلیا](../../sources/helia-v1615/helia.webp)، [شیت حنانه](../../sources/hannaneh-v17/hannaneh.webp) و شیت اصلی شخصیت را جداگانه و دست‌نخورده نگه دار. شیت طراحی جدید را مانند هلیا با تصویر اصلی، پالت، نماهای روبه‌رو، سه‌رخ، نیمرخ و پشت و ردیف ایستادن، راه‌رفتن، دویدن، پرش، ضربه و پیروزی بساز. نمای سه‌رخ پشت و جهت‌های تکمیلی را برای بازی آماده و منشأ هرکدام را مشخص کن. نوشته، قاب، سایهٔ نمایشی و جلوه‌های کارت را از تصاویر شفاف بازی جدا کن.
2. هر فیگور را ابتدا در همان نما، فاز و مقیاس هلیا روی خط زمین مشترک بساز. مرکز چشم، زاویهٔ سر، اتصال گردن و شانه، مسیر لگن، آرنج، مچ، زانو و کف پای تکیه‌گاه را مقایسه کن. قد مرجع هلیا و حنانه ۱۶۴ سانتی‌متر است. حجم مو و لباس یا ارتفاع پوتین نباید باعث تغییر مقیاس بدن و جابه‌جایی مفصل شود. برای تطبیق، تصویر را نکش و اندازهٔ قاب‌ها را جداگانه تغییر نده.
3. در اندازهٔ واقعی بازی، ضخامت خطوط دور، تراکم جزئیات پیکسلی، جهت نور، مرز سایه و خوانایی دست و صورت را با هلیا بسنج. برای حنانه، رشته‌های روشن دو طرف صورت، یقهٔ بافت، آستین آزاد، شلوار جذب و پوتین بنددار را در همان فیگور نگه دار. جنس پارچه و حرکت مو می‌تواند متفاوت باشد. تغییر زمان تماس، جهت نگاه، قوس اصلی اندام یا حالت پرش و اسلاید به‌خاطر لباس مجاز نیست.
4. در [مسیر فانوس](cqa-01/classic-motion-355.md)، گرفتن لبه، حرکت دست‌به‌دست، رها کردن، بالا کشیدن بدن، دیوار، سکوی متحرک، صعود و سرخوردن روی نردبان، عبور از پنجره و پایان مسیر را هم‌زمان با هلیا بررسی کن. روی آجر قرمز دست‌ها زیر ناحیهٔ لغزنده بمانند. مچ را تا رسیدن به تکیه‌گاه کناری دنبال کن. در نمای پشت، محل دست و پا باید با تغییر لباس ثابت بماند.

از پوشهٔ `demian` آزمون `node --test tests/js/HeliaFamilyReference.test.js` و [مقایسهٔ شیت‌ها و اجرای بازی](SHEET-TO-GAME.fa.md) را انجام بده. برای اختلاف، نام حرکت، جهت، تیک و اولین نقطهٔ انحراف را ثبت کن. نتیجهٔ فنی و تصمیم دربارهٔ هویت هر شخصیت را جدا نگه دار.

برای اجرای Classic، [مرجع فنی هلیا و حنانه در ۳٫۴۲٫۰](cqa-01/classic-pair-3.42.0.json) را کنار شیت **[نام شخصیت]** بگذار. در یک نور و مقیاس، ابتدا خط شانه، مرکز چشم، طول ساعد، برش لباس و کفش را از شیت خود شخصیت استخراج کن. سپس در هر هشت جهت، تماس پا و قاب میانی را با هر دو مرجع مقایسه کن. در نمای نزدیک و اندازهٔ موبایل، چرخش سر، حرکت لبهٔ آستین و مو پس از توقف، و خوانایی صورت در سایه و نور گرم را بسنج. در حالت کم‌مصرف هم زمان و جهت تماس را ثابت نگه دار. ترتیب قاب، وزن و کیفیت پرداخت را از این دو نمونه بیاموز. صورت، بافت، همراه و توانایی مخصوص هر کسی را فقط از طراحی خودش بردار. نتیجه را با شواهد همان ساخت در [پروندهٔ بازبینی مستقل شخصیت](SHEET-TO-GAME.fa.md) ثبت کن.

در هر بازطراحی، مسیر سر، زاویهٔ نگاه، نوبت تکیهٔ پاها و تاب دست‌ها را با فریم متناظر هلیا تطبیق بده. در داینوران از مسیر مشترک `ClassicRunnerMotion` استفاده کن. برای دویدن به راست، نمای سه‌رخ و مرکز چشم‌ها را با هلیا هم‌تراز کن. برای جهان بازی، گردن را در فریم‌های میانی هم به نقاط ثبت‌شدهٔ مرجع وصل کن. چهره و لباس از شیت خود شخصیت می‌آیند. بررسی مرورگر `node tools/qa/check_runner_pose.mjs --webkit` باید روی خروجی واقعی، برای تمام شخصیت‌های بازسازی‌شده موفق باشد.

برای ساخت یا بازطراحی **[نام شخصیت]** از **[شیت پیوست]**، تمام مراحل [از شیت تا بازی](SHEET-TO-GAME.fa.md) را با [هلیای ۳٫۲۳٫۰](cqa-01/helia-3.23.0.json) بسنج. پروندهٔ [۳٫۱۸٫۴](cqa-01/helia-3.18.4.json) مبنای تاریخی تأییدهاست. برای هر هشت بازی، لابی و نمایشگر، زمان‌بندی، تکیه‌گاه پا، انتقال وزن، نگاه، واکنش، حرکت ثانویهٔ لباس و مو، ضربه و بازگشت را با هلیا هم‌فاز کن. زمان پخش و دامنهٔ برخورد نباید میان شخصیت‌ها مزیت رقابتی ایجاد کند. چهره، اندام، لباس و جزئیات نامتقارن شخصیت را از شیت خودش بساز. منشأ هر جهت و طراحی تکمیلی را ثبت کن. در مقیاس یکسان، فرم ایستادن شرق و غرب، اندازه و مسیر هر دو دست در دویدن به شمال و جنوب، اتصال شانه و کمر و تماس پا را بررسی کن. کوتاه دیده‌شدن ساعد در عمق نباید اندازهٔ کف دست را عوض کند. آرنج، مچ و زانو را در فریم‌های میانی، تغییر سرعت و اتصال انتهای چرخه به آغازش بررسی کن. هشت جهت و سه سرعت را تا توقف در حالت عادی و کم‌مصرف، همراه با پرش و فرود، Runner، پرتره‌ها و بازی‌های مرتبط بررسی کن. شواهد و هش‌ها را برای همین نسخه ثبت کن و آزمون‌های ساخت را اجرا کن. تأیید هلیا به شخصیت دیگر منتقل نمی‌شود.

این بند در انتخاب مرجع بر نسخه‌های قدیمی اولویت دارد. بخش‌های ۶۳٫۱۶ و ۶۳٫۱۷ دربارهٔ محدودهٔ تأیید و بازطراحی کامل، بخش ۶۳٫۲۴ دربارهٔ حرکت و الزامات مستقل تولید همچنان برقرارند.

### Caspian — مسیر دوبعدی Unreal

[دستور جاری دمیان و ۷۰ معیار دوبعدی](../combat-universe/CLASSIC-2D.fa.md) بر هر توصیهٔ متعارض در این سند مقدم است. بخش‌های سه‌بعدی صرفاً پژوهش تاریخی هستند. استفاده از مدل سه‌بعدی شخصیت، باس یا محیط در مسیر بازی مجاز نیست.

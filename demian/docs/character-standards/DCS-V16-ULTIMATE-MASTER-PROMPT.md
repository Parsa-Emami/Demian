Warning: truncated output (original token count: 51803)

> **Current authoring instruction · §63.23** — Use [Helia 16.16](cqa-01/helia-v1616.md) for the Practice motion and attachment comparison. Keep [16.15](cqa-01/helia-v1615.md) for rollback and 16.6-final-rc1 for structural acceptance. Earlier version-specific choices describe their original builds. Section 63.23 takes precedence on reference selection. All independent art, device and activation gates still apply.
Total output lines: 1224

# DEMIAN CHARACTER SYSTEM V16 ULTIMATE

## Universal Character Generation, Full Animation, Redesign, Runtime Integration & Production Acceptance Master Prompt

**Standard:** DCS-V16-U | **Version:** V16 Ultimate — Helia Motion Foundation Edition | **Target:** World-class production-grade 2D characters  
**Repository:** https://github.com/Parsa-Emami/Demian | **Target branch:** main  
**Document scope:** reusable master prompt and production specification. Acceptance requires the evidence specified in sections 59–63. **Coverage:** sections 00–63 include 128 original advanced IDs + 18 migration IDs + 8 HAP + 5 SEL + 32 HMF (191 tracked requirements). All applicable requirements are normative.

<div dir="rtl">

## 00. USER INPUT — فقط دو ورودی

**نام کاراکتر / Character Name:** [نام کاراکتر]

**تصویر مرجع / Character Reference:** [تصویر پیوست‌شده]

همین دو ورودی کافی‌اند. قبل از اقدام تمام بخش‌های 00–63، به‌ویژه مرجع حرکت هلیا ۱۶٫۱۲ در بند ۶۳٫۲۱ و قراردادهای تکمیلی 51–63 و مهاجرت 42 را بخوان. این سند را به همراه تصویر به عامل دارای ابزار تولید و پردازش تصویر، محیط توسعه و دسترسی مجاز GitHub بده. از مخزن و تصویر، نام فارسی و انگلیسی، شناسه، slug، نسخه، ویژگی‌های ظاهری و قابلیت‌ها را استخراج کن. اگر شخصیت موجود است، نسخه فعال V14/V15/V16 را طبق بخش 42 تشخیص بده و Full Character Redesign & Upgrade؛ مهاجرت مستقیم V14→V16 بدون الزام V15 مجاز است؛ در غیر این صورت New Character Creation & Integration. شناسه و انتخاب ذخیره‌شده شخصیت موجود را حفظ کن. عبارت «بازطراحی فاندیشنال»، «بازطراحی بنیادی»، «از بیخ و بن»، «از نو»، یا Foundational/Full Character Redesign به‌طور الزامی اجرای بازسازی کامل بخش 63 از Master و تمام دارایی‌های اجرایی را فعال می‌کند، نه اصلاح سطحی اسپرایت، تغییر برچسب نسخه یا تعویض پرتره. اگر هویت بین چند شخصیت مبهم است، از تغییر مخرب خودداری کن؛ موارد نامشخص غیرحیاتی را با تصمیم مستند و قابل بازبینی تکمیل کن.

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

**Helia V16.3 is the mandatory universal motion and pixel-quality foundation for every new or redesigned character, regardless of gender or legacy version (section 63).** هلیا مرجع اصلی Idle، Walk، Run، Sprint، انتقال‌ها، هشت جهت، Dino Run، مقیاس منطقی، تراکم پیکسل، کیفیت رندر و نمایش است. Ersel/arsal و Darya صرفاً مراجع تکمیلی آناتومی/هویت و نسبت‌های طبیعی بدن هستند، نه جایگزین استاندارد حرکت هلیا؛ Darya & Pishi برای companion و مراجع پذیرفته‌شده Winged/Cape برای افزونه‌ها. Unified Sprite Motion و Shared Physics مرجع رفتار گیم‌پلی‌اند. هلیا هنوز داوری مستقل/دستگاه واقعی را پاس نکرده؛ استفاده از او به‌عنوان حداقل فنی و بصری نسبی، گواه پذیرش تولید نیست. هیچ نقص شناخته‌شده، صورت، لباس یا بدن هلیا را کپی نکن. تفاوت‌های طبیعی قد، آناتومی، ژست اختصاصی پرش/اسلاید و قابلیت‌ها طبق بخش 63 مجازند.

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

Parse actual direction representation and …26803 tokens truncated…nal, strongest approved V14/V15/V16 reference and candidate at identical camera, world scale, pose, DPR, backdrop, sampling and playback rate. Capture before/after crops, contact sheets and synchronized clips; regressions in any visible identity feature, motion, or renderer block activation. New characters use approved Master and style exemplars. Archive legacy assets and tested rollback descriptor. |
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
| Eight-direction camera/view conventions, contact/passing phases, alternating arms/legs, ground anchoring, coherent Walk/Run/Sprint | Character-specific illustrated poses, stride expression within shared cadence, asymmetry and anatomy |
| Runner right-facing full side view, dedicated run and sprint, phase-continuous acceleration, stop and direction transitions | Character-specific arm style and personality, without abnormal motion or altered physics |
| Airborne phase mapping, landing and recovery continuity; slide enter/hold/exit and safe bounds | Individual jump pose, arm/leg configuration, tuck, slide posture, animation styling |
| Logical pixel density, render aspect/pivot, six quality profiles, trim metadata, sampling and offline quality | Distinct natural proportions, extra canvas for wings/cape/companion; no squeezing body to fit |
| Card/hero hierarchy, full-body visibility, face clarity, crop and version binding | Character-specific portrait from own approved Master, never Helia's artwork |
| Shared physics, input response, scoring and collision fairness; SHA-pinned QA and rollout | Existing authorized gameplay capabilities only; no new competitive advantage from art |

### 63.3. Reproducible numeric baseline (Helia V16.3 observed, not invented acceptance measurements)

For normal grounded humanoids use these as default targets and minimum comparable visual quality; any deviation requires documented stronger art/performance evidence, approval and no regression of existing FACE/FA/TEX requirements. Frame counts are decoded distinct visual poses unless noted; distinguish authored keys, generated in-betweens, mirrored/reused poses and holds. No duplicate padding, fake FPS or interpolation artifacts.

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
| HMF-05 | Critical | Eight-direction Walk/Run/Sprint each at least 16 distinct decoded poses for comparable grounded humanoids, clear contact, passing, weight transfer, extension, opposing limbs and seamless loops; independently review each direction. |
| HMF-06 | Critical | Dedicated Dino Run side art; 32 distinct decoded poses per facing for Run and Sprint, right-facing player, clearly different gaits, no sideways/three-quarter substitution or anomalous stride. |
| HMF-07 | Critical | Phase-preserving gait and direction transitions, both support-foot paths where needed, no reset/pop, no input delay; test all 56 ordered direction changes separately for walk/run/sprint and rapid input sequences. |
| HMF-08 | Critical | Individually authored jump/slide style is allowed; phase-driven takeoff/apex/fall/landing, soft/hard/moving recovery and phase-aware slide exit must be continuous; verify silhouette bounds, actual obstacle clearance and no collision/scoring advantage. |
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
| HMF-23 | Critical | Author preparation, takeoff, rise, apex, fall, contact, compression and recovery with the target's own pose language. Bind the art to shared vertical-velocity and contact events, including held and released jump and supported moving or hard landings. Verify immediate jump response during braking and the exact contact pose shared by fall and landing. |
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

**Canonical reusable request:** Rebuild [slug] with its own identity, using Helia V16.6 Final RC1 as the mandatory structural floor, the exact machine-readable contract and all earlier stricter gates. Deliver every applicable world/Runner clip, six world quality profiles plus Runner, source keys and provenance, real renderer evidence, comparison against the strongest previous version and a sealed acceptance record. Report PASS/FAIL/BLOCKED/NOT_TESTED per criterion; do not activate Production or Ranked until the required external evidence and release decision exist.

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

[Helia 16.9](cqa-01/helia-v169.md) remains the Dino Run reference. Use §63.21 for world movement. Use 32 distinct decoded poses for each Helia walk, run and sprint direction. Lock both supporting contacts at 0 and 16, maintain the original duration and distance per stride and test the loop seam. Use the Dino Run side-view masters for east and west running. Preserve the perspective of each other direction. Inspect all quality tiers after encoding.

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

برای ساخت شخصیت جدید یا بازطراحی، این دستور را با شناسه، شیت مرجع، بازی‌های مقصد، نقش رزمی، توانایی‌ها و اعضای جانبی همان شخصیت اجرا کن. کیفیت حرکت را با [هلیای ۱۶٫۱۶](cqa-01/helia-v1616.md) در اندازهٔ واقعی بازی مقایسه کن. قد، اندام، سن، چهره، ریتم راه‌رفتن، محدودیت حرکتی و لباس هر شخصیت را از مرجع خودش بگیر. هلیا با قد ۱۶۴ سانتی‌متر، موی موج‌دار کوتاه قهوه‌ای، لباس مشکی، سگک روشن، آویز، ساعت روی مچ چپ و خرگوش کوچک تعریف می‌شود. برای افزودن هر کدام از این ویژگی‌ها به دیگری باید شاهد مستقلی در طراحی خودش وجود داشته باشد.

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

# DEMIAN CHARACTER SYSTEM V16 ULTIMATE

## Universal Character Generation, Full Animation, Redesign, Runtime Integration & Production Acceptance Master Prompt

**Standard:** DCS-V16-U | **Version:** V16 Ultimate | **Target:** World-class production-grade 2D characters  
**Repository:** https://github.com/Parsa-Emami/Demian | **Target branch:** main  
**Document scope:** reusable master prompt and production specification; not evidence of implemented V16 features or passed release gates.

<div dir="rtl">

## 00. USER INPUT — فقط دو ورودی

**نام کاراکتر / Character Name:** [نام کاراکتر]

**تصویر مرجع / Character Reference:** [تصویر پیوست‌شده]

همین دو ورودی کافی‌اند. این سند را به همراه تصویر به عامل دارای ابزار تولید و پردازش تصویر، محیط توسعه و دسترسی مجاز GitHub بده. از مخزن و تصویر، نام فارسی و انگلیسی، شناسه، slug، نسخه، ویژگی‌های ظاهری و قابلیت‌ها را استخراج کن. اگر شخصیت موجود است، نسخه فعال V14/V15/V16 را طبق بخش 42 تشخیص بده و Full Character Redesign & Upgrade؛ مهاجرت مستقیم V14→V16 بدون الزام V15 مجاز است؛ در غیر این صورت New Character Creation & Integration. شناسه و انتخاب ذخیره‌شده شخصیت موجود را حفظ کن. اگر هویت بین چند شخصیت مبهم است، از تغییر مخرب خودداری کن؛ موارد نامشخص غیرحیاتی را با تصمیم مستند و قابل بازبینی تکمیل کن.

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

Ersel / arsal V15 برای مردان؛ Darya V15 و مرجع اصلی دریا برای زنان؛ Helia به‌عنوان pilot پیشنهادی مبارزه؛ Darya & Pishi برای companion؛ اولین نمونه واقعاً پذیرفته‌شده برای Winged/Cape؛ Unified Sprite Motion و Shared Physics برای حرکت. از نسخه‌های معتبر واقعی استفاده کن، نه صرف شماره نسخه. مرجع صرفاً برای مقیاس، حرکت و سبک است؛ صورت و لباس دیگران را کپی نکن. نقص نسخه گذشته را منتقل نکن.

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

Anticipation، timing، spacing، arcs، follow-through، overlapping/secondary motion، weight transfer، balance، contact/passing، compression/extension، impact/recovery، silhouette readability، controlled exaggeration، loop continuity و gait phase. تعداد فریم در جداول هدف تولید است، نه الزام به تکرار مصنوعی. فریم authored، generated، mirrored، interpolated، reused و hold را متمایز کن. از فریم‌های مصنوعی تغییرشکل‌یافته و optical flow معیوب استفاده نکن. اگر rig یا روش hybrid کیفیت بهتری دارد، تنها پس از مقایسه هنری انتخاب کن. هر حرکت را با playback واقعی، frame-step، سرعت‌های مختلف و انتقال‌ها بررسی کن. از پرش هویت یا مقیاس در مرز صفحات جلوگیری کن.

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

هر animation/direction را مستقل یا چندصفحه‌ای تولید کن. از صدها حرکت در یک تصویر عظیم و غیرقابل برش خودداری کن. grid پیشنهادی:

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

Desktop, Mobile, Compact, Runtime, Lite, Detail. از Master تاییدشده واحد؛ identity، تناسب، scale/pivot، frame IDs/state mapping، timing و physics/collision یکسان. تفاوت تنها resolution، حجم، حافظه، کیفیت FX و فرمت سازگار. Lite نباید چهره را تغییر دهد. کیفیت‌های فاقد بودجه معتبر را دوباره کالیبره کن؛ هیچ variant ناقص را accepted نکن.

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

از ساختار مشترک موجود در صورت امکان استفاده کن. JSON Schema، referential integrity، واحدها (px, normalized, ms, ticks) و coordinate origin صریح. SHA-256 از bytes واقعی. game-specific data authoritative از physics؛ اعداد حدسی فقط proposal، نه نتیجه QA.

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

0–49 Rejected; 50–69 Prototype; 70–79 Alpha; 80–89 Beta; 90–94 Release Candidate; 95–100 Production Candidate. هدف ≥95؛ امتیاز با evidence و rubric مشخص. برای بخش NOT_TESTED امتیاز قطعی نساز؛ N/A با دلیل و روش محاسبه ثبت شود. حتی 100 بدون release gates مجوز انتشار نیست.

## 44. RELEASE GATES

Missing required frames/references/invalid regions/manifest errors/critical artistic, animation, gameplay defects/unauthorized identity or scale changes/known critical regressions = 0. Required coverage/schema/CI = 100%. True alpha valid؛ selection، required games، V14/V15/V16 compatibility (or justified N/A), applicable MIG-01 through MIG-18 accepted، artistic/runtime reviews، required physical devices و performance passed. تعریف required از coverage matrix قبل از تولید. هر gate دارای test command، evidence، SHA، تاریخ و status. شکست یا آزمون انجام‌نشده = no production activation.

## 45. PRESENTATION BOARD

DEMIAN CHARACTER SYSTEM V16 ULTIMATE؛ نام FA/EN، portrait تمام‌قد، palette، 8-direction turnaround، world/runner/combat/platformer/social/special و wing/cape/companion نمونه در صورت نیاز، version و capabilities. Deep navy، purple/magenta، golden pixel typography، retro arcade. خوانا و مستقل از atlases. بدون QA 95/100، gates passed یا commit approved ساختگی.

## 46. REQUIRED FINAL DELIVERABLES

65 دسته خروجی؛ فقط موارد مرتبط تولید شوند و برای بقیه N/A مستند:

01 Original Reference Archive; 02 Identity Contract; 03 High-resolution Master Portrait; 04 Face Reference; 05 Hair Reference; 06 Clothing Reference; 07 Palette; 08 Eight-direction Identity Sheet; 09 Idle Pack; 10 Walk Pack; 11 Run Pack; 12 Sprint Pack; 13 Jump Pack; 14 Landing Pack; 15 Crouch; 16 Crawl; 17 Slide; 18 Dash/Dodge; 19 Open World; 20 Dino Run; 21 Fighting; 22 Platformer; 23 Game-specific; 24 Wings; 25 Cape; 26 Companion; 27 Accessories; 28 Equipment; 29 Social Emote; 30 Cafe Interaction; 31 UI Portrait; 32 Character Card; 33 Independent FX; 34 Audio Event Metadata; 35 Individual Transparent Master Frames; 36 Source Sheets; 37 Runtime Atlases; 38 Desktop; 39 Mobile; 40 Compact; 41 Runtime; 42 Lite; 43 Detail; 44 Capability Manifest; 45 Animation Manifest; 46 Motion Profile; 47 Combat Frame Data; 48 Collision Profile; 49 Attachment Profile; 50 Asset Integrity Manifest; 51 Game Compatibility Matrix; 52 Animated Previews; 53 Before/After; 54 Artistic QA; 55 Animation QA; 56 Technical QA; 57 Gameplay QA; 58 Performance Benchmark; 59 PWA Acceptance; 60 Device Acceptance; 61 Regression Report; 62 Presentation Board; 63 Production Readiness; 64 Commit Evidence; 65 CI Evidence.

برای هر خروجی path، hash، status و evidence ثبت کن. برای migration، مدارک تکمیلی بخش 42.13 و ledger هجده‌گانه الزامی‌اند؛ 65 دسته اصلی همچنان حفظ می‌شوند. خروجی تولیدنشده Pending/Blocked، نه Delivered.

## 47. DOCUMENTATION

در docs: identity/reference/design decisions، coverage، motion، game compatibility، capabilities، directory/atlas/naming، contracts/physics، budgets، provenance، known issues، tests، score/status، migration/rollback و گزارش مستقل V14→V16/V15→V16 و mixed-version طبق بخش 42. FA RTL و EN LTR؛ توضیح معماری در docs، بدون کامنت غیرضروری در کد. roadmap 30 فازی DCS16-01 تا DCS16-30 (audit، contracts، identity/scale، state machine، pipeline، world، runner، fighting، frame data، platformer، wings، cape، companion، accessories، emotes، variants، preview، QA، CI، Helia pilot، Ersel، Darya، winged reference، cape reference، roster migration، optimization، physical QA، regression، docs، release) با وضعیت و SHA واقعی ثبت شود.

## 48. GITHUB COMMIT & MAIN INTEGRATION

main/SHA مبنا، branch کاری، حفظ legacy V14/V15/V16 و rollout/rollback طبق بخش 42، تولید و validation، registry، all-game integration، build/tests/artistic QA/regression، commit، CI SHA-specific، ادغام طبق branch rules و re-fetch main. اگر دسترسی یا approval/check نیست PR ایجاد کن و وضعیت را دقیق اعلام کن. هیچ force push/hard reset؛ هیچ secret یا تصویر مرجع خصوصی را منتشر نکن. فقط scope شخصیت درخواستی؛ refactor مشترک ضروری با تست کل roster. Commit titles:

- feat(characters): introduce [slug] with DCS V16 Ultimate animation packs
- feat(characters): redesign [slug] using DCS V16 Ultimate
- fix(characters): resolve [slug] V16 animation and identity defects
- test(characters): enforce [slug] V16 production quality gates

## 49. FINAL EXECUTION REPORT

فارسی، با نام/slug/operation/version/base SHA، identity/capabilities، detected source version per game/pack، migration path، inventory hash، rollback descriptor/drill، MIG-01..MIG-18 statuses، packs، target/generated/valid/remaining per state و direction، تعداد state/logical/unique/authored/AI/mirrored/interpolated/shared/hold frames، atlas count و sizes/memory/variants، وضعیت هر بازی، artistic/animation/technical/gameplay/performance/PWA/physical device/regression tests، score و gates، solved/remaining/blockers، changed files، commit/PR/CI/main verification، production readiness و next step. GENERATED ≠ VALIDATED ≠ INTEGRATED ≠ ACCEPTED. برای هر ادعا evidence و لینک واقعی. هیچ تست یا نتیجه ساختگی.

## 50. FINAL MASTER EXECUTION COMMAND

اکنون فقط بر اساس نام و تصویر پیوست، شخصیت را ایجاد یا بازطراحی کن. اول discovery/auto-detect V14/V15/V16 و inventory/rollback planning طبق بخش 42، سپس identity lock/master/turnaround؛ سپس همه packهای مرتبط، اولویت Open World و Dino Run و Fighting و Platformer، تمام بازی‌های واقعی و optional wings/cape/pet/equipment، social/UI/FX؛ سپس استخراج فریم شفاف، atlas/metadata/six variants، QA/preview، integration، regression/performance/PWA/device checks، اصلاح نقص و commit/merge پس از gate. کیفیت را قربانی تعداد فریم نکن. اگر فقط image generation داری، خروجی هنری واقعی و status فنی pending بده. اگر ابزار توسعه داری، از آن استفاده کن. اگر محدودیت وجود دارد checkpoint و blocker واقعی ثبت کن. هدف: the most complete, visually refined, identity-locked, modular, high-resolution, game-ready, cross-platform production-grade 2D pixel-art character possible for Demian.

</div>

---

## Technical references (informative)

Project-specific frame counts, thresholds and scoring above are Demian targets, not mandatory rules of these external tools. Use the actual engine and installed versions discovered in the repository.

- [Phaser — Animations](https://docs.phaser.io/phaser/concepts/animations): frame sequences and timing.
- [Phaser — Textures](https://phaser.io/oss/docs/phaser/concepts/textures): texture frames and atlases.
- [Aseprite — Sprite sheet](https://aseprite.org/docs/sprite-sheet/) and [CLI](https://aseprite.org/docs/cli): source animation export and packing.
- [MDN — WebGL best practices](https://developer.mozilla.org/en-US/docs/Web/API/WebGL_API/WebGL_best_practices): texture and rendering budgets.
- [MDN — Crisp pixel art](https://developer.mozilla.org/en-US/docs/Games/Techniques/Crisp_pixel_art_look): rendering without unwanted blur.

**DCS-V16-U — Official reusable master prompt. Documentation does not certify any character, runtime implementation or production release.**

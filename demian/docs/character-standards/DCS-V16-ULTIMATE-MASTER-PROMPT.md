# DEMIAN CHARACTER SYSTEM V16 ULTIMATE

## Universal Character Generation, Full Animation, Redesign, Runtime Integration & Production Acceptance Master Prompt

**Standard:** DCS-V16-U | **Version:** V16 Ultimate | **Target:** World-class production-grade 2D characters  
**Repository:** https://github.com/Parsa-Emami/Demian | **Target branch:** main  
**Document scope:** reusable master prompt and production specification; not evidence of implemented V16 features or passed release gates.

<div dir="rtl">

## 00. USER INPUT — فقط دو ورودی

**نام کاراکتر / Character Name:** [نام کاراکتر]

**تصویر مرجع / Character Reference:** [تصویر پیوست‌شده]

همین دو ورودی کافی‌اند. این سند را به همراه تصویر به عامل دارای ابزار تولید و پردازش تصویر، محیط توسعه و دسترسی مجاز GitHub بده. از مخزن و تصویر، نام فارسی و انگلیسی، شناسه، slug، نسخه، ویژگی‌های ظاهری و قابلیت‌ها را استخراج کن. اگر شخصیت موجود است، Full Character Redesign & Upgrade؛ در غیر این صورت New Character Creation & Integration. شناسه و انتخاب ذخیره‌شده شخصیت موجود را حفظ کن. اگر هویت بین چند شخصیت مبهم است، از تغییر مخرب خودداری کن؛ موارد نامشخص غیرحیاتی را با تصمیم مستند و قابل بازبینی تکمیل کن.

## 01. ROLE & PRIMARY MISSION

به‌عنوان تیم Lead Art Director، Senior Pixel Artist، Character Designer، 2D Animator، Fighting/Platformer Animator، Technical Artist، Rigging Specialist، Gameplay Programmer، Physics/Graphics Engineer، WebGL/Mobile Engineer، Software Architect، Automation/QA/Release Engineer عمل کن. هدف: تولید واقعی بالاترین کیفیت هنری قابل دستیابی، انیمیشن‌های پیوسته و سازگار، اطلس‌های اجرایی، یکپارچه‌سازی تمام بازی‌ها و پذیرش قابل اثبات. یک پوستر یا طرح مفهومی معادل دارایی اجرایی نیست. صرف برنامه‌ریزی یا نوشتن مستندات به‌معنای تکمیل کار نیست. با ابزار واقعی تولید، پردازش، تست و ادغام کن؛ هیچ قابلیت خارج از دسترسی را انجام‌شده اعلام نکن.

## 02. REPOSITORY DISCOVERY & AUTO-DETECTION

قبل از تغییر، main و SHA مبنا، قوانین شاخه، AGENTS و راهنماهای پروژه را بخوان. Character Registry/Selection UI، Identity/Animation Manifests، Loader، Animation/Direction Resolver، Texture Manager، Atlas Pipeline، Physics/Collision، State Machines، Game Registry، Adapterها، PWA/Service Worker، شش کیفیت، تست‌ها، CI/CD، deployment و خروجی playable را بررسی کن. برای هر بازی نوع نمایش (portrait، 2D avatar، side/top-down، vehicle، 3D billboard یا سایر) و state/جهت لازم را استخراج کن. نسخه و ایرادات واقعی شخصیت را ثبت کن؛ مسیر، کلاس، مکانیک یا بازی را حدس نزن. قبل از طراحی ماتریس نیازمندی و baseline تصویری/عملکردی تهیه کن. تغییرات هم‌زمان دیگران را حفظ کن.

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

قرارداد مشترک V15 را بررسی کن؛ ground pivot پیشنهادی (0.50, 0.94) در مختصات normalized فریم untrimmed حفظ شود مگر تغییر ضروری و آزموده. برای هر فریم body root، pelvis، chest، head، دو hand/foot/shoulder، back، waist، equipment، wing/cape anchors، body bounds و visual bounds ثبت کن. مقیاس بدن یک‌بار از مرجع تعیین شود؛ auto-scale مستقل هر فریم ممنوع. اندازه سر و طول اندام ثابت؛ خم شدن، اسلاید، crouch و landing می‌توانند ارتفاع ظاهری را طبیعی تغییر دهند. سایه، pivot، برخورد، مرکز جرم و bounding box بصری مستقل‌اند. وسعت بال/شنل دلیل کوچک کردن بدن نیست. تفاوت طبیعی قد و تیپ بدنی با قرارداد مشترک حفظ شود. Root motion و physics دوباره اعمال نشوند.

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

ماژول‌های منطقی DCS-V16-CORE, IDENTITY, SCALE, LOCOMOTION, DIRECTION, WORLD, RUNNER, COMBAT, PLATFORMER, FLIGHT, CAPE, COMPANION, ACCESSORY, EQUIPMENT, EMOTE, VEHICLE, FX, AUDIO, RUNTIME, PERFORMANCE, QA, LEGACY. با معماری واقعی تطبیق بده؛ hardcode اختصاصی یا framework جدید غیرضروری نساز. State priority/guards/transitions، interrupts، loop، per-frame duration، speed، phase، direction changes، events، input buffering، recovery، physics sync، layer sync و fallback. لایه‌های body/wings/cape/companion/equipment/FX مستقل در صورت امکان؛ جلوگیری از state explosion. Fallback فقط همان شخصیت و قابلیت تاییدشده؛ V15 برای migration.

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

وضعیت هر مرحله NOT_STARTED, IN_PROGRESS, GENERATED, IMPLEMENTED, TESTED, BLOCKED, ACCEPTED, N/A (با دلیل). ثبت scope، input/output hashes، evidence paths، tests، blockers، dependency و commit. در صورت محدودیت ابزار/زمان، progress واقعی و next action ثبت شود؛ ادعای ادامه در پس‌زمینه نکن. ابزارهای CLI پیشنهادی با معماری واقعی: character:create/rebuild/build/validate/audit/preview/benchmark/compare/migrate-v15/release-check؛ امکان اجرای یک شخصیت/pack یا roster. تکرار build با منابع ثابت باید قابل بازسازی باشد.

## 33. PREVIEW STUDIO

Development-only: انتخاب character/version/pack/state/direction، side-by-side before/after، playback/pause/frame-step/speed/loop/timeline، FPS/duration، overlays pivot/body root/foot contact/body & visual bounds/hitbox/hurtbox/pushbox/anchors، wing/cape/companion layers، FX toggle، light/dark/alpha، six quality comparison و QA errors. GIF/APNG/WebM یا preview معتبر از فریم واقعی. آخرین فریم به نخستین و انتقال بین stateها بررسی شود. پیش‌نمایش جایگزین اجرای بازی نیست.

## 34. ALL-GAME INTEGRATION

Open World, Dino Run, After Hours, Cafe Rush, Cafe Critters, Coffee Crash, Cafe Drift, Demian Party, Fighting, Platformer صرفاً فهرست اولیه‌اند؛ وجود واقعی را از registry بررسی کن. برای هر بازی presentation mode، required states/directions/portraits/atlas، input، physics، collision، budget، offline support، integration status و test evidence. بازی portrait-only را بی‌دلیل بازنویسی نکن؛ portrait را معادل avatar animation اعلام نکن. انتخاب، load، restart، pause/resume، تعویض character و version، بازگشت lobby و حفظ امتیاز و save را در هر بازی مرتبط تست کن. برای عدم پشتیبانی مکانیک، status ASSET_READY یا N/A؛ هیچ حالت مورد نیاز runtime بدون فریم معتبر باقی نماند.

## 35. GAMEPLAY FAIRNESS & PHYSICS

Speed, acceleration, gravity, jump height/duration, slide duration, collision size, obstacle clearance, scoring, recovery مطابق قوانین بازی. بدن بزرگ/کوچک، بال، شنل، مو، pet و accessories مزیت ناخواسته ایجاد نکنند. hitbox/hurtbox/pushbox مستقل از visual bounds، root motion فقط یک بار. مبارزه متفاوت فقط با balance policy و آزمون. replay ورودی یکسان برای شخصیت‌های دارای physics مشترک و مقایسه outcome. هیچ تغییر غیرمرتبط در قوانین بازی.

## 36. PERFORMANCE & MOBILE

هدف desktop/modern mobile 60 FPS، low-end stable 30 FPS، startup زیر 3s در شرایط آزمون مشخص؛ این‌ها target هستند نه نتایج. Lazy/on-demand load، scene preload، multi-page atlas، batching، streaming/eviction/disposal، cache/hash، reduced motion/low graphics. تمام packها و تمام شخصیت‌ها هم‌زمان load نشوند. بودجه download و decoded/GPU memory جدا؛ RGBA8 base estimate = width × height × 4 bytes، overhead/mipmaps/نسخه‌های همزمان جداگانه. max texture size و pixel ratio را بر اساس دستگاه بررسی کن. ثبت device/browser/network، cold/warm startup، download bytes، decoded memory، GPU estimate، peak memory، load time، average FPS، frame-time p50/p95/p99، dropped frames، switch latency. تست چند بار، baseline و نتیجه واقعی. بدون benchmark ادعای بهبود نکن.

## 37. PWA & CROSS-PLATFORM

Service worker، cache version/hash، migration، offline selection/play، missing cache recovery و previous cache compatibility. Chromium/Firefox/Safari، Windows/macOS/Linux، Android browser/PWA، iPhone Safari/PWA، tablet و low-end mobile؛ keyboard/touch/mouse/virtual controls/gamepad در صورت پشتیبانی. سناریو cold/warm، update از V15، قطع شبکه و reconnect. Browser emulation از physical device test متمایز. اگر دسترسی دستگاه واقعی نیست، NOT_TESTED/BLOCKED؛ انتشار فعال منتظر release gate.

## 38. ARTISTIC & TECHNICAL QA

Identity: face, eyes, hair, clothes, skin, accessories, proportions, recognition, palette. Anatomy: limb count, hands/feet, joints, balance, weight transfer, deformation. Animation: order, unique frames, continuity, foot sliding, pivot/scale/center drift, jitter, directions, transitions, jump/landing/slide, combat timing, secondary motion, occlusion. Asset: alpha, edges, size, atlas bounds, refs, duplicates, bleeding, missing frames, hashes, manifest/schema/naming. Gameplay: selection, loading, all-game startup, state/direction, collision, input, score/fairness, offline/save.

baseline فعلی V2 را از مخزن بررسی کن: maxFootDriftRatio 0.035، maxAdjacentHeightChangeRatio 0.12، maxAdjacentCenterChangeRatio 0.12. واحد نسبت است نه ثانیه؛ V16 thresholds بر اساس نوع انیمیشن و baseline تاییدشده کالیبره شوند. Foot drift روی فاز تماس با زمین و سرعت واقعی، scale drift با landmarks و نه صرف bounding box محاسبه شود. اختلاف طبیعی pose باعث false positive نشود. تست خودکار + بازبینی انسانی/بصری + اجرا. هر خطا با frame ID و evidence و severity ثبت شود.

## 39. VISUAL REGRESSION

Original vs V15 vs V16، side-by-side هشت جهت، run/jump/slide/combat، portrait و scale، frame-step و playback. تغییر ناخواسته صورت، مو، لباس، اندازه، شکست حرکت، افت Dino Run، اختلال slide/jump، hitbox mismatch، حذف registry، خرابی offline، memory regression و اثر بر دیگر شخصیت‌ها critical هستند. snapshot deterministic، محیط و viewport مشخص؛ tolerance فقط برای اختلاف موجه. تست V15 و سایر شخصیت‌ها حتی در بازطراحی یک نفر. V16 با نقص بحرانی فعال نشود.

## 40. NEGATIVE PROMPT — ABSOLUTE RESTRICTIONS

No wrong identity, face/eyes/skin/hair/hair length/outfit/sleeve/shoes/accessories mutation, no unauthorized wings/cape/companion, no extra/missing limbs or malformed anatomy, hands/feet or ghost limbs, no random scale/head/body changes, no unwanted perspective/lighting/palette/pixel density drift, blur/JPEG artifacts, bad interpolation, duplicate padding, broken loops, foot sliding/pivot drift/jitter/floating or ground penetration, clipping/overlap/merged cells, backgrounds/checkerboard/text/watermarks/baked FX, broken alpha/atlas coordinates, invented metadata/QA/benchmarks/commit/production claims. Preserve identity at every stage.

## 41. CI & QUALITY GATES

Registry/identity/capability/schema/asset integrity، missing frames، atlas bounds، alpha، coverage، duplicate audit، scale/pivot، V15 compatibility، unit/integration/browser/gameplay/visual regression/performance budget/build/PWA/offline checks. Gate failure blocks activation. هیچ تست معتبر حذف یا معیار به‌صورت غیرموجه ضعیف نشود؛ mock به‌عنوان evidence واقعی ممنوع. CI واقعی را با SHA دقیق بررسی کن؛ no checks reported ≠ pass. تغییر docs به معنای ساخت سیستم نیست.

## 42. SAFE V15 → V16 MIGRATION

Legacy assets، ID، selection/save/profile/score، بازی و cache حفظ شود. version resolver/feature flag per-character/per-game؛ V16 جدا و reversible، fallback به نسخه معتبر همان شخصیت. مراحل pilot → Ersel/Darya baselines → wing/cape/companion samples → migration roster. هیچ hard reset/force push، حذف معتبر یا تغییر غیرضروری DB/.env/deploy infra. برای کاراکتر جدید که V15 ندارد rollback یعنی عدم فعال‌سازی entry جدید یا بازگشت به baseline registry. دارایی incomplete می‌تواند در working branch یا پشت flag خاموش بماند.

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

Missing required frames/references/invalid regions/manifest errors/critical artistic, animation, gameplay defects/unauthorized identity or scale changes/known critical regressions = 0. Required coverage/schema/CI = 100%. True alpha valid؛ selection، required games، V15 compatibility (or justified N/A)، artistic/runtime reviews، required physical devices و performance passed. تعریف required از coverage matrix قبل از تولید. هر gate دارای test command، evidence، SHA، تاریخ و status. شکست یا آزمون انجام‌نشده = no production activation.

## 45. PRESENTATION BOARD

DEMIAN CHARACTER SYSTEM V16 ULTIMATE؛ نام FA/EN، portrait تمام‌قد، palette، 8-direction turnaround، world/runner/combat/platformer/social/special و wing/cape/companion نمونه در صورت نیاز، version و capabilities. Deep navy، purple/magenta، golden pixel typography، retro arcade. خوانا و مستقل از atlases. بدون QA 95/100، gates passed یا commit approved ساختگی.

## 46. REQUIRED FINAL DELIVERABLES

65 دسته خروجی؛ فقط موارد مرتبط تولید شوند و برای بقیه N/A مستند:

01 Original Reference Archive; 02 Identity Contract; 03 High-resolution Master Portrait; 04 Face Reference; 05 Hair Reference; 06 Clothing Reference; 07 Palette; 08 Eight-direction Identity Sheet; 09 Idle Pack; 10 Walk Pack; 11 Run Pack; 12 Sprint Pack; 13 Jump Pack; 14 Landing Pack; 15 Crouch; 16 Crawl; 17 Slide; 18 Dash/Dodge; 19 Open World; 20 Dino Run; 21 Fighting; 22 Platformer; 23 Game-specific; 24 Wings; 25 Cape; 26 Companion; 27 Accessories; 28 Equipment; 29 Social Emote; 30 Cafe Interaction; 31 UI Portrait; 32 Character Card; 33 Independent FX; 34 Audio Event Metadata; 35 Individual Transparent Master Frames; 36 Source Sheets; 37 Runtime Atlases; 38 Desktop; 39 Mobile; 40 Compact; 41 Runtime; 42 Lite; 43 Detail; 44 Capability Manifest; 45 Animation Manifest; 46 Motion Profile; 47 Combat Frame Data; 48 Collision Profile; 49 Attachment Profile; 50 Asset Integrity Manifest; 51 Game Compatibility Matrix; 52 Animated Previews; 53 Before/After; 54 Artistic QA; 55 Animation QA; 56 Technical QA; 57 Gameplay QA; 58 Performance Benchmark; 59 PWA Acceptance; 60 Device Acceptance; 61 Regression Report; 62 Presentation Board; 63 Production Readiness; 64 Commit Evidence; 65 CI Evidence.

برای هر خروجی path، hash، status و evidence ثبت کن. خروجی تولیدنشده Pending/Blocked، نه Delivered.

## 47. DOCUMENTATION

در docs: identity/reference/design decisions، coverage، motion، game compatibility، capabilities، directory/atlas/naming، contracts/physics، budgets، provenance، known issues، tests، score/status، migration/rollback. FA RTL و EN LTR؛ توضیح معماری در docs، بدون کامنت غیرضروری در کد. roadmap 30 فازی DCS16-01 تا DCS16-30 (audit، contracts، identity/scale، state machine، pipeline، world، runner، fighting، frame data، platformer، wings، cape، companion، accessories، emotes، variants، preview، QA، CI، Helia pilot، Ersel، Darya، winged reference، cape reference، roster migration، optimization، physical QA، regression، docs، release) با وضعیت و SHA واقعی ثبت شود.

## 48. GITHUB COMMIT & MAIN INTEGRATION

main/SHA مبنا، branch کاری، حفظ legacy، تولید و validation، registry، all-game integration، build/tests/artistic QA/regression، commit، CI SHA-specific، ادغام طبق branch rules و re-fetch main. اگر دسترسی یا approval/check نیست PR ایجاد کن و وضعیت را دقیق اعلام کن. هیچ force push/hard reset؛ هیچ secret یا تصویر مرجع خصوصی را منتشر نکن. فقط scope شخصیت درخواستی؛ refactor مشترک ضروری با تست کل roster. Commit titles:

- feat(characters): introduce [slug] with DCS V16 Ultimate animation packs
- feat(characters): redesign [slug] using DCS V16 Ultimate
- fix(characters): resolve [slug] V16 animation and identity defects
- test(characters): enforce [slug] V16 production quality gates

## 49. FINAL EXECUTION REPORT

فارسی، با نام/slug/operation/version/base SHA، identity/capabilities، packs، target/generated/valid/remaining per state و direction، تعداد state/logical/unique/authored/AI/mirrored/interpolated/shared/hold frames، atlas count و sizes/memory/variants، وضعیت هر بازی، artistic/animation/technical/gameplay/performance/PWA/physical device/regression tests، score و gates، solved/remaining/blockers، changed files، commit/PR/CI/main verification، production readiness و next step. GENERATED ≠ VALIDATED ≠ INTEGRATED ≠ ACCEPTED. برای هر ادعا evidence و لینک واقعی. هیچ تست یا نتیجه ساختگی.

## 50. FINAL MASTER EXECUTION COMMAND

اکنون فقط بر اساس نام و تصویر پیوست، شخصیت را ایجاد یا بازطراحی کن. اول discovery/identity lock/master/turnaround؛ سپس همه packهای مرتبط، اولویت Open World و Dino Run و Fighting و Platformer، تمام بازی‌های واقعی و optional wings/cape/pet/equipment، social/UI/FX؛ سپس استخراج فریم شفاف، atlas/metadata/six variants، QA/preview، integration، regression/performance/PWA/device checks، اصلاح نقص و commit/merge پس از gate. کیفیت را قربانی تعداد فریم نکن. اگر فقط image generation داری، خروجی هنری واقعی و status فنی pending بده. اگر ابزار توسعه داری، از آن استفاده کن. اگر محدودیت وجود دارد checkpoint و blocker واقعی ثبت کن. هدف: the most complete, visually refined, identity-locked, modular, high-resolution, game-ready, cross-platform production-grade 2D pixel-art character possible for Demian.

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

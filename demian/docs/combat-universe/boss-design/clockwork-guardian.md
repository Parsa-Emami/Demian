# Clockwork Guardian

ماشین کوکی در کارگاه برشته‌کاری دمیان، با پوستهٔ لعابی تیره، رنگ مسی، صفحهٔ ساعت و شال قرمز طراحی شده است. در آغاز، به سمت بازیکن می‌آید. وقتی فشار بالا می‌رود، گرم‌کن دیگ روشن می‌شود و در مرحلهٔ آخر تنظیم‌گر از فاصله پرتابه می‌فرستد.

| الگو | مرحله | Startup پایه | فعال | بازیابی | پاسخ |
| --- | --- | ---: | ---: | ---: | --- |
| Escapement | ۱–۳ | ۲۷ تیک | ۵ | ۳۴ | گارد، دفع، خارج شدن از محدوده |
| Boiler Slam | ۱–۳ | ۳۸ | ۸ | ۴۲ | رد شدن از نوار کوتاه با پرش، جاخالی زمان‌بندی‌شده یا فاصله |
| Ratchet | ۲–۳ | ۳۱ | ۶ | ۳۵ | دفع، گارد یا حرکت خارج از مسیر جهت‌دار |
| Governor | ۳ | ۳۶ | ۵ | ۴۰ | پرش، جاخالی، گارد یا دفع پرتابه |

الگو از مرحله، فاصله، زمان بازیابی و زمان انتظار هر حمله انتخاب می‌شود. در صورت وجود گزینهٔ معتبر، حملهٔ قبلی جایش را به گزینه‌ای دیگر می‌دهد. RNG فقط برای انتخاب وزن‌دار میان گزینه‌های معتبر مصرف می‌شود. جهت خطر در شروع تثبیت می‌شود. تغییر مرحله در ۶۹٪ و ۳۴٪ جان اتفاق می‌افتد. فشار دفاعی کامل ۸۳ تیک فرصت تنبیه ایجاد می‌کند. در سختی آسان زمان نشانه ۱۰ تیک بیشتر و آسیب ۲۸٪ کمتر است. در سختی حرفه‌ای زمان نشانه سه تیک کمتر و آسیب ۲۵٪ بیشتر است.

میدان کف افقی با حاشیهٔ برخورد ثابت دارد. برای حملهٔ دارای گارد، خط‌چین بلند و برای کوبش زمینی خط‌چین کوتاه و علامت پرش نمایش داده می‌شود. نام الگو و راه دفاع در HUD اعلام می‌شوند. بازیکن می‌تواند صدا و حرکت تزئینی را از تنظیمات مشترک کاهش دهد.

نسخهٔ تمرینی V2 برای هر جهت ۱۶ ژست برگرفته از شیت مستقل دارد. جهت خطر و کلیپ از یک جهت ثابت در شبیه‌سازی استفاده می‌کنند. تماس حمله از نخستین تیک فعال دیده می‌شود. بالا آوردن مشت برای کوبش، آماده‌سازی حرکت جهشی و آماده‌سازی پرتابه سه سیلوئت متفاوت‌اند. روشن‌شدن باس در فرصت آغاز موجود اتفاق می‌افتد. خاموشی بعد از پایان شبیه‌سازی اجرا می‌شود و تیک‌های اضافه در بازپخش ثبت نمی‌شوند. [معیارهای پذیرش](../acceptance/DCU-17-CLOCKWORK-GUARDIAN.md)

| دارایی | نقش | منشأ |
| --- | --- | --- |
| `sources/combat/clockwork-guardian-{left,right}-v2.webp` | دو شیت ۴×۴ با آلفا، بازطراحی جهت‌دار با مرجع V1 | تولید تصویری اختصاصی و تنظیم گاتر ردیف‌ها |
| `guardian-{left,right}-v2.webp` و JSON همراه | دو اطلس ۶۲۴×۴۵۶ با تکیه‌گاه ثابت و هش منبع و اجرا | برش و بسته‌بندی به کمک `tools/combat/pack_guardian_v2.py` |
| `foundry-v1.webp` | پس‌زمینه ۱۱۵۲×۷۶۸ با مسیر نبرد خوانا | تصویرسازی اختصاصی کارگاه دمیان |
| `GuardianAudio.js` | سه عبارت موسیقی هشت‌ضربی، نشانهٔ اختصاصی چهار حمله و صداهای برخورد و گذار | نت‌ها و ترکیب نوسان‌سازهای Web Audio در مخزن، بدون نمونهٔ صوتی بیرونی |

شخصیت و کارگاه بر اساس brief «1920s precision brass espresso instruments» و «underground coffee-roaster workshop after midnight» ساخته شدند. تصاویر از بازی‌های مرجع برداشت نشده‌اند. هش‌ها در manifest موجودند. تیم باید حق انتشار نهایی و تأیید دارایی دقیق را هنگام Stage-to-Production ثبت کند.

## Briefs used for the candidate artwork

### Guardian sprite source

Create an original transparent pixel-art character sprite sheet for the browser game Demian. A squat humanoid clockwork café guardian, inspired only by 1920s precision brass espresso instruments: enamel midnight-teal body, warm copper edges, circular clocklike single aqua eye, tiny crimson woven scarf, dark metal articulated limbs, large left gauntlet and slim winding key built into its back. Original design with no recognizable existing game design. 3 by 3 completely separate sprites in exactly nine equal grid cells, row-major. Each cell has the same camera, body scale and floor pivot (horizontal center, feet near bottom). Each fully visible character occupies about 65% of its cell and faces left in a 3/4 side view. Row 1: alert relaxed idle, deliberate backswing with gauntlet tucked, strong low punching impact extended left. Row 2: shielded recovery kneel, windup with both fists overhead, low wide ground slam with one fist down. Row 3: forward lunging pose, recoil with staggered feet, deactivated folded sitting pose. Draw real different limb poses. High-end 16-bit pixel art, crisp shape clusters, authentic low-res pixel-grid aesthetic, no painterly gradients. Each cell has ample genuine transparent gutters. No shadows outside the body, no effects, no text, no marks, no grids, no border, no UI. True alpha background, no checkerboard render.

### Foundry background

Original cinematic 16-bit pixel-art playable 2D side-view arena background for Demian Boss Arena, landscape 3:2, richly authored retro pixel clusters. A deserted underground coffee-roaster workshop after midnight, one large antique copper espresso boiler and an art-deco circular roaster door in far background center, dark teal tiles, dark wood, small amber light pools at far sides, subtle brass piping in the distance. Use cool charcoal navy and softened teal as dominant values with sparse muted amber. Squared eye-level side-on orthographic composition with an uninterrupted, unobstructed horizontal fight lane across the whole screen. The far wall recedes, middle and lower area are dark and visually quiet so small bright fighters and danger telegraphs read clearly. Horizontal ground edge at 78% of image height, wide dark foreground below. No foreground furniture, characters, UI, text, logo, or vignette along the fighting surface. Crisp intentional pixel-art silhouettes, tasteful warm industrial luxury, no replication of any existing game visual.

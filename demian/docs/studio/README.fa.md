# راهنمای ابزارهای توسعهٔ دمیان

[فهرست نسخه‌ها و مجوزها](../../../third_party/studio-skills/catalog.json) · [راهنمای انگلیسی](README.md) · [قواعد پروژه](../../../AGENTS.md)

برای هر کار، ابتدا [راهنمای انتخاب اسکیل](../../../.agents/skills/router/SKILL.md) را بخوان. سپس از ریشهٔ مخزن با Node.js 24، مسیر مناسب را پیدا کن. برای مثال، اگر پای هلیا هنگام دویدن از زمین جدا می‌شود، دستور اول دو راهنما را پیدا می‌کند. یکی برای بررسی تماس پا با زمین و دیگری برای کنترل فریم و محل تکیهٔ پا است.

```sh
node demian/tools/studio.mjs route "داینو ران"
node demian/tools/studio.mjs show jolt-physics
node demian/tools/studio.mjs show pixelorama
node demian/tools/studio.mjs refs game-studios qa-plan
node demian/tools/studio.mjs role technical-artist
```

همان لحظهٔ حرکت را قبل و بعد از تغییر مقایسه کن. فاصلهٔ کف پای تکیه‌گاه تا زمین، وضعیت برخورد و شمارهٔ فریم را ثبت کن. در زمان پرش واقعی باید فاصلهٔ پا با زمین حفظ شود. برای شخصیت‌ها، شیت خود شخصیت، [روند تأییدشدهٔ هلیا](../character-standards/SHEET-TO-GAME.fa.md) و قواعد دوبعدی کاسپین را رعایت کن.

## بیست راهنمای محلی

| راهنمای دمیان | کاربرد | مخزن اصلی |
| --- | --- | --- |
| [Claude Code Game Studios](../../../.agents/skills/demian-game-studios/SKILL.md) | برنامه‌ریزی، نقش‌ها و آزمون پذیرش | [Donchitos/Claude-Code-Game-Studios](https://github.com/Donchitos/Claude-Code-Game-Studios/tree/abc0de79d6ceb0b5d7aa693945849b3937afbe6a) |
| [Unity MCP](../../../.agents/skills/demian-unity-mcp/SKILL.md) | مقایسهٔ چیدمان دوبعدی در محیط آزمایشی Unity | [CoplayDev/unity-mcp](https://github.com/CoplayDev/unity-mcp/tree/504ac098d1e97062a31e7a8c30707e83c7e7722c) |
| [Blender MCP](../../../.agents/skills/demian-blender-mcp/SKILL.md) | مطالعهٔ نور و خروجی تخت اشیای کافه | [ahujasid/mcp-for-blender](https://github.com/ahujasid/mcp-for-blender/tree/ed60f22a78d1a30e57178622092dcb6bda0fa9e6) |
| [Godogen](../../../.agents/skills/demian-godogen/SKILL.md) | نمونه‌سازی در مرورگر و تعریف مشخصات دارایی | [htdt/godogen](https://github.com/htdt/godogen/tree/07eaa1d11e82dc15bfdee1fcda994ec09cb6d965) |
| [Three.js](../../../.agents/skills/demian-threejs/SKILL.md) | بررسی تبدیل مختصات و نمایشگر اختیاری | [mrdoob/three.js](https://github.com/mrdoob/three.js/tree/2431a09f46f34c560bc8e44b33be0e567723d5b9) |
| [Babylon.js](../../../.agents/skills/demian-babylonjs/SKILL.md) | مقایسهٔ دوربین و مصرف منابع | [BabylonJS/Babylon.js](https://github.com/BabylonJS/Babylon.js/tree/9c68cdcf90a541f075568239a559a309b9b48d01) |
| [Phaser](../../../.agents/skills/demian-phaser/SKILL.md) | بررسی زمان‌بندی حرکت و ورودی | [phaserjs/phaser](https://github.com/phaserjs/phaser/tree/f23171b8caf432b53c2600fe4bfdb40a608ea08e) |
| [Godot](../../../.agents/skills/demian-godot/SKILL.md) | مقایسهٔ بازپخش و کنترل دوبعدی | [godotengine/godot](https://github.com/godotengine/godot/tree/1d0a6fe97e8e19781f4915dafa6f745f795ce73e) |
| [TRELLIS.2](../../../.agents/skills/demian-trellis-2/SKILL.md) | مرجع شکل اشیای محیط برای طراحی تخت | [microsoft/TRELLIS.2](https://github.com/microsoft/TRELLIS.2/tree/75fbf0183001ed9876c8dbb35de6b68552ee08bd) |
| [Terrain3D](../../../.agents/skills/demian-terrain3d/SKILL.md) | لایه‌بندی پس‌زمینه و مسیرهای قابل عبور | [TokisanGames/Terrain3D](https://github.com/TokisanGames/Terrain3D/tree/ea9067bfcecf8f91d2db0cf96697b4ff7010f5a7) |
| [Material Maker](../../../.agents/skills/demian-material-maker/SKILL.md) | بافت تکرارشوندهٔ سطوح کافه | [RodZill4/material-maker](https://github.com/RodZill4/material-maker/tree/bc8ed144edba4229d50913ad485664b7bc40b6af) |
| [Blockbench](../../../.agents/skills/demian-blockbench/SKILL.md) | طراحی اولیهٔ اشیا و ترتیب نمایش | [JannisX11/blockbench](https://github.com/JannisX11/blockbench/tree/a9603c8f144de07ef2fad03102fe0ef648ff014e) |
| [Jolt Physics](../../../.agents/skills/demian-jolt-physics/SKILL.md) | بررسی تماس پا و ثبات برخورد | [jrouwe/JoltPhysics](https://github.com/jrouwe/JoltPhysics/tree/cc409727f3f4c35dc44be4d7874ff130c59966e1) |
| [Rapier](../../../.agents/skills/demian-rapier/SKILL.md) | برخورد سریع و بازپخش قطعی | [dimforge/rapier](https://github.com/dimforge/rapier/tree/475caa3ff4646fd9a796b67d14116256f4962bc7) |
| [Effekseer](../../../.agents/skills/demian-effekseer/SKILL.md) | افکت ضربه، فرود و هشدار باس | [effekseer/Effekseer](https://github.com/effekseer/Effekseer/tree/b5700082b49bc5f919610880dafddc90211a9a4e) |
| [Recast Navigation](../../../.agents/skills/demian-recast/SKILL.md) | مسیریابی و عبور از کنار موانع | [recastnavigation/recastnavigation](https://github.com/recastnavigation/recastnavigation/tree/9f4ce64458dfae86e1239c525ddc219c4e9e06f1) |
| [ComfyUI](../../../.agents/skills/demian-comfyui/SKILL.md) | بررسی طرح دوبعدی با مرجع و تنظیمات ثابت | [Comfy-Org/ComfyUI](https://github.com/Comfy-Org/ComfyUI/tree/42fcf290e59d10fc02f0ffeda9a2be8232402b88) |
| [Pixelorama](../../../.agents/skills/demian-pixelorama/SKILL.md) | فریم، اسپرایت، جهت حرکت و تکیه‌گاه پا | [Orama-Interactive/Pixelorama](https://github.com/Orama-Interactive/Pixelorama/tree/dbdb94eb7884ef635345c3211bc5bc7e3e9c0e6c) |
| [ACE-Step 1.5](../../../.agents/skills/demian-ace-step/SKILL.md) | بررسی حلقهٔ موسیقی اصیل با انتخاب صریح مدل | [ACE-Music/ACE-Step-1.5](https://github.com/ACE-Music/ACE-Step-1.5/tree/2e59c9d00d62c86ddb3d3b779203a20663f001f7) |
| [Chatterbox](../../../.agents/skills/demian-chatterbox/SKILL.md) | دیالوگ، زیرنویس و زمان پخش صدا | [resemble-ai/chatterbox](https://github.com/resemble-ai/chatterbox/tree/cc812d31d4a9b05452a1b906b086f5417a4cbd4a) |

## چه چیزی داخل مخزن است؟

۲۰ اسکیل مخصوص دمیان در کنار ۷۷ اسکیل قبلی و اسکیل کاسپین قرار گرفته‌اند. هر راهنما به فایل اصلی کار و تست رگرسیون مربوط وصل است. در پوشهٔ [مرجع](../../../third_party/studio-skills) متن ۱۲۶ اسکیل از شش مخزن و شرح ۴۹ نقش تخصصی نگهداری می‌شود. از این نقش‌ها برای بازبینی کار استفاده کن. دستورهای خارجی، سرورهای MCP، عامل‌ها و مدل‌ها خودکار اجرا نمی‌شوند.

برای دیدن فهرست کامل، انتخاب بر اساس فارسی یا انگلیسی و بررسی صحت فایل‌ها، این دستورها بدون اینترنت کار می‌کنند.

```sh
node demian/tools/studio.mjs list
node demian/tools/studio.mjs route هلیا
node demian/tools/studio.mjs route "جهان باز"
node demian/tools/studio.mjs route "Boss Arena"
node demian/tools/studio.mjs refs game-studios
node demian/tools/studio.mjs role
npm --prefix demian run validate:skills
node --test demian/tests/js/tooling/StudioSkills.test.js
```

فقط برای بررسی سورس اصلی، دستور اختیاری `node demian/tools/studio.mjs fetch pixelorama` نسخهٔ مشخص‌شده را در یک مخزن موقت و جداگانهٔ Git دریافت می‌کند. این دستور به شبکه و فضای دیسک نیاز دارد و مسیر را چاپ می‌کند. برای مشاهدهٔ محتوا از `git -C "<path>" ls-tree HEAD` استفاده کن. ابزار، موتور یا مدل روی دستگاه نصب نمی‌شود.

بازی با همان معماری دوبعدی اجرا می‌شود. ابزارهای مقایسه‌ای را خارج از نسخهٔ قابل بازی نگه دار. قبل از استفادهٔ نهایی از خروجی‌ها، مجوز هر مدل، صدا و دارایی را جدا بررسی کن. در گزارش هر تغییر، نام راهنمای استفاده‌شده، تست‌های اجراشده و مواردی را که در محیط واقعی بررسی نشده‌اند، مشخص کن.

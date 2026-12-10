# حنانه در دمیان

حنانه با شناسهٔ `hannaneh` و نام `HANNANEH / حنانه` بلافاصله بعد از مهنا در فهرست Practice قرار دارد. بستهٔ V16.7 از [پیاده‌سازی قبلی حنانه](https://github.com/Parsa-Emami/Demian/pull/166) بازیابی شد. موهای موج‌دار تیره با دو دسته‌موی روشن، یقه‌اسکی زغالی، شلوار تیره و بوت‌های بنددار با [شیت ارسالی برای این بازبینی](../../../sources/hannaneh-v167/review-reference.webp) تطبیق داده شدند. [چیدمان منبع](../../../sources/hannaneh-v167/layout.json) منشأ و هش شیت‌های ساخت V16.7 را ثبت می‌کند. هش SHA-256 تصویر ارسالی برای این بازبینی `aea84446d9519426ed75b2112c9fdbd15eff93c62c622e406e56d4670ba543a6` است.

| مسیر | پوشش |
| --- | --- |
| انتخاب شخصیت | پرترهٔ کارت، نمای تمام‌قد، نام فارسی و لاتین و حفظ انتخاب بعد از بارگذاری مجدد |
| Open World، After Hours و Café Rush | حرکت هشت‌جهته با ژست‌های حنانه و تکیه‌گاه ثابت پا طبق قرارداد مشترک |
| Dino Run | اطلس جانبی دوطرفه، دویدن و اسپرینت ۳۲فریمی، پرش، اسلاید و پشتیبانی از بستهٔ آفلاین |
| Café Critters، Coffee Crash و Café Drift | پرترهٔ حنانه در نوار بازی |

[مهر ساختاری V16.7](../../character-standards/acceptance/hannaneh.json) شش پروفایل جهان بازی و پروفایل Runner را به منبع هنری متصل می‌کند. خروجی استاتیک Practice پرتره‌ها و اطلس‌ها را همراه نسخهٔ PWA منتشر می‌کند. پذیرش تولیدی و رقابتی در قرارداد کاراکتر به‌صورت جداگانه ثبت می‌شود.

```sh
python3 tools/build_hannaneh_v16.py --rebuild-verify
npm run build:static -- --helia-v16-6-preview
DEMIAN_QA_SITE=_site node tools/check_hannaneh_v16.mjs
```

/** Step 32: generate portable, accessible, Persian legal information pages. */
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const policy = JSON.parse(readFileSync(new URL('../resources/legal/policy.json', import.meta.url), 'utf8'));
const escape = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');

export function buildLegalPages(out) {
    const approved = policy.status === 'approved' && process.env.DEMIAN_LEGAL_PUBLICATION_APPROVED === 'true';
    // Never silently ship an "approved" policy without the identity of the
    // real operator and a working privacy contact. Source review is mandatory.
    if (process.env.DEMIAN_LEGAL_PUBLICATION_APPROVED === 'true' && !approved) {
        throw new Error('Legal publication requires reviewed policy status and independent operator sign-off.');
    }
    const title = 'دمیان — ';
    const draft = '<aside class="notice" role="note"><strong>پیش‌نویس در انتظار بررسی حقوقی و تأیید متولی کافه.</strong> ' +
        'این متن پیش از آغاز مسابقه با جوایز واقعی، همراه با نام متولی، راه تماس و شرایط نهایی بازبینی می‌شود.</aside>';
    const nav = '<nav aria-label="صفحات حقوقی"><a href="../">بازی دمیان</a>' +
        '<a href="../privacy/">حریم خصوصی</a><a href="../terms/">شرایط استفاده</a>' +
        '<a href="../competition-rules/">قوانین رقابت</a></nav>';
    const ornament = `<svg aria-hidden="true" focusable="false" viewBox="0 0 240 48" width="240" height="48" fill="none" stroke="currentColor">
        <path d="M2 24h82q12 0 21-9M238 24h-82q-12 0-21-9M30 29h55q12 0 20 6M210 29h-55q-12 0-20 6"/>
        <circle cx="120" cy="24" r="18"/><path d="M120 1 126 18 143 24 126 30 120 47 114 30 97 24 114 18Z"/>
        <path fill="currentColor" d="m120 12 3 9 9 3-9 3-3 9-3-9-9-3 9-3zM68 24l5-3 5 3-5 3zM162 24l5-3 5 3-5 3z"/>
    </svg>`;
    const css = `
        * { box-sizing: border-box }
        html { color-scheme: dark; background: #10131d }
        body {
            margin: 0;
            min-height: 100vh;
            padding: max(18px, env(safe-area-inset-top)) max(12px, env(safe-area-inset-right))
                max(40px, env(safe-area-inset-bottom)) max(12px, env(safe-area-inset-left));
            background: radial-gradient(ellipse at 80% 0, #174047, transparent 57%),
                radial-gradient(ellipse at 0 100%, #382128, transparent 55%), #10131d;
            color: #efe7d8;
            font: 400 1rem/2.05 Vazirmatn, Tahoma, "Segoe UI", system-ui, sans-serif;
            overflow-wrap: anywhere;
        }
        nav, main { margin-inline: auto; max-width: 49rem }
        nav {
            display: grid;
            grid-template-columns: repeat(4, minmax(0, 1fr));
            align-items: stretch;
            margin-bottom: 16px;
            gap: 8px;
        }
        a { color: #a5e7dc; text-underline-offset: .3em }
        a:focus-visible { outline: 3px solid #96f4e5; outline-offset: 3px }
        nav a, footer a {
            display: grid;
            place-items: center;
            text-align: center;
            min-height: 46px;
            color: #ffeac2;
            border: 1px solid #dab47485;
            background: #10131dc4;
            text-decoration: none;
            font-weight: 700;
            border-radius: 11px 3px;
        }
        nav a[aria-current], footer a {
            color: #191921;
            border-color: #ffe9b9;
            background: linear-gradient(120deg, #d9a766, #f6da9f 46%, #d7a76e);
            box-shadow: inset 0 0 0 2px #e9be80, inset 0 0 0 3px #74523085;
        }
        main {
            padding: clamp(20px, 5vw, 46px);
            border: 1px solid #dab474c7;
            border-radius: 24px 5px;
            background: radial-gradient(ellipse at top, #2044499c, transparent 20rem), #10131dee;
            box-shadow: inset 0 0 0 5px #10131d, inset 0 0 0 6px #dab4744a, 0 16px 36px #0308105c;
        }
        svg { display: block; max-width: 80%; margin-inline: auto; color: #dab474 }
        h1 {
            margin: 10px 0 24px;
            text-align: center;
            line-height: 1.6;
            font-size: clamp(1.45rem, 4.4vw, 2.25rem);
            color: #fff2d7;
            text-wrap: balance;
        }
        .notice {
            padding: 12px 16px;
            background: #362529;
            border-inline-start: 3px solid #e28f73;
            color: #ffe1cb;
            border-radius: 4px;
            margin-bottom: 24px;
        }
        .notice strong { display: block; color: #ffca99 }
        footer { margin-top: 28px; border-top: 1px solid #dab47461; padding-top: 22px }
        footer a { width: min(100%, 14rem); margin-inline: auto }
        @media (hover: hover) { a:hover { text-decoration: underline } }
        @media (max-width: 36rem) { nav { grid-template-columns: repeat(2, minmax(0, 1fr)) } }
    `;
    const operator = approved ? '<p>متولی: ' + escape(policy.operator_name)
        + ' · تماس: <a href="mailto:' + escape(policy.privacy_contact_email) + '">'
        + escape(policy.privacy_contact_email) + '</a></p>' : '';
    const sections = {
        privacy: {
            heading: 'سیاست حریم خصوصی',
            html: '<p>برای حساب آنلاین، نام و یک راه ارتباطی ثبت می‌شود تا بتوانیم دربارهٔ حساب یا جایزه به شما اطلاع بدهیم. راه تماس در جدول امتیازات نمایش داده نمی‌شود.</p>' +
                '<p>رکوردهای رقابتی و سوابق استفاده از تخفیف نگهداری می‌شوند. برای مشاهده یا حذف اطلاعات حساب از بخش لیدربورد استفاده کنید.</p>' +
                '<p>اعلان مرورگر اختیاری است. پس از فعال‌کردن، نشانی و کلیدهای اشتراک این مرورگر به‌شکل رمزگذاری‌شده نگهداری می‌شود تا خبرهای بازی از سرویس اعلان مرورگر برسند. از تنظیمات دمیان یا تنظیمات مرورگر می‌توانید دریافت را خاموش کنید. حذف حساب اشتراک‌ها را حذف می‌کند.</p>' +
                '<p>اگر دعوت دوستتان را هنگام ثبت‌نام انتخاب کنید، ارتباط دعوت و شواهد لازم برای بررسی امتیاز ثبت می‌شود. امتیاز دعوت ارزش مالی ندارد.</p>' + operator,
        },
        terms: {
            heading: 'شرایط استفاده',
            html: '<p>برای رقابت با حساب خودتان وارد شوید. امتیاز فقط پس از بررسی بازی ثبت می‌شود. دست‌کاری امتیاز یا ساخت حساب‌های متعدد برای دریافت جایزه خلاف قوانین است.</p>' +
                '<p>کد بازیابی و کد تخفیف را فقط نزد خودتان نگه دارید. <a href="../privacy/">سیاست حریم خصوصی</a> و <a href="../competition-rules/">قوانین رقابت</a> را بخوانید.</p>',
        },
        'competition-rules': {
            heading: 'قوانین رقابت هفتگی و جوایز',
            html: '<p>هفتهٔ رقابت از شنبه ساعت ۰۰:۰۰ به وقت تهران آغاز می‌شود. نتیجه پس از پایان هفته و بررسی رکوردها اعلام می‌شود.</p>' +
                '<p>هر بازیکن در هر هفته حداکثر یک جایزه می‌گیرد، حتی اگر در چند بازی رتبهٔ بالا داشته باشد. کد تخفیف جایزه ۱۴ روز پس از اعلام نتیجه اعتبار دارد.</p>' +
                '<p>اگر کد تخفیف داری، آن را در «تخفیف‌های من» می‌بینی. برای استفاده، همان صفحه را به صندوق کافه نشان بده.</p>',
        },
    };
    for (const [slug, definition] of Object.entries(sections)) {
        const canonical = policy.pages[slug === 'competition-rules' ? 'competition' : slug];
        const html = '<!doctype html>\n<html lang="fa" dir="rtl"><head><meta charset="utf-8">' +
            '<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">' +
            (approved ? '' : '<meta name="robots" content="noindex,nofollow">') +
            '<meta name="referrer" content="strict-origin-when-cross-origin">' +
            '<link rel="canonical" href="' + escape(canonical) + '">' +
            '<title>' + title + escape(definition.heading) + '</title><style>' + css + '</style></head><body>' +
            nav.replace('href="../' + slug + '/"', 'href="../' + slug + '/" aria-current="page"') +
            '<main>' + ornament + '<h1>' + escape(definition.heading) + '</h1>' +
            (approved ? '' : draft) + definition.html +
            '<footer><a href="../">بازگشت به بازی</a></footer></main></body></html>\n';
        const directory = join(out, slug);
        mkdirSync(directory, { recursive: true });
        writeFileSync(join(directory, 'index.html'), html);
    }
    return { status: approved ? 'approved' : 'draft', version: policy.version, paths: Object.keys(sections) };
}

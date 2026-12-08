const defaults=Object.freeze({locale:'fa',timezone:'Asia/Tehran',revision:1,direction:'rtl'});
export function validateLocale(value){
    if(!value||Object.keys(value).sort().join(',')!=='direction,locale,revision,timezone'||
        !['fa','en'].includes(value.locale)||value.direction!==(value.locale==='fa'?'rtl':'ltr')||
        !Number.isSafeInteger(value.revision)||value.revision<1||typeof value.timezone!=='string'||
        !/^(?:UTC|[A-Za-z_]+(?:\/[A-Za-z0-9_+.-]+)+)$/.test(value.timezone)||value.timezone.length>64)throw Error('Invalid localization.');
    new Intl.DateTimeFormat('en',{timeZone:value.timezone});
    return Object.freeze({...value});
}
export function readLocale(document){
    try{
        const raw=document.querySelector('meta[name="demian-locale-profile"]')?.content;
        if(!raw||raw.length>512)return defaults;
        return validateLocale(JSON.parse(raw));
    }catch{return defaults;}
}
export function formatInstant(profile,value){
    const p=validateLocale(profile);
    if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3,6})?Z$/.test(value))throw Error('UTC instant required.');
    const d=new Date(value);
    if(!Number.isFinite(d.getTime())||d.toISOString().slice(0,19)!==value.slice(0,19))throw Error('Invalid UTC instant.');
    return new Intl.DateTimeFormat(p.locale==='fa'?'fa-IR':'en-GB',{timeZone:p.timezone,calendar:'gregory',dateStyle:'medium',timeStyle:'long'}).format(d);
}
export function formatNumber(profile,value){
    const p=validateLocale(profile);
    if(!Number.isSafeInteger(value))throw Error('Safe integer required.');
    return new Intl.NumberFormat(p.locale==='fa'?'fa-IR':'en-GB').format(value);
}
export function formatMinor(profile,value,currency,scale){
    const p=validateLocale(profile);
    if(!Number.isSafeInteger(value)||value<0||typeof currency!=='string'||!/^[A-Z]{3}$/.test(currency)||!Number.isInteger(scale)||scale<0||scale>4)throw Error('Invalid monetary display.');
    const factor=10n**BigInt(scale),minor=BigInt(value),whole=minor/factor,remainder=minor%factor;
    const formatter=new Intl.NumberFormat(p.locale==='fa'?'fa-IR':'en-GB',{style:'currency',currency,minimumFractionDigits:scale,maximumFractionDigits:scale});
    const digits=new Intl.NumberFormat(p.locale==='fa'?'fa-IR':'en-GB',{useGrouping:false,minimumIntegerDigits:Math.max(1,scale)}).format(remainder);
    return formatter.formatToParts(whole).map(part=>part.type==='fraction'?digits:part.value).join('');
}

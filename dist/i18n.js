'use strict';

const CityI18n = (() => {
  // Each language lives in its own file (i18n-en.js, i18n-zh.js, ...). The page loads them before
  // this file; under Node they are required here.
  const codes = ['en','zh','fr','es','ru','ar'];
  if (typeof module !== 'undefined') for (const code of codes) require('./i18n-'+code+'.js');
  const locales = Object.fromEntries(codes.map(code => [code, globalThis.CityLocales[code]]));
  const names = {en:'English',zh:'简体中文',fr:'Français',es:'Español',ru:'Русский',ar:'العربية'};
  function isolate(language, value) {
    const text=String(value ?? '');
    if(language!=='ar'||!text) return text;
    // Neutral and numeric values (such as 3 / 2 / 1) have a fixed LTR order.
    const rightToLeft=/^[^\p{L}]*\p{Script=Arabic}/u.test(text);
    return (rightToLeft?'\u2067':'\u2066')+text+'\u2069';
  }
  function format(template, values, transform=String) {
    return template.replace(/\{(\w+)\}/g, (_,name) => transform(values[name] ?? ''));
  }
  function message(language, key, values = {}) {
    return format(locales[language][key] ?? locales.en[key],values);
  }
  function display(language, key, values = {}) {
    return format(locales[language][key] ?? locales.en[key],values,value=>isolate(language,value));
  }
  return {locales,names,message,display,isolate};
})();
if (typeof module !== 'undefined') module.exports=CityI18n;

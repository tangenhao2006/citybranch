'use strict';

// Rewrite common local phrases into the engine's existing command grammar.
const CityLocaleInput = (() => {
  const places=typeof module==='undefined'?CityPlaceNames:require('./place-names.js');
  const words = {
    fr: ['zéro','un|une','deux','trois','quatre','cinq','six','sept','huit','neuf','dix','onze','douze'],
    es: ['cero','un|uno|una','dos','tres','cuatro','cinco','seis','siete','ocho','nueve','diez','once','doce'],
    ru: ['ноль','один|одна|одну','два|две','три','четыре','пять','шесть','семь','восемь','девять','десять','одиннадцать','двенадцать'],
    ar: ['صفر','واحد|واحدة','اثنان|اثنتان|اثنين|اثنتين','ثلاث|ثلاثة','أربع|أربعة','خمس|خمسة','ست|ستة','سبع|سبعة','ثمان|ثمانية','تسع|تسعة','عشر|عشرة']
  };
  const rules = {
    fr: [
      [/(?:la )?gare exhibition go (?:est )?fermée|(?:fermer|ferme) (?:la )?gare exhibition go/gu, 'subway closed'],
      [/(?:la )?gare exhibition go (?:est )?(?:ouverte|rouverte)|(?:rouvrir|rouvre) (?:la )?gare exhibition go/gu, 'subway open'],
      [/\b(\d{1,2})\s*h(?:eures?)?(?:\s*(\d{2}))?\b/gu, (_,h,m) => h+':'+(m || '00')],
      [/\b(?:ne pleut plus|ne pleut pas|sans pluie|la pluie (?:cesse|s’arrête)|ensoleillé\p{L}*|temps clair)(?!\p{L})/gu, 'clear skies'],
      [/\b(?:il pleut|pluie|pluvieux)\b/gu, 'rain'],
      [/(?:le )?métro (?:est |reste )?(?:fermé|hors service)|(?:ferme[zr]?|fermeture du) (?:le )?métro/gu, 'subway closed'],
      [/(?:le )?métro (?:est |reste )?(?:ouvert|rouvert)|(?:rouvr\p{L}*|réouvr\p{L}*|réouverture du|ouvre[zr]?) (?:le )?métro/gu, 'subway open'],
      [/\b(?:porte|sortie) (?:de l[’']\s*)?est\b/gu, 'east gate'],
      [/\b(?:porte|sortie) (?:du )?nord\b/gu, 'north gate'],
      [/\b(?:arrêt|pôle|station) central\p{L}*/gu, 'main station'],
      [/\b(?:ajout\p{L}*|envoi\p{L}*|envo[yi]\p{L}*)\b/gu, ';add'],
      [/\b(?:retir\p{L}*|supprim\p{L}*)\b/gu, ';remove'],
      [/\b(?:déplac\p{L}*|réaffect\p{L}*|affect\p{L}*|transfér\p{L}*)\b/gu, ';move'],
      [/\b(?:l[’'])?(\d+) d[’'](?:elles|eux)/gu, '$1 of them'],
      [/\bnavettes?\b/gu, 'buses'], [/\b(?:personnes|participants?)\b/gu, 'people'],
      [/\b(?:places?|sièges?)\b/gu, 'seats'], [/\b(?:festival|concert)\b/gu, 'festival']
    ],
    es: [
      [/(?:la )?estación exhibition go (?:está )?cerrada|(?:cierra|cerrar) (?:la )?estación exhibition go/gu, 'subway closed'],
      [/(?:la )?estación exhibition go (?:está )?abierta|(?:reabre|reabrir|abre) (?:la )?estación exhibition go/gu, 'subway open'],
      [/\b(?:no llueve|deja de llover|para de llover|sin lluvia|despejad\p{L}*|solead\p{L}*)\b/gu, 'clear skies'],
      [/\b(?:llueve|lluvia|lluvios\p{L}*)\b/gu, 'rain'],
      [/(?:el )?metro (?:está |sigue )?(?:cerrad\p{L}*|fuera de servicio)|(?:cierra|cerrar|cierre) (?:el )?metro/gu, 'subway closed'],
      [/(?:el )?metro (?:está |sigue )?(?:abiert\p{L}*|funcionando)|(?:reabr\p{L}*|abre|abrir|apertura del) (?:el )?metro/gu, 'subway open'],
      [/\b(?:puerta|salida) (?:del )?este\b/gu, 'east gate'],
      [/\b(?:puerta|salida) (?:del )?norte\b/gu, 'north gate'],
      [/\b(?:parada|estación) central\b/gu, 'main station'],
      [/\b(?:añad\p{L}*|agreg\p{L}*|env[ií]\p{L}*|sum\p{L}*)\b/gu, ';add'],
      [/\b(?:quit\p{L}*|retir\p{L}*|elimin\p{L}*)\b/gu, ';remove'],
      [/\b(?:muev\p{L}*|mov\p{L}*|reasign\p{L}*|asign\p{L}*|traslad\p{L}*)\b/gu, ';move'],
      [/\b(\d+) de ell[oa]s\b/gu, '$1 of them'],
      [/\b(?:autobús|autobuses|bus|buses|lanzaderas?)\b/gu, 'buses'],
      [/\b(?:personas|asistentes|espectadores)\b/gu, 'people'], [/\b(?:asientos?|plazas?)\b/gu, 'seats'],
      [/\b(?:festival|concierto)\b/gu, 'festival']
    ],
    ru: [
      [/станция exhibition go закрыта|закрой станцию exhibition go/gu, 'subway closed'],
      [/станция exhibition go открыта|открой станцию exhibition go/gu, 'subway open'],
      [/(\d{1,2})\s*(?:час(?:а|ов)?|ч\.?)(?!\p{L})(?:\s*(\d{1,2})\s*мин\p{L}*)?/gu, (_,h,m) => h+':'+(m || '00').padStart(2,'0')],
      [/дождь (?:прекратил\p{L}*|законч\p{L}*)|без дождя|солнечн\p{L}*|ясно/gu, 'clear skies'],
      [/дожд\p{L}*/gu, 'rain'],
      [/метро (?:временно )?(?:закры\p{L}*|не работает)|закр\p{L}* метро/gu, 'subway closed'],
      [/метро (?:откр\p{L}*|работает)|откр\p{L}* метро/gu, 'subway open'],
      [/восточн\p{L}* (?:ворот\p{L}*|выход\p{L}*)/gu, 'east gate'],
      [/северн\p{L}* (?:ворот\p{L}*|выход\p{L}*)/gu, 'north gate'],
      [/центральн\p{L}* останов\p{L}*/gu, 'main station'],
      [/(?<!\p{L})(?:добав\p{L}*|увелич\p{L}*)(?!\p{L})/gu, ';add'],
      [/(?<!\p{L})(?:убер\p{L}*|убра\p{L}*|сним\p{L}*|сократ\p{L}*)(?!\p{L})/gu, ';remove'],
      [/(?<!\p{L})(?:направ\p{L}*|перенаправ\p{L}*|перевед\p{L}*|перевес\p{L}*|переназнач\p{L}*|отправ\p{L}*)(?!\p{L})/gu, ';move'],
      [/(\d+) из них/gu, '$1 of them'],
      [/автобус\p{L}*/gu, 'buses'], [/(?:человек|посетител|зрител)\p{L}*/gu, 'people'],
      [/мест\p{L}*/gu, 'seats'], [/фестивал\p{L}*|концерт\p{L}*/gu, 'festival']
    ],
    ar: [
      [/محطة exhibition go مغلقة|أغلق محطة exhibition go/gu, 'subway closed'],
      [/محطة exhibition go مفتوحة|(?:افتح|إعادة فتح) محطة exhibition go/gu, 'subway open'],
      [/الساعة\s*(\d{1,2}(?::\d{2})?)(?![\d:])\s*(?:مساء|ليلا)/gu, '$1 pm'],
      [/الساعة\s*(\d{1,2}(?::\d{2})?)(?![\d:])\s*(?:صباحا)/gu, '$1 am'],
      [/الساعة\s*(\d{1,2})(?![\d:])/gu, '$1:00'],
      [/توقف المطر|لا مطر|بدون مطر|طقس صاف|مشمس|صحو/gu, 'clear skies'],
      [/المطر|مطر|تمطر/gu, 'rain'],
      [/(?:ال)?مترو (?:مغلق|متوقف)|إغلاق (?:ال)?مترو|أغلق (?:ال)?مترو/gu, 'subway closed'],
      [/(?:ال)?مترو (?:مفتوح|يعمل)|(?:إعادة فتح|افتح|فتح) (?:ال)?مترو/gu, 'subway open'],
      [/البوابة الشرقية|بوابة الشرق/gu, 'east gate'], [/البوابة الشمالية|بوابة الشمال/gu, 'north gate'],
      [/محطة(?: النقل)? المركزية/gu, 'main station'],
      [/(?<!\p{L})و?(?:أضف|أضيف|اضف|زد|إضافة)(?!\p{L})/gu, ';add'],
      [/(?<!\p{L})و?(?:أزل|ازل|احذف|اسحب)(?!\p{L})/gu, ';remove'],
      [/(?<!\p{L})و?(?:انقل|أنقل|حوّل|حول|خصص|أرسل|ارسل)(?!\p{L})/gu, ';move'],
      [/(\d+) منها/gu, '$1 of them'], [/حافلت(?:ين|ان)/gu, '2 buses'], [/حافل(?:ات|ة)/gu, 'buses'],
      [/أشخاص|شخص(?:ا)?|حاضر(?:ا|ون|ين)?|متفرج(?:ا|ون|ين)?/gu, 'people'],
      [/مقاعد|مقعد(?:ا)?/gu, 'seats'], [/مهرجان|حفل/gu, 'festival']
    ]
  };
  function normalize(text, language) {
    if (!rules[language]) return text;
    let result = text.toLocaleLowerCase(language)
      .normalize('NFKC')
      .replace(/[٠-٩۰-۹]/g, digit => String(digit.charCodeAt(0) & 15))
      .replace(/[\u064b-\u065f\u0670]/g, '');
    if (language==='fr') result=result.replace(/besoin d[’']une navette/gu,'need a shuttle');
    if (language==='es') result=result.replace(/necesit\p{L}* un autobús/gu,'need a shuttle');
    words[language].forEach((forms, value) => {
      const number = new RegExp('(?<!\\p{L})(?:'+forms+')(?!\\p{L})','gu');
      result = result.replace(number, String(value));
    });
    for (const [pattern, replacement] of rules[language]) result = result.replace(pattern,replacement);
    if(language==='ar') result=result.replace(/\bbuses\s+(\d+)\b/g,'$1 buses');
    return result.replace(/،|؛|。/g,';');
  }
  function replaceRailName(text,venue) {
    const aliases=places.railAliases(venue).sort((a,b)=>b.length-a.length);
    let result=text.normalize('NFKC');
    for(const alias of aliases){
      const escaped=alias.normalize('NFKC').replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
      result=result.replace(new RegExp(escaped,'giu'),'Exhibition GO');
    }
    return result;
  }
  return {normalize,replaceRailName};
})();
if (typeof module !== 'undefined') module.exports=CityLocaleInput;

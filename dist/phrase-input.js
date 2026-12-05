'use strict';

// Rewrite French, Spanish, Russian and Arabic timed-branch and advisor
// commands into the English grammar that the branch and advisor parsers read.
// Text that does not match a known phrase is left unchanged, so the parsers
// still reject anything they do not understand.
const CityPhraseInput=(()=>{
  const numberWords={
    fr:['zéro','un|une','deux','trois','quatre','cinq','six','sept','huit','neuf','dix','onze','douze'],
    es:['cero','un|uno|una','dos','tres','cuatro','cinco','seis','siete','ocho','nueve','diez','once','doce'],
    ru:['ноль','один|одна|одну|одного','два|две|двух','три|трёх|трех','четыре|четырёх|четырех','пять|пяти','шесть|шести','семь|семи','восемь|восьми','девять|девяти','десять|десяти','одиннадцать','двенадцать'],
    ar:['صفر','واحد|واحدة','اثنان|اثنتان|اثنين|اثنتين','ثلاث|ثلاثة','أربع|أربعة','خمس|خمسة','ست|ستة','سبع|سبعة','ثمان|ثمانية','تسع|تسعة','عشر|عشرة']
  };
  const allWords=Object.values(numberWords).flatMap(list=>list.flatMap(item=>item.split('|')));
  const NUM='(\\d+|'+allWords.sort((a,b)=>b.length-a.length).join('|')+')';
  const L='(?<!\\p{L})', R='(?!\\p{L})';
  function number(raw){
    if(/^\d+$/u.test(raw))return raw;
    for(const list of Object.values(numberWords)){
      const index=list.findIndex(item=>item.split('|').includes(raw.toLowerCase()));
      if(index>=0)return String(index);
    }
    return raw;
  }
  // Stop names in each language, mapped to the English names both parsers know.
  const stops=[
    ['east gate',String.raw`porte\s+est|puerta\s+este|восточн\p{L}*\s+ворот\p{L}*|(?:ال|لل)?بوابة\s+(?:ال)?شرقية`],
    ['north gate',String.raw`porte\s+nord|puerta\s+norte|северн\p{L}*\s+ворот\p{L}*|(?:ال|لل)?بوابة\s+(?:ال)?شمالية`],
    ['central hub',String.raw`pôle\s+central|arrêt\s+central|station\s+centrale|parada\s+central|estación\s+central|центральн\p{L}*\s+(?:остановк|узл|станци)\p{L}*|(?:ال|لل)?محطة\s+(?:(?:ال)?نقل\s+)?(?:ال)?مركزية`]
  ];
  const STOP='(?:'+stops.map(([,pattern])=>pattern).join('|')+')';
  const stopName=text=>stops.find(([,pattern])=>new RegExp('^(?:'+pattern+')$','iu').test(text.trim()))?.[0]??text;
  const prepositions=String.raw`(?:(?:à|vers|pour)\s+(?:la\s+|le\s+|l['’])?|au\s+|aux\s+|(?:a|hacia|en|para)\s+(?:la\s+|el\s+)?|al\s+|(?:к|на|в|у|для)\s+|(?:إلى|الى|عند|في)\s+)`;

  const unitMinutes=String.raw`minutes?|min|minutos?|минут\p{L}*|мин|دقيقة|دقائق|دقيقتين`;
  const unitHours=String.raw`heures?|horas?|час\p{L}*|ساعة|ساعات|ساعتين`;
  const unit=(raw)=>new RegExp('^(?:'+unitHours+')$','iu').test(raw)?'hours':'minutes';
  const branchRules=[
    // Arabic duals: "two buses", "two minutes", "two hours".
    [new RegExp(L+'(أضف|اضف|أرسل|ارسل|إضافة|إرسال)\\s+حافلتين'+R,'giu'),()=>'add 2 shuttles'],
    [new RegExp(L+'(أضف|اضف|أرسل|ارسل|إضافة|إرسال)\\s+حافلة(?:\\s+واحدة)?'+R,'giu'),()=>'add 1 shuttles'],
    [new RegExp(L+'بعد\\s+دقيقتين'+R,'giu'),()=>'after 2 minutes'],
    [new RegExp(L+'بعد\\s+ساعتين'+R,'giu'),()=>'after 2 hours'],
    // Source run.
    [new RegExp(L+'(?:depuis|à\\s+partir\\s+de|a\\s+partir\\s+de|desde|из|от|на\\s+основе|انطلاق[اًا]*\\s+من|بناء[ًا]*\\s+على|من)\\s+(?:(?:le\\s+|el\\s+)?(?:scénario|scenario|escenario|сценария|السيناريو)\\s+)?([abc])'+R,'giu'),m=>'from '+m[1]],
    // Rain stops.
    [new RegExp(String.raw`(?:après\s+l['’]arrêt\s+de\s+la\s+pluie|(?:quand|lorsque|dès\s+que)\s+la\s+pluie\s+s['’]arrête|une\s+fois\s+la\s+pluie\s+arrêtée|après\s+la\s+pluie|cuando\s+(?:pare|termine|cese)\s+la\s+lluvia|cuando\s+deje\s+de\s+llover|después\s+de\s+que\s+(?:pare|termine)\s+la\s+lluvia|(?:después\s+de|tras)\s+la\s+lluvia|после\s+(?:окончания\s+)?дождя|когда\s+(?:закончится|прекратится|кончится)\s+дождь|когда\s+дождь\s+(?:закончится|прекратится|кончится)|(?:بعد|عند)\s+(?:توقف|انتهاء)\s+المطر|عندما\s+يتوقف\s+المطر)`,'giu'),()=>'after the rain stops'],
    // Immediately.
    [new RegExp(L+'(?:maintenant|immédiatement|tout\\s+de\\s+suite|ahora\\s+mismo|ahora|inmediatamente|сейчас|немедленно|сразу|الآن|فور[اًا]*)'+R,'giu'),()=>'now'],
    // Absolute minute: "at minute 15".
    [new RegExp(L+'(?:à\\s+la\\s+minute|en\\s+el\\s+minuto|(?:عند|في)\\s+الدقيقة)\\s+'+NUM+R,'giu'),m=>'at minute '+number(m[1])],
    [new RegExp(L+'на\\s+'+NUM+'(?:-?(?:й|ой|ей))?\\s+минуте'+R,'giu'),m=>'at minute '+number(m[1])],
    // Relative time: "in 10 minutes".
    [new RegExp(L+'(?:dans|après|au\\s+bout\\s+de|en|dentro\\s+de|después\\s+de|tras|через|بعد)\\s+'+NUM+'\\s+('+unitMinutes+'|'+unitHours+')'+R,'giu'),m=>'in '+number(m[1])+' '+unit(m[2])],
    // Add buses.
    [new RegExp(L+'(?:ajouter|ajoutez|ajoute|envoyer|envoyez|envoie|añadir|añade|añada|agregar|agrega|enviar|envía|envia|добавить|добавь|добавьте|отправить|отправь|отправьте|أضف|اضف|إضافة|أرسل|ارسل|إرسال)\\s+'+NUM+'\\s+(?:(?:navettes?|bus|autobus|véhicules?)(?:\\s+supplémentaires?)?|(?:lanzaderas?|autobuses|autobús|buses|vehículos?)(?:\\s+(?:extra|adicionales?|más))?|(?:дополнительн\\p{L}*\\s+)?(?:автобус\\p{L}*|шаттл\\p{L}*|машин\\p{L}*)|حافل\\p{L}*(?:\\s+إضافي\\p{L}*)?)'+R,'giu'),m=>'add '+number(m[1])+' shuttles'],
    // Destination stop.
    [new RegExp(L+'('+prepositions+')?('+STOP+')'+R,'giu'),m=>(m[1]||/^لل/u.test(m[2])?'to ':'')+stopName(m[2])]
  ];
  function branch(text){
    let result=String(text).normalize('NFKC').replace(/،/gu,',');
    for(const [pattern,replace] of branchRules)result=result.replace(pattern,(...args)=>replace(args));
    return result;
  }

  // One advisor clause (already lowercased) to its English form, or null.
  const bound={
    min:String.raw`au\s+moins|au\s+minimum|al\s+menos|como\s+m[ií]nimo|не\s+менее|минимум|хотя\s+бы|как\s+минимум|على\s+الأقل|ما\s+لا\s+يقل\s+عن`,
    max:String.raw`au\s+plus|au\s+maximum|pas\s+plus\s+de|como\s+m[aá]ximo|no\s+m[aá]s\s+de|не\s+более|максимум|не\s+больше|على\s+الأكثر|بحد\s+أقصى|ما\s+لا\s+يزيد\s+عن`
  };
  const bus=String.raw`(?:navettes?|bus|autobus|autobuses|autobús|lanzaderas?|buses|автобус\p{L}*|حافل\p{L}*)`;
  const extra=String.raw`(?:\s+(?:supplémentaires?|extra|adicionales?|إضافية))?`;
  const queueWord=String.raw`(?:(?:la\s+)?file(?:\s+d['’]attente)?|(?:la\s+)?cola|очередь|(?:ال)?طابور)`;
  const people=String.raw`(?:\s+(?:personnes|personas|человек|شخص|أشخاص))?`;
  const advisorRules=[
    [new RegExp('^(?:aucune?|pas\\s+de|zéro|ningún|ningun|ninguna|sin|cero|ни\\s+одного|никаких|нет|без|لا|بدون|دون)\\s+(?:'+bus+extra+'\\s*)?'+prepositions+'?('+STOP+')$','iu'),m=>'no buses at '+stopName(m[1])],
    [new RegExp('^('+bound.min+'|'+bound.max+')\\s+'+NUM+'\\s+'+bus+extra+'\\s+'+prepositions+'?('+STOP+')$','iu'),
      m=>(new RegExp('^(?:'+bound.min+')$','iu').test(m[1])?'at least ':'at most ')+number(m[2])+' buses at '+stopName(m[3])],
    [new RegExp('^(?:garder|limiter|maintenir|mantener|limitar|держать|ограничить|أبق|ابق|إبقاء|ابقاء)?\\s*'+queueWord+'\\s+(?:(?:de|du|à|au|en|de\\s+la|en\\s+la|на|у|в)\\s+(?:la\\s+|le\\s+)?)?('+STOP+')\\s+(?:à|sous|en\\s+dessous\\s+de|en|por\\s+debajo\\s+de|bajo|a|не\\s+более|до|максимум|не\\s+больше|عند|تحت|دون|أقل\\s+من)\\s+'+NUM+people+'$','iu'),
      m=>'keep the '+stopName(m[1])+' queue at most '+number(m[2])],
    [new RegExp('^(?:garder|limiter|maintenir|mantener|limitar|держать|ограничить|أبق|ابق|إبقاء|ابقاء)?\\s*(?:'+queueWord+'\\s+(?:totale|globale|total|общ\\p{L}*|الإجمالي)|общ\\p{L}*\\s+очеред\\p{L}*|الطابور\\s+الإجمالي)\\s+(?:à|sous|en|por\\s+debajo\\s+de|bajo|a|не\\s+более|до|максимум|عند|تحت|دون|أقل\\s+من)\\s+'+NUM+people+'$','iu'),
      m=>'keep the total queue at most '+number(m[1])],
    [/^(?:minimiser|réduire|minimizar|reducir|минимизировать|сократить|уменьшить|تقليل|خفض|قلل|قلّل)\s+(?:le\s+pic\s+de\s+(?:la\s+)?file|la\s+file\s+(?:maximale|la\s+plus\s+longue)|(?:el\s+)?pico\s+de\s+(?:la\s+)?cola|la\s+cola\s+m[aá]xima|пиков\p{L}*\s+очеред\p{L}*|максимальн\p{L}*\s+очеред\p{L}*|ذروة\s+(?:ال)?طابور|أطول\s+طابور)$/iu,()=>'minimize the peak queue'],
    [/^(?:minimiser|réduire|minimizar|reducir|минимизировать|сократить|уменьшить|تقليل|خفض|قلل|قلّل)\s+(?:l['’]attente\s+(?:individuelle\s+)?maximale|la\s+espera\s+(?:individual\s+)?m[aá]xima|максимальн\p{L}*\s+(?:время\s+)?ожидани\p{L}*|(?:أطول|أقصى)\s+(?:مدة\s+)?انتظار)$/iu,()=>'minimize the maximum wait'],
    [/^(?:terminer|finir)\s+l['’]embarquement\s+(?:au\s+plus\s+tôt|le\s+plus\s+tôt\s+possible)$|^(?:terminar|acabar)\s+(?:de\s+)?embarcar\s+(?:lo\s+antes\s+posible|antes)$|^(?:как\s+)?(?:быстрее|скорее)\s+завершить\s+посадку$|^إنهاء\s+صعود\s+الركاب\s+(?:أسرع|في\s+أسرع\s+وقت)$/iu,()=>'finish boarding as early as possible']
  ];
  function advisorClause(clause){
    const text=String(clause).normalize('NFKC').trim();
    for(const [pattern,replace] of advisorRules){
      const m=text.match(pattern);
      if(m)return replace(m);
    }
    return null;
  }
  return {branch,advisorClause};
})();
if(typeof module!=='undefined')module.exports=CityPhraseInput;

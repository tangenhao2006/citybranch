'use strict';

const CityRainInput = (() => {
  const limit = 7200;
  const maxTransitions = 24;
  const zhNumber='[0-9]+(?:[.][0-9]+)?|[零〇一二两兩三四五六七八九十百]+|半';
  const enWords={zero:0,one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10,eleven:11,twelve:12,thirteen:13,fourteen:14,fifteen:15,sixteen:16,seventeen:17,eighteen:18,nineteen:19,twenty:20,thirty:30,forty:40,fifty:50,sixty:60,ninety:90,half:0.5};
  const enNumber='[0-9]+(?:[.][0-9]+)?|(?:twenty|thirty|forty|fifty|sixty|ninety)(?:[- ](?:one|two|three|four|five|six|seven|eight|nine))?|'+Object.keys(enWords).join('|')+'|an?';
  const configs={
    zh:{
      after:new RegExp('(?<![\\p{N}.+-])('+zhNumber+')\\s*(分钟|分鐘|分|小时|小時|钟头|鐘頭)\\s*(?:以|之)?[后後]','giu'),
      duration:new RegExp('^(?:(?:持[续續]|[维維]持|[长長][达達])\\s*)?('+zhNumber+')\\s*(分钟|分鐘|分|小时|小時|钟头|鐘頭)','iu'),
      connectors:/^(?:然后|然後|接着|接著|随后|隨後|再(?:然后|然後)?|之后|之後|过后|過後)/iu,
      prefix:/^(?:(?:[将將]会|[将將]|会|會|下起|下|[开開]始|保持|持[续續]|[变變]成|[变變][为為]|[转轉][为為]|改[为為]|[转轉]成|[转轉])\s*)+/iu,
      weather:/^(?:(大暴雨|特大暴雨|暴雨|大雨)|(毛毛雨|小雨|微雨|细雨|細雨)|(不下雨|停止下雨|停雨|雨停|无雨|無雨|没雨|沒雨|放晴|晴天|晴朗)|(中雨|降雨|下雨|雨))/iu,
      weatherHint:/(?:暴雨|大雨|中雨|小雨|毛毛雨|下雨|无雨|無雨|没雨|沒雨|雨停|停雨|降雨|放晴|晴天)/iu,
      durationHint:/^(?:持[续續]|[维維]持|[长長][达達]|[+-]?\d)/iu
    },
    en:{
      after:new RegExp('(?<![\\p{L}\\p{N}.+-])(?:in|after)\\s+(?:about\\s+)?('+enNumber+')\\s*(minutes?|mins?|hours?|hrs?)\\b|(?<![\\p{L}\\p{N}.+-])('+enNumber+')\\s*(minutes?|mins?|hours?|hrs?)\\b\\s+(?:later|after(?:\\s+(?:the\\s+)?start)?)','giu'),
      duration:new RegExp('^(?:(?:for|lasting(?:\\s+for)?|last(?:s)?(?:\\s+for)?|continue(?:s)?(?:\\s+for)?|duration)\\s+)?('+enNumber+')\\s*(minutes?|mins?|hours?|hrs?)\\b','iu'),
      connectors:/^(?:and\s+then|then|followed\s+by|after\s+that|afterwards)\b\s*/iu,
      prefix:/^(?:(?:there\s+(?:will\s+be|is)|it\s+(?:will\s+be|will)|(?:switch|change|turn|shift)\s+to|(?:starts?|keeps?|stays?|remains?|becomes?|continues?)(?:\s+(?:to|with|as))?|a)\s+)+/iu,
      weather:/^(?:(downpours?|heavy\s+rain(?:fall)?|rain(?:s|ing)?\s+heavily|(?:rain)?storms?|torrential\s+rain(?:fall)?)|(drizzl(?:e|es|ing)|light\s+rain(?:fall)?|rain(?:s|ing)?\s+lightly)|(no\s+(?:more\s+)?rain|stop(?:s)?\s+rain(?:ing)?|rain\s+stops?|dry(?:\s+weather)?|clear(?:\s+skies)?)|(steady\s+rain|moderate\s+rain(?:fall)?|rain(?:s|ing|fall)?))\b/iu,
      weatherHint:/\b(?:rain\w*|storms?|downpours?|drizzl\w*|dry\s+weather|clear\s+skies)\b/iu,
      durationHint:/^(?:for\b|last\w*\b|duration\b|[+-]?\d)/iu
    },
    fr:{
      after:/(?:dans|après)\s+(\d+(?:[.,]\d+)?)\s*(minutes?|mins?|heures?|h)\b|(\d+(?:[.,]\d+)?)\s*(minutes?|mins?|heures?|h)\s+plus\s+tard/giu,
      duration:/^(?:(?:pendant|durant)\s+)?(\d+(?:[.,]\d+)?)\s*(minutes?|mins?|heures?|h)\b/iu,
      connectors:/^(?:et\s+puis|puis|ensuite|suivi[e]?\s+de)\b\s*/iu, prefix:/^(?:(?:une?|des?|il\s+y\s+aura|passer\s+à)\s+)+/iu,
      weather:/^(?:(fortes?\s+pluies?|pluies?\s+fortes?|orages?|averses?\s+intenses?)|(pluies?\s+(?:légères?|faibles?)|bruine)|(sans\s+pluie|arrêt\s+de\s+la\s+pluie|temps\s+sec)|(pluies?(?:\s+modérées?)?|il\s+pleut))\b/iu,
      weatherHint:/\b(?:pluies?|pleut|averses?|orages?|bruine)\b/iu,durationHint:/^(?:pendant\b|durant\b|[+-]?\d)/iu
    },
    es:{
      after:/(?:en|dentro\s+de|despu[eé]s\s+de)\s+(\d+(?:[.,]\d+)?)\s*(minutos?|mins?|horas?|h)\b|(\d+(?:[.,]\d+)?)\s*(minutos?|mins?|horas?|h)\s+despu[eé]s/giu,
      duration:/^(?:(?:por|durante)\s+)?(\d+(?:[.,]\d+)?)\s*(minutos?|mins?|horas?|h)\b/iu,
      connectors:/^(?:y\s+luego|luego|despu[eé]s|seguido\s+de)\b\s*/iu, prefix:/^(?:(?:una?|habr[aá]|mantener|pasar\s+a)\s+)+/iu,
      weather:/^(?:(lluvias?\s+(?:intensas?|fuertes?|torrenciales?)|tormentas?|llueve\s+fuerte)|(lluvias?\s+(?:ligeras?|leves?|d[eé]biles?)|llovizna)|(sin\s+lluvia|deja\s+de\s+llover|tiempo\s+seco)|(lluvias?(?:\s+moderadas?)?|llueve))\b/iu,
      weatherHint:/\b(?:lluvias?|llueve|llovizna|tormentas?)\b/iu,durationHint:/^(?:por\b|durante\b|[+-]?\d)/iu
    },
    ru:{
      after:/(?:через|спустя)\s+(\d+(?:[.,]\d+)?)\s*(минут\p{L}*|мин|час\p{L}*|ч)(?!\p{L})/giu,
      duration:/^(?:(?:на|в\s+течение)\s+)?(\d+(?:[.,]\d+)?)\s*(минут\p{L}*|мин|час\p{L}*|ч)(?!\p{L})/iu,
      connectors:/^(?:и\s+затем|затем|потом|после\s+этого)(?!\p{L})\s*/iu,prefix:/^(?:(?:пойд[её]т|начн[её]тся|будет|останется)\s+)+/iu,
      weather:/^(?:(лив(?:ень|ня)|сильный\s+дождь|гроза)|(слабый\s+дождь|небольшой\s+дождь|морось)|(без\s+дождя|дождь\s+прекратится|сухо)|(умеренный\s+дождь|дождь))(?!\p{L})/iu,
      weatherHint:/(?:дожд\p{L}*|ливень|гроза|морось)/iu,durationHint:/^(?:на\s|в\s+течение\s|[+-]?\d)/iu
    },
    ar:{
      after:/بعد\s+(\d+(?:[.,]\d+)?)\s*(دقيق\p{L}*|دقائق|ساع\p{L}*)(?!\p{L})/giu,
      duration:/^(?:لمدة\s+)?(\d+(?:[.,]\d+)?)\s*(دقيق\p{L}*|دقائق|ساع\p{L}*)(?!\p{L})/iu,
      connectors:/^(?:ثم|وبعدها|بعد\s+ذلك)(?!\p{L})\s*/iu,prefix:/^(?:(?:تهطل|يهطل|سوف|يستمر|تستمر|يتحول\s+إلى)\s+)+/iu,
      weather:/^(?:(أمطار\s+غزيرة|مطر\s+غزير|عاصفة)|(أمطار\s+خفيفة|مطر\s+خفيف|رذاذ)|(بدون\s+مطر|بلا\s+مطر|يتوقف\s+المطر)|(أمطار\s+معتدلة|مطر\s+معتدل|أمطار|مطر))(?!\p{L})/iu,
      weatherHint:/(?:مطر|أمطار|عاصفة|رذاذ)/iu,durationHint:/^(?:لمدة\s|[+-]?\d)/iu
    }
  };
  const hours=/^(?:小时|小時|钟头|鐘頭|h|hour|hr|heure|hora|час|ч|ساع)/iu;
  const marks=/^[\s,，、:：،;；.!?。！？]+/u;
  const edgeMarks=/^[\s,，、:：،;；.!?。！？]+|[\s,，、:：،;；.!?。！？]+$/gu;
  const bad=()=>Object.assign(new Error('Unsupported timed rain command. Use minutes or hours within the two-hour simulation.'),{code:'weatherSchedule'});

  function toSeconds(number,unit){
    let value;
    if(/^\d+(?:[.,]\d+)?$/.test(number)) value=Number(number.replace(',','.'));
    else if(number==='半') value=.5;
    else if(number==='a'||number==='an') value=1;
    else if(/^[a-z -]+$/i.test(number)) value=number.split(/[- ]+/).reduce((sum,word)=>sum+enWords[word.toLowerCase()],0);
    else {
      const digits='零一二三四五六七八九';
      let current=0;
      value=0;
      for(const ch of number) {
        if(ch==='十'||ch==='百') {
          value+=(current||1)*(ch==='十'?10:100);
          current=0;
        } else current=ch==='〇'?0:'两兩'.includes(ch)?2:digits.indexOf(ch);
      }
      value+=current;
    }
    const seconds=value*(hours.test(unit)?3600:60);
    if(!Number.isFinite(seconds)||seconds<0||Math.abs(seconds-Math.round(seconds))>1e-7||seconds>=limit) throw bad();
    return Math.round(seconds);
  }

  function parse(source,language) {
    if(typeof source!=='string') return null;
    // These substitutions preserve UTF-16 length for the remaining command.
    const text=source.replace(/[０-９٠-٩۰-۹]/g,ch=>String(ch.charCodeAt(0)&15))
      .replace(/[．]/g,'.').replace(/[＋]/g,'+').replace(/[－]/g,'-');
    const choices=[...new Set([language,/[\u3400-\u9fff]/u.test(text)?'zh':'en','en','zh'])].filter(key=>configs[key]);
    for(const lang of choices) {
      const {after,duration,connectors,prefix,weather,weatherHint,durationHint}=configs[lang];
      for(const delayed of text.matchAll(after)) {
        const headEnd=delayed.index+delayed[0].length;
        const tail=text.slice(headEnd);
        let consumed=0;
        const next=pattern=>{
          const found=pattern.exec(tail.slice(consumed));
          if(found) consumed+=found[0].length;
          return found;
        };
        const readWeather=()=>{
          next(marks);
          next(prefix);
          const result=next(weather);
          return result?[1,.25,0,.5][result.slice(1).findIndex(part=>part!==undefined)]:undefined;
        };
        let intensity=readWeather();
        if(intensity===undefined) {
          // Another dated instruction, such as "in 30 minutes, add buses", is not rain.
          const clause=tail.split(/[.!?。！？;；]/u,1)[0];
          if(weatherHint.test(clause)) throw bad();
          continue;
        }
        let at=toSeconds(delayed[1]||delayed[3],delayed[2]||delayed[4]);
        const plan=[];
        for(;;) {
          plan.push({at,intensity});
          const phaseEnd=consumed;
          next(marks);
          const span=next(duration);
          if(span){
            const length=toSeconds(span[1],span[2]);
            if(length<=0||at+length>=limit||plan.length>=maxTransitions) throw bad();
            at+=length;
            const spanEnd=consumed;
            next(marks);
            if(next(connectors)){
              const to=readWeather();
              if(to===undefined) {
                const nextClause=tail.slice(consumed).split(/[.!?。！？;；]/u,1)[0];
                if(!nextClause.trim()||weatherHint.test(nextClause)) throw bad();
                // Leave a subsequent non-weather instruction intact.
                consumed=spanEnd;
                plan.push({at,intensity:null});
                break;
              }
              intensity=to;
              continue;
            }
            consumed=spanEnd;
            plan.push({at,intensity:null});
            break;
          }
          if(durationHint.test(tail.slice(consumed))) throw bad();
          if(next(connectors)&&readWeather()!==undefined) throw bad();
          consumed=phaseEnd;
          break;
        }
        const prefixText=source.slice(0,delayed.index).replace(edgeMarks,'');
        const suffixText=source.slice(headEnd+consumed).replace(edgeMarks,'');
        if([...suffixText.matchAll(after)].some(item=>weatherHint.test(suffixText.slice(item.index+item[0].length).split(/[.!?。！？;；]/u,1)[0]))) throw bad();
        return {plan,rest:[prefixText,suffixText].filter(Boolean).join('; ')};
      }
    }
    return null;
  }

  return {parse};
})();
if (typeof module !== 'undefined') module.exports=CityRainInput;

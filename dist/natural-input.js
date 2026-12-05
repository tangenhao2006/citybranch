'use strict';

const CityNatural=(()=>{
  const cap=7200, day=86400;
  const zhNumber='(?:\\d+(?:\\.\\d+)?|[零〇一二两兩三四五六七八九十百]+|半)';
  const enSmall={zero:0,one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10,
    eleven:11,twelve:12,thirteen:13,fourteen:14,fifteen:15,sixteen:16,seventeen:17,eighteen:18,nineteen:19};
  const enTens={twenty:20,thirty:30,forty:40,fifty:50,sixty:60,seventy:70,eighty:80,ninety:90};
  const enNumber='(?:\\d+(?:\\.\\d+)?|'+[...Object.keys(enTens).map(t=>t+'(?:[- ](?:one|two|three|four|five|six|seven|eight|nine))?'),...Object.keys(enSmall),'half','an?'].join('|')+')';
  const zhUnit='(?:分钟|分鐘|分|小时|小時|秒钟|秒鐘|秒)';
  const enUnit='(?:minutes?|mins?|hours?|hrs?|seconds?|secs?)';
  const plainNumber=s=>/^[+-]?\d+(?:\.\d+)?$/u.test(s);
  const visible=s=>s.trim().replace(/^[\s,，、;；:：.!?。！？]+|[\s,，、;；:：.!?。！？]+$/gu,'');
  const fold=s=>s.normalize('NFKC').replace(/[٠-٩۰-۹]/gu,m=>String(m.charCodeAt(0)&15));
  const strip=(s,m)=>visible(s.slice(0,m.index)+s.slice(m.index+m[0].length));
  const goodTime=s=>Number.isInteger(s)&&s>=0&&s<cap;
  function number(raw){
    const q=raw.toLowerCase();
    if(plainNumber(q))return Number(q);
    if(q==='半'||q==='half')return .5;
    if(q==='a'||q==='an')return 1;
    if(Object.hasOwn(enSmall,q))return enSmall[q];
    const [a,b]=q.split(/[- ]/u);
    if(Object.hasOwn(enTens,a))return enTens[a]+(b?enSmall[b]:0);
    const digits={零:0,〇:0,一:1,二:2,两:2,兩:2,三:3,四:4,五:5,六:6,七:7,八:8,九:9};
    let current=null,total=0,prev=1000;
    for(const c of q){
      const unit=c==='百'?100:c==='十'?10:0;
      if(unit){if(unit>=prev)return NaN;total+=(current??1)*unit;current=null;prev=unit;}
      else if(!Object.hasOwn(digits,c)||(current!==null&&current!==0))return NaN;
      else current=digits[c];
    }
    return total+(current??0);
  }
  function amount(n,unit){
    const v=number(n)*(/^(?:h|小)/iu.test(unit)?3600:/^(?:s|秒)/iu.test(unit)?1:60);
    return Math.abs(v-Math.round(v))<1e-7?Math.round(v):NaN;
  }
  const relative=[
    [new RegExp('(?:再过|再過|又过|又過|随后再过|隨後再過)\\s*('+zhNumber+')\\s*('+zhUnit+')(?:之后|之後|后|後)?','iu'),true],
    [new RegExp('\\b(?:another\\s+|an\\s+additional\\s+)('+enNumber+')\\s*('+enUnit+')(?:\\s+later)?\\b','iu'),true],
    [new RegExp('(?:经过|經過|开场后|開場後|开始后|開始後|过|過|第)\\s*('+zhNumber+')\\s*('+zhUnit+')(?:之后|之後|后|後|时|時)?','iu'),false],
    [new RegExp('(?<![\\p{N}.+-])('+zhNumber+')\\s*('+zhUnit+')\\s*(?:之后|之後|以后|以後|后|後)','iu'),false],
    [new RegExp('\\b(?:in|after)\\s+('+enNumber+')\\s*('+enUnit+')\\b','iu'),false],
    [new RegExp('\\b('+enNumber+')\\s*('+enUnit+')\\s+(?:later|after\\s+(?:the\\s+)?start)\\b','iu'),false],
    [new RegExp('\\b(?:at|on)\\s+('+enUnit+')\\s+('+enNumber+')\\b','iu'),false,true]
  ];
  const absolute=/(?<![0-9])(?:(晚上|下午|早上|上午)\s*)?(\d{1,2})\s*(?::\s*(\d{2})(?::(\d{2}))?|[点點时時]\s*(?:(\d{1,2})\s*分?)?|(?=\s*(?:am|pm)\b))\s*(am|pm)?(?![0-9])/iu;
  const immediate=/(?:现在|現在|立即|马上|馬上|即时|即時|立刻|从一开始|從一開始|\bright\s+now\b|\bimmediately\b|\bnow\b|\bat\s+once\b)/iu;
  function clock(m){
    const h=+m[2], n=+(m[3]||m[5]||0), s=+(m[4]||0), half=m[6]?.toLowerCase();
    const pm=half==='pm'||/晚上|下午/u.test(m[1]||''),am=half==='am'||/早上|上午/u.test(m[1]||'');
    if(h>23||n>59||s>59||(half&&(h===0||h>12)))return NaN;
    return (pm&&h<12?h+12:am&&h===12?0:h)*3600+n*60+s;
  }
  function timing(s,start,anchor){
    for(const [r,follow,reversed] of relative){
      const m=s.match(r);
      if(m){
        const value=amount(m[reversed?2:1],m[reversed?1:2]);
        return {at:follow?(anchor===null?null:anchor+value):value,m,follow};
      }
    }
    const instant=s.match(immediate);
    if(instant)return {at:0,m:instant,instant:true};
    const abs=s.match(absolute);
    if(abs)return {at:(clock(abs)-start+day)%day,m:abs};
    return null;
  }
  const railLegacy=s=>(typeof module==='undefined'?CityRailTiming:require('./rail-timing.js')).parse(s);
  const rainLegacy=(s,lang)=>(typeof module==='undefined'?CityRainInput:require('./rain-input.js')).parse(s,lang);
  const railSubject=/(?:地铁|地鐵|轨道交通|軌道交通|铁路|鐵路|车站|車站|(?:^|[\s])(?:transit|rail(?:way)?(?: station| service)?|metro|subway|trains?|station)(?![\p{L}]))/iu;
  const railOpen=/(?:重[新]?[开開]站|重[新]?[开開]放|[开開]放|照常(?:运营|營運|營業|运行|運行)|正常(?:运营|營運|运行|運行)|恢[复復](?:运营|營運|运行|運行|通车|通車|服务|服務)?|重[开開]|重[新]?[开開]通|\breopen(?:s|ed|ing)?\b|\bresum(?:e|es|ed|ing)\b|\bback\s+(?:in\s+service|to\s+normal)\b|\boperat(?:e|es|ing)\s+(?:normally|as\s+usual)\b)/iu;
  const railImplicit=/重[新]?[开開]站/u;
  const railClosed=/(?:停运|停運|关闭|關閉|停驶|停駛|\bclosed\b|\bshut\b|\bsuspend(?:ed)?\b|\bservice\s+disruption\b)/iu;
  const vague=/(?:晚一点|晚一點|晚点|晚點|过会儿|過會兒|迟一点|遲一點|稍后|稍後|一会儿|一會兒|过阵子|過陣子|\blater\b|\bafter\s+a\s+while\b|\bsometime\b|\bshortly\b|\ba\s+bit\b)/iu;
  const headway=/(?:每\s*[^，,。；;]{0,16}(?:发一班|發一班|发车|發車|一班|间隔|間隔)|发班频率|發班頻率|班距|班次频率|班次頻率|\bheadways?\b|\b(?:run|depart|arrive|leav\w*|frequency|service|trains?)\b.{0,24}\bevery\s+\d+\s*(?:mins?|minutes?|hrs?|hours?)\b|\bevery\s+\d+\s*(?:mins?|minutes?)\s+(?:between|for)\s+(?:trains?|rail))/iu;
  const metroOff=/(?:不要|不再|不应|不應|不会|不會|暂不|暫不)\s*恢[复復]|(?:地铁|地鐵|车站|車站)\s*不\s*恢[复復]|\b(?:do\s+not|don't|never)\s+reopen\b/iu;
  const canonRail=(seconds,open=true)=>seconds===0?(open?'恢复地铁':'地铁关闭'):
    String(seconds/60)+'分钟后地铁恢复';
  function looksRail(s){
    return railImplicit.test(s)||railSubject.test(s);
  }
  const stripRailTime=(s,m)=>visible(s.slice(0,m.index).replace(/(?:[在于於]|(?<!\p{L})(?:at|by))\s*$/iu,'')+' '+s.slice(m.index+m[0].length));
  function railInfo(part,start,anchor){
    const s=fold(part);
    if(!looksRail(s)&&!/(?:métro|метро|المترو)/iu.test(s))return null;
    if(headway.test(s))return {unsupported:true};
    if(metroOff.test(s))return {unsupported:true};
    const direct=railOpen.test(s);
    const closing=railClosed.test(s)&&!direct;
    let t=timing(s,start,anchor);
    if(!closing&&!direct){
      try{const parsed=railLegacy(s);if(parsed)return {at:parsed.at,text:canonRail(parsed.at),reopen:true,explicit:true};}
      catch{return {unsupported:true};}
      return null;
    }
    if(!t&&direct&&vague.test(s))return {question:'railWhen'};
    if(t?.follow&&t.at===null)return {question:'relativeTo'};
    if(t&&!goodTime(t.at))return {question:'railWhen'};
    if(closing && t && t.at>0)return {unsupported:true};
    // Check timed aliases as whole instructions rather than accepting words
    // such as “reopen” anywhere inside an unrelated command.
    if(!railSimple(t?stripRailTime(s,t.m):s))return null;
    return {at:t?.at??0,text:canonRail(t?.at??0,!closing),reopen:!closing,close:closing,explicit:!!t};
  }
  const railSimple=s=>{
    const core=visible(s).replace(/^(?:请|請|然后|然後|接着|接著|随后|隨後|请把|\s*(?:(?:and\s+)?then|please)\b)\s*/iu,'')
      .replace(/(?:在|于|於|到|(?:\b(?:at|by))\s*)$/iu,'').trim();
    return /^(?:重新开站|重新開站|重开站|重開站)$/u.test(core)||
      /^(?:(?:让|讓|把|给|給|将|將)?(?:地铁(?:站)?|地鐵(?:站)?|轨道交通|軌道交通|铁路|鐵路|(?:[地鐵铁])?车站|車站|站)(?:将|將|会|會|仍然|保持|仍|临时|臨時)?\s*(?:恢[复復](?:运营|營運|运行|運行|服务|服務|通车|通車|正常运营|正常運行)?|重[开開](?:放)?|[开開]放|重新[开開](?:放|站|通)?|照常(?:运营|營運|运行|運行)|正常(?:运营|營運|运行|運行)|关闭|關閉|停运|停運)|(?:恢[复復]|重[开開]|[开開]放|重新[开開]放|关闭|關閉|停运|停運)\s*(?:地铁(?:站)?|地鐵(?:站)?|轨道交通|軌道交通|车站|車站)(?:运营|營運|运行|運行|服务|服務|通车|通車)?)$/u.test(core.replace(/\s*/gu,''))||
      /^(?:(?:reopen|close|restore|resume|suspend)\s+(?:the\s+)?(?:rail(?:\s+(?:service|station))?|train(?:\s+(?:service|station))?|metro(?:\s+station)?|subway(?:\s+station)?|station)|(?:the\s+)?(?:rail(?:\s+(?:service|station))?|trains?(?:\s+service)?|metro(?:\s+station)?|subway(?:\s+station)?|station)\s+(?:(?:will|is)\s+)?(?:reopen(?:s|ed)?|resum(?:e|es|ed)(?:\s+(?:normal\s+)?(?:operations?|service))?|(?:back\s+)?(?:in\s+service|to\s+normal)|operat(?:e|es|ing)\s+(?:normally|as\s+usual)|closed|shut|suspended))$/iu.test(core);
  };

  const cleanIntro=s=>visible(s).replace(/^(?:请|請|并且|並且|同时|同時|然后|然後|接着|接著|随后|隨後|再(?:次)?(?!过|過)|(?:and\s+)?then\b|and\b|please\b|now\s*,?\s*(?=\D))/iu,'').trim();
  const linked=/(?:并且?|並且?|以及|同时|同時|且)(?=\s*(?:给|給|往|在|把|加|增|减|減|调|調|换|換|改|地铁|地鐵|车站|車站|恢复|恢復|重新|开|開|植|建|取消|免费|免費|再过|再過|\d|下|暴雨|小雨|刮|多派|少派|开启|開啟|启用|啟用|设置|設置|让|讓))|\s+(?:and\s+also|as\s+well\s+as|plus|and)\s+(?=(?:add|send|remove|move|assign|reassign|increase|decrease|change|expand|build|open|close|reopen|restore|make|let|enable|allow|turn|charge|waive|start|stop|no |rain|after|in |at |\d))/iu;
  const continuation=/^(?:然后|然後|接着|接著|随后|隨後|之后|之後|再(?!过|過)|(?:and\s+)?then\b|followed\s+by\b|afterwards\b|puis\b|ensuite\b|luego\b|затем\b|потом\b|ثم)/iu;
  const timePrefixForeign=/^(?:(?:dans|après|en|dentro\s+de|через|بعد)\s+\d+\s*(?:minutes?|heures?|minutos?|horas?|минут\p{L}*|час\p{L}*|دقيق\p{L}*|دقائق|ساع\p{L}*))$/iu;
  const chainWeather=/(?:暴雨|大雨|小雨|中雨|毛毛雨|雨停|停雨|无雨|無雨|放晴|\bheavy rain\b|\blight rain\b|\bdrizzle\b|\bdry\b|\brain\b|\bdownpour\b|pluie|bruine|lluvia|дождь|ливень|морось|أمطار|مطر)/iu;
  function segments(input,start){
    const raw=input.split(/[，,、；;。！？!?\n]+|(?<!\d)\.|\.(?!\d)/u).flatMap(x=>x.split(linked)).map(visible).filter(Boolean);
    const all=[];
    for(const part of raw){
      const last=all.at(-1);
      const prev=last?fold(last):'';
      const pre=last?timing(prev,start,null):null;
      if(last&&((pre&&!strip(prev,pre.m))||timePrefixForeign.test(prev)||/^(?:现在|現在|立即|晚一点|晚一點|晚点|晚點|稍后|稍後|later)$/iu.test(prev))){
        all[all.length-1]=last+', '+part;
      }else if(last&&continuation.test(part)&&chainWeather.test(part)&&chainWeather.test(last)&&!timing(fold(part),start,null)){
        // A weather "then" after a duration belongs to the same schedule.
        try{
          const old=timing(fold(last),start,null);
          const candidate=old?.follow?fold(last).replace(old.m[0],'0分钟后'):last;
          const parsed=rainLegacy(candidate,'');
          if(parsed){all[all.length-1]=last+', '+part;continue;}
        }catch{}
        all.push(part);
      }else all.push(part);
    }
    return all;
  }
  const rainWords=[
    [/^(?:让|讓)?(?:下起?|开始下|開始下|转为|轉為|变成|變成|保持|改成|是)?\s*(?:大暴雨|特大暴雨|暴雨|大雨)$|^(?:it\s+(?:starts?\s+)?|start\s+)?(?:heavy rain|downpour|rainstorm|storm|raining heavily)$/iu,'下暴雨'],
    [/^(?:下起?|开始下|開始下|转为|轉為|变成|變成|保持|改成)?\s*(?:小雨|毛毛雨|细雨|細雨)$|^(?:it\s+(?:starts?\s+)?|start\s+)?(?:light rain|drizzle|raining lightly)$/iu,'下小雨'],
    [/^(?:保持)?\s*(?:不再下雨|不下雨|无雨|無雨|没雨|沒雨|雨停(?:了)?|停雨|停止下雨|晴天|晴朗|放晴)$|^(?:(?:the\s+)?rain stops?|stop raining|no rain|clear skies|dry(?: weather)?|sunny)$/iu,'无雨'],
    [/^(?:开始|開始|突然|将|將|会|會|转为|轉為|保持)?\s*(?:下雨(?:了)?|下起雨|中雨|降雨|下中雨|雨)$|^(?:it\s+(?:starts?\s+|is\s+)?)?(?:rains?|raining|moderate rain|rainfall)$/iu,'下雨']
  ];
  const weatherWords=s=>rainWords.find(([r])=>r.test(cleanIntro(s)))?.[1];
  const canonRain=(at,word)=>String(at/60)+'分钟后'+word;
  const normal=(s,lang)=>typeof module==='undefined'?(typeof CityLocaleInput==='undefined'?s:CityLocaleInput.normalize(s,lang)):
    require('./locale-input.js').normalize(s,lang);
  function rainInfo(part,start,anchor,lang){
    const s=fold(part);
    const t=timing(s,start,anchor);
    const qualifierFree=t?cleanIntro(strip(s,t.m)):s;
    const simple=weatherWords(qualifierFree)||weatherWords(cleanIntro(normal(qualifierFree,lang)));
    if(t&&simple){
      if(t.at===null)return {question:'relativeTo',rainWord:simple};
      if(!goodTime(t.at))return {question:'rainWhen',rainWord:simple};
      const command=canonRain(t.at,simple);
      try{
        const planned=rainLegacy(command,'zh');
        if(planned)return {at:t.at,text:command,plan:planned.plan};
      }catch{}
      return {unsupported:true};
    }
    if(!t&&vague.test(s)){
      const word=weatherWords(strip(s,s.match(vague)));
      if(word)return {question:'rainWhen',rainWord:word};
    }
    if(!t&&simple)return {text:simple,initial:true};
    if(t?.follow&&chainWeather.test(s)){
      if(t.at===null)return {question:'relativeTo'};
      if(!goodTime(t.at))return {unsupported:true};
    }
    const normalized=(t?.follow||t?.m===undefined)?(t?.follow&&goodTime(t.at)?s.replace(t.m[0],String(t.at/60)+'分钟后'):s):s;
    try{
      const planned=rainLegacy(normalized,lang);
      if(planned && !/[\p{L}\p{N}]/u.test(planned.rest))return {at:planned.plan[0].at,text:normalized,plan:planned.plan};
    }catch{return {unsupported:true};}
    return null;
  }

  const cnStop='(?:东门|東門|北门|北門|中央(?:接驳站|接駁站|站)?|中心(?:接驳站|接駁站|站)?)';
  const cnBus='(?:接驳车|接駁車|公交车|公交車|巴士|班车|班車|摆渡车|擺渡車|通勤车|通勤車|车|車)';
  const addZh=new RegExp('^(?:(?:给|給|往|向|在|到)\\s*)?('+cnStop+')?\\s*(?:(?:再|多)\\s*)?(增加|增派|新增|追加|加派|加开|加開|派|加|减少|減少|撤掉|撤走|减|減)\\s*('+zhNumber+')\\s*(?:辆|輛|台)\\s*('+cnBus+')?(?:\\s*(?:去|往|到|给|給|派往)\\s*('+cnStop+'))?$','u');
  const cnCount=new RegExp('^('+zhNumber+')\\s*(?:辆|輛|台)\\s*'+cnBus+'$','u');
  const moveZh=new RegExp('^(?:(?:把|将|將)?\\s*(?:其中)?\\s*(?:的)?\\s*'+zhNumber+'\\s*(?:辆|輛)\\s*'+cnBus+'?\\s*(?:调|調|派|移|分配)(?:到|去|往|给|給)|(?:调|調|派|分配)\\s*'+zhNumber+'\\s*(?:辆|輛)\\s*'+cnBus+'?\\s*(?:到|去|往|给|給))\\s*'+cnStop+'$','u');
  const enStop='(?:(?:the\\s+)?(?:east gate|north gate|central(?:\\s+shuttle)?\\s+(?:hub|stop|station)|main\\s+(?:hub|stop|station)|princes[’\']?\\s+gates|manitoba drive|bmo field))';
  const railNames=/(?:Exhibition GO|Kokuritsu-Kyogijo|Wembley Park|Sung Wong Toi|Mets–Willets Point|Mets-Willets Point|Expo Park \/ USC|Olympic Sports Center|Shanghai Indoor Stadium Station|Saint-Denis – Porte de Paris)/iu;
  const tokensEnBus='(?:shuttle(?:\\s+buses?)?s?|buses?|shuttle\\s+busses)';
  const addEn=new RegExp('^(add|send|increase(?:\\s+by)?|deploy|dispatch|remove|reduce(?:\\s+by)?)\\s+('+enNumber+')\\s+(?:(?:more|extra|additional)\\s+)?'+tokensEnBus+'(?:\\s+(?:to|at|for|from|toward)\\s+('+enStop+'))?$','iu');
  const moveEn=new RegExp('^(?:move|assign|reassign)\\s+('+enNumber+')\\s+(?:'+tokensEnBus+'|of\\s+(?:them|those))\\s+(?:to|at|toward)\\s+'+enStop+'$','iu');
  const capText=new RegExp('^(?:(?:(?:把)?(?:每(?:辆|輛)(?:接驳车|接駁車|车|車)?|接驳车|接駁車|单车|單車)(?:的)?(?:容量|座位数|座位數)?|容量|座位数|座位數)\\s*(?:改为|改成|调到|調到|设成|設成|设为|設為|调整为|調整為|是)?\\s*|(?:每(?:辆|輛)(?:车|車)?)\\s*)?('+zhNumber+')\\s*(?:个|個)?\\s*(?:座位|座)(?:每(?:辆|輛)(?:车|車)?)?$','u');
  // 换成40座的车 / 改成40座 / 座位改为40: the same request as "switch to 40 seats".
  const capVerbZh=new RegExp('^(?:(?:把)?(?:车|車|接驳车|接駁車|车辆|車輛)?(?:都|全部|统一|統一)?\\s*(?:换成|換成|换为|換為|改成|改为|改為|换用|換用|改用|调成|調成|变成|變成|用)\\s*('+zhNumber+')\\s*(?:个|個)?\\s*(?:座位|座)(?:的)?(?:接驳车|接駁車|大巴|巴士|车型|車型|车|車)?|(?:座位|座位数|座位數|容量)\\s*(?:改为|改成|改為|调到|調到|设成|設成|设为|設為|调整为|調整為|变成|變成|换成|換成)\\s*('+zhNumber+')\\s*(?:个|個)?\\s*(?:座位|座)?)$','u');
  const capEn=new RegExp('^(?:(?:switch|change|set|increase|reduce)(?:\\s+(?:(?:the\\s+)?(?:shuttle\\s+)?capacity|to))?\\s+(?:to\\s+)?)?('+enNumber+')\\s+seats?(?:\\s+(?:per|on\\s+each)\\s+(?:bus|shuttle))?$','iu');
  const cnPeople=new RegExp('^(?:(?:共有|总共|總共|将有|將有|有|设为|設為|人数为|人數為|(?:把)?(?:人数|人數)(?:改成|改為|改为|调到|調到|调整为|調整為|变成|變成|设为|設為))\\s*)?'+zhNumber+'\\s*(?:名\\s*)?(?:人|观众|觀眾|游客|遊客|乘客)(?:\\s*(?:要|正|需要|将|將|准备|準備|等候|需|等|来|來|到|陆续|陸續|同时|同時|散场|散場|出场|出場|离|離|进|進|已|等着).*)?$','u');
  const enPeople=new RegExp('^(?:there\\s+(?:are|will\\s+be)\\s+|expect\\s+)?'+enNumber+'\\s+(?:people|attendees|visitors)(?:\\s+(?:need|are|will|arrive|leave|wait|left|depart).*)?$','iu');
  const cnCanonicalStop=s=>s?.replace(/東門/g,'东门').replace(/中心/g,'中央');
  const countCanonical=q=>String(number(q));
  function ordinary(part,start,lang){
    const s=cleanIntro(fold(part));
    const h=s.match(addZh);
    if(h){
      if(h[1]&&h[5]&&cnCanonicalStop(h[1])!==cnCanonicalStop(h[5]))return null;
      // Preserve the current grammar, normalize only wording the engine lacks.
      const newWording=/追加|加开|加開|^派$|減少|^減$/u.test(h[2])||/[輛台]/u.test(s)||/[東駁車]/u.test(s);
      if(!newWording)return part;
      return (h[1]||h[5]?'给'+cnCanonicalStop(h[1]||h[5]):'')+(/减|減|撤/u.test(h[2])?'减少':'增加')+countCanonical(h[3])+'辆接驳车';
    }
    if(cnCount.test(s)||moveZh.test(s)||cnPeople.test(s))return part;
    const cnCap=s.match(capText);
    if(cnCap)return /^每辆车\\d*座/u.test(s)||/^[0-9]+座$/u.test(s)?part:String(number(cnCap[1]))+'座';
    const cnCapVerb=s.match(capVerbZh);
    if(cnCapVerb)return String(number(cnCapVerb[1]??cnCapVerb[2]))+'座';
    const en=s.match(addEn);
    if(en){
      if(/^(?:add|send|remove)$/i.test(en[1])&&!/\bshuttles?\b/iu.test(s))return part;
      return (/remove|reduce/iu.test(en[1])?'Remove ':'Add ')+countCanonical(en[2])+' buses'+(en[3]?' to '+en[3]:'');
    }
    if(moveEn.test(s)||capEn.test(s)||enPeople.test(s))return part;
    if(!['zh','en'].includes(lang)){
      const localized=normal(s,lang)
        .replace(/(?<!\p{L})(?:et|y|и)\s*;/giu,';')
        .replace(/\s+(?:à\s+la|a\s+la|к|إلى)\s+/giu,' to ');
      const commands=localized.split(';').map(visible).filter(Boolean);
      if(commands.length && commands.every(x=>addEn.test(x)||moveEn.test(x)||capEn.test(x)||enPeople.test(x)))return part;
    }
    return null;
  }
  const eventContext=/(?:音乐节|音樂節|演唱会|演唱會|晚会|晚會|演出|球赛|球賽|散场|散場|游客|遊客|景点|景點|活动|活動|晚高峰|festival|concert|gala|sports match|rush.hour|attraction|visitors|spectacle|música|concierto|фестивал|مهرجان)/iu;
  const context=s=>eventContext.test(s)||railNames.test(s);
  const explicitUnsupported=/(?:自动驾驶|自動駕駛|免费停车|免費停車|票价|票價|收费|收費|加价|加價|建(?:桥|橋|站|路)|开(?:新线路|通新线)|開(?:新線路|通新線)|直升机|直升機|自行车道|自行車道|西门|西門|南门|南門|无人机|無人機|改乘比例|优先通行|優先通行|\b(?:fare|price|fees?|free parking|helicopters?|autonomous driving|bike lanes?|new (?:rail )?lines?|west gate|south gate|build a bridge)\b)/iu;
  const incidentModule=()=>typeof module==='undefined'?CityIncident:require('./incident.js');
  function scenarioAnchor(parts,start,strict){
    if(strict)return start;
    for(const part of parts){
      const m=fold(part).match(absolute);
      if(m&&context(part)&&!railOpen.test(part)&&!chainWeather.test(part)){
        const t=clock(m);
        if(Number.isInteger(t))return t;
      }
    }
    return start;
  }
  function timelineText(steps){
    let s=String(steps[0].at/60)+'分钟后';
    const label=x=>x===1?'暴雨':x===.25?'小雨':x===.5?'中雨':x===0?'无雨':null;
    if(!steps.every(x=>label(x.intensity)))return null;
    s+=label(steps[0].intensity);
    for(let i=1;i<steps.length;i++)s+='持续'+String((steps[i].at-steps[i-1].at)/60)+'分钟，然后'+label(steps[i].intensity);
    return s;
  }
  const resultFor=(part,start,anchor,lang,strict)=>{
    if(explicitUnsupported.test(part))return {unsupported:true};
    const rail=railInfo(part,start,anchor);
    if(rail)return rail;
    const rain=rainInfo(part,start,anchor,lang);
    if(rain)return rain;
    const simple=ordinary(part,start,lang);
    if(simple)return {text:simple};
    // Retain exact incident clauses only if their established parser consumes them.
    try{
      const found=incidentModule().parse(part);
      if(found && !/[\p{L}\p{N}]/u.test(found.rest))return {text:part,at:found.incident.at,incident:true};
    }catch{}
    if(!strict&&(context(part)||/\d{1,2}:\d{2}/u.test(part)))return {text:part};
    return {unsupported:true};
  };
  function plan(text,startSec,lang,options={}){
    const result={text:'',question:null,unsupported:[]};
    if(typeof text!=='string'||!text.trim())return {result,parts:[],questions:[]};
    const strict=options!=='scenario'&&options.strict!==false;
    const initial=Number.isInteger(startSec)?((startSec%day)+day)%day:0;
    const parts=segments(text,initial),start=scenarioAnchor(parts,initial,strict);
    const seen=[],questions=[],slots={reopen:[],close:[],rain:[],initial:[],incident:[]};
    let anchor=null;
    for(let index=0;index<parts.length;index++){
      const part=parts[index];
      const entry={...resultFor(part,start,anchor,lang,strict),part,index};
      if(entry.question){questions.push(entry);continue;}
      if(entry.unsupported){seen.push(entry);continue;}
      if(entry.reopen)slots.reopen.push(entry);
      if(entry.close)slots.close.push(entry);
      if(entry.plan)slots.rain.push(entry);
      if(entry.initial)slots.initial.push(entry);
      if(entry.incident)slots.incident.push(entry);
      seen.push(entry);
      if(Number.isInteger(entry.at)&&(entry.explicit||entry.at>0||entry.plan||entry.incident))anchor=entry.at;
    }
    result.question=questions[0]?.question??null;
    const dedupe=(list,key,canCombine=false)=>{
      if(list.length<2)return;
      const distinct=new Map();
      for(const entry of list){
        const sig=key(entry);
        if(distinct.has(sig))entry.discard=true;
        else distinct.set(sig,entry);
      }
      if(distinct.size<=1)return;
      const retained=[...distinct.values()];
      if(canCombine&&retained.every(x=>x.plan.length===1)&&retained.every((x,i)=>!i||retained[i-1].at<x.at)){
        const merged=timelineText(retained.map(x=>x.plan[0]));
        if(merged){
          try{
            const parsed=rainLegacy(merged,'zh');
            if(parsed&&parsed.plan.length===retained.length){
              retained[0].text=merged;
              retained.slice(1).forEach(x=>x.discard=true);
              return;
            }
          }catch{}
        }
      }
      retained.forEach(entry=>{entry.unsupported=true;});
    };
    if(slots.close.length&&slots.reopen.some(x=>x.at===0)){
      for(const entry of [...slots.close,...slots.reopen])entry.unsupported=true;
    }
    dedupe(slots.reopen,x=>x.at);
    dedupe(slots.close,x=>x.at);
    dedupe(slots.rain,x=>JSON.stringify(x.plan),true);
    dedupe(slots.initial,x=>x.text);
    dedupe(slots.incident,x=>x.text);
    for(const x of seen)if(x.unsupported&&!x.discard)result.unsupported.push(x.part);
    result.text=seen.filter(x=>!x.discard&&!x.unsupported).map(x=>x.text).filter(Boolean).join('; ');
    return {result,parts,questions,start};
  }
  const prepare=(text,start,lang,options)=>plan(text,start,lang,options).result;
  function resolve(draft,answer,startSec,lang,options){
    if(typeof answer!=='string')return null;
    const {parts,questions,start}=plan(draft,startSec,lang,options);
    const question=questions[0];
    if(!question)return null;
    const input=visible(fold(answer)).replace(/^(?:就|那就|大概|差不多|about\s+)/iu,'');
    const bare=new RegExp('^('+zhNumber+'|'+enNumber+')\\s*('+zhUnit+'|'+enUnit+')$','iu');
    const m=input.match(bare), t=timing(input,start,null);
    const at=m?amount(m[1],m[2]):t&&!t.follow&&!strip(input,t.m)?t.at:null;
    if(!goodTime(at))return null;
    let replacement;
    if(question.question==='railWhen'||(question.question==='relativeTo'&&looksRail(question.part)))replacement=canonRail(at);
    else if(question.rainWord)replacement=canonRain(at,question.rainWord);
    else if(question.question==='relativeTo' && chainWeather.test(question.part)){
      const old=timing(fold(question.part),start,null);
      if(old)replacement=canonRain(at,'')+strip(fold(question.part),old.m);
    }
    if(!replacement)return null;
    const check=resultFor(replacement,start,null,lang,options?.strict!==false);
    if(check.unsupported||check.question)return null;
    return parts.map((x,i)=>i===question.index?replacement:x).join('; ');
  }
  return {prepare,resolve};
})();
if(typeof module!=='undefined')module.exports=CityNatural;

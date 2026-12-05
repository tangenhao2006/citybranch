'use strict';

const CityAdvisor=(()=>{
  const engine=typeof module==='undefined'?CityEngine:require('./engine.js');
  const phrases=typeof module==='undefined'?CityPhraseInput:require('./phrase-input.js');
  const cap=6;
  const zh=new Map(Object.entries({零:0,〇:0,一:1,两:2,兩:2,二:2,三:3,四:4,五:5,六:6,七:7,八:8,九:9,十:10}));
  const words={
    en:['zero','one','two','three','four','five','six','seven','eight','nine','ten'],
    fr:['zéro','une?|un','deux','trois','quatre','cinq','six','sept','huit','neuf','dix'],
    es:['cero','uno?|una','dos','tres','cuatro','cinco','seis','siete','ocho','nueve','diez'],
    ru:['ноль','один|одну','два|две','три','четыре','пять','шесть','семь','восемь','девять','десять'],
    ar:['صفر','واحد|واحدة','اثنان|اثنتان|اثنتين|اثنين','ثلاثة|ثلاث','أربعة|أربع','خمسة|خمس','ستة|ست','سبعة|سبع','ثمانية|ثمان','تسعة|تسع','عشرة|عشر']
  };
  const grammar={
    en:[String.raw`(?:up\s+to|at\s+most|no\s+more\s+than|max(?:imum)?(?:\s+of)?)[\s:]+(?:add(?:ing)?\s+)?`,String.raw`\s+(?:extra\s+|additional\s+|more\s+)?(?:shuttles?|bus(?:es)?|vehicles?)\b`],
    fr:[String.raw`(?:jusqu['’]à|au\s+maximum|au\s+plus|pas\s+plus\s+de)[\s:]+(?:ajouter\s+)?`,String.raw`\s+(?:navettes?|bus)\b`],
    es:[String.raw`(?:hasta|como\s+m[aá]ximo|no\s+m[aá]s\s+de)[\s:]+(?:a[nñ]adir\s+)?`,String.raw`\s+(?:autob[uú]s|autobuses|buses|navetas?)\b`],
    ru:[String.raw`(?:до|не\s+более|максимум)[\s:]+(?:добавить\s+)?`,String.raw`\s+автобус\p{L}*(?!\p{L})`],
    ar:[String.raw`(?:حتى|بحد\s+(?:أقصى|اقصى)|على\s+الأكثر|ما\s+لا\s+يزيد\s+عن)[\s:]+(?:إضافة\s+)?`,String.raw`\s+(?:حافل\p{L}*|مركب\p{L}*)(?!\p{L})`]
  };
  const bad=(code)=>Object.assign(new Error(code),{code});
  function checkBudget(n) {
    if(!Number.isInteger(n) || n<0 || n>cap) throw bad('advisorRange');
    return n;
  }
  const chineseDigits=String.raw`[+-]?\d+(?:[.,]\d+)?|[零〇一两兩二三四五六七八九十百]+`;
  const stopZh=String.raw`中央(?:接驳站|接駁站|站)?|中心(?:接驳站|接駁站|站)?|东门|東門|北门|北門`;
  const stopEn=String.raw`central(?: shuttle)? (?:hub|stop|station)|(?:east|north) gate`;
  function numeric(q,lang) {
    if(/^[+-]?\d+(?:[.,]\d+)?$/u.test(q)) return Number(q.replace(',','.'));
    if(lang!=='zh') return words[lang]?.findIndex(w=>new RegExp('^(?:'+w+')$','iu').test(q)) ?? -1;
    if(zh.has(q)) return zh.get(q);
    if(q.includes('百') || q.includes('十')){
      const m=q.match(/^([一两兩二三四五六七八九])?百([零〇一两兩二三四五六七八九]?)(十)?([零〇一两兩二三四五六七八九]?)$/u);
      if(m) return (zh.get(m[1])??1)*100+(m[3]?(zh.get(m[2])??1)*10+(zh.get(m[4])??0):(zh.get(m[2])??0)*10+(zh.get(m[4])??0));
      const t=q.match(/^([一两兩二三四五六七八九])?十([一两兩二三四五六七八九])?$/u);
      if(t) return (zh.get(t[1])??1)*10+(zh.get(t[2])??0);
    }
    return NaN;
  }
  function station(name) {
    return !name || /(?:全场|全城|总队伍|整体|total|combined|overall)/u.test(name)?null:
      /(?:东|東|east)/u.test(name)?1 : /(?:北|north)/u.test(name)?2 : 0;
  }
  function parseBudget(s,language) {
    const cn=s.match(new RegExp('(?:最多|至多|不超过|只能|不多于)\\s*(?:(?:可以|能)\\s*)?(?:(?:再|只)?(?:增派|增加|加派|新增|加|派)\\s*)?('+chineseDigits+')\\s*(?:辆|輛)(?:接驳车|接駁車|公交车|巴士|车|車)?','u'));
    if(cn) return {budget:checkBudget(numeric(cn[1],'zh')),match:cn,lang:'zh'};
    for(const lang of new Set([language,'en'])) {
      if(!grammar[lang]) continue;
      const [a,b]=grammar[lang];
      const m=s.match(new RegExp(a+'([+-]?\\d+(?:[.,]\\d+)?|'+words[lang].join('|')+')'+b,'iu'));
      if(m) return {budget:checkBudget(numeric(m[1],lang)),match:m,lang};
    }
    return null;
  }
  const clean=(x)=>x.trim().replace(/^[\s,，;；。！？!?:：、.]+|[\s,，;；。！？!?:：、.]+$/gu,'');
  const nEn=String.raw`[+-]?\d+(?:[.,]\d+)?|`+words.en.join('|');
  const zhQueue=new RegExp('^(?:让|把|将|要求|保持)?\\s*('+stopZh+'|全场|全城|整体|总队伍)?(?:的)?\\s*(?:峰值|最大)?(?:排队(?:人数|峰值|高峰)?|队伍(?:人数|峰值)?|峰值排队人数|队列(?:人数|峰值)?)(?:的)?\\s*(?:不得超过|不能超过|不超过|不高于|不多于|最多|至多|上限为|上限是|≤|<=)\\s*('+chineseDigits+')\\s*(?:人(?:以内)?|名(?:以内)?)?$','u');
  const zhBuses=new RegExp('^('+stopZh+')\\s*(?:的)?\\s*(?:(至少|最少|必须|需要|最多|至多|不超过|不能超过|不多于)\\s*(?:要|再)?\\s*(?:增派|增加|加派|新增|加|派)?|(?:增派|增加|加派|新增|加|派)\\s*(至少|最少|最多|至多|不超过|不能超过|不多于))\\s*('+chineseDigits+')\\s*(?:辆|輛)(?:接驳车|接駁車|公交车|巴士|车|車)?$','u');
  const zhNone=new RegExp('^('+stopZh+')\\s*(?:[:：]\\s*)?(?:不能|不可以|不要|不准|不得|禁止|不允许|无需|不)(?:再)?(?:增派|增加|加派|新增|加|派)(?:任何)?(?:接驳车|接駁車|公交车|巴士|车|車|车辆|車輛)?$','u');
  const enQueue=new RegExp('^(?:keep|limit|cap)?\\s*(?:the\\s+)?(?:(?<before>'+stopEn+'|total|combined|overall)(?:\\s+|[’\']s\\s+))?(?:(?:peak|maximum)\\s+)?(?:queues?|queue (?:length|peak)|line length|people waiting)(?:\\s+(?:at|for|across)\\s+(?:the\\s+)?(?<after>'+stopEn+'|all stops))?\\s*(?:must\\s+be\\s+|should\\s+be\\s+|is\\s+|to\\s+|of\\s+)?(?:no\\s+more\\s+than|at\\s+most|up\\s+to|no\\s+higher\\s+than|<=|≤)?\\s*(?<n>'+nEn+')(?:\\s+(?:people|persons|passengers|riders))?$','iu');
  const enNone=new RegExp('^(?:do not add|don[’\']t add|no|zero)\\s*(?:any\\s+)?(?:additional\\s+|new\\s+|extra\\s+)?(?:buses?|shuttles?|vehicles?)?\\s*(?:can be added\\s*)?(?:at|to|for)\\s+(?:the\\s+)?('+stopEn+')$|^(?:the\\s+)?('+stopEn+')\\s+(?:cannot|can[’\']t|must not|should not|gets? no|has no)\\s*(?:(?:receive|get|have|take|add)\\s+)?(?:any\\s+)?(?:additional\\s+|new\\s+|extra\\s+)?(?:buses?|shuttles?|vehicles?)?$','iu');
  const enBuses=new RegExp('^(?:(?:add|assign|allocate|send|give)\\s+)?(?<bound>at least|at most|no more than|up to|max(?:imum)?(?: of)?|minimum(?: of)?)\\s+(?<n>'+nEn+')\\s+(?:additional\\s+|extra\\s+|new\\s+)?(?:buses?|shuttles?|vehicles?)\\s+(?:at|to|for)\\s+(?:the\\s+)?(?<stop>'+stopEn+')$|^(?:the\\s+)?(?<stopFirst>'+stopEn+')\\s*(?::\\s*)?(?:(?:can receive|can have|must receive|should receive|gets?|receives?|has)\\s+)?(?<boundFirst>at least|at most|no more than|up to|max(?:imum)?(?: of)?|minimum(?: of)?)\\s+(?<nFirst>'+nEn+')\\s+(?:additional\\s+|extra\\s+|new\\s+)?(?:buses?|shuttles?|vehicles?)$','iu');
  function ruleFor(text,lang){
    function amount(raw,max){
      const n=numeric(raw,lang);
      if(!Number.isInteger(n)||n<0||n>max) throw bad('advisorMixed');
      return n;
    }
    if(lang==='zh'){
      let m=text.match(zhNone);
      if(m) return {type:'stationMax',station:station(m[1]),n:0};
      m=text.match(zhBuses);
      if(m) return {type:/^(?:至少|最少|必须|需要)/u.test(m[2]||m[3])?'stationMin':'stationMax',station:station(m[1]),n:amount(m[4],30)};
      m=text.match(zhQueue);
      if(m) return {type:'queueMax',station:station(m[1]),n:amount(m[2],2500)};
    }
    if(lang==='en'){
      let m=text.match(enNone);
      if(m) return {type:'stationMax',station:station(m[1]||m[2]),n:0};
      m=text.match(enBuses);
      if(m) return {type:/^(?:at least|minimum)/u.test(m.groups.bound||m.groups.boundFirst)?'stationMin':'stationMax',station:station(m.groups.stop||m.groups.stopFirst),n:amount(m.groups.n||m.groups.nFirst,30)};
      m=text.match(enQueue);
      if(m) return {type:'queueMax',station:m.groups.after==='all stops'?null:station(m.groups.before||m.groups.after),n:amount(m.groups.n,2500)};
    }
    return null;
  }
  function goal(text,lang){
    if(lang==='zh'){
      if(/^(?:(?:请|尽量|目标是)\s*)*(?:最小化|降低|减少|缩短|最小|最短)(?:全城|全部|总|整体|全场)?(?:的)?(?:排队峰值|峰值队伍|最大排队人数|峰值排队人数|峰值队伍人数|排队人数峰值)$/u.test(text) ||
        /^(?:让|使)(?:队伍峰值|排队峰值|峰值队伍|最大排队人数)(?:尽量|越)?(?:小|短|少)(?:越好|一点)?$/u.test(text)) return 'peak';
      if(/^(?:(?:请|尽量|目标是)\s*)*(?:最小化|缩短|降低|减少)(?:最长|最大|最久)(?:个人|乘客)?(?:排队)?等待(?:时间|时长)?$/u.test(text)) return 'wait';
      if(/^(?:(?:请|尽量|目标是|让|使)\s*)*(?:缩短最后一[位名个]乘客的等待(?:时间)?|(?:最后一[位名个](?:乘客|观众|人))(?:尽早|尽快|最早|尽可能早(?:地)?)?(?:上车|登车|离开)|(?:完成接驳上车|完成上车|完成接驳)(?:最快)?|尽快完成上车)$/u.test(text)) return 'last';
      if(/^(?:怎么|如何|怎样)(?:分配|调度|安排)(?:(?:才|可以)?能)?(?:让(?:人|大家|所有人)(?:更快|尽快|最快)离开|(?:更快|尽快|最快)完成(?:接驳|上车)|(?:最好|最合适))?$/u.test(text)) return 'last';
    }
    if(lang==='en'){
      if(/^(?:(?:please|try to|the goal is to)\s+)*(?:minimi[sz]e|reduce|lower|shrink)\s+(?:the\s+)?(?:(?:total|combined|overall)\s+)?(?:peak (?:queue(?: length| size)?|line length)|(?:maximum|largest|longest) queue(?: length| size)?)$/iu.test(text)) return 'peak';
      if(/^(?:(?:please|try to|the goal is to)\s+)*(?:minimi[sz]e|reduce|shorten)\s+(?:the\s+)?(?:maximum|longest|worst(?:-case)?)\s+(?:individual\s+|passenger\s+)?(?:queue\s+)?wait(?:ing)?(?:\s+time)?$/iu.test(text)) return 'wait';
      if(/^(?:(?:please|try to|the goal is to)\s+)*(?:(?:minimi[sz]e|reduce)\s+(?:the\s+)?(?:last|final)\s+boarding(?: time)?|finish boarding (?:as early as possible|fastest|early)|(?:get|have|let)\s+(?:the\s+)?last\s+(?:passenger|rider)\s+board (?:as early as possible|earliest|sooner)|how should i (?:allocate|distribute|assign)(?: them| the buses)?(?: to finish boarding (?:fastest|earlier|as early as possible)| so (?:the )?last passenger boards (?:earliest|as early as possible))?)$/iu.test(text)) return 'last';
    }
    const plain={
      fr:/^comment terminer l[’']embarquement le plus tôt possible$/iu,
      es:/^cómo acabar de embarcar antes$/iu,
      ru:/^как быстрее завершить посадку$/iu,
      ar:/^كيف أوزعها لإنهاء صعود الركاب أسرع$/iu
    };
    return plain[lang]?.test(text)?'last':null;
  }
  function parseRequest(text,language) {
    const s=String(text).normalize('NFKC').toLowerCase().replace(/[٠-٩۰-۹]/g,c=>String(c.charCodeAt(0)&15));
    const input=parseBudget(s,language);
    if(!input) return null;
    const {budget,match,lang}=input;
    const before=clean(s.slice(0,match.index));
    const budgetLeads={
      zh:/^(?:如果|假如|假设|现有方案上|请问|帮我|我想|我们|可以|只考虑|计划|帮我规划|请)*(?:再|能)?$/u,
      en:/^(?:(?:with|for|if i can add|if we can add|add|adding|allocate|recommend a plan with|recommend a plan for)\s*)?$/u,
      fr:/^(?:avec|ajouter)?$/u, es:/^(?:con|añade|añadir)?$/u, ru:/^(?:добавить)?$/u, ar:/^(?:أضف|إضافة|مع)?$/u
    };
    if(!budgetLeads[lang].test(before)) throw bad('advisorMixed');
    const remainder=clean(s.slice(match.index+match[0].length));
    let clauses;
    if(lang==='zh'){
      clauses=remainder.split(/(?<!\d)[,，](?!\d)|[;；。！？!?、]|\s*(?:并且|同时|但(?:是)?|然后|且|并)(?=\s*(?:中央|中心|东门|東門|北门|北門|尽量|目标|让|把|全场|全城|整体|峰值|减少|降低|最小化))/u)
        .map(x=>clean(x).replace(/^(?:但(?:是)?|同时|并且|且|然后|并|另外)\s*/u,''));
    }else{
      clauses=remainder.split(/(?<!\d)[,，](?!\d)|[;；。！？!?¿؟،]|\b(?:and|but|while)\b(?=\s+(?:the\s+|east|north|central|no|at|keep|limit|do not|minimi[sz]e|reduce|lower|finish|get))/iu)
        .map(x=>clean(x).replace(/^(?:and|but|while|then)\b\s*/iu,''));
    }
    let objective=null;
    const rules=[];
    for(const raw of clauses){
      const clause=clean(raw);
      if(!clause) continue;
      // French, Spanish, Russian and Arabic clauses are read through their English form.
      const english=['fr','es','ru','ar'].includes(lang)?phrases.advisorClause(clause):null;
      const rule=ruleFor(clause,lang)??(english&&ruleFor(english,'en'));
      if(rule){rules.push(rule);continue;}
      const next=goal(clause,lang)??(english&&goal(english,'en'));
      if(!next||(objective&&objective!==next)) throw bad('advisorMixed');
      objective=next;
    }
    return {budget,objective:objective||'last',rules};
  }
  function parse(text,language){return parseRequest(text,language)?.budget ?? null;}
  function filterAllocations(candidates,request){
    return candidates.filter(item=>request.rules.every(r=>
      r.type==='stationMin' ? item.add[r.station]>=r.n :
      r.type==='stationMax' ? item.add[r.station]<=r.n : true));
  }
  function satisfiesMetrics(candidate,request){
    return request.rules.every(r=>r.type!=='queueMax'||
      (r.station===null?candidate.peak:candidate.peakByStop[r.station])<=r.n);
  }
  function allocations(fleet,budget) {
    const allowed=Math.min(checkBudget(budget),30-fleet.reduce((a,b)=>a+b,0));
    const candidates=[];
    for(let total=0;total<=allowed;total++){
      for(let central=0;central<=total;central++){
        for(let east=0;east<=total-central;east++){
          const add=[central,east,total-central-east];
          candidates.push({add,added:total,fleet:fleet.map((n,i)=>n+add[i])});
        }
      }
    }
    return candidates;
  }
  function evaluate(candidate,config,crowd,venue) {
    const sim=engine.simulate({...config,fleet:candidate.fleet},crowd,venue,{summaryOnly:true});
    return {...candidate,remaining:sim.remaining,last:sim.lastBoard,peak:sim.peakTotal,peakByStop:sim.peak,maxWait:sim.maxWait};
  }
  function compare(a,b) {
    // Never count stranding riders as a faster plan. If no tested plan can
    // finish, prioritise serving as many riders as possible.
    return a.remaining-b.remaining ||
      (a.remaining===0 ? (a.last??0)-(b.last??0) : 0) ||
      a.added-b.added || a.peak-b.peak ||
      a.add[0]-b.add[0] || a.add[1]-b.add[1] || a.add[2]-b.add[2];
  }
  function rank(request){
    if(request.objective==='last') return compare;
    const key=request.objective==='peak'?'peak':'maxWait';
    return (a,b)=>a.remaining-b.remaining ||
      (a.remaining===0 || key==='peak' ? (a[key]??0)-(b[key]??0) : 0) ||
      a.added-b.added || compare(a,b);
  }
  return {parse,parseRequest,allocations,filterAllocations,satisfiesMetrics,evaluate,compare,rank,cap};
})();
if(typeof module!=='undefined') module.exports=CityAdvisor;

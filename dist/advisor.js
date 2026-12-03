'use strict';

const CityAdvisor=(()=>{
  const engine=typeof module==='undefined'?CityEngine:require('./engine.js');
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
  function parse(text,language) {
    const s=text.normalize('NFKC').toLowerCase().replace(/[٠-٩۰-۹]/g,c=>String(c.charCodeAt(0)&15));
    const cn=s.match(/(?:最多|至多|不超过|只能|不多于)\s*(?:(?:可以|能)\s*)?(?:(?:再|只)?(?:增派|增加|加派|新增|加|派)\s*)?([+-]?\d+(?:[.,]\d+)?|[零〇一两兩二三四五六七八九十百]+)\s*(?:辆|輛)(?:接驳车|接駁車|公交车|巴士|车|車)?/u);
    let n;
    if(cn) {
      const q=cn[1];
      n=zh.has(q)?zh.get(q):Number(q.replace(',','.'));
    } else {
      for(const lang of new Set([language,'en'])) {
        if(!grammar[lang]) continue;
        const [a,b]=grammar[lang], nums=words[lang];
        const expr=new RegExp(a+'([+-]?\\d+(?:[.,]\\d+)?|'+nums.join('|')+')'+b,'iu');
        const m=s.match(expr);
        if(m){
          const q=m[1];
          const candidate=Number(q.replace(',','.'));
          n=Number.isNaN(candidate)?nums.findIndex(w=>new RegExp('^(?:'+w+')$','iu').test(q)):candidate;
          break;
        }
      }
    }
    if(n===undefined) return null;
    // A budget applies to added buses only. Don't silently apply unrelated
    // weather / station constraints in the same command.
    if(/(?:\b(?:reopen|close|move|remove)\b|恢复地铁|关闭地铁|撤掉|车去东门|车到北门|车到东门|\b(?:east|north)\s+gate\s+only\b)/u.test(s)) throw bad('advisorMixed');
    return checkBudget(n);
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
    return {...candidate,remaining:sim.remaining,last:sim.lastBoard,peak:sim.peakTotal};
  }
  function compare(a,b) {
    // Never count stranding riders as a faster plan. If no tested plan can
    // finish, prioritise serving as many riders as possible.
    return a.remaining-b.remaining ||
      (a.remaining===0 ? (a.last??0)-(b.last??0) : 0) ||
      a.added-b.added || a.peak-b.peak ||
      a.add[0]-b.add[0] || a.add[1]-b.add[1] || a.add[2]-b.add[2];
  }
  return {parse,allocations,evaluate,compare,cap};
})();
if(typeof module!=='undefined') module.exports=CityAdvisor;

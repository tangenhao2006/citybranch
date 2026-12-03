'use strict';

const CityRailTiming=(()=>{
  const subject=String.raw`(?:rail(?: station| service)?|the subway|subway|the metro|metro|trains?|地铁|地鐵|轨道交通|軌道交通|铁路|鐵路|车站|車站)`;
  const zhAction=String.raw`(?:恢[复復](?:运行|運行|运营|營運|服務|服务|通车|通車)?|重[开開]|重新[开開]放)`;
  const zhNumber=String.raw`([0-9]+(?:\.\d+)?|[零〇一二两兩三四五六七八九十百]+|半)`;
  const unit=String.raw`(分钟|分鐘|分|小时|小時)`;
  const zhBefore=new RegExp(String.raw`(?<![\p{N}+.−-])`+zhNumber+String.raw`\s*`+unit+String.raw`\s*(?:之|以)?[后後]\s*,?\s*(?:`+zhAction+String.raw`\s*`+subject+'|'+subject+String.raw`\s*`+zhAction+')','u');
  const zhAfter=new RegExp(subject+String.raw`\s*`+zhNumber+String.raw`\s*`+unit+String.raw`\s*(?:之|以)?[后後]\s*`+zhAction,'u');
  const enBefore=new RegExp(String.raw`\b(?:in|after)\s+(\d+(?:\.\d+)?)\s*(mins?|minutes?|h|hours?)\b\s*,?\s*(?:reopen\s+(?:the\s+)?`+subject+'|'+subject+String.raw`\s+(?:reopens?|resumes?))`,'iu');
  const enAfter=new RegExp(String.raw`\b(?:reopen\s+(?:the\s+)?`+subject+'|'+subject+String.raw`\s+(?:reopens?|resumes?))\s+(?:in|after)\s+(\d+(?:\.\d+)?)\s*(mins?|minutes?|h|hours?)\b`,'iu');
  const localPatterns=[
    /\bdans\s+(\d+)\s*(minutes?|heures?)\s*[,;]?\s*(?:rouvrir|réouvrir|rétablir)\s+(?:le\s+)?métro/iu,
    /\b(?:en|dentro de)\s+(\d+)\s*(minutos?|horas?)\s*[,;]?\s*(?:reabrir|restablecer)\s+(?:el\s+)?metro/iu,
    /через\s+(\d+)\s*(минут[уаы]?|час(?:а|ов)?)\s*[,;]?\s*(?:открыть|восстановить)\s+метро/iu,
    /بعد\s+(\d+)\s*(دقائق|دقيقة|ساعة|ساعات)\s*[,،;]?\s*(?:افتح|أعد فتح|إعادة فتح)\s+المترو/iu
  ];
  const allPatterns=[zhBefore,zhAfter,enBefore,enAfter,...localPatterns];
  function quantity(text){
    if(text==='半') return .5;
    if(/^\d/.test(text)) return Number(text);
    const digits='零一二三四五六七八九';
    let total=0,n=0;
    for(const c of text){
      if(c==='十'||c==='百'){total+=(n||1)*(c==='十'?10:100);n=0;}
      else n=c==='两'||c==='兩'?2:c==='〇'?0:digits.indexOf(c);
    }
    return total+n;
  }
  function parse(text){
    const norm=text.normalize('NFKC').replace(/[٠-٩۰-۹]/g,d=>String(d.charCodeAt(0)&15));
    const hit=allPatterns.map(r=>norm.match(r)).find(Boolean);
    if(!hit) return null;
    const at=quantity(hit[1])*(/小[时時]|^h|^час|^ساع/i.test(hit[2])?3600:60);
    const trim=s=>s.replace(/^[\s,.;:，。；：]+|[\s,.;:，。；：]+$/gu,'');
    const rest=[trim(norm.slice(0,hit.index)),trim(norm.slice(hit.index+hit[0].length))].filter(Boolean).join('; ');
    if(!Number.isInteger(at)||at<0||at>=7200||allPatterns.some(r=>r.test(rest))) {
      throw Object.assign(new Error('railTimingError'),{code:'railTimingError'});
    }
    return {at,rest};
  }
  return {parse};
})();
if(typeof module!=='undefined') module.exports=CityRailTiming;

'use strict';

const CityIncident=(()=>{
  const limit=7200;
  const types=new Set(['crash','road','exit']);
  const bad=()=>Object.assign(new Error('incidentInvalid'),{code:'incidentInvalid'});
  function valid(value){
    if(value===undefined)return true;
    return value!==null&&typeof value==='object'&&types.has(value.type)&&
      [0,1,2].includes(value.target)&&Number.isInteger(value.at)&&value.at>=0&&value.at<limit&&
      (value.end===null||(Number.isInteger(value.end)&&value.end>value.at&&value.end<=limit));
  }
  const active=(incident,time)=>Boolean(incident && time>=incident.at && (incident.end===null||time<incident.end));

  const cnNumeral='(?:[+-]?\\d+(?:\\.\\d+)?|[零〇一二两兩三四五六七八九十百]+|半)';
  const zhDigits={零:0,〇:0,一:1,二:2,两:2,兩:2,三:3,四:4,五:5,六:6,七:7,八:8,九:9};
  const enDigits={zero:0,one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10,eleven:11,twelve:12,
    thirteen:13,fourteen:14,fifteen:15,sixteen:16,seventeen:17,eighteen:18,nineteen:19,twenty:20,thirty:30,forty:40,fifty:50,sixty:60,ninety:90,half:.5,a:1,an:1};
  const enNumeral='(?:[+-]?\\d+(?:\\.\\d+)?|(?:'+Object.keys(enDigits).join('|')+')(?:[- ](?:one|two|three|four|five|six|seven|eight|nine))?)';
  const cnUnits='分钟|分鐘|分|小时|小時|秒钟|秒鐘|秒';
  const enUnits='minutes?|mins?|hours?|hrs?|seconds?|secs?';
  const cnStart=[
    new RegExp('(?:第|在|开场(?:后|後)|開場(?:后|後)|开赛后|開賽後|开(?:始|始後|始后)后)\\s*('+cnNumeral+')\\s*('+cnUnits+')(?:\\s*(?:时|時|后|後))?','iu'),
    new RegExp('('+cnNumeral+')\\s*('+cnUnits+')\\s*(?:之|以)?[后後]','iu')
  ];
  const enStart=[
    new RegExp('\\b(?:at minute|after|in)\\s+('+enNumeral+')\\s*('+enUnits+')\\b','iu'),
    new RegExp('\\bat\\s+minute\\s+('+enNumeral+')(?![-+\\d.])','iu'),
    new RegExp('\\b('+enNumeral+')\\s*('+enUnits+')\\s+(?:later|into the simulation)\\b','iu')
  ];
  const cnDuration=new RegExp('(?:持[续續]|[维維]持|[长長][达達]|预计|預計|封闭|封閉|关闭|關閉|封路)\\s*('+cnNumeral+')\\s*('+cnUnits+')(?!\\s*(?:之|以)?[后後])','iu');
  const cnReopenDuration=new RegExp('(?:持[续續]|[维維]持|封闭|封閉|关闭|關閉|封路)\\s*('+cnNumeral+')\\s*('+cnUnits+')\\s*(?:之|以)?[后後](?:恢复通车|恢復通車|恢复开放|恢復開放|恢复|恢復|重新开放|重新開放|开放|開放)','iu');
  const enDuration=new RegExp('\\b(?:for|lasting(?:\\s+for)?|lasts?(?:\\s+for)?|remains? closed for)\\s+('+enNumeral+')\\s*('+enUnits+')\\b','iu');

  function quantity(q) {
    q=q.toLowerCase();
    if(/^[+-]?\d+(?:\.\d+)?$/u.test(q))return Number(q);
    if(q==='半')return .5;
    if(Object.hasOwn(enDigits,q))return enDigits[q];
    if(/^[a-z]+[- ][a-z]+$/u.test(q)){
      const [a,b]=q.split(/[- ]/u);
      return (enDigits[a]??NaN)+(enDigits[b]??NaN);
    }
    let total=0, next=0;
    for(const c of q){
      if(c==='十'||c==='百'){total+=(next||1)*(c==='十'?10:100);next=0;}
      else if(Object.hasOwn(zhDigits,c))next=zhDigits[c];
      else return NaN;
    }
    return total+next;
  }
  function toSeconds(match,defaultUnit='minute') {
    const unit=match[2]||defaultUnit;
    const n=quantity(match[1])*(/时|時|hour|hr/u.test(unit)?3600:/秒|sec/u.test(unit)?1:60);
    if(!Number.isFinite(n)||n<0||Math.abs(Math.round(n)-n)>1e-6||n>limit)throw bad();
    return Math.round(n);
  }
  const roadWords=/(?:道路|马路|馬路|路段|支路|街道|车道|車道|封路)|\b(?:roads?|streets?|lanes?|roadblocks?)\b/iu;
  const closureWords=/(?:封闭|封閉|封锁|封鎖|关闭|關閉|关上|關上|封路|阻断|阻斷|无法通行|無法通行|禁行)|\b(?:clos(?:e|ed|ing|ure)|shut|block(?:ed|ing|age)?|unavailable)\b/iu;
  const crashWords=/(?:车祸|車禍|交通事故|车辆事故|車輛事故|车辆碰撞|車輛碰撞|撞车|撞車)|\b(?:crash(?:es)?|car accident|traffic accident|vehicle collision|traffic collision|collision)\b/iu;
  const exitWords=/(?:出口|出入口|门口|門口|闸口|閘口|东门|東門|北门|北門|中门|中門|主门|主門)|\b(?:exits?|gates?)\b/iu;
  const targets=[
    /(?:中央(?:接驳站|接駁站|站|门|門|出口)?|中心(?:接驳站|接駁站|站|门|門|出口)?|中门|中門|主出口|主门|主門)|\b(?:central|main)(?:\s+(?:shuttle|venue))?\s+(?:gate|hub|station|stop|exit|road|street)\b/iu,
    /(?:东门|東門|东出口|東出口|东侧出口|東側出口|东侧大门|東側大門)|\b(?:east|eastern)(?:\s+side)?\s+(?:gate|exit|stop|road|street)\b/iu,
    /(?:北门|北門|北出口|北侧出口|北側出口|北侧大门|北側大門)|\b(?:north|northern)(?:\s+side)?\s+(?:gate|exit|stop|road|street)\b/iu
  ];
  function kind(s){
    if(crashWords.test(s))return 'crash';
    const close=closureWords.test(s);
    if(close&&roadWords.test(s))return 'road';
    if(close&&exitWords.test(s))return 'exit';
    return null;
  }
  const clean=s=>s.trim().replace(/^[,，;；。.!！?？:：\s]+|[,，;；。.!！?？:：\s]+$/gu,'');
  const onset=s=>[...cnStart,...enStart].map(r=>s.match(r)).find(Boolean);
  const duration=s=>s.match(cnReopenDuration)||s.match(cnDuration)||s.match(enDuration);
  const obviousDuration=/^(?:持[续續]|[维維]持|[长長][达達]|预计|預計|for\b|lasts?\b|lasting\b)/iu;
  const obviousOnset=/(?:第|之后|之後|以后|以後|开场后|開場後)\s*(?:几|幾)|(?:\b(?:minutes?|hours?|seconds?)\s+later\b)|\b(?:after|in)\s+(?:some|a few)\s+(?:minutes?|hours?)\b/iu;
  const extra=/(?:下雨|暴雨|小雨|晴天|增加.*辆|加\s*[\d一二两三四五六七八九]+\s*辆|恢复地铁|地铁停运|\d+\s*(?:人|people|seats)|\b(?:reopen the metro|add\s+\w+\s+(?:buses|shuttles)|heavy rain|light rain)\b)/iu;
  function parse(text){
    if(typeof text!=='string')return null;
    const s=text.normalize('NFKC').replace(/[٠-٩۰-۹]/g,c=>String(c.charCodeAt(0)&15));
    // Retain any unrelated scenario clause; commas embedded in numerals
    // (notably 1,200 attendees) and periods in fractions are not separators.
    const chunks=s.split(/(?<!\d),|,(?!\d)|[，；;。！？!?]|(?<!\d)\.|\.(?!\d)/u).map(clean).filter(Boolean);
    const ids=chunks.map(kind).flatMap((k,i)=>k?[i]:[]);
    if(!ids.length)return null;
    if(ids.length!==1)throw bad();
    const i=ids[0], clause=chunks[i];
    const type=kind(clause);
    const targetList=targets.flatMap((regex,j)=>regex.test(clause)?[j]:[]);
    if(targetList.length!==1)throw bad();
    if(extra.test(clause))throw bad();
    const taken=new Set([i]);
    let span=duration(clause);
    const timingClause=span?clause.replace(span[0],''):clause;
    let start=onset(timingClause);
    if(!start && i>0){
      const cand=onset(chunks[i-1]);
      if(cand && !clean(chunks[i-1].replace(cand[0],''))){
        start=cand;taken.add(i-1);
      }
    }
    if(!span && i+1<chunks.length){
      const next=chunks[i+1];
      const cand=duration(next);
      if(cand && (!clean(next.replace(cand[0],'')) ||
        /^(?:后恢复|後恢復|后开放|後開放|后恢复通车|後恢復通車|then reopen(?:s)?|until it reopen(?:s)?)$/iu.test(clean(next.replace(cand[0],''))))){
        span=cand;taken.add(i+1);
      } else if(obviousDuration.test(next))throw bad();
    }
    if(!start&&(obviousOnset.test(timingClause)||/(?:之后|之後|分钟后|分鐘後|小时后|小時後|秒后|秒後)/iu.test(timingClause)))throw bad();
    const endless=/(?:永久|一直|无限期|無限期|until further notice|indefinite(?:ly)?|permanent(?:ly)?)/iu.test(clause);
    if(!span&&!endless&&/(?:持[续續]|[维維]持|[长長][达達]|\blasting\b|\bfor\s+(?:some|several|a while)\b)/iu.test(clause))throw bad();
    const at=start?toSeconds(start):0;
    const end=span?at+toSeconds(span):null;
    const incident={type,target:targetList[0],at,end};
    if(!valid(incident))throw bad();
    return {incident,rest:chunks.filter((_,j)=>!taken.has(j)).join(', ')};
  }

  const graphs=new WeakMap();
  const key=(a,b)=>a<b?a+'\u0000'+b:b+'\u0000'+a;
  function graph(venue){
    if(graphs.has(venue))return graphs.get(venue);
    const neighbors=Object.fromEntries(Object.keys(venue.nodes).sort().map(id=>[id,[]]));
    const links=new Map();
    function add(ids,name){
      for(let i=1;i<ids.length;i++){
        const a=ids[i-1],b=ids[i],k=key(a,b);
        const points=[venue.nodes[a],venue.nodes[b]];
        if(links.has(k)||!points[0]||!points[1])continue;
        const metres=Math.hypot(points[0][0]-points[1][0],points[0][1]-points[1][1]);
        if(!(metres>0))continue;
        const link={nodes:[a,b],points,name,metres};
        links.set(k,link);
        neighbors[a].push({id:b,link,k});
        neighbors[b].push({id:a,link,k});
      }
    }
    for(const r of venue.roads)add(r.nodes,r.name||'Modeled road');
    for(const stop of venue.stops)add(stop.loop,'Modeled shuttle link');
    for(const list of Object.values(neighbors))list.sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
    const result={links,neighbors,detours:new Map()};
    graphs.set(venue,result);
    return result;
  }
  function roadEdge(venue,target){
    const ids=venue.stops[target]?.loop;
    if(!ids||ids.length<2)return null;
    const g=graph(venue);
    for(let i=1;i<ids.length;i++){
      const a=ids[i-1],b=ids[i],link=g.links.get(key(a,b));
      if(link)return {nodes:[a,b],points:[venue.nodes[a],venue.nodes[b]],name:link.name};
    }
    return null;
  }
  function findPath(g,from,to,blocked){
    const pathKey=blocked+'|'+from+'|'+to;
    if(g.detours.has(pathKey))return g.detours.get(pathKey);
    const left=new Set(Object.keys(g.neighbors)), dist=new Map([[from,0]]),prev=new Map();
    while(left.size){
      let id=null;
      for(const u of left)if(dist.has(u)&&(id===null||dist.get(u)<dist.get(id)))id=u;
      if(id===null)break;
      if(id===to){
        const nodes=[id];
        while(prev.has(nodes[0]))nodes.unshift(prev.get(nodes[0]));
        const path={nodes,metres:dist.get(id)};
        g.detours.set(pathKey,path);return path;
      }
      left.delete(id);
      for(const edge of g.neighbors[id]){
        if(edge.k===blocked||!left.has(edge.id))continue;
        const d=dist.get(id)+edge.link.metres;
        if(d<(dist.get(edge.id)??Infinity)){dist.set(edge.id,d);prev.set(edge.id,id);}
      }
    }
    g.detours.set(pathKey,null);return null;
  }
  function drive(venue,incident,stationIndex,start,dryDuration,weather){
    if(!incident||incident.type==='exit'||(incident.end!==null&&start>=incident.end)||
      weather.advance(start,dryDuration)<=incident.at)return null;
    const closed=roadEdge(venue,incident.target),ids=venue.stops[stationIndex]?.loop;
    if(!closed||!ids||ids.length<2||!(dryDuration>0))return null;
    const blocked=key(...closed.nodes),g=graph(venue);
    if(!ids.slice(1).some((b,i)=>key(ids[i],b)===blocked))return null;
    const routeMetres=venue.shuttles[stationIndex].metres;
    if(!(routeMetres>0))return null;
    const scale=dryDuration/routeMetres;
    let time=start,detours=0,wait=0,hits=0;
    const segments=[];
    function leg(a,b,metres){
      const end=weather.advance(time,metres*scale);
      segments.push({start:time,end,from:venue.nodes[a],to:venue.nodes[b]});
      time=end;
    }
    for(let i=1;i<ids.length;i++){
      const a=ids[i-1],b=ids[i],k=key(a,b),metres=g.links.get(k)?.metres;
      if(time>=limit)return hits?{arrive:Infinity,segments,detours,wait}:null;
      if(!(metres>0))continue;
      if(k===blocked&&active(incident,time)){
        hits++;
        const alternate=findPath(g,a,b,blocked);
        const via=alternate?weather.advance(time,alternate.metres*scale):Infinity;
        const reopen=incident.end??Infinity;
        const held=Number.isFinite(reopen)?weather.advance(reopen,metres*scale):Infinity;
        if(via<held){
          detours++;
          for(let j=1;j<alternate.nodes.length;j++){
            if(time>=limit)return {arrive:Infinity,segments,detours,wait};
            const u=alternate.nodes[j-1],v=alternate.nodes[j];
            leg(u,v,g.links.get(key(u,v)).metres);
          }
        }else{
          const next=Math.min(limit,reopen);
          segments.push({start:time,end:next,from:venue.nodes[a],to:venue.nodes[a]});
          wait+=next-time;time=next;
          if(time>=limit)return {arrive:Infinity,segments,detours,wait};
          leg(a,b,metres);
        }
      }else leg(a,b,metres);
    }
    return hits?{arrive:time>limit?Infinity:time,segments,detours,wait}:null;
  }
  return {valid,active,parse,roadEdge,drive};
})();
if(typeof module!=='undefined') module.exports=CityIncident;

'use strict';

const CBBranch=(()=>{
  const phrases=typeof module==='undefined'?CityPhraseInput:require('./phrase-input.js');
  const limit=7200;
  const enWords={
    zero:0,a:1,an:1,one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10,
    eleven:11,twelve:12,thirteen:13,fourteen:14,fifteen:15,sixteen:16,seventeen:17,eighteen:18,nineteen:19,
    twenty:20,thirty:30,forty:40,fifty:50,sixty:60,seventy:70,eighty:80,ninety:90,half:.5
  };
  const zhWords={零:0,〇:0,一:1,二:2,两:2,兩:2,三:3,四:4,五:5,六:6,七:7,八:8,九:9,半:.5};
  const enCompound='(?:twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)[- ](?:one|two|three|four|five|six|seven|eight|nine)';
  const baseNumber='[+-]?\\d+(?:\\.\\d+)?';
  const enNumber='('+baseNumber+'|'+enCompound+'|'+Object.keys(enWords).join('|')+')';
  const zhNumber='('+baseNumber+'|[零〇一二两兩三四五六七八九十百半]+)';
  const enUnits='(minutes?|mins?|hours?|hrs?|seconds?|secs?)';
  const zhUnits='(分钟|分鐘|分|小时|小時|钟头|鐘頭|秒钟|秒鐘|秒)';
  const knownStops=[
    ['中央接驳站','中央接駁站','中心接驳站','中心接駁站','中央站','中心站','中央','中心','central shuttle hub','central hub','central stop','central station','main stop','main station','main hub','downtown stop','bmo field'],
    ['东门','東門','东侧接驳站','東側接駁站','east gate','east stop','east station','princes’ gates',"princes' gates",'princes gates'],
    ['北门','北門','北侧接驳站','北側接駁站','north gate','north stop','north station','manitoba drive']
  ];
  const bad=error=>({error});
  const escape=s=>s.replace(/[.*+?^$(){}|[\]\\]/gu,'\\$&').replace(/\s+/gu,'\\s+');
  const tidy=s=>s.trim().replace(/^[\s,，、:：;；.!?。！？]+|[\s,，、:：;；.!?。！？]+$/gu,'').replace(/\s+/gu,' ');
  function numeric(raw) {
    const s=raw.toLowerCase();
    if(/^[+-]?\d+(?:\.\d+)?$/u.test(s))return Number(s);
    if(Object.hasOwn(enWords,s))return enWords[s];
    if(Object.hasOwn(zhWords,s))return zhWords[s];
    if(/^[a-z]+[- ][a-z]+$/u.test(s)){
      const [left,right]=s.split(/[- ]/u);
      return (enWords[left]??NaN)+(enWords[right]??NaN);
    }
    if(!/^[零〇一二两兩三四五六七八九十百]+$/u.test(s))return NaN;
    let current=null,total=0,lastUnit=1000;
    for(const ch of s){
      if(ch==='十'||ch==='百'){
        const unit=ch==='十'?10:100;
        if(unit>=lastUnit)return NaN;
        total+=(current??1)*unit;current=null;lastUnit=unit;
      }else if(current!==null&&current!==0)return NaN;
      else current=zhWords[ch];
    }
    return total+(current??0);
  }
  function seconds(raw,unit) {
    const n=numeric(raw);
    if(n<0)return NaN;
    const multiplier=/^(?:小时|小時|钟头|鐘頭|h)/iu.test(unit)?3600:/^(?:秒|s)/iu.test(unit)?1:60;
    const amount=n*multiplier;
    return Math.abs(amount-Math.round(amount))<1e-7?Math.round(amount):NaN;
  }
  const sourcePattern=/(?:\b(?:from|based\s+on|start(?:ing)?\s+from|build\s+on|fork\s+from)\s+(?:(?:scenario|branch|run)\s+)?([abc])\b|(?:从|從|以|基于|基於|根据|根據)\s*(?:(?:场景|場景|分支|方案)\s*)?([abc])(?=\s*(?:[,:，：;；]|出发|出發|开始|開始|作为|作為|为|為|基础|基礎|的|雨|等|第|开|開|加|增|再|立|马|馬|\d|$))(?:\s*(?:出发|出發|开始|開始|为基础|為基礎|作为基础|作為基礎|的基础上|的基礎上))?)/giu;
  const openingSource=/^\s*([abc])\s*[:：]/iu;
  const verbEn=new RegExp('\\b(?:add|send|deploy|dispatch)\\s+'+enNumber+'\\s+(?:(?:more|extra|additional)\\s+)?(?:shuttle(?:\\s+bus(?:es)?)?s?|bus(?:es)?|vehicles?)\\b','giu');
  const verbZh=new RegExp('(?:再\\s*)?(?:增加|增派|加派|新增|加|派|安排)\\s*'+zhNumber+'\\s*(?:辆|輛|台|部)\\s*(?:接驳(?:车|車|巴士)|接駁(?:车|車|巴士)|公交车|巴士|车辆|車輛|车|車)?','gu');
  const stopRain=/(?:\b(?:(?:after|once|when|as\s+soon\s+as)(?:\s+the)?\s+rain\s+(?:(?:has|is)\s+)?(?:stop(?:s|ped)?|clear(?:s|ed)?|end(?:s|ed)?|let(?:s)?\s+up)|(?:after|once|when)\s+it\s+stops\s+raining|after\s+(?:the\s+)?end\s+of\s+(?:the\s+)?rain)\b|(?:等(?:到)?(?:雨停|停雨)(?:了)?(?:以后|以後|之后|之後|后|後|再|才)?|当雨停(?:时)?|當雨停(?:時)?|雨(?:一)?停(?:止)?(?:了)?(?:以后|以後|之后|之後|后|後|就|时|時)|停雨(?:以后|以後|之后|之後|后|後)))/giu;
  const timing=[
    [new RegExp('\\b(?:at|on)\\s+(?:the\\s+)?'+enUnits+'\\s+'+enNumber+'\\b','giu'),m=>seconds(m[2],m[1]),false],
    [new RegExp('\\bat\\s+'+enNumber+'\\s+'+enUnits+'(?:\\s+into\\s+(?:the\\s+)?(?:simulation|scenario))?\\b','giu'),m=>seconds(m[1],m[2]),false],
    [new RegExp('\\b(?:in|after)\\s+'+enNumber+'\\s*'+enUnits+'\\b','giu'),m=>seconds(m[1],m[2]),true],
    [new RegExp('(?<![\\p{L}\\p{N}.+-])'+enNumber+'\\s*'+enUnits+'\\s+(?:later|into\\s+(?:the\\s+)?(?:simulation|scenario))\\b','giu'),m=>seconds(m[1],m[2]),m=>/later$/iu.test(m[0])],
    [new RegExp('(?:第|(?:模拟|模擬|场景|場景)?(?:开始|開始|开场|開場)(?:后|後))\\s*'+zhNumber+'\\s*'+zhUnits+'(?:\\s*(?:时|時|后|後))?','giu'),m=>seconds(m[1],m[2]),false],
    [new RegExp('(?<![\\p{N}.+-])'+zhNumber+'\\s*'+zhUnits+'\\s*(?:之|以)?[后後]','giu'),m=>seconds(m[1],m[2]),true],
    [/\+(\d{1,3}):([0-5]\d)(?!\d)/gu,m=>Number(m[1])*60+Number(m[2]),false]
  ];
  const immediate=/(?:\b(?:right\s+now|immediately|now|at\s+once)\b|立即|马上|馬上|立刻|现在|現在|即刻|当下|當下)/giu;
  const rainStart=config=>config.rainIntensity??(config.rain ? .5 : 0);
  function resolvedRainStop(run,now) {
    const config=run.config??run;
    const points=config.rainPlan;
    if(!Array.isArray(points))return null;
    let current=rainStart(config);
    for(const change of points){
      const next=change.intensity??rainStart(config);
      if(change.at>=now&&current>0&&next===0)return change.at;
      current=next;
    }
    return null;
  }
  const matchAll=(text,pattern)=>Array.from(text.matchAll(pattern));
  const remove=(text,m)=>text.slice(0,m.index)+' '.repeat(m[0].length)+text.slice(m.index+m[0].length);
  function parse(text,{runs,labels,now=0,defaultSource}={}) {
    if(typeof text!=='string' || !text.trim())return bad('branchSyntax');
    if(!Number.isInteger(now)||now<0||now>=limit)return bad('branchTime');
    let rest=phrases.branch(text.normalize('NFKC').replace(/[٠-٩۰-۹]/gu,ch=>String(ch.charCodeAt(0)&15)));
    const runA=runs?.A??runs?.[0], runB=runs?.B??runs?.[1];
    const candidates=matchAll(rest,sourcePattern);
    const initial=rest.match(openingSource);
    if(initial)candidates.unshift(initial);
    if(candidates.length>1)return bad('branchSource');
    if(/\b(?:from|based\s+on)\s+(?:(?:scenario|branch|run)\s+)?[abc]\s+(?:or|and)\s+[abc]\b/iu.test(rest))return bad('branchSource');
    const raw=candidates[0]?.[1]??candidates[0]?.[2];
    const preferred=raw??defaultSource??(runB?'B':'A');
    if(typeof preferred!=='string')return bad('branchSource');
    const source=preferred.toUpperCase();
    const run=source==='A'?runA:source==='B'?runB:null;
    if(!run || typeof run!=='object')return bad('branchSource');
    if(candidates.length)rest=remove(rest,candidates[0]);
    if(/(?:不(?:要|用|再|许|准)|別|别|莫)\s*(?:再\s*)?(?:增加|增派|加派|新增|加|派)|\b(?:never|do\s+not|don't)\s+(?:add|send|deploy|dispatch)\b/iu.test(rest))return bad('branchSyntax');
    const actions=[...matchAll(rest,verbEn),...matchAll(rest,verbZh)];
    if(actions.length!==1)return bad('branchSyntax');
    const action=actions[0],count=numeric(action[1]);
    const config=run.config??run;
    const fleet=config.fleet;
    if(!Number.isInteger(count)||count<1||count>30||(Array.isArray(fleet)&&fleet.reduce((sum,n)=>sum+n,0)+count>30))return bad('branchRange');

    rest=remove(rest,action);
    const rainMatches=matchAll(rest,stopRain);
    const times=[];
    for(const [pattern,value,relative] of timing)for(const m of matchAll(rest,pattern)){
      // Specific absolute syntax takes precedence over a nested relative form,
      // for example 第 15 分钟后 and 开始后 15 分钟后.
      if(times.some(x=>m.index>=x.m.index&&m.index+m[0].length<=x.m.index+x.m[0].length))continue;
      const offset=value(m), isRelative=typeof relative==='function'?relative(m):relative;
      times.push({m,at:offset+(isRelative?now:0)});
    }
    const immediateMatches=matchAll(rest,immediate);
    if(times.length+rainMatches.length+immediateMatches.length>1)return bad('branchTime');
    let trigger='immediate',at=now;
    if(rainMatches.length){
      trigger='rainStops'; at=resolvedRainStop(run,now);
      if(at===null)return bad('branchRain');
      rest=remove(rest,rainMatches[0]);
    }else if(times.length){
      trigger='minutes'; at=times[0].at;
      rest=remove(rest,times[0].m);
    }else if(immediateMatches.length)rest=remove(rest,immediateMatches[0]);
    else if(/(?:\d+|[一二三四五六七八九十半]+)\s*(?:分[钟鐘]?|小[时時]|秒)\s*(?:[后後]|[以之][后後])|(?:\bin|\bafter|\bat)\s+[+-]?\d|\b(?:until|before)\s+.*rain|雨停前|雨最大时/iu.test(rest))return bad('branchTime');
    if(!Number.isInteger(at)||at<0||at>=limit||(trigger!=='immediate'&&at<now))return bad('branchTime');

    // Only consider a placement in the clause that contains the addition. A
    // destination in a separate command is not silently used for this addition.
    const left=rest.slice(0,action.index), right=rest.slice(action.index+action[0].length);
    const begin=left.search(/[^,，;；。!?！？]*$/u),tail=right.match(/^[^,，;；。!?！？]*/u)[0];
    const nearby=rest.slice(begin,action.index+action[0].length+tail.length);
    let stop=0;
    const spots=[];
    for(let i=0;i<knownStops.length;i++){
      const local=Array.isArray(labels?.[i])?labels[i]:[labels?.[i]];
      const names=[...new Set([...knownStops[i],...local].filter(x=>typeof x==='string'&&x.trim()))]
        .sort((a,b)=>b.length-a.length).map(x=>escape(x.normalize('NFKC'))).join('|');
      const qualified=new RegExp('(?:(?:\\b(?:to|at|for|toward)\\s+(?:the\\s+)?|(?:给|給|往|到|在|去|至|向|派往|分配到)\\s*)(?:'+names+')(?![a-z0-9])|^\\s*(?:the\\s+)?(?:'+names+')(?:\\s*[:：])?\\s*$)','iu');
      const found=nearby.match(qualified);
      if(found){found.index+=begin;spots.push({i,found});}
    }
    if(spots.length>1)return bad('branchStop');
    if(spots.length){stop=spots[0].i;rest=remove(rest,spots[0].found);}
    else if(/^\s*(?:(?:to|at|for|toward)\s+\S|(?:给|給|往|到|在|去|至|向)\\s*\\S)/iu.test(tail))return bad('branchStop');
    return {source,at,stop,count,trigger,rest:tidy(rest)};
  }
  return {parse,limit};
})();
if(typeof window !== 'undefined') window.CBBranch=CBBranch;
if(typeof module !== 'undefined') module.exports=CBBranch;

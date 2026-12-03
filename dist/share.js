'use strict';

// Versioned snapshots carry structured simulation inputs only. They are
// validated, not trusted or encrypted; pasted links never contain raw prompts.
const CityShare = (() => {
  const engine=typeof module==='undefined'?CityEngine:require('./engine.js');
  const venues=typeof module==='undefined'?CityVenues:require('./venues.js');
  const version=1;
  const limit=8192;
  const timeLimit=7200;
  const hosted='https://tangenhao2006.github.io/citybranch/dist/';
  const required=['people','start','rain','metro','capacity','fleet'];
  const optional=['profile','arrivalMinutes','rainIntensity','rainPlan','railReopensAt','incident'];
  const header=['city','view','a','b'];
  const demand=['people','start','profile','arrivalMinutes'];
  const bad=()=>new Error('invalidShare');
  const record=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
  const shape=(value,keys)=>record(value)&&Object.keys(value).every(k=>keys.includes(k));
  const exact=(value,keys)=>shape(value,keys)&&keys.every(k=>Object.hasOwn(value,k));
  const validTime=t=>Number.isInteger(t)&&t>=0&&t<timeLimit;
  const tokenFor=json=>btoa(json).replaceAll('+','-').replaceAll('/','_').replace(/=+$/u,'');

  function cleanConfig(config,strict) {
    if(!record(config)||!required.every(k=>Object.hasOwn(config,k))||
        (strict&&!shape(config,[...required,...optional]))) throw bad();
    const out={};
    for(const key of required) out[key]=config[key];
    if(!Array.isArray(out.fleet)||out.fleet.length!==3) throw bad();
    out.fleet=[out.fleet[0],out.fleet[1],out.fleet[2]];
    for(const key of optional){
      if(Object.hasOwn(config,key)&&config[key]!==undefined) out[key]=config[key];
    }
    if(out.rainPlan!==undefined){
      if(!Array.isArray(out.rainPlan)||out.rainPlan.length>24) throw bad();
      out.rainPlan=Array.from(out.rainPlan,change=>{
        if(!record(change)||!Object.hasOwn(change,'at')||!Object.hasOwn(change,'intensity')||
            (strict&&!exact(change,['at','intensity']))) throw bad();
        return {at:change.at,intensity:change.intensity};
      });
    }
    if(out.incident!==undefined){
      const event=out.incident, keys=['type','target','at','end'];
      if(!record(event)||!keys.every(k=>Object.hasOwn(event,k))||(strict&&!exact(event,keys))) throw bad();
      const {type,target,at,end}=event;
      if(!['crash','road','exit'].includes(type)||![0,1,2].includes(target)||!validTime(at)||
          (end!==null&&(!Number.isInteger(end)||end<=at||end>timeLimit))) throw bad();
      out.incident={type,target,at,end};
    }
    return engine.validate(out);
  }

  function clean(snapshot,strict=false) {
    if(!record(snapshot)||!header.every(k=>Object.hasOwn(snapshot,k))||
        (strict&&!exact(snapshot,header))) throw bad();
    const {city,view}=snapshot;
    if(typeof city!=='string'||!Object.hasOwn(venues.all,city)||!['2d','3d'].includes(view)) throw bad();
    const a=cleanConfig(snapshot.a,strict), b=snapshot.b===null?null:cleanConfig(snapshot.b,strict);
    if(b&&demand.some(key=>a[key]!==b[key])) throw bad();
    return {city,view,a,b};
  }

  function encode(snapshot) {
    try {
      const token=tokenFor(JSON.stringify({v:version,...clean(snapshot)}));
      if(token.length>limit) throw bad();
      return token;
    } catch {
      throw bad();
    }
  }

  function decode(token) {
    try {
      if(typeof token!=='string'||token.length>limit||!/^[A-Za-z0-9_-]+$/u.test(token)) throw bad();
      const json=atob(token.replaceAll('-','+').replaceAll('_','/'));
      if(tokenFor(json)!==token) throw bad();
      const data=JSON.parse(json);
      if(!exact(data,['v',...header])||data.v!==version) throw bad();
      const {city,view,a,b}=data;
      return clean({city,view,a,b},true);
    } catch {
      throw bad();
    }
  }

  function link(snapshot,currentHref) {
    const url=new URL(currentHref);
    const local=['localhost','127.0.0.1','[::1]'].includes(url.hostname);
    const target=local||!['https:','http:'].includes(url.protocol)?new URL(hosted):url;
    const revisions=target.searchParams.getAll('v');
    const revision=target.protocol==='https:'&&target.hostname.endsWith('.github.io')&&
      revisions.length===1&&/^\d{8}-\d{1,4}$/u.test(revisions[0])?revisions[0]:null;
    target.username='';
    target.password='';
    target.search='';
    if(revision!==null) target.searchParams.set('v',revision);
    target.hash='s='+encode(snapshot);
    return target.href;
  }

  return {encode,decode,link};
})();
if(typeof module!=='undefined') module.exports=CityShare;

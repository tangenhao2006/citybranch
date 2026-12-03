'use strict';

const CityRain = (() => {
  const limit=7200;
  const regular=.5;
  const light=.25;
  const slowdown=.46;
  const initial=config=>config.rainIntensity ?? (config.rain?regular:0);
  const withIntensity=(config,value)=>({...config,rain:value>0,rainIntensity:value});
  function valid(config) {
    const v=config.rainIntensity, plan=config.rainPlan;
    if(v!==undefined && (!Number.isFinite(v) || v<0 || v>1 || (v>0)!==config.rain)) return false;
    return plan===undefined || (Array.isArray(plan) && plan.length<=24 && plan.every((change,i)=>{
      if(!change || !Number.isInteger(change.at) || change.at<0 || change.at>=limit ||
          (i>0 && change.at<=plan[i-1].at)) return false;
      const n=change.intensity;
      return n===null || (Number.isFinite(n) && n>=0 && n<=1);
    }));
  }
  function create(config) {
    const base=initial(config);
    const factor=level=>1+slowdown*level;
    const plan=config.rainPlan || [];
    const segments=[{at:0,level:base,slope:1/factor(base),effort:0}];
    for(const change of plan) {
      const prev=segments.at(-1);
      const level=change.intensity ?? base;
      segments.push({at:change.at,level,slope:1/factor(level),
        effort:prev.effort+(change.at-prev.at)*prev.slope});
    }
    function segment(value,key) {
      for(let i=segments.length-1;i>0;i--) if(segments[i][key]<=value) return segments[i];
      return segments[0];
    }
    function effort(time) {
      const s=segment(time,'at');
      return s.effort+(time-s.at)*s.slope;
    }
    function advance(from,drySeconds) {
      if(!plan.length) return from+drySeconds*factor(base);
      const done=effort(from)+drySeconds;
      const s=segment(done,'effort');
      return s.at+(done-s.effort)/s.slope;
    }
    function progress(from,to,t) {
      if(t<=from) return 0;
      if(t>=to) return 1;
      if(!plan.length) return (t-from)/(to-from);
      const start=effort(from);
      return (effort(t)-start)/(effort(to)-start);
    }
    const end=plan.length ? Math.min(limit,plan.at(-1).at+180) : 0;
    return {at:time=>segment(time,'at').level,advance,progress,end};
  }
  return {initial,withIntensity,valid,create,light,regular,limit};
})();
if(typeof module !== 'undefined') module.exports=CityRain;

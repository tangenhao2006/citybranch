'use strict';

// The guided story uses the same public parser and simulator as custom runs.
const CityAttractionDemo=(()=>{
  const mod=name=>require('./'+name+'.js');
  const engine=typeof module==='undefined'?CityEngine:mod('engine');
  const venues=typeof module==='undefined'?CityVenues:mod('venues');
  const scenarios=typeof module==='undefined'?CityScenarios:mod('scenarios');
  const branch=typeof module==='undefined'?CBBranch:mod('branch');
  const attraction=typeof module==='undefined'?CityAttraction:mod('attraction');
  const replay=typeof module==='undefined'?CityReplay:mod('replay');
  const stormAt=55*60, dispatchAt=53*60, playMs=24000;
  const command='From B, at minute 53, add two shuttles to the central hub';

  function create(){
    const venue=venues.attractions.toronto;
    const a=engine.validate({...engine.defaults,...scenarios.inputs('attraction')});
    const b=engine.validate({...a,rainPlan:[{at:stormAt,intensity:1}]});
    const people=engine.population(a.people,venue,a);
    const A=engine.simulate(a,people,venue),B=engine.simulate(b,people,venue);
    const parsed=branch.parse(command,{runs:{A,B}});
    if(parsed.error || parsed.rest || parsed.at!==dispatchAt) throw new Error('Attraction demo command');
    const {at,stop,count}=parsed;
    const c=engine.validate({...b,reinforcement:{at,stop,count}});
    const C=engine.simulate(c,people,venue);
    const runs=[A,B,C], peak=replay.peak(B);
    const report=measure(runs,peak.time);
    const timings=[[0,0],[5500,30*60],[11500,dispatchAt],[15500,stormAt],[19500,a.closingMinutes*60],[playMs,peak.time]];
    return {venue,people,runs,peak,report,timings,stormAt,dispatchAt,closeAt:a.closingMinutes*60};
  }
  function measure(runs,t){
    return runs.map(run=>{
      const {waiting,inside,departed}=attraction.snapshot(run.agents,t);
      const frame=run.frames[Math.min(run.duration,Math.max(0,Math.floor(t)))];
      return {waiting,inside,departed,shuttle:frame.queues.reduce((n,q)=>n+q,0)};
    });
  }
  function playhead(story,ms){
    const points=story.timings;
    if(ms<=0) return 0;
    for(let i=1;i<points.length;i++){
      const [end,to]=points[i];
      if(ms<=end){
        const [start,from]=points[i-1];
        return from+(to-from)*(ms-start)/(end-start);
      }
    }
    return story.peak.time;
  }
  return {create,measure,playhead,playMs};
})();
if(typeof module!=='undefined') module.exports=CityAttractionDemo;

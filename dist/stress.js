'use strict';

const CityStress = (() => {
  const engine=typeof module==='undefined'?CityEngine:require('./engine.js');
  const rain=typeof module==='undefined'?CityRain:require('./rain.js');
  const maxPeople=2500;
  const extraDemand=1.2;

  function withHeavyStart(base) {
    const initial=rain.initial(base);
    return {...base,rain:true,rainIntensity:1,
      rainPlan:(base.rainPlan??[]).filter(change=>change.at>0)
        .map(change=>({...change,intensity:change.intensity??initial}))};
  }

  function withServicePressure(base) {
    if(!base.metro&&base.railReopensAt===undefined)
      return {...base,capacity:Math.max(5,Math.floor(base.capacity*.8))};
    const next={...base,metro:false,railReopensAt:(base.metro?0:base.railReopensAt)+600};
    if(next.railReopensAt>=rain.limit) delete next.railReopensAt;
    return next;
  }

  function casesFor(base,wembleyDemo) {
    if(wembleyDemo){
      return [
        {id:'stressReference',factor:1,storm:15,rail:20},
        {id:'stressDemand',factor:extraDemand,storm:15,rail:20},
        {id:'stressStorm',factor:1,storm:5,rail:20},
        {id:'stressRail',factor:1,storm:15,rail:30},
        {id:'stressDemandStorm',factor:extraDemand,storm:5,rail:20},
        {id:'stressCombined',factor:extraDemand,storm:5,rail:30}
      ];
    }
    const closed=!base.metro&&base.railReopensAt===undefined;
    const service=closed?'seats':'rail';
    return [
      {id:'stressReference',factor:1},
      {id:'stressDemand',factor:extraDemand},
      {id:'stressHeavyStart',factor:1,heavy:true},
      {id:closed?'stressSeatReduction':'stressLaterRail',factor:1,service},
      {id:'stressDemandHeavy',factor:extraDemand,heavy:true},
      {id:closed?'stressCombinedSeats':'stressCombinedRail',factor:extraDemand,heavy:true,service}
    ];
  }

  function caseConfig(base,condition,wembleyDemo) {
    const people=Math.min(maxPeople,Math.round(base.people*condition.factor));
    if(wembleyDemo){
      return engine.validate({
        people,start:base.start,capacity:base.capacity,fleet:base.fleet,
        profile:'sports',arrivalMinutes:35,rain:true,rainIntensity:.5,
        rainPlan:[{at:condition.storm*60,intensity:1},{at:(condition.storm+10)*60,intensity:.5}],
        metro:false,railReopensAt:condition.rail*60
      });
    }
    let config={...base,people};
    if(condition.heavy) config=withHeavyStart(config);
    if(condition.service) config=withServicePressure(config);
    return engine.validate(config);
  }

  function comparableDelta(a,b) {
    return a.remaining===0&&b.remaining===0&&a.last!==null&&b.last!==null ? b.last-a.last : null;
  }

  function compare(a,b) {
    const delta=comparableDelta(a,b);
    const advantage=b.remaining-a.remaining || delta || 0;
    return {winner:advantage>0?'A':advantage<0?'B':'tie',delta};
  }

  function summarize(rows) {
    const wins={A:0,B:0,tie:0},incomplete={A:0,B:0};
    const worstDelay={A:null,B:null},worstCase={A:null,B:null};
    for(const {condition,winner,a,b,delta} of rows){
      wins[winner]++;
      if(a.remaining>0) incomplete.A++;
      if(b.remaining>0) incomplete.B++;
      if(delta!==null){
        for(const [side,delay] of [['A',-delta],['B',delta]]){
          worstDelay[side]??=0;
          if(delay>worstDelay[side]){
            worstDelay[side]=delay;
            worstCase[side]=condition.id;
          }
        }
      }
    }
    return {wins,incomplete,worstDelay,worstCase};
  }

  function run(base,site,plans,{wembleyDemo=false}={}) {
    if(!site || plans.length!==2 || plans[0].fleet.join()===plans[1].fleet.join() ||
       (wembleyDemo&&site.id!=='london')) throw new RangeError('Invalid dispatch stress comparison');
    const rows=casesFor(base,wembleyDemo).map(condition=>{
      const config=caseConfig(base,condition,wembleyDemo);
      const crowd=engine.population(config.people,site,config);
      const [a,b]=plans.map(plan=>{
        const sim=engine.simulate(engine.validate({...config,fleet:plan.fleet}),crowd,site,{summaryOnly:true});
        return {last:sim.lastBoard,remaining:sim.remaining,rail:sim.metroTotal};
      });
      return {condition,people:config.people,capped:Math.round(base.people*condition.factor)>maxPeople,
        capacity:config.capacity,railReopensAt:config.metro?0:config.railReopensAt,
        a,b,...compare(a,b)};
    });
    return {rows,...summarize(rows)};
  }

  return {run,compare};
})();
if(typeof module!=='undefined') module.exports=CityStress;

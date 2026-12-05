'use strict';

const CityStress = (() => {
  const engine=typeof module==='undefined'?CityEngine:require('./engine.js');
  const maxPeople=2083;
  const cases=[
    {id:'stressReference', factor:1, storm:15, rail:20},
    {id:'stressDemand', factor:1.2, storm:15, rail:20},
    {id:'stressStorm', factor:1, storm:5, rail:20},
    {id:'stressRail', factor:1, storm:15, rail:30},
    {id:'stressDemandStorm', factor:1.2, storm:5, rail:20},
    {id:'stressCombined', factor:1.2, storm:5, rail:30}
  ];

  function caseConfig(base, condition) {
    const {people,start,capacity,fleet}=base;
    return engine.validate({
      people:Math.round(people*condition.factor),start,capacity,fleet,
      profile:'sports',arrivalMinutes:35,
      rain:true,rainIntensity:.5,
      rainPlan:[{at:condition.storm*60,intensity:1},{at:(condition.storm+10)*60,intensity:.5}],
      metro:false,railReopensAt:condition.rail*60
    });
  }

  function comparableDelta(a,b) {
    return a.remaining===0 && b.remaining===0 && a.last!==null && b.last!==null
      ? b.last-a.last : null;
  }

  function compare(a,b) {
    const delta=comparableDelta(a,b);
    const advantage=b.remaining-a.remaining || delta || 0;
    return {winner:advantage>0?'A':advantage<0?'B':'tie',delta};
  }

  function summarize(rows) {
    const wins={A:0,B:0,tie:0};
    const incomplete={A:0,B:0};
    const worstDelay={A:null,B:null}, worstCase={A:null,B:null};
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

  function run(base, site, plans) {
    if(site.id!=='london' || base.people>maxPeople || plans.length!==2 ||
       plans[0].fleet.join()===plans[1].fleet.join()) throw new RangeError('Invalid Wembley stress comparison');
    const rows=cases.map(condition=>{
      const config=caseConfig(base,condition);
      const crowd=engine.population(config.people,site,config);
      const [a,b]=plans.map(plan=>{
        const sim=engine.simulate(engine.validate({...config,fleet:plan.fleet}),crowd,site,{summaryOnly:true});
        return {last:sim.lastBoard,remaining:sim.remaining,rail:sim.metroTotal};
      });
      return {condition,people:config.people,a,b,...compare(a,b)};
    });
    return {rows,...summarize(rows)};
  }

  return {maxPeople,run,compare,summarize};
})();
if(typeof module!=='undefined') module.exports=CityStress;

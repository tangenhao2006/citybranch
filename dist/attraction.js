'use strict';

// A synthetic visit: arrivals are staggered, admissions are FIFO and
// rate-limited, and lingering guests head for exits at closing.
const CityAttraction=(()=>{
  const defaults=Object.freeze({arrivalMinutes:38,dwellMinutes:27,closingMinutes:60,entryRate:35});
  const spans=[[0,.20,.17],[.20,.48,.34],[.48,.76,.30],[.76,1,.19]];
  const clampInt=(value,min,max,fallback)=>Number.isInteger(value)&&value>=min&&value<=max?value:fallback;
  const generator=seed=>{
    let s=seed>>>0;
    return ()=>((s=(Math.imul(s,1664525)+1013904223)>>>0)/2**32);
  };
  function choose(u,weights){
    for(let i=0;i<weights.length;i++){u-=weights[i];if(u<0)return i;}
    return weights.length-1;
  }
  function schedule(count,arrivalMinutes,seed=20271209,options={}){
    const rng=generator(seed);
    const arrivalWindow=clampInt(arrivalMinutes,5,90,defaults.arrivalMinutes)*60;
    const dwell=clampInt(options.dwellMinutes,5,90,defaults.dwellMinutes)*60;
    const closesAt=clampInt(options.closingMinutes,10,110,defaults.closingMinutes)*60;
    const gap=60/clampInt(options.entryRate,1,250,defaults.entryRate);
    const arrivals=Array.from({length:count},(_,id)=>{
      const [lo,hi]=spans[choose(rng(),[.17,.34,.30,.19])];
      const entry=Math.floor(arrivalWindow*(lo+(hi-lo)*rng()));
      const visit=choose(rng(),[.24,.56,.20]);
      // Varied visits from a quick stop to a more leisurely visit. All
      // visitors keep their own draw if the site or transport plan changes.
      const scale=[[.32,.70],[.66,1.37],[1.20,1.99]][visit];
      const wanted=Math.max(60,Math.round(dwell*(scale[0]+(scale[1]-scale[0])*rng())));
      const exitDraw=rng(), releaseDraw=rng(), approach=choose(rng(),[.50,.28,.22]);
      const spot=choose(rng(),visit===0?[.53,.31,.16]:[.36,.37,.27]);
      return {id,entry,wanted,exitDraw,releaseDraw,approach,spot};
    }).sort((a,b)=>a.entry-b.entry||a.id-b.id);
    let nextSlot=0;
    for(const v of arrivals){
      const slot=Math.max(nextSlot,v.entry);
      v.admitted=Math.ceil(slot)<closesAt?Math.ceil(slot):null;
      if(v.admitted!==null)nextSlot=slot+gap;
      const intended=v.admitted===null?null:v.admitted+v.wanted;
      v.forced=intended!==null && intended>=closesAt;
      // A closing-time release includes movement out of the galleries and
      // garden. It bunches strongly but not at one mathematically exact tick.
      v.start=v.admitted===null?Math.max(v.entry,closesAt):
        v.forced?closesAt+Math.floor(100*v.releaseDraw*v.releaseDraw):intended;
      v.exit=v.admitted===null?0:choose(v.exitDraw,v.forced?[.56,.28,.16]:[.39,.35,.26]);
      v.railShare=.32;
      delete v.wanted;delete v.exitDraw;delete v.releaseDraw;
    }
    return arrivals.sort((a,b)=>a.id-b.id);
  }
  function snapshot(agents,time){
    let arrived=0,admitted=0,inside=0,departed=0,waiting=0,turnedAway=0,closingDepartures=0;
    for(const p of agents){
      if(!Number.isInteger(p.entry)||p.entry>time)continue;
      arrived++;
      if(Number.isInteger(p.admitted)&&p.admitted<=time){
        admitted++;
        if(p.start>time)inside++;
        else{departed++;if(p.forced)closingDepartures++;}
      }else if(p.admitted===null&&p.start<=time)turnedAway++;
      else waiting++;
    }
    return {arrived,admitted,inside,departed,waiting,turnedAway,closingDepartures};
  }
  function timeline(config,{seed=20271209}={}){
    const visitors=schedule(config.people,config.arrivalMinutes,seed,config);
    const closesAt=clampInt(config.closingMinutes,10,110,defaults.closingMinutes)*60;
    const events=visitors.filter(v=>v.admitted!==null).flatMap(v=>[[v.admitted,1],[v.start,-1]]);
    events.sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
    let occupancy=0,occupancyPeak=0;
    for(const [,change] of events){occupancy+=change;occupancyPeak=Math.max(occupancyPeak,occupancy);}
    const end=snapshot(visitors,Infinity);
    return {visitors,closesAt,occupancyPeak,admitted:end.admitted,turnedAway:end.turnedAway,
      closingDepartures:end.closingDepartures,snapshot:t=>snapshot(visitors,t),occupancyAt:t=>snapshot(visitors,t).inside};
  }
  return {defaults,schedule,snapshot,timeline};
})();
if(typeof module!=='undefined') module.exports=CityAttraction;

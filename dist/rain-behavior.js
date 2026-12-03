'use strict';

// These are illustrative responses, not calibrated behavioral probabilities.
const CityRainBehavior=(()=>{
  const attraction=typeof module==='undefined'?CityAttraction:require('./attraction.js');
  const defaults=attraction.defaults;
  const limit=7200;
  const bounded=(n,min,max,fallback)=>Number.isInteger(n)&&n>=min&&n<=max?n:fallback;
  function normalize(storm){
    if(storm==null)return null;
    const {at,intensity=1}=storm;
    const end=storm.end??(at+storm.duration);
    if(!Number.isInteger(at)||!Number.isInteger(end)||at<0||at>=end||end>limit||
       !Number.isFinite(intensity)||intensity<0||intensity>1)throw new RangeError('Invalid attraction rain interval');
    return {at,end,intensity};
  }

  // Independent per-visitor rolls: changing capacity or filtering another
  // group must not reshuffle everybody else's decisions.
  function roll(id,seed,salt){
    let value=(Math.imul(id+1,0x9e3779b1)^(seed>>>0)^salt)>>>0;
    value=Math.imul(value^(value>>>16),0x21f0aaad);
    value=Math.imul(value^(value>>>15),0x735a2d97);
    return ((value^(value>>>15))>>>0)/2**32;
  }
  const withMetadata=row=>({...row,rainGroup:'continue',originalAdmitted:row.admitted,
    originalStart:row.start,shelterFrom:null,shelterUntil:null,deferFrom:null,deferUntil:null,directRail:false});

  function build(config,weather,{seed=20271209,visitors}={}){
    const storm=normalize(weather);
    const closesAt=bounded(config.closingMinutes,10,110,defaults.closingMinutes)*60;
    const initial=visitors??attraction.schedule(config.people,config.arrivalMinutes,seed,config);
    const rows=initial.map(withMetadata);
    const groups={shelter:0,earlyExit:0,wait:0,continue:0};
    const rate=bounded(config.entryRate,1,250,defaults.entryRate);
    const dwell=bounded(config.dwellMinutes,5,90,defaults.dwellMinutes)*60;
    if(storm?.intensity>0){
      const {at,end,intensity}=storm;
      for(const p of rows){
        const choice=roll(p.id,seed,0x3473ab59);
        const indoors=p.admitted!==null&&p.admitted<at&&p.start>at;
        const outdoors=p.entry<Math.min(end,closesAt)&&(p.admitted===null||p.admitted>=at);
        if(indoors&&choice<.44*intensity&&at<closesAt){
          p.rainGroup='shelter';
          p.shelterFrom=at;
          p.shelterUntil=Math.min(end,closesAt);
        }else if(indoors&&choice<.72*intensity&&p.start>at+1){
          p.rainGroup='earlyExit';
          p.directRail=roll(p.id,seed,0x2afa56d3)<.58;
        }else if(outdoors&&choice<.58*intensity&&Math.max(at,p.entry)<Math.min(end,closesAt)){
          p.rainGroup='wait';
          p.deferFrom=Math.max(at,p.entry);
          p.deferUntil=Math.min(end,closesAt);
        }
      }
      const inOrder=rows.map(p=>({p,ready:p.rainGroup==='wait'?Math.max(end,p.entry):p.entry}))
        .sort((a,b)=>a.ready-b.ready||a.p.entry-b.p.entry||a.p.id-b.p.id);
      // Use integer rate-scaled slots to avoid rounding an opening twice
      // near a minute boundary. Admission history before rain is immutable.
      let nextSlot=0;
      const admissionHistory=[];
      for(const {p,ready} of inOrder){
        const isPast=p.originalAdmitted!==null&&p.originalAdmitted<at;
        const lowerBound=admissionHistory.length>=rate?(admissionHistory[admissionHistory.length-rate]+60)*rate:0;
        const slot=isPast?Math.max(nextSlot,ready*rate):
          Math.max(nextSlot,Math.max(at,ready)*rate,lowerBound);
        const admitAt=isPast?p.originalAdmitted:Math.ceil(slot/rate);
        p.admitted=admitAt<closesAt?admitAt:null;
        if(p.admitted===null){
          p.start=Math.max(p.entry,closesAt);
          p.forced=false;
          p.exit=0;
          continue;
        }
        nextSlot=slot+60;
        admissionHistory.push(p.admitted);
        if(p.admitted!==p.originalAdmitted){
          if(p.forced&&p.originalAdmitted!==null)p.start=Math.max(closesAt,p.originalStart);
          else{
            const visit=p.originalAdmitted!==null?Math.max(1,p.originalStart-p.originalAdmitted):
              Math.max(60,Math.round(dwell*(.5+roll(p.id,seed,0xbe77317d))));
            const intended=p.admitted+visit;
            p.forced=intended>=closesAt;
            p.start=p.forced?closesAt+Math.floor(100*roll(p.id,seed,0x984a3671)**2):intended;
          }
        }
        if(p.rainGroup==='earlyExit'){
          const delay=1+Math.floor(90*roll(p.id,seed,0x2137acd1));
          p.start=Math.max(p.admitted+1,Math.min(p.originalStart-1,at+delay));
          p.forced=false;
        }else if(p.rainGroup==='shelter'&&p.start<p.shelterUntil){
          const after=30+Math.floor(110*roll(p.id,seed,0x1487f77f));
          const planned=p.shelterUntil+after;
          p.forced=planned>=closesAt;
          p.start=p.forced?closesAt+Math.floor(100*roll(p.id,seed,0x984a3671)**2):planned;
        }
      }
    }
    const occupancyEvents=[];
    let directToRail=0;
    for(const row of rows){
      groups[row.rainGroup]++;
      if(row.directRail)directToRail++;
      if(row.admitted!==null)occupancyEvents.push([row.admitted,1],[row.start,-1]);
    }
    occupancyEvents.sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
    let occupancy=0,occupancyPeak=0;
    for(const [,delta] of occupancyEvents){occupancy+=delta;occupancyPeak=Math.max(occupancyPeak,occupancy);}
    const snapshot=time=>{
      const values=attraction.snapshot(rows,time);
      let sheltering=0,earlyExiting=0,earlyExited=0,waitingForRain=0,continuing=0,directRailDeparted=0;
      for(const row of rows){
        if(row.rainGroup==='shelter'&&time>=row.shelterFrom&&time<row.shelterUntil)sheltering++;
        else if(row.rainGroup==='wait'&&time>=row.deferFrom&&time<row.deferUntil)waitingForRain++;
        else if(row.rainGroup==='earlyExit'){
          if(time>=row.start){earlyExited++;if(row.directRail)directRailDeparted++;}
          else if(time>=storm.at)earlyExiting++;
        }else if(row.rainGroup==='continue'&&time>=row.entry&&time<row.start)continuing++;
      }
      return {...values,sheltering,earlyExiting,earlyExited,waitingForRain,continuing,directRailDeparted,groups};
    };
    const totals=snapshot(Infinity);
    return {visitors:rows,storm,closesAt,groups,directToRail,occupancyPeak,admitted:totals.admitted,
      turnedAway:totals.turnedAway,closingDepartures:totals.closingDepartures,snapshot,
      occupancyAt:t=>snapshot(t).inside};
  }
  return {build,normalize};
})();
if(typeof module!=='undefined')module.exports=CityRainBehavior;

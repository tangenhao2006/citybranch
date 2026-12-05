'use strict';

const CityFutureRideHistory=(()=>{
  const dayMs=86400000;
  const parse=day=>Date.parse(day+'T00:00:00Z');
  const asDay=stamp=>new Date(stamp).toISOString().slice(0,10);
  const weekday=day=>new Date(parse(day)).getUTCDay();
  const season=day=>parse('2000'+day.slice(4))/dayMs;
  const isTournament=day=>day>='2026-06-11'&&day<='2026-07-19';

  function quantile(values,q){
    const sorted=[...values].sort((a,b)=>a-b);
    const index=(sorted.length-1)*q;
    const low=Math.floor(index);
    return sorted[low]+(sorted[Math.ceil(index)]-sorted[low])*(index-low);
  }

  function eventSamples({days,matches},excluded){
    const samples=[];
    for(const [day,startHour] of matches){
      let rides=0,wait=0,weight=0;
      for(let offset=0;offset<4;offset++){
        const elapsed=startHour+offset;
        const observedDay=parse(day)+Math.floor(elapsed/24)*dayMs;
        const hour=elapsed%24;
        const observed=days[asDay(observedDay)]?.[hour];
        const controls=[];
        for(let week=-8;week<=8;week++){
          const date=asDay(observedDay+week*7*dayMs);
          const row=days[date]?.[hour];
          if(!excluded(date,hour)&&row?.[1]!=null)controls.push(row);
        }
        if(observed?.[1]==null||controls.length<4)break;
        rides+=observed[0]-quantile(controls.map(row=>row[0]),.5);
        wait+=(observed[1]-quantile(controls.map(row=>row[1]),.5))*observed[0];
        weight+=observed[0];
        if(offset===3&&weight)samples.push({rides:rides/4,wait:wait/weight});
      }
    }
    return samples;
  }

  function estimate(data,{date,start,horizon}){
    const matchDays=new Set(data.matches.map(([day])=>day));
    const excluded=(day,hour)=>data.excludeMatches?
      matchDays.has(day)||(hour<3&&matchDays.has(asDay(parse(day)-dayMs))):isTournament(day);
    const samples=eventSamples(data,excluded);
    const dates=Object.keys(data.days).sort();
    const result={events:samples.length,from:dates[0],to:dates.at(-1),cases:[[],[]]};
    if(samples.length<3)return result;

    const rideRates=[.5,.25].map(q=>Math.max(0,Math.round(quantile(samples.map(x=>x.rides),q))));
    const waitAdjustments=[.5,.75].map(q=>Math.max(0,quantile(samples.map(x=>x.wait),q)));
    const ordinary=dates;
    for(let at=0;at<=horizon;){
      const local=start+at;
      const hour=Math.floor(local/60)%24;
      const day=asDay(parse(date)+Math.floor(local/1440)*dayMs);
      const targetWeekday=weekday(day), targetSeason=season(day);
      const candidates=ordinary.filter(day=>weekday(day)===targetWeekday&&!excluded(day,hour)&&data.days[day][hour][1]!=null);
      function distance(candidate){
        const difference=Math.abs(season(candidate)-targetSeason);
        return Math.min(difference,366-difference);
      }
      const controls=candidates.sort((a,b)=>distance(a)-distance(b)).slice(0,12);
      if(controls.length<4)return {...result,cases:[[],[]]};
      const waits=controls.map(day=>data.days[day][hour][1]);
      for(const [i,q] of [.5,.75].entries()){
        result.cases[i].push({at,wait:Math.ceil(quantile(waits,q)+waitAdjustments[i]),rides:rideRates[i]});
      }
      at+=60-local%60;
    }
    return result;
  }

  return {estimate};
})();
if(typeof module!=='undefined')module.exports=CityFutureRideHistory;

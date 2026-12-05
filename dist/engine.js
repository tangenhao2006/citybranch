'use strict';

const CityEngine = (() => {
  const venue=typeof module === 'undefined' ? CityVenue : require('./venue.js');
  const rain=typeof module === 'undefined' ? CityRain : require('./rain.js');
  const scenarios=typeof module === 'undefined' ? CityScenarios : require('./scenarios.js');
  const disruptions=typeof module === 'undefined' ? CityIncident : require('./incident.js');
  const attraction=typeof module === 'undefined' ? CityAttraction : require('./attraction.js');
  const stations=venue.stops;
  const walkSpeed=1.34;
  const shuttleSpeed=8.3;
  const turnaround=22;
  const defaults = {people:600, start:22*3600, rain:true, metro:false, capacity:24, fleet:[3,1,1]};
  const limit = rain.limit;
  class InputError extends Error {
    constructor(code) {
      super(code);
      this.code = code;
    }
  }
  const numberPattern = '[0-9零〇一二两三四五六七八九十百千]+';
  const digits = '零一二三四五六七八九';
  const english = {zero:0,one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10,eleven:11,twelve:12};
  const quantity = numberPattern + '|' + Object.keys(english).join('|');
  function number(value) {
    if (/^\d+$/.test(value)) return Number(value);
    if (Object.hasOwn(english, value)) return english[value];
    let total = 0, digit = 0;
    for (const char of value) {
      if ('十百千'.includes(char)) {
        total += (digit || 1) * ({十:10,百:100,千:1000}[char]);
        digit = 0;
      } else digit = char === '两' ? 2 : char === '〇' ? 0 : digits.indexOf(char);
    }
    return total + digit;
  }
  const match = (text, pattern) => text.match(new RegExp(pattern.replaceAll('{n}', '(' + quantity + ')'), 'iu'));
  function validReinforcement(value,fleet) {
    if(value===undefined) return true;
    return value && Number.isInteger(value.at) && value.at>=0 && value.at<limit &&
      Number.isInteger(value.stop) && value.stop>=0 && value.stop<3 && Number.isInteger(value.count) &&
      value.count>=1 && value.count+fleet.reduce((a,b)=>a+b,0)<=30;
  }
  function fleetAt(config,stop,time) {
    const add=config.reinforcement;
    return config.fleet[stop]+(add?.stop===stop && time>=add.at ? add.count : 0);
  }
  function validate(config) {
    if (!config || !Array.isArray(config.fleet)) throw new InputError('range');
    const integers = [config.people, config.start, config.capacity, ...config.fleet];
    if (!integers.every(Number.isInteger) || config.people < 1 || config.people > 2500 ||
        config.start < 0 || config.start >= 86400 || config.capacity < 5 || config.capacity > 100 ||
        config.fleet.length !== 3 || config.fleet.some(n => n < 0) || config.fleet.reduce((a,b)=>a+b,0) > 30 ||
        !validReinforcement(config.reinforcement,config.fleet) || typeof config.rain !== 'boolean' || typeof config.metro !== 'boolean' || !rain.valid(config) || !scenarios.valid(config) || !disruptions.valid(config.incident) ||
        (config.profile==='commute' && config.incident?.type==='exit') ||
        (config.railReopensAt!==undefined && (!Number.isInteger(config.railReopensAt) ||
          config.railReopensAt<0 || config.railReopensAt>=limit))) {
      throw new InputError('range');
    }
    return config;
  }
  function parse(text, kind, base = defaults) {
    text = text.toLowerCase().normalize('NFKC');
    const config = {...base, fleet:[...base.fleet]};
    let matched = false, totalAdd = 0;
    const people = match(text, '{n}\\s*(?:名?\\s*(?:人|观众|游客)|people|attendees|visitors)');
    const capacity = match(text, '{n}\\s*(?:个?\\s*(?:座位|座)|seats?)');
    const clock = text.match(/(?:(晚上|下午|早上|上午)\s*)?(\d{1,2})\s*(?::\s*(\d{2})|点\s*(\d{1,2})?\s*(?:分)?|(?=\s*(?:pm|am)\b))\s*(pm|am)?/i);
    if (kind === 'scenario' && people) {config.people = number(people[1]); matched = true;}
    if (capacity) {config.capacity = number(capacity[1]); matched = true;}
    if (kind === 'scenario' && clock) {
      const hour = Number(clock[2]), minute = Number(clock[3] || clock[4] || 0);
      if (hour > 23 || minute > 59) throw new InputError('badTime');
      const pm = /晚上|下午/.test(clock[1] || '') || clock[5] === 'pm';
      const am = /早上|上午/.test(clock[1] || '') || clock[5] === 'am';
      config.start = ((pm && hour < 12 ? hour + 12 : am && hour === 12 ? 0 : hour) * 60 + minute) * 60;
      matched = true;
    }
    let intensity;
    if (/(?:不再?下雨|没下雨|无雨|雨停|晴天|晴朗|no rain|clear skies|dry weather|rain stops)/.test(text)) intensity=0;
    else if (/暴雨|大雨|heavy rain|downpour|rainstorm/.test(text)) intensity=1;
    else if (/小雨|毛毛雨|light rain|drizzle/.test(text)) intensity=rain.light;
    else if (/下雨|降雨|\brain(?:ing|y|fall)?\b/.test(text)) intensity=rain.regular;
    if(intensity!==undefined){
      config.rain=intensity>0;
      if(intensity===0 || intensity===rain.regular) delete config.rainIntensity;
      else config.rainIntensity=intensity;
      delete config.rainPlan;
      matched=true;
    }
    if (/(?:地铁|go (?:train|station)|exhibition go|metro|subway)[^，。,.；;]{0,20}(?:关闭|停运|停用|closed|shut|suspend)/.test(text)) {config.metro = false; delete config.railReopensAt; matched = true;}
    else if (/(?:开放|恢复|重开|open|reopen)[^，。,.；;]{0,12}(?:地铁|go (?:train|station)|exhibition go|metro|subway)|(?:地铁|go (?:train|station)|exhibition go|metro|subway)[^，。,.；;]{0,18}(?:开放|恢复|重开|\bopen\b|reopen)/.test(text)) {config.metro = true; delete config.railReopensAt; matched = true;}
    if (kind === 'scenario') {
      const buses = match(text, '{n}\\s*(?:辆\\s*(?:接驳车|公交车|巴士|车)?|(?:shuttle )?bus(?:es)?)');
      if (buses) {
        const fleet = number(buses[1]);
        config.fleet = [fleet - Math.min(fleet, 2), Number(fleet > 0), Number(fleet > 1)];
        matched = true;
      }
    } else {
      const clauses = text.split(/[，,。；;]|\s+and\s+(?=(?:add|send|remove|move|assign|reassign)\b)/);
      for (const clause of clauses) {
        const target = /东门|east gate|princes[’']? gates/.test(clause) ? 1 : /北门|north gate|manitoba drive/.test(clause) ? 2 : /中央|(?:main|central) (?:hub|station|stop)|bmo field/.test(clause) ? 0 : -1;
        const add = match(clause, '(?:增加|增派|新增|加派|加|add|send)\\s*{n}\\s*(?:辆|(?:shuttle )?bus(?:es)?)');
        const remove = match(clause, '(?:减少|撤掉|撤走|减|remove)\\s*{n}\\s*(?:辆|(?:shuttle )?bus(?:es)?)');
        const move = match(clause, '{n}\\s*辆(?:车|接驳车)?[^，。,.；;]{0,8}(?:调|派|分配)(?:到|去|往|给)|(?:move|assign|reassign|调派|调|派)\\s*{n}\\s*(?:辆|(?:shuttle )?bus(?:es)?|of (?:them|those))');
        if (add) {
          const count = number(add[1]);
          config.fleet[Math.max(target,0)] += count;
          if (target === -1) totalAdd += count;
          matched = true;
        } else if (remove) {
          config.fleet[Math.max(target,0)] -= number(remove[1]);
          matched = true;
        } else if (move && target >= 0) {
          const count = number(move[1] || move[2]);
          if (target !== 0) {config.fleet[0] -= count; config.fleet[target] += count;}
          else {config.fleet[1] -= count; config.fleet[0] += count;}
          if (/其中|of (?:them|those)/.test(clause) && count > totalAdd) throw new InputError('excessMove');
          matched = true;
        }
      }
    }
    // Attendance is shared by both branches; say so instead of a generic error.
    if (!matched && kind === 'intervention' && people) throw new InputError('sameOrigin');
    if (!matched && !(kind === 'scenario' && /散场|音乐节|演唱会|festival|concert/.test(text))) {
      throw new InputError(kind === 'scenario' ? 'badScenario' : 'badIntervention');
    }
    if (config.fleet.some(n => n < 0)) throw new InputError('insufficient');
    return validate(config);
  }

  function random(seed) {
    return () => {
      seed = (Math.imul(seed,1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
  }
  const walkWeights=new WeakMap();
  function selectStop(walks,exit,choice) {
    if(!walkWeights.has(walks)) walkWeights.set(walks,walks.map(routes=>routes.slice(0,stations.length)
      .map(route=>Math.exp(-route.metres/390))));
    const weights=walkWeights.get(walks)[exit];
    let remaining=choice*weights.reduce((sum,weight)=>sum+weight,0);
    return weights.findIndex(weight=>(remaining-=weight)<0);
  }

  const walksFor=(site,config)=>config.profile==='commute'?site.transitWalks:site.walks;
  const railOpen=(config,when)=>config.metro ||
    (config.railReopensAt!==undefined && when>=config.railReopensAt);
  function population(count,site=venue,config=defaults) {
    const rng=random(20271209), walks=walksFor(site,config);
    if(config.profile==='attraction'){
      return attraction.schedule(count,config.arrivalMinutes,20271209,config).map(visitor=>{
        const jitter=Math.floor(rng()*20), metro=rng()<visitor.railShare, choice=rng();
        return {...visitor,stop:selectStop(walks,visitor.exit,choice),metro,jitter,choice};
      });
    }
    if(config.profile) {
      return Array.from({length:count},(_,id)=>{
        const point=scenarios.sample(config.profile,config.arrivalMinutes,rng);
        const jitter=Math.floor(rng()*20);
        const metro=rng()<point.railShare;
        const choice=rng();
        return {id,stop:selectStop(walks,point.exit,choice),exit:point.exit,metro,start:point.start,jitter,choice};
      });
    }
    return Array.from({length:count}, (_,id) => {
      const choice=rng(),metro=rng()<.26;
      const start=Math.floor((rng()+rng())*51);
      const jitter=Math.floor(rng()*30);
      const location=rng();
      const exit=location<.50?0:location<.82?1:2;
      return {id,stop:selectStop(walks,exit,choice),exit,metro,start,jitter,choice};
    });
  }
  function simulate(config, people, site=venue, {summaryOnly=false}={}) {
    people ??= population(config.people,site,config);
    const walks=walksFor(site,config);
    const weather=rain.create(config);
    const incident=config.incident;
    const edge=incident && incident.type!=='exit' ? disruptions.roadEdge(site,incident.target) : null;
    const closedExit=incident?.type==='exit' ? incident.target : null;
    const exitPoint=closedExit===null?null:site.nodes[site.exits[closedExit]];
    const alternative=closedExit===null?null:site.exits.map((n,i)=>({i,p:site.nodes[n]}))
      .filter(x=>x.i!==closedExit).sort((a,b)=>site.distance(exitPoint,a.p)-site.distance(exitPoint,b.p))[0];
    const extra=alternative?site.distance(exitPoint,alternative.p):0;
    const exitRoutes=alternative?walks[alternative.i].map(r=>({
      points:[exitPoint,...r.points],lengths:[extra,...r.lengths],metres:extra+r.metres
    })):null;
    let peopleRerouted=0;
    const agents = people.map(p => {
      const rerouted=alternative && p.exit===closedExit && disruptions.active(incident,p.start);
      if(rerouted) peopleRerouted++;
      const assigned=rerouted?selectStop(walks,alternative.i,p.choice??.5):p.stop;
      // People already walking to, or waiting for, a shuttle keep their route.
      const stop=railOpen(config,p.start) && p.metro ? 3 : assigned;
      const route=rerouted?exitRoutes[stop]:walks[p.exit][stop];
      const walk=route.metres/walkSpeed;
      return {...p,stop,route,arrival:Math.max(p.start+1,Math.round(weather.advance(p.start,walk+p.jitter))),boarded:null};
    });
    const arrivals = stations.map((_, i) => agents.filter(p=>p.stop===i).sort((a,b)=>a.arrival-b.arrival || a.id-b.id));
    // Integrate progress over each weather segment instead of picking the
    // weather at departure. Precompute stops so boarding stays deterministic.
    const departures=new Map();
    const buses=stations.flatMap((_,i)=>{
      const route=site.shuttles[i];
      const dryDrive=route.metres/shuttleSpeed;
      const baseDrive=Math.max(1,Math.round(dryDrive*(1+.46*weather.at(-1))));
      const loop=baseDrive+turnaround;
      const count=config.fleet[i];
      const add=config.reinforcement?.stop===i?config.reinforcement:null;
      return Array.from({length:count+(add?.count??0)},(_,j)=>{
        const activates=j<count ? undefined : add.at+Math.round((j-count)*loop/add.count);
        const bus={stop:i,route,trips:[],activates};
        const nominal=Math.round(baseDrive/2)+Math.round(j*loop/count);
        let start=activates ?? nominal-baseDrive;
        // The lead buses are already on their first circuit when the clock
        // begins. Preserve the old rounded dry duration for that approach.
        let expectedDry=activates===undefined?baseDrive/(1+.46*weather.at(-1)):dryDrive;
        while(start<=limit){
          const plan=edge ? disruptions.drive(site,incident,i,start,expectedDry,weather) : null;
          const arrive=Math.max(start+1,Math.round(plan?.arrive ?? weather.advance(start,expectedDry)));
          if(arrive>limit){
            if(plan) bus.trips.push({start,...plan,arrive});
            break;
          }
          bus.trips.push(plan?{start,...plan,arrive}:{start,arrive});
          if(!departures.has(arrive)) departures.set(arrive,[]);
          departures.get(arrive).push(bus);
          start=arrive+turnaround;
          expectedDry=dryDrive;
        }
        return bus;
      });
    });
    const railTail=config.railReopensAt===undefined ? 0 : Math.min(limit,config.railReopensAt+120);
    const eventTail=incident ? Math.min(limit,(incident.end ?? incident.at)+120) : 0;
    const reinforcementTail=config.reinforcement ? Math.min(limit,config.reinforcement.at+120) : 0;
    const metroRiders = agents.filter(p=>p.stop===3);
    metroRiders.forEach(p=>{p.boarded=p.arrival;});
    const frames=summaryOnly?null:[];
    let peakTotal=0, duration=0, maxWait=0;
    const waiting = stations.map(()=>[]);
    const cursor = [0,0,0];
    const peak = [0,0,0], cleared = [null,null,null];
    const finalArrival = Math.max(0,...agents.map(p=>p.arrival));
    let boardTotal = 0, lastBoard = null;
    const metroArrivals = new Uint16Array(limit+1);
    metroRiders.forEach(p=>metroArrivals[p.arrival]++);
    let metroTotal = 0;
    for (let t=0; t<=limit; t++) {
      metroTotal += metroArrivals[t];
      for (let i=0;i<stations.length;i++) {
        while (cursor[i]<arrivals[i].length && arrivals[i][cursor[i]].arrival <= t) {
          waiting[i].push(arrivals[i][cursor[i]++]);
        }
      }
      for (const bus of departures.get(t) || []) {
        const boarding = waiting[bus.stop].splice(0,config.capacity);
        boarding.forEach(p=>{p.boarded=t;maxWait=Math.max(maxWait,t-p.arrival);});
        boardTotal += boarding.length;
        if (boarding.length) lastBoard=t;
      }
      const queues = waiting.map((line,i) => {
        peak[i] = Math.max(peak[i],line.length);
        if (!line.length && cursor[i] === arrivals[i].length && arrivals[i].length && cleared[i] === null) cleared[i]=t;
        return line.length;
      });
      if(frames) frames.push({queues, boarded:boardTotal, metro:metroTotal});
      peakTotal=Math.max(peakTotal,queues[0]+queues[1]+queues[2]);
      duration=t;
      if (t>=Math.max(finalArrival,summaryOnly?0:Math.max(weather.end,railTail,eventTail,reinforcementTail)) && (boardTotal+metroTotal===agents.length ||
          waiting.every((line,i)=>!line.length || (config.fleet[i]===0 && config.reinforcement?.stop!==i)))) break;
    }
    const demand=arrivals.map(list=>list.length);
    const arrivalDistances=arrivals.map(list=>list.length
      ? {min:Math.min(...list.map(p=>p.route.metres)),max:Math.max(...list.map(p=>p.route.metres))}
      : null);
    const shuttleDemand = agents.length-metroRiders.length;
    const remaining = shuttleDemand-boardTotal;
    const incidentStats=incident?{peopleRerouted,
      detours:buses.flatMap(b=>b.trips).reduce((sum,trip)=>sum+(trip.arrive<=duration?(trip.detours||0):0),0)
    }:null;
    return {config,weather,walks,agents,buses,incidentStats,incidentMark:edge?.points ?? (exitPoint?[exitPoint]:null), frames, duration, peak, cleared, demand, arrivalDistances, shuttleDemand,
      lastBoard:remaining ? null : lastBoard, remaining, metroTotal,
      peakTotal,maxWait};
  }
  function visitorPosition(site,p,time) {
    if(!site.attractionEntrance || p.entry===undefined || time>=p.start || time<p.entry-85) return null;
    const [gx,gy]=site.attractionEntrance;
    const dx=(p.id%19-9)*2.2,dy=(Math.floor(p.id/19)%13-6)*2.1;
    if(time<p.entry){
      const from=site.attractionApproaches[p.approach];
      const f=(time-p.entry+85)/85;
      return [from[0]+(gx-from[0])*f+dx*.35,from[1]+(gy-from[1])*f+dy*.35,'inbound'];
    }
    if(p.admitted===null || time<p.admitted) return [gx+dx,gy+dy,'waiting'];
    const to=site.attractionDwell[p.spot];
    const exit=site.nodes[site.exits[p.exit]];
    const motion=40;
    const f=Math.min(1,(time-p.admitted)/motion),g=Math.max(0,1-(p.start-time)/motion);
    const x=gx+(to[0]+dx-gx)*f, y=gy+(to[1]+dy-gy)*f;
    return [x+(exit[0]-x)*g,y+(exit[1]-y)*g,'inside'];
  }
  function nextBus(run,index,time) {
    const times=run.buses.filter(bus=>bus.stop===index).map(bus=>bus.trips.find(trip=>trip.arrive>=time)?.arrive)
      .filter(t=>Number.isFinite(t)&&t<=limit);
    return times.length ? Math.min(...times) : null;
  }
  function busPosition(run,bus,time) {
    if(bus.activates!==undefined && time<bus.activates) return null;
    const trip=bus.trips.find(leg=>leg.arrive>time);
    if(trip?.segments?.length){
      const path=trip.segments;
      const seg=path.find(x=>x.end>time) || path.at(-1);
      const frac=Number.isFinite(seg.end)?run.weather.progress(seg.start,seg.end,time):0;
      const dx=seg.to[0]-seg.from[0],dy=seg.to[1]-seg.from[1];
      return [seg.from[0]+dx*frac,seg.from[1]+dy*frac,dx||dy?dx:1,dy];
    }
    const progress=trip?run.weather.progress(trip.start,trip.arrive,time):1;
    const {points,lengths,metres}=bus.route;
    let left=progress*metres;
    for(let i=0;i<lengths.length;i++){
      const [x,y]=points[i],[tx,ty]=points[i+1],n=lengths[i];
      if(n&&left<=n) return [x+(tx-x)*left/n,y+(ty-y)*left/n,tx-x,ty-y];
      left-=n;
    }
    return [...points.at(-1),1,0];
  }
  return {stations, defaults, InputError, parse,validate,population,simulate,nextBus,railOpen,busPosition,fleetAt,visitorPosition};
})();
if (typeof module !== 'undefined') module.exports=CityEngine;

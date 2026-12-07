'use strict';

// The attendee page's planner: for one rider leaving a stadium (BMO Field, Wembley, Citi Field),
// when to leave, which way to travel to the preset destination and how long it takes. It runs the same crowd model as Future events
// (future-toronto.js) for the whole crowd, then follows one rider through it: the walk to where
// they get on, their place in the line, the ride. Two crowd cases (people leave the stands over
// 30 or 15 minutes) give every arrival a range instead of a single minute.
// Pure: no DOM. The page code is trip-ui.js.
const CityTrip=(()=>{
  const node=typeof module!=='undefined';
  const engine=node?require('./future-toronto.js'):CityFutureToronto;
  const ROUTE=node?require('./trip-route.js'):CityTripRoute;
  const OFFSETS=[0,5,10,15,20,25,30];
  const WAIT=15;            // the "leave now or wait 15 minutes" comparison
  const CLOSE_ENOUGH=3;     // minutes: a later start that arrives this close is worth it if the line is shorter
  const CLOSED_ROAD=10;     // minutes added to a road trip when a road on the way is closed

  const clock=minute=>{
    const m=((Math.round(minute)%1440)+1440)%1440;
    return String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');
  };
  const parseClock=text=>{
    const match=/^(\d{1,2}):(\d{2})$/.exec(String(text||'').trim());
    return match?Number(match[1])*60+Number(match[2]):null;
  };
  // Static windows start every 15 minutes from 06:00 to 23:45 (scripts/build_static_data.py).
  const windowStart=minute=>Math.min(23*60+45,Math.max(6*60,Math.floor(minute/15)*15));
  const roadKey=name=>String(name||'').toLowerCase().replace(/[^a-z0-9 ]/g,'').replace(/\s+/g,' ').trim();

  // The timetabled trains (GO, the Tube at Wembley Park, the 7 at Citi Field): the published
  // timetable, or (when it is missing) the usual pattern, marked as an estimate. A day with no
  // trains at all is a closure, not a missing timetable. The riders' direction is called 'east'
  // here, whichever way it is in the data window (Manhattan-bound 7 trains are 'west' there).
  function railFor(source,start,end,route=ROUTE){
    if(route.railDirection==='west'&&source?.departures)
      source={...source,departures:source.departures.map(train=>({...train,direction:train.direction==='west'?'east':'west'}))};
    if(source?.suspended)return {...source,departures:[]};
    if(['ok','partial'].includes(source?.status))return source;
    const departures=[];
    const {every,until}=route.railEstimate;
    for(let minute=Math.ceil(start/every)*every;minute<end&&minute<=until;minute+=every)
      departures.push({minute,direction:'east'},{minute,direction:'west'});
    return {status:'estimated',kind:'estimate',sourceStatus:source?.status??'unavailable',departures};
  }

  // Hand-written notices between their dates, then live ones (trip-alerts.js) for this evening.
  // A notice with warn:true is shown but leaves its ways open (a delay, a partial closure).
  // Event-day extra trains the published timetable leaves out (TfL runs the Jubilee and the
  // Metropolitan as often as they can after Wembley events): fill gaps longer than `every`
  // minutes in the riders' direction for `minutes` after the end, never past the last train.
  function withEventTrains(rail,end,route=ROUTE){
    const extra=route.eventService;
    const east=(rail.departures||[]).filter(train=>train.direction==='east').map(train=>train.minute).sort((a,b)=>a-b);
    if(!extra||rail.suspended||!east.length)return rail;
    const until=Math.min(end+extra.minutes,east.at(-1));
    const added=[];
    let last=end;
    for(const minute of [...east.filter(at=>at>end&&at<=until),until+extra.every]){
      for(let at=last+extra.every;at<minute&&at<=until;at+=extra.every)added.push({minute:at,direction:'east',extra:true});
      last=Math.max(last,minute);
    }
    return added.length?{...rail,departures:[...rail.departures,...added].sort((a,b)=>a.minute-b.minute),eventTrains:added.length}:rail;
  }

  function activeNotices(date,route=ROUTE,live=[]){
    return [...(route.notices||[]),...live].filter(notice=>(!notice.from||date>=notice.from)&&(!notice.to||date<=notice.to));
  }

  function closedRoads(mode,roads){
    if(!mode.roads?.length)return [];
    const wanted=new Set(mode.roads.map(roadKey));
    const names=(roads?.items||[]).filter(item=>item.closed&&wanted.has(roadKey(item.name))).map(item=>item.name);
    return [...new Set(names)];
  }

  // First service minute k ≥ from at which a rider in `position` boards, everyone ahead
  // boarding first: the people served before k plus the room at k must reach the position.
  function boardAt(ready,served,capacity,join,from){
    let position=1,before=0;
    for(let i=0;i<=join&&i<ready.length;i++)position+=ready[i];
    for(let k=0;k<ready.length;k++){
      if(k>=from&&capacity[k]>0&&before+capacity[k]>=position)return k;
      before+=served[k];
    }
    return null;
  }

  // A streetcar line's own line-up: its share of the TTC riders, one car every few minutes.
  function streetcarQueue(frames,mode,end){
    const ready=frames.map(frame=>frame.readyTTC*mode.share);
    const served=[],capacity=[];
    let queue=0;
    for(const [minute,arrived] of ready.entries()){
      queue+=arrived;
      const runs=minute%mode.every===0&&(mode.last==null||end+minute<=mode.last); // no last: runs all night (LIRR)
      capacity.push(runs?mode.seats:0);
      const boarded=runs?Math.min(queue,mode.seats):0;
      queue-=boarded;
      served.push(boarded);
    }
    return {ready,served,capacity};
  }

  function crowdRuns({crowd,weather,rail,end,horizon,goOpen,route=ROUTE}){
    const split={...route.split};
    if(!goOpen){
      // Train riders take the other lines or walk instead.
      split.ttc+=Math.round(split.rail*.7);
      split.rail=0;
    }
    return route.cases.map(c=>{
      const base={people:Math.round(crowd*c.people),release:c.release,gates:[34,33,33],
        railShare:split.rail,eastbound:split.eastbound,ttcShare:split.ttc,shuttleShare:0,
        carShare:split.car,rideShare:split.ride,start:end,horizon,goSeats:c.goSeats,shuttleSeats:50,
        ...route.road,roadCapacity:Infinity,ttcWait:0,ttc:true,railOpen:goOpen,weather};
      const [result]=engine.compare(base,{rail,shuttle:{outbound:route.modes.drive.ride[0],return:12}},[{fleet:0,weather}]);
      return {base,frames:result.frames};
    });
  }

  // One rider, one way to travel, leaving `offset` minutes after the end, in one crowd case.
  function leg(id,mode,run,caseIndex,offset,ctx){
    const {end,weather,rail}=ctx;
    const [walkFactor,driveFactor]=engine.weatherFactors[weather];
    const leave=end+offset;
    // Leaving at the final whistle puts you in the middle of the crowd on the concourses:
    // the stands empty over `release` minutes, so getting out takes up to half of that.
    const exit=Math.max(0,Math.ceil(run.base.release/2-offset));
    if(mode.kind==='walk'){
      const minutes=exit+Math.ceil(mode.minutes[caseIndex]*walkFactor);
      return {leave,walk:minutes,line:0,ride:0,board:leave,arrive:leave+minutes};
    }
    const walk=exit+Math.ceil(mode.walk*walkFactor);
    const join=offset+walk;
    const frames=run.frames;
    const n=frames.length;
    if(join>=n)return null;
    let ready,served,capacity,from=join;
    if(mode.kind==='train'){
      const seats=run.base.goSeats;
      const trains=new Array(n).fill(0);
      for(const train of rail.departures||[])
        if(train.direction==='east'&&train.minute-end>=0&&train.minute-end<n)trains[train.minute-end]++;
      ready=frames.map(f=>f.readyEast);served=frames.map(f=>f.boardedEast);capacity=trains.map(count=>count*seats);
    }else if(mode.kind==='streetcar'||mode.kind==='rail'){
      ({ready,served,capacity}=streetcarQueue(frames,mode,end));
    }else if(mode.kind==='drive'){
      const room=run.base.carRelease*run.base.carOccupancy;
      ready=frames.map(f=>f.readyCar);served=frames.map(f=>f.carsOut);capacity=frames.map(()=>room);
    }else{
      const room=run.base.ridePickups*run.base.rideOccupancy;
      ready=frames.map(f=>f.readyRide);served=frames.map(f=>f.ridesOut);capacity=frames.map(()=>room);
      from=join+run.base.rideWait; // the car has to get to you
    }
    const board=boardAt(ready,served,capacity,join,from);
    if(board===null)return null;
    const slow=['drive','rideshare','streetcar'].includes(mode.kind)?driveFactor:1;
    const ride=Math.ceil(mode.ride[caseIndex]*slow)+(ctx.closed[id]?.length&&mode.kind!=='train'?CLOSED_ROAD:0);
    return {leave,walk,line:board-join,ride,board:end+board,arrive:end+board+ride};
  }

  function option(id,ctx,offset){
    const mode=ctx.route.modes[id];
    const legs=ctx.runs.map((run,i)=>leg(id,mode,run,i,offset,ctx));
    if(legs.includes(null))return null;
    const [low,high]=legs;
    const pair=(a,b)=>[Math.min(a,b),Math.max(a,b)];
    return {id,offset,leave:low.leave,walk:high.walk,line:pair(low.line,high.line),ride:pair(low.ride,high.ride),
      boardTime:[low.board,high.board],arrive:[Math.min(low.arrive,high.arrive),Math.max(low.arrive,high.arrive)]};
  }

  // The best start time for one way to travel: the earliest worst-case arrival, unless
  // starting a little later arrives about as soon with a shorter line.
  function bestOffset(choices){
    const valid=choices.filter(Boolean);
    if(!valid.length)return null;
    const soonest=Math.min(...valid.map(choice=>choice.arrive[1]));
    const near=valid.filter(choice=>choice.arrive[1]<=soonest+CLOSE_ENOUGH);
    near.sort((a,b)=>a.line[1]-b.line[1]||a.offset-b.offset);
    return near[0];
  }

  // Ranking: the middle of the arrival range, with long walks counted a bit heavier
  // (every 3 minutes of walking past 20 count as 4), so a 45-minute walk only wins clearly.
  const score=choice=>(choice.arrive[0]+choice.arrive[1])/2+Math.max(0,choice.walk-20)/3;

  function longestStep(choice){
    const steps=[['walk',choice.walk],['queue',choice.line[1]],['ride',choice.ride[1]]];
    return steps.reduce((a,b)=>b[1]>a[1]?b:a)[0];
  }

  // plan({date, end, crowd, window}) → everything the first screen shows.
  // window is the Future events window for Toronto (static file or API), or null offline.
  function plan({date,end,crowd='full',window,drove=false,route=ROUTE,live=[]}){
    const people=route.crowds[crowd]??route.crowds.full;
    const start=window?.start??windowStart(end);
    const windowEnd=start+(window?.horizon??240);
    const horizon=Math.max(90,windowEnd-end);
    const weatherSource=window?.weather;
    const weather=['ok','partial'].includes(weatherSource?.status)&&engine.weatherFactors[weatherSource.kind]?weatherSource.kind:'dry';
    // A city's second venue shares the city's data window for the weather only: its timetable is
    // another station's (windowRail:false), so these trains run on the usual pattern.
    const rail=withEventTrains(railFor(route.windowRail===false?null:window?.rail,end,end+horizon,route),end,route);
    const notices=activeNotices(date,route,live);
    const train=route.train;
    const off=new Map();
    if(rail.suspended)off.set(train,{reason:'noService'});
    for(const notice of notices)if(!notice.warn)for(const id of notice.modes)if(!off.has(id))off.set(id,{reason:'notice',notice});
    const goOpen=!off.has(train);
    const runs=crowdRuns({crowd:people,weather,rail,end,horizon,goOpen,route});
    const closed=Object.fromEntries(Object.entries(route.modes).map(([id,mode])=>[id,closedRoads(mode,window?.roads)]));
    const ctx={end,weather,rail,runs,closed,route};
    const chosen=new Set([...route.defaultModes,...(drove?['drive']:[])]);
    const options=Object.keys(route.modes).filter(id=>chosen.has(id)).map(id=>{
      const mode=route.modes[id];
      const base={id,kind:mode.kind,line:mode.line,board:mode.board,closedRoads:closed[id]};
      if(off.has(id))return {...base,available:false,...off.get(id)};
      const byOffset=OFFSETS.map(offset=>option(id,ctx,offset));
      const best=bestOffset(byOffset);
      if(!best)return {...base,available:false,reason:'missed'};
      return {...base,available:true,...best,longest:longestStep(best),byOffset};
    });
    const open=options.filter(choice=>choice.available).sort((a,b)=>score(a)-score(b)||a.line[1]-b.line[1]);
    const primary=open[0]||null;
    const backups=open.slice(1,3);

    // Leave now or wait 15 minutes, for the main choice (worst case: the safe promise).
    let compare=null;
    if(primary){
      const now=primary.byOffset[0], later=primary.byOffset[OFFSETS.indexOf(WAIT)];
      if(now&&later)compare={wait:WAIT,lineNow:now.line[1],saved:Math.max(0,now.line[1]-later.line[1]),
        later:Math.max(0,later.arrive[1]-now.arrive[1]),arriveNow:now.arrive,arriveLater:later.arrive};
    }

    // Last services. The GO timetable's last eastbound train in the window counts as the last
    // one only when it leaves well before the window ends.
    const eastTimes=(rail.departures||[]).filter(train=>train.direction==='east'&&train.minute>=end).map(train=>train.minute);
    const lastGo=eastTimes.length&&Math.max(...eastTimes)<windowEnd-30?Math.max(...eastTimes):null;
    const last={[train]:lastGo};
    for(const [id,mode] of Object.entries(route.modes))if(mode.last!=null)last[id]=mode.last;
    const alerts=[];
    if(off.get(train)?.reason==='noService')alerts.push({kind:'noService',mode:train,replaced:primary?.id});
    for(const notice of notices)alerts.push({kind:'notice',notice,replaced:notice.warn?null:primary?.id});
    for(const choice of [primary,...backups].filter(Boolean)){
      const lastService=last[choice.id];
      if(lastService!=null&&choice.boardTime[1]>=lastService-10)alerts.push({kind:'lastService',mode:choice.id,time:lastService,estimate:choice.id!==train||rail.status==='estimated'});
    }
    for(const choice of options)if(choice.closedRoads?.length&&choice.available)
      alerts.push({kind:'roadClosed',mode:choice.id,roads:choice.closedRoads});
    const missed=options.filter(choice=>choice.reason==='missed').map(choice=>choice.id);
    const exits=route.cases.map(c=>Math.ceil(c.release/2)).sort((a,b)=>a-b);
    const [walkFactor,driveFactor]=engine.weatherFactors[weather];
    return {date,end,crowd,drove,people,weather,exit:[exits[0],exits.at(-1)],walkFactor,driveFactor,weatherStatus:weatherSource?.status??'unavailable',
      rail:{status:rail.status,suspended:Boolean(rail.suspended),estimate:rail.status==='estimated',eventTrains:rail.eventTrains||0},route:route.venue,
      options,primary,backups,compare,last,alerts,missed};
  }

  // The venue's crowd option (full / half / small) closest to a head count, on a log scale
  // (20,000 is nearer 45,000 than 2,000 is to 20,000). null when the count is not a number.
  function crowdFor(crowds,people){
    const count=Number(people);
    if(!Number.isFinite(count)||count<=0)return null;
    let best=null,gap=Infinity;
    for(const [key,size] of Object.entries(crowds||{})){
      const distance=Math.abs(Math.log(size/count));
      if(distance<gap){best=key;gap=distance;}
    }
    return best;
  }

  return {plan,railFor,withEventTrains,boardAt,clock,parseClock,windowStart,activeNotices,closedRoads,crowdFor,OFFSETS,WAIT};
})();
if(typeof module!=='undefined')module.exports=CityTrip;

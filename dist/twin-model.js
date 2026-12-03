'use strict';

// All times in seconds; capacity and travel times are synthetic.
const CityTwinModel=(()=>{
  const names=['attraction','concert'], step=5, cap=32, seats=138, every=165;
  const travel={attraction:205,concert:234}, walk={attraction:330,concert:405};
  const defaults=Object.freeze({seed:20271209,storm:Object.freeze({at:1200,end:2100,intensity:1}),
    shift:Object.freeze({at:1500,count:2,from:'attraction',to:'concert'}),
    fleet:Object.freeze({attraction:5,concert:4}),people:Object.freeze({attraction:560,concert:660}),
    concertEnd:1920,step,capacity:cap,seatsPerTrain:seats,trainEvery:every});
  function validShift(s){
    return s==null||(names.includes(s.from)&&names.includes(s.to)&&s.from!==s.to&&
      Number.isInteger(s.count)&&s.count>=0&&s.count<=defaults.fleet[s.from]&&
      Number.isInteger(s.at)&&s.at>=0&&s.at<=5400);
  }
  function run({storm=null,react=true,shift=null,seed=defaults.seed}={}){
    if(!validShift(shift))throw new RangeError('Invalid twin fleet shift');
    if(storm){
      storm={at:storm.at,end:storm.end??(storm.at+storm.duration),intensity:storm.intensity??1};
      if(!Number.isFinite(storm.at)||!Number.isFinite(storm.end)||storm.at<0||storm.at>=storm.end||
        storm.end>7200||!Number.isFinite(storm.intensity)||storm.intensity<0||storm.intensity>1)
        throw new RangeError('Invalid twin storm');
    }
    shift=shift?.count?{...shift}:null;
    const attraction=typeof CityAttraction!=='undefined'?CityAttraction:require('./attraction.js');
    const settings={people:defaults.people.attraction,arrivalMinutes:30,dwellMinutes:22,closingMinutes:44,entryRate:48};
    const base=attraction.schedule(settings.people,settings.arrivalMinutes,seed,settings);
    let reaction=null;
    if(storm&&storm.intensity&&react){
      const model=typeof CityRainBehavior!=='undefined'?CityRainBehavior:require('./rain-behavior.js');
      reaction=model.build(settings,storm,{seed,visitors:base});
    }
    const visitors=reaction?.visitors??base;
    let state=(seed^0xb4eec32d)>>>0;
    const random=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/2**32);
    const rainAt=t=>storm&&t>=storm.at&&t<storm.end?storm.intensity:0;
    const districts=Object.fromEntries(names.map(name=>[name,{queue:[],arrivals:[],index:0,ready:0,
      total:0,boarded:0,shuttleBoarded:0,directRail:0,delivered:0,peakQueue:0,peakAt:0,
      lastBoard:null,lastShuttle:null,maxWait:0,sumWait:0,sumRailWait:0}]));
    function enqueue(name,id,start,direct,approach){
      const d=districts[name];
      d.total++;if(direct)d.directRail++;
      d.arrivals.push({name,id,stopAt:start+35+Math.floor(100*approach),direct});
    }
    for(const p of visitors){
      const preference=random(), approach=random();
      enqueue('attraction',p.id,p.start,!!p.directRail||preference<.27,approach);
    }
    for(let id=0;id<defaults.people.concert;id++){
      const u=random(), j=random();
      const offset=u<.12?-240+j*235:u<.81?290*j**1.55:290+280*j;
      enqueue('concert',id,Math.floor(defaults.concertEnd+offset),random()<.43,random());
    }
    for(const name of names)districts[name].arrivals.sort((a,b)=>a.stopAt-b.stopAt||a.id-b.id);
    const buses=[];
    for(const district of names)for(let n=0;n<defaults.fleet[district];n++)
      buses.push({id:buses.length,district,state:'idle',ready:n*18,start:0,end:0,payload:[],target:null,at:'district'});
    const rail={queue:[],arrivals:[],boarded:0,peakQueue:0,peakAt:0,lastBoard:null,lastTrain:null,recentBoarded:0};
    const move={requested:shift?.count??0,selected:0,completed:0};
    const frames=[];
    let nextHubRelease=0;
    function leg(bus,mode,t,duration){
      bus.state=mode;bus.start=t;bus.end=t+Math.ceil(duration*(1+.34*rainAt(t))/step)*step;
    }
    function transfer(bus,t){
      leg(bus,'transfer',t,(bus.at==='hub'?0:travel[bus.district])+travel[bus.target]+30);
    }
    for(let t=0;t<=9000;t+=step){
      for(const name of names){
        const d=districts[name];
        while(d.index<d.total&&d.arrivals[d.index].stopAt<=t){
          const p=d.arrivals[d.index++];
          if(p.direct)rail.arrivals.push({p,at:t+walk[name]+Math.ceil(rainAt(t)*70)});
          else d.queue.push(p);
        }
        if(d.queue.length>d.peakQueue){d.peakQueue=d.queue.length;d.peakAt=t;}
      }
      if(shift&&!move.selected&&t>=shift.at){
        const chosen=buses.filter(b=>b.district===shift.from)
          .sort((a,b)=>Number(a.state!=='idle')-Number(b.state!=='idle')||a.end-b.end||a.id-b.id).slice(0,shift.count);
        for(const b of chosen){
          b.target=shift.to;move.selected++;
          if(b.state==='idle'&&b.at==='district')transfer(b,t);
        }
      }
      for(const b of buses){
        if(b.state==='idle'||b.end>t)continue;
        if(b.state==='outbound'){
          for(const p of b.payload)rail.arrivals.push({p,at:t+20});
          districts[b.district].delivered+=b.payload.length;
          b.payload=[];b.state='idle';b.at='hub';b.ready=t+20;
        }else if(b.state==='transfer'){
          b.district=b.target;b.target=null;b.at='district';b.state='idle';b.ready=t+15;move.completed++;
        }else{
          b.state='idle';b.at='district';b.ready=t+15;
          if(b.target)transfer(b,t);
        }
      }
      // The routes compete for one station bay: the larger live pickup queue
      // gets the next release, and the other buses stay queued at the hub.
      if(t>=nextHubRelease){
        const b=buses.filter(b=>b.state==='idle'&&b.at==='hub'&&b.ready<=t).sort((a,b)=>
          districts[b.target??b.district].queue.length-districts[a.target??a.district].queue.length||
          a.ready-b.ready||a.id-b.id)[0];
        if(b){
          if(b.target)transfer(b,t);else leg(b,'return',t,travel[b.district]*.86);
          nextHubRelease=t+32;
        }
      }
      for(const name of names){
        const d=districts[name];
        const b=buses.find(b=>b.district===name&&b.state==='idle'&&b.at==='district'&&b.ready<=t&&!b.target);
        if(!b||!d.queue.length||t<d.ready||(d.queue.length<12&&t-d.queue[0].stopAt<65&&d.index<d.total))continue;
        b.payload=d.queue.splice(0,cap);
        for(const p of b.payload){p.shuttleAt=t;d.shuttleBoarded++;}
        d.lastShuttle=t;d.ready=t+22;leg(b,'outbound',t,travel[name]);
      }
      if(rail.arrivals.length){
        rail.arrivals.sort((a,b)=>a.at-b.at||names.indexOf(a.p.name)-names.indexOf(b.p.name)||a.p.id-b.p.id);
        let n=0;
        while(n<rail.arrivals.length&&rail.arrivals[n].at<=t)rail.queue.push(rail.arrivals[n++]);
        if(n)rail.arrivals.splice(0,n);
      }
      if(rail.queue.length>rail.peakQueue){rail.peakQueue=rail.queue.length;rail.peakAt=t;}
      if(t>0&&t%every===0){
        const boarded=rail.queue.splice(0,seats);
        for(const {p,at} of boarded){
          const d=districts[p.name], wait=(p.shuttleAt==null?0:p.shuttleAt-p.stopAt)+t-at;
          d.boarded++;d.sumWait+=wait;d.sumRailWait+=t-at;d.maxWait=Math.max(d.maxWait,wait);d.lastBoard=t;
        }
        rail.boarded+=boarded.length;if(boarded.length)rail.lastBoard=t;
        rail.lastTrain=t;rail.recentBoarded=boarded.length;
      }
      function live(name){
        const d=districts[name];
        return {queue:d.queue.length,waiting:d.queue.length,delivered:d.delivered,boarded:d.boarded,total:d.total,
          fleet:buses.filter(b=>b.district===name).length,oldestWait:d.queue.length?t-d.queue[0].stopAt:0,
          railQueue:rail.queue.filter(x=>x.p.name===name).length};
      }
      const activity=reaction?.snapshot(t);
      frames.push({time:t,rain:rainAt(t),attraction:live('attraction'),concert:live('concert'),
        rail:{queue:rail.queue.length,boarded:rail.boarded,lastTrain:rail.lastTrain,recentBoarded:rail.recentBoarded},
        buses:buses.map(b=>({id:b.id,district:b.district,state:b.state,at:b.at,target:b.target,
          progress:b.state==='idle'?0:(t-b.start)/(b.end-b.start),riders:b.payload.length})),
        sheltered:activity?.sheltering??0,waitingForRain:activity?.waitingForRain??0,
        earlyExited:activity?.earlyExited??0,continuing:activity?.continuing??0,
        rerouted:visitors.filter(p=>p.directRail&&p.start<=t).length,shift:{...move}});
      if(t>=Math.max(defaults.concertEnd+600,storm?.end??0,(shift?.at??0)+60)&&
        rail.boarded===districts.attraction.total+districts.concert.total&&move.requested===move.completed)break;
    }
    function summary(name){
      const d=districts[name];
      return {total:d.total,boarded:d.boarded,shuttleBoarded:d.shuttleBoarded,directRail:d.directRail,
        peakQueue:d.peakQueue,peakAt:d.peakAt,lastBoard:d.lastBoard,lastShuttle:d.lastShuttle,
        avgWait:d.boarded?d.sumWait/d.boarded:null,maxWait:d.maxWait,
        avgRailWait:d.boarded?d.sumRailWait/d.boarded:null,unserved:d.total-d.boarded};
    }
    const duration=frames.at(-1).time;
    const stats={attraction:summary('attraction'),concert:summary('concert'),
      rail:{peakQueue:rail.peakQueue,peakAt:rail.peakAt,boarded:rail.boarded,lastBoard:rail.lastBoard,seatsPerTrain:seats},
      shift:{...move},behavior:{groups:reaction?.groups??null,peakSheltered:Math.max(...frames.map(f=>f.sheltered)),
        rerouted:frames.at(-1).rerouted}};
    return {frames,duration,stats,config:{storm,react:Boolean(react),shift,seed},
      frameAt:t=>frames[Math.floor(Math.max(0,Math.min(duration,Number(t)||0))/step)]};
  }
  return {defaults,validShift,run};
})();
if(typeof module!=='undefined')module.exports=CityTwinModel;

'use strict';

const CityFutureToronto = (() => {
  const weatherFactors={
    dry:[1,1], light:[1.12,1.1], rain:[1.35,1.3], flurries:[1.23,1.2], snow:[1.65,1.6]
  };

  function normalizeNumbers(text){
    return text.normalize('NFKC').replace(/[٠-٩۰-۹]/gu,digit=>String(digit.charCodeAt(0)&15))
      .replace(/٬/gu,',');
  }

  function readScenario(text){
    const input=normalizeNumbers(text);
    const result={};
    const people=input.match(/(\d[\d, .\u202f]*\d|\d)\s*(?:名|位|人|people\b|attendees\b|spectateurs?\b|personas?\b|человек|شخص)/iu);
    if(people)result.people=Number(people[1].replace(/\D/g,''));
    const date=input.match(/\b\d{4}-\d{2}-\d{2}\b/);
    const time=input.match(/\b(?:[01]?\d|2[0-3]):[0-5]\d\b/);
    if(date)result.date=date[0];
    if(time)result.time=time[0].padStart(5,'0');
    if(/暴雪|大雪|heavy snow|snowstorm|forte neige|nevada intensa|сильн[а-яё]* снег|ثلوج كثيفة/iu.test(input))result.weather='snow';
    else if(/暴雨|大雨|heavy rain|forte pluie|lluvia intensa|ливень|أمطار غزيرة/iu.test(input))result.weather='rain';
    else if(/小雨|light rain|pluie légère|lluvia ligera|слабый дождь|أمطار خفيفة/iu.test(input))result.weather='light';
    else if(/无雨|晴天|\bdry\b|temps sec|tiempo seco|без осадков|طقس جاف/iu.test(input))result.weather='dry';
    if(/(?:地铁|TTC).{0,8}(?:停运|关闭)|(?:subway|TTC).{0,20}(?:closed|shut down|suspended|outage)|métro fermé|metro cerrado|метро закрыто|المترو مغلق/iu.test(input))result.ttc=false;
    else if(/地铁正常|TTC running|subway running|métro ouvert|metro abierto|метро работает|المترو يعمل/iu.test(input))result.ttc=true;
    return result;
  }

  function assignedGate(value,gates){
    if(value<gates[0])return 0;
    return value<gates[0]+gates[1]?1:2;
  }

  function sample(index,salt){
    let seed=Math.imul(index+1,0x9e3779b1)^salt;
    seed=Math.imul(seed^(seed>>>16),0x21f0aaad);
    seed=Math.imul(seed^(seed>>>15),0x735a2d97);
    return ((seed^(seed>>>15))>>>0)/4294967296*100;
  }

  function run(base,sources,plan){
    const a={...base,...plan};
    // A published timetable with no trains at the station all day is a closure, not a wait.
    if(sources.rail?.suspended)a.railOpen=false;
    const {people,horizon,start}=a;
    const sourceWeather=sources.weather?.kind;
    const weather=a.weather==='forecast'?sourceWeather||'dry':
      a.weather==='history'?sources.historyWeather||'dry':a.weather;
    const [walkFactor,driveFactor]=weatherFactors[weather];
    const walk={
      east:[6,5,9], west:[6,5,9], shuttle:[6,4,8], direct:[14,12,10],
      ttc:[14,12,10], car:[8,7,6], ride:[7,8,5]
    };
    const ready=Object.fromEntries(Object.keys(walk).map(mode=>[mode,new Int32Array(horizon+1)]));
    const ttcEnd=a.railShare+a.ttcShare;
    const shuttleEnd=ttcEnd+a.shuttleShare;
    const carEnd=shuttleEnd+a.carShare;
    const rideEnd=carEnd+a.rideShare;
    const trains=Array.from({length:horizon+1},()=>[]);
    for(const train of a.railOpen===false?[]:sources.rail?.departures||[]){
      const minute=train.minute-start;
      if(minute>=0&&minute<=horizon)trains[minute].push(train.direction);
    }
    // Other stations near the venue (future-stations.js): the other-transit riders split between
    // them by share, and each one boards up to `seats` people per train every `every` minutes
    // (on the local clock) until its last train. Without lines that share leaves without queuing.
    const lines=(a.ttc&&a.lines||[]).filter(line=>line.open!==false&&line.share>0);
    const lineShare=lines.reduce((sum,line)=>sum+line.share,0);
    const lineReady=lines.map(()=>new Int32Array(horizon+1));
    const lineQueue=lines.map(()=>0);
    const lineResults=lines.map(line=>({id:line.id,boarded:0,peak:0,last:null}));
    for(let i=0;i<people;i++){
      const gate=assignedGate(sample(i,451),a.gates);
      const intent=sample(i,113);
      let channel='direct';
      if(intent<a.railShare){
        channel=a.railOpen===false||sample(i,911)<(a.redirect??0)?'shuttle':sample(i,353)<a.eastbound?'east':'west';
      }else if(intent<ttcEnd)channel=a.ttc?'ttc':'shuttle';
      else if(intent<shuttleEnd)channel='shuttle';
      else if(intent<carEnd)channel='car';
      else if(intent<rideEnd)channel='ride';
      if(channel==='ttc'&&a.lines?.length){
        if(!lines.length)channel='shuttle';
        else{
          let pick=sample(i,727)/100*lineShare,index=0;
          while(index<lines.length-1&&pick>=lines[index].share)pick-=lines[index++].share;
          const minute=Math.floor(i*a.release/people)+Math.ceil((lines[index].walk+(sources.shuttle?.crossing??0))*walkFactor);
          if(minute<=horizon)lineReady[index][minute]++;
          continue;
        }
      }
      const walking=Math.ceil((walk[channel][gate]+(sources.shuttle?.crossing??0))*walkFactor);
      const minute=Math.floor(i*a.release/people)+walking+(channel==='ttc'?a.ttcWait:0);
      if(minute<=horizon)ready[channel][minute]++;
    }

    const route=sources.shuttle;
    const canDrive=route?.status!=='blocked';
    const onward=Math.ceil((route?.outbound??12)*driveFactor);
    const returnTime=Math.ceil((route?.return??12)*driveFactor)+3;
    const buses=Array(a.fleet).fill(0);
    const arrivals=Array.from({length:horizon+1},()=>[]);
    const boundaryQueue=[];
    const queue={east:0,west:0,shuttle:0,car:0,ride:0};
    const timeline=[];
    const frames=[];
    const shuttleTrips=[];
    let gone=0,rail=0,shuttle=0,car=0,ride=0,ttc=0,peak=0,clear=null,join=-1,eligibleRide=0;
    const readyForPickup=new Int32Array(horizon+1);
    let pickupCredit=0,profileIndex=0;

    function dispatchCars(mode,limit,occupancy,eligible,arrival){
      let available=Math.min(queue[mode],eligible);
      let pickedUp=0;
      for(let vehicle=0;vehicle<limit&&available>0;vehicle++){
        const group=Math.min(available,occupancy);
        arrivals[arrival].push({mode,people:group});
        available-=group;
        pickedUp+=group;
      }
      queue[mode]-=pickedUp;
      return pickedUp;
    }

    for(let minute=0;minute<=horizon;minute++){
      for(const mode of Object.keys(queue))queue[mode]+=ready[mode][minute];
      while(a.rideProfile?.[profileIndex+1]?.at<=minute)profileIndex++;
      const service=a.rideProfile?.[profileIndex];
      const delay=minute+(a.rideProfile?service?.wait??Infinity:a.rideWait);
      if(delay<=horizon)readyForPickup[delay]+=ready.ride[minute];
      eligibleRide+=readyForPickup[minute];
      // Carry fractions across minutes. An unused pickup opportunity expires.
      pickupCredit+=a.rideProfile?service?.rides??0:60*a.ridePickups;
      const rideSlots=Math.floor(pickupCredit/60);
      pickupCredit-=rideSlots*60;
      let boardedLines=0;
      for(const [index,line] of lines.entries()){
        lineQueue[index]+=lineReady[index][minute];
        const clock=start+minute;
        if(lineQueue[index]&&clock%line.every===0&&(line.last==null||clock<=line.last)){
          const boarded=Math.min(lineQueue[index],line.seats);
          lineQueue[index]-=boarded;
          lineResults[index].boarded+=boarded;
          lineResults[index].last=minute;
          boardedLines+=boarded;
        }
        lineResults[index].peak=Math.max(lineResults[index].peak,lineQueue[index]);
      }
      const waitingLines=lineQueue.reduce((sum,count)=>sum+count,0);
      peak=Math.max(peak,queue.east+queue.west+queue.shuttle+queue.car+queue.ride+waitingLines);
      let boardedGO=0,boardedEast=0;
      for(const direction of trains[minute]){
        const boarded=Math.min(queue[direction],a.goSeats);
        queue[direction]-=boarded;
        boardedGO+=boarded;
        if(direction==='east')boardedEast+=boarded;
      }
      rail+=boardedGO;
      let vehicles=0,boardingShuttle=0,carsOut=0,ridesOut=0;
      if(queue.shuttle&&join===-1)join=minute;
      const arrival=minute+onward;
      if(canDrive&&arrival<=horizon){
        for(const [index,time] of buses.entries()){
          if(!queue.shuttle)break;
          if(time>minute)continue;
          if(queue.shuttle<a.shuttleSeats&&minute-join<4)break;
          const boarded=Math.min(queue.shuttle,a.shuttleSeats);
          queue.shuttle-=boarded;
          arrivals[arrival].push({mode:'shuttle',people:boarded,index});
          buses[index]=Infinity;
          vehicles++;
          boardingShuttle+=boarded;
        }
        carsOut=dispatchCars('car',a.carRelease,a.carOccupancy,Infinity,arrival);
        ridesOut=dispatchCars('ride',rideSlots,a.rideOccupancy,eligibleRide,arrival);
        eligibleRide-=ridesOut;
      }
      if(!queue.shuttle)join=-1;
      if(vehicles)shuttleTrips.push({start:minute,end:arrival,vehicles,people:boardingShuttle});
      boundaryQueue.push(...arrivals[minute]);
      const leftRoad={shuttle:0,car:0,ride:0};
      for(const departure of boundaryQueue.splice(0,a.roadCapacity)){
        leftRoad[departure.mode]+=departure.people;
        if(departure.mode==='shuttle')buses[departure.index]=minute+returnTime;
      }
      shuttle+=leftRoad.shuttle;
      car+=leftRoad.car;
      ride+=leftRoad.ride;
      ttc+=ready.ttc[minute]+boardedLines;
      gone+=boardedGO+leftRoad.shuttle+leftRoad.car+leftRoad.ride+ready.ttc[minute]+boardedLines+ready.direct[minute];
      timeline.push(gone);
      frames.push({waitingGO:queue.east+queue.west,waitingShuttle:queue.shuttle,
        waitingCar:queue.car,waitingRide:queue.ride,trains:trains[minute].length,boardedGO,
        leftShuttle:leftRoad.shuttle,leftCar:leftRoad.car,leftRide:leftRoad.ride,
        // Per-minute flows for one rider's place in line (the attendee page, trip.js).
        readyEast:ready.east[minute],boardedEast,readyTTC:ready.ttc[minute],
        readyCar:ready.car[minute],carsOut,readyRide:ready.ride[minute],ridesOut,
        ...(lines.length?{waitingLines,boardedLines,lines:[...lineQueue]}:{})});
      if(gone===people&&clear===null)clear=minute;
    }
    return {clear,remaining:people-gone,rail,shuttle,ttc,car,ride,peak,timeline,frames,shuttleTrips,
      ...(lines.length?{lines:lineResults}:{})};
  }
  function compare(base,sources,plans){
    return plans.map(plan=>run({shuttleShare:100,carShare:0,rideShare:0,ttcWait:0,rideWait:10,
      carRelease:8,ridePickups:5,carOccupancy:2,rideOccupancy:2,roadCapacity:Infinity,...base},sources,plan));
  }
  // Which travel modes still had people waiting or leaving in the latest minute of a run.
  // These are the groups that set the clearance time, so they explain why a plan does not finish sooner.
  function limitingModes(result){
    const last={rail:-1,lines:-1,shuttle:-1,car:-1,ride:-1};
    for(const [minute,frame] of (result?.frames||[]).entries()){
      if(frame.waitingGO>0||frame.boardedGO>0)last.rail=minute;
      if(frame.waitingLines>0||frame.boardedLines>0)last.lines=minute;
      if(frame.waitingShuttle>0||frame.leftShuttle>0)last.shuttle=minute;
      if(frame.waitingCar>0||frame.leftCar>0)last.car=minute;
      if(frame.waitingRide>0||frame.leftRide>0)last.ride=minute;
    }
    const latest=Math.max(...Object.values(last));
    return latest<0?[]:Object.keys(last).filter(mode=>last[mode]===latest);
  }

  return {compare,readScenario,normalizeNumbers,limitingModes,weatherFactors};
})();
if(typeof module!=='undefined')module.exports=CityFutureToronto;

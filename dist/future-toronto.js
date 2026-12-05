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
    const {people,horizon,start}=a;
    const sourceWeather=sources.weather?.kind;
    const weather=a.weather==='forecast'?sourceWeather||'dry':a.weather;
    const [walkFactor,driveFactor]=weatherFactors[weather];
    const ready={
      east:new Int32Array(horizon+1), west:new Int32Array(horizon+1),
      shuttle:new Int32Array(horizon+1), direct:new Int32Array(horizon+1)
    };
    const trains=Array.from({length:horizon+1},()=>[]);
    for(const train of sources.rail?.departures||[]){
      const minute=train.minute-start;
      if(minute>=0&&minute<=horizon)trains[minute].push(train.direction);
    }
    for(let i=0;i<people;i++){
      const gate=assignedGate(sample(i,451),a.gates);
      const intent=sample(i,113);
      const railIntent=intent<a.railShare;
      const toRail=railIntent&&sample(i,911)>=(a.redirect??0);
      const toTtc=intent>=a.railShare&&intent<a.railShare+a.ttcShare;
      const channel=toRail?(sample(i,353)<a.eastbound?'east':'west'):
        (toTtc&&a.ttc)||intent>=a.railShare+a.ttcShare+a.shuttleShare?'direct':'shuttle';
      const walk={east:[6,5,9],west:[6,5,9],shuttle:[6,4,8],direct:[14,12,10]};
      const minute=Math.floor(i*a.release/people)+Math.ceil((walk[channel][gate]+(sources.shuttle?.crossing??0))*walkFactor);
      if(minute<=horizon)ready[channel][minute]++;
    }

    const route=sources.shuttle;
    const canDrive=route?.status!=='blocked';
    const onward=Math.ceil((route?.outbound??12)*driveFactor);
    const cycle=onward+Math.ceil((route?.return??12)*driveFactor)+3;
    const buses=Array(a.fleet).fill(0);
    const finish=new Int32Array(horizon+1);
    const queue={east:0,west:0,shuttle:0};
    const timeline=[];
    let gone=0,rail=0,shuttle=0,peak=0,clear=null,join=-1;
    for(let minute=0;minute<=horizon;minute++){
      for(const mode of Object.keys(queue))queue[mode]+=ready[mode][minute];
      peak=Math.max(peak,queue.east+queue.west+queue.shuttle);
      for(const direction of trains[minute]){
        const boarded=Math.min(queue[direction],a.goSeats);
        queue[direction]-=boarded;
        rail+=boarded;
        gone+=boarded;
      }
      if(queue.shuttle&&join===-1)join=minute;
      if(canDrive){
        for(const [index,time] of buses.entries()){
          if(!queue.shuttle)break;
          if(time>minute||minute+onward>horizon)continue;
          if(queue.shuttle<a.shuttleSeats&&minute-join<4)break;
          const boarded=Math.min(queue.shuttle,a.shuttleSeats);
          queue.shuttle-=boarded;
          finish[minute+onward]+=boarded;
          buses[index]=minute+cycle;
        }
      }
      if(!queue.shuttle)join=-1;
      shuttle+=finish[minute];
      gone+=finish[minute]+ready.direct[minute];
      timeline.push(gone);
      if(gone===people&&clear===null)clear=minute;
    }
    return {clear,remaining:people-gone,rail,shuttle,peak,timeline};
  }

  function compare(base,sources,plans){
    return plans.map(plan=>run({shuttleShare:100,...base},sources,plan));
  }
  return {compare,readScenario,normalizeNumbers};
})();
if(typeof module!=='undefined')module.exports=CityFutureToronto;

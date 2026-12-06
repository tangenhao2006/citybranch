'use strict';
// Real routes to any address (dist/trip-online.js). Uses answers recorded from Transitous,
// Photon and OSRM on 2026-12-06 (tests/fixtures/routes/bmo-finch.json); no network.
const test=require('node:test');
const assert=require('node:assert/strict');
const O=require('../dist/trip-online.js');
const T=require('../dist/trip.js');
const R=require('../dist/trip-route.js');
const F=require('./fixtures/routes/bmo-finch.json');

const DATE='2026-12-12', FINCH={name:'Finch Station',lat:43.7804,lon:-79.4153};
// The evening's GO eastbound departures at Exhibition as recorded (22:14, 22:36, 23:06, then half-hourly).
const east=[22*60+14,22*60+36,23*60+6,23*60+36,24*60+6,24*60+36];
const WINDOW={start:22*60,horizon:240,roads:{status:'ok',items:[]},weather:{status:'ok',kind:'dry'},
  rail:{status:'ok',departures:east.map(minute=>({minute,direction:'east'}))}};
const plan=input=>T.plan({date:DATE,end:22*60,window:WINDOW,...input});
const nearGo=place=>Math.abs(place.lat-43.63555)<.0005;
const nearField=place=>Math.abs(place.lat-R.places.field.at[1])<.0005;
function stubApi(log=[]){
  return {
    transit:async(from,to,date,minute,{walk}={})=>{
      log.push({from,minute,walk});
      const body=nearField(from)?F.base:nearGo(from)?F.fromGo:{itineraries:[],direct:[]};
      return O.readPlan(body,date);
    },
    drive:async()=>({minutes:Math.ceil(F.osrm.routes[0].duration/60),km:29.4}),
  };
}

test('Toronto times: local minutes and UTC ISO agree across midnight and seasons',()=>{
  assert.equal(O.zoneOffset('2026-12-12'),-300);
  assert.equal(O.zoneOffset('2026-07-01'),-240);
  assert.equal(O.isoAt(DATE,22*60+8),'2026-12-13T03:08:00.000Z');
  assert.equal(O.minuteOf(DATE,'2026-12-13T04:03:00Z'),23*60+3);
  assert.equal(O.minuteOf(DATE,'2026-12-13T05:30:00Z'),24*60+30,'after midnight keeps counting');
  assert.equal(O.minuteOf(DATE,O.isoAt(DATE,1500)),1500);
});

test('a recorded Transitous answer reads into itineraries with rides, stops and walking paths',()=>{
  const plan=O.readPlan(F.base,DATE);
  assert.equal(plan.itineraries.length,4);
  const go=plan.itineraries[0];
  assert.equal(go.end,23*60+3);
  const rides=go.legs.filter(leg=>leg.mode!=='WALK');
  assert.deepEqual(rides.map(leg=>[leg.mode,leg.route]),[['REGIONAL_RAIL','LW'],['SUBWAY','1']]);
  assert.equal(rides[0].from.name,'Exhibition GO');
  assert.equal(rides[0].start,22*60+14);
  const walk=go.legs[0];
  assert.equal(walk.mode,'WALK');
  if(walk.path){ // walking geometry decodes to points near the stadium
    assert.ok(walk.path.length>1);
    for(const [lon,lat] of walk.path)assert.ok(Math.abs(lon+79.42)<.02&&Math.abs(lat-43.634)<.01,lon+','+lat);
  }
  assert.equal(O.readPlan(F.walkUnion,DATE).walk,45);
  assert.deepEqual(O.readPlan({},DATE),{itineraries:[],walk:null});
});

test('encoded lines decode at both precisions',()=>{
  assert.deepEqual(O.decodePolyline('_p~iF~ps|U_ulLnnqC_mqNvxq`@',5),[[-120.2,38.5],[-120.95,40.7],[-126.453,43.252]]);
  assert.deepEqual(O.decodePolyline('',6),[]);
});

test('first rides at Exhibition GO and the Loop share the crowd lines; others do not',()=>{
  const plan=O.readPlan(F.base,DATE);
  const first=it=>it.legs.find(leg=>leg.mode!=='WALK');
  assert.equal(O.crowdStop(first(plan.itineraries[0])),'go');
  assert.equal(O.crowdStop(first(plan.itineraries[1])),null,'King St at Atlantic is not the Loop');
  const loop={mode:'TRAM',route:'511',from:{lat:R.places.loop.at[1],lon:R.places.loop.at[0]}};
  assert.equal(O.crowdStop(loop),'streetcar511');
  assert.equal(O.crowdStop({...loop,route:'509'}),'streetcar509');
  assert.equal(O.crowdStop({...loop,mode:'BUS',route:'29'}),'streetcar509');
  assert.equal(O.crowdStop(null),null);
});

test('address search keeps real places, drops duplicates and blanks',()=>{
  const places=O.readSearch(F.photon);
  assert.ok(places.length>=1);
  assert.equal(places[0].name,'Finch Station');
  assert.match(places[0].detail,/Willowdale/);
  for(const place of places)assert.ok(Number.isFinite(place.lat)&&Number.isFinite(place.lon));
  const twice={features:[F.photon.features[0],F.photon.features[0],{properties:{},geometry:{coordinates:[1,2]}}]};
  assert.equal(O.readSearch(twice).length,1);
  assert.deepEqual(O.readSearch(null),[]);
});

test('a full answer for Finch: crowd-delayed boarding, real later trip, rideshare from road time',async()=>{
  const base=plan({crowd:'full'});
  const log=[];
  const result=await O.build({base,dest:FINCH,date:DATE,api:stubApi(log)});
  assert.ok(result.primary,'there is a main way');
  assert.ok(result.options.length>=3);
  // Sorted by middle arrival (plus long-walk penalty).
  const score=o=>(o.arrive[0]+o.arrive[1])/2+Math.max(0,o.walk-20)/3;
  for(let i=1;i<result.options.length;i++)assert.ok(score(result.options[i-1])<=score(result.options[i]));
  for(const option of result.options){
    assert.ok(option.arrive[0]<=option.arrive[1],option.id);
    assert.ok(option.arrive[0]>base.end,option.id);
  }
  // The GO way cannot catch the 22:14 train in a full crowd: it re-asks from Exhibition GO later.
  const go=result.options.find(o=>o.kind==='transit'&&o.crowd==='go');
  assert.ok(go,'the GO way is kept');
  assert.ok(log.some(call=>nearGo(call.from)),'asked again from the platform');
  assert.ok(go.arrive[0]>23*60+3,'misses the 22:14 train it would catch without a crowd');
  assert.ok(go.line[1]>=go.line[0]&&go.line[1]>0);
  // Street-stop ways start from the gates plus the walk, with no crowd line.
  const street=result.options.find(o=>o.kind==='transit'&&!o.crowd);
  assert.ok(street,'a King St way');
  assert.deepEqual(street.line,[0,0]);
  // Rideshare uses the recorded road time scaled by the weather.
  const ride=result.options.find(o=>o.id==='rideshare');
  assert.ok(ride);
  assert.equal(ride.road.minutes,Math.ceil(30*base.driveFactor));
  assert.deepEqual(ride.arrive,ride.boardTime.map(at=>at+ride.road.minutes));
  assert.equal(result.options.some(o=>o.id==='drive'),false,'no car unless they drove');
  assert.ok(result.compare&&result.compare.wait===15);
  assert.equal(result.waitBetter,result.compare.saved>=5&&result.compare.later<=3);
  assert.equal(log[0].walk,true,'first question also asks for a walk-only answer');
  // Repeat questions are cached: no two calls with the same place and minute.
  const keys=log.map(c=>c.from.lat+','+c.from.lon+'@'+c.minute+c.walk);
  assert.equal(new Set(keys).size,keys.length);
});

test('people who drove get a car option; a dead road service just drops it',async()=>{
  const base=plan({crowd:'half',drove:true});
  const result=await O.build({base,dest:FINCH,date:DATE,api:stubApi()});
  assert.ok(result.options.some(o=>o.id==='drive'));
  const down={...stubApi(),drive:async()=>{throw new Error('down')}};
  const noRoads=await O.build({base,dest:FINCH,date:DATE,api:down});
  assert.equal(noRoads.options.some(o=>o.id==='drive'||o.id==='rideshare'),false);
  assert.ok(noRoads.primary);
  assert.equal(noRoads.transitFound,true);
});

test('when transit answers nothing, the page still gets an empty but valid answer',async()=>{
  const base=plan({crowd:'full'});
  const api={transit:async()=>{throw new Error('down')},drive:async()=>{throw new Error('down')}};
  const result=await O.build({base,dest:FINCH,date:DATE,api});
  assert.deepEqual(result.options,[]);
  assert.equal(result.primary,null);
  assert.equal(result.transitFound,false,'the page says transit gave nothing');
});

test('Google Maps link compares the same trip without a key',()=>{
  const url=new URL(O.googleMapsURL(FINCH));
  assert.equal(url.host,'www.google.com');
  assert.equal(url.searchParams.get('destination'),'43.7804,-79.4153');
  assert.equal(url.searchParams.get('origin'),R.places.field.at[1]+','+R.places.field.at[0]);
  assert.equal(url.searchParams.get('travelmode'),'transit');
  assert.equal(url.searchParams.has('key'),false);
});

test('driving time: Google through our server when it answers, OSRM otherwise',async()=>{
  const from={lat:43.635,lon:-79.40915}, urls=[];
  const reply=body=>({ok:true,status:200,json:async()=>body});
  const fetcher=answer=>async url=>{urls.push(url);return url.includes('/api/drive')?answer():reply(F.osrm);};
  const google=await O.driveBest(from,FINCH,{place:'meet',depart:'2026-12-13T03:30:00Z',api:'https://x.test/api/drive',
    fetcher:fetcher(()=>reply({status:'ok',minutes:41,km:29.1,traffic:true}))});
  assert.deepEqual(google,{minutes:41,km:29.1,traffic:true});
  assert.match(urls[0]+urls[1],/place=meet&lat=43\.78040&lon=-79\.41530&depart=2026-12-13T03%3A30%3A00Z/);
  const busy=await O.driveBest(from,FINCH,{place:'meet',api:'https://x.test/api/drive',
    fetcher:fetcher(()=>reply({status:'off',reason:'google'}))});
  assert.deepEqual(busy,{minutes:30,km:29.4,traffic:false});
  const asleep=await O.driveBest(from,FINCH,{place:'meet',api:'https://x.test/api/drive',fetcher:fetcher(()=>{throw new Error('timeout')})});
  assert.equal(asleep.traffic,false);
  // No key on the server: stop asking for the rest of the visit.
  await O.driveBest(from,FINCH,{place:'meet',api:'https://x.test/api/drive',fetcher:fetcher(()=>reply({status:'off',reason:'no key'}))});
  urls.length=0;
  await O.driveBest(from,FINCH,{place:'meet',api:'https://x.test/api/drive',fetcher:fetcher(()=>reply({status:'ok',minutes:1}))});
  assert.equal(urls.some(url=>url.includes('/api/drive')),false);
});

test('rideshare asks for the road time at the hour the rider gets in the car',async()=>{
  const base=plan({crowd:'full'});
  const asks=[];
  const api={...stubApi(),drive:async(from,to,extra)=>{asks.push(extra);return {minutes:40,km:29,traffic:true};}};
  const result=await O.build({base,dest:FINCH,date:DATE,api});
  const ride=result.options.find(o=>o.id==='rideshare');
  assert.equal(asks[0].place,'meet');
  assert.equal(asks[0].depart,O.isoAt(DATE,ride.boardTime[0]));
  assert.equal(ride.road.traffic,true);
});

'use strict';

// The Bird's Nest (Beijing) and Shanghai Stadium (trip-venues-china.js): estimated metro service,
// real routes and traffic from AMap through our server, AMap links, no live alert feed.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const V=require('../dist/trip-venues.js');
const T=require('../dist/trip.js');
const O=require('../dist/trip-online.js');
const A=require('../dist/trip-alerts.js');

const {beijing:BJ,shanghai:SH}=V.routes;
const END=22*60, DATE='2026-12-12';
const noWindow={start:END,horizon:240,roads:{status:'unavailable'},weather:{status:'ok',kind:'dry'},rail:{status:'unavailable',departures:[]}};

test('both venues use their own cities, China time and the cities the server knows',()=>{
  const cities=fs.readFileSync(path.join(__dirname,'../future_cities.py'),'utf8');
  const amap=fs.readFileSync(path.join(__dirname,'../amap_routes.py'),'utf8');
  for(const [id,route] of Object.entries({beijing:BJ,shanghai:SH})){
    assert.equal(route.venue,id);assert.equal(route.city,id);assert.equal(route.zone,'Asia/Shanghai');
    assert.match(cities,new RegExp('"'+id+'": \\([\\d.]+, [\\d.]+, "Asia\\/Shanghai"\\)'));
    assert.match(amap,new RegExp('"'+id+'": \\('),id+' area on the server');
    const [west,south,east,north]=route.search.box.split(',').map(Number);
    for(const [key,place] of Object.entries(route.places))
      assert.ok(place.at[0]>west&&place.at[0]<east&&place.at[1]>south&&place.at[1]<north,id+' '+key+' inside the search box');
    assert.equal(route.transitApi,'https://citybranch.onrender.com/api/transit');
    assert.equal(route.liveAlerts,null);assert.equal(route.noAlertFeed,true);
  }
});

test('no open timetable: the metro is an estimate and every way still plans',()=>{
  for(const [route,ids,train] of [[BJ,['line8','oPark','line10','rideshare'],'line8'],[SH,['line1','line4','line12','rideshare'],'line1']]){
    const result=T.plan({date:DATE,end:END,window:noWindow,route});
    assert.equal(result.rail.estimate,true);
    assert.deepEqual(result.options.map(option=>option.id),ids);
    assert.equal(result.options.find(option=>option.id===train).available,true);
    assert.ok(result.primary,'a main way');
    // Later than the estimated last trains: the metro ways close, the taxi stays.
    const late=T.plan({date:DATE,end:23*60+40,window:{...noWindow,start:23*60+30},route});
    assert.equal(late.options.find(option=>option.id===train).available,false);
    assert.equal(late.options.find(option=>option.id==='rideshare').available,true);
  }
});

test('the page has no live alert feed to read there, and asks for none',async()=>{
  let asked=0;
  const live=await A.load(BJ,{date:DATE,end:END,isoAt:(d,m)=>O.isoAt(d,m,BJ.zone),fetcher:async()=>{asked++;}});
  assert.deepEqual(live,{status:'none',notices:[]});
  assert.equal(asked,0);
});

// Our server's AMap answer: the MOTIS shape, walking paths as points, local ISO times.
const AMAP={status:'ok',source:'amap',direct:[],itineraries:[{startTime:'2026-12-12T22:20:00+08:00',endTime:'2026-12-12T22:58:00+08:00',transfers:0,legs:[
  {mode:'WALK',startTime:'2026-12-12T22:20:00+08:00',endTime:'2026-12-12T22:31:00+08:00',path:[[116.3903,39.9914],[116.3876,39.9841]],
    from:{name:null,lat:39.9914,lon:116.3903},to:{name:'奥体中心',lat:39.9841,lon:116.3876}},
  {mode:'SUBWAY',startTime:'2026-12-12T22:31:00+08:00',endTime:'2026-12-12T22:54:00+08:00',routeShortName:'8',headsign:'瀛海',agencyName:'',
    from:{name:'奥体中心',lat:39.9841,lon:116.3876},to:{name:'王府井',lat:39.913,lon:116.41}},
  {mode:'WALK',startTime:'2026-12-12T22:54:00+08:00',endTime:'2026-12-12T22:58:00+08:00',path:[[116.41,39.913],[116.4105,39.914]],
    from:{name:'王府井',lat:39.913,lon:116.41},to:{name:null,lat:39.914,lon:116.4105}}]}]};

test('transit asks our server (not Transitous) and reads its answer',async()=>{
  const urls=[];
  const plan=await O.transit({lat:39.9914,lon:116.3903},{lat:39.914,lon:116.4105},DATE,22*60+20,
    {route:BJ,zone:BJ.zone,walk:true,fetcher:async url=>{urls.push(url);return {ok:true,json:async()=>AMAP};}});
  const url=new URL(urls[0]);
  assert.equal(url.origin+url.pathname,'https://citybranch.onrender.com/api/transit');
  assert.equal(url.searchParams.get('city'),'beijing');
  assert.equal(url.searchParams.get('time'),'2026-12-12T14:20:00.000Z');
  assert.equal(url.searchParams.get('walk'),'1');
  const legs=plan.itineraries[0].legs;
  assert.deepEqual(legs.map(leg=>[leg.mode,leg.start,leg.end]),[['WALK',1340,1351],['SUBWAY',1351,1374],['WALK',1374,1378]]);
  assert.deepEqual(legs[0].path,[[116.3903,39.9914],[116.3876,39.9841]]);
  assert.equal(O.crowdStop(legs[1],BJ),'line8','boarding at Olympic Sports Center is the Line 8 queue');
});

test('with the server off (no AMap key yet) there are no real routes: the crowd model answers',async()=>{
  const base=T.plan({date:DATE,end:END,window:noWindow,route:SH});
  const api={transit:async()=>({itineraries:[],walk:null,off:'no key'}),drive:async()=>({minutes:20,km:8,traffic:false})};
  assert.equal(await O.build({base,dest:{lat:31.2317,lon:121.4737},date:DATE,api,route:SH}),null);
  // The server asleep or not answering is the same.
  const down={transit:async()=>{throw new Error('503');},drive:api.drive};
  assert.equal(await O.build({base,dest:{lat:31.2317,lon:121.4737},date:DATE,api:down,route:SH}),null);
  // A real answer is used.
  const answered=await O.build({base:T.plan({date:DATE,end:END,window:noWindow,route:BJ}),dest:{lat:39.914,lon:116.4105},date:DATE,route:BJ,
    api:{transit:async(from,to,date,minute)=>{
      // The same trip, leaving when asked (AMap times follow the asked time).
      const plan=O.readPlan(AMAP,DATE,BJ.zone), shift=minute-plan.itineraries[0].start;
      const move=item=>({...item,start:item.start+shift,end:item.end+shift});
      return {...plan,itineraries:plan.itineraries.map(item=>({...move(item),legs:item.legs.map(move)}))};
    },drive:async()=>({minutes:30,km:12,traffic:true})}});
  assert.ok(answered.options.some(option=>option.kind==='transit'&&option.crowd==='line8'));
});

test('directions open in AMap with WGS-84 points; other cities keep Google',()=>{
  const url=new URL(O.googleMapsURL({lat:39.914,lon:116.4105,name:'王府井, 东城'},BJ));
  assert.equal(url.origin+url.pathname,'https://uri.amap.com/navigation');
  assert.equal(url.searchParams.get('from'),'116.3903,39.9914');
  assert.equal(url.searchParams.get('to'),'116.4105,39.914,王府井  东城');
  assert.equal(url.searchParams.get('coordinate'),'wgs84');
  assert.equal(url.searchParams.get('mode'),'bus');
  assert.equal(new URL(O.googleMapsURL({lat:31.2,lon:121.47},SH,'walking')).searchParams.get('mode'),'walk');
  assert.match(O.googleMapsURL({lat:51.5,lon:-0.1},V.routes.london),/^https:\/\/www\.google\.com\/maps/);
});

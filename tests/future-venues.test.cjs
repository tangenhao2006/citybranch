'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {scenarioWeather}=require('../dist/future-venues.js');

test('missing forecast coverage falls back without overriding other plans',()=>{
  assert.equal(scenarioWeather('forecast','partial',true),'history');
  assert.equal(scenarioWeather('forecast','unavailable',false),'dry');
  assert.equal(scenarioWeather('forecast','ok',true),'forecast');
  assert.equal(scenarioWeather('history','ok',false),'dry');
  assert.equal(scenarioWeather('snow','unavailable',true),'snow');
});
const {local,layout,roadRoute,displayName,googleMapsURL,seasonalRain,assumedRail}=require('../dist/future-venues.js');
const {all}=require('../dist/venues.js');

test('each new venue map has geographic layers and an outbound route anchored to its pickup',()=>{
  const checkPoint=([x,y])=>x>=0&&x<=840&&y>=0&&y<=510;
  for(const id of Object.keys(local).filter(id=>id!=='toronto')){
    const map=layout(id);
    assert.ok(map.streets.collected,id);
    assert.ok(map.streets.layers.road.length>40,id);
    assert.ok((map.streets.layers.rail||[]).length+(map.streets.layers.tunnel||[]).length>0,id);
    assert.ok(map.streets.labels.length>0,id);
    assert.ok([map.field,map.railPoint,map.pickup].every(point=>checkPoint(map.project(point))),id);
    const route=roadRoute(id,{},17);
    assert.equal(route.status,'modeled',id);
    assert.equal(route.outbound,17,id);
    assert.deepEqual(route.outgoing[0],map.pickup,id);
    assert.ok(route.outgoing.length>3&&route.outgoing.every(point=>checkPoint(map.project(point))),id);
    assert.ok(Math.hypot(...route.outgoing.at(-1).map((value,i)=>value-map.pickup[i]))>=450,id);
  }
});

test('localized venue labels and Google Maps links use the selected venue',()=>{
  assert.equal(displayName(all.toronto,'zh'),'BMO 球场');
  assert.equal(displayName(all.toronto,'en'),'BMO Field');
  assert.equal(displayName(all.newyork,'zh'),'花旗球场');
  assert.equal(displayName({siteName:'Venue without a translation'},'zh'),'Venue without a translation');
  const url=new URL(googleMapsURL(layout('newyork')));
  assert.equal(url.origin,'https://www.google.com');
  assert.equal(url.pathname,'/maps/search/');
  assert.equal(url.searchParams.get('api'),'1');
  assert.match(url.searchParams.get('query'),/^40\.75\d+,-73\.84\d+$/);
});

test('the supported venue locations all have a complete seasonal rainfall option',()=>{
  const data=require('../dist/weather-data.js');
  assert.equal(Object.keys(local).length,9);
  for(const id of Object.keys(local)){
    const result=seasonalRain(id,'2026-12-08',1320,240,data);
    assert.ok(result.sample>=28,id);
    assert.equal(result.kinds.length,2,id);
    assert.doesNotThrow(()=>new Intl.DateTimeFormat('en',{timeZone:local[id].zone}));
  }
});

test('assumed trains run only within the user-defined window and remain marked as assumptions',()=>{
  const rail=assumedRail(1420,45,10,1445);
  assert.equal(rail.status,'assumed');
  assert.deepEqual(rail.departures.map(train=>train.minute),[1420,1420,1430,1430,1440,1440]);
  assert.deepEqual(assumedRail(1420,45,0,1445).departures,[]);
});

test('traffic exit times replace the assumed minutes; an off answer keeps them',()=>{
  const traffic={status:'ok',outbound:4,return:6,source:'google'};
  const live=roadRoute('london',{},10,traffic);
  assert.equal(live.status,'traffic');
  assert.deepEqual([live.outbound,live.return],[4,6]);
  assert.equal(live.traffic,traffic);
  assert.deepEqual(live.outgoing,roadRoute('london',{},10).outgoing);
  const off=roadRoute('beijing',{},12,{status:'off',reason:'later'});
  assert.deepEqual([off.status,off.outbound,off.return],['modeled',12,12]);
});

test('Toronto takes the slower of its street model and Google traffic',()=>{
  global.CityFutureStreets=require('../dist/future-streets.js');
  global.CityTorontoStreets=require('../dist/toronto-streets.js');
  const plain=roadRoute('toronto',{},10);
  const slow=roadRoute('toronto',{},10,{status:'ok',outbound:plain.outbound+5,return:1});
  assert.equal(slow.outbound,plain.outbound+5);
  assert.equal(slow.return,plain.return);
  assert.ok(slow.traffic);
  assert.equal(roadRoute('toronto',{},10,{status:'off'}).traffic,undefined);
});

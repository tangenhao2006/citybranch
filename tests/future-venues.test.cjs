'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {local,seasonalRain,assumedRail}=require('../dist/future-venues.js');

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

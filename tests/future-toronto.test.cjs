'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {compare, readScenario}=require('../dist/future-toronto.js');

test('an Exhibition concert retains the user’s attendance, heavy snow and TTC outage',()=>{
  assert.deepEqual(readScenario('BMO场馆演唱会，有2,000名观众，外面下大雪，地铁停运'),{
    people:2000, weather:'snow', ttc:false
  });
});

test('a later scheduled GO departure clears the baseline and a switched shuttle plan can clear sooner',()=>{
  const assumptions={
    people:100, release:10, gates:[100,0,0], railShare:100, eastbound:100, ttcShare:0,
    ttc:false, weather:'dry', goSeats:50, shuttleSeats:100, start:1320, horizon:120
  };
  const sources={
    rail:{status:'ok', departures:[{minute:1340,direction:'east'},{minute:1370,direction:'east'}]},
    shuttle:{status:'ok', outbound:5, return:5}
  };
  const results=compare(assumptions,sources,[{fleet:0},{fleet:0},{fleet:1,railShare:0}]);
  assert.equal(results[0].clear,50);
  assert.deepEqual(results[0],results[1]);
  assert.ok(results[2].clear<50);
  assert.equal(results[2].remaining,0);
});

test('an unavailable GTFS window does not invent departures or a clearance time',()=>{
  const a={people:100,release:10,gates:[100,0,0],railShare:100,eastbound:100,ttcShare:0,
    ttc:false,weather:'snow',goSeats:100,shuttleSeats:100,start:1320,horizon:120};
  const [result]=compare(a,{rail:{status:'outside'},shuttle:{status:'unavailable'}},[{fleet:0}]);
  assert.equal(result.clear,null);
  assert.equal(result.remaining,100);
  assert.equal(result.rail,0);
});

test('a closure blocking the district route prevents shuttle clearance',()=>{
  const a={people:200,release:10,gates:[100,0,0],railShare:0,eastbound:50,ttcShare:0,
    ttc:false,weather:'dry',goSeats:0,shuttleSeats:50,start:1320,horizon:120};
  const [result]=compare(a,{shuttle:{status:'blocked'}},[{fleet:10}]);
  assert.equal(result.clear,null);
  assert.equal(result.remaining,200);
});

test('directing GO riders to a shuttle in C clears a rail bottleneck without changing A',()=>{
  const a={people:100,release:10,gates:[100,0,0],railShare:100,eastbound:100,
    ttcShare:0,shuttleShare:0,ttc:false,weather:'dry',goSeats:1,shuttleSeats:100,start:1320,horizon:120};
  const [base,branch]=compare(a,{shuttle:{status:'ok',outbound:5,return:5}},
    [{fleet:1},{fleet:1,redirect:100}]);
  assert.equal(base.remaining,100);
  assert.equal(branch.shuttle,100);
  assert.equal(branch.remaining,0);
});

test('the Arabic description accepts localized digits without changing the date or start time',()=>{
  assert.deepEqual(readScenario('حفل في BMO Field، ٢٬٠٠٠ شخص، ثلوج كثيفة، المترو مغلق ٢٠٢٦-١٢-٠٨ ٢٢:٠٠'),{
    people:2000,date:'2026-12-08',time:'22:00',weather:'snow',ttc:false
  });
});

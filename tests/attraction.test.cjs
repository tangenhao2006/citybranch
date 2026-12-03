'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const A=require('../dist/attraction.js');
const S=require('../dist/scenarios.js');
const V=require('../dist/venues.js');

test('synthetic attraction is a clear separate profile and leaves other venues unchanged',()=>{
  const c=S.inputs('attraction');
  assert.deepEqual([c.dwellMinutes,c.closingMinutes,c.entryRate],[27,60,35]);
  assert.ok(S.valid(c));
  for(const bad of [{...c,dwellMinutes:4},{...c,closingMinutes:111},{...c,entryRate:0},{...c,profile:'concert'}]){
    assert.ok(!S.valid(bad));
  }
  assert.equal(S.detect('景点游览，620人，闭馆后一小时接驳'),'attraction');
  assert.equal(S.detect('A museum visit, followed by a walk to the station'),'attraction');
  assert.equal(S.detect('The concert ends at Exhibition Place'),'concert');

  const map=V.attractions.toronto;
  assert.equal(map.synthetic,true);
  assert.equal(map.source,null);
  assert.notEqual(map,V.all.toronto);
  assert.equal(Object.keys(V.all).length,9);
  assert.ok(map.walks.every(routes=>routes.every(r=>r.metres>0)));
  assert.ok(map.shuttles.every(r=>r.metres>0));
  assert.equal(map.attractionApproaches.length,3);
  assert.equal(map.attractionDwell.length,3);
  assert.ok(map.attractionEntrance.every(Number.isFinite));
});

test('entry, dwell, staggered leaves and a closing wave occur under the default schedule',()=>{
  const c=S.inputs('attraction'),a=A.timeline(c),seed=20271209;
  assert.deepEqual(a.visitors,A.schedule(c.people,c.arrivalMinutes,seed,c));
  assert.notDeepEqual(a.visitors,A.schedule(c.people,c.arrivalMinutes,seed+1,c));
  assert.equal(a.closesAt,3600);
  assert.ok(a.visitors.every(p=>p.entry>=0&&p.admitted>=p.entry&&p.admitted<a.closesAt&&p.start>=p.admitted));
  assert.ok(a.visitors.every(p=>[0,1,2].includes(p.exit)&&[0,1,2].includes(p.spot)&&[0,1,2].includes(p.approach)));
  assert.ok(a.visitors.some(p=>p.admitted>p.entry));
  assert.ok(a.visitors.some(p=>p.start<c.arrivalMinutes*60));
  assert.equal(a.admitted,c.people);
  assert.ok(a.occupancyPeak>250&&a.occupancyPeak<c.people);
  assert.ok(a.closingDepartures>70&&a.closingDepartures<180);
  const late=a.visitors.filter(v=>v.forced);
  assert.equal(late.length,a.closingDepartures);
  assert.ok(late.every(v=>v.start>=3600&&v.start<3700));
  assert.ok(new Set(late.map(v=>v.start)).size>30);
  assert.ok(a.occupancyAt(25*60)>a.occupancyAt(10*60));
  assert.ok(a.occupancyAt(57*60)>a.occupancyAt(61*60));
  assert.equal(a.occupancyAt(63*60),0);
});

test('no admissions after closing, FIFO queue counts and turned-away conservation',()=>{
  const c={people:100,arrivalMinutes:20,closingMinutes:10,entryRate:2,dwellMinutes:18};
  const a=A.timeline(c);
  assert.ok(a.admitted>0&&a.admitted<=20);
  assert.equal(a.admitted+a.turnedAway,c.people);
  const snapshots=[0,300,500,600,620,7200].map(t=>a.snapshot(t));
  for(const state of snapshots){
    assert.equal(state.arrived,state.waiting+state.admitted+state.turnedAway);
    assert.equal(state.admitted,state.inside+state.departed);
  }
  assert.ok(snapshots[1].waiting>0);
  assert.equal(snapshots[3].waiting,0);
  const admitted=a.visitors.filter(v=>v.admitted!==null).sort((x,y)=>x.entry-y.entry||x.id-y.id);
  assert.ok(admitted.slice(1).every((p,i)=>p.admitted-admitted[i].admitted>=30));
  assert.ok(a.visitors.filter(v=>v.admitted===null).every(v=>v.start>=v.entry&&v.start>=a.closesAt));
  assert.equal(snapshots[5].inside,0);
});

'use strict';

const test=require('node:test');
const assert=require('node:assert/strict');
const RainBehavior=require('../dist/rain-behavior.js');
const Attraction=require('../dist/attraction.js');
const config={people:600,arrivalMinutes:38,dwellMinutes:27,closingMinutes:60,entryRate:35};
const storm={at:900,end:1620};
const seed=20271209;

test('same seeded people without rain keep every attraction time and choice',()=>{
  const base=Attraction.timeline(config,{seed});
  const copy=JSON.stringify(base.visitors);
  for(const rain of [null,{...storm,intensity:0}]){
    const timeline=RainBehavior.build(config,rain,{seed,visitors:base.visitors});
    assert.equal(timeline.groups.continue,config.people);
    assert.equal(timeline.directToRail,0);
    assert.equal(timeline.occupancyPeak,base.occupancyPeak);
    assert.deepEqual(timeline.visitors.map(p=>[p.id,p.entry,p.admitted,p.start,p.exit]),
      base.visitors.map(p=>[p.id,p.entry,p.admitted,p.start,p.exit]));
  }
  assert.equal(JSON.stringify(base.visitors),copy);
});

test('all four rain behaviors occur and counters agree with the affected visitors',()=>{
  const timeline=RainBehavior.build(config,storm,{seed});
  assert.deepEqual(timeline.visitors,RainBehavior.build(config,{at:storm.at,duration:storm.end-storm.at},{seed}).visitors);
  assert.ok(Object.values(timeline.groups).every(n=>n>0));
  assert.equal(Object.values(timeline.groups).reduce((a,b)=>a+b),config.people);
  assert.ok(timeline.directToRail>0 && timeline.directToRail<timeline.groups.earlyExit);
  for(const p of timeline.visitors){
    if(p.originalAdmitted!==null && p.originalAdmitted<storm.at) assert.equal(p.admitted,p.originalAdmitted);
    if(p.originalStart<storm.at) assert.equal(p.start,p.originalStart);
    assert.ok(p.start>=p.entry);
    if(p.admitted!==null) assert.ok(p.start>p.admitted && p.admitted>=p.entry);
    if(p.directRail) assert.equal(p.rainGroup,'earlyExit');
    if(p.rainGroup==='shelter'){
      assert.equal(p.shelterFrom,storm.at);
      assert.ok(p.admitted<p.shelterFrom && p.shelterUntil<=p.start && p.shelterUntil<=storm.end);
    }else if(p.rainGroup==='earlyExit'){
      assert.ok(p.admitted<storm.at && p.start>=storm.at && p.start<p.originalStart);
    }else if(p.rainGroup==='wait'){
      assert.ok(p.entry<=p.deferFrom && p.deferFrom<p.deferUntil && p.deferUntil<=storm.end);
      if(p.admitted!==null) assert.ok(p.admitted>=storm.end);
    }
  }
  for(const time of [899,900,1200,1619,1620,4000]){
    const s=timeline.snapshot(time);
    assert.equal(s.sheltering,timeline.visitors.filter(p=>p.shelterFrom!==null&&p.shelterFrom<=time&&p.shelterUntil>time).length);
    assert.equal(s.waitingForRain,timeline.visitors.filter(p=>p.deferFrom!==null&&p.deferFrom<=time&&p.deferUntil>time).length);
    assert.equal(s.earlyExited,timeline.visitors.filter(p=>p.rainGroup==='earlyExit'&&p.start<=time).length);
    assert.equal(s.arrived,s.inside+s.departed+s.waiting+s.turnedAway);
  }
  assert.equal(timeline.snapshot(Infinity).directRailDeparted,timeline.directToRail);
});

test('post-rain arrivals remain rate-limited and never enter after closing',()=>{
  const compressed={people:1400,arrivalMinutes:15,dwellMinutes:5,closingMinutes:25,entryRate:7};
  for(const weather of [{at:330,end:670},{at:700,end:1640},{at:0,end:300}]){
    const timeline=RainBehavior.build(compressed,weather);
    const slots=timeline.visitors.map(p=>p.admitted).filter(at=>at!==null).sort((a,b)=>a-b);
    for(let i=compressed.entryRate;i<slots.length;i++){
      assert.ok(slots[i]<timeline.closesAt);
      if(slots[i]>=weather.at)assert.ok(slots[i]-slots[i-compressed.entryRate]>=60);
    }
    if(weather.end>=timeline.closesAt)assert.ok(timeline.visitors.filter(x=>x.rainGroup==='wait').every(p=>p.admitted===null));
    assert.equal(timeline.admitted+timeline.turnedAway,compressed.people);
  }
});

test('rejects malformed intervals',()=>{
  for(const storm of [{at:-1,end:6},{at:4,end:4},{at:30,end:7201},{at:0,end:2,intensity:1.2}]) {
    assert.throws(()=>RainBehavior.build(config,storm),RangeError);
  }
});

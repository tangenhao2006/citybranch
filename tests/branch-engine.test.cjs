'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const Engine=require('../dist/engine.js');
const Venue=require('../dist/venues.js');
const Scenarios=require('../dist/scenarios.js');
const Attraction=require('../dist/attraction.js');

test('new buses dispatch on time without perturbing the source runs or early frames',()=>{
  const site=Venue.all.toronto;
  const base={...Engine.defaults,rainPlan:[{at:0,intensity:.5},{at:300,intensity:0}]};
  const changed=Engine.validate({...base,reinforcement:{at:300,stop:0,count:2}});
  const crowd=Engine.population(base.people,site,base);
  const b=Engine.simulate(base,crowd,site),c=Engine.simulate(changed,crowd,site);
  assert.deepEqual(b.frames.slice(0,301),c.frames.slice(0,301));
  assert.deepEqual(b.agents.map(p=>p.arrival),c.agents.map(p=>p.arrival));
  assert.equal(Engine.fleetAt(c.config,0,299),3);
  assert.equal(Engine.fleetAt(c.config,0,300),5);
  const extra=c.buses.filter(x=>x.activates!==undefined);
  assert.equal(extra.length,2);
  assert.equal(Engine.busPosition(c,extra[0],299),null);
  assert.ok(Engine.busPosition(c,extra[0],300));
  assert.ok(extra.every(bus=>bus.trips[0].arrive>300));
  assert.ok(c.peakTotal<b.peakTotal);
  assert.ok(c.cleared[0]<b.cleared[0]);
  assert.equal(c.remaining,0);
});

test('a previously unserved stop waits for a dispatched bus',()=>{
  const site=Venue.all.toronto;
  const config={...Engine.defaults,start:0,people:1,fleet:[0,0,0],reinforcement:{at:900,stop:0,count:1}};
  const crowd=[{id:0,start:0,stop:0,exit:0,jitter:0,metro:false,choice:.2}];
  const run=Engine.simulate(config,crowd,site);
  assert.equal(run.remaining,0);
  assert.ok(run.lastBoard>900);
});

test('attraction departures become downstream transport demand, not entry times',()=>{
  const site=Venue.attractions.toronto;
  const config=Engine.validate({...Engine.defaults,...Scenarios.inputs('attraction')});
  const run=Engine.simulate(config,undefined,site);
  assert.equal(run.agents.length,620);
  assert.ok(run.agents.every(p=>p.start>=p.admitted&&p.arrival>p.start));
  assert.ok(run.agents.some(p=>p.forced&&p.start>=3600&&p.start<3700));
  const first=run.agents.find(p=>p.admitted+60<p.start && p.entry>120);
  assert.equal(Engine.visitorPosition(site,first,first.entry-20)[2],'inbound');
  assert.equal(Engine.visitorPosition(site,first,first.admitted+1)[2],'inside');
  assert.equal(Engine.visitorPosition(site,first,first.start),null);
  assert.equal(Attraction.snapshot(run.agents,1800).inside>0,true);
  assert.equal(Attraction.snapshot(run.agents,3720).inside,0);
});

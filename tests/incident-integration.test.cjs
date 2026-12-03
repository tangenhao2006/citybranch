const {test}=require('node:test');
const assert=require('node:assert/strict');
const E=require('../dist/engine'),I=require('../dist/incident'),R=require('../dist/replay'),S=require('../dist/share');
const scenarios=require('../dist/scenarios');
const site=require('../dist/venues').all.toronto;

test('typed crash reroutes actual Toronto trips and preserves the underlying crowd',()=>{
  const a=E.defaults, p=E.population(a.people,site,a);
  const incident=I.parse('10分钟后东门附近发生车祸，持续15分钟').incident;
  const b={...a,incident};
  const original=E.simulate(a,p,site),changed=E.simulate(b,p,site);
  assert.deepEqual(original.agents.map(x=>x.start),changed.agents.map(x=>x.start));
  assert.deepEqual(original.demand,changed.demand);
  assert.equal(changed.incidentStats.detours,3);
  assert.ok(changed.lastBoard>original.lastBoard);
  assert.equal(I.roadEdge(site,incident.target).name,'Princes’ Boulevard');
  assert.ok(changed.buses.some(bus=>bus.trips.some(trip=>trip.detours>0&&E.busPosition(changed,bus,trip.start+10).every(Number.isFinite))));
  const restored=S.decode(S.encode({city:'toronto',view:'3d',a,b}));
  assert.equal(E.simulate(restored.b,undefined,site).lastBoard,changed.lastBoard);
  assert.equal(R.peak(changed).total,changed.peakTotal);
});

test('an event exit closure reroutes future departures and preserves crowd release times',()=>{
  const a={...E.defaults,...scenarios.inputs('concert')};
  const p=E.population(a.people,site,a);
  const b={...a,incident:{type:'exit',target:2,at:0,end:600}};
  const original=E.simulate(a,p,site),changed=E.simulate(b,p,site);
  assert.deepEqual(original.agents.map(x=>x.start),changed.agents.map(x=>x.start));
  assert.ok(changed.incidentStats.peopleRerouted>0);
  assert.notDeepEqual(changed.demand,original.demand);
  assert.notEqual(changed.peakTotal,original.peakTotal);
  assert.deepEqual(changed.incidentMark,[site.nodes[site.exits[2]]]);
});

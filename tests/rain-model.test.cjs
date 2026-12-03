const {test}=require('node:test');
const assert=require('node:assert/strict');
const W=require('../dist/rain.js');
const E=require('../dist/engine.js');
const P=require('../dist/rain-input.js');
const I=require('../dist/i18n.js');

test('the rain control takes arbitrary fractional values, with no weather buckets',()=>{
  const create=n=>W.create(W.withIntensity(E.defaults,n));
  assert.equal(create(0).advance(0,100),100);
  assert.equal(create(1).advance(0,100),146);
  assert.ok(create(.37134).advance(0,100)<create(.37135).advance(0,100));
  assert.equal(create(.37135).at(600),.37135);
  const people=E.population(600);
  const dry=E.simulate(W.withIntensity(E.defaults,0),people);
  const wet=E.simulate(W.withIntensity(E.defaults,1),people);
  assert.deepEqual(dry.demand,wet.demand);
  assert.ok(dry.agents.every((agent,i)=>agent.arrival<=wet.agents[i].arrival));
  assert.ok(dry.lastBoard<wet.lastBoard);
});

test('the requested forecast is visible on the playhead even after the crowd clears',()=>{
  const plan=P.parse('30分钟后下暴雨维持10分钟，然后保持小雨','zh').plan;
  const run=E.simulate({...E.defaults,rainPlan:plan});
  assert.equal(run.lastBoard,1511);
  assert.equal(run.duration,2580);
  assert.equal(run.weather.at(1799),.5);
  assert.equal(run.weather.at(1800),1);
  assert.equal(run.weather.at(2399),1);
  assert.equal(run.weather.at(2400),.25);
  assert.equal(run.weather.at(run.duration),.25);
  assert.deepEqual(run.frames.at(-1).queues,[0,0,0]);
});

test('rain changes take effect during a walk or a shuttle circuit',()=>{
  const plan=[{at:60,intensity:1},{at:120,intensity:0}];
  const wet=W.withIntensity({...E.defaults,rainPlan:plan},0);
  const w=W.create(wet);
  assert.ok(Math.abs(w.advance(50,30)-(60+20*1.46))<1e-8);
  assert.ok(w.progress(50,w.advance(50,30),60)>10/(w.advance(50,30)-50));
  const dryRun=E.simulate(W.withIntensity(E.defaults,0));
  const run=E.simulate(wet);
  assert.ok(run.agents.some((a,i)=>a.arrival>dryRun.agents[i].arrival));
  assert.ok(run.buses.some((bus,i)=>bus.trips[0].arrive>dryRun.buses[i].trips[0].arrive));
});

test('manual initial weather does not erase the later schedule',()=>{
  const plan=[{at:60,intensity:1},{at:120,intensity:null}];
  const w=W.create(W.withIntensity({...E.defaults,rainPlan:plan},.381));
  assert.equal(w.at(0),.381);
  assert.equal(w.at(65),1);
  assert.equal(w.at(120),.381);
  assert.throws(()=>E.validate({...E.defaults,rainIntensity:1.001}),/range/);
  assert.throws(()=>E.validate({...E.defaults,rainPlan:[{at:60,intensity:2}]}),/range/);
  assert.equal(E.parse('no rain','intervention',{...E.defaults,rainPlan:plan}).rainPlan,undefined);
});

test('all localized example buttons provide a valid two-stage forecast',()=>{
  for(const language of Object.keys(I.names)){
    const result=P.parse(I.message(language,'rainExample'),language);
    assert.deepEqual(result.plan,[{at:1800,intensity:1},{at:2400,intensity:.25}],language);
    assert.equal(result.rest,'',language);
  }
});

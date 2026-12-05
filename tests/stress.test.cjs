'use strict';

const test=require('node:test');
const assert=require('node:assert/strict');
const engine=require('../dist/engine.js');
const advisor=require('../dist/advisor.js');
const i18n=require('../dist/i18n.js');
const stress=require('../dist/stress.js');
const {london,toronto}=require('../dist/venues.js').all;
const base=engine.defaults;
const plans=[{fleet:[3,1,3]},{fleet:[3,2,2]}];

test('the Wembley case matrix compares two same-budget candidates on a shared crowd', ()=>{
  const crowd=engine.population(base.people,london,base);
  const ranked=advisor.allocations(base.fleet,2).map(p=>advisor.evaluate(p,base,crowd,london)).sort(advisor.compare);
  assert.deepEqual([ranked[0].fleet,ranked.find((p,i)=>i>0 && p.added===ranked[0].added).fleet],plans.map(p=>p.fleet));
  const result=stress.run(base,london,plans);
  assert.deepEqual(result,stress.run(base,london,plans));
  assert.deepEqual(result.rows.map(r=>[r.people,r.condition.storm,r.condition.rail]),[
    [600,15,20],[720,15,20],[600,5,20],[600,15,30],[720,5,20],[720,5,30]
  ]);
  for(const {a,b,condition} of result.rows){
    assert.equal(a.rail,b.rail,condition.id);
    for(const lang of Object.keys(i18n.names)) assert.ok(i18n.locales[lang][condition.id]);
  }
  assert.ok(result.rows[3].a.rail<result.rows[0].a.rail);
  assert.deepEqual(result.wins,{A:5,B:1,tie:0});
  assert.deepEqual(result.worstDelay,{A:79,B:48});
  assert.deepEqual(result.incomplete,{A:0,B:0});
});

test('unboarded counts decide incomplete cases and cannot produce a time gap', ()=>{
  const result=stress.run(base,london,[{fleet:[0,0,0]},plans[0]]);
  assert.deepEqual(result.wins,{A:0,B:6,tie:0});
  assert.deepEqual(result.incomplete,{A:6,B:0});
  assert.deepEqual(result.worstDelay,{A:null,B:null});
  assert.ok(result.rows.every(r=>r.a.remaining>0 && r.b.remaining===0 && r.delta===null));
  assert.deepEqual(stress.compare({remaining:40,last:1},{remaining:40,last:900}),{winner:'tie',delta:null});
});

test('a paired comparison requires different Wembley fleets and headroom for 20% extra demand', ()=>{
  assert.throws(()=>stress.run(base,toronto,plans),RangeError);
  assert.throws(()=>stress.run(base,london,[plans[0],plans[0]]),RangeError);
  assert.throws(()=>stress.run({...base,people:2084},london,plans),RangeError);
  assert.equal(stress.run({...base,people:2083},london,plans).rows[1].people,2500);
});

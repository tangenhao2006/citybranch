'use strict';

const test=require('node:test');
const assert=require('node:assert/strict');
const engine=require('../dist/engine.js');
const advisor=require('../dist/advisor.js');
const i18n=require('../dist/i18n.js');
const stress=require('../dist/stress.js');
const {all,attractions}=require('../dist/venues.js');
const scenarios=require('../dist/scenarios.js');
const {london,toronto}=all;
const base=engine.defaults;
const plans=[{fleet:[3,1,3]},{fleet:[3,2,2]}];

test('the Wembley case matrix compares two same-budget candidates on a shared crowd', ()=>{
  const crowd=engine.population(base.people,london,base);
  const ranked=advisor.allocations(base.fleet,2).map(p=>advisor.evaluate(p,base,crowd,london)).sort(advisor.compare);
  assert.deepEqual([ranked[0].fleet,ranked.find((p,i)=>i>0 && p.added===ranked[0].added).fleet],plans.map(p=>p.fleet));
  const result=stress.run(base,london,plans,{wembleyDemo:true});
  assert.deepEqual(result,stress.run(base,london,plans,{wembleyDemo:true}));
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


test('all 72 city and preset combinations retain their local routes and reference inputs', ()=>{
  for(const [city,venue] of Object.entries(all)){
    for(const profile of [undefined,...Object.keys(scenarios.profiles)]){
      const config={...base,...(scenarios.inputs(profile)||{})};
      const site=profile==='attraction'?attractions[city]:venue;
      const crowd=engine.population(config.people,site,config);
      const reference=engine.simulate({...config,fleet:plans[0].fleet},crowd,site,{summaryOnly:true});
      const result=stress.run(config,site,plans);
      const [normal,demand,early,service]=result.rows;
      assert.equal(result.rows.length,6,city);
      assert.deepEqual(normal.a,{last:reference.lastBoard,remaining:reference.remaining,rail:reference.metroTotal});
      assert.equal(demand.people,Math.round(config.people*1.2));
      assert.equal(early.people,config.people);
      assert.equal(service.railReopensAt,config.metro?600:undefined);
      assert.equal(service.capacity,config.metro?config.capacity:Math.floor(config.capacity*.8));
      for(const row of result.rows){
        assert.equal(row.a.rail,row.b.rail);
        for(const lang of Object.keys(i18n.names)) assert.ok(i18n.locales[lang][row.condition.id]);
      }
    }
  }
});

test('demand caps, existing rail schedules, and non-default weather stay valid', ()=>{
  const input={...base,people:2500,rain:true,rainIntensity:.5,rainPlan:[{at:0,intensity:.25},{at:900,intensity:null}],
    metro:false,railReopensAt:6900,capacity:5};
  const result=stress.run(input,toronto,plans);
  assert.equal(result.rows[1].people,2500);
  assert.equal(result.rows[1].capped,true);
  assert.equal(result.rows[3].railReopensAt,undefined);
  assert.equal(result.rows[3].condition.service,'rail');
  assert.equal(result.rows[0].railReopensAt,6900);
  assert.deepEqual(input.rainPlan,[{at:0,intensity:.25},{at:900,intensity:null}]);
  assert.throws(()=>stress.run(base,toronto,plans,{wembleyDemo:true}),RangeError);
  assert.throws(()=>stress.run(base,london,[plans[0],plans[0]]),RangeError);
});

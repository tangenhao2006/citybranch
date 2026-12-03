const {test}=require('node:test');
const assert=require('node:assert/strict');
const A=require('../dist/advisor.js');
const E=require('../dist/engine.js');
const I=require('../dist/i18n.js');
const {all}=require('../dist/venues.js');

test('every language provides a working example with an East Gate restriction',()=>{
  for(const lang of Object.keys(I.names)){
    const req=A.parseRequest(I.message(lang,'advisorRuleExample'),lang);
    assert.equal(req.budget,2,lang);
    assert.deepEqual(req.rules,[{type:'stationMax',station:1,n:0}],lang);
  }
});
test('London demo recommendation is computed from all 10 allocations',()=>{
  const req={budget:2,objective:'last',rules:[]};
  const params=E.defaults,crowd=E.population(params.people,all.london);
  const cases=A.filterAllocations(A.allocations(params.fleet,req.budget),req);
  assert.equal(cases.length,10);
  const chosen=cases.map(c=>A.evaluate(c,params,crowd,all.london)).sort(A.rank(req))[0];
  assert.deepEqual(chosen.add,[0,0,2]);
  const original=E.simulate(params,crowd,all.london);
  const replay=E.simulate({...params,fleet:chosen.fleet},crowd,all.london);
  assert.equal(original.lastBoard-replay.lastBoard,1292);
  assert.equal(replay.maxWait,chosen.maxWait);
});

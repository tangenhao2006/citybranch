const {test}=require('node:test');
const assert=require('node:assert/strict');
const A=require('../dist/advisor.js');
const E=require('../dist/engine.js');
const I=require('../dist/i18n.js');
const {all}=require('../dist/venues.js');

test('recognizes the recommendation examples in all six languages',()=>{
  for(const lang of Object.keys(I.names)) assert.equal(A.parse(I.message(lang,'advisorExample'),lang),2,lang);
  assert.equal(A.parse('最多加两辆车，怎么分配才能让人最快离开？','zh'),2);
  assert.equal(A.parse('加两辆车到东门','zh'),null);
  assert.equal(A.parse('Add two buses to north gate','en'),null);
  assert.equal(A.parse('最多加0辆车','zh'),0);
  for(const s of ['最多加7辆车','最多加-1辆车','最多加2.5辆车']) assert.throws(()=>A.parse(s,'zh'),{code:'advisorRange'});
  assert.throws(()=>A.parse('最多加2辆车，然后关闭地铁','zh'),{code:'advisorMixed'});
});

test('covers every split without exceeding the extra budget or total fleet cap',()=>{
  const keys=A.allocations([3,1,1],2);
  assert.equal(keys.length,10);
  assert.equal(new Set(keys.map(x=>x.add.join(','))).size,10);
  assert.ok(keys.every(x=>x.added<=2));
  assert.equal(A.allocations([28,1,0],6).length,4);
});

test('Toronto two-bus recommendation matches a full replay',()=>{
  const {toronto}=all,c=E.defaults,p=E.population(c.people,toronto);
  const result=A.allocations(c.fleet,2).map(x=>A.evaluate(x,c,p,toronto)).sort(A.compare);
  assert.deepEqual(result[0].add,[0,1,1]);
  assert.equal(result[0].last,1332);
  assert.equal(result[0].peak,139);
  assert.equal(E.simulate(c,p,toronto).lastBoard-result[0].last,179);
  assert.equal(E.simulate({...c,fleet:result[0].fleet},p,toronto).lastBoard,result[0].last);
});

test('candidate ranking does not treat stranded riders as earlier, and keeps the baseline when tied',()=>{
  const c={...E.defaults,fleet:[0,0,0],rainPlan:[{at:20,intensity:1},{at:100,intensity:.25}]};
  const v=all.shanghai,p=E.population(c.people,v);
  const candidates=A.allocations(c.fleet,3).map(x=>A.evaluate(x,c,p,v)).sort(A.compare);
  assert.equal(candidates[0].remaining,0);
  assert.ok(candidates.at(-1).remaining>0);
  const run=E.simulate({...c,fleet:candidates[0].fleet},p,v);
  assert.equal(run.lastBoard,candidates[0].last);
  assert.equal(run.peakTotal,candidates[0].peak);
  assert.equal(A.compare({remaining:0,last:10,added:0,peak:30,add:[0,0,0]},
    {remaining:0,last:10,added:1,peak:5,add:[0,1,0]}),-1);
});

'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const A=require('../dist/advisor.js');
const E=require('../dist/engine.js');
const {all}=require('../dist/venues.js');

test('Chinese and English requests preserve the budget, goal and filters',()=>{
  const exact='最多加两辆，但东门不能加车，尽量缩短最后一位乘客的等待';
  assert.deepEqual(A.parseRequest(exact,'zh'),{budget:2,objective:'last',rules:[{type:'stationMax',station:1,n:0}]});
  assert.deepEqual(A.parseRequest('最多加两辆，北门至少加一辆，东门最多加一辆；北门排队不能超过八十人，最小化排队峰值','zh'),
    {budget:2,objective:'peak',rules:[{type:'stationMin',station:2,n:1},{type:'stationMax',station:1,n:1},{type:'queueMax',station:2,n:80}]});
  const english='With up to two extra buses, do not add buses to East Gate, keep the peak queue at North Gate at most 80 people, and minimize the peak queue';
  const englishResult={budget:2,objective:'peak',rules:[{type:'stationMax',station:1,n:0},{type:'queueMax',station:2,n:80}]};
  for(const lang of ['en','fr','es','ru','ar','zh']) assert.deepEqual(A.parseRequest(english,lang),englishResult,lang);
  assert.equal(A.parseRequest('Add up to two buses, minimize the longest individual queue wait','en').objective,'wait');
  assert.deepEqual(A.parseRequest('最多加２辆，全城排队不超过100人，尽量缩短最长排队等待时间','zh'),
    {budget:2,objective:'wait',rules:[{type:'queueMax',station:null,n:100}]});
});

test('unsupported clauses and conflicting objectives fail instead of being silently ignored',()=>{
  assert.throws(()=>A.parseRequest('最多加两辆，同时关闭地铁','zh'),{code:'advisorMixed'});
  assert.throws(()=>A.parseRequest('最多加两辆，但只能派电动接驳车','zh'),{code:'advisorMixed'});
  assert.throws(()=>A.parseRequest('up to 2 extra buses, east gate only','en'),{code:'advisorMixed'});
  assert.throws(()=>A.parseRequest('最多加两辆，最小化排队峰值，尽早完成接驳上车','zh'),{code:'advisorMixed'});
  assert.throws(()=>A.parseRequest('最多加九辆，东门不能加车','zh'),{code:'advisorRange'});
});

test('station bounds only filter additional buses; contradictory bounds are infeasible',()=>{
  const choices=A.allocations(E.defaults.fleet,2);
  const filters=A.parseRequest('最多加两辆，但东门不能加车，北门至少加一辆','zh');
  const filtered=A.filterAllocations(choices,filters);
  assert.equal(filtered.length,3);
  assert.ok(filtered.every(x=>x.add[1]===0 && x.fleet[1]===E.defaults.fleet[1] && x.add[2]>=1));
  const impossible=A.parseRequest('最多加两辆，东门不能加车，但东门至少加一辆','zh');
  assert.deepEqual(A.filterAllocations(choices,impossible),[]);
});

test('queue limits use simulated peaks and each objective ranks consistently',()=>{
  const choices=A.allocations(E.defaults.fleet,2);
  const req=A.parseRequest('最多加两辆，东门不能加车，北门排队不超过0人','zh');
  const v=all.toronto,c=E.defaults,p=E.population(c.people,v);
  const eligible=A.filterAllocations(choices,req).map(x=>A.evaluate(x,c,p,v));
  assert.ok(eligible.length>0);
  assert.ok(eligible.every(x=>x.peakByStop[2]>0));
  assert.deepEqual(eligible.filter(x=>A.satisfiesMetrics(x,req)),[]);
  const a={remaining:0,last:80,peak:50,maxWait:30,added:2,add:[1,0,1]};
  const b={remaining:0,last:90,peak:30,maxWait:25,added:2,add:[0,0,2]};
  const stranded={remaining:1,last:null,peak:0,maxWait:0,added:0,add:[0,0,0]};
  assert.ok(A.rank({objective:'last'})(a,b)<0);
  for(const objective of ['peak','wait']){
    assert.ok(A.rank({objective})(a,b)>0);
    assert.ok(A.rank({objective})(b,stranded)<0);
  }
});

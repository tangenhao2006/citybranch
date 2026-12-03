'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const branch=require('../dist/branch.js');
const A={rain:true,fleet:[3,1,1]};
const B={config:{...A,rainPlan:[{at:600,intensity:.25},{at:900,intensity:0},{at:1300,intensity:.5},{at:1500,intensity:0}]}};
const options={runs:{A,B}};
const expected={source:'B',at:900,stop:0,count:2,trigger:'rainStops',rest:''};

test('the bilingual branch demo comes from B and waits for zero rain',()=>{
  for(const text of ['从 B 出发，雨停后加两辆接驳车','從 Ｂ 出發，等雨停再加兩輛接駁車','From B, add two shuttles after the rain stops','Based on scenario B, add 2 shuttle buses once it stops raining']){
    assert.deepEqual(branch.parse(text,options),expected,text);
  }
  assert.deepEqual(branch.parse('From B, add two buses once the rain has stopped',{...options,now:1000}),{...expected,at:1500});
  assert.deepEqual(branch.parse('From B, add two buses after the rain stops',{...options,now:1550}),{error:'branchRain'});
});

test('source, relative and absolute offsets, immediate, and common/localized destinations',()=>{
  for(const [text,at] of [
    ['From A, at minute 8 add 2 buses to East Gate',480],
    ['From A, at 8 minutes into the simulation add 2 buses to East Gate',480],
    ['从A出发，第八分钟给东门加两辆接驳车',480],
    ['从A出发，第8分钟后往东门加2辆车',480],
    ['A: 加两辆接驳车到东门，开始后八分钟',480],
    ['From A, add 2 buses to East Gate in 8 minutes',540],
    ['从A出发，八分钟后给东门加两辆接驳车',540],
    ['From A, add 2 buses to East Gate +08:00',480]
  ]) assert.deepEqual(branch.parse(text,{...options,now:60}),{source:'A',at,stop:1,count:2,trigger:'minutes',rest:''},text);
  assert.deepEqual(branch.parse('Add a bus at Porte Nord',{...options,labels:[[],[],['Porte Nord']],now:155}),{
    source:'B',at:155,stop:2,count:1,trigger:'immediate',rest:''
  });
  assert.deepEqual(branch.parse('立即给北门加一辆巴士',{...options,defaultSource:'A',now:230}),{
    source:'A',at:230,stop:2,count:1,trigger:'immediate',rest:''
  });
});

test('handles dry starts, inherited rain, and later dry transitions without changing config',()=>{
  const dry={rain:false,rainPlan:[{at:200,intensity:1},{at:500,intensity:null}]};
  assert.equal(branch.parse('From A add two buses when the rain ends',{runs:[dry]}).at,500);
  assert.deepEqual(branch.parse('From A add two buses when the rain ends',{runs:[{rain:false}]}),{error:'branchRain'});
  assert.deepEqual(branch.parse('From A add two buses when the rain ends',{runs:[{...A,rainPlan:[{at:200,intensity:1},{at:600,intensity:.25}]}]}),{error:'branchRain'});
  const copy=JSON.stringify(B);
  branch.parse('From B, add two buses after the rain stops',options);
  assert.equal(JSON.stringify(B),copy);
});

test('rejects missing sources, unknown destinations, unresolved rain, mixed triggers and invalid fleet counts',()=>{
  for(const [text,error] of [
    ['From C, add two buses','branchSource'],
    ['From A or B, add two buses','branchSource'],
    ['From B, add two buses to West Gate','branchStop'],
    ['From A, add two buses when the rain ends','branchRain'],
    ['From B, at minute 10 add two buses after the rain stops','branchTime'],
    ['From B, add two buses in 120 minutes','branchTime'],
    ['From B, add two buses after -5 minutes','branchTime'],
    ['From B, add 1.5 buses','branchRange'],
    ['From B, add 0 buses','branchRange'],
    ['From B, add twenty-six buses','branchRange'],
    ["From A, don't add two buses",'branchSyntax'],
    ['From A, add two buses and add three buses','branchSyntax']
  ]) assert.deepEqual(branch.parse(text,options),{error},text);
  assert.deepEqual(branch.parse('From B, add two buses',{runs:[A]}),{error:'branchSource'});
});

test('preserves unparsed text for callers to reject or handle explicitly',()=>{
  assert.equal(branch.parse('From B, add two buses at North Gate; close the rail station',options).rest,'close the rail station');
  assert.equal(branch.parse('Hold 600 attendees; from B, add two buses after the rain stops',options).rest,'Hold 600 attendees');
});

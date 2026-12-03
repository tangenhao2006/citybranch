'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const engine=require('../dist/engine.js');
const share=require('../dist/share.js');
const sample=()=>({
  city:'tokyo',
  view:'3d',
  a:{...engine.defaults,fleet:[...engine.defaults.fleet],profile:'commute',arrivalMinutes:45,rainIntensity:.52,
    rainPlan:[{at:840,intensity:1},{at:1245,intensity:.25},{at:1900,intensity:null}],railReopensAt:920},
  b:{...engine.defaults,profile:'commute',arrivalMinutes:45,rain:false,fleet:[3,2,4],
    incident:{type:'crash',target:1,at:600,end:1320}}
});
const pack=value=>Buffer.from(JSON.stringify(value)).toString('base64url');

test('round trips timed rain, timed rail, and each incident type',()=>{
  for(const type of ['crash','road','exit']){
    const snapshot=sample();
    snapshot.b.incident.type=type;
    if(type==='road') snapshot.b.incident.end=7200;
    if(type==='exit') {
      snapshot.a.profile=snapshot.b.profile='concert';
      snapshot.b.incident.end=null;
    }
    const token=share.encode(snapshot);
    assert.match(token,/^[A-Za-z0-9_-]+$/);
    assert.deepEqual(share.decode(token),snapshot);
  }
  const one={...sample(),view:'2d',b:null};
  assert.deepEqual(share.decode(share.encode(one)),one);
});

test('copies structured options without prompts, history or unknown nested keys',()=>{
  const expected=sample(), edited=sample();
  edited.prompt='Mom said to go home';
  edited.a.logs=['All raw instructions'];
  edited.a.rainPlan[0].note='secret';
  edited.b.incident.name='surname';
  edited.a.fleet.session='id';
  const token=share.encode(edited);
  assert.deepEqual(share.decode(token),expected);
  assert.ok(!Buffer.from(token,'base64url').toString().includes('secret'));
});

test('rejects malformed, oversized and wrong version snapshots',()=>{
  const payload={v:1,...sample()};
  for(const token of ['',undefined,'bad token','***','000','eA=','a'.repeat(8193),pack(null),
    pack({...payload,v:2}),pack({...payload,city:'toString'}),pack({...payload,view:'4d'}),
    pack({...payload,b:undefined}),pack({...payload,user:'person'}),pack({...payload,a:{...payload.a,logs:[1]}}),
    pack({...payload,a:{...payload.a,rainPlan:[{at:2,intensity:0,label:'prompt'}]}}),
    pack({...payload,a:{...payload.a,rainPlan:[{at:5,intensity:1},{at:5,intensity:0}]}}),
    pack({...payload,a:{...payload.a,railReopensAt:10000}}),pack({...payload,a:{...payload.a,people:0}}),
    pack({...payload,b:{...payload.b,incident:{...payload.b.incident,target:6}}}),
    pack({...payload,b:{...payload.b,incident:{...payload.b.incident,end:5}}}),
    pack({...payload,b:{...payload.b,incident:{...payload.b.incident,location:'home'}}}),
    pack({...payload,b:{...payload.b,incident:{...payload.b.incident,type:'exit'}}})]){
    assert.throws(()=>share.decode(token),/invalidShare/);
  }
});

test('comparison demand must match the baseline',()=>{
  for(const [key,value] of Object.entries({people:1,start:10,profile:'concert',arrivalMinutes:21})){
    const snapshot=sample();
    snapshot.b[key]=value;
    assert.throws(()=>share.encode(snapshot),/invalidShare/);
    assert.throws(()=>share.decode(pack({v:1,...snapshot})),/invalidShare/);
  }
});

test('uses the current online path, but publishes a public link for local copies',()=>{
  const snapshot=sample();
  const hosted='https://tangenhao2006.github.io/citybranch/dist/';
  for(const [source,expected] of [
    ['https://test.example:8443/branch/dist/index.html?demo=london&session=7#old','https://test.example:8443/branch/dist/index.html'],
    [hosted+'?v=20261203-11&demo=london',hosted+'?v=20261203-11'],
    [hosted+'?v=private',hosted],
    [hosted+'?v=20261203-11&v=20261203-12',hosted],
    ['file:///home/me/CityBranch.html#old',hosted],
    ['http://localhost:8765/?city=paris',hosted],
    ['http://127.0.0.1:8765/',hosted],
    ['http://[::1]:8765/',hosted]
  ]){
    const href=share.link(snapshot,source);
    const url=new URL(href);
    assert.equal(href.split('#')[0],expected);
    assert.match(url.hash,/^#s=/);
    assert.deepEqual(share.decode(url.hash.slice(3)),snapshot);
  }
});

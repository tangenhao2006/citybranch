'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const I=require('../dist/incident.js');
const {all}=require('../dist/venues.js');

test('timed incidents parse in Chinese/English and leave unrelated text intact',()=>{
  assert.deepEqual(I.parse('900人，10分钟后东门附近发生车祸，持续15分钟，地铁暂停'),{
    incident:{type:'crash',target:1,at:600,end:1500},rest:'900人, 地铁暂停'
  });
  assert.deepEqual(I.parse('第5分钟关闭北出口，持续10分钟'),{incident:{type:'exit',target:2,at:300,end:900},rest:''});
  assert.deepEqual(I.parse('20分钟后封闭中央附近道路，持续30分钟'),{incident:{type:'road',target:0,at:1200,end:3000},rest:''});
  assert.deepEqual(I.parse('In Ten minutes, a crash near East Gate for 15 minutes'),{incident:{type:'crash',target:1,at:600,end:1500},rest:''});
  assert.deepEqual(I.parse('In 20 minutes close the North exit'),{incident:{type:'exit',target:2,at:1200,end:null},rest:''});
  assert.deepEqual(I.parse('第10分钟关闭北门出口，关闭10分钟后恢复'),{incident:{type:'exit',target:2,at:600,end:1200},rest:''});
  assert.deepEqual(I.parse('10 minutes later close the central road for 12 minutes'),{incident:{type:'road',target:0,at:600,end:1320},rest:''});
  assert.equal(I.parse('关闭地铁，并加两辆接驳车'),null);
  assert.equal(I.parse('In 10 minutes there is heavy rain at East Gate'),null);
  for(const text of ['10分钟后发生车祸','10分钟后东门车祸，持续','130分钟后北门出口关闭','In 10 minutes close the North exit for 0 minutes']){
    assert.throws(()=>I.parse(text),{code:'incidentInvalid'},text);
  }
});

test('incident timing is an inclusive start and exclusive reopening; bounds cover 2h',()=>{
  assert.ok(I.valid(undefined));
  assert.ok(I.valid({type:'road',target:0,at:7199,end:7200}));
  for(const x of [null,{type:'road',target:0,at:-1,end:null},{type:'road',target:0,at:7200,end:null},{type:'road',target:0,at:90,end:90}]){
    assert.equal(I.valid(x),false);
  }
  const i={at:600,end:1500};
  assert.ok(I.active(i,600));
  assert.ok(I.active(i,1499.99));
  assert.equal(I.active(i,599.99),false);
  assert.equal(I.active(i,1500),false);
});

function fake(detour=true){
  const nodes={a:[0,0],b:[10,0],c:[0,10]};
  return {nodes,roads:[{name:'Test Road',nodes:['a','b']},...(detour?[{name:'Alternate',nodes:['a','c','b']}]:[])],
    stops:[{loop:['a','b','a']}],shuttles:[{metres:20}]};
}
const sunny={advance:(t,len)=>t+len};
test('road detours use road links rather than an unavailable edge or pedestrian shortcut',()=>{
  const v=fake();
  assert.deepEqual(I.roadEdge(v,0),{nodes:['a','b'],points:[[0,0],[10,0]],name:'Test Road'});
  const res=I.drive(v,{type:'crash',target:0,at:10,end:60},0,10,20,sunny);
  assert.equal(res.detours,2);
  assert.equal(res.wait,0);
  assert.ok(Math.abs(res.arrive-(10+2*(10+Math.sqrt(200))))<1e-9);
  for(const segment of res.segments){
    assert.ok(!([segment.from,segment.to].includes(v.nodes.a)&&[segment.from,segment.to].includes(v.nodes.b)));
  }
});
test('waits for shorter closure; roads already entered are grandfathered; permanent bridge can trap a trip',()=>{
  const v=fake();
  const issue={type:'road',target:0,at:11,end:23};
  const res=I.drive(v,issue,0,10,20,sunny);
  assert.equal(res.detours,0);
  assert.equal(res.wait,3);
  assert.equal(res.arrive,33);
  assert.deepEqual(res.segments[0],{start:10,end:20,from:v.nodes.a,to:v.nodes.b});
  assert.deepEqual(res.segments[1],{start:20,end:23,from:v.nodes.b,to:v.nodes.b});
  assert.equal(I.drive(v,{...issue,at:21},0,10,20,sunny),null);
  assert.equal(I.drive(v,{...issue,type:'exit'},0,10,20,sunny),null);
  assert.equal(I.drive(v,issue,0,23,20,sunny),null);
  const dead=I.drive(fake(false),{...issue,end:null},0,10,20,sunny);
  assert.equal(dead.arrive,Infinity);
  assert.equal(dead.wait,7180);
});

test('actual venue target legs are valid and a planned closure changes travel only when entered',()=>{
  for(const v of Object.values(all)){
    for(let target=0;target<3;target++){
      const edge=I.roadEdge(v,target);
      assert.ok(edge&&edge.name);
      assert.ok(v.stops[target].loop.some((a,i)=>a===edge.nodes[0]&&v.stops[target].loop[i+1]===edge.nodes[1]));
      assert.equal(I.drive(v,{type:'road',target,at:1000,end:null},target,0,80,sunny),null);
      const result=I.drive(v,{type:'road',target,at:0,end:30},target,0,80,sunny);
      assert.ok(result, v.id);
      assert.ok(result.arrive>=80);
      assert.ok(result.wait>0||result.detours>0);
    }
  }
});

'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const S=require('../dist/scenarios.js');

function draw(seed=98761){
  return ()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/2**32;};
}
function create(id,minutes,n=6000){
  const rng=draw();
  return Array.from({length:n},()=>S.sample(id,minutes,rng));
}

test('presets are hypothetical, editable and don’t alter their defaults',()=>{
  assert.deepEqual(Object.keys(S.profiles),['festival','concert','gala','sports','other','commute','attraction']);
  assert.deepEqual(Object.values(S.profiles).map(p=>p.minutes),[22,16,35,12,25,45,38]);
  for(const id of Object.keys(S.profiles)){
    const preset=S.inputs(id);
    assert.ok(preset.people>=1 && preset.people<=2500 && preset.start<86400,id);
    assert.ok(preset.fleet.reduce((x,y)=>x+y,0)<=30,id);
    assert.ok(S.valid(preset),id);
    preset.fleet[0]=999;
    assert.notEqual(S.inputs(id).fleet[0],999);
  }
  assert.equal(S.inputs('none'),null);
  for(const config of [{},{profile:'festival',arrivalMinutes:5},{profile:'commute',arrivalMinutes:90}]){
    assert.ok(S.valid(config));
  }
  for(const config of [{profile:'bogus'},{profile:'__proto__'},{arrivalMinutes:4},{arrivalMinutes:91},{arrivalMinutes:5.5},{arrivalMinutes:'45'}]){
    assert.equal(S.valid(config),false);
  }
});

test('event templates have different normalized flows and rescale to the chosen window',()=>{
  const profiles=['festival','concert','gala','sports','other'];
  const release=Object.fromEntries(profiles.map(id=>[id,create(id,20)]));
  const early=id=>release[id].filter(p=>p.start<600).length/release[id].length;
  assert.ok(early('concert')>.80);
  assert.ok(early('sports')>.75);
  assert.ok(early('festival')>.52 && early('festival')<.65);
  assert.ok(early('gala')<.43 && early('other')>.46 && early('other')<.57);
  assert.notEqual(release.sports.filter(p=>p.exit===1).length,release.concert.filter(p=>p.exit===1).length);
  for(const id of [...profiles,'commute']){
    for(const minutes of [5,17,45,90]){
      const data=create(id,minutes,100);
      assert.deepEqual(data,create(id,minutes,100));
      assert.ok(data.every(p=>Number.isInteger(p.start)&&p.start>=0&&p.start<minutes*60&&[0,1,2].includes(p.exit)&&p.railShare>0&&p.railShare<1),id);
      assert.ok(data.some(p=>p.start>minutes*50),id);
    }
  }
  assert.ok(Math.abs(create('gala',40,1)[0].start-2*create('gala',20,1)[0].start)<=1);
});

test('rush hour has a small ready backlog and a contiguous inflow in every five minutes',()=>{
  const data=create('commute',45);
  const backlog=data.filter(p=>p.start<40).length/data.length;
  assert.ok(backlog>.085 && backlog<.13);
  for(let start=0;start<2700;start+=300){
    const block=data.filter(p=>p.start>=start&&p.start<start+300);
    assert.ok(block.length>300,start);
    assert.ok(block.some(p=>p.start>=start+120&&p.start<start+180),start);
    assert.ok(block.some(p=>p.start>=start+270),start);
  }
  assert.ok(data.filter(p=>p.start>=2400).length>300);
  assert.ok(create('commute',17).some(p=>p.start>=900));
});

test('detects multilingual event and rush-hour contexts without generic rail closure false positives',()=>{
  const cases=[
    ['音乐节结束，地铁站关闭','festival'],
    ['演唱会22点散场','concert'],
    ['慈善晚会后离场','gala'],
    ['足球比赛结束','sports'],
    ['展会散场','other'],
    ['下班高峰地铁故障，乘客需要接驳','commute'],
    ['Rush-hour subway outage','commute'],
    ['Fermeture du métro aux heures de pointe','commute'],
    ['Cierre del metro en hora punta','commute'],
    ['В час пик закрыта станция метро','commute'],
    ['إغلاق محطة القطار في ساعة الذروة','commute'],
    ['Exhibition GO is closed','null'],
    ['The concert ends and Exhibition GO is closed','concert'],
    ['Simulate at Exhibition Place','null'],
    ['Gala at Exhibition Place','gala'],
    ['Partido de fútbol','sports'],
    ['Концерт закончился','concert'],
    ['انتهاء حفل عشاء','gala']
  ];
  for(const [text,profile] of cases) assert.equal(S.detect(text),profile==='null'?null:profile,text);
});

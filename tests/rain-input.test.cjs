'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {parse}=require('../dist/rain-input.js');
const expected=[{at:1800,intensity:1},{at:2400,intensity:.25}];

test('parses the product example in all six languages',()=>{
  for(const [language,input] of Object.entries({
    zh:'30分钟后下暴雨维持10分钟，然后保持小雨。',
    en:'In 30 minutes, heavy rain for 10 minutes, then light rain.',
    fr:'Dans 30 minutes, fortes pluies pendant 10 minutes, puis pluie légère.',
    es:'En 30 minutos, lluvia intensa durante 10 minutos, luego lluvia ligera.',
    ru:'Через 30 минут ливень на 10 минут, затем слабый дождь.',
    ar:'بعد ٣٠ دقيقة أمطار غزيرة لمدة ١٠ دقائق، ثم أمطار خفيفة.'
  })) assert.deepEqual(parse(input,language),{plan:expected,rest:''});
});

test('accepts spelled durations, chains conditions and keeps unrelated instructions',()=>{
  assert.deepEqual(parse('600人，半小时后下暴雨持续十分钟，然后小雨五分钟，然后停雨','zh'),{
    plan:[...expected,{at:2700,intensity:0}],rest:'600人'
  });
  assert.deepEqual(parse('Add two buses; in thirty minutes, storm for ten minutes, then light rain for five minutes, then no rain; set 40 seats','en'),{
    plan:[...expected,{at:2700,intensity:0}],
    rest:'Add two buses; set 40 seats'
  });
  assert.deepEqual(parse('６００人，３０分钟后下暴雨维持１０分钟，然后保持小雨；加两辆车。','zh'),{
    plan:expected,rest:'６００人; 加两辆车'
  });
  assert.deepEqual(parse('In 30 minutes, heavy rain for 10 minutes; add two buses','en'),{
    plan:[expected[0],{at:2400,intensity:null}],rest:'add two buses'
  });
});

test('validates the simulation horizon and rejects incomplete weather schedules',()=>{
  for(const invalid of [
    '120分钟后下暴雨','30分钟后暴雨0分钟','30分钟后暴雨然后小雨','30分钟后暴雨持续',
    'in 110 minutes heavy rain for 10 minutes','in 30 minutes heavy rain then light rain',
    'in 30 minutes heavy rain for 10 minutes, then',
    'in 1 minute storm for 1 minute, '+('then light rain for 1 minute, '.repeat(24))+'then no rain'
  ]) assert.throws(()=>parse(invalid),{code:'weatherSchedule'},invalid);
  assert.equal(parse('30分钟后增加两辆车','zh'),null);
  assert.equal(parse('600人，晴天','zh'),null);
  assert.equal(parse('Rain stops, switch to 40 seats','en'),null);
  assert.deepEqual(parse('In 30 minutes, heavy rain','en'),{plan:[expected[0]],rest:''});
});

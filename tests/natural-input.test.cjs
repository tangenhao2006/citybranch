'use strict';

const test=require('node:test');
const assert=require('node:assert/strict');
const Natural=require('../dist/natural-input.js');
const start=22*3600;

test('aliases and clock time lead to the same reopening command',()=>{
  for(const text of ['20 分钟后地铁恢复','20 分钟后车站照常运营','22:20 重新开站']){
    assert.deepEqual(Natural.prepare(text,start,'zh'),{text:'20分钟后地铁恢复',question:null,unsupported:[]},text);
  }
  assert.equal(Natural.prepare('00:10 重新开站',23*3600+50*60,'zh').text,'20分钟后地铁恢复');
});

test('conditions in one sentence accumulate using the last explicit time as the relative anchor',()=>{
  assert.deepEqual(Natural.prepare('给北门加一辆接驳车，20 分钟后地铁恢复，再过 10 分钟下暴雨',start,'zh'),{
    text:'给北门加一辆接驳车; 20分钟后地铁恢复; 30分钟后下暴雨',question:null,unsupported:[]
  });
  assert.deepEqual(Natural.prepare('给北门加一辆接驳车且22:20 重新开站；再过 10 分钟下暴雨',start,'zh'),{
    text:'给北门加一辆接驳车; 20分钟后地铁恢复; 30分钟后下暴雨',question:null,unsupported:[]
  });
});

test('asks only for the missing rail time and retains the other intent for reply',()=>{
  const input='给北门加一辆接驳车，晚一点恢复地铁';
  assert.deepEqual(Natural.prepare(input,start,'zh'),{text:'给北门加一辆接驳车',question:'railWhen',unsupported:[]});
  for(const reply of ['20分钟','20 分钟后','22:20']){
    const amended=Natural.resolve(input,reply,start,'zh');
    assert.equal(Natural.prepare(amended,start,'zh').text,'给北门加一辆接驳车; 20分钟后地铁恢复');
  }
  assert.equal(Natural.resolve(input,'还是晚一点',start,'zh'),null);
  assert.equal(Natural.resolve(input,'23:99',start,'zh'),null);
});

test('separates unsupported clauses for an explicit partial-apply decision',()=>{
  assert.deepEqual(Natural.prepare('给北门加一辆接驳车，地铁每 5 分钟发一班',start,'zh'),{
    text:'给北门加一辆接驳车',question:null,unsupported:['地铁每 5 分钟发一班']
  });
  assert.deepEqual(Natural.prepare('地铁每 5 分钟发一班',start,'zh'),{text:'',question:null,unsupported:['地铁每 5 分钟发一班']});
  assert.deepEqual(Natural.prepare('给北门加一辆接驳车，开放地铁免费停车',start,'zh'),{
    text:'给北门加一辆接驳车',question:null,unsupported:['开放地铁免费停车']
  });
});

test('retains legacy controls and computes profile-specific clock onset',()=>{
  for(const input of ['地铁开放','关闭地铁','北门加一辆车','每辆车36座','加三辆车，把其中一辆调到东门']){
    assert.equal(Natural.prepare(input,start,'zh').unsupported.length,0,input);
  }
  const scenario=Natural.prepare('演唱会晚上9点散场，500人需要接驳车，21:20 重新开站',start,'zh',{strict:false});
  assert.equal(scenario.unsupported.length,0);
  assert.match(scenario.text,/20分钟后地铁恢复/u);
  for(const [text,lang] of [
    ['Ajoute trois navettes et déplace l’une d’elles à la porte est.','fr'],
    ['Añade un autobús a la puerta este; añade un autobús a la puerta norte.','es'],
    ['Добавь три автобуса и направь один из них к восточным воротам.','ru'],
    ['أضف ثلاث حافلات وانقل واحدة منها إلى البوابة الشرقية.','ar']
  ]) assert.equal(Natural.prepare(text,start,lang).unsupported.length,0,text);
});

test('honors legacy rain duration chains and rejects contradictory timings',()=>{
  const input='22:20重新开站，再过10分钟下暴雨持续十分钟，然后小雨';
  const result=Natural.prepare(input,start,'zh');
  assert.deepEqual(result.unsupported,[]);
  assert.match(result.text,/30分钟后下暴雨持续十分钟, 然后小雨/u);
  assert.deepEqual(require('../dist/rain-input.js').parse(result.text,'zh').plan,[{at:1800,intensity:1},{at:2400,intensity:.25}]);
  assert.deepEqual(Natural.prepare('地铁恢复，地铁关闭',start,'zh').unsupported,['地铁恢复','地铁关闭']);
  assert.deepEqual(Natural.prepare('20分钟后恢复地铁，30分钟后地铁恢复',start,'zh').unsupported,['20分钟后恢复地铁','30分钟后地铁恢复']);
  assert.equal(Natural.prepare('20分钟后地铁恢复，22:20重新开站',start,'zh').text,'20分钟后地铁恢复');
});

test('accepts clock prepositions and common English aliases',()=>{
  for(const text of ['地铁于22:20恢复','在 22:20 重新开站','In 20 minutes, the station resumes normal operations','The subway reopens at 22:20']){
    assert.equal(Natural.prepare(text,start,'en').text,'20分钟后地铁恢复',text);
  }
});

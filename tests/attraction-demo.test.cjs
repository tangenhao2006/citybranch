'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const demo=require('../dist/attraction-demo.js');
const replay=require('../dist/replay.js');
const share=require('../dist/share.js');
const branch=require('../dist/branch.js');
const i18n=require('../dist/i18n.js');

test('a one-click story isolates the storm, then the shuttle dispatch',()=>{
  const story=demo.create(),[a,b,c]=story.runs;
  const {rainPlan,...bConfig}=b.config;
  const {reinforcement,...cConfig}=c.config;
  assert.deepEqual(bConfig,a.config);
  assert.deepEqual(cConfig,b.config);
  assert.deepEqual(rainPlan,[{at:3300,intensity:1}]);
  assert.deepEqual(reinforcement,{at:3180,stop:0,count:2});
  assert.equal(a.weather.at(story.stormAt),0);
  assert.equal(b.weather.at(story.stormAt),1);
  assert.equal(c.weather.at(story.stormAt),1);
  assert.deepEqual(a.frames.slice(0,story.dispatchAt),c.frames.slice(0,story.dispatchAt));
  assert.deepEqual(replay.peak(b),story.peak);
  assert.equal(a.config.start+story.peak.time,17*3600+3*60+42);
  assert.deepEqual(story.report.map(r=>r.shuttle),[11,37,18]);
  assert.deepEqual(story.report.map(({waiting,inside,departed})=>[waiting,inside,departed]),[[0,0,620],[0,0,620],[0,0,620]]);
  assert.deepEqual(c.frames[story.peak.time].queues.slice(1),b.frames[story.peak.time].queues.slice(1));
  const midday=demo.measure(story.runs,1800);
  assert.ok(midday[0].inside>0 && midday[0].waiting>0);
  assert.deepEqual(midday[0],midday[2]);
});

test('the playback reaches each milestone and clamps at the B peak',()=>{
  const story=demo.create();
  assert.equal(demo.playhead(story,-1),0);
  for(const [ms,t] of story.timings) assert.equal(demo.playhead(story,ms),t);
  assert.equal(demo.playMs,24000);
  assert.equal(demo.playhead(story,90000),story.peak.time);
  const sampled=Array.from({length:26},(_,i)=>demo.playhead(story,i*1000));
  assert.ok(sampled.every((t,i)=>!i||t>=sampled[i-1]));
});

test('the underlying scenarios share correctly and displayed commands are executable',()=>{
  const story=demo.create(),[a,b,c]=story.runs.map(r=>r.config);
  const snapshot={a,b,c,cFrom:'b',city:'toronto',view:'2d'};
  assert.deepEqual(share.decode(share.encode(snapshot)),snapshot);
  for(const lang of Object.keys(i18n.names)){
    const text=i18n.message(lang,'tourCommand',{minute:53});
    const command=text.match(/[“「«](.+?)[”」»]/u)[1];
    const result=branch.parse(command,{runs:story.runs});
    assert.deepEqual({source:result.source,at:result.at,stop:result.stop,count:result.count,rest:result.rest},
      {source:'B',...c.reinforcement,rest:''});
  }
});

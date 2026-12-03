const assert=require('node:assert/strict');
const {test}=require('node:test');
const Twin=require('../dist/twin-model.js');

test('fixed seed preserves the two groups and exact scenario replay',()=>{
  const first=Twin.run();
  assert.deepEqual(first.frames,Twin.run().frames);
  assert.deepEqual(first.stats,Twin.run({storm:{...Twin.defaults.storm,intensity:0}}).stats);
  assert.equal(first.stats.rail.boarded,1220);
  assert.equal(first.frameAt(47).time,45);
  assert.equal(first.frameAt(-10).time,0);
  assert.equal(first.frameAt(Infinity).time,first.duration);
});

test('shared station caps seats per train and tracks combined district demand',()=>{
  const result=Twin.run({storm:Twin.defaults.storm});
  let prior=0, trainsWithBacklog=0;
  for(const frame of result.frames){
    assert.equal(frame.rail.queue,frame.attraction.railQueue+frame.concert.railQueue);
    assert.equal(frame.rail.boarded,frame.attraction.boarded+frame.concert.boarded);
    assert.ok(frame.rail.boarded>=prior);
    assert.ok(frame.rail.boarded-prior<=Twin.defaults.seatsPerTrain);
    if(frame.rail.boarded-prior===Twin.defaults.seatsPerTrain&&frame.rail.queue>0)trainsWithBacklog++;
    prior=frame.rail.boarded;
  }
  assert.ok(trainsWithBacklog>0);
  assert.ok(result.stats.behavior.peakSheltered>0);
  assert.ok(result.stats.behavior.rerouted>0);
});

test('reallocation retains nine buses, with no instant transfer or abandoned riders',()=>{
  const {storm,shift}=Twin.defaults;
  const base=Twin.run({storm}), shifted=Twin.run({storm,shift});
  assert.equal(shifted.frameAt(shift.at-5).shift.selected,0);
  assert.equal(shifted.frameAt(shift.at).shift.selected,2);
  assert.equal(shifted.frameAt(shift.at).shift.completed,0);
  const last=shifted.frames.at(-1);
  assert.equal(last.shift.completed,2);
  assert.equal(last.attraction.fleet,3);
  assert.equal(last.concert.fleet,6);
  for(const f of shifted.frames){
    assert.equal(new Set(f.buses.map(b=>b.id)).size,9);
    assert.equal(f.attraction.fleet+f.concert.fleet,9);
    assert.ok(f.buses.every(b=>b.state!=='transfer'||b.riders===0));
  }
  assert.equal(shifted.stats.rail.boarded,base.stats.rail.boarded);
  assert.ok(shifted.stats.attraction.avgWait>base.stats.attraction.avgWait);
  assert.ok(shifted.stats.concert.avgWait<base.stats.concert.avgWait);
  assert.ok(shifted.stats.concert.lastBoard<base.stats.concert.lastBoard);
});

test('reversed shifts, zero shifts and no-service limits are bounded',()=>{
  const reverse={at:0,count:4,from:'concert',to:'attraction'};
  const r=Twin.run({shift:reverse});
  assert.equal(r.frames.at(-1).concert.fleet,0);
  assert.ok(r.stats.concert.unserved>0);
  assert.ok(r.duration<=9000);
  assert.deepEqual(Twin.run({shift:{...reverse,count:0}}).stats,Twin.run().stats);
  assert.throws(()=>Twin.run({shift:{...reverse,count:5}}),RangeError);
  assert.throws(()=>Twin.run({storm:{at:20,end:10}}),RangeError);
});

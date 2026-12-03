'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const Venues = require('../dist/venues.js');
const History = require('../dist/history.js');
const Engine = require('../dist/engine.js');

const first = Array(24).fill(0);
first[22] = 5;
first[23] = 2;
const second = Array(24).fill(0);
second[0] = 15;
second[1] = null;
const data = {cities:{toronto:{tz:'America/Toronto', days:{'2024-01-02':second, '2024-01-01':first}}}};
const base = {...Engine.defaults, start: 22 * 3600 + 1800};

test('history uses exact local clock and looks up the next calendar day at midnight', () => {
  const date = '2024-01-01';
  assert.deepEqual(History.days('toronto', data), [date, '2024-01-02']);
  assert.deepEqual(History.days('london', data), []);
  const weather = History.window('toronto', date, base.start, 2, data);
  assert.equal(weather.complete, true);
  assert.equal(weather.wet, true);
  assert.equal(weather.tz, 'America/Toronto');
  assert.deepEqual(weather.samples, [
    {date, hour:22, mm:5, at:0},
    {date, hour:23, mm:2, at:1800},
    {date:'2024-01-02', hour:0, mm:15, at:5400}
  ]);
  const cfg = History.configFromWeather({...base, rainPlan:[{at:120, intensity:.9}]}, 'toronto', date, 2, weather);
  assert.equal(cfg.rain, true);
  assert.equal(cfg.rainIntensity, .5);
  assert.deepEqual(cfg.rainPlan, [{at:1800, intensity:.2}, {at:5400, intensity:1}]);
});

test('end boundary is exclusive; missing or invalid readings are never inferred as dry', () => {
  const date = '2024-01-02';
  const dry = History.window('toronto', date, 2 * 3600, 2, data);
  assert.equal(dry.wet, false);
  assert.equal(dry.samples.length, 2);
  const missing = History.window('toronto', date, 0, 2, data);
  assert.equal(missing.complete, false);
  assert.equal(missing.wet, null);
  assert.equal(History.configFromWeather({...base, start:0}, 'toronto', date, 2, missing), null);
  assert.equal(History.compareDay({city:'toronto',date,base:{...base,start:0},data}), null);
  assert.equal(History.window('toronto', '2024-02-30', 0, 2, data), null);
  assert.equal(History.window('toronto', date, 0, 3, data), null);
});

test('paired runs match fixed demand and only B receives the additional fleet', () => {
  const input = {city:'toronto', date:'2024-01-01', base, add:[1,0,2], data};
  const day = History.compareDay({...input, summaryOnly:false});
  const batch = History.compareDay(input);
  assert.deepEqual(day.a, batch.a);
  assert.deepEqual(day.b, batch.b);
  assert.deepEqual(batch, History.compareDay(input));
  assert.deepEqual(day.runA.config.fleet, [3,1,1]);
  assert.deepEqual(day.runB.config.fleet, [4,1,3]);
  assert.deepEqual(day.runA.agents.map(p=>[p.id,p.start,p.arrival,p.stop]),
    day.runB.agents.map(p=>[p.id,p.start,p.arrival,p.stop]));
  for (const [summary, run] of [[day.a,day.runA],[day.b,day.runB]]) {
    assert.equal(summary.peakTotal, Math.max(...run.frames.map(frame=>frame.queues.reduce((a,b)=>a+b,0))));
    assert.equal(summary.served, run.frames.at(-1).boarded + run.frames.at(-1).metro);
  }
  assert.throws(()=>History.compareDay({...input, add:[-1,0,2]}), RangeError);
});

test('one-hour weather replay clips stats at its selected horizon', () => {
  const result = History.compareDay({city:'toronto',date:'2024-01-01',base:{...base,
    capacity:5, people:2400, fleet:[1,1,1]},add:[0,0,0],hours:1,summaryOnly:false,data});
  assert.equal(result.horizon,3600);
  assert.equal(result.runA.duration,3600);
  const frame = result.runA.frames.at(-1);
  assert.equal(result.a.served,frame.boarded+frame.metro);
  assert.ok(result.a.remaining>0);
  assert.equal(result.a.lastBoard,null);
  assert.deepEqual(result.a,result.b);
});

test('aggregate separates weather skips, unfinished pairs, clearance and coverage', () => {
  const a = {served:100,remaining:0,lastBoard:200,peakTotal:30};
  const compare = b => ({a,b:{...a,...b}});
  const agg = History.aggregate([
    compare({lastBoard:160,peakTotal:35}),
    compare({lastBoard:212,peakTotal:20}),
    compare({}),
    compare({served:90,remaining:10,lastBoard:null,peakTotal:10}),
    {a:{served:90,remaining:10,lastBoard:null,peakTotal:41},b:a},
    null
  ]);
  assert.deepEqual(agg,{
    sampleSize:5,complete:3,incomplete:2,missing:1,wins:2,ties:1,losses:2,
    moreServed:1,lessServed:1,clearancePairs:3,median:0,worst:-12,medianPeak:10,worstPeak:-5
  });
  assert.equal(History.aggregate([null]).median,null);
});


test('classic scripts access the browser global and lazy weather data', () => {
  const context = vm.createContext({CityEngine: Engine, CityVenues: Venues});
  vm.runInContext(fs.readFileSync(require.resolve('../dist/history.js'), 'utf8'), context);
  context.CityWeatherData = data;
  assert.equal(vm.runInContext('CityHistory.days("toronto").length', context), 2);
});

test('history does not infer a transit closure or overwrite user-set service', () => {
  const date = '2024-01-01';
  const weather = History.window('toronto', date, base.start, 2, data);
  const open = History.configFromWeather({...base, metro:true}, 'toronto', date, 2, weather);
  const closed = History.configFromWeather({...base, metro:false, railReopensAt:900}, 'toronto', date, 2, weather);
  assert.equal(open.metro,true);
  assert.equal(open.railReopensAt,undefined);
  assert.equal(closed.metro,false);
  assert.equal(closed.railReopensAt,900);
});

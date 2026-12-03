'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const Replay = require('../dist/replay.js');
const Engine = require('../dist/engine.js');
const {all} = require('../dist/venues.js');

function runWithQueues(queues, buses = []) {
  return {frames: queues.map(queue => ({queues: queue})), buses};
}

test('global peak is earliest and busiest-stop ties use stop order', () => {
  const run = runWithQueues(
    [[0, 0, 0], [2, 2, 1], [1, 1, 3], [3, 0, 0]],
    [{stop: 0, trips: [{arrive: 1}, {arrive: 3}]}]
  );
  assert.deepEqual(Replay.peak(run), {time: 1, total: 5, stop: 0, queue: 2, next: 3});
  assert.deepEqual(Replay.snapshot(run, 2), {time: 2, total: 5, stop: 2, queue: 3, next: null});
});

test('snapshot clamps elapsed time and does not replay a bus after its arrival', () => {
  const run = runWithQueues(
    [[0, 0, 0], [4, 7, 4]],
    [{stop: 1, trips: [{arrive: 1}, {arrive: 3}]}]
  );
  assert.deepEqual(Replay.snapshot(run, -10), {time: 0, total: 0, stop: null, queue: 0, next: null});
  assert.deepEqual(Replay.snapshot(run, 1), {time: 1, total: 15, stop: 1, queue: 7, next: 3});
  assert.deepEqual(Replay.snapshot(run, 100), {time: 1, total: 15, stop: 1, queue: 7, next: null});
});

test('empty and summary-only simulations are safe', () => {
  const empty = {time: 0, total: 0, stop: null, queue: 0, next: null};
  assert.deepEqual(Replay.peak(runWithQueues([[0, 0, 0], [0, 0, 0]])), empty);
  assert.deepEqual(Replay.snapshot({frames: null}, 10), empty);
  assert.equal(Replay.bottleneck({lastBoard: null}), null);
});

test('bottleneck ignores rail and uses stop order for simultaneous final boardings', () => {
  const run = {lastBoard: 8, remaining: 0, agents: [
    {stop: 0, boarded: 7}, {stop: 3, boarded: 8},
    {stop: 2, boarded: 8}, {stop: 1, boarded: 8}
  ]};
  assert.deepEqual(Replay.bottleneck(run), {time: 8, stop: 1});
  assert.equal(Replay.bottleneck({...run, remaining: 1}), null);
  assert.equal(Replay.bottleneck({...run, agents: [{stop: 3, boarded: 8}]}), null);
});

test('engine replay reproduces each run’s peak and can inspect both at the same elapsed second', () => {
  const site = all.toronto;
  const config = {...Engine.defaults, people: 600};
  const population = Engine.population(config.people, site, config);
  const a = Engine.simulate(config, population, site);
  const b = Engine.simulate({...config, fleet: [3, 2, 2]}, population, site);

  for (const run of [a, b]) {
    const peak = Replay.peak(run);
    assert.equal(peak.total, run.peakTotal);
    const queues = run.frames[peak.time].queues;
    assert.equal(peak.queue, Math.max(...queues));
    assert.equal(peak.next, Engine.nextBus(run, peak.stop, peak.time + 1));
    assert.deepEqual(Replay.snapshot(run, peak.time), peak);
    const bottleneck = Replay.bottleneck(run);
    assert.equal(bottleneck.time, run.lastBoard);
    assert.ok(run.agents.some(agent => agent.stop === bottleneck.stop && agent.boarded === bottleneck.time));
  }

  const pivot = Replay.peak(a).time;
  const other = Replay.snapshot(b, pivot);
  const clamped = Math.min(pivot, b.duration);
  assert.equal(other.time, clamped);
  assert.equal(other.total, b.frames[clamped].queues.reduce((sum, queue) => sum + queue, 0));
});


test('browser script makes the API available to classic app scripts', () => {
  const context = vm.createContext({CityEngine: Engine});
  vm.runInContext(fs.readFileSync(require.resolve('../dist/replay.js'), 'utf8'), context);
  assert.equal(vm.runInContext('typeof CityReplay.snapshot', context), 'function');
});

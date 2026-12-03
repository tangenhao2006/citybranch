'use strict';

(function () {
  const engine = typeof module === 'undefined' ? CityEngine : require('./engine.js');
  const empty = () => ({time: 0, total: 0, stop: null, queue: 0, next: null});

  function snapshot(run, time) {
    if (!run?.frames?.length) return empty();

    const end = run.frames.length - 1;
    const elapsed = Number.isFinite(time) ? Math.max(0, Math.floor(time)) : time === Infinity ? Infinity : 0;
    const frameTime = Math.min(end, elapsed);
    const queues = run.frames[frameTime].queues;
    let total = 0, stop = null, queue = 0;
    for (const [index, size] of queues.entries()) {
      total += size;
      if (size > queue) {
        stop = index;
        queue = size;
      }
    }

    // Frames are post-boarding: arrivals in this second have already been served.
    const next = stop === null || time > end ? null : engine.nextBus(run, stop, frameTime + 1);
    return {time: frameTime, total, stop, queue, next};
  }

  function peak(run) {
    if (!run?.frames?.length) return empty();
    let time = 0, highest = -1;
    for (const [second, {queues}] of run.frames.entries()) {
      const total = queues.reduce((sum, size) => sum + size, 0);
      if (total > highest) {
        highest = total;
        time = second;
      }
    }
    return snapshot(run, time);
  }

  function bottleneck(run) {
    if (!Number.isFinite(run?.lastBoard) || run.remaining > 0) return null;
    let stop = null;
    for (const agent of run.agents ?? []) {
      const shuttle = Number.isInteger(agent.stop) && agent.stop >= 0 && agent.stop < engine.stations.length;
      if (shuttle && agent.boarded === run.lastBoard && (stop === null || agent.stop < stop)) stop = agent.stop;
    }
    return stop === null ? null : {time: run.lastBoard, stop};
  }

  const replay = {snapshot, peak, bottleneck};
  if (typeof module !== 'undefined') module.exports = replay;
  else globalThis.CityReplay = replay;
})();

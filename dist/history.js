'use strict';

(function () {
  const node = typeof module !== 'undefined';
  const engine = node ? require('./engine.js') : CityEngine;
  const venues = node ? require('./venues.js') : CityVenues;
  const defaultData = () => node ? require('./weather-data.js') : CityWeatherData;
  const hourSeconds = 3600;
  const maxRain = 10;
  const intensity = mm => Math.min(1, Math.max(0, mm / maxRain));

  function days(city, data = defaultData()) {
    return Object.keys(data.cities[city]?.days ?? {}).sort();
  }

  function window(city, date, startSeconds, hours = 2, data = defaultData()) {
    if (!Number.isInteger(startSeconds) || startSeconds < 0 || startSeconds >= 86400 ||
        (hours !== 1 && hours !== 2) || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
    const midnight = Date.parse(date + 'T00:00:00Z');
    if (!Number.isFinite(midnight) || new Date(midnight).toISOString().slice(0, 10) !== date) return null;
    const record = data.cities[city];
    const samples = [];
    for (let tick = Math.floor(startSeconds / hourSeconds) * hourSeconds;
        tick < startSeconds + hours * hourSeconds; tick += hourSeconds) {
      const localDate = new Date(midnight + Math.floor(tick / 86400) * 86400000).toISOString().slice(0, 10);
      const hour = Math.floor(tick / hourSeconds) % 24;
      const value = record?.days[localDate]?.[hour];
      const mm = Number.isFinite(value) && value >= 0 ? value : null;
      samples.push({date: localDate, hour, mm, at: Math.max(0, tick - startSeconds)});
    }
    const complete = samples.every(sample => sample.mm !== null);
    return {city, date, startSeconds, hours, samples, complete,
      wet: complete ? samples.some(sample => sample.mm > 0) : null, tz: record?.tz ?? null};
  }

  function configFromWeather(base, city, date, hours = 2, weather = window(city, date, base.start, hours)) {
    if (!weather?.complete) return null;
    const rainIntensity = intensity(weather.samples[0].mm);
    const rainPlan = [];
    let previous = rainIntensity;
    for (const {mm, at} of weather.samples.slice(1)) {
      const level = intensity(mm);
      if (level !== previous) rainPlan.push({at, intensity: level});
      previous = level;
    }
    return {...base, fleet: [...base.fleet], rain: rainIntensity > 0, rainIntensity, rainPlan};
  }

  // Compute performance at the selected cutoff, including only passengers
  // served by then. Reconstruct queue changes without needing engine frames.
  function summarize(run, horizon) {
    const queueChanges = new Int32Array(horizon + 1);
    let served = 0, shuttleServed = 0, metroServed = 0, lastBoard = null, maxWait = 0;
    for (const person of run.agents) {
      const boarded = person.boarded !== null && person.boarded <= horizon;
      if (boarded) served++;
      if (person.stop >= engine.stations.length) {
        if (boarded) metroServed++;
        continue;
      }
      if (person.arrival > horizon) continue;
      queueChanges[person.arrival]++;
      if (boarded) {
        shuttleServed++;
        queueChanges[person.boarded]--;
        lastBoard = Math.max(lastBoard ?? 0, person.boarded);
        maxWait = Math.max(maxWait, person.boarded - person.arrival);
      }
    }
    let peakTotal = 0, queue = 0;
    for (const change of queueChanges) {
      queue += change;
      peakTotal = Math.max(peakTotal, queue);
    }
    const remaining = run.agents.length - served;
    return {served, shuttleServed, metroServed, remaining,
      lastBoard: shuttleServed === run.shuttleDemand ? lastBoard : null,
      peakTotal, maxWait};
  }

  function compareDay({city, date, base, add = [0, 0, 0], hours = 2, summaryOnly = true, data = defaultData()}) {
    const weather = window(city, date, base.start, hours, data);
    if (!weather?.complete) return null;
    const site = venues.all[city];
    if (!site) throw new RangeError('Unknown historical replay city');
    if (!Array.isArray(add) || add.length !== 3 || add.some(n => !Number.isInteger(n) || n < 0)) {
      throw new RangeError('Invalid additional fleet');
    }
    const configA = engine.validate(configFromWeather(base, city, date, hours, weather));
    const configB = engine.validate({...configA, fleet: configA.fleet.map((count, i) => count + add[i])});
    const people = engine.population(configA.people, site, configA);
    const rawA = engine.simulate(configA, people, site, {summaryOnly});
    const rawB = engine.simulate(configB, people, site, {summaryOnly});
    const horizon = hours * hourSeconds;
    const a = summarize(rawA, horizon), b = summarize(rawB, horizon);
    const result = {date, weather, horizon, a, b};
    if (!summaryOnly) {
      // Animation consumers should only show the period covered by the
      // archive, even though the underlying engine can run for two hours.
      const clip = (run, summary) => ({...run, duration: Math.min(run.duration, horizon),
        frames: run.frames.slice(0, horizon + 1), peakTotal: summary.peakTotal,
        lastBoard: summary.lastBoard, maxWait: summary.maxWait, remaining: summary.remaining,
        metroTotal: summary.metroServed});
      result.runA = clip(rawA, a);
      result.runB = clip(rawB, b);
    }
    return result;
  }

  function aggregate(results) {
    let wins = 0, ties = 0, losses = 0, moreServed = 0, lessServed = 0, incomplete = 0, missing = 0;
    const improvements = [], peakImprovements = [];
    for (const result of results) {
      if (!result) {
        missing++;
        continue;
      }
      const {a, b} = result;
      const coverage = b.served - a.served;
      if (coverage > 0) moreServed++;
      if (coverage < 0) lessServed++;
      if (a.remaining || b.remaining) incomplete++;
      const comparable = !a.remaining && !b.remaining && a.lastBoard !== null && b.lastBoard !== null;
      const clearance = comparable ? a.lastBoard - b.lastBoard : 0;
      if (comparable) improvements.push(clearance);
      const peak = a.peakTotal - b.peakTotal;
      peakImprovements.push(peak);
      const change = coverage || clearance || peak;
      if (change > 0) wins++;
      else if (change < 0) losses++;
      else ties++;
    }
    const stats = values => {
      values.sort((a, b) => a - b);
      const mid = Math.floor(values.length / 2);
      return {median: !values.length ? null : values.length % 2 ? values[mid] : (values[mid - 1] + values[mid]) / 2,
        worst: values[0] ?? null};
    };
    const sampleSize = wins + ties + losses;
    const peakStats = stats(peakImprovements);
    return {sampleSize, complete: sampleSize - incomplete, incomplete, missing,
      wins, ties, losses, moreServed, lessServed, clearancePairs: improvements.length, ...stats(improvements),
      medianPeak: peakStats.median, worstPeak: peakStats.worst};
  }

  const history = {days, window, intensity, configFromWeather, compareDay, aggregate};
  if (node) module.exports = history;
  else globalThis.CityHistory = history;
})();

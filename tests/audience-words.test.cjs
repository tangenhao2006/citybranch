const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const W=require('../dist/audience-words.js');
const I=require('../dist/i18n.js');
const V=require('../dist/future-venues.js');

// Planner words that mean nothing to someone leaving a match. None may appear in the
// attendee vocabulary, in any language.
const jargon={
  en:/\b(baseline|branch|fork|scenario|evacuat|clearance|constrained|flexible|headway|dispatch|GTFS|feed|case|sensitivity|horizon)/i,
  zh:/基线|基准|分支|分叉|疏散|清空|受限|宽松|情景|情形|调度|班距|发车间隔|数据源|覆盖率|敏感性/,
  fr:/\b(référence|branche|scénario|évacuation|contraint|souple|intervalle|régulation|flux|sensibilité)/i,
  es:/\b(referencia|rama|escenario|evacuaci|desalojo|restringido|flexible|intervalo|despacho|sensibilidad)/i,
  ru:/(базов|ветк|сценари|эвакуац|ограниченн|свободн|интервал|диспетчер|чувствительн)/i,
  ar:/(خط الأساس|فرع|سيناريو|إخلاء|مقيّد|مرنة|فاصل زمني|إرسال|حساسية)/,
};

test('every attendee phrase exists in all six languages, with the same placeholders',()=>{
  assert.deepEqual(W.languages,Object.keys(I.names));
  for(const [key,row] of Object.entries(W.words)){
    assert.equal(row.length,6,key);
    const slots=text=>[...text.matchAll(/\{(\w+)\}/g)].map(m=>m[1]).sort();
    for(const [i,text] of row.entries()){
      assert.ok(text.trim(),key+' '+W.languages[i]);
      assert.deepEqual(slots(text),slots(row[0]),key+' '+W.languages[i]);
    }
    // Proper names and words spelled the same in French or Spanish ("Date", "min").
    if(!['modeTrain','modeStreetcar','placeField','placeUnion','fieldDate','minutesRange','legRide','towardPlace','arrivePlace','busN'].includes(key))
      for(let i=1;i<6;i++)assert.notEqual(row[i],row[0],key+' '+W.languages[i]+' is translated');
  }
});

test('no planner jargon in the attendee vocabulary',()=>{
  for(const [key,row] of Object.entries(W.words))
    for(const [i,text] of row.entries())
      assert.doesNotMatch(text,jargon[W.languages[i]],key+' '+W.languages[i]+': '+text);
});

test('phrases fill in their values and fall back to English for an unknown language',()=>{
  assert.equal(W.say('waitTradeoff','zh',{wait:15,saved:22,later:6}),'多等 15 分钟：少排 22 分钟，晚到 6 分钟');
  assert.equal(W.say('lineNow','en',{n:25}),'Leaving now: about 25 min in line');
  assert.equal(W.say('leaveNow','xx'),'Leave now');
  assert.throws(()=>W.say('nope','en'));
});

test('each data status gets one plain line',()=>{
  const line=(kind,source,language='en')=>W.sourceLine(kind,source,language);
  assert.equal(line('rail',{status:'ok'}),'Official timetable');
  assert.equal(line('rail',{status:'regular'},'zh'),'官方时刻表');
  assert.equal(line('rail',{status:'outside'},'zh'),'这一天的时刻表还没公布');
  assert.equal(line('rail',{status:'ok',suspended:true}),null,'a closure is a warning, not a source line');
  // A missing GO timetable becomes the 30-minute estimate the planner page already uses.
  const estimated=V.torontoRail({status:'unavailable'},1320,240);
  assert.equal(line('rail',estimated,'zh'),'大约每 30 分钟一班（估计）');
  assert.equal(line('weather',{status:'outside'},'en'),'Too far ahead for a forecast: typical weather for the season');
  assert.equal(line('roads',{status:'ok'},'fr'),'Fermetures de routes vérifiées');
  assert.equal(line('roads',{status:'unavailable'},'es'),'Sin datos en vivo ahora: valores habituales');
});

test('GLOSSARY.md maps the planner terms to the attendee words',()=>{
  const glossary=fs.readFileSync(path.join(__dirname,'../GLOSSARY.md'),'utf8');
  const section=glossary.slice(glossary.indexOf('## Attendee words'));
  assert.ok(section.length>100,'section exists');
  for(const key of ['lineNow','waitTradeoff','arriveBetween','timetableNotYet','everyFewMinutes','forecastNotYet'])
    assert.match(section,new RegExp('`'+key+'`'),key);
});

const assert=require('node:assert/strict');
const {test}=require('node:test');
const transit=require('../dist/history-transit.js');

test('licensed TTC source has actual local timestamped observations, never modeled station closure',()=>{
  const selected=transit.select('toronto','2024-07-15','16:00',120);
  assert.deepEqual(selected.map(r=>[r.time,r.station,r.duration]),[
    ['16:03','DUFFERIN STATION',3],['16:54','ST GEORGE BD STATION',5],
    ['17:17','WILSON STATION',10],['17:30','YORKDALE STATION',14],['17:34','SHEPPARD WEST STATION',18],
  ]);
  assert.ok(selected.every(r=>r.effect==='context'&&r.operator==='TTC'&&r.durationKind==='reported-delay'));
  assert.equal(transit.select('toronto','2024-07-16','16:10',20).length,0,
    'a 340-minute logged delay does not prove a 340-minute operating closure');
  assert.deepEqual(transit.select('tokyo','2024-07-15','16:00',120),[]);
});

test('Exhibition GO planned advisory keeps operator and date-only precision',()=>{
  const r=transit.select('toronto','2026-03-21','16:00',60)[0];
  assert.equal(r.station,'Exhibition GO');
  assert.equal(r.precision,'day');
  assert.equal(r.time,null);
  assert.equal(r.duration,null);
  assert.equal(r.effect,'station-service-suspension');
  assert.equal(r.planned,true);
});

test('local CSV accepts all nine exact cities and keeps imported rows contextual',()=>{
  const csv='\uFEFF'+transit.csvTemplate+transit.cities.map(city=>
    city+',2024-02-29,23:59,"Station, ""Main""",7,https://example.org/notice,"Service notice\nnot observed"').join('\r\n');
  const rows=transit.parseCSV(csv);
  assert.equal(rows.length,9);
  for(const r of rows){
    assert.equal(r.station,'Station, "Main"');
    assert.equal(r.verification,'imported');
    assert.equal(r.effect,'context');
    assert.equal(transit.select(r.city,r.date,23*3600+59*60,1,rows).length,1);
  }
  assert.deepEqual(transit.parseCSV(transit.csvTemplate),[]);
});

test('timestamp import lets a matching window roll over midnight and merge duplicates',()=>{
  const rows=transit.parseCSV('city,timestamp,station,duration,source\nparis,2024-06-25T00:10:30,Station,20,https://example.org');
  assert.equal(transit.select('paris','2024-06-24','23:30',60,[...rows,...rows]).length,1);
  assert.equal(transit.select('paris','2024-06-24','23:30',40.5,rows).length,0,'right edge exclusive');
});

test('invalid CSV is rejected without partially importing or accepting executable links',()=>{
  const valid='toronto,2024-01-01,08:20,Station,5,https://example.org,Notice';
  for(const row of [
    valid.replace('toronto','Toronto'),valid.replace('08:20','24:20'),
    valid.replace('2024-01-01','2024-02-30'),valid.replace(',5,',',-5,'),
    valid.replace('https://example.org','javascript:alert(1)'),valid.replace('Station','"Station'),
  ])assert.throws(()=>transit.parseCSV(transit.csvTemplate+valid+'\n'+row),{code:'transitCsvInvalid',row:3});
  assert.throws(()=>transit.parseCSV(transit.csvTemplate+valid+',official'),{code:'transitCsvInvalid'});
});

'use strict';
// Planned works on the event day in Future events (dist/future-works.js).
const test=require('node:test');
const assert=require('node:assert/strict');
const W=require('../dist/future-works.js');

const ZONE='Europe/London';
const from=W.epoch('2026-12-12',19*60,ZONE), to=from+240*60000;
const tflLine=(id,severity,reason,period=[from-3600000,to+3600000])=>({id,name:id,lineStatuses:[{statusSeverity:severity,
  statusSeverityDescription:'Planned Closure',reason,validityPeriods:[{fromDate:new Date(period[0]).toISOString(),toDate:new Date(period[1]).toISOString()}]}]});

test('local event time becomes the right instant, across the date line and in summer time',()=>{
  assert.equal(new Date(W.epoch('2026-12-12',19*60,'Europe/London')).toISOString(),'2026-12-12T19:00:00.000Z');
  assert.equal(new Date(W.epoch('2026-07-04',22*60,'America/New_York')).toISOString(),'2026-07-05T02:00:00.000Z');
  assert.equal(new Date(W.epoch('2026-07-04',1440+30,'America/Los_Angeles')).toISOString(),'2026-07-05T07:30:00.000Z');
});

test('a Jubilee closure through Wembley Park drops only Jubilee trains',()=>{
  const works=W.read('london',[tflLine('jubilee',5,'No service between Stanmore and Finchley Road due to planned engineering work.'),
    tflLine('metropolitan',10,'')],from,to);
  assert.deepEqual(works.closed,['jubilee']);
  assert.equal(works.all,false);
  const rail={status:'regular',departures:[{minute:1150,direction:'east',line:'jubilee'},{minute:1152,direction:'east',line:'metropolitan'}]};
  const applied=W.apply(rail,works);
  assert.ok(applied.worksLineClosed);
  assert.deepEqual(applied.departures.map(train=>train.line),['metropolitan']);
  assert.ok(!applied.suspended);
});

test('both Wembley Park lines closed takes the station out of every plan',()=>{
  const works=W.read('london',[tflLine('jubilee',5,'No service between Stanmore and Finchley Road.'),
    tflLine('metropolitan',5,'No service between Harrow-on-the-Hill and Baker Street.')],from,to);
  assert.equal(works.all,true);
  const applied=W.apply({status:'regular',departures:[{minute:1150,line:'jubilee'}]},works);
  assert.ok(applied.suspended&&applied.worksClosed);
});

test('works outside the event window, or beyond the station away from London, change nothing',()=>{
  const later=W.read('london',[tflLine('jubilee',5,'No service between Stanmore and Finchley Road.',[to+3600000,to+7200000])],from,to);
  assert.equal(later.items.length,0);
  const outward=W.read('london',[tflLine('metropolitan',5,'No service between Harrow-on-the-Hill and Amersham.')],from,to);
  assert.equal(outward.items.length,0);
});

test('old windows without a line on each train keep all trains and say so',()=>{
  const works=W.read('london',[tflLine('jubilee',5,'No service between Stanmore and Finchley Road.')],from,to);
  const applied=W.apply({status:'regular',departures:[{minute:1150,direction:'east'}]},works);
  assert.ok(applied.worksLineUnknown);
  assert.equal(applied.departures.length,1);
});

test('MTA planned suspension of the 7 at Mets–Willets Point closes the station; a delay only warns',()=>{
  const ny=W.epoch('2026-12-12',22*60,'America/New_York');
  const alert=(type,stop)=>({entity:[{alert:{active_period:[{start:ny/1000-3600,end:ny/1000+6*3600}],
    informed_entity:[{route_id:'7',...(stop?{stop_id:stop}:{})}],header_text:{translation:[{language:'en',text:'No 7 trains between 34 St-Hudson Yards and Flushing-Main St'}]},
    'transit_realtime.mercury_alert':{alert_type:type}}}]});
  const shut=W.read('newyork',alert('Planned - Suspended'),ny,ny+240*60000);
  assert.equal(shut.all,true);
  const slow=W.read('newyork',alert('Delays'),ny,ny+240*60000);
  assert.equal(slow.closed.length,0);
  assert.equal(slow.items.length,1);
  assert.equal(W.apply({status:'ok',departures:[{minute:1330}]},slow).suspended,undefined);
});

test('load reads TfL for the event window, and reports a failure or a city with no feed',async()=>{
  let asked='';
  const fetcher=async url=>{asked=url;return {ok:true,json:async()=>[tflLine('jubilee',5,'No service between Stanmore and Finchley Road.')]};};
  const works=await W.load('london',{date:'2026-12-12',start:19*60,horizon:240,zone:ZONE,fetcher});
  assert.match(asked,/Line\/jubilee,metropolitan\/Status\/2026-12-12T19:00:00Z\/to\/2026-12-12T23:00:00Z$/);
  assert.deepEqual(works.closed,['jubilee']);
  const failed=await W.load('newyork',{date:'2026-12-12',start:19*60,horizon:240,zone:'America/New_York',fetcher:async()=>({ok:false,status:503})});
  assert.equal(failed.status,'failed');
  const off=await W.load('paris',{date:'2026-12-12',start:19*60,horizon:240,zone:'Europe/Paris',fetcher:async()=>({ok:true,json:async()=>({status:'off'})})});
  assert.equal(off.status,'failed');
  assert.equal((await W.load('tokyo',{date:'2026-12-12',start:0,horizon:240,zone:'Asia/Tokyo'})).status,'nofeed');
  assert.equal(W.apply({status:'ok',departures:[]},failed).suspended,undefined);
});

test('every works message exists in all six languages',()=>{
  const fs=require('node:fs');
  const words=new Function(fs.readFileSync(require.resolve('../dist/future-words.js'),'utf8')+';return CityFutureWords;')().words;
  for(const key of ['worksClosed','worksLineClosed','worksLineUnknown','worksWarn','worksFailed','worksNone','worksNoFeed','worksTag','worksTagClosed'])
    assert.equal(words[key]?.length,6,key);
});

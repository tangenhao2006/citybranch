const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const T=require('../dist/trip.js');
const R=require('../dist/trip-route.js');
const W=require('../dist/audience-words.js');
const M=require('../dist/trip-map-data.js');

const END=22*60;
// A GO timetable like the Lakeshore West evening one: eastbound at :06 and :36, westbound at :25 and :55.
function timetable(start=END,hours=4){
  const departures=[];
  for(let hour=0;hour<hours;hour++){
    const base=start+hour*60;
    departures.push({minute:base+6,direction:'east'},{minute:base+25,direction:'west'},
      {minute:base+36,direction:'east'},{minute:base+55,direction:'west'});
  }
  return {status:'ok',departures};
}
const windowOf=(extra={})=>({start:END,horizon:240,rail:timetable(),roads:{status:'ok',items:[]},
  weather:{status:'ok',kind:'dry'},generated:'2026-12-12T20:00:00Z',...extra});
const plan=(extra={},input={})=>T.plan({date:'2026-12-12',end:END,window:windowOf(extra),...input});

test('the first screen gets a main choice, a leave time, an arrival range and up to two backups',()=>{
  const result=plan();
  assert.ok(result.primary);
  assert.ok(result.primary.available);
  assert.ok(result.primary.leave>=END);
  assert.ok(result.primary.arrive[0]<=result.primary.arrive[1]);
  assert.ok(result.primary.arrive[0]>result.primary.leave);
  assert.ok(result.backups.length>=1&&result.backups.length<=2);
  assert.ok(!result.backups.some(choice=>choice.id===result.primary.id));
  for(const choice of result.options.filter(option=>option.available)){
    assert.ok(choice.line[0]>=0&&choice.line[0]<=choice.line[1],choice.id);
    assert.ok(choice.ride[0]<=choice.ride[1],choice.id);
  }
  assert.ok(result.compare);
  assert.equal(result.compare.wait,15);
  assert.ok(result.compare.saved>=0&&result.compare.later>=0);
});

test('driving is offered only to people who came by car',()=>{
  assert.ok(!plan().options.some(choice=>choice.id==='drive'));
  assert.ok(plan({}, {drove:true}).options.some(choice=>choice.id==='drive'&&choice.available));
});

test('a GO closure greys out GO and puts another way first',()=>{
  const result=plan({rail:{status:'ok',suspended:true,departures:[]}});
  const go=result.options.find(choice=>choice.id==='go');
  assert.equal(go.available,false);
  assert.equal(go.reason,'noService');
  assert.notEqual(result.primary.id,'go');
  assert.deepEqual(result.alerts.find(alert=>alert.kind==='noService'),{kind:'noService',mode:'go',replaced:result.primary.id});
  // GO riders move to the streetcars, so the streetcar line is no shorter than on a normal day.
  const normal=plan().options.find(choice=>choice.id==='streetcar509');
  const closed=result.options.find(choice=>choice.id==='streetcar509');
  assert.ok(closed.byOffset[0].line[1]>=normal.byOffset[0].line[1]);
});

test('a missing GO timetable becomes the usual every-30-minutes pattern until about 1:00, marked as an estimate',()=>{
  const rail=T.railFor({status:'unavailable'},END,END+240);
  assert.equal(rail.status,'estimated');
  const east=rail.departures.filter(train=>train.direction==='east').map(train=>train.minute);
  assert.deepEqual(east,[1320,1350,1380,1410,1440,1470,1500]);
  assert.equal(plan({rail:{status:'outside'}}).rail.estimate,true);
  // With no data at all (offline), the page still answers.
  const offline=T.plan({date:'2026-12-12',end:END,window:null});
  assert.ok(offline.primary);
  assert.equal(offline.rail.estimate,true);
});

test('a rider who would only make the last train gets a warning',()=>{
  const rail={status:'ok',departures:[{minute:END+25,direction:'east'}]};
  const result=plan({rail},{crowd:'small'});
  assert.equal(result.last.go,END+25);
  assert.equal(result.primary.id,'go');
  assert.deepEqual(result.alerts,[{kind:'lastService',mode:'go',time:END+25,estimate:false}]);
  // With trains all evening, the last one is out of reach of the question and not flagged.
  assert.ok(!plan().alerts.some(alert=>alert.kind==='lastService'&&alert.mode==='go'));
});

test('when nobody can board before the last train, GO is not suggested',()=>{
  const rail={status:'ok',departures:[{minute:END+2,direction:'east'}]};
  const go=plan({rail}).options.find(choice=>choice.id==='go');
  assert.equal(go.available,false);
  assert.equal(go.reason,'missed');
});

test('a closed road on the way slows the car trips and is named',()=>{
  const roads={status:'ok',items:[{name:'Lake Shore Blvd W',closed:true},{name:'King St W',closed:false}]};
  const before=plan().options.find(choice=>choice.id==='rideshare');
  const after=plan({roads}).options.find(choice=>choice.id==='rideshare');
  assert.deepEqual(after.closedRoads,['Lake Shore Blvd W']);
  assert.equal(after.ride[0],before.ride[0]+10);
  assert.ok(plan({roads}).alerts.some(alert=>alert.kind==='roadClosed'&&alert.mode==='rideshare'));
  assert.deepEqual(T.closedRoads(R.modes.streetcar511,roads),[],'only closed roads count');
});

test('a service notice turns a way off between its dates',()=>{
  const route={...R,notices:[{modes:['streetcar509'],from:'2026-12-10',to:'2026-12-14',text:['509 replaced by buses']}]};
  const on=T.plan({date:'2026-12-12',end:END,window:windowOf(),route});
  const off=T.plan({date:'2026-12-20',end:END,window:windowOf(),route});
  assert.equal(on.options.find(choice=>choice.id==='streetcar509').reason,'notice');
  assert.ok(on.alerts.some(alert=>alert.kind==='notice'));
  assert.equal(off.options.find(choice=>choice.id==='streetcar509').available,true);
});

test('snow makes walking slower',()=>{
  const dry=plan().options.find(choice=>choice.id==='walk');
  const snow=plan({weather:{status:'ok',kind:'snow'}}).options.find(choice=>choice.id==='walk');
  assert.ok(snow.arrive[1]>dry.arrive[1]+10);
  // A forecast that does not cover the evening is not used.
  assert.equal(plan({weather:{status:'outside',kind:'snow'}}).weather,'dry');
});

test('a smaller crowd never means a longer line',()=>{
  for(const id of ['go','streetcar509','rideshare']){
    const full=plan().options.find(choice=>choice.id===id).byOffset[0];
    const small=plan({}, {crowd:'small'}).options.find(choice=>choice.id===id).byOffset[0];
    if(full&&small)assert.ok(small.line[1]<=full.line[1],id);
  }
});

test('first in line boards the next service with room; later riders wait their turn',()=>{
  const ready=[5,0,0,0,0,0];
  const served=[0,0,3,0,2,0];
  const capacity=[0,0,3,0,3,0];
  assert.equal(T.boardAt(ready,served,capacity,0,0),4,'six riders, three seats every other minute');
  assert.equal(T.boardAt([0,0,0,0],[0,0,0,0],[0,2,0,2],0,0),1);
  assert.equal(T.boardAt([9,0],[0,0],[0,3],0,0),null,'no room before the end');
});

test('clock and window helpers',()=>{
  assert.equal(T.clock(1500),'01:00');
  assert.equal(T.parseClock('22:05'),1325);
  assert.equal(T.parseClock('late'),null);
  assert.equal(T.windowStart(1327),1320);
  assert.equal(T.windowStart(100),360);
});

test('the attendee page loads only its own small scripts, and every word it names exists',()=>{
  const html=fs.readFileSync(path.join(__dirname,'../dist/trip.html'),'utf8');
  const scripts=[...html.matchAll(/src="\.\/([\w.-]+\.js)/g)].map(match=>match[1]);
  assert.deepEqual(scripts,['data-source.js','audience-words.js','future-toronto.js','trip-route.js','trip-venues-world.js','trip-venues-china.js','trip-venues-more.js','trip-venues.js','trip-map-data.js','trip.js','trip-online.js','trip-alerts.js','trip-ui.js']);
  const bytes=scripts.reduce((sum,file)=>sum+fs.statSync(path.join(__dirname,'../dist',file)).size,0);
  // Eighteen venues, two in each city (trip-venues.js, -world, -china and -more, mostly their
  // words in six languages) and live alerts. Street maps other than Toronto's load separately, only for that venue.
  assert.ok(bytes<375000,'scripts stay small: '+bytes);
  for(const [,key] of html.matchAll(/data-word="(\w+)"/g))assert.ok(W.words[key],key);
  const ui=fs.readFileSync(path.join(__dirname,'../dist/trip-ui.js'),'utf8');
  for(const [,key] of ui.matchAll(/say\('(\w+)'/g))assert.ok(W.words[key],key);
  assert.match(html,/href="\.\/index\.html"/,'link back to the planner page');
  const planner=fs.readFileSync(path.join(__dirname,'../dist/index.html'),'utf8');
  assert.match(planner,/<a [^>]*href="\.\/trip\.html"[^>]*data-copy="attendeeLink"/,'planner page links to the attendee page');
});

test('the map data covers the stadium and every boarding place',()=>{
  const [west,south,east,north]=M.box;
  for(const [id,place] of Object.entries(R.places)){
    if(id==='union')continue;
    const [lon,lat]=place.at;
    assert.ok(lon>west&&lon<east&&lat>south&&lat<north,id);
  }
  assert.ok(M.lines.some(([kind])=>kind==='rail'));
  assert.ok(M.lines.some(([,name])=>name==='Lake Shore Blvd W'));
});

test('a head count from the planner link picks the nearest crowd option',()=>{
  const crowds={full:90000,half:45000,small:20000};
  assert.equal(T.crowdFor(crowds,'61000'),'half');
  assert.equal(T.crowdFor(crowds,'70000'),'full');
  assert.equal(T.crowdFor(crowds,'2000'),'small');
  assert.equal(T.crowdFor(crowds,'lots'),null);
  assert.equal(T.crowdFor(crowds,null),null);
});

test('Toronto street map is reachable by name in the browser (a top-level const is not a window property)',()=>{
  const vm=require('node:vm'), fs=require('node:fs'), path=require('node:path');
  const sandbox={};vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(path.join(__dirname,'../dist/trip-map-data.js'),'utf8'),sandbox);
  assert.ok(sandbox.CityTripMapData?.lines?.length>0,'globalThis.CityTripMapData must be set for trip-ui.js');
});

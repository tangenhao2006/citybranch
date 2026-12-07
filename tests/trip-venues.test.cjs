'use strict';
// The attendee page at Wembley (London) and Citi Field (New York): venue set-up, the crowd
// model on their timetables, real-route matching, and live alerts from TfL and the MTA.
// The alert inputs are cut from the real answers read on 2026-12-06 (TfL line status for the
// evening of Sunday 6 December; MTA subway alerts for the 7), plus made-up closures.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const V=require('../dist/trip-venues.js');
const T=require('../dist/trip.js');
const O=require('../dist/trip-online.js');
const A=require('../dist/trip-alerts.js');
const W=require('../dist/audience-words.js');

const LONDON=V.routes.london, NEWYORK=V.routes.newyork, TORONTO=V.routes.toronto;
const END=22*60, DATE='2026-12-12';
const every=(minutes,direction,from=END,to=END+240)=>{
  const departures=[];
  for(let minute=from;minute<to;minute+=minutes)departures.push({minute,direction});
  return departures;
};
const windowOf=departures=>({start:END,horizon:240,roads:{status:'ok',items:[]},weather:{status:'ok',kind:'dry'},
  rail:{status:'ok',departures}});
const plan=(route,departures,extra={})=>T.plan({date:DATE,end:END,window:windowOf(departures),route,...extra});

test('nine cities, two venues each; Toronto by default and for unknown names',()=>{
  assert.deepEqual(V.ids.slice(0,9),['toronto','london','newyork','paris','losangeles','hongkong','tokyo','beijing','shanghai']);
  assert.deepEqual(V.cities,V.ids.slice(0,9));
  for(const city of V.cities)assert.equal(V.venuesIn(city).length,2,city);
  assert.equal(V.get(null),TORONTO);
  assert.equal(V.get('osaka'),TORONTO);
  assert.equal(V.get('beijing').venueName,'National Stadium (Bird’s Nest)');
  assert.equal(V.get('paris').venueName,'Stade de France');
  assert.equal(V.get('hongkong').venueName,'Kai Tak Stadium');
  assert.equal(V.get('london').venueName,'Wembley Stadium');
  assert.equal(V.get('newyork').venueName,'Citi Field');
});

test('every venue names its places, ways and links with words that exist in all six languages',()=>{
  const slots=text=>[...text.matchAll(/\{(\w+)\}/g)].map(m=>m[1]).sort();
  for(const [id,route] of Object.entries(V.routes)){
    for(const [key,row] of Object.entries(route.words)){
      assert.equal(row.length,6,id+' '+key);
      assert.ok(W.words[key]||/^(place|mode|check)/.test(key),id+' '+key+' overrides a known word or is a name');
      for(const [i,text] of row.entries()){
        assert.ok(text.trim(),id+' '+key+' '+W.languages[i]);
        assert.deepEqual(slots(text),slots(row[0]),id+' '+key+' '+W.languages[i]);
      }
      // Proper names may read the same; sentences are translated.
      if(/^(routeFailed|nothingFits|loading|meetNote|mapNote|noMatches|fieldToPlaceholder)/.test(key))
        for(let i=1;i<6;i++)assert.notEqual(row[i],row[0],id+' '+key+' '+W.languages[i]);
    }
    const word=key=>route.words[key]||W.words[key];
    for(const [key,place] of Object.entries(route.places))assert.ok(word(place.word),id+' place '+key);
    for(const [key,mode] of Object.entries(route.modes)){
      assert.ok(word(mode.name),id+' mode '+key);
      if(mode.note)assert.ok(word(mode.note),id+' note '+key);
      if(mode.board)assert.ok(route.places[mode.board],id+' '+key+' boards somewhere known');
      if(mode.link)assert.ok(route.links[mode.link],id+' '+key+' links somewhere');
    }
    for(const [key,link] of Object.entries(route.linkWords)){
      assert.ok(word(link),id+' link '+key);
      assert.match(route.links[key],/^https:\/\//);
    }
    for(const key of ['field','meet','lot','union'])assert.ok(route.places[key],id+' has '+key);
    assert.equal(route.modes[route.train].kind,'train',id+' timetabled mode');
    assert.ok(route.defaultModes.every(mode=>route.modes[mode]),id+' default ways exist');
    assert.ok(route.modes.drive&&route.modes.rideshare,id+' road ways');
    // The page's own wording names no other city's places.
    if(id!=='toronto')for(const key of ['placeField','placeUnion','rideTo','routeFailed','routeFailedPlace','nothingFits','sourceTransit','mapNote','meetNote','checkVenue','fieldToPlaceholder','noMatches','loading','crowdFull'])
      assert.ok(route.words[key],id+' has its own '+key);
  }
});

test('the traffic places the venues send are the ones the server knows (Google, or AMap in China)',()=>{
  const server=fs.readFileSync(path.join(__dirname,'../traffic_routes.py'),'utf8')+fs.readFileSync(path.join(__dirname,'../amap_routes.py'),'utf8');
  for(const route of Object.values(V.routes))
    for(const name of Object.values(route.traffic))assert.match(server,new RegExp('"'+name+'": \\('),name);
});

test('Wembley: the Tube timetable at Wembley Park, Chiltern and Wembley Central share the rest',()=>{
  const result=plan(LONDON,[...every(3,'east'),...every(4,'west')]);
  const byId=Object.fromEntries(result.options.map(option=>[option.id,option]));
  assert.deepEqual(Object.keys(byId),['tube','chiltern','central','rideshare'],'no walking to Baker Street, no car unless you drove');
  for(const id of ['tube','chiltern','central','rideshare'])assert.equal(byId[id].available,true,id);
  assert.ok(byId.tube.line[1]>10,'a full Wembley crowd queues for Wembley Park: '+byId.tube.line[1]);
  assert.ok(result.primary&&result.backups.length>=1);
  assert.equal(result.people,90000);
  assert.ok(plan(LONDON,every(3,'east'),{drove:true}).options.some(option=>option.id==='drive'));
  // A smaller crowd never queues longer.
  const small=plan(LONDON,every(3,'east'),{crowd:'small'}).options.find(option=>option.id==='tube');
  assert.ok(small.line[1]<=byId.tube.line[1]);
});

test('Wembley: no timetable means the usual every-3-minutes Tube, marked as an estimate',()=>{
  const result=T.plan({date:DATE,end:END,window:{start:END,horizon:240,rail:{status:'unavailable'}},route:LONDON});
  assert.equal(result.rail.estimate,true);
  assert.equal(result.options.find(option=>option.id==='tube').available,true);
});

test('Citi Field: riders take the Manhattan-bound 7, which the data window calls west',()=>{
  const manhattan=plan(NEWYORK,every(5,'west'));
  const subway=manhattan.options.find(option=>option.id==='subway');
  assert.equal(subway.available,true);
  assert.equal(manhattan.people,42000);
  assert.deepEqual(manhattan.options.map(option=>option.id),['subway','lirr','rideshare']);
  // With only Flushing-bound trains in the timetable there is nothing to board.
  const flushing=plan(NEWYORK,every(5,'east'));
  assert.equal(flushing.options.find(option=>option.id==='subway').available,false);
  // The last Manhattan-bound train in the window counts as the last service.
  const last=plan(NEWYORK,every(5,'west',END,END+60));
  assert.equal(last.last.subway,END+55);
});

test('real first rides are matched to the stadium lines they queue in',()=>{
  const at=(route,place)=>({lat:route.places[place].at[1],lon:route.places[place].at[0]});
  const ride=(route,place,mode,name='')=>O.crowdStop({mode,route:name,from:at(route,place)},route);
  assert.equal(ride(LONDON,'park','SUBWAY','Jubilee'),'tube');
  assert.equal(ride(LONDON,'park','SUBWAY','Metropolitan'),'tube');
  assert.equal(ride(LONDON,'stadiumStn','RAIL'),'chiltern');
  assert.equal(ride(LONDON,'central','SUBWAY','Bakerloo'),'central');
  assert.equal(ride(LONDON,'central','RAIL','Lioness'),'central');
  assert.equal(ride(LONDON,'park','BUS','83'),null,'a bus outside Wembley Park has no crowd line');
  assert.equal(ride(NEWYORK,'willets','SUBWAY','7'),'subway');
  assert.equal(ride(NEWYORK,'lirr','RAIL','Port Washington Branch'),'lirr','the LIRR platform has its own line');
  assert.equal(ride(NEWYORK,'willets','RAIL','Port Washington Branch'),null,'a train is not the 7');
  // Toronto stays as it was.
  assert.equal(ride(TORONTO,'loop','TRAM','511'),'streetcar511');
  assert.equal(ride(TORONTO,'loop','TRAM','509'),'streetcar509');
  assert.equal(ride(TORONTO,'go','RAIL','LW'),'go');
});

test('times and searches use the venue’s own city',()=>{
  assert.equal(O.isoAt(DATE,END,LONDON.zone),'2026-12-12T22:00:00.000Z');
  assert.equal(O.isoAt(DATE,END,NEWYORK.zone),'2026-12-13T03:00:00.000Z');
  assert.equal(O.isoAt('2026-07-04',END,LONDON.zone),'2026-07-04T21:00:00.000Z','British Summer Time');
  const urls=[];
  const fetcher=async url=>{urls.push(url);return {ok:true,json:async()=>({features:[]})};};
  return O.search('Baker Street',{route:LONDON,fetcher}).then(()=>{
    const params=new URL(urls[0]).searchParams;
    assert.equal(params.get('bbox'),LONDON.search.box);
    assert.equal(params.get('lat'),'51.51');
  });
});

test('Wembley online: the crowd line at Wembley Park holds back a Jubilee trip; rideshare asks for the Wembley pickup',async()=>{
  const base=plan(LONDON,[...every(3,'east')]);
  const park=LONDON.places.park.at, field=LONDON.places.field.at;
  const iso=minute=>O.isoAt(DATE,minute,LONDON.zone);
  const itinerary=start=>({startTime:iso(start),endTime:iso(start+30),transfers:0,legs:[
    {mode:'WALK',startTime:iso(start),endTime:iso(start+12),from:{name:'Wembley Stadium',lat:field[1],lon:field[0]},to:{name:'Wembley Park',lat:park[1],lon:park[0]}},
    {mode:'SUBWAY',routeShortName:'Jubilee',startTime:iso(start+12),endTime:iso(start+30),from:{name:'Wembley Park',lat:park[1],lon:park[0]},to:{name:'Bond Street',lat:51.514,lon:-0.149}}]});
  const asked=[];
  const api={
    transit:async(from,to,date,minute,{zone})=>{
      assert.equal(zone,'Europe/London');
      return O.readPlan({itineraries:[itinerary(minute)]},date,zone);
    },
    drive:async(from,to,extra)=>{asked.push(extra);return {minutes:35,km:14,traffic:true};},
  };
  const result=await O.build({base,dest:{name:'Bond Street',lat:51.514,lon:-0.149},date:DATE,api,route:LONDON});
  const tube=result.options.find(option=>option.kind==='transit');
  assert.equal(tube.crowd,'tube');
  assert.ok(tube.line[1]>0,'the Wembley Park queue is counted');
  assert.equal(asked[0].place,'wembley-meet');
  assert.equal(asked[0].depart,iso(result.options.find(option=>option.id==='rideshare').boardTime[0]));
  assert.match(O.googleMapsURL({lat:51.514,lon:-0.149},LONDON),/origin=51\.556,-0\.2795/);
});

// TfL line status for Sunday 6 December 2026, 20:00–02:00 UTC (reasons shortened).
const PERIOD=[{fromDate:'2026-12-06T04:30:00Z',toDate:'2026-12-07T01:29:00Z'}];
const TFL=[
  {id:'bakerloo',name:'Bakerloo',lineStatuses:[{statusSeverity:5,statusSeverityDescription:'Part Closure',validityPeriods:PERIOD,
    reason:'BAKERLOO LINE: Sunday 6 December, no service between Queens Park and Harrow & Wealdstone. There will also be no LIONESS LINE service between Willesden Junction and Harrow & Wealdstone. Special bus service 718 operates.'}]},
  {id:'chiltern-railways',name:'Chiltern Railways',lineStatuses:[{statusSeverity:10,statusSeverityDescription:'Good Service',validityPeriods:[]}]},
  {id:'jubilee',name:'Jubilee',lineStatuses:[{statusSeverity:10,statusSeverityDescription:'Good Service',validityPeriods:[]}]},
  {id:'lioness',name:'Lioness',lineStatuses:[
    {statusSeverity:7,statusSeverityDescription:'Reduced Service',validityPeriods:PERIOD,reason:'LIONESS LINE: Sunday 6 December, a reduced service will operate between Euston and South Hampstead, and the 2359 last train from Euston to Willesden Junction will not run.'},
    {statusSeverity:7,statusSeverityDescription:'Reduced Service',validityPeriods:PERIOD,reason:'LIONESS LINE: Sunday 6 December, a reduced service operates between Harrow & Wealdstone and Watford Junction.'},
    {statusSeverity:5,statusSeverityDescription:'Part Closure',validityPeriods:PERIOD,reason:'LIONESS LINE: Sunday 6 December, no service between Willesden Junction and Harrow & Wealdstone. There will also be no BAKERLOO LINE service between Queens Park and Harrow & Wealdstone.'}]},
  {id:'metropolitan',name:'Metropolitan',lineStatuses:[{statusSeverity:9,statusSeverityDescription:'Minor Delays',
    validityPeriods:[{fromDate:'2026-12-06T08:18:34Z',toDate:'2026-12-07T01:29:00Z'}],
    reason:'Metropolitan Line: Minor delays between Moor Park and Watford due to train cancellations. GOOD SERVICE on the rest of the line.'}]},
];
const EVENING=[Date.parse('2026-12-06T22:00:00Z'),Date.parse('2026-12-07T01:00:00Z')];
const links=notices=>notices; // readTfl/readMta leave the links to load()

test('TfL: a closure through Wembley Central closes that way; work beyond Wembley is left out',()=>{
  const notices=A.readTfl(TFL,LONDON.liveAlerts,...EVENING,'x');
  const central=notices.filter(notice=>notice.modes[0]==='central');
  assert.ok(central.some(notice=>!notice.warn&&notice.line==='bakerloo'),'Bakerloo closed through Wembley Central');
  assert.ok(central.some(notice=>!notice.warn&&notice.line==='lioness'),'Lioness closed through Wembley Central');
  assert.ok(central.some(notice=>notice.warn&&/Euston and South Hampstead/.test(notice.text[0])),'reduced service towards London is shown');
  assert.ok(!notices.some(notice=>/Watford Junction\.$/.test(notice.text[0])),'reduced service beyond Harrow is not');
  assert.ok(!notices.some(notice=>notice.line==='metropolitan'),'delays between Moor Park and Watford do not touch Wembley Park');
  assert.ok(!notices.some(notice=>notice.line==='jubilee'||notice.line==='chiltern-railways'),'good service says nothing');
  // Outside the evening the same closures do not count.
  assert.deepEqual(A.readTfl(TFL,LONDON.liveAlerts,Date.parse('2026-12-08T22:00:00Z'),Date.parse('2026-12-09T01:00:00Z'),'x'),[]);
});

test('TfL: the plan greys out Wembley Central and still offers the Tube',async()=>{
  const fetcher=async url=>{
    assert.match(url,/^https:\/\/api\.tfl\.gov\.uk\/Line\/jubilee,metropolitan,bakerloo,lioness,chiltern-railways\/Status\/2026-12-06T22:00:00Z\/to\/2026-12-07T01:00:00Z$/);
    return {ok:true,json:async()=>TFL};
  };
  const live=await A.load(LONDON,{date:'2026-12-06',end:END,isoAt:(d,m)=>O.isoAt(d,m,LONDON.zone),fetcher});
  assert.equal(live.status,'ok');
  for(const notice of live.notices)assert.match(notice.link,/^https:\/\/tfl\.gov\.uk\//);
  const result=T.plan({date:'2026-12-06',end:END,window:windowOf(every(3,'east')),route:LONDON,live:live.notices});
  const central=result.options.find(option=>option.id==='central');
  assert.equal(central.available,false);
  assert.equal(central.reason,'notice');
  assert.equal(result.options.find(option=>option.id==='tube').available,true);
  assert.ok(result.alerts.some(alert=>alert.kind==='notice'&&alert.notice.warn),'warnings are listed too');
});

test('TfL: Wembley Park closes only when both the Jubilee and the Metropolitan stop there',()=>{
  const closed=(id,reason,severity=5)=>({id,name:id,lineStatuses:[{statusSeverity:severity,statusSeverityDescription:'Part Closure',validityPeriods:[],reason}]});
  const jubilee=closed('jubilee','JUBILEE LINE: no service between Stanmore and Finchley Road.');
  const metropolitan=closed('metropolitan','METROPOLITAN LINE: no service between Harrow-on-the-Hill and Baker Street.');
  const fetcher=lines=>async()=>({ok:true,json:async()=>lines});
  const load=lines=>A.load(LONDON,{date:DATE,end:END,isoAt:(d,m)=>O.isoAt(d,m,LONDON.zone),fetcher:fetcher(lines)});
  return Promise.all([load([jubilee]),load([jubilee,metropolitan])]).then(([one,both])=>{
    assert.ok(one.notices.every(notice=>notice.warn),'Metropolitan still runs');
    assert.ok(both.notices.every(notice=>!notice.warn),'nothing stops at Wembley Park');
    // A whole-line suspension closes without naming stations.
    const all=A.readTfl([closed('chiltern-railways','Chiltern Railways: no trains due to a signal failure',2)],LONDON.liveAlerts,...EVENING,'x');
    assert.equal(all[0].warn,false);
    assert.equal(all[0].modes[0],'chiltern');
  });
});

test('TfL: a failed request is reported, not hidden',async()=>{
  const live=await A.load(LONDON,{date:DATE,end:END,isoAt:(d,m)=>O.isoAt(d,m,LONDON.zone),fetcher:async()=>{throw new Error('offline');}});
  assert.deepEqual(live,{status:'failed',notices:[]});
  assert.deepEqual(await A.load(TORONTO,{date:DATE,end:END,isoAt:O.isoAt}),{status:'none',notices:[]});
});

test('station names read the way TfL writes them',()=>{
  const line=LONDON.liveAlerts.lines.jubilee;
  assert.equal(A.span('no service between St. John\'s Wood and Stratford',line),'inward');
  assert.equal(A.span('no service between Stanmore and Kingsbury',line),'outward');
  assert.equal(A.span('no service between Kingsbury and Neasden while we do work',line),'closed');
  assert.equal(A.span('minor delays on the line',line),null);
  assert.equal(A.span('no service between Atlantis and Stratford',line),null,'unknown stations: shown as a warning');
});

// MTA subway alerts for the 7 (cut from the real feed of 2026-12-06), plus two made up.
const sec=iso=>Date.parse(iso)/1000;
const mta=(id,type,stops,text,period=[{start:sec('2026-12-12T03:00:00Z'),end:sec('2026-12-13T09:00:00Z')}])=>({id,alert:{
  active_period:period,informed_entity:stops.map(stop=>({agency_id:'MTASBWY',route_id:'7',...(stop?{stop_id:stop}:{})})),
  header_text:{translation:[{text,language:'en'},{text:'<p>'+text+'</p>',language:'en-html'}]},
  'transit_realtime.mercury_alert':{alert_type:type}}});
const MTA={header:{gtfs_realtime_version:'2.0'},entity:[
  mta('lmm:planned_work:36863','Boarding Change',['721','720'],'In Queens, all [7] trains at Hunters Point Av and Vernon Blvd-Jackson Av board from the Flushing-bound platform'),
  mta('lmm:planned_work:36506','Planned - Part Suspended',['718','719','720','721','723','724','725','726'],'No [7] between Queensboro Plaza, Queens and 34 St-Hudson Yards, Manhattan'),
  mta('lmm:planned_work:36401','Planned - Stops Skipped',['702','705','706'],'In Queens, Manhattan-bound [7] skips 111 St, 103 St, 90 St and 82 St'),
  mta('made-up:delay','Delays',[null],'[7] trains are delayed while we address a signal problem'),
  mta('made-up:suspended','Part Suspended',['701','702'],'No [7] between Flushing-Main St and 111 St',[{start:sec('2026-12-14T03:00:00Z')}]),
  {id:'other',alert:{informed_entity:[{route_id:'A'}],header_text:{translation:[{text:'A trains',language:'en'}]},'transit_realtime.mercury_alert':{alert_type:'Delays'}}},
]};

test('MTA: alerts for the 7 that touch the trip, at that hour, most serious first',()=>{
  const from=Date.parse('2026-12-13T03:00:00Z'), to=from+3*3600000;
  const notices=A.readMta(MTA,NEWYORK.liveAlerts,from,to,'x');
  const texts=notices.map(notice=>notice.text[0]);
  assert.ok(texts.some(text=>/Queensboro Plaza/.test(text)),'no trains into Manhattan is shown');
  assert.ok(texts.some(text=>/delayed/.test(text)));
  assert.ok(texts.some(text=>/skips 111 St/.test(text)),'a change at Mets–Willets Point itself is shown');
  assert.ok(!texts.some(text=>/board from/.test(text)),'platform changes elsewhere are left out');
  assert.ok(!texts.some(text=>/A trains/.test(text)),'other lines are left out');
  assert.ok(notices.every(notice=>notice.warn),'the 7 still leaves Mets–Willets Point');
  assert.ok(notices.length<=3);
  // A suspension at Mets–Willets Point itself closes the subway for that evening.
  const later=Date.parse('2026-12-14T03:00:00Z');
  const shut=A.readMta(MTA,NEWYORK.liveAlerts,later,later+3*3600000,'x');
  assert.equal(shut[0].warn,false);
  assert.deepEqual(shut[0].modes,['subway']);
  const result=T.plan({date:'2026-12-13',end:END,window:windowOf(every(5,'west')),route:NEWYORK,live:shut});
  assert.equal(result.options.find(option=>option.id==='subway').available,false);
  assert.notEqual(result.primary.id,'subway');
});

test('MTA: load reads the public feed and links to the MTA alerts page',async()=>{
  const urls=[];
  const live=await A.load(NEWYORK,{date:'2026-12-12',end:END,isoAt:(d,m)=>O.isoAt(d,m,NEWYORK.zone),
    fetcher:async url=>{urls.push(url);return {ok:true,json:async()=>MTA};}});
  assert.equal(urls[0],NEWYORK.liveAlerts.url);
  assert.equal(live.status,'ok');
  assert.ok(live.notices.length>0);
  for(const notice of live.notices)assert.equal(notice.link,'https://new.mta.info/alerts');
});

test('the page reads the venue from the address and offers the other stadiums',()=>{
  const ui=fs.readFileSync(path.join(__dirname,'../dist/trip-ui.js'),'utf8');
  assert.match(ui,/V\.get\(new URLSearchParams\(location\.search\)\.get\('venue'\)\)/);
  assert.doesNotMatch(ui,/CityTripRoute|torontoNow|'toronto\/events'/,'nothing Toronto-only is wired in');
  const html=fs.readFileSync(path.join(__dirname,'../dist/trip.html'),'utf8');
  assert.match(html,/<select id="venue">/);
});

test('Wembley online: a trip that starts on a bus next to the stadium is left out (roads close after events)',async()=>{
  const base=plan(LONDON,[...every(3,'east')]);
  const field=LONDON.places.field.at, park=LONDON.places.park.at;
  const iso=minute=>O.isoAt(DATE,minute,LONDON.zone);
  const arena={name:'Wembley Arena',lat:51.5580,lon:-0.2815}, far={name:'Wembley Central',lat:51.5521,lon:-0.2963};
  const trip=(start,stop,mode,route)=>({startTime:iso(start),endTime:iso(start+40),transfers:0,legs:[
    {mode:'WALK',startTime:iso(start),endTime:iso(start+5),from:{name:'Wembley Stadium',lat:field[1],lon:field[0]},to:stop},
    {mode,routeShortName:route,startTime:iso(start+5),endTime:iso(start+40),from:stop,to:{name:'Baker Street',lat:51.5226,lon:-0.1571}}]});
  const api={
    transit:async(from,to,date,minute,{zone})=>O.readPlan({itineraries:[trip(minute,arena,'BUS','83'),trip(minute,far,'BUS','18'),
      trip(minute,{name:'Wembley Park',lat:park[1],lon:park[0]},'SUBWAY','Jubilee')]},date,zone),
    drive:async()=>null,
  };
  const result=await O.build({base,dest:{name:'Baker Street',lat:51.5226,lon:-0.1571},date:DATE,api,route:LONDON});
  const firsts=result.options.filter(option=>option.kind==='transit').map(option=>option.board.name);
  assert.deepEqual(firsts.sort(),['Wembley Central','Wembley Park'],'the bus at Wembley Arena is dropped, the one at Wembley Central kept');
  // Elsewhere nothing changes: Toronto has no such rule.
  assert.equal(TORONTO.noBusWithin,undefined);
});

test('Wembley online: when every first answer starts on a nearby bus, the stadium stations are asked instead',async()=>{
  const base=plan(LONDON,[...every(3,'east')]);
  const field=LONDON.places.field.at;
  const iso=minute=>O.isoAt(DATE,minute,LONDON.zone);
  const near=(a,place)=>Math.abs(a.lat-LONDON.places[place].at[1])<.0003&&Math.abs(a.lon-LONDON.places[place].at[0])<.0003;
  const stop=place=>({name:{park:'Wembley Park',stadiumStn:'Wembley Stadium',central:'Wembley Central'}[place],lat:LONDON.places[place].at[1],lon:LONDON.places[place].at[0]});
  const ride=(start,from,mode,route)=>({startTime:iso(start),endTime:iso(start+30),transfers:0,legs:[
    {mode,routeShortName:route,startTime:iso(start+1),endTime:iso(start+30),from,to:{name:'Waterloo',lat:51.503,lon:-0.113}}]});
  const asked=[];
  const api={
    transit:async(from,to,date,minute,{zone})=>{
      asked.push(from);
      if(near(from,'park'))return O.readPlan({itineraries:[ride(minute,stop('park'),'SUBWAY','Jubilee')]},date,zone);
      if(near(from,'stadiumStn'))return O.readPlan({itineraries:[ride(minute,stop('stadiumStn'),'RAIL','Chiltern Railways')]},date,zone);
      if(near(from,'central'))return O.readPlan({itineraries:[ride(minute,stop('central'),'SUBWAY','Bakerloo')]},date,zone);
      // From the stands: only the bus at Wembley Arena.
      return O.readPlan({itineraries:[{startTime:iso(minute),endTime:iso(minute+60),legs:[
        {mode:'BUS',routeShortName:'83',startTime:iso(minute+5),endTime:iso(minute+60),from:{name:'Wembley Arena',lat:51.558,lon:-0.2815},to:{name:'Waterloo',lat:51.503,lon:-0.113}}]}]},date,zone);
    },
    drive:async()=>null,
  };
  const result=await O.build({base,dest:{name:'Waterloo',lat:51.503,lon:-0.113},date:DATE,api,route:LONDON});
  const transit=result.options.filter(option=>option.kind==='transit');
  assert.deepEqual(transit.map(option=>option.crowd).sort(),['chiltern','central','tube'].sort());
  const tube=transit.find(option=>option.crowd==='tube');
  assert.equal(tube.legs[0].mode,'WALK','the walk from the stands comes first');
  assert.equal(tube.legs[0].to.name,'Wembley Park');
  assert.ok(tube.line[1]>0,'and the Wembley Park queue counts');
  assert.ok(asked.length<=12,'a handful of requests: '+asked.length);
});

test('Wembley: event-day extra trains fill the Sunday timetable gaps, but not past the last train',()=>{
  // The Sunday 6 December timetable at Wembley Park towards London: 22 trains, 22:32 to 00:13.
  const sunday=[1352,1354,1357,1363,1367,1372,1376,1381,1385,1390,1394,1399,1403,1408,1412,1416,1420,1428,1435,1443,1453]
    .map(minute=>({minute,direction:'east'}));
  const rail=T.withEventTrains({status:'partial',departures:sunday},1350,LONDON);
  const east=rail.departures.filter(train=>train.direction==='east').map(train=>train.minute);
  assert.ok(rail.eventTrains>20);
  for(let i=1;i<east.length;i++)assert.ok(east[i]-east[i-1]<=2||east[i]>1470,'a train at least every 2 min: '+east[i-1]+'→'+east[i]);
  assert.equal(Math.max(...east),1453,'nothing after the last timetabled train');
  // Toronto and New York have no such rule.
  assert.equal(T.withEventTrains({status:'ok',departures:sunday},1350,NEWYORK).eventTrains,undefined);
  assert.equal(T.withEventTrains({status:'ok',departures:sunday},1350,TORONTO).eventTrains,undefined);
  // With them, a full Wembley on that Sunday evening can still take the Tube.
  const result=T.plan({date:'2026-12-06',end:1350,window:{start:1350,horizon:240,rail:{status:'partial',departures:sunday}},route:LONDON});
  assert.equal(result.options.find(option=>option.id==='tube').available,true);
});

test('Citi Field: LIRR riders queue for their own trains, and a busier crowd waits longer',()=>{
  const full=plan(NEWYORK,every(5,'west'));
  const lirr=full.options.find(option=>option.id==='lirr');
  assert.equal(lirr.available,true);
  assert.equal(lirr.board,'lirr');
  const small=plan(NEWYORK,every(5,'west'),{crowd:'small'}).options.find(option=>option.id==='lirr');
  assert.ok(small.line[1]<=lirr.line[1]);
  // A 7 closure sends its riders to the LIRR and the other ways.
  const closed=plan(NEWYORK,every(5,'west'),{live:[{modes:['subway'],warn:false,text:['No 7'],source:'MTA'}]});
  assert.equal(closed.options.find(option=>option.id==='subway').available,false);
  assert.ok(closed.options.find(option=>option.id==='lirr').line[1]>=lirr.line[1]);
});

test('venue street maps: OpenStreetMap files, when built, cover the stadium and its boarding places',()=>{
  for(const route of Object.values(V.routes).filter(route=>route.mapFile)){
    const file=path.join(__dirname,'../dist',route.mapFile.split('?')[0]);
    if(!fs.existsSync(file))continue; // built by .github/workflows/venue-maps.yml
    const map=require(file);
    const [west,south,east,north]=map.box;
    for(const [key,place] of Object.entries(route.places)){
      if(key==='union')continue;
      assert.ok(place.at[0]>west&&place.at[0]<east&&place.at[1]>south&&place.at[1]<north,route.venue+' '+key);
    }
    assert.ok(map.lines.some(([kind])=>kind==='rail'),route.venue+' rail');
    for(const label of route.mapLabels.slice(0,3))assert.ok(map.lines.some(([,name])=>name===label),route.venue+' '+label);
  }
});

test('Citi Field online: the LIRR, which the stadium-side answer leaves out, is asked for from its own platform',async()=>{
  const base=plan(NEWYORK,[...every(5,'west')]);
  const iso=minute=>O.isoAt(DATE,minute,NEWYORK.zone);
  const near=(a,place)=>Math.abs(a.lat-NEWYORK.places[place].at[1])<.0003&&Math.abs(a.lon-NEWYORK.places[place].at[0])<.0003;
  const stop=place=>({name:{willets:'Mets-Willets Point',lirr:'Mets-Willets Point LIRR'}[place],lat:NEWYORK.places[place].at[1],lon:NEWYORK.places[place].at[0]});
  const gct={name:'Grand Central',lat:40.7527,lon:-73.9772};
  const ride=(start,from,mode,route,minutes)=>({startTime:iso(start),endTime:iso(start+minutes),transfers:0,legs:[
    {mode,routeShortName:route,startTime:iso(start+1),endTime:iso(start+minutes),from,to:gct}]});
  const asked=[];
  const api={
    transit:async(from,to,date,minute,{zone})=>{
      asked.push(from);
      if(near(from,'lirr')){
        // Asked from the place (not the stop itself), Transitous starts with its own 4-minute walk.
        const answer=ride(minute+3,stop('lirr'),'RAIL','Port Washington Branch',22);
        if(!from.name)answer.legs.unshift({mode:'WALK',startTime:iso(minute),endTime:iso(minute+4),from:{name:'START',lat:from.lat,lon:from.lon},to:stop('lirr')});
        return O.readPlan({itineraries:[answer]},date,zone);
      }
      return O.readPlan({itineraries:[ride(minute+9,stop('willets'),'SUBWAY','7',40)]},date,zone);
    },
    drive:async()=>null,
  };
  const result=await O.build({base,dest:gct,date:DATE,api,route:NEWYORK});
  const transit=result.options.filter(option=>option.kind==='transit');
  assert.deepEqual(transit.map(option=>option.crowd).sort(),['lirr','subway']);
  const lirr=transit.find(option=>option.crowd==='lirr');
  assert.equal(lirr.legs[0].mode,'WALK','the walk from the stands comes first');
  assert.equal(lirr.legs[1].mode,'RAIL','and replaces the answer\'s own walk to the platform');
  assert.ok(lirr.line[1]>0,'the LIRR platform queue counts');
  assert.deepEqual(NEWYORK.railNames,[['Long Island|LIRR','modeLirr']],'shown as the LIRR in the page language');
  assert.ok(asked.length<=10,'a handful of requests: '+asked.length);
  // When the first answer already has the LIRR, nobody asks again.
  const again=await O.build({base,dest:gct,date:DATE,route:NEWYORK,api:{drive:async()=>null,transit:async(from,to,date,minute,{zone})=>{
    return O.readPlan({itineraries:[ride(minute+9,stop('willets'),'SUBWAY','7',40),ride(minute+9,stop('lirr'),'RAIL','Port Washington Branch',22)]},date,zone);
  }}});
  assert.equal(again.options.filter(option=>option.crowd==='lirr').length,1,'the LIRR is shown once');
});

test('Wembley online: a bus that joins the Tube at Wembley Park is left out (it would skip the queue there)',async()=>{
  const base=plan(LONDON,[...every(3,'east')]);
  const park=LONDON.places.park.at;
  const iso=minute=>O.isoAt(DATE,minute,LONDON.zone);
  const parkStop={name:'Wembley Park',lat:park[1],lon:park[0]}, baker={name:'Baker Street',lat:51.5226,lon:-0.1571};
  const south={name:'Ealing Road',lat:51.5440,lon:-0.2950};
  const api={
    transit:async(from,to,date,minute,{zone})=>O.readPlan({itineraries:[
      {startTime:iso(minute),endTime:iso(minute+60),transfers:1,legs:[
        {mode:'BUS',routeShortName:'83',startTime:iso(minute+12),endTime:iso(minute+30),from:south,to:parkStop},
        {mode:'SUBWAY',routeShortName:'Metropolitan',startTime:iso(minute+32),endTime:iso(minute+45),from:parkStop,to:baker}]},
      {startTime:iso(minute),endTime:iso(minute+40),transfers:0,legs:[
        {mode:'SUBWAY',routeShortName:'Jubilee',startTime:iso(minute+9),endTime:iso(minute+40),from:parkStop,to:baker}]}]},date,zone),
    drive:async()=>null,
  };
  const result=await O.build({base,dest:baker,date:DATE,api,route:LONDON});
  const transit=result.options.filter(option=>option.kind==='transit');
  assert.ok(transit.length>0);
  assert.ok(transit.every(option=>option.firstMode!=='BUS'),transit.map(option=>option.firstMode).join());
});

test('Wembley online: the later trip after the Chiltern queue is a train, not the bus from a stop by the station',async()=>{
  const base=plan(LONDON,[...every(3,'east')]);
  const iso=minute=>O.isoAt(DATE,minute,LONDON.zone);
  const at=LONDON.places.stadiumStn.at;
  const station={name:'Wembley Stadium',lat:at[1],lon:at[0]}, busStop={name:'Wembley Stadium',lat:at[1]+.0004,lon:at[0]};
  const marylebone={name:'Marylebone',lat:51.5225,lon:-0.1631};
  const trip=(start,from,mode,route,minutes)=>({startTime:iso(start),endTime:iso(start+minutes),transfers:0,legs:[
    {mode,routeShortName:route,startTime:iso(start),endTime:iso(start+minutes),from,to:marylebone}]});
  const api={
    transit:async(from,to,date,minute,{zone})=>O.readPlan({itineraries:[
      trip(minute+6,busStop,'BUS','83',10),
      trip(minute+12,station,'RAIL','Chiltern Railways',20)]},date,zone),
    drive:async()=>null,
  };
  const result=await O.build({base,dest:marylebone,date:DATE,api,route:LONDON});
  const chiltern=result.options.find(option=>option.crowd==='chiltern');
  assert.ok(chiltern,'the Chiltern way is offered');
  const rides=chiltern.legs.filter(leg=>leg.mode!=='WALK');
  assert.deepEqual(rides.map(leg=>leg.mode),['RAIL']);
});

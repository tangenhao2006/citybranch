'use strict';

// Each city's second venue (trip-venues-more.js) on the attendee page, and how the planner
// (future-venues.js, future-stations.js, future-attendee.js) picks them up.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const V=require('../dist/trip-venues.js');
const M=require('../dist/trip-venues-more.js');
const T=require('../dist/trip.js');
const A=require('../dist/trip-alerts.js');
const S=require('../dist/future-stations.js');
const L=require('../dist/future-attendee.js');

const END=22*60, DATE='2026-12-12';
const every=(minutes,direction,from=END,to=END+240)=>{
  const departures=[];
  for(let minute=from;minute<to;minute+=minutes)departures.push({minute,direction});
  return departures;
};
const windowOf=departures=>({start:END,horizon:240,roads:{status:'unavailable'},weather:{status:'ok',kind:'rain'},
  rail:{status:'ok',departures}});

test('one second venue per city, named <city>-<name>, in the city’s zone and search box',()=>{
  const seconds=Object.values(M);
  assert.equal(seconds.length,9);
  assert.deepEqual(seconds.map(route=>route.city).sort(),[...V.cities].sort());
  for(const route of seconds){
    const first=V.routes[route.city];
    assert.match(route.venue,new RegExp('^'+route.city+'-[a-z0-9]+$'));
    assert.equal(V.get(route.venue),route);
    assert.equal(route.zone,first.zone,route.venue);
    assert.equal(route.search.box,first.search.box,route.venue);
    assert.equal(route.windowRail,false,route.venue+' does not take the first venue’s timetable');
    assert.notEqual(route.venueName,first.venueName);
    assert.deepEqual(V.venuesIn(route.city),[route.city,route.venue]);
    const [west,south,east,north]=route.search.box.split(',').map(Number);
    for(const [key,place] of Object.entries(route.places))
      assert.ok(place.at[0]>west&&place.at[0]<east&&place.at[1]>south&&place.at[1]<north,route.venue+' '+key);
    // Places near the venue (all but the preset destination) within 2.5 km of it.
    const [lon,lat]=route.places.field.at;
    for(const [key,place] of Object.entries(route.places)){
      if(key==='union')continue;
      const metres=Math.hypot((place.at[0]-lon)*111320*Math.cos(lat*Math.PI/180),(place.at[1]-lat)*111320);
      assert.ok(metres<2500,route.venue+' '+key+' '+Math.round(metres)+' m');
    }
  }
});

test('a second venue reads the weather from the city’s window but not its timetable',()=>{
  const yankee=V.routes['newyork-yankee'];
  // The window's trains are the 7 at Mets–Willets Point; the 4 runs on its usual frequency instead.
  const result=T.plan({date:DATE,end:END,window:windowOf(every(30,'west')),route:yankee});
  assert.equal(result.rail.estimate,true);
  assert.equal(result.options.find(option=>option.id==='sub4').available,true);
  const east=T.railFor(null,END,END+60,yankee).departures.filter(train=>train.direction==='east');
  assert.equal(east[1].minute-east[0].minute,5);
  // The first venue still takes the timetable.
  assert.equal(T.plan({date:DATE,end:END,window:windowOf(every(30,'west')),route:V.routes.newyork}).rail.estimate,false);
});

test('every second venue offers its main train first, and its estimated trains stop at the last one',()=>{
  for(const route of Object.values(M)){
    const result=T.plan({date:DATE,end:END,window:windowOf([]),route});
    assert.ok(result.primary,route.venue);
    assert.equal(result.options[0].id,route.train,route.venue);
    // Trains on the usual pattern stop at the venue's last train, never past it.
    const last=T.railFor(null,END,END+600,route).departures.at(-1).minute;
    assert.ok(last<=route.railEstimate.until,route.venue+' last train');
  }
});

test('MTA: an alert at either Yankee Stadium platform (4 or B/D) counts as the stadium’s own',()=>{
  const yankee=V.routes['newyork-yankee'];
  const at=Date.parse('2026-12-13T03:00:00Z')/1000;
  const alert=(route,stop,type,text)=>({alert:{informed_entity:[{route_id:route,stop_id:stop}],active_period:[{start:at-3600,end:at+7200}],
    header_text:{translation:[{language:'en',text}]},'transit_realtime.mercury_alert':{alert_type:type}}});
  const data={entity:[
    alert('D','D11S','Station Notice','D trains skip 161 St–Yankee Stadium'),
    alert('4','420N','Station Notice','4 trains skip Bowling Green'),
    alert('4','414N','Part Suspended','No 4 trains at 161 St–Yankee Stadium'),
  ]};
  const notices=A.readMta(data,yankee.liveAlerts,at*1000,at*1000+3600000,'x');
  const texts=notices.map(notice=>notice.text[0]);
  assert.ok(texts.some(text=>/D trains skip/.test(text)),'the B/D platform counts');
  assert.ok(!texts.some(text=>/Bowling Green/.test(text)),'elsewhere on the line does not');
  assert.equal(notices.find(notice=>/No 4 trains/.test(notice.text[0])).warn,false);
});

test('the planner finds the second venue’s other stations, its typical evening and its attendee link',()=>{
  const o2=V.routes['london-o2'];
  assert.deepEqual(S.lines('london-o2').map(line=>line.id),['boat']);
  assert.equal(S.typical('london-o2').people,o2.crowds.full);
  assert.equal(S.typical('london-o2').headway,o2.railEstimate.every);
  assert.match(L.link({city:'london-o2',date:DATE,start:END,here:'https://example.org/dist/index.html'}),/venue=london-o2/);
});

test('the planner lists each city’s two venues and names them in six languages',()=>{
  global.CityVenues=require('../dist/venues.js');
  global.CityPlaceNames=require('../dist/place-names.js');
  const F=require('../dist/future-venues.js');
  const groups=F.groups();
  assert.equal(groups.length,9);
  for(const [city,ids] of groups){
    assert.equal(ids[0],city);
    assert.equal(ids.length,2,city);
    const route=V.routes[ids[1]];
    assert.equal(F.cityOf(ids[1]),city);
    assert.equal(F.cityOf(city),city);
    assert.deepEqual(F.SECOND[ids[1]].name,route.words.placeField,ids[1]+' names match the attendee page');
  }
});

test('the planner’s second-venue maps and road routes, once built, cover the venue',()=>{
  const file=path.join(__dirname,'../dist/future-map-more.js');
  const maps=require(file);
  const roads=fs.readFileSync(path.join(__dirname,'../future_roads.py'),'utf8');
  for(const id of Object.values(M).map(route=>route.venue)){
    if(!maps[id])continue; // built by .github/workflows/venue-maps.yml
    assert.ok(maps[id].outgoing.length>=2,id);
    assert.match(roads,new RegExp('"'+id+'": \\('),id+' has a road exit route on the server');
  }
});

'use strict';

// The four stadiums added from trip-venues-world.js: Stade de France, the LA Memorial Coliseum,
// Kai Tak Stadium and the Japan National Stadium, and their live alerts (trip-alerts.js).
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const V=require('../dist/trip-venues.js');
const T=require('../dist/trip.js');
const O=require('../dist/trip-online.js');
const A=require('../dist/trip-alerts.js');

const {paris:PARIS,losangeles:LA,hongkong:HK,tokyo:TOKYO}=V.routes;
const END=22*60, DATE='2026-12-12';
const every=(minutes,direction,from=END,to=END+240)=>{
  const departures=[];
  for(let minute=from;minute<to;minute+=minutes)departures.push({minute,direction});
  return departures;
};
const windowOf=(departures,status='ok')=>({start:END,horizon:240,roads:{status:'unavailable'},weather:{status:'ok',kind:'dry'},
  rail:{status,departures}});
const plan=(route,departures,extra={})=>T.plan({date:DATE,end:END,window:windowOf(departures),route,...extra});
const evening=route=>Date.parse(O.isoAt(DATE,END,route.zone));

test('the four venues use their own cities, time zones and data window names',()=>{
  const cities=fs.readFileSync(path.join(__dirname,'../future_cities.py'),'utf8');
  for(const [id,route] of Object.entries({paris:PARIS,losangeles:LA,hongkong:HK,tokyo:TOKYO})){
    assert.equal(route.venue,id);assert.equal(route.city,id);
    assert.match(cities,new RegExp('"'+id+'": \\([\\d.-]+, [\\d.-]+, "'+route.zone.replace('/','\\/')+'"\\)'),id+' zone');
    const [west,south,east,north]=route.search.box.split(',').map(Number);
    for(const [key,place] of Object.entries(route.places))
      assert.ok(place.at[0]>west&&place.at[0]<east&&place.at[1]>south&&place.at[1]<north,id+' '+key+' inside the search box');
  }
  // Kai Tak's weather and data window point at the main stadium, not Sung Wong Toi station.
  assert.match(cities,/"hongkong": \(22\.3222, 114\.1974,/);
  assert.deepEqual(HK.places.field.at,[114.1974,22.3222]);
});

test('Stade de France: Paris-bound Métro 13 trains are east in the IDFM window; the RER shares the rest',()=>{
  const paris=plan(PARIS,every(4,'east'));
  const byId=Object.fromEntries(paris.options.map(option=>[option.id,option]));
  assert.deepEqual(Object.keys(byId),['m13','rerB','rerD','rideshare']);
  assert.equal(byId.m13.available,true);
  assert.equal(paris.people,80000);
  // Only Saint-Denis–Université trains: nothing to board towards Paris.
  assert.equal(plan(PARIS,every(4,'west')).options.find(option=>option.id==='m13').available,false);
});

test('Tokyo: Shinjuku-bound Ōedo trains are east in the Toei window; no timetable means an estimate',()=>{
  assert.equal(plan(TOKYO,every(5,'east')).options.find(option=>option.id==='oedo').available,true);
  assert.equal(plan(TOKYO,every(5,'west')).options.find(option=>option.id==='oedo').available,false);
  const none=T.plan({date:DATE,end:END,window:{start:END,horizon:240,rail:{status:'unavailable'}},route:TOKYO});
  assert.equal(none.rail.estimate,true);
});

test('Hong Kong: the MTR headway window is shown as an estimate, every 3 minutes',()=>{
  const result=T.plan({date:DATE,end:END,window:windowOf(every(12,'east'),'headway'),route:HK});
  assert.equal(result.rail.estimate,true);
  const east=T.railFor({status:'headway',departures:every(12,'east')},END,END+60,HK).departures.filter(train=>train.direction==='east');
  assert.equal(east[1].minute-east[0].minute,3);
  assert.equal(result.options.find(option=>option.id==='tml').available,true);
});

test('Coliseum: game-day E Line trains every 6 minutes fill a 20-minute late timetable',()=>{
  const result=plan(LA,every(20,'east'));
  assert.ok(result.rail.eventTrains>0);
  assert.deepEqual(result.options.map(option=>option.id),['eline','jline','rideshare']);
});

// LA Metro (go.metro.net/api/alerts), the shape the Render API passes on.
const sec=iso=>Date.parse(iso)/1000;
const LAM={status:'ok',alerts:[
  {activePeriod:{start:sec('2026-12-13T05:00:00Z'),end:sec('2026-12-13T10:00:00Z')},headerText:'E LINE',descriptionText:'E Line trains run every 20 minutes due to maintenance.',effect:'MODIFIED_SERVICE',informedEntities:[{routeId:'804'}]},
  {activePeriod:{start:sec('2026-12-13T05:00:00Z'),end:null},headerText:'EXPO PARK/USC STATION',descriptionText:'No E Line service at Expo Park/USC. Use Jefferson/USC.',effect:'NO_SERVICE',informedEntities:[{routeId:'804',stopId:'80125'}]},
  {activePeriod:{start:sec('2026-12-13T05:00:00Z'),end:null},headerText:'HISTORIC BROADWAY STATION',descriptionText:'Escalators may be unavailable.',effect:'ACCESSIBILITY_ISSUE',informedEntities:[{routeId:'804',stopId:'81402'}]},
  {activePeriod:{start:sec('2026-10-01T00:00:00Z'),end:null},headerText:'J LINE 910/950',descriptionText:'Northbound buses detour. All regular stops will be served.',effect:'DETOUR',informedEntities:[{routeId:'910'}]},
  {activePeriod:{start:sec('2026-12-20T00:00:00Z'),end:sec('2026-12-21T00:00:00Z')},headerText:'E LINE',descriptionText:'Later work.',effect:'REDUCED_SERVICE',informedEntities:[{routeId:'804'}]},
  {activePeriod:{start:sec('2026-12-13T05:00:00Z'),end:null},headerText:'A LINE',descriptionText:'Other line.',effect:'NO_SERVICE',informedEntities:[{routeId:'801'}]},
]};

test('LA Metro: E Line changes that evening, a closure at Expo Park/USC closes the train',async()=>{
  const from=evening(LA);
  const notices=A.readLaMetro(LAM,LA.liveAlerts,from,from+3*3600000,'x');
  const texts=notices.map(notice=>notice.text[0]);
  assert.equal(notices.length,2);
  assert.equal(notices[0].warn,false,'closure first');
  assert.match(texts[0],/Expo Park\/USC/);
  assert.ok(texts.some(text=>/every 20 minutes/.test(text)));
  assert.ok(!texts.some(text=>/Escalators|detour|Later work|Other line/i.test(text)));
  const urls=[];
  const live=await A.load(LA,{date:DATE,end:END,isoAt:(d,m)=>O.isoAt(d,m,LA.zone),
    fetcher:async url=>{urls.push(url);return {ok:true,json:async()=>LAM};}});
  assert.equal(urls[0],'https://citybranch.onrender.com/api/alerts/lametro');
  assert.equal(live.status,'ok');
  assert.equal(live.notices[0].link,LA.links.metro);
  const result=T.plan({date:DATE,end:END,window:windowOf(every(6,'east')),route:LA,live:live.notices});
  assert.equal(result.options.find(option=>option.id==='eline').available,false);
});

// IDFM PRIM disruptions, as the Render API passes them on (periods already in milliseconds).
const ms=iso=>Date.parse(iso);
const IDFM={status:'ok',
  lines:[
    {id:'line:IDFM:C01743',impactedObjects:[{type:'line',id:'line:IDFM:C01743',name:'B',disruptionIds:['b1','b2']}]},
    {id:'line:IDFM:C01383',impactedObjects:[{type:'stop_area',id:'stop_area:IDFM:1',name:'Saint-Denis - Porte de Paris',disruptionIds:['m1']},
      {type:'stop_area',id:'stop_area:IDFM:2',name:'Châtillon - Montrouge',disruptionIds:['m2']}]},
  ],
  disruptions:[
    {id:'b1',periods:[[ms('2026-12-12T20:00:00Z'),ms('2026-12-13T03:00:00Z')]],severity:'BLOQUANTE',cause:'PERTURBATION',title:'RER B : trafic interrompu',message:'<p>Trafic interrompu entre Gare du Nord et La Plaine - Stade de France.</p>'},
    {id:'b2',periods:[[ms('2026-12-12T20:00:00Z'),ms('2026-12-13T03:00:00Z')]],severity:'INFORMATION',cause:'INFORMATION',title:'Info',message:'Bonnes fêtes.'},
    {id:'m1',periods:[[ms('2026-12-12T20:00:00Z'),ms('2026-12-13T03:00:00Z')]],severity:'PERTURBEE',cause:'PERTURBATION',title:'Métro 13',message:'Trafic ralenti à Saint-Denis - Porte de Paris.'},
    {id:'m2',periods:[[ms('2026-12-12T20:00:00Z'),ms('2026-12-13T03:00:00Z')]],severity:'BLOQUANTE',cause:'TRAVAUX',title:'Métro 13',message:'Station Châtillon - Montrouge fermée, travaux.'},
  ]};

test('IDFM: a blocking RER B message at La Plaine closes it; works elsewhere on line 13 are left out',async()=>{
  const from=evening(PARIS);
  const notices=A.readIdfm(IDFM,PARIS.liveAlerts,from,from+3*3600000,'x');
  assert.equal(notices.length,2);
  assert.deepEqual(notices[0].modes,['rerB']);
  assert.equal(notices[0].warn,false);
  assert.doesNotMatch(notices[0].text[0],/<p>/);
  assert.deepEqual(notices[1].modes,['m13']);
  assert.equal(notices[1].warn,true);
  // Another evening: nothing.
  const later=from+7*86400000;
  assert.equal(A.readIdfm(IDFM,PARIS.liveAlerts,later,later+3*3600000,'x').length,0);
  // No PRIM key on the server yet: the page says the alerts could not be read.
  const off=await A.load(PARIS,{date:DATE,end:END,isoAt:(d,m)=>O.isoAt(d,m,PARIS.zone),fetcher:async()=>({ok:true,json:async()=>({status:'off'})})});
  assert.equal(off.status,'failed');
  const live=await A.load(PARIS,{date:DATE,end:END,isoAt:(d,m)=>O.isoAt(d,m,PARIS.zone),fetcher:async()=>({ok:true,json:async()=>IDFM})});
  const result=T.plan({date:DATE,end:END,window:windowOf(every(4,'east')),route:PARIS,live:live.notices});
  assert.equal(result.options.find(option=>option.id==='rerB').available,false);
  assert.equal(result.options.find(option=>option.id==='m13').available,true);
});

// ODPT Toei train information: no status means no trouble.
const odpt=(railway,status,text)=>({'odpt:railway':railway,...(status?{'odpt:trainInformationStatus':{ja:status}}:{}),'odpt:trainInformationText':{ja:text}});
const ODPT=[
  odpt('odpt.Railway:Toei.Oedo',null,'現在、１５分以上の遅延はありません。'),
  odpt('odpt.Railway:Toei.Asakusa','運転見合わせ','人身事故の影響で、運転を見合わせています。'),
];

test('ODPT: only the Ōedo Line, only when the evening is close; a suspension closes it',async()=>{
  assert.equal(A.readOdpt(ODPT,TOKYO.liveAlerts,'x').length,0,'normal service and other lines say nothing');
  const stopped=A.readOdpt([odpt('odpt.Railway:Toei.Oedo','運転見合わせ','信号故障の影響で、全線で運転を見合わせています。')],TOKYO.liveAlerts,'x');
  assert.equal(stopped[0].warn,false);
  assert.deepEqual(stopped[0].modes,['oedo']);
  const elsewhere=A.readOdpt([odpt('odpt.Railway:Toei.Oedo','運転見合わせ','光が丘～練馬間で運転を見合わせています。')],TOKYO.liveAlerts,'x');
  assert.equal(elsewhere[0].warn,true,'a section away from the stadium only warns');
  const delay=A.readOdpt([odpt('odpt.Railway:Toei.Oedo','遅延','車両点検の影響で、遅れが出ています。')],TOKYO.liveAlerts,'x');
  assert.equal(delay[0].warn,true);
  const from=evening(TOKYO);
  let calls=0;
  const fetcher=async()=>{calls++;return {ok:true,json:async()=>ODPT};};
  const far=await A.load(TOKYO,{date:DATE,end:END,isoAt:(d,m)=>O.isoAt(d,m,TOKYO.zone),fetcher,now:from-2*86400000});
  assert.equal(far.status,'none');assert.equal(calls,0,'status now says nothing about an evening two days away');
  const near=await A.load(TOKYO,{date:DATE,end:END,isoAt:(d,m)=>O.isoAt(d,m,TOKYO.zone),fetcher,now:from-3600000});
  assert.equal(near.status,'ok');assert.equal(calls,2,'the public Toei answer and the server’s keyed one');
});

const TD=`<?xml version='1.0' encoding='utf-8'?><body xmlns='http://data.one.gov.hk/td'>
<message><msgID>1</msgID><CurrentStatus>2</CurrentStatus><ChinText>宋皇臺道(往九龍城方向)近承啟道的部份行車線現已封閉。</ChinText><EngText>Part of the lanes of Sung Wong Toi Road (Kowloon City bound) near Shing Kai Road is closed.</EngText></message>
<message><msgID>2</msgID><CurrentStatus>3</CurrentStatus><ChinText>太子道東已解封。</ChinText><EngText>Prince Edward Road East is re-opened.</EngText></message>
<message><msgID>3</msgID><CurrentStatus>1</CurrentStatus><ChinText>界限街交通繁忙。</ChinText><EngText>Boundary Street is busy.</EngText></message>
</body>`;

test('Transport Department: news about the roads by Kai Tak warns the road ways, in English and Chinese',async()=>{
  const notices=A.readHktd(TD,'',HK.liveAlerts,'x');
  assert.equal(notices.length,1);
  assert.deepEqual(notices[0].modes,['rideshare','drive']);
  assert.equal(notices[0].warn,true);
  assert.match(notices[0].text[0],/Sung Wong Toi Road/);
  assert.match(notices[0].text[1],/宋皇臺道/);
  const from=evening(HK);
  const urls=[];
  const live=await A.load(HK,{date:DATE,end:END,isoAt:(d,m)=>O.isoAt(d,m,HK.zone),now:from-1800000,
    fetcher:async url=>{urls.push(url);return {ok:true,text:async()=>TD};}});
  assert.deepEqual(urls,[HK.liveAlerts.url.en,HK.liveAlerts.url.zh]);
  assert.equal(live.notices[0].link,HK.links.td);
});

test('route answers name MTR and Tokyo lines in the page language, and a whole walk is called walking',()=>{
  const name=(route,agency,line)=>route.railNames.find(([pattern])=>new RegExp(pattern,'i').test(agency+' '+line))?.[1];
  assert.equal(name(HK,'MTR','TML'),'modeTml');
  assert.equal(name(HK,'MTR','EAL'),'modeEal');
  assert.equal(name(TOKYO,'JR East','JB'),'modeJr');
  assert.equal(name(TOKYO,'Toei','E'),'modeOedo');
  assert.equal(name(TOKYO,'Tokyo Metro','G'),'modeGinza');
  assert.equal(name(TOKYO,'JR East','JC'),undefined);
  assert.equal(name(LA,'Metro - Los Angeles','Metro E Line'),'modeEline');
  for(const route of [PARIS,LA,HK,TOKYO])for(const [,key] of route.railNames)assert.equal(route.words[key]?.length,6,route.venue+' '+key);
  const ui=fs.readFileSync(path.join(__dirname,'../dist/trip-ui.js'),'utf8');
  assert.match(ui,/id==='walk'\?say\('modeWalk'\)/);
  assert.match(ui,/RAIL\|SUBWAY\|METRO\|TRAM\/\.test\(leg\.mode\)&&R\.venue!=='toronto'/);
});

test('Stade de France and the Coliseum leave out trips starting on a bus by the closed streets',()=>{
  assert.equal(PARIS.noBusWithin,900);
  assert.equal(LA.noBusWithin,900);
  // The J Line stop is far enough away to stay a way of its own.
  const [x,y]=LA.places.jline.at, [fx,fy]=LA.places.field.at;
  assert.ok(Math.hypot((x-fx)*92000,(y-fy)*111000)>900);
});

test('ODPT with the server key: JR East and Tokyo Metro trouble at the stadium stations, named by operator',async()=>{
  const item=(operator,railway,status,text)=>({'odpt:operator':'odpt.Operator:'+operator,'odpt:railway':'odpt.Railway:'+railway,
    ...(status?{'odpt:trainInformationStatus':{ja:status}}:{}),'odpt:trainInformationText':{ja:text}});
  const keyed={status:'ok',items:[
    item('JR-East','JR-East.ChuoSobuLocal','運転見合わせ','人身事故の影響で、三鷹～千葉駅間の上下線で運転を見合わせています。'),
    item('TokyoMetro','TokyoMetro.Ginza','遅延','信号確認の影響で、銀座線に遅れが出ています。'),
    item('TokyoMetro','TokyoMetro.Marunouchi','運転見合わせ','丸ノ内線は運転を見合わせています。'),
    item('JR-East','JR-East.ChuoSobuLocal','平常運転','平常どおり運転しています。'),
  ]};
  const from=evening(TOKYO);
  const urls=[];
  const fetcher=answer=>async url=>{urls.push(url);return {ok:true,json:async()=>url.includes('api-public')?ODPT:answer};};
  const live=await A.load(TOKYO,{date:DATE,end:END,isoAt:(d,m)=>O.isoAt(d,m,TOKYO.zone),fetcher:fetcher(keyed),now:from-3600000});
  assert.deepEqual(urls.sort(),[TOKYO.liveAlerts.url,'https://citybranch.onrender.com/api/alerts/odpt'].sort());
  assert.equal(live.source,'Toei, JR East, Tokyo Metro');
  assert.equal(live.notices.length,2,'the Marunouchi Line and normal service say nothing');
  const jr=live.notices.find(notice=>notice.modes[0]==='jr');
  assert.equal(jr.warn,false,'Mitaka to Chiba takes in Sendagaya');
  assert.equal(jr.source,'JR East');
  assert.equal(jr.link,TOKYO.links.jr);
  const ginza=live.notices.find(notice=>notice.modes[0]==='ginza');
  assert.equal(ginza.warn,true);assert.equal(ginza.source,'Tokyo Metro');assert.equal(ginza.link,TOKYO.links.metro);
  const read=(railway,text)=>A.readOdpt([item(railway.startsWith('JR')?'JR-East':'TokyoMetro',railway,'運転見合わせ',text)],
    {...TOKYO.liveAlerts,railwayPatterns:TOKYO.liveAlerts.keyed.railways},'x')[0].warn;
  assert.equal(read('JR-East.ChuoSobuLocal','御茶ノ水～千駄ケ谷駅間で運転を見合わせています。'),false,'names Sendagaya');
  assert.equal(read('JR-East.ChuoSobuLocal','錦糸町～千葉駅間で運転を見合わせています。'),true,'east of Sendagaya only');
  assert.equal(read('TokyoMetro.Ginza','渋谷～青山一丁目駅間で運転を見合わせています。'),false,'takes in Gaiemmae');
  assert.equal(read('TokyoMetro.Ginza','上野～浅草駅間で運転を見合わせています。'),true);
  // No key on the server: Toei only, and the page names only Toei.
  const off=await A.load(TOKYO,{date:DATE,end:END,isoAt:(d,m)=>O.isoAt(d,m,TOKYO.zone),fetcher:fetcher({status:'off'}),now:from-3600000});
  assert.equal(off.status,'ok');assert.equal(off.source,'Toei');assert.equal(off.notices.length,0);
});

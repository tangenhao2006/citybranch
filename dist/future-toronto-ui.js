'use strict';

(() => {
  const $id=id=>document.getElementById(id);
  const {words,localWords}=CityFutureWords;
  const letters=['a','b','c'];
  const dateField=$id('future-date');
  const form=$id('future-form');
  const panel=$id('future-panel');
  const selectEvent=$id('future-event');
  const citySelect=$id('future-city');
  // venueId: the chosen venue (a city's first venue has the city's id, a second one
  // "<city>-<name>"); cityId: its city, for the data window, weather, works and names.
  let venueId='toronto',cityId='toronto',site=CityFutureVenues.layout(venueId);
  // BMO Field keeps its own Toronto model (GO timetable, TTC, street graph, ride records).
  const isToronto=()=>venueId==='toronto';
  const isSecond=()=>CityFutureVenues.isSecond(venueId);
  const hasRideData=()=>isToronto()||venueId==='newyork';
  const empty={status:'unavailable'};
  const locale=()=>$id('language').value;
  const t=key=>((venueId==='newyork'&&key==='rideAutomatic'&&words.nyRideAutomatic)||(!isToronto()&&localWords[key])||words[key])?.[Math.max(0,['en','zh','fr','es','ru','ar'].indexOf(locale()))]??key;
  const value=name=>$id('future-'+name).value;
  const n=value=>new Intl.NumberFormat(locale(),{maximumFractionDigits:1}).format(value);
  const localDate=date=>new Intl.DateTimeFormat('sv-SE',{timeZone:site.zone}).format(date);
  const time=minute=>new Intl.DateTimeFormat(locale(),{timeZone:'UTC',hour:'2-digit',minute:'2-digit',hourCycle:'h23'})
    .format(new Date(Date.UTC(2020,0,1,0,minute)));
  function departureClock(date,minute){
    if(minute<1440||!date)return time(minute);
    const nextDate=new Date(Date.parse(date+'T00:00:00Z')+minute*60000).toISOString().slice(0,10);
    return '\u2066'+nextDate+' '+time(minute)+'\u2069';
  }
  const replay=CityFutureReplay.create({t,n,clock:departureClock});
  const stamp=source=>new Intl.DateTimeFormat(locale(),{timeZone:site.zone,dateStyle:'short',timeStyle:'short'}).format(new Date(source));
  const list=(id,text)=>$id(id).replaceChildren(...text.map(line=>{
    const element=document.createElement('li');
    element.textContent=line;
    return element;
  }));
  let current=null, autoRun=false, events=[],eventsLoaded=false,statusKey='',parseKey='',dirty=false,requestId=0;
  let route=CityFutureVenues.roadRoute(venueId,{},10);
  // Other stations near the venue (future-stations.js, from the attendee page's venue data).
  const stationLines=()=>isToronto()||typeof CityFutureStations==='undefined'?[]:CityFutureStations.lines(venueId);
  const stationName=line=>CityFutureStations.label(venueId,line,locale());
  let data={rail:empty,roads:empty,weather:empty};

  function setStatus(key){
    statusKey=key;
    $id('future-status').textContent=t(key);
  }

  // The folded "Advanced assumptions" heading still says what will be compared.
  function summarizeAssumptions(){
    const values={people:value('people'),a:value('fleet-a'),b:value('fleet-b'),c:value('fleet-c')};
    $id('future-advanced-summary').textContent=t('advancedSummary').replace(/\{(\w+)\}/gu,(match,name)=>values[name]??match);
  }

  function translatedOptions(select,keys,initial){
    const saved=select.value||initial;
    select.replaceChildren(...keys.map(key=>new Option(t(key),key)));
    select.value=saved;
  }

  function translate(){
    for(const node of document.querySelectorAll('[data-future]'))node.textContent=t(node.dataset.future);
    for(const node of document.querySelectorAll('[data-future-shared]'))node.textContent=CityI18n.message(locale(),node.dataset.futureShared);
    reportStatus('');
    // Venues grouped by city, the city's first venue first.
    citySelect.replaceChildren(...CityFutureVenues.groups().map(([city,ids])=>{
      const group=document.createElement('optgroup');
      group.label=CityVenues.name(city,locale());
      group.append(...ids.map(id=>new Option(CityFutureVenues.venueLabel(id,locale()),id)));
      return group;
    }));
    citySelect.value=venueId;
    for(const letter of letters){
      translatedOptions($id('future-weather-'+letter),['dry','light','rain','snow','forecast','history'],isToronto()?'snow':'history');
      if(letter!=='a'){
        translatedOptions($id('future-ttc-'+letter),['same','on','off'],'same');
        translatedOptions($id('future-station-'+letter),['same','on','off'],'same');
      }
    }
    const venueName=CityFutureVenues.displayName(site.venue,locale());
    $id('future-venue-heading').textContent=venueName+' · '+CityVenues.name(cityId,locale());
    $id('future-rail-title').textContent=CityFutureVenues.railName(site.venue,locale());
    $id('future-rail-link').href=site.rail;
    $id('future-rail-link').textContent=isToronto()?'Metrolinx GTFS · Access and Use Agreement':t('operatorSource');
    $id('future-road-panel').hidden=!isToronto()&&venueId!=='london';
    // Riders at the other stations queue for their trains, so the flat other-transit wait does not apply.
    $id('future-ttc-wait').closest('label').hidden=stationLines().length>0;
    $id('future-road-title').textContent=isToronto()?'Toronto RoDARS':'TfL';
    $id('future-road-link').href=isToronto()?'https://open.toronto.ca/dataset/road-restrictions/':'https://api.tfl.gov.uk/';
    $id('future-road-link').textContent=isToronto()?'City of Toronto · Road Restrictions':'Transport for London · Road Disruptions';
    $id('future-calendar-link').href=isToronto()?'https://www.explace.on.ca/upcoming-events/':site.venue.source;
    $id('future-calendar-link').textContent=t(isToronto()?'calendar':'venueInfo');
    for(const element of panel.querySelectorAll('[data-toronto-only]'))element.hidden=!isToronto();
    for(const element of panel.querySelectorAll('[data-local-only],#future-local-estimates,#future-local-coverage'))element.hidden=isToronto();
    for(const element of panel.querySelectorAll('[data-modeled-rides]'))element.hidden=hasRideData();
    $id('future-ride-evidence').hidden=!hasRideData();
    $id('future-ride-method').textContent=t(isToronto()?'rideMethod':'nyRideMethod');
    $id('future-ride-link').href=isToronto()?'https://open.toronto.ca/dataset/private-transportation-companies-summary-and-trip-data/':'https://data.cityofnewyork.us/d/nt46-nv3c';
    $id('future-ride-link').textContent=isToronto()?'Toronto Open Data · PTC trips':'NYC TLC · High-volume FHV trips';
    $id('future-match-link').href=isToronto()?'https://www.toronto.ca/news/torontos-fifa-world-cup-2026-final-match-schedule-is-now-available/':'https://www.mlb.com/mets/schedule/2025-06';
    $id('future-match-link').textContent=isToronto()?'2026 Toronto match schedule':'MLB · New York Mets schedule';
    updateCalendar();
    $id('future-parse-status').textContent=t(parseKey);
    setStatus(statusKey);
    $id('future-map').setAttribute('aria-label',t('mapLabel'));
    $id('future-map-osm').hidden=isToronto();
    $id('future-map-external').href=CityFutureVenues.googleMapsURL(site);
    drawMap();
    showSources();
    if(current)showResults();
    else showStations();
    replay.translate();
    summarizeAssumptions();
  }

  function updateCalendar(){
    const chosen=selectEvent.value;
    selectEvent.replaceChildren(new Option(t('custom'),''),
      ...events.map((event,index)=>new Option(event.title+' · '+event.first+(event.last===event.first?'':' – '+event.last),String(index))));
    selectEvent.value=chosen;
    $id('future-event-field').hidden=!isToronto()||!events.length;
  }

  // Static data published by GitHub Actions first, the Render API as a fallback (data-source.js).
  function get(file,api){
    return CityDataSource.load({file,api,timeout:cityId==='paris'?65000:30000});
  }

  async function open(){
    if(typeof commandBusy!=='undefined'&&commandBusy)return;
    if(typeof setPlaying==='function')setPlaying(false);
    $id('city-sandbox').hidden=true;
    panel.hidden=false;
    $id('future-title').focus({preventScroll:true});
    window.scrollTo(0,0);
    runDefaults();
    if(isToronto()&&!eventsLoaded){
      eventsLoaded=true;
      const source=await get(CityDataSource.eventsPath,'toronto/events');
      if(source?.status==='ok'){
        events=source.items;
        updateCalendar();
      }else eventsLoaded=false;
    }
  }

  // Opening Future events (or switching city) shows a result for the default plans right away;
  // the assumptions stay folded until the planner wants to change them.
  function runDefaults(){
    if(current||statusKey==='loading')return;
    autoRun=true;
    form.requestSubmit();
  }

  function changed(){
    summarizeAssumptions();
    if(!current&&statusKey!=='loading')return;
    dirty=true;
    if(statusKey!=='loading')setStatus('stale');
  }

  function parse(){
    const input=CityFutureToronto.readScenario(value('scenario'));
    parseKey=Object.keys(input).length?'parsed':'noParse';
    $id('future-parse-status').textContent=t(parseKey);
    if(input.people!==undefined)$id('future-people').value=input.people;
    if(input.date){dateField.value=input.date;selectEvent.value='';}
    if(input.time)$id('future-time').value=input.time;
    if(input.ttc!==undefined)$id(isToronto()?'future-ttc':'future-rail-open').checked=input.ttc;
    if(input.weather)for(const letter of letters)$id('future-weather-'+letter).value=input.weather;
    if(parseKey==='parsed')changed();
  }

  function range(field,min,max){
    const text=CityFutureToronto.normalizeNumbers(value(field)).trim()
      .replace(/(\d)[, .\u202f](?=\d{3}(?:\D|$))/gu,'$1');
    const match=text.match(/^(\d+)\s*(?:[-–—~至]\s*(\d+))?$/u);
    if(!match)return null;
    const a=Number(match[1]),b=Number(match[2]??match[1]);
    return a>=min&&b<=max&&a<=b?[a,b]:null;
  }

  function gates(field){
    const split=CityFutureToronto.normalizeNumbers(value(field)).trim().split(/\s*\/\s*/u);
    return split.length===3&&split.every(x=>/^\d{1,3}$/u.test(x))&&split.reduce((sum,x)=>sum+Number(x),0)===100?
      split.map(Number):null;
  }

  function readForm(){
    const people=range('people',1,100000),release=range('release',1,180);
    const goSeats=range('go-seats',0,2000),shuttleSeats=range('seats',1,150);
    const splits=[gates('gates'),gates('gates2')];
    const [railShare,ttcShare,shuttleShare,carShare,rideShare,eastbound]=
      ['rail','ttc-share','shuttle-share','car-share','ride-share','east'].map(field=>Number(value(field)));
    const [hour,minute]=value('time').split(':').map(Number);
    const fleets=letters.map(letter=>range('fleet-'+letter,0,200));
    if(!people||!release||!goSeats||!shuttleSeats||splits.includes(null)||fleets.includes(null)||
      railShare+ttcShare+shuttleShare+carShare+rideShare>100||!dateField.value||!Number.isInteger(hour+minute))return null;
    const road=Object.fromEntries(Object.entries({
      carOccupancy:'car-occupancy',carRelease:'car-release',rideOccupancy:'ride-occupancy',
      roadCapacity:'road-capacity',ttcWait:'ttc-wait'
    }).map(([key,field])=>[key,Number(value(field))]));
    const base={...road,railShare,ttcShare,shuttleShare,carShare,rideShare,eastbound,start:hour*60+minute,
      railOpen:isToronto()||$id('future-rail-open').checked,
      rideWait:Number(value('local-ride-wait')),ridePickups:Number(value('local-ride-rate')),
      horizon:240,date:dateField.value,ttc:$id('future-ttc').checked};
    const lines=stationLines();
    if(lines.length)base.lines=lines;
    return {
      cityId,venueId,headway:Number(value('headway')),lastRail:value('last-rail'),roadMinutes:Number(value('road-minutes')),
      cases:[0,1].map(i=>({...base,people:people[i],release:release[i],goSeats:goSeats[1-i],
        shuttleSeats:shuttleSeats[1-i],gates:splits[i]})),
      plans:[1,0].map(i=>letters.map((letter,index)=>{
        const ttc=index===0?'same':value('ttc-'+letter);
        const station=isToronto()||index===0?'same':value('station-'+letter);
        return {fleet:fleets[index][i],weather:value('weather-'+letter),ttc:ttc==='same'?base.ttc:ttc==='on',
          railOpen:station==='same'?base.railOpen:station==='on',
          redirect:index===0?0:Number(value('redirect-'+letter))};
      }))
    };
  }

  async function submit(event){
    event.preventDefault();
    const automatic=autoRun;
    autoRun=false;
    if($id('future-scenario').value!==lastDescription)applyDescription();
    const input=readForm();
    if(!input){setStatus('invalid');return;}
    const [base]=input.cases;
    const revision=++requestId;
    const button=$id('future-run');
    button.disabled=true;
    dirty=false;
    setStatus('loading');
    replay.reset();
    reportStatus('');
    $id('future-results').hidden=true;
    const query=new URLSearchParams({city:input.cityId,date:base.date,start:String(base.start)});
    // Planned works (operators' own feeds) and the road exit time with traffic (Google / AMap
    // through the server) are read beside the window.
    const [result,works,traffic]=await Promise.all([get(CityDataSource.windowPath(input.cityId,base.date,base.start),'future/window?'+query),
      // Planned works are read for the first venue's station only; a second venue has none.
      isSecond()?null:CityFutureWorks.load(input.cityId,{date:base.date,start:base.start,horizon:base.horizon,zone:site.zone}).catch(()=>null),
      CityDataSource.load({api:'future/drive?'+new URLSearchParams({city:input.venueId,date:base.date,start:String(base.start)}),timeout:cityId==='paris'?65000:30000})]);
    if(revision!==requestId)return;
    button.disabled=false;
    if(result?.clockChange){current=null;setStatus('clockChange');return;}
    data=result||{rail:empty,roads:empty,weather:empty};
    data.traffic=traffic?.status?traffic:{status:'off',reason:'server'};
    const railStatus=data.rail.status;
    // A second venue's station has no timetable of its own: the data window's trains are the
    // first venue's, so its trains always follow the frequency and last train in the form.
    if(!isToronto()&&input.headway>0&&(isSecond()||!['ok','regular','headway','partial'].includes(railStatus))){
      const [hour,minute]=input.lastRail.split(':').map(Number);
      let last=hour*60+minute;
      if(last<360&&base.start>=1080)last+=1440;
      data.rail={...CityFutureVenues.assumedRail(base.start,base.horizon,input.headway,last),sourceStatus:railStatus};
    }
    if(isToronto())data.rail=CityFutureVenues.torontoRail(data.rail,base.start,base.horizon);
    else data.rail=CityFutureWorks.apply(data.rail,works);
    data.seasonal=CityFutureVenues.seasonalRain(cityId,base.date,base.start,base.horizon);
    route=CityFutureVenues.roadRoute(venueId,data.roads,input.roadMinutes,data.traffic);
    const weatherChanges=[];
    for(const plans of input.plans){
      for(const [i,plan] of plans.entries()){
        const effective=CityFutureVenues.scenarioWeather(plan.weather,data.weather.status,Boolean(data.seasonal));
        if(effective!==plan.weather&&plans===input.plans[0])weatherChanges.push([letters[i].toUpperCase(),effective]);
        plan.weather=effective;
      }
    }
    const weatherStatus=weatherChanges.length?'weatherFallback':null;
    data.weatherChanges=weatherChanges;
    drawMap();
    showSources();
    const rideHistory=hasRideData()?CityFutureRideHistory.estimate(isToronto()?CityTorontoRideData:CityNYCRideData,base):null;
    current={...input,rideHistory,results:input.cases.map((a,i)=>CityFutureToronto.compare(
      {...a,rideProfile:rideHistory?.cases[i]}, {...data,shuttle:route,historyWeather:data.seasonal?.kinds[i]},input.plans[i]))};
    showResults();
    const firstShow=$id('future-results').hidden;
    $id('future-results').hidden=false;
    // Plain-language lines first, then the A/B/C table rows.
    if(firstShow)CityMotion.enter([...$id('future-insight').children,...$id('future-result-rows').rows],{y:8,stagger:.04});
    replay.install(current,route,data.rail.status,site);
    setStatus(dirty?'stale':weatherStatus||(result?'ready':'static'));
    $id('future-defaults-note').hidden=!automatic;
    if(!panel.hidden&&!automatic)$id('future-results-title').focus();
  }

  function showSources(){
    const {rail,roads,weather}=data;
    const usingMet=weather.provider==='met-no';
    const eccc=cityId==='toronto'; // Toronto's data window reads Environment Canada for every venue
    $id('future-weather-title').textContent=eccc?'ECCC':usingMet?'MET Norway':'Open-Meteo';
    $id('future-weather-link').href=eccc?'https://api.weather.gc.ca/collections/citypageweather-realtime':
      usingMet?'https://docs.api.met.no/doc/TermsOfService.html':'https://open-meteo.com/en/docs';
    $id('future-weather-link').textContent=eccc?'Environment and Climate Change Canada':
      usingMet?'MET Norway · CC BY 4.0':'Open-Meteo';
    const span=(id,source,suffix='')=>{
      $id(id).textContent=t(source.status==='headway'?'headwaySource':source.status)+(suffix?' · '+suffix:'')+(source.fetched?' · '+stamp(source.fetched):'');
    };
    span('future-rail-state',rail,rail.first?rail.first+' – '+rail.last:'');
    span('future-roads-state',roads);
    span('future-weather-state',weather,weather.issued?stamp(weather.issued):'');
    $id('future-snapshot').textContent=isToronto()?'Toronto Centreline · '+CityTorontoStreets.collected:
      'OpenStreetMap · '+site.streets.collected;
    $id('future-local-coverage').textContent=t(venueId==='london'?'londonSourceNote':venueId==='newyork'?'nyCoverage':'localSourceNote');
    const trains=(rail.departures||[]).map(train=>departureClock(data.date,train.minute)+' · '+t(train.direction)+' · '+(train.headsign?CityPlaceNames.local(train.headsign,locale()):$id('future-rail-title').textContent));
    if(rail.kind==='regular')trains.unshift(t('regularNote'));
    if(rail.sourceStatus==='updating')trains.unshift(t('updating'));
    if(rail.kind==='headway')trains.unshift(t('headwayDataNote'));
    for(const note of railNotes(rail))trains.unshift(t(note).replace('{source}',rail.works?.source||''));
    trains.unshift(...worksLines(rail.works));
    if(rail.live?.length)trains.unshift(t('liveArrivals')+' · '+rail.live.map(train=>
      departureClock(data.date,train.minute)+' '+CityPlaceNames.local(train.headsign,locale())).join(' / '));
    if(rail.kind==='live')trains.unshift(t('liveNote'));
    list('future-trains',trains.length?trains:rail.status==='ok'?[t('noTrains')]:[]);
    const report=(roads.items||[]).map(item=>[
      item.description||item.name,t(item.closed?'closure':'restriction'),
      ...(roads.kind==='context'?[]:[t(item.planned?'planned':'unplanned')]),
      item.intervals.map(([a,b])=>stamp(a)+' – '+stamp(b)).join(', ')
    ].join(' · '));
    if(route.status==='blocked')report.unshift(t('blocked'));
    list('future-restrictions',report.length?report:roads.status==='ok'?[t(roads.kind==='context'?'noTflRestrictions':'noRestrictions')]:[]);
    const hours=(weather.hours||[]).map(hour=>stamp(hour.at)+' · '+(hour.condition?.[locale()]||hour.condition?.en||
      (usingMet?n(hour.precipitation)+' mm':n(hour.rain)+' mm / '+n(hour.snow)+' cm'))+' · '+t(hour.kind));
    if(data.weatherChanges?.length)hours.unshift(t('weatherFallback')+' · '+
      data.weatherChanges.map(([plan,kind])=>plan+' '+t(kind)).join(' / '));
    if(weather.status==='ok')hours.unshift(t('forecastBasis'));
    if(data.seasonal)hours.push(t('historyNote')+' · '+n(data.seasonal.sample)+' · '+data.seasonal.kinds.map(t).join(' / '));
    list('future-hours',hours);
    showTraffic();
    const speed=(route.samples||[]).map(sample=>[
      sample.name,sample.date,sample.speed===null?'—':n(sample.speed)+' km/h',
      sample.volume===null?'—':n(sample.volume)+' '+t('vehicles')+'/24 h'
    ].join(' · '));
    const counts=(route.counts||[]).map(sample=>[
      sample.name,sample.date,n(sample.vehicles)+' '+t('vehicles'),n(sample.pedestrians)+' '+t('pedestrians'),n(sample.hours)+' h'
    ].join(' · '));
    list('future-counts',[...speed,...counts]);
    showStations();
  }

  // The other nearby stations: their assumed service, then (after a run) how each one did in plan A.
  function showStations(){
    const lines=stationLines();
    $id('future-stations-panel').hidden=!lines.length;
    if(!lines.length)return;
    const fill=(key,values)=>t(key).replace(/\{(\w+)\}/gu,(match,name)=>values[name]??match);
    const text=lines.map(line=>fill('stationLine',{name:stationName(line),walk:n(line.walk),every:n(line.every),
      seats:n(line.seats),last:line.last==null?t('stationAllNight'):departureClock(data.date||dateField.value,line.last),
      share:n(Math.round(line.share*100))}));
    for(const [caseIndex,results] of (current?.results||[]).entries()){
      for(const item of results[0].lines||[]){
        const line=lines.find(entry=>entry.id===item.id);
        if(line)text.push(fill('stationResult',{case:'A · '+t(caseIndex?'higher':'lower'),name:stationName(line),
          boarded:n(item.boarded),peak:n(item.peak)}));
      }
    }
    list('future-stations',text);
  }

  // Where the shuttle, ride-hail and car exit time came from: Google / AMap traffic or the assumption.
  function showTraffic(){
    const traffic=data.traffic;
    const amap=['beijing','shanghai'].includes(cityId);
    $id('future-traffic-link').href=amap?'https://lbs.amap.com/api/webservice/guide/api/direction':'https://developers.google.com/maps/documentation/routes';
    $id('future-traffic-link').textContent=t(amap?'trafficAmap':'trafficGoogle');
    const fill=(key,values)=>t(key).replace(/\{(\w+)\}/gu,(match,name)=>values[name]??match);
    if(!traffic){$id('future-traffic-state').textContent='';list('future-traffic',[]);return;}
    if(traffic.status==='ok'){
      $id('future-traffic-state').textContent=t('ok')+(traffic.fetched?' · '+stamp(traffic.fetched):'');
      const lines=[fill('trafficUsed',{out:n(traffic.outbound),back:n(traffic.return),km:n(traffic.km??0),
        at:new Intl.DateTimeFormat(locale(),{timeZone:site.zone,weekday:'short',month:'short',day:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(traffic.depart))})];
      if(traffic.standIn)lines.push(t('trafficStandIn'));
      if(isToronto())lines.push(t('trafficTorontoUsed'));
      list('future-traffic',lines);
      return;
    }
    let reasons={};
    try{reasons=JSON.parse(t('trafficReasons'));}catch{/* keep the code */}
    const reason=reasons[traffic.reason]||reasons.server;
    $id('future-traffic-state').textContent=t('unavailable');
    list('future-traffic',[fill(isToronto()?'trafficTorontoOff':'trafficOff',{reason,min:n(Number(value('road-minutes')))})]);
  }

  // Notes that explain a GO closure or a timetable gap. Shown with the sources and under the result.
  function railNotes(rail){
    const notes=[];
    if(rail.worksClosed)notes.push('worksClosed');
    else if(rail.suspended)notes.push('railSuspended');
    if(rail.worksLineClosed)notes.push('worksLineClosed');
    if(rail.worksLineUnknown)notes.push('worksLineUnknown');
    const works=rail.works;
    if(works?.status==='ok'&&!works.closed.length&&works.items.length)notes.push('worksWarn');
    if(works?.status==='failed')notes.push('worksFailed');
    if(rail.kind==='estimate')notes.push('railEstimated');
    if(rail.stale)notes.push('railStale');
    return notes;
  }

  // The operator's own words for each planned work on the station's lines (in English), or one line
  // saying none were found, could not be read, or that this city has no planned works feed.
  function worksLines(works){
    if(!works||works.status==='none')return [];
    if(works.status==='nofeed')return [t('worksNoFeed')];
    if(works.status==='failed')return [];
    if(!works.items.length)return [t('worksNone').replace('{source}',works.source)];
    return works.items.map(item=>t(item.shut?'worksTagClosed':'worksTag')+' · '+item.source+' · '+item.text);
  }

  function showResults(){
    const ride=current.rideHistory;
    const base=current.cases[0];
    const hasHistory=ride?.cases[0].length>0;
    $id('future-ride-coverage').textContent=hasHistory?
      ride.from+' – '+ride.to+' · '+n(ride.events)+' '+t('rideMatches'):t('rideDataMissing');
    list('future-ride-estimates',(ride?.cases[0]||[]).filter(row=>row.at<base.horizon).map((row,index)=>{
      const constrained=ride.cases[1][index];
      const profile=[row,constrained].map((value,i)=>[t(i?'higher':'lower'),
        n(value.wait)+' '+t('minute'),n(value.rides)+' '+t('rideRateUnit')].join(' '));
      return departureClock(base.date,base.start+row.at)+' · '+profile.join(' / ');
    }));
    const tbody=$id('future-result-rows'),modes=$id('future-mode-rows');
    tbody.replaceChildren();
    modes.replaceChildren();
    for(const [index,letter] of letters.entries()){
      for(const [caseIndex,a] of current.cases.entries()){
        const baseline=current.results[caseIndex][0], result=current.results[caseIndex][index];
        const plan=current.plans[caseIndex][index];
        const tr=tbody.insertRow();
        const th=document.createElement('th');
        th.scope='row';
        th.textContent=letter.toUpperCase()+' · '+t(caseIndex?'higher':'lower');
        th.title=[n(a.people),n(plan.fleet)+' '+t('fleet'),t(plan.weather),t(plan.ttc?'on':'off')].join(' · ');
        tr.append(th);
        let delta='—';
        if(index&&result.clear!==null&&baseline.clear!==null){
          delta=new Intl.NumberFormat(locale(),{signDisplay:'exceptZero'}).format(result.clear-baseline.clear)+' '+t('minute');
        }else if(index&&result.remaining!==baseline.remaining){
          delta=new Intl.NumberFormat(locale(),{signDisplay:'exceptZero'}).format(result.remaining-baseline.remaining)+' '+t('left');
        }
        const clear=result.clear===null?t('incomplete'):departureClock(a.date,a.start+result.clear)+' (+'+n(result.clear)+' '+t('minute')+')';
        for(const entry of [clear,n(result.remaining),n(result.rail),n(result.shuttle),delta])tr.insertCell().textContent=entry;
        const modeRow=modes.insertRow();
        modeRow.append(th.cloneNode(true));
        const counts=[result.rail,result.ttc,result.shuttle,result.car,result.ride];
        const walking=a.people-result.remaining-counts.reduce((sum,count)=>sum+count,0);
        for(const count of [...counts,walking])modeRow.insertCell().textContent=n(count);
      }
    }
    showStations();
    const works=data.rail.works?.status==='ok'?data.rail.works:null;
    let quoted=false;
    const notes=railNotes(data.rail).filter(note=>note!=='railStale').map(note=>{
      const line=document.createElement('p');
      line.className='future-insight-warning';
      line.textContent=t(note).replace('{source}',works?.source||data.rail.works?.source||'');
      if(note.startsWith('works')&&works?.items.length&&!quoted){
        quoted=true;
        const item=works.items.find(entry=>entry.shut)||works.items[0];
        line.append(' ',item.source+': '+item.text+' ');
        const more=document.createElement('a');
        more.href=item.link;more.target='_blank';more.rel='noopener';more.textContent=item.source;
        line.append(more);
      }
      return line;
    });
    $id('future-insight').replaceChildren(...current.results.map((results,caseIndex)=>{
      const line=document.createElement('p');
      line.textContent=resultInsight(results,t(caseIndex?'higher':'lower'));
      return line;
    }),...notes);
    showAttendee();
  }

  // The attendee page for the same venue, date and dispersal time (future-attendee.js).
  function showAttendee(){
    const box=$id('future-attendee');
    if(typeof CityFutureAttendee==='undefined'){box.hidden=true;return;}
    const [lower,higher]=current.cases;
    const url=CityFutureAttendee.link({city:venueId,date:lower.date,start:lower.start,
      people:Math.max(lower.people,higher?.people??0),lang:locale(),here:location.href});
    const link=$id('future-attendee-link');
    if(link.href!==url){
      link.href=url;
      try{$id('future-attendee-qr').src=CityFutureAttendee.png(url);}catch(error){console.warn(error);}
    }
    $id('future-attendee-qr').alt=t('attendeeTitle')+' QR';
    $id('future-attendee-venue').hidden=venueId!=='losangeles';
    $id('future-attendee-venue').textContent=venueId==='losangeles'?t('attendeeLosAngeles'):'';
    $id('future-attendee-status').textContent='';
    box.hidden=false;
  }

  // One plain-language line per case: which plan finishes first, and which group sets the finish time.
  function resultInsight(results,label){
    const fill=(key,values)=>t(key).replace(/\{(\w+)\}/gu,(match,name)=>values[name]??match);
    const finish=result=>result.clear===null?Infinity:result.clear;
    const base=results[0];
    let best=0;
    results.forEach((result,i)=>{if(finish(result)<finish(results[best]))best=i;});
    const plan=letters[best].toUpperCase();
    let summary;
    if(results.every(result=>result.clear===null))summary=fill('insightUnfinished',{case:label});
    else if(results.every(result=>result.clear===base.clear))summary=fill('insightSame',{case:label});
    else if(best&&base.clear===null)summary=fill('insightFinishes',{case:label,plan});
    else if(best)summary=fill('insightSooner',{case:label,plan,n:n(base.clear-results[best].clear)});
    else summary=fill('insightNoBetter',{case:label});
    const modes=CityFutureToronto.limitingModes(results[best]);
    if(!modes.length)return summary;
    const names=modes.map(mode=>t('limit'+mode[0].toUpperCase()+mode.slice(1))).join(' / ');
    const parts=[summary,fill('lastToLeave',{modes:names})];
    if(base.clear!==null&&results.every(result=>result.clear===base.clear)&&!modes.includes('shuttle'))parts.push(t('shuttleNoHelp'));
    return parts.join(' ');
  }

  const exporter=CityFutureReport.create({$id,t,n,time,locale,departureClock,letters,state:()=>({current,cityId,site})});
  const reportStatus=exporter.status;

  function drawMap(){
    CityFutureDistrictMap.draw($id('future-map'),{
      site,route,roads:data.roads.items||[],torontoRoads:isToronto(),
      stations:stationLines().map(line=>[CityFutureStations.mapPoint(site.streets,line.at),
        CityFutureStations.station(venueId,line,locale())]).filter(([point])=>point),
      labels:{venue:CityFutureVenues.displayName(site.venue,locale()),rail:$id('future-rail-title').textContent,pickup:t('pickup')}
    });
  }
  new ResizeObserver(drawMap).observe($id('future-map'));

  let lastDescription='';
  function applyDescription(){
    parse();
    lastDescription=value('scenario');
  }
  $id('future-open').addEventListener('click',open);
  $id('future-back').addEventListener('click',()=>{
    replay.pause();
    panel.hidden=true;
    $id('city-sandbox').hidden=false;
    $id('future-open').focus();
  });
  $id('future-example').addEventListener('click',()=>{
    $id('future-scenario').value=isToronto()?t('example'):
      CityFutureVenues.displayName(site.venue,locale())+' · '+t('genericExample');
    applyDescription();
  });
  $id('future-parse').addEventListener('click',applyDescription);
  $id('future-mixed').addEventListener('click',()=>{
    for(const [field,share] of Object.entries({rail:20,'ttc-share':15,'shuttle-share':25,'car-share':25,'ride-share':15})){
      $id('future-'+field).value=share;
    }
    changed();
  });
  // The attendee page's typical evening for this venue: crowd, mode shares, people per train.
  // Whatever share is left over after rail, other stations, cars and ride-hail stays with the
  // shuttles up to its current value; the rest walk.
  $id('future-typical').addEventListener('click',()=>{
    const typical=typeof CityFutureStations==='undefined'?null:CityFutureStations.typical(venueId);
    if(!typical)return;
    const span=([low,high])=>low===high?String(low):low+'–'+high;
    const used=typical.rail+typical.ttc+typical.car+typical.ride;
    const fields={people:typical.people,release:span(typical.release),'go-seats':span(typical.seats),
      rail:typical.rail,east:typical.east,'ttc-share':typical.ttc,'car-share':typical.car,
      'ride-share':typical.ride,'shuttle-share':Math.max(0,Math.min(Number(value('shuttle-share')),100-used))};
    // The form takes whole people per vehicle.
    if(typical.carOccupancy)fields['car-occupancy']=Math.round(typical.carOccupancy);
    if(typical.rideOccupancy)fields['ride-occupancy']=Math.round(typical.rideOccupancy);
    if(typical.rideWait!=null&&!hasRideData())fields['local-ride-wait']=typical.rideWait;
    // Beijing, Shanghai and the second venues have no timetable: use the attendee page's
    // estimated frequency and last train.
    if((['beijing','shanghai'].includes(cityId)||isSecond())&&typical.headway){
      fields.headway=typical.headway;
      const last=typical.lastRail%1440;
      fields['last-rail']=String(Math.floor(last/60)).padStart(2,'0')+':'+String(last%60).padStart(2,'0');
    }
    for(const [field,entry] of Object.entries(fields))$id('future-'+field).value=entry;
    $id('future-ttc').checked=true;
    $id('future-parse-status').textContent=t('typicalDone');
    changed();
  });
  $id('future-weather-compare').addEventListener('click',()=>{
    const fleet=value('fleet-a');
    for(const [i,letter] of letters.entries()){
      $id('future-weather-'+letter).value=['dry','light','rain'][i];
      $id('future-fleet-'+letter).value=fleet;
      if(i){$id('future-ttc-'+letter).value='same';$id('future-station-'+letter).value='same';$id('future-redirect-'+letter).value=0;}
    }
    changed();
  });
  selectEvent.addEventListener('change',()=>{
    const event=selectEvent.value===''?null:events[Number(selectEvent.value)];
    if(event)dateField.value=event.first>dateField.min?event.first:dateField.min;
    changed();
  });
  dateField.addEventListener('input',()=>{selectEvent.value='';});
  form.addEventListener('input',changed);
  form.addEventListener('invalid',event=>{
    for(let fields=event.target.closest('details');fields;fields=fields.parentElement.closest('details'))fields.open=true;
  },true);
  $id('future-report-export').addEventListener('click',()=>{
    if(current)reportStatus(CityReport.open(exporter.page(),exporter.name())?'reportOpened':'reportBlocked');
  });
  $id('future-report-csv').addEventListener('click',()=>{
    if(!current)return;
    CityReport.download(exporter.csv(),exporter.name()+'.csv','text/csv;charset=utf-8');
    reportStatus('reportCsvDone');
  });
  $id('future-attendee-copy').addEventListener('click',async()=>{
    const status=$id('future-attendee-status');
    try{
      await navigator.clipboard.writeText($id('future-attendee-link').href);
      status.textContent=t('attendeeCopied');
    }catch{
      status.textContent=t('attendeeCopyFailed');
    }
  });
  form.addEventListener('submit',submit);
  $id('language').addEventListener('change',translate);
  function initializeDate(){
    dateField.min=localDate(new Date());
    let nextDate=new Date(Date.now()+86400000);
    while(['Sat','Sun'].includes(new Intl.DateTimeFormat('en-US',{timeZone:site.zone,weekday:'short'}).format(nextDate))){
      nextDate=new Date(nextDate.getTime()+86400000);
    }
    dateField.value=localDate(nextDate);
  }

  citySelect.addEventListener('change',async()=>{
    const chosen=citySelect.value;
    // The eight non-Toronto district maps are one large file, loaded the first time one is chosen.
    if(chosen!=='toronto'&&typeof CityLazy!=='undefined'&&!CityLazy.ready('futureMaps')){
      citySelect.disabled=true;
      citySelect.setAttribute('aria-busy','true');
      try{await CityLazy.load('futureMaps');}
      catch(error){console.warn(error);citySelect.value=venueId;return;}
      finally{citySelect.disabled=false;citySelect.removeAttribute('aria-busy');}
      if(citySelect.value!==chosen)return;
    }
    // A venue whose district map is missing (not built yet) stays unselectable.
    let nextSite;
    try{nextSite=CityFutureVenues.layout(chosen);}
    catch(error){console.warn(error);citySelect.value=venueId;return;}
    venueId=chosen;
    cityId=CityFutureVenues.cityOf(chosen);
    site=nextSite;
    requestId++;
    replay.reset();
    current=null;
    data={rail:empty,roads:empty,weather:empty};
    route=CityFutureVenues.roadRoute(venueId,{},Number(value('road-minutes')));
    $id('future-results').hidden=true;
    $id('future-run').disabled=false;
    $id('future-scenario').value='';
    $id('future-rail-open').checked=true;
    // Other-transit riders take the venue's other stations when there are some (all cities but Toronto).
    $id('future-ttc').checked=stationLines().length>0;
    for(const letter of letters){
      $id('future-weather-'+letter).value=isToronto()?'snow':'history';
      if(letter!=='a'){
        $id('future-station-'+letter).value='same';
        $id('future-ttc-'+letter).value='same';
      }
    }
    const estimatedRail=['beijing','shanghai'].includes(cityId)||isSecond();
    // A second venue starts from its station's usual frequency and last train (attendee page data).
    const usual=isSecond()&&typeof CityFutureStations!=='undefined'?CityFutureStations.typical(venueId):null;
    const lastUsual=usual?.lastRail==null?null:usual.lastRail%1440;
    $id('future-headway').value=usual?.headway??(estimatedRail?10:0);
    $id('future-last-rail').value=lastUsual!=null?String(Math.floor(lastUsual/60)).padStart(2,'0')+':'+String(lastUsual%60).padStart(2,'0'):estimatedRail?'23:00':'00:30';
    $id('future-road-minutes').value=10;
    $id('future-local-ride-wait').value=10;
    $id('future-local-ride-rate').value=3;
    lastDescription='';
    parseKey='';
    setStatus('');
    initializeDate();
    translate();
    if(!panel.hidden)runDefaults();
    if(isToronto()&&!eventsLoaded){
      get(CityDataSource.eventsPath,'toronto/events').then(result=>{
        if(result?.status==='ok'){events=result.items;eventsLoaded=true;updateCalendar();}
      });
    }
  });

  initializeDate();
  translate();
})();

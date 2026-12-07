'use strict';

// The attendee page (trip.html): from a stadium (BMO Field, Wembley, Citi Field, Stade de France,
// the Coliseum, Kai Tak or the National Stadium: ?venue=) to
// any address. The crowd model (trip.js, on the same Future events data as the planner page)
// decides how long the lines are; real routes come from Transitous, OSRM and Photon
// (trip-online.js); live service alerts from TfL and the MTA (trip-alerts.js). Offline, or when
// those services do not answer, the page falls back to the trip to the venue's preset
// destination on the published timetable and typical service, and says so.
// The language choice is shared with the planner page (localStorage "citybranch-language").
(()=>{
  const W=CityAudienceWords, T=CityTrip, O=CityTripOnline, A=CityTripAlerts, V=CityTripVenues;
  const R=V.get(new URLSearchParams(location.search).get('venue'));
  const $=id=>document.getElementById(id);
  const STORE='citybranch-language';
  const ZONE=R.zone;
  const UNION={preset:'union',name:'Union Station',lat:R.places.union.at[1],lon:R.places.union.at[0]};
  const CONTACT='https://github.com/tangenhao2006/citybranch/issues';

  let language=firstLanguage();
  let events=[];
  let view=null, base=null, selected=null, windowInfo=null, alertInfo=null;
  let dest=UNION, request=0, searchRequest=0;
  const windows=new Map(); // "date start" → promise of the window (or null)

  function firstLanguage(){
    const asked=new URLSearchParams(location.search).get('lang');
    if(W.languages.includes(asked))return asked;
    try{const saved=localStorage.getItem(STORE);if(W.languages.includes(saved))return saved;}catch{}
    const browser=String(navigator.language||'en').slice(0,2).toLowerCase();
    return W.languages.includes(browser)?browser:'en';
  }
  // Keep times and numbers in their left-to-right order inside Arabic text.
  const iso=value=>language==='ar'?'⁦'+value+'⁩':String(value);
  const say=(key,values={})=>W.say(key,language,Object.fromEntries(Object.entries(values).map(([k,v])=>[k,typeof v==='number'||/\d/.test(String(v))?iso(v):v])),R.words);
  const clock=minute=>T.clock(minute);
  const online=()=>location.protocol!=='file:';

  function venueNow(){
    const parts=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:ZONE,year:'numeric',month:'2-digit',day:'2-digit',
      hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date()).map(part=>[part.type,part.value]));
    return {date:parts.year+'-'+parts.month+'-'+parts.day,minute:Number(parts.hour)*60+Number(parts.minute)};
  }

  const destName=()=>dest.preset==='union'?say('placeUnion'):dest.name;
  // A whole walk found online is 'walk' even where the venue has no walking way of its own.
  const modeName=id=>{const mode=R.modes[id];return mode?say(mode.name)+(mode.suffix||''):id==='walk'?say('modeWalk'):id;};
  const placeName=key=>R.places[key]?.word?say(R.places[key].word):key;
  // One ride of a real itinerary, named the way riders know it.
  function rideName(leg){
    // A line the venue names itself (the LIRR at Citi Field, the MTR's TML, JR's JB), in the page's language.
    if(/RAIL|SUBWAY|METRO|TRAM/.test(leg.mode)&&R.venue!=='toronto')
      for(const [pattern,key] of R.railNames||[])if(new RegExp(pattern,'i').test(leg.agency+' '+leg.route))return say(key);
    if(/RAIL/.test(leg.mode)){
      if(R.city==='toronto')return /UP/i.test(leg.agency+leg.route)?'UP Express':'GO '+leg.route;
      // Some feeds put the train number where the line name goes (LIRR "6397", Chiltern "CH383000"): use the operator.
      return (/^[A-Z]{0,3}\d{3,}$/.test(leg.route)?leg.agency:leg.route)||leg.agency||leg.mode;
    }
    if(leg.mode==='SUBWAY'||leg.mode==='METRO')return say(/^\w{1,2}$/.test(leg.route)?'lineN':'lineNamed',{n:leg.route});
    if(/replacement bus/i.test(leg.headsign))return say('replacementBus',{n:leg.route});
    if(leg.mode==='TRAM')return leg.route.length<=2?say('lineN',{n:leg.route}):say('streetcarN',{n:leg.route});
    if(leg.mode==='BUS')return say('busN',{n:leg.route});
    return leg.route||leg.mode;
  }

  // Page text --------------------------------------------------------------------------
  function localize(){
    document.documentElement.lang=language==='zh'?'zh-CN':language;
    document.documentElement.dir=language==='ar'?'rtl':'ltr';
    document.title=say('pageTitle')+' · CityBranch';
    $('language').value=language;
    for(const element of document.querySelectorAll('[data-word]'))element.textContent=W.say(element.dataset.word,language,{n:T.WAIT},R.words);
    $('trip-to').placeholder=say('fieldToPlaceholder');
    const venue=$('venue');
    // Grouped by city: each city's venues under its name.
    venue.replaceChildren(...V.cities.map(city=>{
      const group=document.createElement('optgroup');
      group.label=V.cityName(city,language);
      group.append(...V.venuesIn(city).map(id=>new Option(W.say('placeField',language,{},V.routes[id].words),id)));
      return group;
    }));
    venue.value=R.venue;
    const links=Object.entries(R.linkWords).map(([key,word])=>el('a',{href:R.links[key],target:'_blank',rel:'noopener'},say(word)));
    links.push(el('a',{href:CONTACT,target:'_blank',rel:'noopener'},say('contact')));
    $('trip-links').replaceChildren(...links.flatMap((link,i)=>i?[' · ',link]:[link]));
    $('trip-map').setAttribute('aria-label',say('mapTitle'));
    if(dest.preset==='union')$('trip-to').value=destName();
    fillEvents();
    summarize();
    if(view)render();
  }

  function fillEvents(){
    const select=$('trip-event'), chosen=select.value;
    const today=venueNow().date;
    const upcoming=events.filter(event=>event.last>=today);
    select.replaceChildren(new Option(say('customTime'),''),...upcoming.map(event=>
      new Option(event.title+' · '+event.first+(event.last===event.first?'':' – '+event.last),event.first+'|'+event.last)));
    select.value=chosen;
    $('event-field').hidden=!upcoming.length;
  }

  function summarize(){
    const crowd=$('trip-crowd').selectedOptions[0]?.textContent||'';
    $('trip-summary').textContent=say('placeField')+' → '+destName()+' · '+$('trip-date').value+' · '+
      say('fieldEnd')+' '+iso($('trip-end').value)+' · '+crowd;
  }

  // Destination search ---------------------------------------------------------------------
  async function searchPlaces(){
    const text=$('trip-to').value.trim();
    const list=$('trip-to-results');
    if(text.length<3){list.replaceChildren();return;}
    const revision=++searchRequest;
    list.replaceChildren(el('li',{class:'hint'},say('searching')));
    let places=[];
    try{places=await O.search(text,{language,route:R});}catch{places=null;}
    if(revision!==searchRequest)return;
    if(places===null){list.replaceChildren(el('li',{class:'hint'},say('searchFailed')));return;}
    if(!places.length){list.replaceChildren(el('li',{class:'hint'},say('noMatches')));return;}
    list.replaceChildren(...places.map(place=>el('li',{},el('button',{type:'button',onclick:()=>pickPlace(place)},
      el('b',{},place.name),place.detail?el('small',{},place.detail):null))));
  }
  function pickPlace(place){
    dest=place.preset?UNION:{name:place.name,detail:place.detail,lat:place.lat,lon:place.lon};
    $('trip-to').value=destName();
    $('trip-to-results').replaceChildren();
    remember();
    update();
  }
  // Keep the destination in the address, so the page can be shared or reloaded.
  function remember(){
    const params=new URLSearchParams(location.search);
    if(dest.preset){params.delete('to');params.delete('toName');}
    else{params.set('to',dest.lat.toFixed(5)+','+dest.lon.toFixed(5));params.set('toName',dest.name);}
    history.replaceState(null,'','?'+params.toString().replace(/%2C/g,','));
  }

  // Data and planning ---------------------------------------------------------------
  function loadWindow(date,start){
    const key=date+' '+start;
    if(!windows.has(key)){
      const promise=CityDataSource.load({file:CityDataSource.windowPath(R.city,date,start),
        api:'future/window?'+new URLSearchParams({city:R.city,date,start:String(start)}),timeout:20000})
        .then(data=>data?.clockChange?null:data).catch(()=>null);
      windows.set(key,promise);
    }
    return windows.get(key);
  }

  async function update(){
    summarize();
    const date=$('trip-date').value, end=T.parseClock($('trip-end').value);
    if(!date||end===null)return;
    const revision=++request;
    const start=T.windowStart(end);
    setStatus(say('loading'));
    const alerts=online()?A.load(R,{date,end,isoAt:(day,minute)=>O.isoAt(day,minute,R.zone)}):Promise.resolve({status:'none',notices:[]});
    const [data,live]=await Promise.all([start<=end?loadWindow(date,start):null,alerts]);
    if(revision!==request)return;
    windowInfo=data;alertInfo=live;
    base=T.plan({date,end,crowd:$('trip-crowd').value,drove:$('trip-drove').checked,window:data,route:R,live:live.notices});
    let routes=null;
    if(online()){
      setStatus(say('routeLoading'));
      try{routes=await O.build({base,dest,date,route:R,api:{transit:O.transit,drive:(from,to,extra)=>O.driveBest(from,to,{...extra,api:CityDataSource.apiURL('drive',document.baseURI,location)})}});}catch{routes=null;}
      if(revision!==request)return;
      if(!routes?.options.length)routes=null;
    }
    const wanted=dest;
    if(!routes)dest=UNION;
    view=routes?onlineView(routes):modelView();
    if(!routes&&!wanted.preset){view.fellBack=true;$('trip-to').value=destName();summarize();}
    else if(!routes&&online())view.unreachable=true;
    selected=view.primary?.id??view.options[0]?.id??null;
    setStatus('');
    render(true);
  }

  function setStatus(text){$('trip-status').textContent=text;$('trip-status').hidden=!text;}

  // Two sources, one shape: every option has a name, a place to get on, times and steps.
  function modelView(){
    const option=choice=>({...choice,label:modeName(choice.id),
      board:{key:choice.board,name:placeName(choice.board),at:R.places[choice.board]?.at},steps:()=>modelSteps(choice)});
    const options=base.options.map(option);
    const find=id=>options.find(choice=>choice.id===id);
    const primary=base.primary&&{...find(base.primary.id),offset:base.primary.offset};
    return {source:'model',options,primary,backups:base.backups.map(choice=>find(choice.id)),
      compare:base.compare,alerts:base.alerts};
  }
  function onlineView(routes){
    const option=choice=>{
      const label=choice.kind==='transit'?choice.legs.filter(leg=>leg.mode!=='WALK').map(rideName).join(' → '):modeName(choice.id);
      const key=choice.board.place||(choice.kind==='walk'?'field':null);
      const name=key?placeName(key):choice.board.name;
      return {...choice,available:true,label,board:{key,name,at:choice.board.at},steps:()=>onlineSteps(choice)};
    };
    const options=routes.options.map(option);
    const primary=routes.primary&&{...option(routes.primary),offset:routes.primary.offset};
    const alerts=base.alerts.filter(alert=>alert.kind==='noService'||alert.kind==='notice')
      .map(alert=>({...alert,replacedLabel:primary?.label}));
    return {source:'online',options,primary,backups:routes.backups.map(option),compare:routes.compare,alerts,noTransit:!routes.transitFound};
  }

  // Rendering ------------------------------------------------------------------------
  const el=(tag,props={},...children)=>{
    const node=document.createElement(tag);
    for(const [key,value] of Object.entries(props)){
      if(key==='class')node.className=value;
      else if(key==='dataset')Object.assign(node.dataset,value);
      else if(key in node)node[key]=value;
      else node.setAttribute(key,value);
    }
    node.append(...children.filter(child=>child!==null&&child!==undefined&&child!==false));
    return node;
  };
  // A range whose two ends are the same minute reads "about" that minute instead.
  const clockRange=([a,b])=>({from:clock(a),to:clock(b)});
  const atPlace=([a,b])=>a===b?say('atPlaceAbout',{place:destName(),time:clock(a)}):say('atPlace',{place:destName(),...clockRange([a,b])});
  const minutes=([a,b])=>a===b?say('minutesAbout',{n:a}):say('minutesRange',{from:a,to:b});

  function render(fresh=false){
    const answer=$('trip-answer');
    renderAlerts();
    const primary=view.primary;
    answer.hidden=!primary;
    if(primary){
      $('answer-mode').textContent=primary.label;
      $('answer-how').textContent=primary.kind==='walk'||primary.id==='walk'?say('modeWalk')+' · '+say('placeField')+' → '+destName():
        say('boardAt',{place:primary.board.name});
      $('answer-when').replaceChildren(el('b',{},say('leaveAt',{time:clock(primary.leave)})),
        ...(primary.offset?[el('small',{},say('waitMinutes',{n:primary.offset}))]:[]));
      $('answer-long').replaceChildren(el('b',{},minutes(primary.arrive.map(minute=>minute-primary.leave))),
        el('small',{},atPlace(primary.arrive)));
      renderCompare();
      $('answer-backups').replaceChildren(...(view.backups.length?[el('p',{class:'backup-title'},say('backup'))]:[]),
        ...view.backups.map(choice=>el('button',{type:'button',class:'backup',onclick:()=>choose(choice.id,true)},
          el('b',{},choice.label),
          el('span',{},say('leaveAt',{time:clock(choice.leave)})+' · '+atPlace(choice.arrive)))));
      $('answer-google').href=O.googleMapsURL({...dest,name:destName()},R);
      $('answer-google').hidden=!online();
      if(fresh&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
        answer.classList.remove('enter');void answer.offsetWidth;answer.classList.add('enter');
      }
    }
    $('trip-detail').hidden=false;
    $('all-ways').textContent=say('allWaysTo',{place:destName()});
    renderTabs();
    renderSteps();
    renderMap();
    renderSources();
  }

  function renderAlerts(){
    const list=[];
    const add=(text,level='warn',link)=>list.push(el('p',{class:'alert '+level},text,link?el('a',{href:link,target:'_blank',rel:'noopener'},' ↗'):null));
    if(view.fellBack)add(say('routeFailedPlace'),'warn');
    else if(view.unreachable)add(say('routeFailed'),'warn');
    if(view.noTransit)add(say('noTransitFound'),'warn');
    const instead=alert=>alert.notice?.warn?null:alert.replacedLabel||(alert.replaced?modeName(alert.replaced):null);
    const modeLink=id=>R.links[R.modes[id]?.link]||R.links.venue;
    // One line per closed way (two lines closing the same station say it twice), first
    // sentence only; delays on a way that is already closed add nothing.
    const closedModes=new Set(view.alerts.filter(alert=>alert.kind==='notice'&&!alert.notice.warn).flatMap(alert=>alert.notice.modes));
    const shown=new Set();
    const firstSentence=text=>{const match=/^.{20,}?[.!?](?=\s|$)/.exec(text);return match?match[0]:text;};
    for(const alert of view.alerts){
      if(alert.kind==='notice'&&alert.notice.source){
        const key=alert.notice.modes.join()+(alert.notice.warn?'w':'');
        if(alert.notice.warn&&alert.notice.modes.every(mode=>closedModes.has(mode)))continue;
        if(!alert.notice.warn&&shown.has(key))continue;
        shown.add(key);
      }
      if(alert.kind==='noService')
        add(say('noService',{mode:modeName(alert.mode)})+(instead(alert)?' · '+say('insteadUse',{mode:instead(alert)}):''),'stop',modeLink(alert.mode));
      else if(alert.kind==='notice'){
        const {notice}=alert;
        const full=notice.text?.[W.languages.indexOf(language)]||notice.text?.[0]||say('serviceChange');
        const text=notice.source?firstSentence(full):full;
        // Live notices are the operator's own English text, labelled with who said it.
        const title=notice.source?say('alertFrom',{source:notice.source})+' · '+notice.modes.map(modeName).join(', '):say('serviceChange');
        add(title+': '+text+(instead(alert)?' · '+say('insteadUse',{mode:instead(alert)}):''),notice.warn?'warn':'stop',notice.link||modeLink(notice.modes[0]));
      }else if(alert.kind==='lastService')
        add(say('lastRisk',{mode:modeName(alert.mode),time:clock(alert.time)})+(alert.estimate?' ('+say('estimate')+')':''),'stop');
      else if(alert.kind==='roadClosed')
        add(modeName(alert.mode)+': '+alert.roads.map(road=>say('roadClosed',{road})).join(' · '));
    }
    if(!view.primary)add(say('nothingFits'),'stop',R.links.venue);
    $('trip-alerts').replaceChildren(...list);
  }

  function renderCompare(){
    const box=$('answer-compare'), c=view.compare;
    if(!c){box.replaceChildren();box.hidden=true;return;}
    box.hidden=false;
    const line=c.saved>0?say(c.later>0?'waitResult':'waitSame',{wait:c.wait,saved:c.saved,later:c.later}):
      say(c.later>0?'waitNoGain':'waitNoChange',{wait:c.wait,later:c.later});
    box.replaceChildren(el('p',{class:'compare-title'},say('compareTitle',{n:c.wait})),
      el('p',{},c.lineNow>0?say('lineNow',{n:c.lineNow}):say('noLine')),
      el('p',{class:'compare-result'},line));
  }

  function choose(id,scroll){
    selected=id;
    renderTabs();renderSteps();renderMap();
    if(scroll)$('trip-detail').scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'});
  }

  const offReason=choice=>say(choice.reason==='missed'?'tooLate':choice.reason==='notice'?'serviceChange':'notRunning');
  function renderTabs(){
    $('trip-tabs').replaceChildren(...view.options.map(choice=>el('button',{type:'button',role:'tab',
      class:'tab'+(choice.available?'':' off'),'aria-selected':String(choice.id===selected),onclick:()=>choose(choice.id)},
      el('b',{},choice.label),
      el('span',{},choice.available?atPlace(choice.arrive):offReason(choice)))));
    tabFade();
  }
  // On a phone the ways of travelling do not all fit: fade the edge that has more behind it, so
  // people see the row slides.
  function tabFade(){
    const tabs=$('trip-tabs'), room=tabs.scrollWidth-tabs.clientWidth, at=Math.abs(tabs.scrollLeft);
    tabs.classList.toggle('more-end',room>2&&at<room-2);
    tabs.classList.toggle('more-start',room>2&&at>2);
  }
  $('trip-tabs').addEventListener('scroll',tabFade,{passive:true});
  addEventListener('resize',tabFade);

  const arriveText=range=>range[0]===range[1]?atPlace(range):say('arrivePlace',{place:destName(),...clockRange(range)});

  // Steps for the typical-service trip to Union Station (offline, or no route service).
  function modelSteps(choice){
    const steps=[];
    if(!choice.available)return [[offReason(choice),'off']];
    if(choice.id==='walk'){
      steps.push([say('modeWalk')+': '+minutes(choice.arrive.map(minute=>minute-choice.leave)),'walk']);
    }else{
      steps.push([say('walkTo',{n:choice.walk,place:placeName(choice.board)}),'walk',choice.board==='meet'?say('meetNote'):null]);
      const lineKey=choice.id==='rideshare'?'carWait':choice.id==='drive'?'lotWait':'lineRange';
      steps.push([choice.line[1]===0&&lineKey==='lineRange'?say('noLine'):say(lineKey,{from:choice.line[0],to:choice.line[1]}),'queue']);
      const note=R.modes[choice.id]?.note;
      steps.push([say('rideTo',{mode:modeName(choice.id),from:choice.ride[0],to:choice.ride[1]}),'ride',
        note?say(note):null]);
      const last=base.last[choice.id];
      if(last!=null)steps.push([say('lastAt',{mode:modeName(choice.id),time:clock(last)})+
        (choice.id!==R.train||base.rail.estimate?' ('+say('estimate')+')':''),'last']);
    }
    steps.push([arriveText(choice.arrive),'arrive']);
    return steps;
  }

  // Steps for a real itinerary (Transitous) or a road trip (OSRM).
  function onlineSteps(choice){
    const steps=[];
    if(choice.kind==='walk'){
      steps.push([say('modeWalk')+': '+minutes(choice.arrive.map(minute=>minute-choice.leave)),'walk',say('exitCrowd',{n:base.exit[1]})]);
    }else if(choice.kind==='rideshare'||choice.kind==='drive'){
      const key=choice.board.place;
      steps.push([say('walkTo',{n:choice.walk,place:placeName(key)}),'walk',key==='meet'?say('meetNote'):null]);
      steps.push([say(choice.kind==='rideshare'?'carWait':'lotWait',{from:choice.line[0],to:choice.line[1]}),'queue']);
      steps.push([say(choice.road.traffic?'driveToTraffic':'driveTo',{mode:modeName(choice.kind),n:choice.road.minutes,place:destName()}),'ride']);
    }else{
      const legs=choice.legs;
      const firstRide=legs.findIndex(leg=>leg.mode!=='WALK');
      legs.forEach((leg,index)=>{
        const length=Math.max(1,leg.end-leg.start);
        if(leg.mode==='WALK'){
          if(index===legs.length-1)steps.push([say('walkEnd',{n:length}),'walk']);
          else if(index<firstRide)steps.push([say('walkTo',{n:length,place:leg.to.name}),'walk',say('exitCrowd',{n:base.exit[1]})]);
          else if(length>1)steps.push([say('walkTo',{n:length,place:leg.to.name}),'walk']);
          return;
        }
        if(index===firstRide&&choice.line[1]>0)steps.push([say('lineRange',{from:choice.line[0],to:choice.line[1]}),'queue']);
        steps.push([say('legRide',{time:clock(leg.start),route:rideName(leg),from:leg.from.name,to:leg.to.name})+
          (leg.realTime?' · '+say('live'):''),'ride']);
      });
    }
    steps.push([arriveText(choice.arrive),'arrive']);
    return steps;
  }

  function renderSteps(){
    const choice=view.options.find(option=>option.id===selected);
    if(!choice){$('trip-steps').replaceChildren();return;}
    // Mark the line to board when it is the long part of the trip.
    const longest=choice.line?.[1]>=10?'queue':null;
    $('trip-steps').replaceChildren(...choice.steps().map(([text,kind,note])=>el('li',{class:'step '+kind},
      el('span',{},text),
      kind===longest?el('em',{},say('longestWait',{step:say('stepQueue')})):null,
      note?el('small',{},note):null)));
  }

  // The streets around the stadium (Toronto: trip-map-data.js, cut from the City of Toronto
  // centrelines; elsewhere no street data yet, just a box around the boarding places): where each
  // way of travelling boards and the walk there. No map tiles, so it works offline.
  const LON_M=111320*Math.cos(R.places.field.at[1]*Math.PI/180); // metres per degree of longitude
  // Toronto's streets are on the page (trip-map-data.js); Wembley's and Citi Field's come from
  // OpenStreetMap (trip-map-<venue>.js, scripts/build_venue_maps.py) and load only for that
  // venue. Until then, or offline, the map is a plain box around the boarding places.
  const plainBox=()=>{
    const points=Object.entries(R.places).filter(([key])=>key!=='union').map(([,place])=>place.at);
    const lons=points.map(p=>p[0]), lats=points.map(p=>p[1]);
    const padLon=250/LON_M, padLat=250/111000;
    return {box:[Math.min(...lons)-padLon,Math.min(...lats)-padLat,Math.max(...lons)+padLon,Math.max(...lats)+padLat],lines:[]};
  };
  let MAP,WEST,SOUTH,EAST,NORTH,WIDTH=360,HEIGHT;
  function useMap(data){
    MAP=data;
    [WEST,SOUTH,EAST,NORTH]=MAP.box;
    HEIGHT=Math.round(WIDTH*((NORTH-SOUTH)*111000)/((EAST-WEST)*LON_M));
  }
  useMap(R.map&&globalThis[R.map]?globalThis[R.map]:globalThis.CityTripMaps?.[R.venue]||plainBox());
  if(R.mapFile&&!globalThis.CityTripMaps?.[R.venue]&&online()){
    const script=document.createElement('script');
    script.src='./'+R.mapFile;
    script.onload=()=>{if(globalThis.CityTripMaps?.[R.venue]){useMap(CityTripMaps[R.venue]);if(view)renderMap();}};
    document.head.append(script);
  }
  const project=([lon,lat])=>[(lon-WEST)/(EAST-WEST)*WIDTH,(NORTH-lat)/(NORTH-SOUTH)*HEIGHT];
  const inside=([lon,lat])=>lon>WEST&&lon<EAST&&lat>SOUTH&&lat<NORTH;
  const pointsOf=path=>path.map(project).map(p=>p.map(v=>v.toFixed(1)).join(',')).join(' ');
  const LABELS=R.mapLabels||[];
  const km=(a,b)=>Math.round(Math.hypot((a[0]-b[0])*LON_M/1000,(a[1]-b[1])*111)*10)/10;
  const near=(a,b)=>Math.hypot((a[0]-b[0])*LON_M,(a[1]-b[1])*111000)<100;

  // The places shown on the map: the stadium, then each different place to get on.
  function boardPlaces(){
    const places=[{key:'field',name:placeName('field'),at:R.places.field.at}];
    for(const choice of view.options.filter(option=>option.available&&option.board?.at)){
      const {board}=choice;
      if(!inside(board.at)||places.some(place=>near(place.at,board.at)))continue;
      places.push({key:board.key,name:board.name,at:board.at});
    }
    return places;
  }

  function renderMap(){
    const svg=$('trip-map'), ns='http://www.w3.org/2000/svg';
    const make=(tag,attrs,text)=>{const node=document.createElementNS(ns,tag);
      for(const [k,v] of Object.entries(attrs))node.setAttribute(k,v);if(text!=null)node.textContent=text;return node;};
    svg.setAttribute('viewBox','0 0 '+WIDTH+' '+HEIGHT);
    const nodes=[make('rect',{x:0,y:0,width:WIDTH,height:HEIGHT,rx:10,class:'map-bg'})];
    const longest={};
    for(const [kind,name,path] of MAP.lines){
      // Water and buildings are areas; everything else is a line.
      nodes.push(make(kind==='water'||kind==='venue'?'polygon':'polyline',{points:pointsOf(path),class:'map-'+kind}));
      if(LABELS.includes(name)){
        const span=Math.hypot(...[0,1].map(i=>project(path.at(-1))[i]-project(path[0])[i]));
        if(!longest[name]||span>longest[name].span)longest[name]={span,path};
      }
    }
    for(const [name,{path}] of Object.entries(longest)){
      const [a,b]=[project(path[0]),project(path.at(-1))];
      let angle=Math.atan2(b[1]-a[1],b[0]-a[0])*180/Math.PI;
      if(angle>90)angle-=180;if(angle<-90)angle+=180;
      const x=(a[0]+b[0])/2,y=(a[1]+b[1])/2;
      nodes.push(make('text',{x,y:y-3,class:'map-street','text-anchor':'middle',transform:'rotate('+angle.toFixed(1)+' '+x.toFixed(1)+' '+y.toFixed(1)+')'},name));
    }
    // The stadium itself (about 200 m × 150 m).
    const [fx,fy]=project(R.places.field.at);
    nodes.push(make('ellipse',{cx:fx,cy:fy,rx:200/((EAST-WEST)*LON_M)*WIDTH/2,ry:150/((NORTH-SOUTH)*111000)*HEIGHT/2,class:'map-field'}));
    const choice=view.options.find(option=>option.id===selected);
    const board=choice?.board;
    // The walk there: along the streets for the stadium's own stops, else straight to the stop.
    // A real itinerary carries the walking path itself (OpenStreetMap footways, from Transitous).
    const firstWalk=choice?.legs?.[0]?.mode==='WALK'?choice.legs[0].path:null;
    const walk=firstWalk?.length>1?firstWalk:board?.key==='field'?R.places.meet.walk:
      R.places[board?.key]?.walk||(board?.at&&inside(board.at)?[R.places.field.at,board.at]:null);
    if(walk)nodes.push(make('polyline',{points:pointsOf(walk),class:'map-walk'}));
    // Which way the destination lies: a label on the map edge in that direction, with an arrow.
    const [dx,dy]=project([dest.lon,dest.lat]);
    const angle=Math.atan2(dy-fy,dx-fx);
    const reach=Math.min(...[Math.cos(angle),Math.sin(angle)].map((d,i)=>{
      const room=i?(d>0?HEIGHT-fy:fy):(d>0?WIDTH-fx:fx);return Math.abs(d)<1e-6?Infinity:(room-14)/Math.abs(d);}));
    const ex=fx+Math.cos(angle)*reach, ey=fy+Math.sin(angle)*reach;
    const arrow='→↘↓↙←↖↑↗'[((Math.round(angle/(Math.PI/4))%8)+8)%8];
    const anchor=ex>WIDTH*.66?'end':ex<WIDTH*.33?'start':'middle';
    nodes.push(make('text',{x:ex,y:Math.max(14,Math.min(HEIGHT-6,ey+4)),class:'map-union','text-anchor':anchor,direction:'ltr'},
      (anchor==='start'?arrow+' ':'')+say('towardPlace',{place:destName(),km:km(R.places.field.at,[dest.lon,dest.lat])})+(anchor==='start'?'':' '+arrow)));
    const places=boardPlaces();
    const isBoard=place=>board?.at&&place.key!=='field'&&near(place.at,board.at);
    places.forEach((place,index)=>{
      const [x,y]=project(place.at);
      nodes.push(make('circle',{cx:x,cy:y,r:9,class:'pin'+(isBoard(place)?' board':'')}));
      nodes.push(make('text',{x,y:y+3.5,'text-anchor':'middle',class:'pin-label'+(isBoard(place)?' board':'')},String(index+1)));
    });
    svg.replaceChildren(...nodes);
    $('trip-places').replaceChildren(...places.map((place,index)=>{
      const [lon,lat]=place.at;
      const url=O.googleMapsURL({lat,lon},R,'walking');
      return el('li',{class:isBoard(place)?'board':''},el('b',{},String(index+1)),el('span',{},place.name),
        place.key==='field'?null:el('a',{href:url,target:'_blank',rel:'noopener'},say('openMaps')));
    }));
    $('trip-map-section').hidden=false;
  }

  function renderSources(){
    const rail=windowInfo?.rail, lines=[];
    let typical=false; // the first line already says typical values are used
    const stamp=windowInfo?.generated||rail?.fetched;
    if(view.source==='online'){
      lines.push([say('sourceTransit'),R.transitLink||'https://transitous.org/sources/']);
      if(view.options.some(choice=>choice.road?.traffic))lines.push([say('sourceTraffic'),R.trafficLink||'https://developers.google.com/maps/documentation/routes']);
      if(view.options.some(choice=>choice.road&&!choice.road.traffic))lines.push([say('sourceRoads'),'https://project-osrm.org/']);
      if(!dest.preset)lines.push([say('sourceGeo'),'https://www.openstreetmap.org/copyright']);
    }else{
      if(!windowInfo){lines.push([say(online()?'noData':'offline')]);typical=true;}
      const railSource=base.rail.estimate?T.railFor(rail,base.end,base.end+240,R):rail;
      const railLine=W.sourceLine('rail',railSource,language);
      if(railLine)lines.push([modeName(R.train)+': '+railLine]);
      if(Object.values(R.modes).some(mode=>mode.kind==='streetcar'||mode.kind==='rail'))lines.push([say('streetcarTimes')]);
    }
    if(base.rail.eventTrains)lines.push([say('eventTrains',{mode:modeName(R.train)})]);
    if(R.liveAlerts&&alertInfo?.status==='ok')lines.push([say('alertsChecked',{source:alertInfo.source||R.liveAlerts.source}),R.links[R.modes[R.train].link]]);
    else if(R.liveAlerts&&alertInfo?.status==='failed')lines.push([say('alertsUnavailable',{source:alertInfo.source||R.liveAlerts.source}),R.links[R.modes[R.train].link]]);
    else if(R.noAlertFeed)lines.push([say('noLiveAlerts'),R.links[R.modes[R.train].link]]); // Beijing, Shanghai: no open feed
    const kind={dry:'weatherDry',light:'weatherLight',rain:'weatherRain',flurries:'weatherFlurries',snow:'weatherSnow'}[base.weather];
    lines.push([say('weatherIs',{kind:say(kind)})+(typical?'':' · '+W.sourceLine('weather',windowInfo?.weather,language))]);
    if(R.roadData!==false&&!typical)lines.push([W.sourceLine('roads',windowInfo?.roads,language)]);
    lines.push([say('modelNote')]);
    if(stamp){
      const made=new Date(stamp);
      if(!Number.isNaN(made.getTime()))lines.push([say('updated',{time:new Intl.DateTimeFormat('en-GB',{timeZone:ZONE,hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(made)})]);
    }
    $('trip-source-list').replaceChildren(...lines.map(([text,link])=>el('li',{},link?el('a',{href:link,target:'_blank',rel:'noopener'},text):text)));
    $('trip-sources').hidden=false;
  }

  // Start-up -------------------------------------------------------------------------
  function defaults(){
    const now=venueNow();
    $('trip-date').value=now.date;
    // At the venue in the evening, the end time is probably soon; otherwise a typical 22:00.
    const minute=now.minute>=17*60&&now.minute<23*60+45?Math.ceil(now.minute/5)*5:22*60;
    $('trip-end').value=clock(minute);
    const asked=new URLSearchParams(location.search);
    if(/^\d{4}-\d{2}-\d{2}$/.test(asked.get('date')||''))$('trip-date').value=asked.get('date');
    if(T.parseClock(asked.get('end'))!==null)$('trip-end').value=clock(T.parseClock(asked.get('end')));
    if(R.crowds[asked.get('crowd')])$('trip-crowd').value=asked.get('crowd');
    // people=N (from the planner page's attendee link): the crowd size closest to N.
    else if(T.crowdFor(R.crowds,asked.get('people')))$('trip-crowd').value=T.crowdFor(R.crowds,asked.get('people'));
    if(asked.get('car')==='1')$('trip-drove').checked=true;
    const to=/^(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)$/.exec(asked.get('to')||'');
    if(to)dest={name:asked.get('toName')||asked.get('to'),lat:Number(to[1]),lon:Number(to[2])};
    $('trip-to').value=destName();
  }

  async function loadEvents(){
    if(!R.events)return;
    const data=await CityDataSource.load({file:CityDataSource.eventsPath,api:R.events,timeout:20000}).catch(()=>null);
    if(data?.status!=='ok')return;
    events=data.items||[];
    fillEvents();
  }

  // Another stadium: the page starts again for it, keeping the language.
  $('venue').addEventListener('change',event=>{
    const params=new URLSearchParams({venue:event.target.value,lang:language});
    location.assign('?'+params);
  });
  $('language').addEventListener('change',event=>{
    language=event.target.value;
    try{localStorage.setItem(STORE,language);}catch{}
    localize();
  });
  $('trip-event').addEventListener('change',event=>{
    const [first,last]=event.target.value.split('|');
    if(!first)return;
    const today=venueNow().date;
    $('trip-date').value=first>=today?first:(last>=today?today:first);
    update();
  });
  for(const id of ['trip-date','trip-end','trip-crowd','trip-drove'])$(id).addEventListener('change',()=>{
    if(id==='trip-date')$('trip-event').value='';
    update();
  });
  // Search when asked (button or Enter), not on every key: the free search service asks for that.
  $('trip-to-search').addEventListener('click',searchPlaces);
  $('trip-to').addEventListener('keydown',event=>{if(event.key==='Enter'){event.preventDefault();searchPlaces();}});
  $('trip-to-union').addEventListener('click',()=>pickPlace({preset:'union'}));
  $('trip-form').addEventListener('submit',event=>{event.preventDefault();searchPlaces();});
  if(!online()){$('trip-to').disabled=true;$('trip-to-search').disabled=true;}

  defaults();
  localize();
  update();
  loadEvents();
})();

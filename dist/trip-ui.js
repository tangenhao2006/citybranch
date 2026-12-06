'use strict';

// The attendee page (trip.html): BMO Field → Union Station. Reads the same Future events data
// as the planner page (static files first, then the Render API, see data-source.js), runs
// CityTrip.plan and shows the answer to "how, when, how long" on the first screen.
// The language choice is shared with the planner page (localStorage "citybranch-language").
(()=>{
  const W=CityAudienceWords, R=CityTripRoute, T=CityTrip;
  const $=id=>document.getElementById(id);
  const STORE='citybranch-language';
  const ZONE=R.zone;
  const LTR=new Set(['go','streetcar509','streetcar511']);

  let language=firstLanguage();
  let events=[];
  let result=null, selected=null, windowInfo=null;
  let request=0;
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
  const say=(key,values={})=>W.say(key,language,Object.fromEntries(Object.entries(values).map(([k,v])=>[k,typeof v==='number'||/\d/.test(String(v))?iso(v):v])));
  const clock=minute=>T.clock(minute);

  function torontoNow(){
    const parts=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:ZONE,year:'numeric',month:'2-digit',day:'2-digit',
      hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date()).map(part=>[part.type,part.value]));
    return {date:parts.year+'-'+parts.month+'-'+parts.day,minute:Number(parts.hour)*60+Number(parts.minute)};
  }

  const modeName=id=>({go:say('modeTrain'),streetcar509:say('modeStreetcar')+' 509',streetcar511:say('modeStreetcar')+' 511',
    walk:say('modeWalk'),rideshare:say('modeRideshare'),drive:say('modeDrive')})[id];
  const placeKey={go:'placeGo',loop:'placeLoop',meet:'placeMeet',lot:'placeLot',field:'placeField',union:'placeUnion'};
  const placeName=board=>say(placeKey[board]);

  // Page text --------------------------------------------------------------------------
  function localize(){
    document.documentElement.lang=language==='zh'?'zh-CN':language;
    document.documentElement.dir=language==='ar'?'rtl':'ltr';
    document.title=say('pageTitle')+' · CityBranch';
    $('language').value=language;
    for(const element of document.querySelectorAll('[data-word]'))element.textContent=W.say(element.dataset.word,language,{n:T.WAIT});
    $('link-go').href=R.links.go;$('link-ttc').href=R.links.ttc;$('link-venue').href=R.links.venue;
    $('trip-map').setAttribute('aria-label',say('mapTitle'));
    fillEvents();
    summarize();
    if(result)render();
  }

  function fillEvents(){
    const select=$('trip-event'), chosen=select.value;
    const today=torontoNow().date;
    const upcoming=events.filter(event=>event.last>=today);
    select.replaceChildren(new Option(say('customTime'),''),...upcoming.map(event=>
      new Option(event.title+' · '+event.first+(event.last===event.first?'':' – '+event.last),event.first+'|'+event.last)));
    select.value=chosen;
    $('event-field').hidden=!upcoming.length;
  }

  function summarize(){
    const crowd=$('trip-crowd').selectedOptions[0]?.textContent||'';
    $('trip-summary').textContent=say('placeField')+' → '+say('placeUnion')+' · '+$('trip-date').value+' · '+
      say('fieldEnd')+' '+iso($('trip-end').value)+' · '+crowd;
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
    if(!result)setStatus(say('loading'));
    const data=start<=end?await loadWindow(date,start):null;
    if(revision!==request)return;
    windowInfo=data;
    result=T.plan({date,end,crowd:$('trip-crowd').value,drove:$('trip-drove').checked,window:data});
    selected=result.primary?.id??result.options[0]?.id??null;
    setStatus('');
    render(true);
  }

  function setStatus(text){$('trip-status').textContent=text;$('trip-status').hidden=!text;}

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
  const atUnion=([a,b])=>a===b?say('atUnionAbout',{time:clock(a)}):say('atUnion',clockRange([a,b]));
  const minutes=([a,b])=>a===b?say('minutesAbout',{n:a}):say('minutesRange',{from:a,to:b});

  function render(fresh=false){
    const answer=$('trip-answer');
    renderAlerts();
    const primary=result.primary;
    answer.hidden=!primary;
    if(primary){
      $('answer-mode').textContent=modeName(primary.id);
      $('answer-how').textContent=primary.id==='walk'?say('modeWalk')+' · '+say('placeField')+' → '+say('placeUnion'):
        say('boardAt',{place:placeName(primary.board)});
      $('answer-when').replaceChildren(el('b',{},say('leaveAt',{time:clock(primary.leave)})),
        ...(primary.offset?[el('small',{},say('waitMinutes',{n:primary.offset}))]:[]));
      $('answer-long').replaceChildren(el('b',{},minutes(primary.arrive.map(minute=>minute-primary.leave))),
        el('small',{},atUnion(primary.arrive)));
      renderCompare();
      $('answer-backups').replaceChildren(...(result.backups.length?[el('p',{class:'backup-title'},say('backup'))]:[]),
        ...result.backups.map(choice=>el('button',{type:'button',class:'backup',onclick:()=>choose(choice.id,true)},
          el('b',{},modeName(choice.id)),
          el('span',{},say('leaveAt',{time:clock(choice.leave)})+' · '+atUnion(choice.arrive)))));
      if(fresh&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
        answer.classList.remove('enter');void answer.offsetWidth;answer.classList.add('enter');
      }
    }
    $('trip-detail').hidden=false;
    renderTabs();
    renderSteps();
    renderMap();
    renderSources();
  }

  function renderAlerts(){
    const list=[];
    const add=(text,level='warn',link)=>list.push(el('p',{class:'alert '+level},text,link?el('a',{href:link,target:'_blank',rel:'noopener'},' ↗'):null));
    for(const alert of result.alerts){
      if(alert.kind==='noService')
        add(say('noService',{mode:modeName(alert.mode)})+(alert.replaced?' · '+say('insteadUse',{mode:modeName(alert.replaced)}):''),'stop',R.links.go);
      else if(alert.kind==='notice'){
        const text=alert.notice.text?.[W.languages.indexOf(language)]||alert.notice.text?.[0]||say('serviceChange');
        add(say('serviceChange')+': '+text+(alert.replaced?' · '+say('insteadUse',{mode:modeName(alert.replaced)}):''),'stop',alert.notice.link||R.links.ttc);
      }else if(alert.kind==='lastService')
        add(say('lastRisk',{mode:modeName(alert.mode),time:clock(alert.time)})+(alert.estimate?' ('+say('estimate')+')':''),'stop');
      else if(alert.kind==='roadClosed')
        add(modeName(alert.mode)+': '+alert.roads.map(road=>say('roadClosed',{road})).join(' · '));
    }
    if(!result.primary)add(say('nothingFits'),'stop',R.links.venue);
    $('trip-alerts').replaceChildren(...list);
  }

  function renderCompare(){
    const box=$('answer-compare'), c=result.compare;
    if(!c){box.replaceChildren();box.hidden=true;return;}
    box.hidden=false;
    const line=c.saved>0?say(c.later>0?'waitResult':'waitSame',{wait:c.wait,saved:c.saved,later:c.later}):
      say('waitNoGain',{wait:c.wait,later:c.later});
    box.replaceChildren(el('p',{class:'compare-title'},say('compareTitle',{n:c.wait})),
      el('p',{},c.lineNow>0?say('lineNow',{n:c.lineNow}):say('noLine')),
      el('p',{class:'compare-result'},line));
  }

  function choose(id,scroll){
    selected=id;
    renderTabs();renderSteps();renderMap();
    if(scroll)$('trip-detail').scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'});
  }

  function renderTabs(){
    $('trip-tabs').replaceChildren(...result.options.map(choice=>el('button',{type:'button',role:'tab',
      class:'tab'+(choice.available?'':' off'),'aria-selected':String(choice.id===selected),onclick:()=>choose(choice.id)},
      el('b',{},modeName(choice.id)),
      el('span',{},choice.available?atUnion(choice.arrive):
        say(choice.reason==='missed'?'tooLate':choice.reason==='notice'?'serviceChange':'notRunning')))));
  }

  function stepsFor(choice){
    const steps=[];
    if(!choice.available)return [[say(choice.reason==='missed'?'tooLate':choice.reason==='notice'?'serviceChange':'notRunning'),'off']];
    if(choice.id==='walk'){
      steps.push([say('modeWalk')+': '+minutes(choice.arrive.map(minute=>minute-choice.leave)),'walk']);
    }else{
      steps.push([say('walkTo',{n:choice.walk,place:placeName(choice.board)}),'walk',choice.board==='meet'?say('meetNote'):null]);
      const lineKey=choice.id==='rideshare'?'carWait':choice.id==='drive'?'lotWait':'lineRange';
      steps.push([choice.line[1]===0&&lineKey==='lineRange'?say('noLine'):say(lineKey,{from:choice.line[0],to:choice.line[1]}),'queue']);
      steps.push([say('rideTo',{mode:modeName(choice.id),from:choice.ride[0],to:choice.ride[1]}),'ride',
        choice.id==='streetcar511'?say('changeTo504'):null]);
      const last=result.last[choice.id];
      if(last!=null)steps.push([say('lastAt',{mode:modeName(choice.id),time:clock(last)})+
        (choice.id!=='go'||result.rail.estimate?' ('+say('estimate')+')':''),'last']);
    }
    steps.push([choice.arrive[0]===choice.arrive[1]?atUnion(choice.arrive):say('arriveStep',clockRange(choice.arrive)),'arrive']);
    return steps;
  }

  function renderSteps(){
    const choice=result.options.find(option=>option.id===selected);
    if(!choice){$('trip-steps').replaceChildren();return;}
    const longest={walk:'walk',queue:'queue',ride:'ride'}[choice.longest];
    $('trip-steps').replaceChildren(...stepsFor(choice).map(([text,kind,note])=>el('li',{class:'step '+kind},
      el('span',{},text),
      kind===longest&&choice.id!=='walk'?el('em',{},say('longestWait',{step:say({walk:'stepWalk',queue:'stepQueue',ride:'stepRide'}[kind])})):null,
      note?el('small',{},note):null)));
  }

  // The streets around the stadium (trip-map-data.js, cut from the City of Toronto centrelines):
  // where each way of travelling boards and the walk there. No map tiles, so it works offline.
  const MAP=CityTripMapData;
  const [WEST,SOUTH,EAST,NORTH]=MAP.box;
  const WIDTH=360, HEIGHT=Math.round(WIDTH*((NORTH-SOUTH)*111000)/((EAST-WEST)*80500));
  const project=([lon,lat])=>[(lon-WEST)/(EAST-WEST)*WIDTH,(NORTH-lat)/(NORTH-SOUTH)*HEIGHT];
  const pointsOf=path=>path.map(project).map(p=>p.map(v=>v.toFixed(1)).join(',')).join(' ');
  const LABELS=["Lake Shore Blvd W","Strachan Ave","Princes' Blvd","Manitoba Dr"];

  function renderMap(){
    const svg=$('trip-map'), ns='http://www.w3.org/2000/svg';
    const make=(tag,attrs,text)=>{const node=document.createElementNS(ns,tag);
      for(const [k,v] of Object.entries(attrs))node.setAttribute(k,v);if(text!=null)node.textContent=text;return node;};
    svg.setAttribute('viewBox','0 0 '+WIDTH+' '+HEIGHT);
    const nodes=[make('rect',{x:0,y:0,width:WIDTH,height:HEIGHT,rx:10,class:'map-bg'})];
    const longest={};
    for(const [kind,name,path] of MAP.lines){
      nodes.push(make('polyline',{points:pointsOf(path),class:'map-'+kind}));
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
    nodes.push(make('ellipse',{cx:fx,cy:fy,rx:200/((EAST-WEST)*80500)*WIDTH/2,ry:150/((NORTH-SOUTH)*111000)*HEIGHT/2,class:'map-field'}));
    const choice=result.options.find(option=>option.id===selected);
    const board=choice&&R.modes[choice.id].board;
    // The walk there; walking all the way leaves along Princes' Blvd toward Strachan Ave.
    const walk=board==='field'?R.places.meet.walk:R.places[board]?.walk;
    if(walk)nodes.push(make('polyline',{points:pointsOf(walk),class:'map-walk'}));
    const [ux,uy]=project([EAST,43.6372]);
    nodes.push(make('text',{x:ux-6,y:uy-8,class:'map-union','text-anchor':'end'},say('towardUnion')+' →'));
    const places=placesShown();
    places.forEach((id,index)=>{
      if(id==='union')return;
      const [x,y]=project(R.places[id].at);
      nodes.push(make('circle',{cx:x,cy:y,r:9,class:'pin'+(id===board?' board':'')}));
      nodes.push(make('text',{x,y:y+3.5,'text-anchor':'middle',class:'pin-label'+(id===board?' board':'')},String(index+1)));
    });
    svg.replaceChildren(...nodes);
    $('trip-places').replaceChildren(...places.filter(id=>id!=='union').map((id,index)=>{
      const [lon,lat]=R.places[id].at;
      const url='https://www.google.com/maps/dir/?api=1&travelmode=walking&origin='+R.places.field.at.slice().reverse().join(',')+
        '&destination='+lat+','+lon;
      return el('li',{class:id===board?'board':''},el('b',{},String(index+1)),el('span',{},placeName(id)),
        id==='field'?null:el('a',{href:url,target:'_blank',rel:'noopener'},say('openMaps')));
    }));
    $('trip-map-section').hidden=false;
  }

  function placesShown(){
    const boards=new Set(result.options.filter(choice=>choice.available).map(choice=>R.modes[choice.id].board));
    return ['field','go','loop','meet','lot','union'].filter(id=>id==='field'||id==='union'||boards.has(id));
  }

  function renderSources(){
    const rail=windowInfo?.rail, lines=[];
    const stamp=windowInfo?.generated||rail?.fetched;
    if(!windowInfo)lines.push(say(location.protocol==='file:'?'offline':'noData'));
    const railSource=result.rail.estimate?T.railFor(rail,result.end,result.end+240):rail;
    const railLine=W.sourceLine('rail',railSource,language);
    if(railLine)lines.push('GO: '+railLine);
    const kind={dry:'weatherDry',light:'weatherLight',rain:'weatherRain',flurries:'weatherFlurries',snow:'weatherSnow'}[result.weather];
    lines.push(say('weatherIs',{kind:say(kind)})+' · '+W.sourceLine('weather',windowInfo?.weather,language));
    lines.push(W.sourceLine('roads',windowInfo?.roads,language));
    lines.push(say('streetcarTimes'));
    lines.push(say('modelNote'));
    if(stamp){
      const made=new Date(stamp);
      if(!Number.isNaN(made.getTime()))lines.push(say('updated',{time:new Intl.DateTimeFormat('en-GB',{timeZone:ZONE,hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(made)}));
    }
    $('trip-source-list').replaceChildren(...lines.map(text=>el('li',{},text)));
    $('trip-sources').hidden=false;
  }

  // Start-up -------------------------------------------------------------------------
  function defaults(){
    const now=torontoNow();
    $('trip-date').value=now.date;
    // At the venue in the evening, the end time is probably soon; otherwise a typical 22:00.
    const minute=now.minute>=17*60&&now.minute<23*60+45?Math.ceil(now.minute/5)*5:22*60;
    $('trip-end').value=clock(minute);
    const asked=new URLSearchParams(location.search);
    if(/^\d{4}-\d{2}-\d{2}$/.test(asked.get('date')||''))$('trip-date').value=asked.get('date');
    if(T.parseClock(asked.get('end'))!==null)$('trip-end').value=clock(T.parseClock(asked.get('end')));
    if(R.crowds[asked.get('crowd')])$('trip-crowd').value=asked.get('crowd');
    if(asked.get('car')==='1')$('trip-drove').checked=true;
  }

  async function loadEvents(){
    const data=await CityDataSource.load({file:CityDataSource.eventsPath,api:'toronto/events',timeout:20000}).catch(()=>null);
    if(data?.status!=='ok')return;
    events=data.items||[];
    fillEvents();
  }

  $('language').addEventListener('change',event=>{
    language=event.target.value;
    try{localStorage.setItem(STORE,language);}catch{}
    localize();
  });
  $('trip-event').addEventListener('change',event=>{
    const [first,last]=event.target.value.split('|');
    if(!first)return;
    const today=torontoNow().date;
    $('trip-date').value=first>=today?first:(last>=today?today:first);
    update();
  });
  for(const id of ['trip-date','trip-end','trip-crowd','trip-drove'])$(id).addEventListener('change',()=>{
    if(id==='trip-date')$('trip-event').value='';
    update();
  });
  $('trip-form').addEventListener('submit',event=>{event.preventDefault();update();});

  defaults();
  localize();
  update();
  loadEvents();
})();

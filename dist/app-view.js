'use strict';

// Map, result cards, metrics, playback and the plain-language result card.

// Plain-language result for the current A (and B) runs: how much sooner, which stop holds up the finish, and the peak queue.
function resultSummary() {
  const finish=run=>run.lastBoard===null?msg(run.remaining?'incomplete':'noPassengers'):clock(run.config.start+run.lastBoard);
  const lastStop=run=>{
    const point=CityReplay.bottleneck(run);
    return point?msg(CityEngine.stations[point.stop].id):null;
  };
  const n=numbers.format(baseline.config.people);
  if(!variant){
    const peak=CityReplay.peak(baseline), stop=lastStop(baseline);
    return {
      title:msg('storyRun'),setup:msg('storyPeople',{n}),
      summary:baseline.lastBoard===null||baseline.remaining?msg('storyIncomplete'):msg('storySingle',{time:finish(baseline)}),
      detail:[stop&&msg('storyLastStop',{stops:stop}),
        msg('storyPeak',{value:countLabel(peak.total)+' · '+clock(config.start+peak.time)})].filter(Boolean).join(' · '),
      times:finish(baseline)
    };
  }
  const complete=[baseline,variant].every(run=>run.lastBoard!==null&&!run.remaining);
  const diff=complete?baseline.lastBoard-variant.lastBoard:null;
  const summary=diff===null?msg('storyIncomplete'):diff===0?msg('storySameTime'):
    msg(diff>0?'storyEarlier':'storyLater',{time:duration(Math.abs(diff))});
  const stops=[[baseline,0],[variant,1]].map(([run,index])=>{
    const stop=lastStop(run);
    return stop?isolate(side(index))+' '+stop:null;
  }).filter(Boolean);
  return {
    title:msg('storyCompare'),setup:msg('storySameCrowd',{n}),summary,
    detail:[stops.length&&msg('storyLastStop',{stops:stops.join(' · ')}),
      msg('storyPeak',{value:countLabel(baseline.peakTotal)+' → '+countLabel(variant.peakTotal)})].filter(Boolean).join(' · '),
    times:finish(baseline)+'  →  '+finish(variant)
  };
}
function showResultStory() {
  resultStory=true;
  renderDemoStory();
  $('feedback').scrollIntoView({block:'start',behavior:'auto'});
}
function renderFeedback() {
  const {error, prefix, detail, sourceLanguage}=feedback;
  const current=prefix==='B' && variant ? variant.config : config;
  $('feedback').textContent=error
    ? (language===sourceLanguage && detail ? detail : msg(error))
    : isolate(prefix)+' / '+configSummary(current);
  $('feedback').classList.toggle('error',Boolean(error));
  renderAppliedCommand();
}
function syncViewControls() {
  const in3D=mapMode==='3d';
  $('view-2d').setAttribute('aria-pressed',String(!in3D));
  $('view-3d').setAttribute('aria-pressed',String(in3D));
  $('camera-tools').hidden=!in3D;
  $('camera-guide').hidden=!in3D;
  $('map-fallback').hidden=!mapFallback;
  mapRegion.classList.toggle('three-dimensional',in3D);
}
function cameraChanged() {
  if(!cameraFrame) cameraFrame=requestAnimationFrame(()=>{cameraFrame=0;render();});
}
function moveCamera(yaw,pitch,scale) {
  camera.yaw=(camera.yaw+yaw)%(Math.PI*2);
  camera.pitch=Math.max(.27,Math.min(1.37,camera.pitch+pitch));
  camera.zoom=Math.max(.66,Math.min(2.6,camera.zoom*scale));
  cameraChanged();
}
function switchView(mode) {
  if(mode===mapMode) return;
  mapMode=mode;mapFallback=false;
  rebuild();
  if(mapFallback) return;
  try {
    localStorage.setItem('citybranch-view',mapMode);
    if(location.protocol!=='file:'){
      const url=new URL(location.href);
      url.searchParams.set('view',mapMode);
      history.replaceState(null,'',url);
    }
  } catch {}
}
function lost3D() {
  if(mapMode!=='3d') return;
  mapMode='2d';mapFallback=true;rebuild();
}
function switchToSoftware() {
  if(!software3D && mapMode==='3d'){software3D=true;rebuild();}
}
function createCard(run,index) {
  const element=document.createElement('article');
  const name=index===2?msg('branchFrom',{source:forkFrom}):msg(index?'adjusted':'original');
  element.dir=document.documentElement.dir;
  element.className='map-card'+(index===2?' fork':index?' variant':'');
  element.innerHTML='<div class="map-viewport"><canvas role="img"></canvas><div class="map-badge"></div><div class="weather"></div><div class="incident-badge" hidden></div><div class="reinforcement-badge" hidden></div></div><div class="visitor-status" hidden></div><div class="queues"></div><div class="inspector" hidden></div>';
  let canvas=element.querySelector('canvas');
  canvas.setAttribute('aria-label',msg(mapMode==='3d'?'canvas3D':'canvas',{name}));
  if(mapMode==='3d'){
    canvas.tabIndex=0;
    canvas.setAttribute('aria-describedby','camera-guide');
  }
  element.querySelector('.map-badge').textContent=isolate(side(index))+' / '+name;
  const weather=element.querySelector('.weather'), incidentBadge=element.querySelector('.incident-badge');
  const viewport=element.querySelector('.map-viewport');
  const queues=element.querySelector('.queues');
  queues.setAttribute('aria-label',msg('queues'));
  const queueButtons=[],pins=[];
  CityEngine.stations.forEach((station,i)=>{
    for(const [parent,buttons,style] of [[viewport,pins,'map-pin'],[queues,queueButtons,'queue']]){
      const button=document.createElement('button');
      button.type='button';button.className=style;
      const label=document.createElement('span');label.textContent=msg(station.id);
      button.append(label,document.createElement('strong'));
      button.addEventListener('click',()=>{
        selected=selected===i?null:i;
        render();
      });
      parent.append(button);buttons.push(button);
    }
  });
  mapRegion.append(element);
  let map;
  if(mapMode==='3d'){
    try {
      map=new CityMap3D.View(canvas,pins,venue,camera,moveCamera,switchToSoftware,software3D);
    } catch(error){
      if(software3D) throw error;
      software3D=true;
      const fallback=canvas.cloneNode(false);
      canvas.replaceWith(fallback);
      canvas=fallback;
      map=new CityMap3D.View(canvas,pins,venue,camera,moveCamera,switchToSoftware,true);
    }
  } else map=new CityMap(canvas,pins,venue);
  return {element,map,run,weather,incidentBadge,visitors:element.querySelector('.visitor-status'),dispatch:element.querySelector('.reinforcement-badge'),inspector:element.querySelector('.inspector'),queueButtons,pins};
}
function rebuild() {
  $('weather-result').hidden=true;
  $('incident-error').hidden=true;
  for(const card of cards) card.map.dispose?.();
  const shownBefore=cards.length;
  cards=[];
  mapRegion.replaceChildren();
  mapRegion.classList.toggle('compare',Boolean(variant||fork));
  mapRegion.classList.toggle('triple',Boolean(variant&&fork));
  syncViewControls();
  renderStress();
  try {
    for(const [run,index] of activeRuns()) cards.push(createCard(run,index));
  } catch(error) {
    if(mapMode!=='3d') throw error;
    lost3D();
    return;
  }
  transport.timeline.max=Math.max(1,endTime());
  renderRainControl();
  renderCrowdProfile();
  renderIncidentPanel();
  renderReplay();
  renderMetrics();
  renderBranch();
  renderCommandReview();
  renderAppliedCommand();
  renderDemoStory();
  render();
  if(shownBefore&&cards.length>shownBefore)CityMotion.enter(cards.slice(shownBefore).map(card=>card.element),{y:0,x:24,stagger:.08});
}
function endTime() {
  return Math.max(baseline.duration,variant?.duration || 0,fork?.duration || 0);
}
function formatDistance(metres) {
  return metres<1000 ? msg('metres',{n:numbers.format(Math.round(metres))}) :
    msg('kilometres',{n:numbers.format(Math.round(metres/10)/100)});
}
function routeDetails(run,index) {
  const range=run.arrivalDistances[index];
  let walk='—';
  if (range) {
    const min=Math.round(range.min),max=Math.round(range.max);
    const from=numbers.format(min), to=numbers.format(max);
    walk=min===max ? formatDistance(min) : msg('metreRange',{min:from,max:to,range:from+'–'+to});
  }
  return msg('routeDetails',{people:countLabel(run.demand[index]),walk,loop:formatDistance(venue.shuttles[index].metres)});
}
function inspect(run,index,time,frame) {
  const station=CityEngine.stations[index];
  const queue=frame.queues[index];
  const next=CityEngine.nextBus(run,index,time+1);
  const cleared=run.cleared[index];
  const soon=next===null?msg('noBus'):msg('nextBus',{time:duration(next-time)});
  const detail=queue>0 ? msg(next===null?'stranded':queue>run.config.capacity?'overload':'waiting') :
    msg(cleared!==null && time>=cleared?'cleared':'walking');
  const status=msg('inspector',{
    station:msg(station.id),buses:numbers.format(CityEngine.fleetAt(run.config,index,time)),
    seats:numbers.format(run.config.capacity),soon,detail
  });
  return status+'\n'+routeDetails(run,index);
}
let previousConditions='';
function renderMapConditions(t){
  const rows=new Map();
  for(const [run,index] of activeRuns()){
    const cfg=run.config;
    const level=run.weather.at(t);
    const bits=[];
    const next=cfg.rainPlan?.find(change=>change.at>t);
    if(level>0||cfg.rainPlan?.length||rainOverride!==null){
      bits.push(['weather',phaseLabel(level)]);
      if(next) bits.push(['next',msg('weatherNext',{phase:phaseLabel(next.intensity??CityRain.initial(cfg)),time:clock(cfg.start+next.at).slice(0,5)})]);
    }
    if(cfg.profile!=='attraction'){
      const reopening=cfg.railReopensAt;
      bits.push(['rail',reopening===undefined?msg(cfg.metro?'metroOpen':'metroClosed'):
        msg(t<reopening?'railResumes':'railResumed',{time:clock(cfg.start+reopening).slice(0,5)})]);
    }
    const incident=cfg.incident;
    if(incident && (incident.end===null||t<incident.end)){
      const kind=msg(incidentKindKey(incident)),stop=incidentRouteName(incident);
      bits.push(['incident',t<incident.at?msg('incidentStarts',{kind,stop,time:clock(cfg.start+incident.at).slice(0,5)}):kind+' · '+stop]);
    }
    const key=JSON.stringify(bits);
    if(!rows.has(key))rows.set(key,{bits,sides:[]});
    rows.get(key).sides.push(side(index));
  }
  const signature=JSON.stringify([...rows.values()]);
  if(signature===previousConditions)return;
  previousConditions=signature;
  const strip=$('map-conditions');
  const groups=[];
  for(const {bits,sides} of rows.values()){
    if(!bits.length&&rows.size===1)continue;
    const row=document.createElement('div');row.className='condition-row';
    if(rows.size>1){
      const badge=document.createElement('b');badge.className='condition-side';badge.dir='ltr';
      badge.textContent=sides.join(' / ');row.append(badge);
    }
    if(!bits.length)bits.push(['weather',msg('rainDry')]);
    for(const [kind,label] of bits){
      const item=document.createElement('span');item.className='condition-item condition-'+kind;
      item.textContent=label;row.append(item);
    }
    groups.push(row);
  }
  strip.replaceChildren(...groups);strip.hidden=!groups.length;
}
function render() {
  const t=Math.floor(time);
  const finished=t>=endTime();
  transport.timeline.value=t;
  transport.timeline.setAttribute('aria-valuetext',clock(config.start+t));
  transport.clock.value=clock(config.start+t);
  transport.elapsed.textContent='+'+clock(t).slice(t<3600?3:0);
  transport.play.textContent=playing?'Ⅱ':'▶';
  transport.play.setAttribute('aria-label',msg(playing?'pause':finished?'replay':'play'));
  $('run-status').textContent=msg(finished?'finished':playing?'running':t?'paused':'ready');
  $('live-dot').classList.toggle('active',playing);
  renderMapConditions(t);
  for(const card of cards){
    const frame=card.run.frames[Math.min(card.run.duration,t)];
    // Weather is shown on the shared clock, even when one queue clears early.
    const label=weatherLabel(card.run.weather.at(time));
    if(card.weather.textContent!==label) card.weather.textContent=label;
    const incident=card.run.config.incident;
    const visible=Boolean(incident && CityIncident.active(incident,t));
    if(card.incidentBadge.hidden===visible) card.incidentBadge.hidden=!visible;
    if(visible){
      const text=msg(incidentKindKey(incident))+' · '+incidentRouteName(incident);
      if(card.incidentBadge.textContent!==text) card.incidentBadge.textContent=text;
    }
    const addition=card.run.config.reinforcement;
    card.dispatch.hidden=!addition;
    if(addition){
      const text=dispatchText(card.run.config,addition,t);
      if(card.dispatch.textContent!==text) card.dispatch.textContent=text;
    }
    card.visitors.hidden=card.run.config.profile!=='attraction';
    if(!card.visitors.hidden){
      const v=CityAttraction.snapshot(card.run.agents,t);
      const label=msg('attractionLive',{
        ...Object.fromEntries(Object.entries(v).map(([k,value])=>[k,numbers.format(value)])),
        rejected:numbers.format(v.turnedAway),time:clock(config.start+closeAt(card.run.config))
      });
      if(card.visitors.textContent!==label) card.visitors.textContent=label;
    }
    frame.queues.forEach((count,i)=>{
      for(const button of [card.queueButtons[i],card.pins[i]]){
        button.lastElementChild.textContent=countLabel(count);
        button.setAttribute('aria-pressed',String(selected===i));
      }
    });
    card.map.draw(card.run,time,msg('metroClosed'),selected);
    card.inspector.hidden=selected===null;
    if(selected!==null) card.inspector.textContent=inspect(card.run,selected,Math.min(t,card.run.duration),frame);
  }
}
function renderMetrics() {
  const finish=run=>run.lastBoard===null ? (msg(run.remaining?'incomplete':'noPassengers')) : clock(run.config.start+run.lastBoard);
  const first=run=>{
    const candidates=run.cleared.map((t,i)=>({t,i})).filter(x=>x.t!==null).sort((a,b)=>a.t-b.t);
    if(!candidates.length) return msg('noClear');
    return joinNames(candidates.filter(x=>x.t===candidates[0].t).map(x=>msg(CityEngine.stations[x.i].id)));
  };
  const diff=variant && baseline.lastBoard!==null && variant.lastBoard!==null ? baseline.lastBoard-variant.lastBoard : null;
  const boardDelta=diff===null?'':diff===0?msg('same'):msg(diff>0?'earlier':'later',{time:duration(Math.abs(diff))});
  const peakDifference=variant?baseline.peakTotal-variant.peakTotal:0;
  const rows=[
    [baseline.config.profile==='commute'?'profileLast':'last',finish(baseline),variant&&finish(variant),boardDelta],
    ['first',first(baseline),variant&&first(variant),''],
    ['peak',countLabel(baseline.peakTotal),variant&&countLabel(variant.peakTotal),
      variant&&peakDifference?msg(peakDifference>0?'fewer':'more',{n:numbers.format(Math.abs(peakDifference))}):''],
    ['transported',numbers.format(baseline.shuttleDemand-baseline.remaining),
      variant&&numbers.format(variant.shuttleDemand-variant.remaining),'']
  ];
  const showRail=baseline.config.profile==='commute' || baseline.config.railReopensAt!==undefined ||
    activeRuns().some(([r])=>r.config.railReopensAt!==undefined);
  if(showRail) rows.push(['profileRailRiders',numbers.format(baseline.metroTotal),variant&&numbers.format(variant.metroTotal),'']);
  $('metrics').classList.toggle('with-rail',showRail);
  const formatFork={last:finish,profileLast:finish,first,peak:r=>countLabel(r.peakTotal),
    transported:r=>numbers.format(r.shuttleDemand-r.remaining),profileRailRiders:r=>numbers.format(r.metroTotal)};
  const items=rows.map(([label,a,b,delta])=>{
    const card=document.createElement('div');
    card.className='metric';
    const title=document.createElement('p'),value=document.createElement('strong'),note=document.createElement('small');
    title.textContent=msg(label);
    if(language==='ar' && (variant || fork)){
      value.className='rtl-metric-values';
      for(const [entry,index] of activeRuns()){
        const row=document.createElement('span'), tag=document.createElement('span'), item=document.createElement('bdi');
        row.className='rtl-metric-row';
        tag.className='rtl-metric-side';
        tag.dir='ltr';
        tag.textContent=side(index);
        item.textContent=formatFork[label](entry);
        row.append(tag,item);
        value.append(row);
      }
    } else if(fork){
      value.className='triple-values';
      for(const [entry,index] of activeRuns()){
        const item=document.createElement('bdi');
        item.textContent=side(index)+' · '+formatFork[label](entry);
        value.append(item);
      }
    } else if (variant && label==='first' && a===b) {
      value.textContent=a;
      delta=msg('sameStop');
    } else if (variant) {
      const left=document.createElement('bdi'),right=document.createElement('bdi');
      // Keep "317 → 269 people" on one line: the unit is shown once, after B.
      left.textContent=label==='peak'?numbers.format(baseline.peakTotal):a;right.textContent=b;
      value.className='metric-times';
      value.append(left,' → ',right);
    } else value.textContent=a;
    if(label==='first') value.classList.add('metric-text');
    note.textContent=language==='ar' && (variant || fork) ? (fork?msg('branchMetric'):delta) :
      fork?msg('branchMetric'):delta || msg(variant?'pairNote':'baseNote');
    card.append(title,value,note);
    return card;
  });
  if(baseline.config.profile==='attraction'){
    const info=CityAttraction.timeline(config);
    const p=document.createElement('p');
    p.className='visitor-status';
    p.textContent=msg('attractionStats',{
      admitted:numbers.format(info.admitted),peak:numbers.format(info.occupancyPeak),
      closing:numbers.format(info.closingDepartures),rejected:numbers.format(info.turnedAway)
    });
    p.style.gridColumn='1/-1';items.push(p);
  }
  const previous=$('metrics').dataset.motionValues?JSON.parse($('metrics').dataset.motionValues):null;
  const values=items.map(item=>item.textContent);
  $('metrics').replaceChildren(...items);
  if(previous&&previous.language===language&&previous.values.length===values.length)
    for(const [i,item] of items.entries())if(previous.values[i]!==values[i])CityMotion.flash(item);
  $('metrics').dataset.motionValues=JSON.stringify({language,values});
}
function tick(now) {
  frameRequest=0;
  if(!playing) return;
  if(lastTick) time=Math.min(endTime(),time+Math.min(now-lastTick,100)*Number(transport.speed.value)/1000);
  lastTick=now;
  if(time>=endTime()) setPlaying(false);
  else {render();frameRequest=requestAnimationFrame(tick);}
}
function setPlaying(active) {
  playing=active;
  lastTick=0;
  if(frameRequest) cancelAnimationFrame(frameRequest);
  frameRequest=playing?requestAnimationFrame(tick):0;
  render();
}
transport.play.addEventListener('click',()=>{
  if(time>=endTime()) time=0;
  setPlaying(!playing);
});
$('reset').addEventListener('click',()=>{time=0;setPlaying(false);});
transport.timeline.addEventListener('input',()=>{
  time=Number(transport.timeline.value);setPlaying(false);
});
transport.speed.addEventListener('change',()=>{lastTick=0;});
$('view-2d').addEventListener('click',()=>switchView('2d'));
$('view-3d').addEventListener('click',()=>switchView('3d'));
$('camera-left').addEventListener('click',()=>moveCamera(.27,0,1));
$('camera-right').addEventListener('click',()=>moveCamera(-.27,0,1));
$('camera-in').addEventListener('click',()=>moveCamera(0,0,1.22));
$('camera-out').addEventListener('click',()=>moveCamera(0,0,1/1.22));
$('camera-reset').addEventListener('click',()=>{
  Object.assign(camera,CityMap3D.viewDefault);cameraChanged();
});
const closeAt=config=>(config.closingMinutes??CityAttraction.defaults.closingMinutes)*60;

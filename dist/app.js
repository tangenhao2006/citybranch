'use strict';

const $ = id => document.getElementById(id);
const mapRegion = $('maps');
const transport = {play:$('play'),timeline:$('timeline'),clock:$('clock'),elapsed:$('elapsed'),speed:$('speed')};
let language = 'en';
try {
  const saved = localStorage.getItem('citybranch-language');
  if (Object.hasOwn(CityI18n.names,saved)) language=saved;
} catch {}
let city = 'toronto';
try {
  const fromUrl=new URLSearchParams(location.search).get('city');
  const saved=localStorage.getItem('citybranch-city');
  if(Object.hasOwn(CityVenues.all,fromUrl)) city=fromUrl;
  else if(Object.hasOwn(CityVenues.all,saved)) city=saved;
} catch {}
let mapMode='2d';
try {
  const param=new URLSearchParams(location.search).get('view');
  const saved=localStorage.getItem('citybranch-view');
  if(['2d','3d'].includes(param)) mapMode=param;
  else if(['2d','3d'].includes(saved)) mapMode=saved;
} catch {}
let mapFallback=false;
let software3D=false;
let cameraFrame=0;
const camera={...CityMap3D.viewDefault};
let venue = CityVenues.all[city];
let scenarioSource=CityEngine.defaults;
let comparisonSource=null;
let rainOverride=null;
let rainFrame=0;
let config = scenarioSource;
let people = CityEngine.population(config.people,venue);
let baseline = CityEngine.simulate(config,people,venue);
let variant = null;
let cards = [];
let selected = null;
let time = 0;
let playing = false;
let lastTick = 0;
let frameRequest = 0;
let llmEnabled = false;
let feedback = {prefix:'A'};
let advisorEpoch=0, advisorReport=null, advisorProgress=null, advisorStale=false;
let numbers = new Intl.NumberFormat(language);
const percentFormat=lang=>new Intl.NumberFormat(lang,{style:'percent',maximumFractionDigits:1});
let percentages=percentFormat(language);
const context=site=>({
  site:language==='zh' ? site.siteZh || site.siteName : site.siteName,
  rail:language==='zh' ? site.railZh || site.railName : site.railName
});
const msg = (key, values) => CityI18n.message(language,key,{...context(venue),...values});
const countLabel = count => msg('people',{n:numbers.format(count)});
const joinNames = names => new Intl.ListFormat(language).format(names);

function sample(kind,lang,site) {
  const key=kind==='intervention' && site.id!=='toronto' ? 'cityInterventionSample' : kind+'Sample';
  return CityI18n.message(lang,key,{site:lang==='zh' ? site.siteZh || site.siteName : site.siteName,
    rail:lang==='zh' ? site.railZh || site.railName : site.railName});
}

function localizePage(previousLanguage,previousVenue=venue) {
  document.documentElement.lang=language === 'zh' ? 'zh-CN' : language;
  document.documentElement.dir=language === 'ar' ? 'rtl' : 'ltr';
  document.title='CityBranch · '+msg('title');
  $('language').value=language;
  $('city').replaceChildren(...Object.values(CityVenues.all).map(site=>{
    const option=document.createElement('option');
    option.value=site.id;
    option.textContent=CityVenues.name(site.id,language);
    return option;
  }));
  $('city').value=city;
  const site=context(venue).site, cityName=CityVenues.name(city,language);
  $('venue-name').textContent=language==='zh' ? cityName+' · '+site : site+' · '+cityName;
  $('venue-source').href=venue.source;
  for (const element of document.querySelectorAll('[data-copy]')) {
    element.textContent=msg(element.dataset.copy);
  }
  for (const [selector,attribute,key] of [['[data-aria]','aria-label','aria'],['[data-title]','title','title']]) {
    for (const element of document.querySelectorAll(selector)) {
      element.setAttribute(attribute,msg(element.dataset[key]));
    }
  }
  for (const kind of ['scenario','intervention']) {
    const field=$(kind);
    const oldSample=sample(kind,previousLanguage,previousVenue);
    if (!field.value.trim() || field.value===oldSample) field.value=sample(kind,language,venue);
  }
}

function clock(seconds) {
  return [Math.floor(seconds/3600)%24,Math.floor(seconds/60)%60,Math.floor(seconds)%60]
    .map(value=>String(value).padStart(2,'0')).join(':');
}
function duration(seconds) {
  return msg('minutes',{m:numbers.format(Math.floor(seconds/60)),s:numbers.format(seconds%60)});
}
function clearAdvisor(stale=false) {
  if(!advisorReport && !advisorProgress && !advisorStale) return;
  advisorEpoch++;
  advisorReport=null;advisorProgress=null;advisorStale=stale;
  renderAdvisor();
}
function advisorMargin(base,best) {
  if(best.remaining<base.remaining) {
    return msg('advisorMoreServed',{n:numbers.format(base.remaining-best.remaining)});
  }
  if(base.lastBoard!==null && best.last!==null && best.last<base.lastBoard) {
    return msg('advisorFaster',{time:duration(base.lastBoard-best.last)});
  }
  return msg('advisorNoGain');
}
function renderAdvisor() {
  const status=$('advisor-status'),options=$('advisor-options');
  const focusIndex=document.activeElement?.dataset?.advisorIndex;
  status.hidden=!advisorReport&&!advisorProgress&&!advisorStale;
  if(advisorProgress) {
    status.textContent=msg('advisorRunning',{n:numbers.format(advisorProgress.done),total:numbers.format(advisorProgress.total)});
    options.replaceChildren();return;
  }
  if(!advisorReport) {
    status.textContent=advisorStale?msg('advisorStale'):'';
    options.replaceChildren();return;
  }
  const {ranked,budget,applied}=advisorReport;
  status.textContent=msg('advisorChecked',{n:numbers.format(ranked.length),budget:numbers.format(budget)})
    +' '+advisorMargin(baseline,ranked[0]);
  const buttons=ranked.slice(0,3).map((candidate,index)=>{
    const button=document.createElement('button');
    button.type='button';button.className='advisor-option';
    button.dataset.advisorIndex=index;button.setAttribute('aria-pressed',String(index===applied));
    const heading=document.createElement('strong');
    heading.textContent=index===0?msg('advisorBest'):msg('advisorAlternative',{n:numbers.format(index)});
    const distribution=document.createElement('span');
    const adds=CityEngine.stations.flatMap((stop,i)=>candidate.add[i]>0 ?
      [msg('advisorAdd',{stop:msg(stop.id),n:numbers.format(candidate.add[i])})]:[]);
    distribution.textContent=adds.length?joinNames(adds):msg('advisorKeep');
    const metric=document.createElement('small');
    const result=candidate.remaining>0 ? msg('advisorUnserved',{n:numbers.format(candidate.remaining)}) :
      candidate.last===null ? msg('noPassengers') : msg('advisorBoard',{time:clock(config.start+candidate.last)});
    metric.textContent=result+' · '+msg('peak')+': '+countLabel(candidate.peak);
    button.append(heading,distribution,metric);
    button.addEventListener('click',()=>applyAdvisor(index));
    return button;
  });
  options.replaceChildren(...buttons);
  if(focusIndex!==undefined) buttons[Number(focusIndex)]?.focus({preventScroll:true});
}
function applyAdvisor(index) {
  if(!advisorReport) return;
  const candidate=advisorReport.ranked[index];
  if(!candidate) return;
  advisorReport.applied=index;
  comparisonSource={...scenarioSource,fleet:[...candidate.fleet]};
  variant=CityEngine.simulate(effectiveConfig(comparisonSource),people,venue);
  time=0;
  rebuild();setPlaying(true);
  feedback={prefix:'B'};renderFeedback();renderAdvisor();
}
async function recommendShuttles(budget) {
  if(rainFrame){cancelAnimationFrame(rainFrame);refreshRain();}
  clearAdvisor();
  const token=++advisorEpoch;
  const inputs={config,people,venue};
  const candidates=CityAdvisor.allocations(inputs.config.fleet,budget);
  const ranked=[];
  advisorProgress={done:0,total:candidates.length};
  $('advisor').open=true;renderAdvisor();
  try {
    // Yield between batches so the user can still manipulate the page.
    for(let i=0;i<candidates.length;i++){
      if(i%6===0){
        await new Promise(resolve=>setTimeout(resolve,0));
        if(token!==advisorEpoch) return;
      }
      ranked.push(CityAdvisor.evaluate(candidates[i],inputs.config,inputs.people,inputs.venue));
      if(i%6===5) {advisorProgress.done=i+1;renderAdvisor();}
    }
    if(token!==advisorEpoch) return;
    ranked.sort(CityAdvisor.compare);
    advisorProgress=null;advisorReport={budget,ranked,applied:0};
    applyAdvisor(0);
  } catch(error) {
    if(token===advisorEpoch) clearAdvisor();
    throw error;
  }
}

function weatherLabel(level) {
  return level===0 ? msg('rainDry') : '☂ '+percentages.format(level);
}
function phaseLabel(level) {
  return level===0 ? msg('rainDry') : level===1 ? msg('rainHeavy') :
    level===CityRain.light ? msg('rainLight') : level===CityRain.regular ? msg('rainRegular') : weatherLabel(level);
}
const effectiveConfig=source=>rainOverride===null ? source : CityRain.withIntensity(source,rainOverride);
function renderRainControl() {
  const level=rainOverride ?? CityRain.initial(scenarioSource);
  const input=$('rain-intensity');
  if(Math.abs(Number(input.value)-level*100)>1e-8) input.value=String(level*100);
  input.style.setProperty('--rain-fill',level*100+'%');
  const label=percentages.format(level);
  $('rain-value').value=label;
  input.setAttribute('aria-valuetext',label+(level===0?' · '+msg('rainDry'):level===1?' · '+msg('rainHeavy'):''));
  $('rain-follow').disabled=rainOverride===null;
  const active=[baseline,variant].filter(Boolean);
  const lines=active.flatMap((run,j)=>!run.config.rainPlan?.length ? [] :
    [msg(j?'adjusted':'original')+': '+run.config.rainPlan.map(change=>
      msg('rainOffset',{time:duration(change.at)})+' → '+phaseLabel(change.intensity ?? CityRain.initial(run.config))).join(' · ')]);
  $('rain-schedule').hidden=!lines.length;
  $('rain-schedule').textContent=lines.join(' | ');
}
function renderFeedback() {
  const {error, prefix, parsed, detail, sourceLanguage}=feedback;
  const current=prefix==='B' && variant ? variant.config : config;
  $('feedback').textContent=error
    ? (language===sourceLanguage && detail ? detail : msg(error))
    : prefix+' / '+configSummary(current)+(parsed?' · '+msg('llm'):'');
  $('feedback').classList.toggle('error',Boolean(error));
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
  const name=msg(index?'adjusted':'original');
  element.dir=document.documentElement.dir;
  element.className='map-card'+(index?' variant':'');
  element.innerHTML='<div class="map-viewport"><canvas role="img"></canvas><div class="map-badge"></div><div class="weather"></div></div><div class="queues"></div><div class="inspector" hidden></div>';
  let canvas=element.querySelector('canvas');
  canvas.setAttribute('aria-label',msg(mapMode==='3d'?'canvas3D':'canvas',{name}));
  if(mapMode==='3d'){
    canvas.tabIndex=0;
    canvas.setAttribute('aria-describedby','camera-guide');
  }
  element.querySelector('.map-badge').textContent=(index?'B / ':'A / ')+name;
  const weather=element.querySelector('.weather');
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
  return {element,map,run,weather,inspector:element.querySelector('.inspector'),queueButtons,pins};
}
function rebuild() {
  for(const card of cards) card.map.dispose?.();
  cards=[];
  mapRegion.replaceChildren();
  mapRegion.classList.toggle('compare',Boolean(variant));
  syncViewControls();
  try {
    cards.push(createCard(baseline,0));
    if(variant) cards.push(createCard(variant,1));
  } catch(error) {
    if(mapMode!=='3d') throw error;
    lost3D();
    return;
  }
  transport.timeline.max=Math.max(1,endTime());
  renderRainControl();
  renderMetrics();
  render();
}
function endTime() {
  return Math.max(baseline.duration,variant?.duration || 0);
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
    walk=min===max ? formatDistance(min) : msg('metreRange',{min:numbers.format(min),max:numbers.format(max)});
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
    station:msg(station.id),buses:numbers.format(run.config.fleet[index]),
    seats:numbers.format(run.config.capacity),soon,detail
  });
  return status+'\n'+routeDetails(run,index);
}
function render() {
  const t=Math.floor(time);
  const finished=t>=endTime();
  transport.timeline.value=t;
  transport.timeline.setAttribute('aria-valuetext',clock(config.start+t));
  transport.clock.value=clock(config.start+t);
  transport.elapsed.textContent='+'+clock(t).slice(3);
  transport.play.textContent=playing?'Ⅱ':'▶';
  transport.play.setAttribute('aria-label',msg(playing?'pause':finished?'replay':'play'));
  $('run-status').textContent=msg(finished?'finished':playing?'running':t?'paused':'ready');
  $('live-dot').classList.toggle('active',playing);
  for(const card of cards){
    const frame=card.run.frames[Math.min(card.run.duration,t)];
    // Weather is shown on the shared clock, even when one queue clears early.
    const label=weatherLabel(card.run.weather.at(time));
    if(card.weather.textContent!==label) card.weather.textContent=label;
    card.map.draw(card.run,time,msg('metroClosed'),selected);
    frame.queues.forEach((count,i)=>{
      for(const button of [card.queueButtons[i],card.pins[i]]){
        button.lastElementChild.textContent=countLabel(count);
        button.setAttribute('aria-pressed',String(selected===i));
      }
    });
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
    ['last',finish(baseline),variant&&finish(variant),boardDelta],
    ['first',first(baseline),variant&&first(variant),''],
    ['peak',countLabel(baseline.peakTotal),variant&&countLabel(variant.peakTotal),
      variant&&peakDifference?msg(peakDifference>0?'fewer':'more',{n:numbers.format(Math.abs(peakDifference))}):''],
    ['transported',numbers.format(baseline.shuttleDemand-baseline.remaining),
      variant&&numbers.format(variant.shuttleDemand-variant.remaining),'']
  ];
  const items=rows.map(([label,a,b,delta])=>{
    const card=document.createElement('div');
    card.className='metric';
    const title=document.createElement('p'),value=document.createElement('strong'),note=document.createElement('small');
    title.textContent=msg(label);
    if (variant) {
      const left=document.createElement('bdi'),right=document.createElement('bdi');
      left.textContent=a;right.textContent=b;
      value.className='metric-times';
      value.append(left,' → ',right);
    } else value.textContent=a;
    note.textContent=delta || msg(variant?'pairNote':'baseNote');
    card.append(title,value,note);
    return card;
  });
  $('metrics').replaceChildren(...items);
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
function configSummary(c) {
  return msg('summary',{
    people:countLabel(c.people),weather:weatherLabel(CityRain.initial(c)),metro:msg(c.metro?'metroOpen':'metroClosed'),
    fleet:c.fleet.map(n=>numbers.format(n)).join(' / '),
    stops:CityEngine.stations.map(station=>msg(station.id)).join(' / ')
  });
}
async function parseInput(text,kind,base) {
  const schedule=CityRainInput.parse(text,language);
  const rest=schedule ? schedule.rest.trim() : text;
  let next;
  if(schedule && !/[\p{L}\p{N}]/u.test(rest)){
    next={...base,fleet:[...base.fleet]};
  } else if(llmEnabled){
    const response=await fetch('/api/parse',{
      method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text:rest,kind,base,language}),
      signal:AbortSignal.timeout(16000)
    });
    const payload=await response.json();
    if(!response.ok) {
      const error=new CityEngine.InputError('parseFailed');
      if(payload.code==='unsupported' && typeof payload.error==='string') error.detail=payload.error;
      throw error;
    }
    next=payload.config;
    if(base.rainPlan && CityRain.initial(base)===CityRain.initial(next)) next.rainPlan=base.rainPlan;
  } else {
    next=CityEngine.parse(CityLocaleInput.normalize(CityLocaleInput.replaceRailName(rest,venue),language),kind,base);
  }
  if(schedule) next.rainPlan=schedule.plan;
  return CityEngine.validate(next);
}
function refreshRain(){
  rainFrame=0;
  clearAdvisor(true);
  config=effectiveConfig(scenarioSource);
  baseline=CityEngine.simulate(config,people,venue);
  if(comparisonSource) variant=CityEngine.simulate(effectiveConfig(comparisonSource),people,venue);
  cards[0].run=baseline;
  if(variant) cards[1].run=variant;
  time=Math.min(time,endTime());
  transport.timeline.max=Math.max(1,endTime());
  renderRainControl();
  renderMetrics();
  renderFeedback();
  render();
}
async function submit(event,kind) {
  event.preventDefault();
  const buttons=document.querySelectorAll('.command button');
  buttons.forEach(button=>button.disabled=true);
  $('language').disabled=true;
  $('city').disabled=true;
  try {
    const isScenario=kind==='scenario';
    const input=$(kind).value.trim();
    if(!input) throw new CityEngine.InputError('empty');
    const budget=CityAdvisor.parse(input,language);
    if(budget!==null){
      if(isScenario) throw new CityEngine.InputError('advisorUseB');
      await recommendShuttles(budget);
      return;
    }
    const next=await parseInput(input,kind,isScenario?CityEngine.defaults:scenarioSource);
    clearAdvisor();
    if(isScenario){
      scenarioSource=next;
      config=effectiveConfig(scenarioSource);
      comparisonSource=null;
      people=CityEngine.population(config.people,venue);
      baseline=CityEngine.simulate(config,people,venue);
      variant=null;
    } else {
      if(next.people!==config.people || next.start!==config.start) throw new CityEngine.InputError('sameOrigin');
      comparisonSource=next;
      variant=CityEngine.simulate(effectiveConfig(comparisonSource),people,venue);
    }
    time=0;
    rebuild();
    setPlaying(true);
    feedback={prefix:isScenario?'A':'B',parsed:llmEnabled};
    renderFeedback();
  } catch(error) {
    const code=error instanceof CityEngine.InputError || ['weatherSchedule','advisorRange','advisorMixed'].includes(error.code) ? error.code : error.name==='TimeoutError' ? 'timeout' : 'parseFailed';
    feedback={error:code,
      detail:error.detail,sourceLanguage:language};
    renderFeedback();
  } finally {
    buttons.forEach(button=>button.disabled=false);
    $('language').disabled=false;
    $('city').disabled=false;
  }
}
$('scenario-form').addEventListener('submit',event=>submit(event,'scenario'));
$('intervention-form').addEventListener('submit',event=>submit(event,'intervention'));
transport.play.addEventListener('click',()=>{
  if(time>=endTime()) time=0;
  setPlaying(!playing);
});
$('reset').addEventListener('click',()=>{time=0;setPlaying(false);});
transport.timeline.addEventListener('input',()=>{
  time=Number(transport.timeline.value);setPlaying(false);
});
transport.speed.addEventListener('change',()=>{lastTick=0;});
$('rain-intensity').addEventListener('input',event=>{
  rainOverride=Number(event.target.value)/100;
  renderRainControl();
  if(!rainFrame) rainFrame=requestAnimationFrame(refreshRain);
});
$('rain-follow').addEventListener('click',()=>{
  if(rainFrame) cancelAnimationFrame(rainFrame);
  rainOverride=null;
  refreshRain();
});
$('rain-example').addEventListener('click',()=>{
  $('intervention').value=msg('rainExample');
  $('intervention').focus();
});
$('advisor-example').addEventListener('click',()=>{
  $('intervention').value=msg('advisorExample');
  $('intervention').focus();
});
$('language').addEventListener('change',event=>{
  const previous=language;
  language=event.target.value;
  numbers=new Intl.NumberFormat(language);
  percentages=percentFormat(language);
  try {localStorage.setItem('citybranch-language',language);} catch {}
  localizePage(previous);
  rebuild();
  renderFeedback();
  renderAdvisor();
});
$('city').addEventListener('change',event=>{
  if(!Object.hasOwn(CityVenues.all,event.target.value)) return;
  const previous=venue;
  setPlaying(false);
  clearAdvisor(true);
  city=event.target.value;
  venue=CityVenues.all[city];
  try {
    localStorage.setItem('citybranch-city',city);
    if(location.protocol!=='file:'){
      const url=new URL(location.href);
      url.searchParams.set('city',city);
      history.replaceState(null,'',url);
    }
  } catch {}
  selected=null;
  time=0;
  people=CityEngine.population(config.people,venue);
  baseline=CityEngine.simulate(config,people,venue);
  comparisonSource=null;
  variant=null;
  feedback={prefix:'A'};
  localizePage(language,previous);
  rebuild();
  renderFeedback();
});
$('view-2d').addEventListener('click',()=>switchView('2d'));
$('view-3d').addEventListener('click',()=>switchView('3d'));
$('camera-left').addEventListener('click',()=>moveCamera(.27,0,1));
$('camera-right').addEventListener('click',()=>moveCamera(-.27,0,1));
$('camera-in').addEventListener('click',()=>moveCamera(0,0,1.22));
$('camera-out').addEventListener('click',()=>moveCamera(0,0,1/1.22));
$('camera-reset').addEventListener('click',()=>{
  Object.assign(camera,CityMap3D.viewDefault);cameraChanged();
});
$('model').addEventListener('click',()=>$('model-dialog').showModal());
new ResizeObserver(()=>render()).observe(mapRegion);
if(['localhost','127.0.0.1','[::1]'].includes(location.hostname)){
  fetch('/api/status').then(response=>response.ok?response.json():null)
    .then(status=>{llmEnabled=status?.llm===true;}).catch(()=>{});
}
localizePage(language);
rebuild();
renderFeedback();

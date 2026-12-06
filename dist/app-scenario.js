'use strict';

// Scenario inputs: crowd profiles, presets, the London demo, traffic incidents and the rain control.

function renderCrowdProfile(){
  const current=scenarioSource.profile;
  $('crowd-legend').textContent=msg(current==='attraction'?'attractionVisitors':current==='commute'?'profilePassengers':'attendees');
  $('profile').value=current||'';
  $('profile-note').textContent=msg(profileKey(current)+'Note');
  $('profile-window').hidden=!current;
  $('profile-chart').hidden=!current;
  $('profile-cases').hidden=!current;
  if(!current) return;
  const minutes=scenarioSource.arrivalMinutes ?? CityScenarios.profiles[current].minutes;
  const input=$('arrival-minutes');
  input.value=String(minutes);
  const bins=new Array(Math.max(1,Math.ceil(minutes/5))).fill(0);
  for(const p of people) bins[Math.min(bins.length-1,Math.floor((p.entry??p.start)/300))]++;
  const max=Math.max(1,...bins);
  $('profile-chart-title').textContent=msg(current==='attraction'?'attractionInput':current==='commute'?'profileChartCommute':'profileChartEvent');
  $('profile-chart-hint').textContent=msg(current==='attraction'?'attractionChartHint':'profileChartHint');
  $('profile-axis-end').textContent=msg('profileAxis',{n:numbers.format(minutes)});
  $('profile-bars').replaceChildren(...bins.map((n,i)=>{
    const bar=document.createElement('span');
    const label=msg('profileBin',{from:numbers.format(i*5),to:numbers.format(Math.min((i+1)*5,minutes)),n:numbers.format(n)});
    bar.title=label;bar.setAttribute('role','img');bar.setAttribute('aria-label',label);
    bar.style.height=n?Math.max(2,n/max*100)+'%':'0';
    return bar;
  }));
  const cases=current==='commute'?['caseReopen','caseCapacity','caseRecommend']:
    current==='sports'?['caseRecommend','caseCapacity','caseRain']:['caseRain','caseRecommend','caseCapacity'];
  $('profile-case-buttons').replaceChildren(...cases.map(key=>{
    const button=document.createElement('button');
    button.type='button';button.className='ghost';button.disabled=commandBusy;
    button.textContent=msg(key);
    button.addEventListener('click',()=>{
      if(commandBusy)return;
      $('intervention').value=commandText(key==='caseRecommend'?'advisorExample':key+'Input');
      $('intervention-form').requestSubmit();
    });
    return button;
  }));
}
function presetRun(next,replaceText) {
  invalidateShare();replayFocus=0;
  exitDemo();clearAdvisor();setPlaying(false);
  if(replaceText){
    if(rainFrame){cancelAnimationFrame(rainFrame);rainFrame=0;}
    rainOverride=null;
  }
  const previous=venue;
  scenarioSource=CityEngine.validate(next);
  venue=siteFor(next.profile,city);
  config=effectiveConfig(scenarioSource);
  comparisonSource=null;variant=null;
  clearFork();
  people=CityEngine.population(config.people,venue,config);
  baseline=CityEngine.simulate(config,people,venue);
  selected=null;time=0;feedback={prefix:'A'};
  if(replaceText){
    $('scenario').value=next.profile?profileSample(next.profile,language,venue,next):sample('scenario',language,venue);
  }
  if(previous!==venue) localizePage(language,previous);
  rebuild();renderFeedback();
}
function renderDemoStory() {
  const card=$('demo-story');
  const candidate=advisorReport?.ranked[advisorReport.applied];
  const demo=demoActive&&candidate;
  const wasHidden=card.hidden;
  card.hidden=!demo&&!resultStory;
  // Animate after the text is in place; keyed on the numbers so a language switch stays still.
  const key=[demo?'demo':'story',baseline.config.people,baseline.lastBoard,variant?.lastBoard,candidate?.last].join('|');
  if(!card.hidden)queueMicrotask(()=>{
    if(wasHidden)CityMotion.enter(card,{y:12});
    if(CityMotion.changed(card,key)&&!wasHidden)CityMotion.flash($('demo-times'));
  });
  card.classList.toggle('result-story',!demo);
  $('demo-metric-label').textContent=msg(baseline.config.profile==='commute'?'profileLast':'last');
  if(card.hidden) return;
  if(demo){
    $('demo-title').textContent=msg('demoTitle');
    $('demo-setup').textContent=msg('demoSetup',{n:numbers.format(config.people)});
    $('demo-summary').textContent=candidateDistribution(candidate)+' · '+advisorMargin(baseline,candidate,'last');
    const detail=variant?resultSummary().detail:'';
    $('demo-detail').textContent=detail;
    $('demo-detail').hidden=!detail;
    $('demo-times').textContent=clock(config.start+baseline.lastBoard)+'  →  '+clock(config.start+candidate.last);
    return;
  }
  const story=resultSummary();
  $('demo-title').textContent=story.title;
  $('demo-setup').textContent=story.setup;
  $('demo-summary').textContent=story.summary;
  $('demo-detail').textContent=story.detail;
  $('demo-detail').hidden=!story.detail;
  $('demo-times').textContent=story.times;
}
function exitDemo() {
  if(!demoActive)return;
  demoActive=false;
  renderDemoStory();
  try{
    if(location.protocol!=='file:'){
      const url=new URL(location.href);
      url.searchParams.delete('demo');
      history.replaceState(null,'',url);
    }
  } catch {}
}
async function startLondonDemo() {
  if(commandBusy) return;
  setCommandBusy(true);
  try{
    if(rainFrame){cancelAnimationFrame(rainFrame);rainFrame=0;}
    setPlaying(false);
    exitDemo();clearAdvisor();clearPendingCommand();
    const previous=venue;
    resultStory=false;
    demoActive=true;city='london';venue=CityVenues.all[city];
    mapMode='3d';mapFallback=false;Object.assign(camera,CityMap3D.viewDefault);
    rainOverride=null;scenarioSource=CityEngine.defaults;config=scenarioSource;
    clearFork();
    comparisonSource=null;variant=null;time=0;selected=null;feedback={prefix:'A'};
    people=CityEngine.population(config.people,venue,config);
    baseline=CityEngine.simulate(config,people,venue);
    $('scenario').value=sample('scenario',language,venue);
    $('intervention').value=commandText('advisorExample');
    transport.speed.value='120';
    localizePage(language,previous);rebuild();renderFeedback();
    try{
      if(location.protocol!=='file:'){
        const url=new URL(location.href);
        url.searchParams.set('demo','london');url.searchParams.set('city','london');
        url.searchParams.set('view','3d');history.replaceState(null,'',url);
      }
    } catch {}
    const request={budget:2,objective:'last',rules:[]};
    if(await recommendShuttles(request) && demoActive){
      if(matchMedia('(prefers-reduced-motion: reduce)').matches) setPlaying(false);
      $('demo-story').scrollIntoView({block:'start',behavior:'auto'});
    }
  } catch(error) {
    exitDemo();
    feedback={error:'parseFailed',sourceLanguage:language};renderFeedback();
  } finally{setCommandBusy(false);}
}
const incidentKindKey=incident=>({crash:'incidentCrash',road:'incidentRoad',exit:'incidentExit'}[incident.type]);
function incidentTargetName(incident){
  return msg(CityEngine.stations[incident.target].id);
}
function incidentRouteName(incident){
  if(incident.type==='exit') return incidentTargetName(incident);
  const edge=CityIncident.roadEdge(venue,incident.target);
  return edge?.name?.startsWith('Modeled') ? msg('incidentLocalLink',{stop:incidentTargetName(incident)}) :
    (edge?.name ? CityPlaceNames.local(edge.name,language) : incidentTargetName(incident));
}
function renderIncidentPanel(){
  const type=$('incident-kind').value;
  for(const id of ['incident-target','incident-start','incident-length']) $(id).disabled=type==='none';
  const hypothetical={type,target:Number($('incident-target').value),at:0,end:null};
  $('incident-model-note').textContent=type==='none'?msg('incidentNoneNote'):type==='exit'?msg('incidentExitNote'):
    msg('incidentRoadNote',{road:incidentRouteName(hypothetical)});
  const schedule=$('incident-schedule');
  const runs=activeRuns().filter(([r])=>r.config.incident);
  schedule.hidden=!runs.length;
  schedule.textContent=runs.map(([r,i])=>{
    const d=r.config.incident,stats=r.incidentStats;
    const period=msg('incidentWindow',{start:clock(r.config.start+d.at),
      end:d.end===null?msg('incidentUntilEnd'):clock(r.config.start+d.end)});
    const detail=d.type==='exit'?msg('incidentRerouted',{n:numbers.format(stats?.peopleRerouted||0)}):
      msg('incidentDetours',{n:numbers.format(stats?.detours||0)});
    return side(i)+' / '+msg(incidentKindKey(d))+' · '+incidentRouteName(d)+' · '+period+' · '+detail;
  }).join(' | ');
}
function incidentFeedback(error){
  const note=$('incident-error');
  note.hidden=false;
  note.textContent=msg(error);
}
function applySettingsToB(next){
  CityEngine.validate(next);
  exitDemo();clearAdvisor();invalidateShare();replayFocus=0;
  clearFork();
  comparisonSource=next;
  variant=CityEngine.simulate(effectiveConfig(next),people,venue);
  time=0;selected=null;feedback={prefix:'B'};
  rebuild();renderFeedback();
  setPlaying(!matchMedia('(prefers-reduced-motion: reduce)').matches);
}
function applyIncident(){
  if(commandBusy) return;
  const type=$('incident-kind').value;
  const next={...(comparisonSource ?? scenarioSource)};
  if(type==='none') delete next.incident;
  else {
    const inputs=['incident-target','incident-start','incident-length'].map(id=>$(id));
    if(inputs.some(x=>!x.value.trim())) {incidentFeedback('incidentInvalid');return;}
    const [target,start,length]=inputs.map(el=>Number(el.value));
    const i={type,target,at:start*60,end:length===0?null:(start+length)*60};
    if(!Number.isInteger(start)||!Number.isInteger(length)||length<0||!CityIncident.valid(i)){
      incidentFeedback('incidentInvalid');return;
    }
    if(type==='exit' && next.profile==='commute'){incidentFeedback('incidentEventOnly');return;}
    next.incident=i;
  }
  applySettingsToB(next);
}
function weatherLabel(level) {
  return level===0 ? msg('rainDry') : '☂ '+isolate(percentages.format(level));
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
  $('rain-follow').disabled=commandBusy||rainOverride===null;
  const active=activeRuns();
  const lines=active.flatMap(([run,j])=>!run.config.rainPlan?.length ? [] :
    [isolate(side(j))+': '+run.config.rainPlan.map(change=>
      msg('rainOffset',{time:duration(change.at)})+' → '+phaseLabel(change.intensity ?? CityRain.initial(run.config))).join(' · ')]);
  $('rain-schedule').hidden=!lines.length;
  $('rain-schedule').textContent=lines.join(language==='ar'?'\n':' | ');
}
function refreshRain(){
  rainFrame=0;
  exitDemo();
  clearAdvisor(true);
  config=effectiveConfig(scenarioSource);
  baseline=CityEngine.simulate(config,people,venue);
  if(comparisonSource) variant=CityEngine.simulate(effectiveConfig(comparisonSource),people,venue);
  const hadFork=Boolean(fork);
  clearFork();
  time=Math.min(time,endTime());
  if(hadFork){rebuild();renderFeedback();return;}
  cards[0].run=baseline;
  if(variant) cards[1].run=variant;
  renderBranch();
  transport.timeline.max=Math.max(1,endTime());
  renderRainControl();
  renderIncidentPanel();
  renderReplay();
  renderMetrics();
  renderFeedback();
  render();
}
$('rain-intensity').addEventListener('input',event=>{
  invalidateShare();
  rainOverride=Number(event.target.value)/100;
  renderRainControl();
  if(!rainFrame) rainFrame=requestAnimationFrame(refreshRain);
});
$('rain-follow').addEventListener('click',()=>{
  if(rainFrame) cancelAnimationFrame(rainFrame);
  invalidateShare();
  rainOverride=null;
  refreshRain();
});
$('rain-example').addEventListener('click',()=>{
  $('weather-command').value=commandText('rainExample');
  $('weather-command').focus();
});
$('weather-form').addEventListener('submit',event=>{
  event.preventDefault();
  if(commandBusy)return;
  const note=$('weather-result');
  try{
    // This field may only change timed weather. Keep the active B fleet, rail and incident settings.
    const schedule=CityRainInput.parse($('weather-command').value.trim(),language);
    if(!schedule||/[\p{L}\p{N}]/u.test(schedule.rest))throw new CityEngine.InputError('weatherSchedule');
    applySettingsToB({...(comparisonSource??scenarioSource),rainPlan:schedule.plan});
    note.textContent=msg('weatherApplied');note.classList.remove('error');
  }catch(error){
    note.textContent=msg('weatherSchedule');note.classList.add('error');
  }
  note.hidden=false;
});
$('profile').addEventListener('change',event=>{
  if(commandBusy) return;
  const id=event.target.value;
  presetRun(id?{...CityEngine.defaults,...CityScenarios.inputs(id)}:CityEngine.defaults,true);
});
function applyArrivalWindow(){
  if(commandBusy||!scenarioSource.profile) return;
  const field=$('arrival-minutes'),minutes=Number(field.value);
  if(!field.checkValidity() || !Number.isInteger(minutes) || minutes<5 || minutes>90){
    field.value=String(scenarioSource.arrivalMinutes);
    feedback={error:'profileRange',sourceLanguage:language};renderFeedback();return;
  }
  if(minutes!==scenarioSource.arrivalMinutes) presetRun({...scenarioSource,arrivalMinutes:minutes},false);
}
$('arrival-minutes').addEventListener('change',applyArrivalWindow);
$('arrival-minutes').addEventListener('keydown',event=>{
  if(event.key==='Enter'){event.preventDefault();applyArrivalWindow();}
});
$('profile-apply').addEventListener('click',applyArrivalWindow);
$('incident-kind').addEventListener('change',renderIncidentPanel);
$('incident-target').addEventListener('change',renderIncidentPanel);
$('incident-apply').addEventListener('click',applyIncident);

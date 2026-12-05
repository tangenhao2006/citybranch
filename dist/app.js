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
let snapshot=null,shareInvalid=false;
try{
  const token=new URLSearchParams(location.hash.slice(1)).get('s');
  if(token!==null) snapshot=CityShare.decode(token);
}catch(error){shareInvalid=true;}
if(snapshot){city=snapshot.city;mapMode=snapshot.view;}
let scenarioSource=snapshot?.a??CityEngine.defaults;
if(!snapshot && new URLSearchParams(location.search).get('demo')==='attraction')
  scenarioSource={...CityEngine.defaults,...CityScenarios.inputs('attraction')};
const siteFor=(profile,cityId)=>profile==='attraction'?CityVenues.attractions[cityId]:CityVenues.all[cityId];
let venue=siteFor(scenarioSource.profile,city);
let comparisonSource=snapshot?.b??null;
let rainOverride=null;
let rainFrame=0;
let config = scenarioSource;
let people = CityEngine.population(config.people,venue,config);
let baseline = CityEngine.simulate(config,people,venue);
let variant=comparisonSource?CityEngine.simulate(comparisonSource,people,venue):null;
let fork=snapshot?.c?CityEngine.simulate(snapshot.c,people,venue):null;
let forkFrom=snapshot?.cFrom?.toUpperCase()??null;
let branchPlan=null,branchMessage=null;
const side=index=>'ABC'[index];
const activeRuns=()=>[[baseline,0],[variant,1],[fork,2]].filter(([run])=>run);
let replayFocus=0;
let cards = [];
let selected = null;
let time = 0;
let playing = false;
let lastTick = 0;
let frameRequest = 0;
let llmEnabled = false;
let feedback={prefix:variant?'B':'A'};
let advisorEpoch=0, advisorReport=null, advisorProgress=null, advisorStale=false;
let stressSelection=null, stressReport=null, stressMessage=null;
let demoActive=false,commandBusy=false;
let pendingCommand=null, appliedCommand=null;
let attractionStory=null,tourPlayback=false,tourStart=null;
let numbers = new Intl.NumberFormat(language);
const percentFormat=lang=>new Intl.NumberFormat(lang,{style:'percent',maximumFractionDigits:1});
let percentages=percentFormat(language);
const context=site=>({
  site:language==='zh' ? site.siteZh || site.siteName : site.siteName,
  rail:language==='zh' ? site.railZh || site.railName : site.railName
});
const msg = (key, values) => CityI18n.display(language,key,{...context(venue),...values});
const commandText = key => CityI18n.message(language,key,context(venue));
const isolate = value => CityI18n.isolate(language,value);
const countLabel = count => msg('people',{n:numbers.format(count)});
const joinNames = names => new Intl.ListFormat(language).format(names);

function sample(kind,lang,site) {
  const key=kind==='intervention' && site.id!=='toronto' ? 'cityInterventionSample' : kind+'Sample';
  return CityI18n.message(lang,key,{site:lang==='zh' ? site.siteZh || site.siteName : site.siteName,
    rail:lang==='zh' ? site.railZh || site.railName : site.railName});
}

const profileKey=id=>id ? 'profile'+id[0].toUpperCase()+id.slice(1) : 'profileQuick';
function profileSample(id,lang,site,params){
  const values={
    site:lang==='zh'?site.siteZh||site.siteName:site.siteName,
    rail:lang==='zh'?site.railZh||site.railName:site.railName,
    n:new Intl.NumberFormat(lang,{useGrouping:false}).format(params.people),
    time:clock(params.start).slice(0,5),event:CityI18n.message(lang,profileKey(id))
  };
  return CityI18n.message(lang,id==='attraction'?'attractionScenario':id==='commute'?'profileScenarioTransit':'profileScenarioEvent',values);
}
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
  $('city').disabled=commandBusy;
  $('profile').replaceChildren(...[null,...Object.keys(CityScenarios.profiles)].map(id=>{
    const option=document.createElement('option');
    option.value=id||'';option.textContent=msg(profileKey(id));return option;
  }));
  $('profile').value=scenarioSource.profile||'';
  const site=context(venue).site, cityName=CityVenues.name(city,language);
  $('city').closest('.venue-select').querySelector('.venue-note').dataset.copy=venue.synthetic?'attractionCityHint':'cityNote';
  $('venue-name').textContent=language==='zh' ? cityName+' · '+site : isolate(site)+' · '+cityName;
  const source=$('venue-source');
  source.hidden=!venue.source;
  if(venue.source) source.href=venue.source; else source.removeAttribute('href');
  for (const element of document.querySelectorAll('[data-copy]')) {
    element.textContent=msg(element.dataset.copy);
  }
  for (const [selector,attribute,key] of [['[data-aria]','aria-label','aria'],['[data-title]','title','title'],['[data-placeholder]','placeholder','placeholder']]) {
    for (const element of document.querySelectorAll(selector)) {
      element.setAttribute(attribute,msg(element.dataset[key]));
    }
  }
  for (const kind of ['scenario','intervention']) {
    const field=$(kind);
    const oldSample=sample(kind,previousLanguage,previousVenue);
    if(kind==='scenario' && scenarioSource.profile &&
       (!field.value.trim() || field.value===profileSample(scenarioSource.profile,previousLanguage,previousVenue,scenarioSource))){
      field.value=profileSample(scenarioSource.profile,language,venue,scenarioSource);
    } else if(demoActive && kind==='intervention' && field.value===CityI18n.message(previousLanguage,'advisorExample')){
      field.value=commandText('advisorExample');
    } else if (!field.value.trim() || field.value===oldSample) field.value=sample(kind,language,venue);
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
  stressSelection=null;stressReport=null;stressMessage=null;
  renderAdvisor();
}
function advisorMargin(base,best,objective) {
  if(best.remaining<base.remaining) return msg('advisorMoreServed',{n:numbers.format(base.remaining-best.remaining)});
  if(best.remaining>0) return msg('advisorPartial',{n:numbers.format(best.remaining)});
  if(objective==='peak' && best.peak<base.peakTotal) {
    return msg('advisorPeakGain',{n:numbers.format(base.peakTotal-best.peak)});
  }
  if(objective==='wait' && best.maxWait<base.maxWait) {
    return msg('advisorWaitGain',{time:duration(base.maxWait-best.maxWait)});
  }
  if(objective==='last' && base.lastBoard!==null && best.last!==null && best.last<base.lastBoard) {
    return msg('advisorFaster',{time:duration(base.lastBoard-best.last)});
  }
  return msg('advisorNoGain');
}
function advisorFocusName(station) {
  return station===null?msg('advisorWholeQueue'):msg(CityEngine.stations[station].id);
}
function ruleLabel(rule) {
  const args={stop:advisorFocusName(rule.station),n:numbers.format(rule.n)};
  if(rule.type==='queueMax') return msg('advisorRuleQueue',args);
  return msg(rule.type==='stationMin'?'advisorRuleMin':'advisorRuleMax',args);
}
function renderAdvisorRequest(request) {
  const out=$('advisor-understood');
  out.hidden=!request;
  if(!request){out.textContent='';return;}
  const objective=msg({last:'advisorGoalLast',peak:'advisorGoalPeak',wait:'advisorGoalWait'}[request.objective]);
  const understood=msg('advisorUnderstood',{objective,n:numbers.format(request.budget)});
  out.textContent=[understood,...request.rules.map(ruleLabel)].join(' · ');
}
function failureReason(report) {
  if(report.failure==='stations'){
    const min=[0,0,0],max=[Infinity,Infinity,Infinity];
    for(const rule of report.request.rules){
      if(rule.type==='stationMin') min[rule.station]=Math.max(min[rule.station],rule.n);
      if(rule.type==='stationMax') max[rule.station]=Math.min(max[rule.station],rule.n);
    }
    const conflict=min.findIndex((n,i)=>n>max[i]);
    if(conflict>=0) return msg('advisorConflict',{stop:advisorFocusName(conflict),
      min:numbers.format(min[conflict]),max:numbers.format(max[conflict])});
    const sum=min.reduce((a,b)=>a+b,0);
    return msg('advisorBudgetConflict',{n:numbers.format(sum),max:numbers.format(report.allowed)});
  }
  const failures=report.observed.filter(item=>item.best>item.rule.n);
  if(!failures.length) return msg('advisorJointFailure');
  return msg('advisorQueueFailure',{evidence:joinNames(failures.map(item=>msg('advisorObserved',{
    stop:advisorFocusName(item.rule.station),n:numbers.format(item.best),max:numbers.format(item.rule.n)
  })))});
}
function candidateDistribution(candidate) {
  const adds=CityEngine.stations.flatMap((stop,i)=>candidate.add[i]>0 ?
    [msg('advisorAdd',{stop:msg(stop.id),n:numbers.format(candidate.add[i])})]:[]);
  return adds.length?joinNames(adds):msg('advisorKeep');
}
const usesWembleyDemo=()=>demoActive&&venue.id==='london'&&!config.profile;
function renderStress() {
  $('stress-setup').textContent=msg(usesWembleyDemo()?'stressWembleySetup':'stressSetup');
  const candidates=advisorReport?.failure ? [] : advisorReport?.ranked ?? [];
  const ready=candidates.length>=2;
  $('stress-empty').hidden=ready;
  $('stress-form').hidden=!ready;
  $('stress-results').hidden=!ready||!stressReport;
  const status=$('stress-status');
  status.hidden=!ready||!stressMessage;
  status.textContent=stressMessage?msg(stressMessage):'';
  if(!ready) return;
  if(!stressSelection){
    const sameFleetSize=candidates.findIndex((item,index)=>index>0 && item.added===candidates[0].added);
    stressSelection=[0,Math.max(1,sameFleetSize)];
  }
  for(const [i,id] of ['stress-a','stress-b'].entries()){
    const select=$(id);
    select.replaceChildren(...candidates.map((candidate,index)=>new Option(msg('stressCandidate',{
      rank:numbers.format(index+1),plan:candidateDistribution(candidate)
    }),String(index))));
    select.value=String(stressSelection[i]);
  }
  if(!stressReport) return;

  const {wins,incomplete,worstDelay,worstCase,rows}=stressReport;
  const slowest=side=>worstDelay[side]===null?'—':duration(worstDelay[side])+
    (worstCase[side]?' ('+msg(worstCase[side])+')':'');
  const measures=[
    ['stressWins',{a:numbers.format(wins.A),b:numbers.format(wins.B),ties:numbers.format(wins.tie)}],
    ['stressWorst',{a:slowest('A'),b:slowest('B')}],
    ['stressIncomplete',{a:numbers.format(incomplete.A),b:numbers.format(incomplete.B)}]
  ];
  $('stress-summary').replaceChildren(...measures.map(([key,values])=>{
    const label=document.createElement('p');
    label.textContent=msg(key,values);
    return label;
  }));

  const boardingTime=outcome=>outcome.remaining ? msg('incomplete') :
    outcome.last===null ? msg('noPassengers') : clock(config.start+outcome.last);
  $('stress-rows').replaceChildren(...rows.map(({condition,people,capped,capacity,railReopensAt,a,b,winner,delta})=>{
    const row=document.createElement('tr'),label=document.createElement('th');
    label.scope='row';
    label.textContent=msg(condition.id);
    const demand=document.createElement('small');
    demand.textContent=countLabel(people)+(capped?' · '+msg('stressDemandCap'):'');
    label.append(demand);
    if(condition.service){
      const detail=document.createElement('small');
      detail.textContent=condition.service==='seats'
        ? msg('stressSeatsDetail',{n:numbers.format(capacity)})
        : railReopensAt===undefined ? msg('stressRailClosed')
        : msg('stressRailDetail',{time:clock(config.start+railReopensAt)});
      label.append(detail);
    }
    row.append(label);
    for(const outcome of [a,b]){
      const cell=row.insertCell(),time=document.createElement('bdi'),remaining=document.createElement('small');
      time.textContent=boardingTime(outcome);
      remaining.textContent=msg('stressUnboarded',{n:numbers.format(outcome.remaining)});
      cell.append(time,remaining);
    }
    const decision=row.insertCell(),gap=document.createElement('small');
    decision.textContent=msg(winner==='tie'?'stressTie':'stressWinner',{side:winner});
    gap.textContent=delta===null?msg('stressNoGap') : delta===0 ? msg('same') :
      msg('stressGap',{side:delta>0?'B':'A',time:duration(Math.abs(delta))});
    decision.append(gap);
    return row;
  }));
}

function renderAdvisor() {
  renderStress();
  const status=$('advisor-status'),options=$('advisor-options');
  const focusIndex=document.activeElement?.dataset?.advisorIndex;
  status.hidden=!advisorReport&&!advisorProgress&&!advisorStale;
  status.classList.toggle('advisor-infeasible',Boolean(advisorReport?.failure));
  renderAdvisorRequest(advisorReport?.request ?? advisorProgress?.request);
  if(advisorProgress) {
    status.textContent=msg('advisorRunning',{n:numbers.format(advisorProgress.done),total:numbers.format(advisorProgress.total)});
    options.replaceChildren();return;
  }
  if(!advisorReport) {
    status.textContent=advisorStale?msg('advisorStale'):'';
    options.replaceChildren();return;
  }
  const {ranked,request,applied,tested}=advisorReport;
  const checked=msg('advisorChecked',{n:numbers.format(tested),budget:numbers.format(request.budget)});
  if(advisorReport.failure){
    status.textContent=(tested?checked+' ':'')+failureReason(advisorReport);
    options.replaceChildren();return;
  }
  const feasible=request.rules.length ? ' '+msg('advisorFeasible',{n:numbers.format(ranked.length)}) : '';
  status.textContent=checked+feasible+' '+advisorMargin(baseline,ranked[0],request.objective);
  const buttons=ranked.slice(0,3).map((candidate,index)=>{
    const button=document.createElement('button');
    button.type='button';button.className='advisor-option';
    button.dataset.advisorIndex=index;button.setAttribute('aria-pressed',String(index===applied));
    const heading=document.createElement('strong');
    heading.textContent=index===0?msg('advisorBest'):msg('advisorAlternative',{n:numbers.format(index)});
    const distribution=document.createElement('span');
    distribution.textContent=candidateDistribution(candidate);
    const metric=document.createElement('small');
    const result=candidate.remaining>0 ? msg('advisorUnserved',{n:numbers.format(candidate.remaining)}) :
      candidate.last===null ? msg('noPassengers') : msg('advisorBoard',{time:clock(config.start+candidate.last)});
    metric.textContent=result+' · '+msg('peak')+': '+countLabel(candidate.peak)
      +(request.objective==='wait' ? ' · '+msg('advisorWorstWait',{time:duration(candidate.maxWait)}) : '');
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
  invalidateShare();replayFocus=0;
  advisorReport.applied=index;
  clearFork();
  comparisonSource={...scenarioSource,fleet:[...candidate.fleet]};
  variant=CityEngine.simulate(effectiveConfig(comparisonSource),people,venue);
  time=0;
  rebuild();setPlaying(true);
  feedback={prefix:'B'};renderFeedback();renderAdvisor();renderDemoStory();
}
function clearFailedComparison(){
  setPlaying(false);time=0;selected=null;
  clearFork();
  comparisonSource=null;variant=null;feedback={prefix:'A'};
  rebuild();renderFeedback();renderAdvisor();renderDemoStory();
}
async function recommendShuttles(request) {
  if(rainFrame){cancelAnimationFrame(rainFrame);refreshRain();}
  clearAdvisor();
  const token=++advisorEpoch;
  const inputs={config,people,venue};
  const all=CityAdvisor.allocations(inputs.config.fleet,request.budget);
  const candidates=CityAdvisor.filterAllocations(all,request);
  const evaluated=[];
  $('advisor').open=true;
  if(!candidates.length){
    advisorReport={request,tested:0,ranked:[],failure:'stations',allowed:all.at(-1)?.added ?? 0};
    clearFailedComparison();
    return false;
  }
  advisorProgress={request,done:0,total:candidates.length};
  renderAdvisor();
  try {
    for(let i=0;i<candidates.length;i++){
      if(i%6===0){
        await new Promise(resolve=>setTimeout(resolve,0));
        if(token!==advisorEpoch) return false;
      }
      evaluated.push(CityAdvisor.evaluate(candidates[i],inputs.config,inputs.people,inputs.venue));
      if(i%6===5) {advisorProgress.done=i+1;renderAdvisor();}
    }
    if(token!==advisorEpoch) return false;
    const ranked=evaluated.filter(x=>CityAdvisor.satisfiesMetrics(x,request)).sort(CityAdvisor.rank(request));
    const observed=request.rules.filter(rule=>rule.type==='queueMax').map(rule=>({rule,
      best:Math.min(...evaluated.map(x=>rule.station===null?x.peak:x.peakByStop[rule.station]))}));
    advisorProgress=null;advisorReport={request,ranked,observed,tested:evaluated.length,applied:0};
    if(!ranked.length){
      advisorReport.failure='queues';
      clearFailedComparison();
      return false;
    }
    applyAdvisor(0);
    return true;
  } catch(error) {
    if(token===advisorEpoch) clearAdvisor();
    throw error;
  }
}
function renderDemoStory() {
  const card=$('demo-story');
  const candidate=advisorReport?.ranked[advisorReport.applied];
  card.hidden=!demoActive||!candidate;
  if(card.hidden) return;
  $('demo-setup').textContent=msg('demoSetup',{n:numbers.format(config.people)});
  $('demo-summary').textContent=candidateDistribution(candidate)+' · '+advisorMargin(baseline,candidate,'last');
  $('demo-times').textContent=clock(config.start+baseline.lastBoard)+'  →  '+clock(config.start+candidate.last);
}
function exitDemo() {
  if(!demoActive&&!attractionStory)return;
  demoActive=false;attractionStory=null;tourPlayback=false;tourStart=null;
  renderDemoStory();renderAttractionStory();
  try{
    if(location.protocol!=='file:'){
      const url=new URL(location.href);
      url.searchParams.delete('demo');
      history.replaceState(null,'',url);
    }
  } catch {}
}
function setCommandBusy(active){
  commandBusy=active;
  document.querySelectorAll('.command button').forEach(button=>button.disabled=active);
  $('language').disabled=active;
  $('city').disabled=active;
  $('branch-example').disabled=active;
  $('branch-form').querySelector('button').disabled=active;
  $('branch-apply').disabled=active;
  for(const id of ['demo-play','attraction-demo-play','twin-open','history-open','rain-intensity','rain-example','incident-apply','weather-command'])
    $(id).disabled=active;
  $('rain-follow').disabled=active||rainOverride===null;
  $('weather-form').querySelector('[type=submit]').disabled=active;
  for(const id of ['command-prompt','command-continue','command-confirm-partial','command-cancel'])$(id).disabled=active;
  $('profile').disabled=active;
  $('arrival-minutes').disabled=active;
  $('profile-apply').disabled=active;
  $('profile-case-buttons').querySelectorAll('button').forEach(b=>b.disabled=active);
}
async function startLondonDemo() {
  if(commandBusy) return;
  setCommandBusy(true);
  try{
    if(rainFrame){cancelAnimationFrame(rainFrame);rainFrame=0;}
    setPlaying(false);
    exitDemo();clearAdvisor();clearPendingCommand();
    const previous=venue;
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

function tourStops(story) {
  return {open:0,dispatch:story.dispatchAt,storm:story.stormAt,close:story.closeAt,peak:story.peak.time};
}
function renderAttractionStory(relabel=false) {
  const panel=$('attraction-story');
  panel.hidden=!attractionStory;
  if(!attractionStory)return;
  const {runs,peak,report,stormAt,dispatchAt,closeAt}=attractionStory;
  const t=Math.floor(time), n=v=>numbers.format(v), moment=offset=>clock(config.start+offset);
  const phase=t>=peak.time?'peak':t>=closeAt?'close':t>=stormAt?'storm':t>=dispatchAt?'dispatch':'open';
  if(relabel || !$('tour-data').children.length){
    $('tour-setup').textContent=msg('tourSetup',{n:n(config.people),storm:moment(stormAt),dispatch:moment(dispatchAt),
      buses:n(runs[2].config.reinforcement.count)});
    $('tour-command').textContent=msg('tourCommand',{minute:n(dispatchAt/60)});
    const stops=tourStops(attractionStory);
    $('tour-chapters').querySelectorAll('button').forEach(btn=>{
      btn.textContent=msg(btn.dataset.copy)+' · '+moment(stops[btn.dataset.tour]).slice(0,btn.dataset.tour==='peak'?8:5);
    });
    $('tour-data').replaceChildren(...['tourEntry','tourInside','tourShuttle'].map(key=>{
      const tr=document.createElement('tr'),label=document.createElement('th');
      label.scope='row';label.textContent=msg(key);tr.append(label);
      for(let i=0;i<3;i++)tr.append(document.createElement('td'));
      return tr;
    }));
  }
  const set=(element,txt)=>{if(element.textContent!==txt)element.textContent=txt;};
  set($('tour-clock'),msg('tourAt',{time:moment(t)}));
  const data=CityAttractionDemo.measure(runs,t);
  ['waiting','inside','shuttle'].forEach((key,j)=>data.forEach((v,i)=>set($('tour-data').children[j].cells[i+1],n(v[key]))));
  $('tour-chapters').querySelectorAll('button').forEach(btn=>{
    const value=String(phase===btn.dataset.tour);
    if(btn.getAttribute('aria-current')!==value)btn.setAttribute('aria-current',value);
  });
  const [a,b,c]=report.map(row=>row.shuttle);
  set($('tour-takeaway'),msg({open:'tourIntro',dispatch:'tourDeploy',storm:'tourDownpour',close:'tourClosing',peak:'tourResult'}[phase],{
    time:moment(peak.time),a:n(a),b:n(b),c:n(c),saved:n(b-c)
  }));
}
function seekTour(point){
  if(!attractionStory)return;
  tourPlayback=false;tourStart=null;
  time=tourStops(attractionStory)[point];setPlaying(false);
}
function replayTour(){
  if(!attractionStory)return;
  if(matchMedia('(prefers-reduced-motion: reduce)').matches){seekTour('peak');return;}
  time=0;tourPlayback=true;tourStart=null;setPlaying(true);
}
function startAttractionDemo({view='2d',navigate=true}={}){
  if(commandBusy)return;
  const story=CityAttractionDemo.create();
  if(rainFrame){cancelAnimationFrame(rainFrame);rainFrame=0;}
  const previous=venue;
  setPlaying(false);
  exitDemo();clearAdvisor();invalidateShare();
  clearFork();branchMessage=null;
  attractionStory=story;city='toronto';venue=story.venue;people=story.people;
  [baseline,variant,fork]=story.runs;
  scenarioSource=config=baseline.config;comparisonSource=variant.config;forkFrom='B';
  rainOverride=null;selected=null;time=0;replayFocus=1;feedback={prefix:'A'};
  mapMode=view;mapFallback=false;Object.assign(camera,CityMap3D.viewDefault);
  $('scenario').value=profileSample('attraction',language,venue,scenarioSource);
  $('intervention').value='';
  $('branch-command').value='';
  transport.speed.value='240';
  localizePage(language,previous);rebuild();renderFeedback();
  if(navigate && location.protocol!=='file:'){
    const url=new URL(location.href);
    url.hash='';url.searchParams.set('demo','attraction-abc');
    url.searchParams.set('city',city);url.searchParams.set('view',view);
    history.replaceState(null,'',url);
  }
  $('attraction-story').scrollIntoView({block:'start',behavior:'auto'});
  replayTour();
}

const incidentKindKey=incident=>({crash:'incidentCrash',road:'incidentRoad',exit:'incidentExit'}[incident.type]);
function incidentTargetName(incident){
  return msg(CityEngine.stations[incident.target].id);
}
function incidentRouteName(incident){
  if(incident.type==='exit') return incidentTargetName(incident);
  const edge=CityIncident.roadEdge(venue,incident.target);
  return edge?.name?.startsWith('Modeled') ? msg('incidentLocalLink',{stop:incidentTargetName(incident)}) :
    edge?.name || incidentTargetName(incident);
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
function replayText(run,index,elapsed){
  const info=CityReplay.snapshot(run,elapsed);
  const prefix=side(index);
  if(info.stop===null) return isolate(prefix)+' / '+msg('replayClear',{time:clock(config.start+elapsed)});
  const next=info.next===null?msg('noBus'):msg('nextBus',{time:duration(info.next-elapsed)});
  return isolate(prefix)+' / '+msg('replayQueue',{time:clock(config.start+elapsed),
    total:countLabel(info.total),stop:msg(CityEngine.stations[info.stop].id),queue:countLabel(info.queue),next});
}
function renderReplay(){
  const runs=activeRuns();
  if(replayFocus>=runs.length) replayFocus=0;
  const peaks=runs.map(([run])=>CityReplay.peak(run));
  const elapsed=peaks[replayFocus].time;
  $('peak-buttons').replaceChildren(...peaks.map((point,i)=>{
    const button=document.createElement('button');
    button.className='ghost';button.type='button';
    button.setAttribute('aria-pressed',String(replayFocus===i));
    button.textContent=msg('replayPeak',{side:side(runs[i][1]),n:countLabel(point.total),time:clock(config.start+point.time)});
    button.addEventListener('click',()=>{
      replayFocus=i;time=point.time;selected=point.stop;setPlaying(false);renderReplay();
      $('peak-buttons').children[i]?.focus({preventScroll:true});
      $('workspace').scrollIntoView({block:'start',behavior:'auto'});
    });
    return button;
  }));
  const stops=runs.flatMap(([run,index])=>{
    const last=CityReplay.bottleneck(run);
    return last?[msg('replayLastStop',{side:side(index),stop:msg(CityEngine.stations[last.stop].id),time:clock(config.start+last.time)})]:[];
  });
  $('replay-detail').textContent=[...runs.map(([r,i])=>replayText(r,i,elapsed)),...stops].join(language==='ar'?'\n':' | ');
}
function invalidateShare(){
  clearPendingCommand();
  $('share-status').hidden=true;$('share-fallback').hidden=true;
  $('share-url').value='';
}
async function copyShare(){
  const status=$('share-status'),fallback=$('share-fallback'),field=$('share-url');
  status.hidden=false;
  let link;
  try{
    link=CityShare.link({city,view:mapMode,a:baseline.config,b:variant?.config??null,c:fork?.config??null,cFrom:forkFrom?.toLowerCase()??null},location.href);
  }catch(error){status.textContent=msg('shareInvalid');return;}
  field.value=link;
  try{
    if(!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable');
    await navigator.clipboard.writeText(link);
    fallback.hidden=true;status.textContent=msg('branchShareCopied');
  }catch(error){
    fallback.hidden=false;status.textContent=msg('shareReady');field.focus();field.select();
  }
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
function renderFeedback() {
  const {error, prefix, parsed, detail, sourceLanguage}=feedback;
  const current=prefix==='B' && variant ? variant.config : config;
  $('feedback').textContent=error
    ? (language===sourceLanguage && detail ? detail : msg(error))
    : isolate(prefix)+' / '+configSummary(current)+(parsed?' · '+msg('llm'):'');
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
  renderAttractionStory(true);
  render();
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
  renderAttractionStory();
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
    } else if (variant) {
      const left=document.createElement('bdi'),right=document.createElement('bdi');
      left.textContent=a;right.textContent=b;
      value.className='metric-times';
      value.append(left,' → ',right);
    } else value.textContent=a;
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
  $('metrics').replaceChildren(...items);
}
function tick(now) {
  frameRequest=0;
  if(!playing) return;
  if(tourPlayback && attractionStory){
    if(tourStart===null)tourStart=now;
    time=CityAttractionDemo.playhead(attractionStory,now-tourStart);
    if(time>=attractionStory.peak.time){seekTour('peak');return;}
    render();frameRequest=requestAnimationFrame(tick);return;
  }
  if(lastTick) time=Math.min(endTime(),time+Math.min(now-lastTick,100)*Number(transport.speed.value)/1000);
  lastTick=now;
  if(time>=endTime()) setPlaying(false);
  else {render();frameRequest=requestAnimationFrame(tick);}
}
function setPlaying(active) {
  playing=active;
  if(!active){tourPlayback=false;tourStart=null;}
  lastTick=0;
  if(frameRequest) cancelAnimationFrame(frameRequest);
  frameRequest=playing?requestAnimationFrame(tick):0;
  render();
}
function configSummary(c) {
  return msg('summary',{
    people:countLabel(c.people),weather:weatherLabel(CityRain.initial(c)),
    metro:c.railReopensAt!==undefined ? msg('profileRailAt',{rail:context(venue).rail,time:clock(c.start+c.railReopensAt)}) : msg(c.metro?'metroOpen':'metroClosed'),
    fleet:c.fleet.map(n=>numbers.format(n)).join(' / '),
    stops:CityEngine.stations.map(station=>msg(station.id)).join(language==='ar'?'، ':' / ')
  });
}
async function parseInput(text,kind,base) {
  const incidentCommand=CityIncident.parse(text);
  const afterIncident=incidentCommand ? incidentCommand.rest : text;
  const schedule=CityRainInput.parse(afterIncident,language);
  const afterWeather=schedule ? schedule.rest.trim() : afterIncident;
  const railTiming=CityRailTiming.parse(afterWeather);
  const rest=railTiming ? railTiming.rest : afterWeather;
  const namedProfile=kind==='scenario' && base.profile && CityScenarios.detect(text)===base.profile;
  let next;
  if((schedule||railTiming||incidentCommand) && !/[\p{L}\p{N}]/u.test(rest)){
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
    if(base.railReopensAt!==undefined && next.metro===base.metro) next.railReopensAt=base.railReopensAt;
    if(base.profile){
      next.profile=base.profile;
      for(const key of ['arrivalMinutes','dwellMinutes','closingMinutes','entryRate'])
        if(base[key]!==undefined) next[key]=base[key];
    }
    if(base.incident) next.incident=base.incident;
  } else {
    try{
      next=CityEngine.parse(CityLocaleInput.normalize(CityLocaleInput.replaceRailName(rest,venue),language),kind,base);
    }catch(error){
      if(!namedProfile || error.code!=='badScenario') throw error;
      next={...base,fleet:[...base.fleet]};
    }
  }
  if(schedule) next.rainPlan=schedule.plan;
  if(railTiming){next.railReopensAt=railTiming.at;next.metro=false;}
  if(incidentCommand) next.incident=incidentCommand.incident;
  if(next.incident?.type==='exit' && next.profile==='commute') throw new CityEngine.InputError('incidentEventOnly');
  return CityEngine.validate(next);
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
function clearPendingCommand(){
  if(!pendingCommand)return;
  pendingCommand=null;
  $('command-prompt').value='';
  $('command-review-error').hidden=true;
  renderCommandReview();
}
function renderCommandReview(){
  const p=pendingCommand;
  $('command-review').hidden=!p;
  if(!p)return;
  const {question,unsupported,text}=p.prepared;
  $('command-question').textContent=msg(question||'commandUnsupported');
  $('command-clarify').hidden=!question;
  $('command-detail').hidden=Boolean(question);
  $('command-detail').textContent=msg(text?'commandKept':'commandNothing');
  $('command-confirm-partial').hidden=Boolean(question||!text);
  $('command-unsupported').hidden=!unsupported.length;
  $('command-unsupported').replaceChildren(...unsupported.map(line=>{
    const item=document.createElement('li');item.dir='auto';item.textContent=line;return item;
  }));
}
function requestCommandReview(kind,input,prepared,start){
  clearPendingCommand();
  pendingCommand={kind,input,prepared,start,source:baseline,language};
  renderCommandReview();
  if(!prepared.question)$('command-question').focus();
}
function renderAppliedCommand(){
  const p=appliedCommand,node=$('command-applied');
  if(!p||p.run!==(p.kind==='scenario'?baseline:variant)){
    node.hidden=true;
    appliedCommand=null;
    return;
  }
  const {run,base,kind}=p,c=run.config,out=[];
  const hhmm=(sec)=>clock(sec).slice(0,5);
  for(const [idx,n] of c.fleet.entries()){
    const d=n-base.fleet[idx];
    if(d)out.push(msg('commandFleet',{stop:msg(CityEngine.stations[idx].id),delta:(d>0?'+':'−')+numbers.format(Math.abs(d))}));
  }
  if(c.people!==base.people)out.push(countLabel(c.people));
  if(c.start!==base.start)out.push(msg('commandStart',{time:hhmm(c.start)}));
  if(c.capacity!==base.capacity)out.push(msg('commandSeats',{n:numbers.format(c.capacity)}));
  if(c.metro!==base.metro||c.railReopensAt!==base.railReopensAt){
    out.push(c.railReopensAt!==undefined?msg('railResumes',{time:hhmm(c.start+c.railReopensAt)}):msg(c.metro?'metroOpen':'metroClosed'));
  }
  if(CityRain.initial(c)!==CityRain.initial(base))out.push(msg('commandRainNow',{phase:phaseLabel(CityRain.initial(c))}));
  if(JSON.stringify(c.rainPlan)!==JSON.stringify(base.rainPlan)&&c.rainPlan){
    for(const {at} of c.rainPlan)out.push(msg('commandWeatherAt',{time:hhmm(c.start+at),phase:phaseLabel(run.weather.at(at))}));
  }
  if(c.incident&&JSON.stringify(c.incident)!==JSON.stringify(base.incident)){
    out.push(msg('incidentStarts',{kind:msg(incidentKindKey(c.incident)),stop:incidentRouteName(c.incident),time:hhmm(c.start+c.incident.at)}));
  }
  const label=msg('commandApplied',{side:kind==='scenario'?'A':'B',changes:out.join(' · ')||msg('commandNoChange')});
  node.hidden=false;
  if(node.textContent!==label)node.textContent=label;
}
function commandStart(input,base,kind){
  if(kind!=='scenario')return base.start;
  // Do not confuse 22:20 in an opening instruction with a scenario start.
  const onset=input.split(/[，,。；;]+/u).find(clause=>/散场|散場|开场|開始|开始|starts?|ends?|starting/i.test(clause));
  if(!onset)return base.start;
  try{return CityEngine.parse(CityLocaleInput.normalize(onset,language),'scenario',base).start;}
  catch{return base.start;}
}
async function executeCommand(kind,input,approved=null){
  if(commandBusy)return;
  setCommandBusy(true);
  try {
    const isScenario=kind==='scenario';
    if(!input)throw new CityEngine.InputError('empty');
    const request=CityAdvisor.parseRequest(input,language);
    if(request!==null){
      if(isScenario)throw new CityEngine.InputError('advisorUseB');
      clearPendingCommand();exitDemo();
      await recommendShuttles(request);
      return;
    }
    let base=scenarioSource;
    const legacySample=isScenario&&input===sample('scenario',language,venue) && scenarioSource.profile!=='attraction';
    if(isScenario){
      const detected=legacySample?null:CityScenarios.detect(input);
      const profile=legacySample?null:(detected||scenarioSource.profile);
      base=profile?{...CityEngine.defaults,...CityScenarios.inputs(profile)}:CityEngine.defaults;
      if(profile&&profile===scenarioSource.profile)
        for(const key of ['arrivalMinutes','dwellMinutes','closingMinutes','entryRate'])
          if(scenarioSource[key]!==undefined)base[key]=scenarioSource[key];
    }
    const start=commandStart(input,base,kind);
    const contextualSample=isScenario&&base.profile&&input===profileSample(base.profile,language,venue,base);
    const publishedSample=input===sample(kind,language,venue);
    const prepared=approved??(publishedSample||contextualSample?{text:input,question:null,unsupported:[]}:CityNatural.prepare(input,start,language,{strict:!isScenario}));
    if(!approved&&(prepared.question||prepared.unsupported.length)){
      requestCommandReview(kind,input,prepared,start);
      return;
    }
    const next=await parseInput(prepared.text,kind,base);
    const previous=venue;
    // Validate and run first. An error or a clarification never changes A, B, C, or a share link.
    let run,newPeople,newVenue,activeConfig;
    if(isScenario){
      newVenue=siteFor(next.profile,city);
      activeConfig=effectiveConfig(next);
      newPeople=CityEngine.population(activeConfig.people,newVenue,activeConfig);
      run=CityEngine.simulate(activeConfig,newPeople,newVenue);
    }else{
      if(next.people!==config.people||next.start!==config.start)throw new CityEngine.InputError('sameOrigin');
      run=CityEngine.simulate(effectiveConfig(next),people,venue);
    }
    exitDemo();invalidateShare();replayFocus=0;clearAdvisor();clearFork();
    if(isScenario){
      scenarioSource=next;venue=newVenue;config=activeConfig;people=newPeople;baseline=run;
      comparisonSource=null;variant=null;
    }else{
      comparisonSource=next;variant=run;
    }
    appliedCommand={kind,base:effectiveConfig(base),run};
    time=0;
    if(previous!==venue)localizePage(language,previous);
    rebuild();
    setPlaying(!matchMedia('(prefers-reduced-motion: reduce)').matches);
    feedback={prefix:isScenario?'A':'B',parsed:llmEnabled};
    renderFeedback();
  }catch(error){
    const type=error.code==='advisorMixed'?'advisorUnsupported':error.code;
    const code=error instanceof CityEngine.InputError||['weatherSchedule','advisorRange','advisorUnsupported','railTimingError','profileRange','incidentInvalid','incidentEventOnly'].includes(type)?type:error.name==='TimeoutError'?'timeout':'parseFailed';
    if(code.startsWith('advisor')){$('advisor').open=true;}
    feedback={error:code,detail:error.detail,sourceLanguage:language};renderFeedback();
  }finally{
    setCommandBusy(false);
    if(pendingCommand?.prepared.question)$('command-prompt').focus();
  }
}
function submit(event,kind){
  event.preventDefault();
  if(commandBusy)return;
  clearPendingCommand();
  executeCommand(kind,$(kind).value.trim());
}
$('scenario-form').addEventListener('submit',event=>submit(event,'scenario'));
$('intervention-form').addEventListener('submit',event=>submit(event,'intervention'));
for(const id of ['scenario','intervention'])$(id).addEventListener('input',clearPendingCommand);
$('command-cancel').addEventListener('click',()=>{
  const p=pendingCommand;clearPendingCommand();if(p)$(p.kind).focus();
});
$('command-confirm-partial').addEventListener('click',()=>{
  const p=pendingCommand;
  if(!p||commandBusy||p.source!==baseline||p.language!==language||p.prepared.question||!p.prepared.text)return;
  clearPendingCommand();
  executeCommand(p.kind,p.input,p.prepared);
});
$('command-clarify').addEventListener('submit',event=>{
  event.preventDefault();
  const p=pendingCommand;
  if(!p||commandBusy||p.source!==baseline||p.language!==language)return;
  let resolved=null;
  try{resolved=CityNatural.resolve(p.input,$('command-prompt').value,p.start,p.language,{strict:p.kind!=="scenario"});}
  catch{}
  if(typeof resolved!=='string'||!resolved.trim()||resolved===p.input){
    const error=$('command-review-error');
    error.textContent=msg('commandAnswerInvalid');error.hidden=false;
    $('command-prompt').focus();return;
  }
  clearPendingCommand();
  $(p.kind).value=resolved;
  executeCommand(p.kind,resolved);
});
transport.play.addEventListener('click',()=>{
  if(time>=endTime()) time=0;
  setPlaying(!playing);
});
$('reset').addEventListener('click',()=>{time=0;setPlaying(false);});
transport.timeline.addEventListener('input',()=>{
  time=Number(transport.timeline.value);setPlaying(false);
});
transport.speed.addEventListener('change',()=>{tourPlayback=false;tourStart=null;lastTick=0;});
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
$('scenario-settings-toggle').addEventListener('click',event=>{
  const panel=$('scenario-settings');
  panel.hidden=!panel.hidden;
  event.currentTarget.setAttribute('aria-expanded',String(!panel.hidden));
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
for(const id of ['more-demos','advanced-tools']){
  const menu=$(id);
  menu.addEventListener('toggle',()=>{
    if(menu.open)$(id==='more-demos'?'advanced-tools':'more-demos').open=false;
  });
  menu.addEventListener('keydown',event=>{
    if(event.key==='Escape'&&menu.open){
      event.preventDefault();menu.open=false;menu.querySelector('summary').focus();
    }
  });
}
$('demo-play').addEventListener('click',()=>{
  $('more-demos').open=false;$('advanced-tools').open=false;
  startLondonDemo();
});
$('attraction-demo-play').addEventListener('click',()=>startAttractionDemo());
$('tour-replay').addEventListener('click',replayTour);
$('tour-compare').addEventListener('click',()=>seekTour('peak'));
$('tour-chapters').querySelectorAll('button').forEach(btn=>btn.addEventListener('click',()=>seekTour(btn.dataset.tour)));
$('advisor-rule-example').addEventListener('click',()=>{
  $('intervention').value=commandText('advisorRuleExample');
  $('intervention').focus();
});
$('advisor-example').addEventListener('click',()=>{
  $('intervention').value=commandText('advisorExample');
  $('intervention').focus();
});
$('language').addEventListener('change',event=>{
  const previous=language;
  clearPendingCommand();
  language=event.target.value;
  numbers=new Intl.NumberFormat(language);
  percentages=percentFormat(language);
  try {localStorage.setItem('citybranch-language',language);} catch {}
  localizePage(previous);
  rebuild();
  renderFeedback();
  renderAdvisor();
  renderDemoStory();
});
$('city').addEventListener('change',event=>{
  if(!Object.hasOwn(CityVenues.all,event.target.value)) return;
  const previous=venue;
  setPlaying(false);
  invalidateShare();replayFocus=0;
  exitDemo();
  clearAdvisor(true);
  city=event.target.value;
  venue=siteFor(config.profile,city);
  clearFork();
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
  people=CityEngine.population(config.people,venue,config);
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
$('incident-kind').addEventListener('change',renderIncidentPanel);
$('incident-target').addEventListener('change',renderIncidentPanel);
$('incident-apply').addEventListener('click',applyIncident);
$('share-copy').addEventListener('click',copyShare);
$('model').addEventListener('click',()=>$('model-dialog').showModal());
new ResizeObserver(()=>render()).observe(mapRegion);
if(['localhost','127.0.0.1','[::1]'].includes(location.hostname)){
  fetch('/api/status').then(response=>response.ok?response.json():null)
    .then(status=>{llmEnabled=status?.llm===true;}).catch(()=>{});
}
const closeAt=config=>(config.closingMinutes??CityAttraction.defaults.closingMinutes)*60;
const stopName=index=>msg(CityEngine.stations[index].id);
function dispatchText(cfg,add,t){
  return msg(t<add.at?'branchPending':'branchActive',{
    stop:stopName(add.stop),n:numbers.format(add.count),time:clock(cfg.start+add.at)
  });
}
function invalidateBranchPreview(){
  branchPlan=null;branchMessage=null;renderBranch();
}
function clearFork(){
  if(fork || branchPlan) branchMessage='branchReset';
  fork=null;forkFrom=null;branchPlan=null;
}
function runFor(source){return source==='B'?variant:baseline;}
function renderBranch(){
  const output=$('branch-output'),plan=branchPlan,add=fork?.config.reinforcement;
  let text=branchMessage?msg(branchMessage):'';
  if(plan) text=msg('branchPlan',{
    source:plan.source,time:clock(config.start+plan.at),elapsed:duration(plan.at),
    trigger:plan.trigger==='rainStops'?msg('branchTrigger'):'',
    n:numbers.format(plan.count),stop:stopName(plan.stop)
  });
  else if(!text&&add) text=msg('branchSaved',{
    source:forkFrom,time:clock(config.start+add.at),n:numbers.format(add.count),stop:stopName(add.stop)
  });
  output.textContent=text;
  output.classList.toggle('error',Boolean(branchMessage && !['branchSetup','branchReset'].includes(branchMessage)));
  $('branch-apply').hidden=!plan;
  $('branch-remove').hidden=!fork;
  $('branch-jump').hidden=!add;
  $('branch-command').placeholder=msg('branchExample');
}
function parseBranch(){
  return CBBranch.parse($('branch-command').value,{
    runs:{A:baseline,B:variant},labels:[0,1,2].map(stopName)
  });
}
function previewBranch(){
  const result=parseBranch();
  const error=result.error || (/[p{L}p{N}]/u.test(result.rest??'')?'branchSyntax':null);
  branchPlan=error?null:result;
  branchMessage=error;
  renderBranch();
}
$('branch-form').addEventListener('submit',event=>{
  event.preventDefault();
  if(commandBusy) return;
  if(rainFrame){cancelAnimationFrame(rainFrame);refreshRain();}
  previewBranch();
});
$('branch-command').addEventListener('input',invalidateBranchPreview);
$('branch-example').addEventListener('click',()=>{
  if(commandBusy) return;
  if(rainFrame){cancelAnimationFrame(rainFrame);refreshRain();}
  const text=commandText('branchExample');
  $('branch-command').value=text;
  const result=parseBranch();
  if(result.error==='branchSource'||result.error==='branchRain'){
    exitDemo();clearAdvisor();invalidateShare();clearFork();
    comparisonSource={...(comparisonSource??scenarioSource),rain:true,rainPlan:[{at:0,intensity:.5},{at:300,intensity:0}]};
    delete comparisonSource.rainIntensity;
    variant=CityEngine.simulate(effectiveConfig(comparisonSource),people,venue);
    replayFocus=0;time=0;setPlaying(false);feedback={prefix:'B'};
    branchMessage='branchSetup';
    rebuild();renderFeedback();
  }else invalidateBranchPreview();
  $('branch-command').focus();
});
$('branch-apply').addEventListener('click',()=>{
  if(!branchPlan || commandBusy) return;
  if(rainFrame){cancelAnimationFrame(rainFrame);refreshRain();return;}
  const {source,at,stop,count}=branchPlan;
  const base=runFor(source).config;
  const next=CityEngine.validate({...base,reinforcement:{at,stop,count}});
  const nextFork=CityEngine.simulate(next,people,venue);
  exitDemo();invalidateShare();replayFocus=0;
  fork=nextFork;forkFrom=source;
  branchPlan=null;branchMessage=null;
  // Keep playback and the camera on the same clock; applying C never rewinds A/B.
  rebuild();
});
$('branch-remove').addEventListener('click',()=>{
  exitDemo();invalidateShare();clearFork();branchMessage=null;
  replayFocus=0;time=Math.min(time,endTime());rebuild();
});
$('branch-jump').addEventListener('click',()=>{
  if(!fork?.config.reinforcement)return;
  time=fork.config.reinforcement.at;
  setPlaying(false);
  $('workspace').scrollIntoView({block:'start',behavior:'auto'});
});

for(const [i,id] of ['stress-a','stress-b'].entries()){
  $(id).addEventListener('change',event=>{
    stressSelection[i]=Number(event.target.value);
    stressReport=null;stressMessage=null;
    renderStress();
  });
}
$('stress-form').addEventListener('submit',event=>{
  event.preventDefault();
  if(!advisorReport||!stressSelection||commandBusy)return;
  const [a,b]=stressSelection;
  const plans=[advisorReport.ranked[a],advisorReport.ranked[b]];
  if(!plans.every(Boolean))return;
  stressReport=null;
  stressMessage=a===b?'stressDistinct':null;
  if(!stressMessage){
    try {
      stressReport=CityStress.run(config,venue,plans,{wembleyDemo:usesWembleyDemo()});
      stressMessage='stressDone';
    } catch(error) {
      if(!(error instanceof RangeError)&&!(error instanceof CityEngine.InputError)) throw error;
      stressMessage='stressInvalid';
    }
  }
  renderStress();
});

localizePage(language);
rebuild();
renderFeedback();
if(snapshot){
  $('scenario').value='';
  $('intervention').value='';
  $('share-status').hidden=false;
  $('share-status').textContent=msg('branchShareRestored');
} else if(shareInvalid){
  $('share-status').hidden=false;$('share-status').textContent=msg('shareInvalid');
} else {
  const demo=new URLSearchParams(location.search).get('demo');
  if(demo==='london')startLondonDemo();
  else if(demo==='attraction-abc')startAttractionDemo({
    view:new URLSearchParams(location.search).get('view')==='3d'?'3d':'2d',navigate:false
  });
}

if(!snapshot && !attractionStory && scenarioSource.profile==='attraction'){
  transport.speed.value='240';
  if(!matchMedia('(prefers-reduced-motion: reduce)').matches) setPlaying(true);
}

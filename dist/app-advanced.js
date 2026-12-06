'use strict';

// Folded advanced analysis: shuttle advisor, stress test, timeline C, replay and share links.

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
  showAdvanced('advisor',false);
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
// Advanced analysis (timeline C, advisor and stress test, replay and sharing) stays folded
// under the results so the main flow is: pick a scenario, change one condition, read the result.
const advancedTabs=[...document.querySelectorAll('#advanced-analysis [role=tab]')];
function showAdvanced(name,open){
  const before=advancedTabs.findIndex(tab=>tab.getAttribute('aria-selected')==='true');
  for(const [i,tab] of advancedTabs.entries()){
    const active=tab.dataset.advanced===name;
    const pane=$(tab.getAttribute('aria-controls'));
    tab.setAttribute('aria-selected',String(active));
    tab.tabIndex=active?0:-1;
    // The new pane slides in from the side of the tab it came from (mirrored for Arabic).
    if(active&&pane.hidden&&$('advanced-analysis').open)CityMotion.enter(pane,{y:0,x:i>before?14:-14});
    pane.hidden=!active;
  }
  if(open&&!$('advanced-analysis').open)CityMotion.setFold($('advanced-analysis'),true);
}
for(const [i,tab] of advancedTabs.entries()){
  tab.addEventListener('click',()=>showAdvanced(tab.dataset.advanced,true));
  tab.addEventListener('keydown',event=>{
    const step={ArrowRight:1,ArrowLeft:-1,Home:-i,End:advancedTabs.length-1-i}[event.key];
    if(step===undefined)return;
    event.preventDefault();
    const rtl=document.documentElement.dir==='rtl'&&/^Arrow/.test(event.key)?-1:1;
    const next=advancedTabs[(i+step*rtl+advancedTabs.length)%advancedTabs.length];
    showAdvanced(next.dataset.advanced,true);next.focus();
  });
}
$('advisor-rule-example').addEventListener('click',()=>{
  $('intervention').value=commandText('advisorRuleExample');
  $('intervention').focus();
});
$('advisor-example').addEventListener('click',()=>{
  $('intervention').value=commandText('advisorExample');
  $('intervention').focus();
});
$('share-copy').addEventListener('click',copyShare);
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
  const error=result.error || (/[\p{L}\p{N}]/u.test(result.rest??'')?'branchSyntax':null);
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

'use strict';

// Sentence commands for A and B: parsing, review of unsupported or unclear parts, and running them.

function setCommandBusy(active){
  commandBusy=active;
  document.querySelectorAll('.command button').forEach(button=>button.disabled=active);
  $('language').disabled=active;
  $('city').disabled=active;
  $('branch-example').disabled=active;
  $('branch-form').querySelector('button').disabled=active;
  $('branch-apply').disabled=active;
  for(const id of ['demo-play','history-open','rain-intensity','rain-example','incident-apply','weather-command'])
    $(id).disabled=active;
  $('rain-follow').disabled=active||rainOverride===null;
  $('weather-form').querySelector('[type=submit]').disabled=active;
  for(const id of ['command-prompt','command-continue','command-confirm-partial','command-cancel'])$(id).disabled=active;
  $('profile').disabled=active;
  $('arrival-minutes').disabled=active;
  $('profile-apply').disabled=active;
  $('profile-case-buttons').querySelectorAll('button').forEach(b=>b.disabled=active);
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
      if(await recommendShuttles(request)) showResultStory();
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
    feedback={prefix:isScenario?'A':'B'};
    renderFeedback();
    showResultStory();
  }catch(error){
    const type=error.code==='advisorMixed'?'advisorUnsupported':error.code;
    const code=error instanceof CityEngine.InputError||['weatherSchedule','advisorRange','advisorUnsupported','railTimingError','profileRange','incidentInvalid','incidentEventOnly'].includes(type)?type:'parseFailed';
    if(code.startsWith('advisor'))showAdvanced('advisor',true);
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

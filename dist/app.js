'use strict';

// Main simulator page: page-wide translation, language and city switching, and start-up.
// Load order: app-state.js, app-view.js, app-scenario.js, app-commands.js, app-advanced.js, then this file.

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
$('scenario-settings-toggle').addEventListener('click',event=>{
  const panel=$('scenario-settings');
  panel.hidden=!panel.hidden;
  event.currentTarget.setAttribute('aria-expanded',String(!panel.hidden));
});
{
  const menu=$('advanced-tools');
  menu.addEventListener('keydown',event=>{
    if(event.key==='Escape'&&menu.open){
      event.preventDefault();menu.open=false;menu.querySelector('summary').focus();
    }
  });
}
$('demo-play').addEventListener('click',()=>{
  $('advanced-tools').open=false;
  startLondonDemo();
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
  resultStory=false;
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
$('model').addEventListener('click',()=>$('model-dialog').showModal());
new ResizeObserver(()=>render()).observe(mapRegion);
localizePage(language);
rebuild();
renderFeedback();
if(snapshot){
  showAdvanced('review',true);
  $('scenario').value='';
  $('intervention').value='';
  $('share-status').hidden=false;
  $('share-status').textContent=msg('branchShareRestored');
} else if(shareInvalid){
  showAdvanced('review',true);
  $('share-status').hidden=false;$('share-status').textContent=msg('shareInvalid');
} else {
  const demo=new URLSearchParams(location.search).get('demo');
  if(demo==='london')startLondonDemo();
}
if(!snapshot && scenarioSource.profile==='attraction'){
  transport.speed.value='240';
  if(!matchMedia('(prefers-reduced-motion: reduce)').matches) setPlaying(true);
}

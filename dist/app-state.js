'use strict';

// Shared state for the main simulator page: language, city, the A/B/C runs, number formats and text helpers.
// Loaded first; app-view.js, app-scenario.js, app-commands.js, app-advanced.js and app.js read and update these globals.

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
let feedback={prefix:variant?'B':'A'};
let advisorEpoch=0, advisorReport=null, advisorProgress=null, advisorStale=false;
let stressSelection=null, stressReport=null, stressMessage=null;
let demoActive=false,commandBusy=false;
let pendingCommand=null, appliedCommand=null, resultStory=false;
let numbers = new Intl.NumberFormat(language);
const percentFormat=lang=>new Intl.NumberFormat(lang,{style:'percent',maximumFractionDigits:1});
let percentages=percentFormat(language);
const context=site=>({
  site:CityPlaceNames.site(site,language),
  rail:CityPlaceNames.rail(site,language)
});
const msg = (key, values) => CityI18n.display(language,key,{...context(venue),...values});
const commandText = key => CityI18n.message(language,key,context(venue));
const isolate = value => CityI18n.isolate(language,value);
const countLabel = count => msg('people',{n:numbers.format(count)});
const joinNames = names => new Intl.ListFormat(language).format(names);
function sample(kind,lang,site) {
  const key=kind==='intervention' && site.id!=='toronto' ? 'cityInterventionSample' : kind+'Sample';
  return CityI18n.message(lang,key,{site:CityPlaceNames.site(site,lang),rail:CityPlaceNames.rail(site,lang)});
}
const profileKey=id=>id ? 'profile'+id[0].toUpperCase()+id.slice(1) : 'profileQuick';
function profileSample(id,lang,site,params){
  const values={
    site:CityPlaceNames.site(site,lang),
    rail:CityPlaceNames.rail(site,lang),
    n:new Intl.NumberFormat(lang,{useGrouping:false}).format(params.people),
    time:clock(params.start).slice(0,5),event:CityI18n.message(lang,profileKey(id))
  };
  return CityI18n.message(lang,id==='attraction'?'attractionScenario':id==='commute'?'profileScenarioTransit':'profileScenarioEvent',values);
}
function clock(seconds) {
  return [Math.floor(seconds/3600)%24,Math.floor(seconds/60)%60,Math.floor(seconds)%60]
    .map(value=>String(value).padStart(2,'0')).join(':');
}
function duration(seconds) {
  return msg('minutes',{m:numbers.format(Math.floor(seconds/60)),s:numbers.format(seconds%60)});
}

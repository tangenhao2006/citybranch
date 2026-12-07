'use strict';

// Planned works on the event day for Future events (the organizer's comparison). TfL, MTA, LA Metro
// and Île-de-France Mobilités publish closures ahead of time; this reads them for the four-hour event
// window and the lines the simulator models at each venue station, using the attendee page's readers
// (trip-alerts.js). A closure that covers the station on every modeled line takes the station out of
// all plans (rail riders go to shuttles, as for a timetable closure); a closure on one of Wembley
// Park's two lines drops only that line's trains; anything else is shown as a warning. Cities whose
// operators only say what is happening now (Tokyo, Hong Kong) or publish nothing (Beijing, Shanghai)
// get a note to check the operator. Toronto keeps its own check: no GO trains in the timetable.
const CityFutureWorks=(()=>{
  const A=typeof module==='undefined'?CityTripAlerts:require('./trip-alerts.js');
  const API='https://citybranch.onrender.com/api/';
  // Same line data as the attendee page (trip-venues*.js liveAlerts), cut to the station the planner
  // models: Wembley Park (Jubilee, Metropolitan), Mets–Willets Point (7), Expo Park/USC (E Line),
  // Saint-Denis–Porte de Paris (Métro 13).
  const CITIES={
    london:{kind:'tfl',source:'TfL',link:'https://tfl.gov.uk/status-updates/planned-works',models:['jubilee','metropolitan'],lines:{
      jubilee:{mode:'jubilee',at:'wembley park',stations:['stanmore','canons park','queensbury','kingsbury','wembley park','neasden','dollis hill',
        'willesden green','kilburn','west hampstead','finchley road','swiss cottage','st johns wood','baker street','bond street','green park',
        'westminster','waterloo','southwark','london bridge','bermondsey','canada water','canary wharf','north greenwich','canning town','west ham','stratford']},
      metropolitan:{mode:'metropolitan',at:'wembley park',stations:['amersham','chesham','chalfont','chorleywood','rickmansworth','watford','croxley','moor park',
        'northwood','northwood hills','pinner','uxbridge','hillingdon','ickenham','ruislip','ruislip manor','eastcote','rayners lane','west harrow',
        'north harrow','harrow on the hill','northwick park','preston road','wembley park','finchley road','baker street','great portland street',
        'euston square','kings cross st pancras','farringdon','barbican','moorgate','liverpool street','aldgate']}}},
    newyork:{kind:'mta',source:'MTA',link:'https://new.mta.info/planned-service-changes',models:['subway'],routes:{'7':'subway','7X':'subway'},stop:'702',
      url:'https://api-endpoint.mta.info/Dataservice/mtagtfsfeeds/camsys%2Fsubway-alerts.json'},
    losangeles:{kind:'lametro',source:'LA Metro',link:'https://alerts.metro.net/',models:['eline'],routes:{'804':'eline'},stop:'80125',url:API+'alerts/lametro'},
    paris:{kind:'idfm',source:'Île-de-France Mobilités',link:'https://www.iledefrance-mobilites.fr/info-trafic',models:['m13'],
      lines:{'line:IDFM:C01383':'m13'},at:{m13:/porte de paris|saint-denis/i},url:API+'alerts/idfm'},
  };
  const cache=new Map(), CACHE_MS=5*60000;
  const NO_FEED=new Set(['tokyo','hongkong','beijing','shanghai']);

  // Milliseconds for a local date and minute (may pass 1440) in a time zone.
  function epoch(date,minute,zone){
    const guess=Date.parse(date+'T00:00:00Z')+minute*60000;
    const offsetAt=at=>{
      const parts=Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone:zone,hourCycle:'h23',year:'numeric',month:'2-digit',
        day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit'}).formatToParts(new Date(at)).map(part=>[part.type,part.value]));
      return Date.UTC(parts.year,parts.month-1,parts.day,parts.hour%24,parts.minute,parts.second)-at;
    };
    const first=guess-offsetAt(guess);
    return guess-offsetAt(first);
  }

  // Notices for one city's modeled lines in [from, to) → {closed, warn}. Each notice: {line, shut, text, source}.
  function read(cityId,data,from,to){
    const config=CITIES[cityId];
    const link=config.link;
    let notices;
    if(config.kind==='tfl')notices=A.readTfl(data,config,from,to,link);
    else if(config.kind==='mta')notices=A.readMta(data,config,from,to,link);
    else if(config.kind==='lametro')notices=A.readLaMetro(data,config,from,to,link);
    else notices=A.readIdfm(data,config,from,to,link);
    const items=notices.filter(notice=>config.models.includes(notice.modes[0]))
      .map(notice=>({line:notice.modes[0],shut:!notice.warn,text:notice.text[0],source:config.source,link}));
    const closed=config.models.filter(line=>items.some(item=>item.shut&&item.line===line));
    return {status:'ok',source:config.source,link,items:items.slice(0,4),closed,all:closed.length===config.models.length};
  }

  // load(cityId, {date, start, horizon, zone}) → {status: ok|failed|none|nofeed, items, closed, all}.
  async function load(cityId,{date,start,horizon,zone,fetcher=globalThis.fetch,ms=8000}){
    if(NO_FEED.has(cityId))return {status:'nofeed',items:[],closed:[]};
    const config=CITIES[cityId];
    if(!config||!date||!fetcher)return {status:'none',items:[],closed:[]};
    const from=epoch(date,start,zone), to=from+horizon*60000;
    // One read per feed and five minutes: the MTA feed is large and every comparison asks again.
    const json=url=>{
      const hit=cache.get(url);
      if(hit&&Date.now()-hit.at<CACHE_MS)return hit.answer;
      const answer=fetcher(url,{signal:AbortSignal.timeout(ms)}).then(response=>{
        if(!response.ok)throw new Error(config.source+' '+response.status);
        return response.json();
      });
      answer.catch(()=>cache.delete(url));
      cache.set(url,{at:Date.now(),answer});
      return answer;
    };
    try{
      let data;
      if(config.kind==='tfl'){
        const range=new Date(from).toISOString().slice(0,19)+'Z/to/'+new Date(to).toISOString().slice(0,19)+'Z';
        data=await json('https://api.tfl.gov.uk/Line/'+Object.keys(config.lines).join(',')+'/Status/'+range);
      }else data=await json(config.url);
      if(data?.status==='off'||data?.status==='unavailable')throw new Error('off'); // no key on the server, or it could not read the operator
      return read(cityId,data,from,to);
    }catch{/* offline, slow or changed */}
    return {status:'failed',source:config.source,link:config.link,items:[],closed:[]};
  }

  // The rail window with the works applied. A full closure reads like a timetable with no trains
  // (suspended), marked worksClosed so the page names the works; a one-line closure drops that line's
  // trains when the window says which line each train is on.
  function apply(rail,works){
    if(!works||works.status!=='ok'||!rail)return {...rail,works};
    if(works.all)return {...rail,works,suspended:true,worksClosed:true};
    if(!works.closed.length)return {...rail,works};
    const known=(rail.departures||[]).length&&(rail.departures||[]).every(train=>train.line);
    if(!known)return {...rail,works,worksLineUnknown:true};
    return {...rail,works,worksLineClosed:true,departures:rail.departures.filter(train=>!works.closed.includes(train.line))};
  }

  return {load,read,apply,epoch,CITIES};
})();
if(typeof module!=='undefined')module.exports=CityFutureWorks;

'use strict';

// Live service alerts for the attendee page, read straight from the operators (both answer
// any web page, no key): TfL line status for Wembley, MTA subway alerts for Citi Field.
// Each alert becomes a notice for trip.js: {modes, text:[en], link, source, warn}. warn:false
// closes those ways for the evening (no service at the stadium's own station); warn:true only
// shows the text (delays, a closure further along the line). The texts are the operators' own,
// in English. Pure apart from the injected fetch.
const CityTripAlerts=(()=>{
  const TFL='https://api.tfl.gov.uk/Line/';
  // TfL severities with no trains on the part of the line they name: Closed, Suspended,
  // Part Suspended, Planned Closure, Part Closure, Service Closed.
  const CLOSED=new Set([1,2,3,4,5,20]);
  const GOOD=new Set([10,18,19]); // Good Service, No Issues, Information
  const WHOLE=new Set([1,2,4,20]); // the whole line
  const HOURS=3; // the evening: from the end of the event, three hours on

  const plain=text=>String(text||'').toLowerCase().replace(/&/g,' ').replace(/['’.]/g,'').replace(/-/g,' ')
    .replace(/\b(underground|rail|station|stations|overground)\b/g,' ').replace(/\s+/g,' ').trim();
  const indexIn=(stations,name)=>{
    const wanted=plain(name);
    const found=stations.findIndex(station=>wanted===station||wanted.startsWith(station+' ')||wanted.endsWith(' '+station));
    return found;
  };

  // Where "between A and B" sits against the stadium's station on one line: 'closed' (the
  // span takes in the station), 'inward' (somewhere between it and London), 'outward' (only
  // beyond it), or null when the text names no span we know.
  function span(reason,line){
    const match=/\bbetween ([A-Z][^,.;]*?) and ([A-Z][^,.;]*?)(?=[,.;]| due\b| while\b| because\b| until\b| from\b| on\b|$)/.exec(String(reason||'').replace(/\bSt\./g,'St'));
    if(!match)return null;
    const at=line.stations.indexOf(line.at);
    const [a,b]=[indexIn(line.stations,match[1]),indexIn(line.stations,match[2])];
    if(a<0||b<0)return null;
    const [low,high]=[Math.min(a,b),Math.max(a,b)];
    if(low<=at&&at<=high)return 'closed';
    return high>at?'inward':'outward';
  }

  const overlaps=(periods,from,to)=>!periods?.length||periods.some(period=>{
    const start=Date.parse(period.fromDate), end=Date.parse(period.toDate);
    return !(end<=from||start>=to);
  });

  // TfL /Line/{ids}/Status/{from}/to/{to} → notices.
  function readTfl(lines,config,from,to,link){
    const notices=[];
    for(const line of lines||[]){
      const known=config.lines[line.id];
      if(!known)continue;
      for(const status of line.lineStatuses||[]){
        const severity=status.statusSeverity;
        if(GOOD.has(severity)||!overlaps(status.validityPeriods,from,to))continue;
        const reason=status.reason||status.disruption?.description||'';
        const where=span(reason,known);
        if(where==='outward')continue;
        const shut=CLOSED.has(severity)&&(WHOLE.has(severity)||where==='closed'||plain(reason).includes(known.at));
        const text=(reason||line.name+': '+status.statusSeverityDescription).replace(/\s+/g,' ').trim();
        if(notices.some(notice=>notice.text[0]===text&&notice.modes.includes(known.mode)))continue;
        notices.push({modes:[known.mode],warn:!shut,text:[text],link,source:config.source,line:line.id});
      }
    }
    return merge(notices);
  }

  // A mode with two lines (Jubilee and Metropolitan at Wembley Park) is closed only when both are.
  function merge(notices){
    const lines=new Map();
    for(const notice of notices)if(!notice.warn){
      const set=lines.get(notice.modes[0])||new Set();
      set.add(notice.line);lines.set(notice.modes[0],set);
    }
    return notices.map(notice=>notice.warn?notice:{...notice,lineCount:lines.get(notice.modes[0]).size});
  }

  // MTA GTFS-realtime alerts (JSON) → notices for the configured routes, in the evening.
  function readMta(data,config,from,to,link){
    const notices=[];
    for(const entity of data?.entity||[]){
      const alert=entity.alert;
      if(!alert)continue;
      const informed=(alert.informed_entity||[]).filter(item=>config.routes[item.route_id]);
      if(!informed.length)continue;
      const active=(alert.active_period||[]).some(period=>{
        const start=(period.start??0)*1000, end=period.end?period.end*1000:Infinity;
        return !(end<=from||start>=to);
      });
      if(!active&&alert.active_period?.length)continue;
      const type=alert['transit_realtime.mercury_alert']?.alert_type||'';
      const stops=informed.map(item=>String(item.stop_id||'').replace(/[NS]$/,'')).filter(Boolean);
      const here=!stops.length||stops.includes(config.stop);
      // Platform changes and skipped stops elsewhere on the line do not change the trip.
      if(!/suspend|delay|reroute|slow|reduced|severe|no .*service/i.test(type)&&!stops.includes(config.stop))continue;
      const shut=/suspend/i.test(type)&&!/part/i.test(type)?here:(/part suspend/i.test(type)&&stops.includes(config.stop));
      const translation=alert.header_text?.translation||[];
      const text=(translation.find(item=>item.language==='en')||translation[0])?.text;
      if(!text)continue;
      const modes=[...new Set(informed.map(item=>config.routes[item.route_id]))];
      notices.push({modes,warn:!shut,text:[text.replace(/\s+/g,' ').trim()],link,source:config.source,type});
    }
    // Most serious first, then keep the page short.
    return notices.sort((a,b)=>Number(a.warn)-Number(b.warn)).slice(0,3);
  }

  // isoAt(date, minute) is CityTripOnline.isoAt for the venue's time zone.
  async function load(route,{date,end,isoAt,fetcher=globalThis.fetch,ms=8000}){
    const config=route.liveAlerts;
    if(!config)return {status:'none',notices:[]};
    const from=Date.parse(isoAt(date,end)), to=from+HOURS*3600000;
    const link=route.links[route.modes[config.kind==='tfl'?route.train:Object.values(config.routes)[0]]?.link]||route.links.venue;
    try{
      if(config.kind==='tfl'){
        const range=new Date(from).toISOString().slice(0,19)+'Z/to/'+new Date(to).toISOString().slice(0,19)+'Z';
        const response=await fetcher(TFL+Object.keys(config.lines).join(',')+'/Status/'+range,{signal:AbortSignal.timeout(ms)});
        if(!response.ok)throw new Error('TfL '+response.status);
        return {status:'ok',notices:withLinks(readTfl(await response.json(),config,from,to,link),route)};
      }
      if(config.kind==='mta'){
        const response=await fetcher(config.url,{signal:AbortSignal.timeout(ms)});
        if(!response.ok)throw new Error('MTA '+response.status);
        return {status:'ok',notices:withLinks(readMta(await response.json(),config,from,to,link),route)};
      }
    }catch{/* offline, slow or changed: the page says the alerts could not be read */}
    return {status:'failed',notices:[]};
  }
  // Each notice links to its own mode's status page; a two-line mode stays open while one runs.
  function withLinks(notices,route){
    return notices.map(notice=>{
      const lines=Object.entries(route.liveAlerts.lines||{}).filter(([,line])=>line.mode===notice.modes[0]).length;
      const warn=notice.warn||(notice.lineCount!=null&&notice.lineCount<lines);
      const {lineCount,...rest}=notice;
      return {...rest,warn,link:route.links[route.modes[notice.modes[0]]?.link]||notice.link};
    });
  }

  return {readTfl,readMta,load,span,plain};
})();
if(typeof module!=='undefined')module.exports=CityTripAlerts;

'use strict';

// Live service alerts for the attendee page: TfL line status for Wembley, MTA subway alerts for
// Citi Field, Toei train information (ODPT, the Ōedo Line) for the National Stadium and the
// Transport Department's special traffic news for Kai Tak, all read straight from the operators
// (they answer any web page, no key); LA Metro (no CORS) and Île-de-France Mobilités (PRIM,
// key kept on the server) through the Render API (server.py /api/alerts/<kind>).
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
      // The stadium's own stop ids (Yankee Stadium has two: the 4 and the B/D platforms).
      const ours=stops.some(stop=>(config.stops||[config.stop]).includes(stop));
      const here=!stops.length||ours;
      // Platform changes and skipped stops elsewhere on the line do not change the trip.
      if(!/suspend|delay|reroute|slow|reduced|severe|no .*service/i.test(type)&&!ours)continue;
      const shut=/suspend/i.test(type)&&!/part/i.test(type)?here:(/part suspend/i.test(type)&&ours);
      const translation=alert.header_text?.translation||[];
      const text=(translation.find(item=>item.language==='en')||translation[0])?.text;
      if(!text)continue;
      const modes=[...new Set(informed.map(item=>config.routes[item.route_id]))];
      notices.push({modes,warn:!shut,text:[text.replace(/\s+/g,' ').trim()],link,source:config.source,type});
    }
    // Most serious first, then keep the page short.
    return notices.sort((a,b)=>Number(a.warn)-Number(b.warn)).slice(0,3);
  }

  // LA Metro alerts (go.metro.net/api/alerts, through the Render API) → notices for the E Line and
  // the J Line. Station accessibility and bus detours count only at the stadium's own stop.
  const LA_LINE=/NO_SERVICE|REDUCED_SERVICE|SIGNIFICANT_DELAYS|MODIFIED_SERVICE/;
  function readLaMetro(data,config,from,to,link){
    const notices=[];
    for(const alert of data?.alerts||data||[]){
      const informed=(alert.informedEntities||[]).filter(item=>config.routes[item.routeId]);
      if(!informed.length)continue;
      const period=alert.activePeriod||{};
      const start=(period.start??0)*1000, end=period.end?period.end*1000:Infinity;
      if(end<=from||start>=to)continue;
      const stops=informed.map(item=>String(item.stopId||'')).filter(Boolean);
      const here=stops.includes(config.stop);
      const effect=String(alert.effect||'');
      if(!here&&(stops.length||!LA_LINE.test(effect)))continue;
      const shut=effect==='NO_SERVICE'&&(!stops.length||here);
      const text=[alert.headerText,alert.descriptionText].filter(Boolean).map(part=>String(part).replace(/\s+/g,' ').trim()).join(': ');
      if(!text)continue;
      const modes=[...new Set(informed.map(item=>config.routes[item.routeId]))];
      notices.push({modes,warn:!shut,text:[text],link,source:config.source,type:effect});
    }
    return notices.sort((a,b)=>Number(a.warn)-Number(b.warn)).slice(0,3);
  }

  // Île-de-France Mobilités traffic messages (PRIM "disruptions_bulk", through the Render API,
  // which turns the Paris-time periods into milliseconds). A blocking message on a line closes
  // that way when it names the stadium's station or names no station; anything else warns.
  const plainHtml=text=>String(text||'').replace(/<br\s*\/?>/gi,' ').replace(/<[^>]*>/g,' ').replace(/&nbsp;/g,' ')
    .replace(/&#39;|&rsquo;/g,'’').replace(/&amp;/g,'&').replace(/&quot;/g,'"').replace(/\s+/g,' ').trim();
  function readIdfm(data,config,from,to,link){
    const byId=new Map((Array.isArray(data?.disruptions)?data.disruptions:Object.values(data?.disruptions||{})).map(item=>[item.id,item]));
    const found=new Map();
    for(const line of data?.lines||[]){
      const mode=config.lines[line.id];
      if(!mode)continue;
      for(const object of line.impactedObjects||[])for(const id of object.disruptionIds||[]){
        const entry=found.get(id)||{modes:new Set(),stops:[]};
        entry.modes.add(mode);
        if(object.type&&object.type!=='line')entry.stops.push(object.name||'');
        found.set(id,entry);
      }
    }
    const notices=[];
    for(const [id,{modes,stops}] of found){
      const item=byId.get(id);
      if(!item)continue;
      const periods=item.periods||[];
      if(periods.length&&!periods.some(([start,end])=>!(end<=from||start>=to)))continue;
      if(/^info/i.test(item.severity||''))continue;
      const text=plainHtml(item.message||item.title);
      if(!text)continue;
      const words=[item.title,text,...stops].join(' ');
      for(const mode of modes){
        const at=config.at?.[mode];
        const here=at?at.test(words):true;
        const named=stops.length>0||/\bentre\b|\bà\b.*\bstation\b/i.test(text);
        const shut=/bloq|block/i.test(item.severity||'')&&(here||!named);
        if(!here&&named&&/travaux|works/i.test(item.cause||''))continue;
        notices.push({modes:[mode],warn:!shut,text:[text],link,source:config.source,type:item.severity});
      }
    }
    return notices.sort((a,b)=>Number(a.warn)-Number(b.warn)).slice(0,3);
  }

  // Feeds that only say how things are now (ODPT, the Transport Department): read them only when
  // the evening is under way or starts within a few hours.
  const NOW_HOURS=3;
  const happeningNow=(from,to,now)=>from-now<NOW_HOURS*3600000&&to>now;

  // Train information (ODPT): Toei from the public API; JR East and Tokyo Metro from the developer
  // API through the Render server (key kept there). A line with no trouble has no status, or a
  // 平常 (normal service) one. 運転見合わせ (service suspended) closes the way when it covers the
  // stadium's own station (config.stations) or names no section.
  const ODPT_SOURCES=[[/^odpt\.Operator:JR-East$/,'JR East'],[/^odpt\.Operator:TokyoMetro$/,'Tokyo Metro'],[/^odpt\.Operator:Toei$/,'Toei']];
  // "A～B駅間" on a line whose stations are listed in order: does it take in the stadium's station?
  function spans(text,stations,station){
    const match=/([^\s、。～〜]+?)駅?[～〜]([^\s、。～〜]+?)駅?間/.exec(text);
    if(!match||!stations)return false;
    const [a,b,at]=[match[1],match[2],station].map(name=>stations.indexOf(name));
    return a>=0&&b>=0&&at>=0&&Math.min(a,b)<=at&&at<=Math.max(a,b);
  }
  function readOdpt(data,config,link){
    const notices=[];
    const modeOf=railway=>config.railways?.[railway]||(config.railwayPatterns||[]).find(([pattern])=>new RegExp(pattern).test(railway))?.[1];
    for(const item of Array.isArray(data)?data:[]){
      const mode=modeOf(String(item['odpt:railway']||''));
      const status=item['odpt:trainInformationStatus'];
      if(!mode||!status)continue;
      const statusText=status.ja||status.en||'';
      const text=String(item['odpt:trainInformationText']?.ja||item['odpt:trainInformationText']?.en||statusText).replace(/\s+/g,' ').trim();
      if(!text||/平常|通常/.test(statusText)||(/平常|通常どおり/.test(text)&&!/見合わせ|運休|遅れ|遅延/.test(text)))continue;
      const stopped=/運転見合わせ|運休/.test(statusText+text);
      const section=/[～〜].*間/.test(text);
      const station=config.stations?.[mode]||config.station||'国立競技場';
      const shut=stopped&&(!section||text.includes(station)||spans(text,config.lineStations?.[mode],station));
      const source=ODPT_SOURCES.find(([pattern])=>pattern.test(item['odpt:operator']||''))?.[1]||config.source;
      notices.push({modes:[mode],warn:!shut,text:Array(6).fill(text),link,source,type:statusText});
    }
    return notices.sort((a,b)=>Number(a.warn)-Number(b.warn)).slice(0,3);
  }

  // Transport Department special traffic news (XML): messages about the roads round the park,
  // shown (never closing a way) on the road ways. Status 3 means the closure is over.
  function readHktd(en,zh,config,link){
    const messages=text=>[...String(text||'').matchAll(/<message>([\s\S]*?)<\/message>/g)].map(([,body])=>{
      const field=name=>(new RegExp('<'+name+'>([\\s\\S]*?)</'+name+'>').exec(body)?.[1]||'').replace(/\s+/g,' ').trim();
      return {id:field('msgID'),status:field('CurrentStatus'),eng:field('EngText'),chin:field('ChinText')};
    });
    const chinese=new Map(messages(zh).map(item=>[item.id,item.chin]));
    const notices=[];
    for(const item of messages(en)){
      const chin=item.chin||chinese.get(item.id)||'';
      if(item.status==='3'||!config.near.test(item.eng+' '+chin))continue;
      const english=item.eng||chin;
      notices.push({modes:config.modes,warn:true,text:[english,chin||english,english,english,english,english],link,source:config.source});
    }
    return notices.slice(0,3);
  }

  // isoAt(date, minute) is CityTripOnline.isoAt for the venue's time zone.
  async function load(route,{date,end,isoAt,fetcher=globalThis.fetch,ms=8000,now=Date.now()}){
    const config=route.liveAlerts;
    if(!config)return {status:'none',notices:[]};
    const from=Date.parse(isoAt(date,end)), to=from+HOURS*3600000;
    const firstMode=config.kind==='tfl'?route.train:config.routes?Object.values(config.routes)[0]:config.lines?Object.values(config.lines)[0]
      :config.railways?Object.values(config.railways)[0]:null;
    const link=(config.kind==='hktd'?route.links.td:null)||route.links[route.modes[firstMode]?.link]||route.links.venue;
    const json=async(url,name)=>{
      const response=await fetcher(url,{signal:AbortSignal.timeout(ms)});
      if(!response.ok)throw new Error(name+' '+response.status);
      return response.json();
    };
    try{
      if(config.kind==='lametro')return {status:'ok',notices:withLinks(readLaMetro(await json(config.url,'LA Metro'),config,from,to,link),route)};
      if(config.kind==='idfm'){
        const data=await json(config.url,'IDFM');
        if(data?.status==='off')return {status:'failed',notices:[]}; // no PRIM key on the server yet
        return {status:'ok',notices:withLinks(readIdfm(data,config,from,to,link),route)};
      }
      if(config.kind==='odpt'){
        if(!happeningNow(from,to,now))return {status:'none',notices:[]};
        // The keyed lines (JR East, Tokyo Metro) come from the server; without its key, or if it
        // does not answer, only the public Toei answer counts and the page names only Toei.
        const keyed=config.keyed?json(config.keyed.url,'ODPT key').catch(()=>null):Promise.resolve(null);
        const [open,extra]=await Promise.all([json(config.url,'ODPT'),keyed]);
        const more=extra?.status==='ok'?extra.items:[];
        const notices=readOdpt([...open,...more],{...config,railwayPatterns:config.keyed?.railways},link);
        return {status:'ok',source:extra?.status==='ok'?config.keyed.source:config.source,notices:withLinks(notices,route)};
      }
      if(config.kind==='hktd'){
        if(!happeningNow(from,to,now))return {status:'none',notices:[]};
        const read=async url=>{
          const response=await fetcher(url,{signal:AbortSignal.timeout(ms)});
          if(!response.ok)throw new Error('TD '+response.status);
          return response.text();
        };
        const [en,zh]=await Promise.all([read(config.url.en),read(config.url.zh).catch(()=>'')]);
        return {status:'ok',notices:readHktd(en,zh,config,link)};
      }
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
      const lines=Object.entries(route.liveAlerts.lines||{}).filter(([,line])=>(line.mode||line)===notice.modes[0]).length;
      const warn=notice.warn||(notice.lineCount!=null&&notice.lineCount<lines);
      const {lineCount,...rest}=notice;
      return {...rest,warn,link:route.links[route.modes[notice.modes[0]]?.link]||notice.link};
    });
  }

  return {readTfl,readMta,readLaMetro,readIdfm,readOdpt,readHktd,happeningNow,load,span,plain};
})();
if(typeof module!=='undefined')module.exports=CityTripAlerts;

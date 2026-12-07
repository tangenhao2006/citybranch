'use strict';

// Real routes to any address, for the attendee page. Three free services, no keys:
//  - Transitous (https://transitous.org, MOTIS): public transit itineraries on the published
//    timetables (TTC, GO and UP Express; TfL and National Rail; MTA), with live updates where
//    the operators publish them.
//    Use is non-commercial, open-source projects only, attributed, with contact details on the
//    page (https://transitous.org/api/). Keep the number of requests small.
//  - OSRM demo server (OpenStreetMap roads): driving time for rideshare and the car, without
//    live traffic.
//  - Photon (komoot, OpenStreetMap): address search.
// The crowd model (trip.js) still decides when a rider can get on at the stadium's own stops
// (Exhibition GO and Loop; Wembley Park, Wembley Stadium and Wembley Central; Mets–Willets
// Point); Transitous then says which real trip they catch from there and when they arrive.
// Every function takes the venue's route (trip-route.js, trip-venues.js); Toronto by default.
// Pure apart from the injected fetch.
const CityTripOnline=(()=>{
  const node=typeof module!=='undefined';
  const ROUTE=node?require('./trip-route.js'):CityTripRoute;
  const API={
    plan:'https://api.transitous.org/api/v5/plan',
    search:'https://photon.komoot.io/api/',
    drive:'https://router.project-osrm.org/route/v1/driving/',
  };
  const OFFSETS=[0,5,10,15,20,25,30]; // CityTrip.OFFSETS: base.options[].byOffset order
  const NEAR=200; // metres: a first stop this close to a crowd stop shares its line
  const metres=(a,b)=>Math.hypot((a[0]-b[0])*111320*Math.cos(a[1]*Math.PI/180),(a[1]-b[1])*111000);
  const lonLat=place=>[place.lon,place.lat];

  // Local minute of the event day in the venue's zone ↔ ISO time. A minute past 1440 is the next day.
  function zoneOffset(date,zone=ROUTE.zone){
    const at=new Date(date+'T12:00:00Z');
    const parts=Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone:zone,hourCycle:'h23',
      year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'}).formatToParts(at).map(p=>[p.type,p.value]));
    const local=Date.UTC(+parts.year,+parts.month-1,+parts.day,+parts.hour,+parts.minute);
    return Math.round((local-at.getTime())/60000); // e.g. -300 in winter
  }
  const midnight=(date,zone)=>Date.parse(date+'T00:00:00Z')-zoneOffset(date,zone)*60000;
  const isoAt=(date,minute,zone)=>new Date(midnight(date,zone)+minute*60000).toISOString();
  const minuteOf=(date,iso,zone)=>Math.round((Date.parse(iso)-midnight(date,zone))/60000);

  async function getJSON(fetcher,url,ms=15000){
    const response=await fetcher(url,{signal:AbortSignal.timeout(ms),headers:{Accept:'application/json'}});
    if(!response.ok)throw new Error(url.split('?')[0]+' answered '+response.status);
    return response.json();
  }

  // Address search in the venue's city, nearest to downtown first.
  async function search(text,{language='en',fetcher=globalThis.fetch,route=ROUTE}={}){
    const {box,lat,lon}=route.search;
    const params=new URLSearchParams({q:text,limit:'6',lat:String(lat),lon:String(lon),bbox:box});
    if(['en','fr','de'].includes(language))params.set('lang',language);
    const data=await getJSON(fetcher,API.search+'?'+params,10000);
    return readSearch(data);
  }
  function readSearch(data){
    const seen=new Set();
    return (data?.features||[]).map(feature=>{
      const p=feature.properties||{}, [lon,lat]=feature.geometry?.coordinates||[];
      const street=[p.housenumber,p.street].filter(Boolean).join(' ');
      const name=p.name||street||p.city||'';
      const detail=[p.name&&street,p.district||p.city].filter(Boolean).join(', ');
      return {name,detail,lat,lon};
    }).filter(place=>{
      const key=place.name+'|'+place.detail;
      if(!place.name||!Number.isFinite(place.lat)||seen.has(key))return false;
      seen.add(key);return true;
    });
  }

  // Transit itineraries from a point at a local minute.
  // A venue with transitApi (Beijing, Shanghai: Transitous has no mainland timetables) asks our
  // server instead, which asks AMap and answers in the same shape (amap_routes.py). When the
  // server has no key or is over its limit it says "off": no itineraries, like a quiet Transitous.
  async function transit(from,to,date,minute,{fetcher=globalThis.fetch,count=5,walk=false,zone=ROUTE.zone,route=null}={}){
    if(route?.transitApi){
      const params=new URLSearchParams({city:route.city,from:from.lat.toFixed(5)+','+from.lon.toFixed(5),
        to:to.lat.toFixed(5)+','+to.lon.toFixed(5),time:isoAt(date,minute,zone)});
      if(walk)params.set('walk','1');
      const data=await getJSON(fetcher,route.transitApi+'?'+params,12000);
      if(data?.status==='off')return {itineraries:[],walk:null,off:data.reason||'off'};
      return readPlan(data,date,zone);
    }
    const params=new URLSearchParams({fromPlace:from.lat+','+from.lon,toPlace:to.lat+','+to.lon,
      time:isoAt(date,minute,zone),numItineraries:String(count)});
    if(walk){params.set('directModes','WALK');params.set('maxDirectTime','5400');}
    return readPlan(await getJSON(fetcher,API.plan+'?'+params),date,zone);
  }
  // Google-style encoded polyline (MOTIS sends its precision with it) → [[lon,lat],...].
  function decodePolyline(text,precision=6){
    const factor=10**precision, points=[];
    let index=0,lat=0,lon=0;
    const next=()=>{
      let result=0,shift=0,byte;
      do{byte=text.charCodeAt(index++)-63;result|=(byte&31)<<shift;shift+=5;}while(byte>=32&&index<=text.length);
      return result&1?~(result>>1):result>>1;
    };
    while(index<text.length){lat+=next();lon+=next();points.push([lon/factor,lat/factor]);}
    return points;
  }
  function readLeg(leg,date,zone){
    // MOTIS sends an encoded polyline; our AMap answers send the points ([[lon,lat],...]).
    const geometry=leg.mode!=='WALK'?null:Array.isArray(leg.path)?leg.path
      :leg.legGeometry?.points?decodePolyline(leg.legGeometry.points,leg.legGeometry.precision??6):null;
    return {path:geometry,mode:leg.mode,start:minuteOf(date,leg.startTime,zone),end:minuteOf(date,leg.endTime,zone),
      from:{name:leg.from?.name,lat:leg.from?.lat,lon:leg.from?.lon},to:{name:leg.to?.name,lat:leg.to?.lat,lon:leg.to?.lon},
      route:leg.routeShortName||leg.displayName||'',headsign:leg.headsign||'',agency:leg.agencyName||'',
      color:leg.routeColor?'#'+leg.routeColor:null,realTime:Boolean(leg.realTime),distance:leg.distance??null};
  }
  function readPlan(data,date,zone=ROUTE.zone){
    const itinerary=item=>({start:minuteOf(date,item.startTime,zone),end:minuteOf(date,item.endTime,zone),
      transfers:item.transfers??0,legs:(item.legs||[]).map(leg=>readLeg(leg,date,zone))});
    const direct=(data?.direct||[]).find(item=>(item.legs||[]).every(leg=>leg.mode==='WALK'));
    return {itineraries:(data?.itineraries||[]).map(itinerary),walk:direct?Math.round(direct.duration/60):null};
  }

  // Driving minutes on OpenStreetMap roads, no live traffic.
  async function drive(from,to,{fetcher=globalThis.fetch}={}){
    const data=await getJSON(fetcher,API.drive+from.lon+','+from.lat+';'+to.lon+','+to.lat+'?overview=false',10000);
    const best=data?.routes?.[0];
    if(data?.code!=='Ok'||!best)throw new Error('No road route');
    return {minutes:Math.ceil(best.duration/60),km:Math.round(best.distance/100)/10};
  }

  // Driving time with traffic from Google, through our own server (it holds the key and the
  // daily limits, see traffic_routes.py); when it is off, asleep or over its limit, OSRM.
  let trafficOff=false; // the server said no key or over its limit: stop asking this visit
  async function driveBest(from,to,{place,depart,api,fetcher=globalThis.fetch,wait=6000}={}){
    const roads=drive(from,to,{fetcher}).then(road=>({...road,traffic:false}));
    if(api&&place&&!trafficOff){
      try{
        const params=new URLSearchParams({place,lat:to.lat.toFixed(5),lon:to.lon.toFixed(5)});
        if(depart)params.set('depart',depart);
        const data=await getJSON(fetcher,api+'?'+params,wait);
        if(data?.status==='ok'&&Number.isFinite(data.minutes)){
          roads.catch(()=>{});
          return {minutes:data.minutes,km:data.km,traffic:true};
        }
        if(['no key','daily','monthly'].includes(data?.reason))trafficOff=true;
      }catch{/* asleep or unreachable: OSRM */}
    }
    return roads;
  }

  const firstRide=itinerary=>itinerary.legs.find(leg=>leg.mode!=='WALK');
  // Which crowd line a first ride belongs to: a mode whose stop is within NEAR of where the ride
  // starts, whose kind of vehicle matches (legMode) and, where set, whose route does (legRoute);
  // modes that name a route are tried first (the 511 before the 509 at Exhibition Loop).
  function crowdStop(leg,route=ROUTE){
    if(!leg)return null;
    const at=lonLat(leg.from);
    const lines=Object.entries(route.modes).filter(([,mode])=>['train','streetcar','rail'].includes(mode.kind))
      .sort(([,a],[,b])=>Number(Boolean(b.legRoute))-Number(Boolean(a.legRoute)));
    for(const [id,mode] of lines){
      const stop=route.places[mode.board];
      if(!stop||metres(at,stop.at)>=NEAR)continue;
      if(mode.legMode&&!new RegExp(mode.legMode).test(leg.mode))continue;
      if(mode.legRoute&&!new RegExp(mode.legRoute).test(leg.route))continue;
      return id;
    }
    return null;
  }
  const signature=itinerary=>itinerary.legs.filter(leg=>leg.mode!=='WALK').map(leg=>leg.mode+':'+leg.route+'@'+leg.from.name).join(' > ');
  const walkMinutes=itinerary=>itinerary.legs.filter(leg=>leg.mode==='WALK').reduce((sum,leg)=>sum+leg.end-leg.start,0);

  // Everything the page shows for one destination. base is CityTrip.plan(...) for the same
  // evening (crowd lines, pickup waits, weather). api = {transit, drive} (injectable for tests).
  async function build({base,dest,date,api,route=ROUTE}){
    const field={lat:route.places.field.at[1],lon:route.places.field.at[0]};
    const end=base.end;
    const ready=offset=>base.exit.map(exit=>end+offset+Math.max(0,exit-offset)); // out of the gates
    const byId=Object.fromEntries(base.options.map(option=>[option.id,option]));
    const cache=new Map();
    const from=(place,minute,walk=false)=>{
      const key=place.lat+','+place.lon+'@'+minute+(walk?'w':'');
      // Our AMap service unreachable (asleep, not deployed) counts as off, like no key.
      if(!cache.has(key))cache.set(key,api.transit(place,dest,date,minute,{walk,zone:route.zone,route}).catch(()=>({itineraries:[],walk:null,off:route.transitApi?'failed':undefined})));
      return cache.get(key);
    };
    const first=await from(field,ready(0)[0],true);
    // Our AMap service is off (no key yet, or over its limit): no real routes, the crowd model instead.
    if(first.off)return null;

    // The earliest a rider can board the itinerary's first ride, leaving `offset` after the end,
    // in the fewer-people (0) or more-people (1) crowd.
    function earliest(itinerary,offset,k){
      const leg=firstRide(itinerary);
      const crowd=crowdStop(leg,route);
      const choice=crowd&&byId[crowd]?.byOffset?.[OFFSETS.indexOf(offset)];
      if(choice)return {at:choice.boardTime[k],line:choice.line[k],crowd};
      if(crowd)return null; // that way is closed, or the line is too long to board in time
      const walk=leg?Math.ceil((leg.start-itinerary.start)*base.walkFactor):0;
      return {at:ready(offset)[k]+walk,line:0,crowd:null};
    }
    // Arrival for one itinerary pattern when the first ride can only be caught at `at`.
    async function arrival(itinerary,at){
      const leg=firstRide(itinerary);
      if(!leg)return {end:itinerary.end,legs:itinerary.legs};
      if(leg.start>=at)return {end:itinerary.end,legs:itinerary.legs};
      const later=await from(leg.from,at);
      // The rider queued for this kind of vehicle: a bus from a stop by the station (the 83 by
      // Wembley Stadium station) is not the later Chiltern train.
      const sameKind=later.itineraries.filter(next=>firstRide(next)?.mode===leg.mode);
      const same=sameKind.filter(next=>{
        const ride=firstRide(next);
        return metres(lonLat(ride.from),lonLat(leg.from))<NEAR&&ride.start>=at;
      });
      const pick=(same.length?same:sameKind.filter(next=>next.start>=at-1))
        .sort((a,b)=>a.end-b.end)[0];
      if(!pick)return null;
      // Keep the walk from the stadium, then the later trip from the first stop.
      const lead=itinerary.legs.slice(0,itinerary.legs.indexOf(leg));
      return {end:pick.end,legs:[...lead,...pick.legs.filter((step,i)=>!(i===0&&step.mode==='WALK'&&step.end-step.start<=1))]};
    }
    async function transitOption(itinerary,offset){
      const bounds=[earliest(itinerary,offset,0),earliest(itinerary,offset,1)];
      if(bounds.includes(null))return null;
      const results=await Promise.all(bounds.map(bound=>arrival(itinerary,bound.at)));
      if(results.includes(null))return null;
      const leg=firstRide(itinerary);
      return {kind:'transit',leave:end+offset,crowd:bounds[1].crowd,line:[bounds[0].line,bounds[1].line].sort((a,b)=>a-b),
        board:{name:leg.from.name,at:lonLat(leg.from)},firstMode:leg.mode,
        arrive:results.map(result=>result.end).sort((a,b)=>a-b),legs:results[1].legs,
        walk:walkMinutes({legs:results[1].legs}),realTime:results[1].legs.some(step=>step.realTime)};
    }

    // Distinct ways to go (by their rides), up to four, from the first answer.
    const patterns=[];
    // Around some stadiums the roads close to buses after the event (Wembley: Olympic Way and
    // Engineers Way), so a trip that starts with a bus right next to the stadium is left out.
    const field_at=route.places.field.at;
    const busNear=itinerary=>{
      const ride=firstRide(itinerary);
      return route.noBusWithin&&ride?.mode==='BUS'&&metres(lonLat(ride.from),field_at)<route.noBusWithin;
    };
    // A trip that boards a crowded stadium line further on (bus 83 to Wembley Park, then the
    // Tube) would skip that line's queue in the model, so it is left out.
    const joinsLater=itinerary=>itinerary.legs.filter(leg=>leg.mode!=='WALK').slice(1).some(leg=>crowdStop(leg,route));
    for(const itinerary of first.itineraries){
      if(!firstRide(itinerary)||busNear(itinerary)||joinsLater(itinerary))continue;
      if(patterns.some(other=>signature(other)===signature(itinerary)))continue;
      patterns.push(itinerary);
      if(patterns.length===4)break;
    }
    // Ask again from one of the stadium's own stations, with the walk there from the stands in
    // front; keep the first trip that really starts with that station's line.
    async function fromStation(id){
      const mode=route.modes[id];
      const stop=route.places[mode.board];
      const at={lat:stop.at[1],lon:stop.at[0]};
      const answer=await from(at,ready(0)[0]+mode.walk);
      for(const itinerary of answer.itineraries){
        const ride=firstRide(itinerary);
        const crowd=ride&&crowdStop(ride,route);
        if(!ride||busNear(itinerary)||joinsLater(itinerary)||crowd===null||(mode.kind==='rail'&&crowd!==id))continue;
        // The walk from the stands to the platform replaces the answer's own first walk.
        const rest=itinerary.legs.slice(itinerary.legs.indexOf(ride));
        const start=ride.start-mode.walk;
        const walk={mode:'WALK',start,end:start+mode.walk,path:stop.walk||null,
          from:{name:null,lat:route.places.field.at[1],lon:route.places.field.at[0]},to:{name:ride.from.name,lat:at.lat,lon:at.lon},
          route:'',headsign:'',agency:'',color:null,realTime:false,distance:null};
        const joined={...itinerary,start,legs:[walk,...rest]};
        if(patterns.some(other=>signature(other)===signature(joined)))continue;
        patterns.push(joined);
        return;
      }
    }
    const stationIds=route.defaultModes.filter(id=>['train','rail'].includes(route.modes[id]?.kind));
    // When that leaves fewer than two ways (Wembley, after the buses are left out), start from
    // the stations in order, Wembley Park first.
    if(route.noBusWithin&&patterns.length<2){
      for(const id of stationIds){
        await fromStation(id);
        if(patterns.length>=3)break;
      }
    }
    // A rail line that the stadium-side answer left out (Transitous from Citi Field gives only
    // the 7, never the LIRR next door) is asked for from its own station, so it can be compared.
    const covered=new Set(patterns.map(itinerary=>crowdStop(firstRide(itinerary),route)));
    for(const id of stationIds){
      if(patterns.length>=4)break;
      if(route.modes[id].kind==='rail'&&!covered.has(id))await fromStation(id);
    }
    const options=[];
    for(const itinerary of patterns){
      const option=await transitOption(itinerary,0);
      if(option)options.push({...option,id:'transit'+options.length,pattern:itinerary});
    }
    // Walking all the way, if Transitous found a walk under 90 minutes.
    if(first.walk){
      const minutes=Math.ceil(first.walk*base.walkFactor);
      options.push({id:'walk',kind:'walk',leave:end,line:[0,0],walk:minutes,
        arrive:ready(0).map(at=>at+minutes),board:{name:null,at:route.places.field.at},legs:[]});
    }
    // Rideshare from the meeting spot, and the car for people who drove.
    for(const [id,place] of [['rideshare','meet'],...(base.drove?[['drive','lot']]:[])]){
      const option=byId[id];
      if(!option?.available)continue;
      const now=option.byOffset[0];
      if(!now)continue;
      let road=null;
      try{road=await api.drive({lat:route.places[place].at[1],lon:route.places[place].at[0]},dest,
        {place:route.traffic?.[place]??place,depart:isoAt(date,now.boardTime[0],route.zone)});}catch{/* no road answer */}
      if(!road)continue;
      const minutes=Math.ceil(road.minutes*base.driveFactor);
      options.push({id,kind:id,leave:end,line:now.line,walk:now.walk,road:{...road,minutes},
        board:{name:null,place,at:route.places[place].at},boardTime:now.boardTime,
        arrive:now.boardTime.map(at=>at+minutes),legs:[]});
    }

    const score=option=>(option.arrive[0]+option.arrive[1])/2+Math.max(0,option.walk-20)/3;
    options.sort((a,b)=>score(a)-score(b));
    const primary=options[0]||null;

    // Leave now or wait 15 minutes, for the main way (more-people crowd: the safe promise).
    let compare=null, later=null;
    if(primary){
      const wait=15;
      if(primary.kind==='transit')later=await transitOption(primary.pattern,wait);
      else if(primary.kind==='walk')later={...primary,leave:end+wait,arrive:primary.arrive.map(at=>at+wait)};
      else{
        const next=byId[primary.id].byOffset[OFFSETS.indexOf(wait)];
        if(next)later={...primary,leave:end+wait,line:next.line,arrive:next.boardTime.map(at=>at+primary.road.minutes)};
      }
      if(later)compare={wait,lineNow:primary.line[1],saved:Math.max(0,primary.line[1]-later.line[1]),
        later:Math.max(0,later.arrive[1]-primary.arrive[1])};
    }
    // Waiting is worth it when the line gets clearly shorter and you arrive about as soon.
    const waitBetter=Boolean(compare&&compare.saved>=5&&compare.later<=3);
    const main=waitBetter?{...later,id:primary.id,offset:15}:primary&&{...primary,offset:0};
    // transitFound false: the transit service gave nothing (down, or no service at that hour).
    return {dest,options,primary:main,backups:options.slice(1,3),compare,waitBetter,
      transitFound:first.itineraries.length>0||Boolean(first.walk)};
  }

  // Directions in the map app riders use there: Google, or AMap (Gaode) in mainland China,
  // where Google Maps is blocked. AMap's link takes WGS-84 points as they are (coordinate=wgs84).
  function googleMapsURL(dest,route=ROUTE,mode='transit',from=null){
    const [lon,lat]=from||route.places.field.at;
    if(route.mapsLink==='amap'){
      const params=new URLSearchParams({from:lon+','+lat,to:dest.lon+','+dest.lat+(dest.name?','+String(dest.name).replace(/,/g,' '):''),
        mode:{transit:'bus',walking:'walk',driving:'car'}[mode]||'bus',coordinate:'wgs84',callnative:'0'});
      return 'https://uri.amap.com/navigation?'+params.toString().replace(/%2C/g,',');
    }
    return 'https://www.google.com/maps/dir/?api=1&origin='+lat+','+lon+'&destination='+dest.lat+','+dest.lon+'&travelmode='+mode;
  }

  return {API,decodePolyline,driveBest,search,readSearch,transit,readPlan,drive,build,crowdStop,isoAt,minuteOf,zoneOffset,googleMapsURL,signature};
})();
if(typeof module!=='undefined')module.exports=CityTripOnline;

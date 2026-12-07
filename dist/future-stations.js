'use strict';

// The other rail stations near each Future events venue, taken from the attendee page's venue
// data (trip-venues.js and the files it registers), so both pages describe the same stations.
// The planner keeps its timetabled main station; the attendee page's `rail` ways of travelling
// (for example Chiltern at Wembley Stadium and the Bakerloo at Wembley Central) become extra
// lines the other-transit riders can take, each with its walk, frequency, people per train and
// last train. Toronto keeps its own TTC model and has none.
// Names follow the attendee page's six languages: en, zh, fr, es, ru, ar.
const CityFutureStations=(()=>{
  const node=typeof module!=='undefined';
  const venues=()=>node?require('./trip-venues.js'):typeof CityTripVenues==='undefined'?null:CityTripVenues;
  const LANGUAGES=['en','zh','fr','es','ru','ar'];

  function routeFor(city){
    if(city==='toronto')return null;
    const all=venues();
    return all?.routes[city]||null;
  }

  function word(route,key,language){
    const values=route.words?.[key];
    if(!values)return key;
    return values[Math.max(0,LANGUAGES.indexOf(language))]||values[0];
  }

  // lines(city) → [{id, share, walk, every, seats, last, at:[lon,lat], station:key, line:key}]
  // share: the fraction of other-transit riders using it (they add up to 1).
  function lines(city){
    const route=routeFor(city);
    if(!route)return [];
    const list=Object.entries(route.modes).filter(([,mode])=>mode.kind==='rail'&&mode.every>0&&mode.seats>0);
    const total=list.reduce((sum,[,mode])=>sum+(mode.share??1),0);
    return list.map(([id,mode])=>({
      id,share:(mode.share??1)/total,walk:mode.walk,every:mode.every,seats:mode.seats,
      last:mode.last??null,at:route.places[mode.board]?.at||null,
      station:route.places[mode.board]?.word,line:mode.name
    }));
  }

  // The main (timetabled) station's position, for the map.
  function main(city){
    const route=routeFor(city);
    const mode=route&&Object.values(route.modes).find(item=>item.kind==='train');
    return mode?{at:route.places[mode.board]?.at||null,station:route.places[mode.board]?.word,walk:mode.walk}:null;
  }

  function label(city,line,language){
    const route=routeFor(city);
    if(!route)return line.id;
    return word(route,line.station,language)+' · '+word(route,line.line,language);
  }

  const station=(city,line,language)=>{
    const route=routeFor(city);
    return route?word(route,line.station,language):line.id;
  };

  // The venue's typical evening from the attendee page: crowd, how people travel, people per
  // main-station train, how fast the stands empty. Planner fields use the 'east' direction of
  // the data window, so a venue whose city-bound trains are 'west' (Citi Field) flips the share.
  function typical(city){
    const route=routeFor(city);
    if(!route)return null;
    const {split,cases,crowds,railEstimate}=route;
    const seats=cases.map(item=>item.goSeats);
    const release=cases.map(item=>item.release);
    return {
      people:crowds.full,release:[Math.min(...release),Math.max(...release)],
      seats:[Math.min(...seats),Math.max(...seats)],
      rail:split.rail,east:route.railDirection==='west'?100-split.eastbound:split.eastbound,
      ttc:split.ttc,car:split.car,ride:split.ride,
      carRelease:route.road?.carRelease,carOccupancy:route.road?.carOccupancy,
      rideOccupancy:route.road?.rideOccupancy,rideWait:route.road?.rideWait,
      headway:railEstimate?.every,lastRail:railEstimate?.until
    };
  }

  // A [lon,lat] point on a Future events district map (metres from the venue, north up),
  // the projection scripts/build_future_maps.py uses. null when it falls off the map.
  function mapPoint(streets,at){
    if(!streets||!at)return null;
    const [lat,lon]=streets.location;
    const x=streets.field[0]+(at[0]-lon)*111320*Math.cos(lat*Math.PI/180);
    const y=streets.field[1]-(at[1]-lat)*111320;
    const height=streets.width*510/840;
    return x>=0&&x<=streets.width&&y>=0&&y<=height?[x,y]:null;
  }

  return {lines,main,label,station,typical,mapPoint,LANGUAGES};
})();
if(typeof module!=='undefined')module.exports=CityFutureStations;

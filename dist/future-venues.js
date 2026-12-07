'use strict';

const CityFutureVenues=(()=>{
  const venues=typeof module==='undefined'?CityVenues:require('./venues.js');
  const places=typeof module==='undefined'?CityPlaceNames:require('./place-names.js');
  // future-map-data.js (the eight non-Toronto districts) loads only when one is chosen (lazy.js).
  const mapOf=id=>(typeof module==='undefined'?CityFutureMapData:require('./future-map-data.js'))[id];
  const local={
    toronto:{zone:'America/Toronto',rail:'https://www.gotransit.com/en/partner-with-us/software-developers'},
    beijing:{zone:'Asia/Shanghai',rail:'https://www.bjsubway.com/station/xltcx/line8/2013-12-27/371.html?sk=1'},
    shanghai:{zone:'Asia/Shanghai',rail:'https://service.shmetro.com/'},
    newyork:{zone:'America/New_York',rail:'https://api.mta.info/'},
    tokyo:{zone:'Asia/Tokyo',rail:'https://www.kotsu.metro.tokyo.jp/subway/stations/kokuritsu-kyogijo.html'},
    paris:{zone:'Europe/Paris',rail:'https://transport.data.gouv.fr/datasets/reseau-urbain-et-interurbain-dile-de-france-mobilites'},
    london:{zone:'Europe/London',rail:'https://tfl.gov.uk/tube/stop/940GZZLUWYP/wembley-park-underground-station'},
    hongkong:{zone:'Asia/Hong_Kong',rail:'https://www.mtr.com.hk/en/customer/services/train_service_index.html'},
    losangeles:{zone:'America/Los_Angeles',rail:'https://github.com/LACMTA/gtfs'}
  };

  function layout(id){
    const venue=venues.all[id];
    if(id==='toronto')return {...local[id],venue,project:CityFutureReplay.project,
      railPoint:CityFutureStreets.go,pickup:CityFutureStreets.pickup,field:CityFutureStreets.field,
      location:[...CityFutureStreets.field].reverse()};
    const streets=mapOf(id);
    const scale=840/streets.width;
    const project=([x,y])=>[x*scale,y*scale];
    return {...local[id],venue,streets,project,railPoint:streets.rail,
      pickup:streets.outgoing[0],field:streets.field,location:streets.location};
  }

  function displayName(venue,language){
    if(venue.id==='toronto')return places.local('BMO Field',language);
    return places.site(venue,language);
  }

  function googleMapsURL(site){
    return 'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(site.location.join(','));
  }

  // traffic: the server's /api/future/drive answer (Google or AMap on the same exit route).
  // Toronto keeps its street model with closures and takes the slower of the two; elsewhere the
  // traffic time replaces the planner's assumed minutes when it is there.
  function roadRoute(id,roads,minutes,traffic){
    const live=traffic?.status==='ok'&&traffic.outbound>0&&traffic.return>0?traffic:null;
    if(id==='toronto'){
      const plan=CityFutureStreets.plan(CityTorontoStreets,roads);
      if(!live||plan.status!=='ok')return plan;
      return {...plan,outbound:Math.max(plan.outbound,live.outbound),return:Math.max(plan.return,live.return),traffic:live};
    }
    if(live)return {status:'traffic',outbound:live.outbound,return:live.return,outgoing:mapOf(id).outgoing,traffic:live};
    return {status:'modeled',outbound:minutes,return:minutes,outgoing:mapOf(id).outgoing};
  }

  function seasonalRain(id,date,start,horizon,data=CityWeatherData){
    const series=data.cities[id]?.days??{};
    const dates=Object.keys(series).filter(day=>day.slice(5,7)===date.slice(5,7));
    const peaks=[];
    for(const day of dates){
      const base=Date.parse(day+'T00:00:00Z');
      const rain=[];
      for(let minute=Math.floor(start/60)*60;minute<start+horizon;minute+=60){
        const stamp=new Date(base+minute*60000);
        const value=series[stamp.toISOString().slice(0,10)]?.[stamp.getUTCHours()];
        if(!Number.isFinite(value))break;
        rain.push(value);
      }
      if(rain.length===Math.ceil((start%60+horizon)/60))peaks.push(Math.max(...rain));
    }
    if(!peaks.length)return null;
    peaks.sort((a,b)=>a-b);
    function scenario(fraction){
      const mm=peaks[Math.floor((peaks.length-1)*fraction)];
      return mm>=5?'rain':mm>=.1?'light':'dry';
    }
    return {sample:peaks.length,kinds:[scenario(.5),scenario(.85)]};
  }

  function scenarioWeather(requested,forecastStatus,hasHistory){
    if(requested==='forecast'&&forecastStatus!=='ok')return hasHistory?'history':'dry';
    if(requested==='history'&&!hasHistory)return 'dry';
    return requested;
  }

  function assumedRail(start,horizon,headway,end){
    const departures=[];
    if(headway>0){
      for(let minute=start;minute<start+horizon&&minute<=end;minute+=headway){
        departures.push({minute,direction:'east'},{minute,direction:'west'});
      }
    }
    return {status:'assumed',departures};
  }

  // GO publishes roughly half-hourly Lakeshore West service each way. When the timetable is
  // missing, estimate from that interval instead of leaving GO riders with no train at all.
  const GO_HEADWAY=30;
  function torontoRail(rail,start,horizon){
    if(['ok','partial'].includes(rail?.status))return rail;
    return {...assumedRail(start,horizon,GO_HEADWAY,start+horizon),status:'estimated',kind:'estimate',
      sourceStatus:rail?.status??'unavailable'};
  }

  return {local,layout,roadRoute,displayName,googleMapsURL,seasonalRain,scenarioWeather,assumedRail,torontoRail};
})();
if(typeof module!=='undefined')module.exports=CityFutureVenues;

'use strict';

const CityFutureVenues=(()=>{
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
    const venue=CityVenues.all[id];
    if(id==='toronto')return {...local[id],venue,project:CityFutureReplay.project,
      railPoint:CityFutureStreets.go,pickup:CityFutureStreets.pickup,field:CityFutureStreets.field};
    const points=Object.values(venue.nodes);
    const minX=Math.min(...points.map(p=>p[0]))-55, maxX=Math.max(...points.map(p=>p[0]))+155;
    const minY=Math.min(...points.map(p=>p[1]))-65, maxY=Math.max(...points.map(p=>p[1]))+65;
    const project=([x,y])=>[(x-minX)*840/(maxX-minX),(y-minY)*510/(maxY-minY)];
    return {...local[id],venue,project,railPoint:venue.nodes[venue.rail],
      pickup:venue.stopPoints[0],field:venue.stage,
      roads:venue.roads.map(road=>road.nodes.map(node=>venue.nodes[node]))};
  }

  function roadRoute(id,roads,minutes){
    if(id==='toronto')return CityFutureStreets.plan(CityTorontoStreets,roads);
    const circuit=CityVenues.all[id].shuttles[0].points;
    return {status:'modeled',outbound:minutes,return:minutes,outgoing:circuit.slice(0,Math.ceil(circuit.length/2))};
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

  function assumedRail(start,horizon,headway,end){
    const departures=[];
    if(headway>0){
      for(let minute=start;minute<start+horizon&&minute<=end;minute+=headway){
        departures.push({minute,direction:'east'},{minute,direction:'west'});
      }
    }
    return {status:'assumed',departures};
  }

  return {local,layout,roadRoute,seasonalRain,assumedRail};
})();
if(typeof module!=='undefined')module.exports=CityFutureVenues;

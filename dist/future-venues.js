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

  // Each city's second venue (the attendee page's trip-venues-more.js, which loads with the
  // district maps). Their names are here too, for the venue list shown before that loads.
  const SECOND={
    'toronto-scotiabank':{city:'toronto',name:['Scotiabank Arena','丰业银行体育馆','Scotiabank Arena','Scotiabank Arena','«Скотиабанк-арена»','سكوتيابنك أرينا']},
    'london-o2':{city:'london',name:['The O2','O2 体育馆','The O2','The O2','«O2-арена»','ذا أو تو']},
    'newyork-yankee':{city:'newyork',name:['Yankee Stadium','洋基体育场','Yankee Stadium','Yankee Stadium','«Янки-стэдиум»','ملعب يانكي']},
    'paris-princes':{city:'paris',name:['Parc des Princes','王子公园球场','Parc des Princes','Parque de los Príncipes','«Парк де Пренс»','حديقة الأمراء']},
    'losangeles-arena':{city:'losangeles',name:['Crypto.com Arena','Crypto.com 体育馆','Crypto.com Arena','Crypto.com Arena','«Крипто.ком-арена»','كريبتو.كوم أرينا']},
    'hongkong-coliseum':{city:'hongkong',name:['Hong Kong Coliseum','红磡体育馆','Hong Kong Coliseum','Coliseo de Hong Kong','«Гонконг Колизей»','كولوسيوم هونغ كونغ']},
    'tokyo-dome':{city:'tokyo',name:['Tokyo Dome','东京巨蛋','Tokyo Dome','Tokyo Dome','«Токио Доум»','قبة طوكيو']},
    'beijing-wukesong':{city:'beijing',name:['Wukesong Arena','五棵松体育馆','Wukesong Arena','Pabellón Wukesong','Арена Укэсун','صالة ووكيسونغ']},
    'shanghai-mbarena':{city:'shanghai',name:['Mercedes-Benz Arena','梅赛德斯-奔驰文化中心','Mercedes-Benz Arena','Mercedes-Benz Arena','«Мерседес-Бенц-арена»','مرسيدس-بنز أرينا']},
  };
  const LANGUAGES=['en','zh','fr','es','ru','ar'];
  const pick=(row,language)=>row?.[Math.max(0,LANGUAGES.indexOf(language))]??row?.[0];
  const tripVenues=()=>typeof module!=='undefined'?require('./trip-venues.js'):typeof CityTripVenues==='undefined'?null:CityTripVenues;
  // The city a venue id belongs to (the first venue's id is its city's).
  const cityOf=id=>SECOND[id]?.city??id;
  const isSecond=id=>Boolean(SECOND[id]);
  // The venues of each city, the first one first: [[city, [venue ids]], ...].
  const groups=()=>Object.keys(local).map(city=>[city,[city,...Object.keys(SECOND).filter(id=>SECOND[id].city===city)]]);
  const venueLabel=(id,language)=>SECOND[id]?pick(SECOND[id].name,language):displayName(venues.all[id],language);

  function secondLayout(id){
    const route=tripVenues().routes[id];
    const mode=route.modes[route.train];
    const streets=mapOf(id);
    const scale=840/streets.width;
    const project=([x,y])=>[x*scale,y*scale];
    const venue={id,second:true,city:route.city,words:route.words,station:route.places[mode.board].word,
      siteName:route.venueName,source:route.links.venue};
    return {zone:route.zone,rail:route.links[mode.link]||route.links.venue,venue,streets,project,railPoint:streets.rail,
      pickup:streets.outgoing[0],field:streets.field,location:streets.location};
  }

  function layout(id){
    if(SECOND[id])return secondLayout(id);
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
    if(venue.second)return pick(venue.words.placeField,language);
    if(venue.id==='toronto')return places.local('BMO Field',language);
    return places.site(venue,language);
  }
  // The venue's main station, as the planner names it.
  function railName(venue,language){
    if(venue.second)return pick(venue.words[venue.station],language);
    return places.rail(venue,language);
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

  return {local,SECOND,cityOf,isSecond,groups,venueLabel,layout,roadRoute,displayName,railName,googleMapsURL,seasonalRain,scenarioWeather,assumedRail,torontoRail};
})();
if(typeof module!=='undefined')module.exports=CityFutureVenues;

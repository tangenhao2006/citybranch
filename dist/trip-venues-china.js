'use strict';

// Two stadiums in mainland China for the attendee page, in the same shape as trip-venues.js:
// the National Stadium (Bird's Nest, Beijing) and Shanghai Stadium (Xujiahui). Neither metro
// publishes an open timetable or status feed, so every train frequency and last train here is
// an estimate (railEstimate, every, last) and the page says so. Transitous has no mainland
// timetables and Google has no mainland traffic, so real routes and driving times come from
// AMap (Gaode) through our own server (amap_routes.py, key kept there): transitApi below.
// Places are WGS-84, like the OpenStreetMap base maps; the server converts to and from AMap's
// GCJ-02. Station positions: OpenStreetMap (Photon), December 2026.
// Sources:
//  - National Stadium: Beijing Subway Line 8 (Olympic Sports Center, Olympic Park) and Line 10
//    (Beitucheng); Line 8 runs south through the old city to Wangfujing. Beijing Subway extends
//    service after big events at the stadium; the frequency and last train are estimates. No
//    published split by mode: all shares are estimates (subway well over half).
//  - Shanghai Stadium: Shanghai Metro Line 1 and 4 (Shanghai Indoor Stadium), Line 4 (Shanghai
//    Stadium), Line 11 (Shanghai Swimming Center); Line 1 runs to People's Square. Shares are
//    estimates.
const CityTripChinaVenues=(()=>{
  const node=typeof module!=='undefined';
  const world=node?require('./trip-venues-world.js'):CityTripWorldVenues;
  const API='https://citybranch.onrender.com/api/';
  // Words both venues share: AMap for routes and traffic, the official metro sites for service.
  const amapWords={
    sourceTransit:['Routes: AMap (Gaode) transit directions; times follow its usual ride times, not a live timetable','路线：高德地图公交规划；时间按高德的常规乘车时长推算，不是实时时刻表','Itinéraires : AMap (Gaode) ; durées de trajet habituelles, pas d’horaire en direct','Rutas: AMap (Gaode); tiempos de viaje habituales, no un horario en vivo','Маршруты: AMap (Gaode); обычное время в пути, не живое расписание','الطرق: AMap (Gaode)؛ أوقات الرحلة المعتادة، لا جدول مباشر'],
    sourceTraffic:['Driving times: AMap (Gaode), with live traffic','开车时间：高德地图，含实时路况','Temps en voiture : AMap (Gaode), avec le trafic en direct','Tiempos en coche: AMap (Gaode), con tráfico en vivo','Время в пути на машине: AMap (Gaode), с текущими пробками','أوقات القيادة: AMap (Gaode)، مع حركة المرور الحالية'],
    openGoogle:['Compare in AMap (Gaode)','在高德地图中对照','Comparer dans AMap (Gaode)','Comparar en AMap (Gaode)','Сравнить в AMap (Gaode)','قارن في AMap (Gaode)'],
    openMaps:['Walking directions in AMap (Gaode)','在高德地图中查看步行路线','Itinéraire à pied dans AMap (Gaode)','Ruta a pie en AMap (Gaode)','Пешеходный маршрут в AMap (Gaode)','اتجاهات السير في AMap (Gaode)'],
  };
  const amap={transitApi:API+'transit',mapsLink:'amap',transitLink:'https://lbs.amap.com/',trafficLink:'https://lbs.amap.com/'};

  // National Stadium (Bird's Nest) → Wangfujing. ---------------------------------------------
  const bnCrowds={full:80000,half:40000,small:20000};
  const beijing={
    id:'birdsnest-wangfujing',
    venue:'beijing',
    zone:'Asia/Shanghai',
    city:'beijing',
    venueName:'National Stadium (Bird’s Nest)',
    crowds:bnCrowds,
    // Line 8 from Olympic Sports Center (the main line), Line 8/15 at Olympic Park and Line 10
    // at Beitucheng share the other rail riders; taxis and ride-hailing; few drive (parking is
    // limited). Estimates.
    split:{rail:20,eastbound:85,ttc:40,car:4,ride:8},
    // A 6-car Line 8 train (type B) holds about 1,400 packed; trains from the north arrive part full.
    cases:[{people:.85,release:30,goSeats:1100},{people:1,release:15,goSeats:900}],
    road:{carRelease:30,carOccupancy:2.5,ridePickups:30,rideOccupancy:3,rideWait:15},
    train:'line8',railDirection:'east', // no timetable: estimated trains run in the riders' direction
    // About every 3 minutes after events, service extended to about 23:30 (estimates).
    railEstimate:{every:3,until:23*60+30},
    // Roads round the Olympic Green are closed or controlled after big events, so a trip that
    // starts on a bus within 900 m (AMap offers the 82 from 国家体育场东) is left out.
    noBusWithin:900,
    places:{
      field:{word:'placeField',at:[116.3903,39.9914]},
      oSports:{word:'placeOSports',at:[116.3876,39.9841],walk:[[116.3903,39.9914],[116.3920,39.9885],[116.3900,39.9860],[116.3876,39.9841]]},
      oPark:{word:'placeOPark',at:[116.3866,39.9995],walk:[[116.3903,39.9914],[116.3920,39.9965],[116.3880,39.9985],[116.3866,39.9995]]},
      beitucheng:{word:'placeBeitucheng',at:[116.3879,39.9764],walk:[[116.3903,39.9914],[116.3920,39.9885],[116.3900,39.9820],[116.3885,39.9780],[116.3879,39.9764]]},
      // Taxis and ride-hailing are kept off the central axis after events: the east side, Beichen East Road.
      meet:{word:'placeMeet',at:[116.3950,39.9880],walk:[[116.3903,39.9914],[116.3930,39.9890],[116.3950,39.9880]]},
      lot:{word:'placeLot',at:[116.3960,39.9950],walk:[[116.3903,39.9914],[116.3935,39.9940],[116.3960,39.9950]]},
      union:{word:'placeUnion',at:[116.4105,39.9140]}, // Wangfujing, the preset destination
    },
    // Lines as the AMap answers name them (8 号线 → "8"), in the page's language.
    railNames:[],
    defaultModes:['line8','oPark','line10','rideshare'],
    modes:{
      // Line 8 south from Olympic Sports Center to Wangfujing: 11 stops, about 25 min.
      line8:{kind:'train',name:'modeLine8',board:'oSports',legMode:'SUBWAY|METRO',legRoute:'^8$',link:'bjsubway',walk:12,ride:[24,30],roads:[]},
      // Line 8 from Olympic Park, north of the stadium: one stop more. Every 3 min, about 1,200 a train
      // (trains start their run nearby, so they arrive emptier).
      oPark:{kind:'rail',name:'modeOPark',board:'oPark',legMode:'SUBWAY|METRO',link:'bjsubway',walk:13,ride:[27,33],
        every:3,seats:1200,share:.5,last:23*60+25,roads:[]},
      // Line 10 from Beitucheng to Guomao, then Line 1 to Wangfujing: about 40 min. Every 3 min,
      // a 6-car type B train arrives part full: about 900 board. Estimates.
      line10:{kind:'rail',name:'modeLine10',board:'beitucheng',legMode:'SUBWAY|METRO',legRoute:'^10$',link:'bjsubway',walk:22,ride:[35,42],
        every:3,seats:900,share:.5,last:23*60,roads:[]},
      rideshare:{kind:'rideshare',name:'modeRideshare',board:'meet',walk:12,ride:[25,45],roads:[]},
      drive:{kind:'drive',name:'modeDrive',board:'lot',walk:8,ride:[25,45],roads:[]},
    },
    notices:[],
    // Beijing Subway has no open status feed: the page links to the official site instead.
    liveAlerts:null,noAlertFeed:true,
    links:{
      bjsubway:'https://www.bjsubway.com/',
      venue:'https://www.n-s.cn/',
    },
    linkWords:{bjsubway:'checkBjSubway',venue:'checkVenue'},
    search:{box:'115.42,39.44,117.50,41.06',lat:39.91,lon:116.40},
    traffic:{meet:'birdsnest-meet',lot:'birdsnest-lot'},
    ...amap,
    map:null,mapFile:'trip-map-beijing.js?v=map-2',
    mapLabels:['国家体育场南路','国家体育场北路','北辰东路','北四环中路','大屯路','北土城东路'],
    events:null,
    roadData:false,
    words:{
      ...world.common({cityIn:['in Beijing','北京','à Pékin','en Pekín','в Пекине','في بكين'],
        area:['in the Beijing area','北京地区','dans la région de Pékin','en la zona de Pekín','в районе Пекина','في منطقة بكين'],
        dest:['Wangfujing','王府井','Wangfujing','Wangfujing','Ванфуцзин','وانغفوجينغ'],
        line:['Line 8','地铁 8 号线','de la ligne 8','de la línea 8','линия 8','الخط 8'],
        data:['Beijing Subway','北京地铁','Beijing Subway','Beijing Subway','Beijing Subway','Beijing Subway'],
        crowds:bnCrowds}),
      ...amapWords,
      placeField:['National Stadium (Bird’s Nest)','国家体育场（鸟巢）','Stade national (Nid d’oiseau)','Estadio Nacional (Nido de Pájaro)','Национальный стадион («Птичье гнездо»)','الاستاد الوطني (عش الطائر)'],
      placeUnion:['Wangfujing','王府井','Wangfujing','Wangfujing','Ванфуцзин','وانغفوجينغ'],
      placeOSports:['Olympic Sports Center station (Line 8)','奥体中心站（8 号线）','Station Olympic Sports Center (ligne 8)','Estación Olympic Sports Center (línea 8)','Станция Олимпийский спортивный центр (линия 8)','محطة Olympic Sports Center (الخط 8)'],
      placeOPark:['Olympic Park station (Lines 8 and 15)','奥林匹克公园站（8、15 号线）','Station Olympic Park (lignes 8 et 15)','Estación Olympic Park (líneas 8 y 15)','Станция Олимпийский парк (линии 8 и 15)','محطة Olympic Park (الخطان 8 و15)'],
      placeBeitucheng:['Beitucheng station (Lines 8 and 10)','北土城站（8、10 号线）','Station Beitucheng (lignes 8 et 10)','Estación Beitucheng (líneas 8 y 10)','Станция Бэйтучэн (линии 8 и 10)','محطة Beitucheng (الخطان 8 و10)'],
      placeMeet:['Taxis and ride-hailing, Beichen East Road (east side)','北辰东路出租车、网约车上车点（东侧）','Taxis et VTC, Beichen East Road (côté est)','Taxis y VTC, Beichen East Road (lado este)','Такси, Бэйчэнь-Ист-роуд (восточная сторона)','سيارات الأجرة، Beichen East Road (الجهة الشرقية)'],
      placeLot:['Olympic Green car parks','奥林匹克中心区停车场','Parkings de l’Olympic Green','Aparcamientos del Olympic Green','Парковки Олимпийского парка','مواقف Olympic Green'],
      modeLine8:['Subway Line 8','地铁 8 号线','Métro ligne 8','Metro línea 8','Метро, линия 8','المترو الخط 8'],
      modeOPark:['Line 8 from Olympic Park','8 号线（奥林匹克公园站上车）','Ligne 8 depuis Olympic Park','Línea 8 desde Olympic Park','Линия 8 от Олимпийского парка','الخط 8 من Olympic Park'],
      modeLine10:['Subway Line 10','地铁 10 号线','Métro ligne 10','Metro línea 10','Метро, линия 10','المترو الخط 10'],
      modeRideshare:['Taxi or ride-hailing','出租车或网约车','Taxi ou VTC','Taxi o VTC','Такси','سيارة أجرة أو عبر تطبيق'],
      loading:['Checking the subway, roads and the weather…','正在查看地铁、道路和天气…','Vérification du métro, des routes et de la météo…','Consultando el metro, las carreteras y el tiempo…','Проверяем метро, дороги и погоду…','جارٍ التحقق من المترو والطرق والطقس…'],
      streetcarTimes:['No open timetable: subway frequencies and last trains are estimates (Beijing Subway usually extends service after big events)','地铁没有公开时刻表，班次和末班时间均为估计（大型活动后北京地铁通常延时运营）','Pas d’horaire ouvert : fréquences et derniers trains estimés (le métro de Pékin prolonge souvent le service après les grands événements)','Sin horario abierto: frecuencias y últimos trenes estimados (el metro de Pekín suele ampliar el servicio tras grandes eventos)','Открытого расписания нет: частота и последние поезда — оценка (после крупных событий метро обычно работает дольше)','لا جدول مفتوح: التواتر وآخر القطارات تقديرية (عادةً يمدّد مترو بكين الخدمة بعد الفعاليات الكبيرة)'],
      meetNote:['Roads on the central axis close after big events; taxis and ride-hailing pick up on the east side. The exact spot changes by event: follow the signs.','大型活动后中轴路一带封闭，出租车和网约车在东侧上车；具体位置随活动调整，请按现场指引。','Les rues de l’axe central ferment après les grands événements ; taxis et VTC prennent en charge côté est. Le point exact change : suivez la signalisation.','Las calles del eje central se cierran tras los grandes eventos; taxis y VTC recogen en el lado este. El punto cambia: sigue la señalización.','После крупных событий центральная ось закрыта; такси забирают с восточной стороны. Точное место меняется — следуйте указателям.','تُغلق طرق المحور المركزي بعد الفعاليات الكبيرة؛ تقف سيارات الأجرة في الجهة الشرقية. يتغير المكان حسب الفعالية: اتبع اللافتات.'],
      checkVenue:['National Stadium visitor information','国家体育场参观与交通信息','Infos visiteurs du Stade national','Información para visitantes del Estadio Nacional','Информация для посетителей стадиона','معلومات الزوار للاستاد الوطني'],
      checkBjSubway:['Beijing Subway service','北京地铁运营信息','Service du métro de Pékin','Servicio del metro de Pekín','Работа пекинского метро','خدمة مترو بكين'],
    },
  };

  // Shanghai Stadium → People's Square. ------------------------------------------------------
  const shCrowds={full:72000,half:36000,small:15000};
  const shanghai={
    id:'shstadium-peoplessquare',
    venue:'shanghai',
    zone:'Asia/Shanghai',
    city:'shanghai',
    venueName:'Shanghai Stadium',
    crowds:shCrowds,
    // Line 1 at Shanghai Indoor Stadium (the main line), Line 4 and Line 11 for the other rail
    // riders; taxis and ride-hailing; few drive. Estimates.
    split:{rail:28,eastbound:70,ttc:40,car:5,ride:7},
    // An 8-car Line 1 train (type A) holds about 2,500 packed; trains arrive fairly full here.
    cases:[{people:.85,release:30,goSeats:1400},{people:1,release:15,goSeats:1100}],
    road:{carRelease:30,carOccupancy:2.5,ridePickups:30,rideOccupancy:3,rideWait:15},
    train:'line1',railDirection:'east', // no timetable: estimated trains run in the riders' direction
    railEstimate:{every:3,until:23*60+15},
    // Streets next to the stadium are controlled after big events: no bus start within 600 m.
    noBusWithin:600,
    places:{
      field:{word:'placeField',at:[121.4374,31.1833]},
      indoor:{word:'placeIndoor',at:[121.4325,31.1845],walk:[[121.4374,31.1833],[121.4350,31.1840],[121.4325,31.1845]]},
      stadiumStn:{word:'placeStadiumStn',at:[121.4392,31.1874],walk:[[121.4374,31.1833],[121.4385,31.1855],[121.4392,31.1874]]},
      swim:{word:'placeSwim',at:[121.4368,31.1813],walk:[[121.4374,31.1833],[121.4370,31.1820],[121.4368,31.1813]]},
      meet:{word:'placeMeet',at:[121.4402,31.1828],walk:[[121.4374,31.1833],[121.4390,31.1830],[121.4402,31.1828]]},
      lot:{word:'placeLot',at:[121.4370,31.1803],walk:[[121.4374,31.1833],[121.4372,31.1815],[121.4370,31.1803]]},
      union:{word:'placeUnion',at:[121.4737,31.2317]}, // People's Square, the preset destination
    },
    railNames:[],
    defaultModes:['line1','line4','line11','rideshare'],
    modes:{
      // Line 1 north from Shanghai Indoor Stadium to People's Square: 6 stops, about 16 min.
      line1:{kind:'train',name:'modeLine1',board:'indoor',legMode:'SUBWAY|METRO',legRoute:'^1$',link:'shmetro',walk:9,ride:[15,19],roads:[]},
      // Line 4 from Shanghai Stadium station, one stop to the Indoor Stadium, then Line 1: about
      // 24 min. Every 5 min, a 6-car train (type A): about 1,000 board.
      line4:{kind:'rail',name:'modeLine4',board:'stadiumStn',legMode:'SUBWAY|METRO',legRoute:'^4$',link:'shmetro',walk:8,ride:[21,27],
        every:5,seats:1000,share:.5,last:23*60,roads:[]},
      // Line 11 from Shanghai Swimming Center, then Line 8 or 10 into the centre: about 35 min (AMap).
      line11:{kind:'rail',name:'modeLine11',board:'swim',legMode:'SUBWAY|METRO',legRoute:'^11$',link:'shmetro',walk:6,ride:[32,40],
        every:5,seats:1300,share:.5,last:22*60+50,roads:[]},
      rideshare:{kind:'rideshare',name:'modeRideshare',board:'meet',walk:8,ride:[20,35],roads:[]},
      drive:{kind:'drive',name:'modeDrive',board:'lot',walk:6,ride:[20,35],roads:[]},
    },
    notices:[],
    // Shanghai Metro has no open status feed: the page links to the official site instead.
    liveAlerts:null,noAlertFeed:true,
    links:{
      shmetro:'https://service.shmetro.com/',
      venue:'https://www.shanghaistadium.com.cn/',
    },
    linkWords:{shmetro:'checkShMetro',venue:'checkVenue'},
    search:{box:'120.85,30.67,122.20,31.88',lat:31.23,lon:121.47},
    traffic:{meet:'shstadium-meet',lot:'shstadium-lot'},
    ...amap,
    map:null,mapFile:'trip-map-shanghai.js?v=map-2',
    mapLabels:['漕溪北路','中山南二路','天钥桥路','零陵路','内环高架路','龙华西路'],
    events:null,
    roadData:false,
    words:{
      ...world.common({cityIn:['in Shanghai','上海','à Shanghai','en Shanghái','в Шанхае','في شنغهاي'],
        area:['in the Shanghai area','上海地区','dans la région de Shanghai','en la zona de Shanghái','в районе Шанхая','في منطقة شنغهاي'],
        dest:['People’s Square','人民广场','la place du Peuple','la Plaza del Pueblo','Народной площади','ساحة الشعب'],
        line:['Line 1','地铁 1 号线','de la ligne 1','de la línea 1','линия 1','الخط 1'],
        data:['Shanghai Metro','上海地铁','Shanghai Metro','Shanghai Metro','Shanghai Metro','Shanghai Metro'],
        crowds:shCrowds}),
      ...amapWords,
      placeField:['Shanghai Stadium','上海体育场','Stade de Shanghai','Estadio de Shanghái','Стадион «Шанхай»','ملعب شنغهاي'],
      placeUnion:['People’s Square','人民广场','Place du Peuple','Plaza del Pueblo','Народная площадь','ساحة الشعب'],
      placeIndoor:['Shanghai Indoor Stadium station (Lines 1 and 4)','上海体育馆站（1、4 号线）','Station Shanghai Indoor Stadium (lignes 1 et 4)','Estación Shanghai Indoor Stadium (líneas 1 y 4)','Станция Shanghai Indoor Stadium (линии 1 и 4)','محطة Shanghai Indoor Stadium (الخطان 1 و4)'],
      placeStadiumStn:['Shanghai Stadium station (Line 4)','上海体育场站（4 号线）','Station Shanghai Stadium (ligne 4)','Estación Shanghai Stadium (línea 4)','Станция Shanghai Stadium (линия 4)','محطة Shanghai Stadium (الخط 4)'],
      placeSwim:['Shanghai Swimming Center station (Line 11)','上海游泳馆站（11 号线）','Station Shanghai Swimming Center (ligne 11)','Estación Shanghai Swimming Center (línea 11)','Станция Shanghai Swimming Center (линия 11)','محطة Shanghai Swimming Center (الخط 11)'],
      placeMeet:['Taxis and ride-hailing, Tianyaoqiao Road (east side)','天钥桥路出租车、网约车上车点（东侧）','Taxis et VTC, Tianyaoqiao Road (côté est)','Taxis y VTC, Tianyaoqiao Road (lado este)','Такси, Тяньяоцяо-роуд (восточная сторона)','سيارات الأجرة، Tianyaoqiao Road (الجهة الشرقية)'],
      placeLot:['Shanghai Stadium car park','上海体育场停车场','Parking du stade de Shanghai','Aparcamiento del Estadio de Shanghái','Парковка стадиона «Шанхай»','موقف ملعب شنغهاي'],
      modeLine1:['Metro Line 1','地铁 1 号线','Métro ligne 1','Metro línea 1','Метро, линия 1','المترو الخط 1'],
      modeLine4:['Metro Line 4','地铁 4 号线','Métro ligne 4','Metro línea 4','Метро, линия 4','المترو الخط 4'],
      modeLine11:['Metro Line 11','地铁 11 号线','Métro ligne 11','Metro línea 11','Метро, линия 11','المترو الخط 11'],
      modeRideshare:['Taxi or ride-hailing','出租车或网约车','Taxi ou VTC','Taxi o VTC','Такси','سيارة أجرة أو عبر تطبيق'],
      loading:['Checking the metro, roads and the weather…','正在查看地铁、道路和天气…','Vérification du métro, des routes et de la météo…','Consultando el metro, las carreteras y el tiempo…','Проверяем метро, дороги и погоду…','جارٍ التحقق من المترو والطرق والطقس…'],
      streetcarTimes:['No open timetable: metro frequencies and last trains are estimates (Shanghai Metro sometimes extends service after big events)','地铁没有公开时刻表，班次和末班时间均为估计（大型活动后上海地铁有时延时运营）','Pas d’horaire ouvert : fréquences et derniers trains estimés (le métro de Shanghai prolonge parfois le service après les grands événements)','Sin horario abierto: frecuencias y últimos trenes estimados (el metro de Shanghái a veces amplía el servicio tras grandes eventos)','Открытого расписания нет: частота и последние поезда — оценка (после крупных событий метро иногда работает дольше)','لا جدول مفتوح: التواتر وآخر القطارات تقديرية (أحيانًا يمدّد مترو شنغهاي الخدمة بعد الفعاليات الكبيرة)'],
      meetNote:['Roads next to the stadium are controlled after big events; taxis and ride-hailing pick up on Tianyaoqiao Road. Follow the signs on the day.','大型活动后球场周边道路管制，出租车和网约车在天钥桥路上车；以现场指引为准。','Les rues autour du stade sont contrôlées après les grands événements ; taxis et VTC prennent en charge sur Tianyaoqiao Road. Suivez la signalisation.','Las calles junto al estadio se controlan tras los grandes eventos; taxis y VTC recogen en Tianyaoqiao Road. Sigue la señalización.','После крупных событий движение у стадиона ограничено; такси забирают на Тяньяоцяо-роуд. Следуйте указателям.','تُنظَّم الطرق قرب الملعب بعد الفعاليات الكبيرة؛ تقف سيارات الأجرة في Tianyaoqiao Road. اتبع اللافتات.'],
      checkVenue:['Shanghai Stadium information','上海体育场场馆信息','Infos du stade de Shanghai','Información del Estadio de Shanghái','Информация о стадионе «Шанхай»','معلومات ملعب شنغهاي'],
      checkShMetro:['Shanghai Metro service','上海地铁运营信息','Service du métro de Shanghai','Servicio del metro de Shanghái','Работа шанхайского метро','خدمة مترو شنغهاي'],
    },
  };

  return {beijing,shanghai};
})();
if(typeof module!=='undefined')module.exports=CityTripChinaVenues;

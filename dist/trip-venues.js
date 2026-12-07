'use strict';

// The stadiums the attendee page covers, picked with ?venue= (default Toronto). Each one is a
// route in the same shape as trip-route.js (BMO Field): the crowd, where each way of travelling
// boards, typical ride times to a preset destination, the live alerts to read, and the words
// that differ from the Toronto defaults in audience-words.js (all six languages).
// Numbers marked as estimates are typical values from the venues' and operators' own pages,
// not timetables; the page says so. Timetabled trains come from the Future events data window
// (Wembley Park: TfL timetables for the Jubilee and Metropolitan lines; Mets–Willets Point:
// the MTA subway GTFS), so a missing timetable falls back to railEstimate.
// Sources:
//  - Wembley: wembleystadium.com/plan-your-visit/getting-to-wembley and
//    help.wembleystadium.com "Getting here" (Wembley Park: Jubilee and Metropolitan, two stops to
//    Baker Street; Wembley Stadium: Chiltern, one stop to Marylebone; Wembley Central: Bakerloo
//    and Overground; event-day taxi rank on Engineers Way next to the arena).
//  - Citi Field: mlb.com/mets/ballpark/transportation (7 train at Mets–Willets Point; rideshare
//    area by Shea Road and Boat Basin Place, under the highway; parking lots around the park).
const CityTripVenues=(()=>{
  const node=typeof module!=='undefined';
  const toronto=node?require('./trip-route.js'):CityTripRoute;

  const wembley={
    id:'wembley-baker',
    venue:'london',
    zone:'Europe/London',
    city:'london',
    venueName:'Wembley Stadium',
    crowds:{full:90000,half:45000,small:20000},
    // How people travel (Brent planning report 24/1329, 2024, from the stadium's 2018 surveys):
    // rail, Underground and Overground 78% at sporting events (76% at concerts), car 6.8%,
    // coach 9.6% (2.7% at concerts), other 4.8% (15% at concerts). How the rail share divides
    // between the three stations is not published: Wembley Park (capacity 50,000 people an hour)
    // takes most, an estimate. Taxis and rideshare come out of "other".
    split:{rail:52,eastbound:90,ttc:26,car:7,ride:4},
    // A packed S8 Metropolitan or 7-car Jubilee train: about 1,100–1,300 people boarding here.
    cases:[{people:.85,release:30,goSeats:1300},{people:1,release:15,goSeats:1100}],
    road:{carRelease:25,carOccupancy:2.5,ridePickups:20,rideOccupancy:2,rideWait:10},
    // Event-day road closures around the stadium: no buses from stops this close (metres).
    noBusWithin:900,
    train:'tube',railDirection:'east', // TfL "outbound" at Wembley Park is towards central London
    railEstimate:{every:3,until:24*60+40},
    // Wembley Park after events: trains about every 2 minutes towards London for two hours
    // (the published Sunday timetable has one every 4–5); with packed trains that is about the
    // station's 50,000 people an hour. An estimate; never past the timetable's last train.
    eventService:{every:2,minutes:120},
    places:{
      field:{word:'placeField',at:[-0.2795,51.5560]},
      // Olympic Way, the stadium to Wembley Park (event-day queues are held along it).
      park:{word:'placePark',at:[-0.2795,51.5635],walk:[[-0.2795,51.5560],[-0.2797,51.5585],[-0.2796,51.5612],[-0.2795,51.5635]]},
      stadiumStn:{word:'placeStadiumStn',at:[-0.2857,51.5544],walk:[[-0.2795,51.5560],[-0.2828,51.5550],[-0.2857,51.5544]]},
      central:{word:'placeCentral',at:[-0.2963,51.5521],walk:[[-0.2795,51.5560],[-0.2857,51.5544],[-0.2910,51.5530],[-0.2963,51.5521]]},
      meet:{word:'placeMeet',at:[-0.2812,51.5582],walk:[[-0.2795,51.5560],[-0.2803,51.5574],[-0.2812,51.5582]]},
      lot:{word:'placeLot',at:[-0.2768,51.5590],walk:[[-0.2795,51.5560],[-0.2780,51.5576],[-0.2768,51.5590]]},
      union:{word:'placeUnion',at:[-0.1571,51.5226]}, // Baker Street, the preset destination
    },
    defaultModes:['tube','chiltern','central','rideshare'], // Baker Street is 13 km: no walking
    modes:{
      // Metropolitan: about 12 min non-stop to Baker Street; Jubilee: about 17 min.
      // Walks: 580 m along Olympic Way to Wembley Park, 310 m to Wembley Stadium station,
      // 1.1 km to Wembley Central (Brent report 24/1329), at a crowd's pace.
      tube:{kind:'train',name:'modeTube',board:'park',legMode:'SUBWAY|METRO',link:'tfl',walk:9,ride:[13,18],roads:[]},
      // Chiltern to Marylebone (one stop, about 11 min), then 5 min on foot to Baker Street.
      chiltern:{kind:'rail',name:'modeChiltern',board:'stadiumStn',legMode:'RAIL',link:'rail',walk:5,ride:[16,21],
        every:10,seats:900,share:.45,last:23*60+45,roads:[]},
      // Bakerloo line from Wembley Central to Baker Street, about 22 min (Overground to Euston too).
      central:{kind:'rail',name:'modeCentral',board:'central',legMode:'SUBWAY|METRO|RAIL',link:'tfl',walk:15,ride:[22,27],
        every:3,seats:500,share:.55,last:24*60+20,roads:[]},
      rideshare:{kind:'rideshare',name:'modeRideshare',board:'meet',walk:6,ride:[30,45],roads:[]},
      drive:{kind:'drive',name:'modeDrive',board:'lot',walk:8,ride:[35,50],roads:[]},
    },
    notices:[],
    // TfL line status for the evening (api.tfl.gov.uk, free, no key). stations: each line's
    // stops from the outer end inwards, so a closure "between A and B" can be placed against
    // the stadium's own station (at). Spans wholly beyond it, away from London, are left out.
    liveAlerts:{kind:'tfl',source:'TfL',lines:{
      jubilee:{mode:'tube',at:'wembley park',stations:['stanmore','canons park','queensbury','kingsbury','wembley park','neasden','dollis hill',
        'willesden green','kilburn','west hampstead','finchley road','swiss cottage','st johns wood','baker street','bond street','green park',
        'westminster','waterloo','southwark','london bridge','bermondsey','canada water','canary wharf','north greenwich','canning town','west ham','stratford']},
      metropolitan:{mode:'tube',at:'wembley park',stations:['amersham','chesham','chalfont','chorleywood','rickmansworth','watford','croxley','moor park',
        'northwood','northwood hills','pinner','uxbridge','hillingdon','ickenham','ruislip','ruislip manor','eastcote','rayners lane','west harrow',
        'north harrow','harrow on the hill','northwick park','preston road','wembley park','finchley road','baker street','great portland street',
        'euston square','kings cross st pancras','farringdon','barbican','moorgate','liverpool street','aldgate']},
      bakerloo:{mode:'central',at:'wembley central',stations:['harrow wealdstone','kenton','south kenton','north wembley','wembley central',
        'stonebridge park','harlesden','willesden junction','kensal green','queens park','kilburn park','maida vale','warwick avenue','paddington',
        'edgware road','marylebone','baker street','regents park','oxford circus','piccadilly circus','charing cross','embankment','waterloo',
        'lambeth north','elephant castle']},
      lioness:{mode:'central',at:'wembley central',stations:['watford junction','watford high street','bushey','carpenders park','hatch end',
        'headstone lane','harrow wealdstone','kenton','south kenton','north wembley','wembley central','stonebridge park','harlesden',
        'willesden junction','kensal green','queens park','kilburn high road','south hampstead','euston']},
      'chiltern-railways':{mode:'chiltern',at:'wembley stadium',stations:['aylesbury','high wycombe','gerrards cross','denham','west ruislip',
        'south ruislip','northolt park','sudbury hill harrow','sudbury harrow road','wembley stadium','marylebone']},
    }},
    links:{
      tfl:'https://tfl.gov.uk/tube-dlr-overground/status/',
      rail:'https://www.nationalrail.co.uk/status-and-disruptions/',
      venue:'https://www.wembleystadium.com/plan-your-visit/getting-to-wembley',
    },
    linkWords:{tfl:'checkTfl',rail:'checkNationalRail',venue:'checkVenue'},
    search:{box:'-0.56,51.25,0.32,51.72',lat:51.51,lon:-0.13},
    traffic:{meet:'wembley-meet',lot:'wembley-lot'},
    map:null,mapFile:'trip-map-london.js?v=map-1',
    mapLabels:['Olympic Way','Engineers Way','South Way','Empire Way','High Road','Wembley Hill Road','Bridge Road'],
    events:null,
    words:{
      placeField:['Wembley Stadium','温布利球场','Stade de Wembley','Estadio de Wembley','Стадион «Уэмбли»','ملعب ويمبلي'],
      placeUnion:['Baker Street','贝克街站','Baker Street','Baker Street','Бейкер-стрит','بيكر ستريت'],
      placePark:['Wembley Park station','温布利公园站','Gare de Wembley Park','Estación Wembley Park','Станция Уэмбли-Парк','محطة ويمبلي بارك'],
      placeStadiumStn:['Wembley Stadium station','温布利球场站','Gare de Wembley Stadium','Estación Wembley Stadium','Станция Уэмбли-Стэдиум','محطة ويمبلي ستاديوم'],
      placeCentral:['Wembley Central station','温布利中央站','Gare de Wembley Central','Estación Wembley Central','Станция Уэмбли-Сентрал','محطة ويمبلي سنترال'],
      placeMeet:['Taxi rank, Engineers Way','Engineers Way 出租车站','Station de taxis, Engineers Way','Parada de taxis, Engineers Way','Стоянка такси, Engineers Way','موقف سيارات الأجرة، Engineers Way'],
      placeLot:['Official stadium car parks','球场官方停车场','Parkings officiels du stade','Aparcamientos oficiales del estadio','Официальные парковки стадиона','مواقف الملعب الرسمية'],
      modeTube:['Tube (Jubilee or Metropolitan)','地铁（Jubilee 线或 Metropolitan 线）','Métro (Jubilee ou Metropolitan)','Metro (Jubilee o Metropolitan)','Метро (Jubilee или Metropolitan)','المترو (Jubilee أو Metropolitan)'],
      modeChiltern:['Chiltern train to Marylebone','Chiltern 火车到 Marylebone','Train Chiltern vers Marylebone','Tren Chiltern a Marylebone','Поезд Chiltern до Мэрилебон','قطار Chiltern إلى ماريليبون'],
      modeCentral:['Bakerloo line or Overground','Bakerloo 线或 Overground','Bakerloo ou Overground','Bakerloo u Overground','Bakerloo или Overground','Bakerloo أو Overground'],
      modeRideshare:['Taxi or rideshare','出租车或网约车','Taxi ou VTC','Taxi o VTC','Такси','سيارة أجرة أو عبر تطبيق'],
      crowdFull:['Full stadium (about 90,000)','满场（约 9 万人）','Stade plein (environ 90 000)','Estadio lleno (unas 90 000)','Полный стадион (около 90 000)','ملعب ممتلئ (نحو 90٬000)'],
      crowdHalf:['About half full (45,000)','大约一半（4.5 万人）','À moitié plein (45 000)','Medio lleno (45 000)','Наполовину (45 000)','نصف ممتلئ تقريبًا (45٬000)'],
      crowdSmall:['Small crowd (20,000)','人不多（2 万人）','Petite foule (20 000)','Poco público (20 000)','Немного людей (20 000)','حضور قليل (20٬000)'],
      loading:['Checking the Tube, trains and the weather…','正在查看地铁、火车和天气…','Vérification du métro, des trains et de la météo…','Consultando metro, trenes y el tiempo…','Проверяем метро, поезда и погоду…','جارٍ التحقق من المترو والقطارات والطقس…'],
      fieldToPlaceholder:['Address or place in London','伦敦的地址或地点','Adresse ou lieu à Londres','Dirección o lugar en Londres','Адрес или место в Лондоне','عنوان أو مكان في لندن'],
      noMatches:['No matching place in the London area','伦敦地区没有找到这个地点','Aucun lieu correspondant dans la région de Londres','Ningún lugar coincide en la zona de Londres','В районе Лондона такого места нет','لا يوجد مكان مطابق في منطقة لندن'],
      routeFailed:['The route service is not answering. Showing the trip to Baker Street on the Tube timetable and usual train service.','路线服务暂时没有响应，先按地铁时刻表和一般火车班次显示去贝克街的走法。','Le service d’itinéraires ne répond pas. Voici le trajet vers Baker Street selon l’horaire du métro et le service habituel des trains.','El servicio de rutas no responde. Se muestra el viaje a Baker Street con el horario del metro y el servicio habitual de trenes.','Сервис маршрутов не отвечает. Показываем путь до Бейкер-стрит по расписанию метро и обычной работе поездов.','خدمة الطرق لا تستجيب. نعرض الرحلة إلى بيكر ستريت وفق جدول المترو وخدمة القطارات المعتادة.'],
      routeFailedPlace:['Could not get real routes to that address right now. Showing the trip to Baker Street instead; try again in a moment.','暂时查不到去这个地址的真实路线，先显示去贝克街的走法，请稍后再试。','Impossible d’obtenir les itinéraires vers cette adresse pour l’instant. Voici le trajet vers Baker Street ; réessayez dans un instant.','No se pudieron obtener rutas a esa dirección ahora. Se muestra el viaje a Baker Street; inténtalo en un momento.','Сейчас не удалось получить маршруты до этого адреса. Показываем путь до Бейкер-стрит; попробуйте чуть позже.','تعذّر الحصول على طرق إلى هذا العنوان الآن. نعرض الرحلة إلى بيكر ستريت؛ حاول بعد قليل.'],
      rideTo:['{mode}: {from}–{to} min to Baker Street','{mode}：{from}–{to} 分钟到贝克街','{mode} : {from} à {to} min jusqu’à Baker Street','{mode}: {from}–{to} min hasta Baker Street','{mode}: {from}–{to} мин до Бейкер-стрит','{mode}: من {from} إلى {to} د إلى بيكر ستريت'],
      nothingFits:['No way to Baker Street fits this time. Try an earlier end time or check with the venue.','这个时间找不到合适的方式去贝克街。请换个时间，或向场馆确认。','Aucun trajet vers Baker Street ne convient à cette heure. Essayez une heure plus tôt ou renseignez-vous auprès du stade.','Ninguna opción llega a Baker Street a esta hora. Prueba una hora más temprana o consulta con el estadio.','В это время до Бейкер-стрит не добраться. Попробуйте более раннее время или уточните на стадионе.','لا توجد طريقة مناسبة إلى بيكر ستريت في هذا الوقت. جرّب وقتًا أبكر أو استفسر من الملعب.'],
      sourceTransit:['Routes and timetables: Transitous (TfL and National Rail open data)','路线和时刻表：Transitous（TfL 和英国国铁开放数据）','Itinéraires et horaires : Transitous (données ouvertes TfL et National Rail)','Rutas y horarios: Transitous (datos abiertos de TfL y National Rail)','Маршруты и расписание: Transitous (открытые данные TfL и National Rail)','الطرق والجداول: Transitous (بيانات TfL وNational Rail المفتوحة)'],
      streetcarTimes:['Chiltern and Wembley Central frequencies and last trains are typical values','Chiltern 和温布利中央站的班次、末班时间为一般情况估计','Fréquences et derniers trains Chiltern et Wembley Central : valeurs habituelles','Frecuencias y últimos trenes de Chiltern y Wembley Central: valores habituales','Частота и последние поезда Chiltern и Уэмбли-Сентрал: обычные значения','تواتر قطارات Chiltern وويمبلي سنترال وآخر رحلاتها قيم معتادة'],
      mapNote:['Dotted line: the walk from the stadium to where you get on. Streets: © OpenStreetMap contributors.','虚线是从球场走到上车点的路线。街道数据：© OpenStreetMap 贡献者。','Pointillés : le trajet à pied du stade jusqu’au point de montée. Rues : © contributeurs OpenStreetMap.','Línea de puntos: el camino a pie del estadio hasta donde subes. Calles: © colaboradores de OpenStreetMap.','Пунктир: путь пешком от стадиона до места посадки. Улицы: © участники OpenStreetMap.','الخط المنقّط: طريق السير من الملعب إلى نقطة الركوب. الشوارع: © مساهمو OpenStreetMap.'],
      meetNote:['The venue’s event-day taxi rank, next to the arena. Rideshare drivers may ask you to walk further out.','场馆官方的活动日出租车站，在体育馆旁边；网约车司机可能会让你再往外走一段。','La station de taxis officielle les jours d’événement, à côté de l’aréna. Les VTC peuvent vous demander de vous éloigner.','La parada de taxis oficial en días de evento, junto al pabellón. Los VTC pueden pedirte que camines más lejos.','Официальная стоянка такси в дни событий, рядом с ареной. Водители по приложению могут попросить отойти дальше.','موقف سيارات الأجرة الرسمي في أيام الفعاليات بجوار الصالة. قد يطلب منك سائق التطبيق السير أبعد.'],
      checkVenue:['Getting to Wembley','温布利球场交通指南','Se rendre à Wembley','Cómo llegar a Wembley','Как добраться до «Уэмбли»','الوصول إلى ويمبلي'],
      checkTfl:['TfL line status','TfL 线路状态','État des lignes TfL','Estado de las líneas de TfL','Состояние линий TfL','حالة خطوط TfL'],
      checkNationalRail:['National Rail disruptions','英国国铁运行信息','Perturbations National Rail','Incidencias de National Rail','Сбои National Rail','اضطرابات National Rail'],
    },
  };

  const citi={
    id:'citi-grandcentral',
    venue:'newyork',
    zone:'America/New_York',
    city:'newyork',
    venueName:'Citi Field',
    crowds:{full:42000,half:21000,small:9000},
    // How people travel: the MTA puts the subway at 25–30% of fans for an average Mets game
    // and 30–35% for big games, not counting the LIRR (WNYC, 2013). The LIRR stops at
    // Mets–Willets Point every 30 minutes all day since 2023, with extra trains after games; its
    // share is an estimate, as are car (most of the rest) and rideshare.
    split:{rail:32,eastbound:90,ttc:8,car:43,ride:10},
    // An 11-car 7 train holds about 1,400 standing; after games the MTA adds extra trains that
    // are not in the timetable, so the seats per departure are set high (an estimate).
    cases:[{people:.85,release:30,goSeats:1600},{people:1,release:15,goSeats:1300}],
    road:{carRelease:80,carOccupancy:2.4,ridePickups:25,rideOccupancy:1.8,rideWait:10},
    train:'subway',railDirection:'west', // Manhattan-bound 7 trains are direction 1 ('west') in the MTA data
    railEstimate:{every:6,until:25*60},
    places:{
      field:{word:'placeField',at:[-73.8458,40.7571]},
      willets:{word:'placeWillets',at:[-73.8456,40.7546],walk:[[-73.8458,40.7571],[-73.8466,40.7560],[-73.8456,40.7546]]},
      meet:{word:'placeMeet',at:[-73.8441,40.7602],walk:[[-73.8458,40.7571],[-73.8452,40.7588],[-73.8441,40.7602]]},
      lot:{word:'placeLot',at:[-73.8492,40.7584],walk:[[-73.8458,40.7571],[-73.8476,40.7579],[-73.8492,40.7584]]},
      // The LIRR platform, south of the 7 across the boardwalk (40°45′09″N 73°50′37″W).
      lirr:{word:'placeLirr',at:[-73.8437,40.7525],walk:[[-73.8458,40.7571],[-73.8466,40.7560],[-73.8456,40.7546],[-73.8437,40.7525]]},
      union:{word:'placeUnion',at:[-73.9772,40.7527]}, // Grand Central, the preset destination
    },
    railNames:[['Long Island|LIRR','modeLirr']], // the operator, shown as "LIRR" in the page's language
    defaultModes:['subway','lirr','rideshare'], // Grand Central is 12 km: no walking
    modes:{
      // The 7 from Mets–Willets Point to Grand Central–42 St: about 30 min local, less on the
      // post-game express.
      subway:{kind:'train',name:'modeSubway7',board:'willets',legMode:'SUBWAY|METRO',link:'mta',walk:6,ride:[28,36],roads:[]},
      // LIRR Port Washington Branch: Woodside, then Grand Central Madison (some trains go to
      // Penn Station instead), about 20 min. Every 30 min, with extra trains after games: one
      // every 15 min is assumed. An 8-car train holds about 1,000 people. Runs all night.
      lirr:{kind:'rail',name:'modeLirr',board:'lirr',legMode:'RAIL',link:'lirr',walk:9,ride:[19,26],
        every:15,seats:1000,share:1,roads:[]},
      rideshare:{kind:'rideshare',name:'modeRideshare',board:'meet',walk:9,ride:[25,45],roads:[]},
      drive:{kind:'drive',name:'modeDrive',board:'lot',walk:7,ride:[25,45],roads:[]},
    },
    notices:[],
    // MTA subway alerts (GTFS-realtime as JSON, free, no key) for the 7, at the evening's time.
    // stop: Mets–Willets Point; a suspension there closes the subway option.
    liveAlerts:{kind:'mta',source:'MTA',routes:{'7':'subway','7X':'subway'},stop:'702',
      url:'https://api-endpoint.mta.info/Dataservice/mtagtfsfeeds/camsys%2Fsubway-alerts.json'},
    links:{
      mta:'https://new.mta.info/alerts',
      lirr:'https://new.mta.info/agency/long-island-rail-road',
      venue:'https://www.mlb.com/mets/ballpark/transportation',
    },
    linkWords:{mta:'checkMta',lirr:'checkLirr',venue:'checkVenue'},
    search:{box:'-74.30,40.45,-73.65,41.00',lat:40.75,lon:-73.98},
    traffic:{meet:'citi-meet',lot:'citi-lot'},
    map:null,mapFile:'trip-map-newyork.js?v=map-1',
    mapLabels:['Roosevelt Avenue','Seaver Way','Shea Road','Grand Central Parkway','Northern Boulevard','Van Wyck Expressway'],
    events:null,
    roadData:false, // the data window has no New York road closures
    words:{
      placeField:['Citi Field','花旗球场','Citi Field','Citi Field','«Сити-Филд»','ملعب سيتي فيلد'],
      placeUnion:['Grand Central','中央车站','Grand Central','Grand Central','Гранд-Сентрал','غراند سنترال'],
      placeWillets:['Mets–Willets Point station','Mets–Willets Point 站','Station Mets–Willets Point','Estación Mets–Willets Point','Станция Mets–Willets Point','محطة Mets–Willets Point'],
      placeMeet:['Rideshare area, Shea Rd at Boat Basin Pl','网约车区（Shea Rd 与 Boat Basin Pl 路口）','Zone VTC, Shea Rd et Boat Basin Pl','Zona de VTC, Shea Rd con Boat Basin Pl','Зона такси, Shea Rd и Boat Basin Pl','منطقة سيارات التطبيق، Shea Rd عند Boat Basin Pl'],
      placeLot:['Citi Field parking lots','花旗球场停车场','Parkings de Citi Field','Estacionamientos de Citi Field','Парковки «Сити-Филд»','مواقف سيتي فيلد'],
      placeLirr:['Mets–Willets Point LIRR station','Mets–Willets Point 长岛铁路站','Gare LIRR Mets–Willets Point','Estación del LIRR Mets–Willets Point','Станция LIRR Mets–Willets Point','محطة LIRR Mets–Willets Point'],
      modeLirr:['LIRR train','长岛铁路（LIRR）','Train LIRR','Tren LIRR','Поезд LIRR','قطار LIRR'],
      streetcarTimes:['LIRR frequency is a typical value (extra trains after games)','长岛铁路班次为一般情况估计（按赛后加车计）','Fréquence LIRR : valeur habituelle (trains supplémentaires après les matchs)','Frecuencia del LIRR: valor habitual (trenes extra tras los partidos)','Частота LIRR: обычное значение (дополнительные поезда после матчей)','تواتر LIRR قيمة معتادة (قطارات إضافية بعد المباريات)'],
      modeSubway7:['Subway 7 train','地铁 7 号线','Métro ligne 7','Metro línea 7','Метро, линия 7','المترو الخط 7'],
      crowdFull:['Full ballpark (about 42,000)','满场（约 4.2 万人）','Stade plein (environ 42 000)','Estadio lleno (unas 42 000)','Полный стадион (около 42 000)','ملعب ممتلئ (نحو 42٬000)'],
      crowdHalf:['About half full (21,000)','大约一半（2.1 万人）','À moitié plein (21 000)','Medio lleno (21 000)','Наполовину (21 000)','نصف ممتلئ تقريبًا (21٬000)'],
      crowdSmall:['Small crowd (9,000)','人不多（9 千人）','Petite foule (9 000)','Poco público (9 000)','Немного людей (9 000)','حضور قليل (9٬000)'],
      loading:['Checking the subway, the LIRR and the weather…','正在查看地铁、长岛铁路和天气…','Vérification du métro, du LIRR et de la météo…','Consultando el metro, el LIRR y el tiempo…','Проверяем метро, LIRR и погоду…','جارٍ التحقق من المترو وLIRR والطقس…'],
      fieldToPlaceholder:['Address or place in New York','纽约的地址或地点','Adresse ou lieu à New York','Dirección o lugar en Nueva York','Адрес или место в Нью-Йорке','عنوان أو مكان في نيويورك'],
      noMatches:['No matching place in the New York area','纽约地区没有找到这个地点','Aucun lieu correspondant dans la région de New York','Ningún lugar coincide en la zona de Nueva York','В районе Нью-Йорка такого места нет','لا يوجد مكان مطابق في منطقة نيويورك'],
      routeFailed:['The route service is not answering. Showing the trip to Grand Central on the 7 train timetable.','路线服务暂时没有响应，先按 7 号线时刻表显示去中央车站的走法。','Le service d’itinéraires ne répond pas. Voici le trajet vers Grand Central selon l’horaire de la ligne 7.','El servicio de rutas no responde. Se muestra el viaje a Grand Central con el horario de la línea 7.','Сервис маршрутов не отвечает. Показываем путь до Гранд-Сентрал по расписанию линии 7.','خدمة الطرق لا تستجيب. نعرض الرحلة إلى غراند سنترال وفق جدول الخط 7.'],
      routeFailedPlace:['Could not get real routes to that address right now. Showing the trip to Grand Central instead; try again in a moment.','暂时查不到去这个地址的真实路线，先显示去中央车站的走法，请稍后再试。','Impossible d’obtenir les itinéraires vers cette adresse pour l’instant. Voici le trajet vers Grand Central ; réessayez dans un instant.','No se pudieron obtener rutas a esa dirección ahora. Se muestra el viaje a Grand Central; inténtalo en un momento.','Сейчас не удалось получить маршруты до этого адреса. Показываем путь до Гранд-Сентрал; попробуйте чуть позже.','تعذّر الحصول على طرق إلى هذا العنوان الآن. نعرض الرحلة إلى غراند سنترال؛ حاول بعد قليل.'],
      rideTo:['{mode}: {from}–{to} min to Grand Central','{mode}：{from}–{to} 分钟到中央车站','{mode} : {from} à {to} min jusqu’à Grand Central','{mode}: {from}–{to} min hasta Grand Central','{mode}: {from}–{to} мин до Гранд-Сентрал','{mode}: من {from} إلى {to} د إلى غراند سنترال'],
      nothingFits:['No way to Grand Central fits this time. Try an earlier end time or check with the venue.','这个时间找不到合适的方式去中央车站。请换个时间，或向场馆确认。','Aucun trajet vers Grand Central ne convient à cette heure. Essayez une heure plus tôt ou renseignez-vous auprès du stade.','Ninguna opción llega a Grand Central a esta hora. Prueba una hora más temprana o consulta con el estadio.','В это время до Гранд-Сентрал не добраться. Попробуйте более раннее время или уточните на стадионе.','لا توجد طريقة مناسبة إلى غراند سنترال في هذا الوقت. جرّب وقتًا أبكر أو استفسر من الملعب.'],
      sourceTransit:['Routes and timetables: Transitous (MTA open data)','路线和时刻表：Transitous（MTA 开放数据）','Itinéraires et horaires : Transitous (données ouvertes MTA)','Rutas y horarios: Transitous (datos abiertos de la MTA)','Маршруты и расписание: Transitous (открытые данные MTA)','الطرق والجداول: Transitous (بيانات MTA المفتوحة)'],
      mapNote:['Dotted line: the walk from the ballpark to where you get on. Streets: © OpenStreetMap contributors.','虚线是从球场走到上车点的路线。街道数据：© OpenStreetMap 贡献者。','Pointillés : le trajet à pied du stade jusqu’au point de montée. Rues : © contributeurs OpenStreetMap.','Línea de puntos: el camino a pie del estadio hasta donde subes. Calles: © colaboradores de OpenStreetMap.','Пунктир: путь пешком от стадиона до места посадки. Улицы: © участники OpenStreetMap.','الخط المنقّط: طريق السير من الملعب إلى نقطة الركوب. الشوارع: © مساهمو OpenStreetMap.'],
      meetNote:['Citi Field’s signed rideshare area, under the highway past Shea Road. Use licensed (TLC) cars only.','花旗球场官方标示的网约车区，过 Shea Road 后在高架桥下；只坐有 TLC 牌照的车。','La zone VTC balisée de Citi Field, sous l’autoroute après Shea Road. Uniquement des véhicules agréés TLC.','La zona de VTC señalizada de Citi Field, bajo la autopista pasando Shea Road. Solo vehículos con licencia TLC.','Обозначенная зона такси «Сити-Филд», под эстакадой за Shea Road. Только машины с лицензией TLC.','منطقة سيارات التطبيق المعلَّمة في سيتي فيلد، تحت الطريق السريع بعد Shea Road. استخدم السيارات المرخّصة (TLC) فقط.'],
      checkVenue:['Getting to Citi Field','花旗球场交通指南','Se rendre à Citi Field','Cómo llegar a Citi Field','Как добраться до «Сити-Филд»','الوصول إلى سيتي فيلد'],
      checkLirr:['LIRR service','长岛铁路运营信息','Service LIRR','Servicio del LIRR','Работа LIRR','خدمة LIRR'],
      checkMta:['MTA service alerts','MTA 运营公告','Alertes MTA','Avisos de la MTA','Оповещения MTA','تنبيهات MTA'],
    },
  };

  // Stade de France, the Coliseum, Kai Tak and the National Stadium (trip-venues-world.js).
  const world=node?require('./trip-venues-world.js'):CityTripWorldVenues;
  // The Bird's Nest and Shanghai Stadium (trip-venues-china.js): routes and traffic from AMap.
  const china=node?require('./trip-venues-china.js'):CityTripChinaVenues;
  // A second venue in each city (trip-venues-more.js), ?venue=<city>-<name>.
  const more=node?require('./trip-venues-more.js'):CityTripMoreVenues;
  const first={toronto,london:wembley,newyork:citi,paris:world.paris,losangeles:world.losangeles,hongkong:world.hongkong,tokyo:world.tokyo,
    beijing:china.beijing,shanghai:china.shanghai};
  const routes={...first};
  for(const route of Object.values(more))routes[route.venue]=route;
  const ids=Object.keys(routes);
  // The cities in order, each with its venues (the first one first), for the page's grouped list.
  const cities=Object.keys(first);
  const venuesIn=city=>ids.filter(id=>routes[id].city===city);
  const cityNames={
    toronto:['Toronto','多伦多','Toronto','Toronto','Торонто','تورونتو'],
    london:['London','伦敦','Londres','Londres','Лондон','لندن'],
    newyork:['New York','纽约','New York','Nueva York','Нью-Йорк','نيويورك'],
    paris:['Paris','巴黎','Paris','París','Париж','باريس'],
    losangeles:['Los Angeles','洛杉矶','Los Angeles','Los Ángeles','Лос-Анджелес','لوس أنجلوس'],
    hongkong:['Hong Kong','香港','Hong Kong','Hong Kong','Гонконг','هونغ كونغ'],
    tokyo:['Tokyo','东京','Tokyo','Tokio','Токио','طوكيو'],
    beijing:['Beijing','北京','Pékin','Pekín','Пекин','بكين'],
    shanghai:['Shanghai','上海','Shanghai','Shanghái','Шанхай','شنغهاي'],
  };
  const cityName=(city,language)=>cityNames[city]?.[Math.max(0,['en','zh','fr','es','ru','ar'].indexOf(language))]??city;
  const get=id=>routes[id]||toronto;
  return {routes,ids,cities,venuesIn,cityName,get};
})();
if(typeof module!=='undefined')module.exports=CityTripVenues;

'use strict';

// A second venue in each of the nine cities, in the same shape as trip-venues.js (picked with
// ?venue=<city>-<name>): Scotiabank Arena (Toronto), The O2 (London), Yankee Stadium (New
// York), Parc des Princes (Paris), Crypto.com Arena (Los Angeles), Hong Kong Coliseum, Tokyo
// Dome, Wukesong Arena (Beijing) and Mercedes-Benz Arena (Shanghai).
// The Future events data window belongs to each city's first venue (its weather is the city's,
// its timetable is another station's), so these venues read only the weather from it
// (windowRail:false) and run their trains on typical frequencies, marked as estimates. Real
// routes come from Transitous (or AMap in Beijing and Shanghai) as for the other venues.
// Numbers are typical values from the venues' and operators' own pages, not timetables, and the
// splits between ways of travelling are estimates: none of these venues publishes one.
// Sources:
//  - Scotiabank Arena: scotiabankarena.com "Getting here" (Union Station through the PATH;
//    TTC Line 1 at Union, King nearby); capacity about 19,800 for concerts.
//  - The O2: theo2.co.uk "Getting here" (North Greenwich, Jubilee line, next to the venue;
//    Uber Boat by Thames Clippers from North Greenwich Pier); capacity 20,000.
//  - Yankee Stadium: mlb.com/yankees/ballpark/directions (4, B and D at 161 St–Yankee Stadium;
//    Metro-North Hudson Line at Yankees–E 153 St, extra trains on game days); 46,500 seats.
//  - Parc des Princes: psg.fr "Accès au Parc des Princes" (Métro 9 Porte de Saint-Cloud,
//    Métro 10 Porte d'Auteuil/Boulogne); 48,000 seats.
//  - Crypto.com Arena: metro.net "Go Metro to Crypto.com Arena" (A and E Lines at Pico, B and D
//    at 7th St/Metro Center); about 20,000 for concerts.
//  - Hong Kong Coliseum: lcsd.gov.hk (next to Hung Hom station, East Rail and Tuen Ma lines);
//    12,500 seats.
//  - Tokyo Dome: tokyo-dome.co.jp access (JR Suidobashi, Tokyo Metro Korakuen, Toei Suidobashi
//    and Kasuga); about 46,000 for baseball, more for concerts.
//  - Wukesong Arena (Cadillac Arena): Beijing Subway Line 1, Wukesong station; about 18,000.
//  - Mercedes-Benz Arena: Shanghai Metro Line 8, China Art Museum station; Line 13 at Expo
//    Avenue; about 18,000.
// Positions: OpenStreetMap; stations to within about 50 m.
const CityTripMoreVenues=(()=>{
  const node=typeof module!=='undefined';
  const world=node?require('./trip-venues-world.js'):CityTripWorldVenues;
  const common=world.common;
  const API='https://citybranch.onrender.com/api/';
  const arena=['arena','场馆','salle','pabellón','арены','الصالة'];
  const taxi=['Taxi or ride-hail','出租车或网约车','Taxi ou VTC','Taxi o VTC','Такси','سيارة أجرة أو عبر تطبيق'];

  // Scotiabank Arena → Bloor–Yonge. ----------------------------------------------------------
  const sbCrowds={full:19800,half:10000,small:5000};
  const toronto={
    id:'scotiabank-bloor',
    venue:'toronto-scotiabank',
    zone:'America/Toronto',
    city:'toronto',
    venueName:'Scotiabank Arena',
    crowds:sbCrowds,
    // Most people come downtown by subway or GO; Union is the station next door.
    split:{rail:45,eastbound:60,ttc:20,car:15,ride:10},
    // A 6-car TR train on Line 1: about 1,100–1,300 people when packed.
    cases:[{people:.85,release:20,goSeats:1300},{people:1,release:10,goSeats:1100}],
    road:{carRelease:30,carOccupancy:2.2,ridePickups:15,rideOccupancy:1.8,rideWait:10},
    train:'line1',railDirection:'east',windowRail:false,
    // Line 1 after events: about every 3 minutes until about 1:30 (estimates).
    railEstimate:{every:3,until:25*60+30},
    places:{
      field:{word:'placeField',at:[-79.3791,43.6435]},
      // Through the PATH from the arena to the Union subway platform.
      unionStn:{word:'placeUnionStn',at:[-79.3806,43.6455],walk:[[-79.3791,43.6435],[-79.3797,43.6446],[-79.3806,43.6455]]},
      king:{word:'placeKing',at:[-79.3778,43.6490],walk:[[-79.3791,43.6435],[-79.3798,43.6455],[-79.3786,43.6475],[-79.3778,43.6490]]},
      meet:{word:'placeMeet',at:[-79.3822,43.6427],walk:[[-79.3791,43.6435],[-79.3808,43.6431],[-79.3822,43.6427]]},
      lot:{word:'placeLot',at:[-79.3768,43.6428],walk:[[-79.3791,43.6435],[-79.3768,43.6428]]},
      union:{word:'placeUnion',at:[-79.3857,43.6709]}, // Bloor–Yonge, the preset destination
    },
    railNames:[['^1$|Line 1','modeLine1']],
    defaultModes:['line1','king','walk','rideshare'],
    modes:{
      // Line 1 north from Union by the Yonge side: six stops, about 11 min.
      line1:{kind:'train',name:'modeLine1',board:'unionStn',legMode:'SUBWAY|METRO',link:'ttc',walk:6,ride:[11,14],roads:[]},
      // Line 1 from King, one stop up the line, where the platform is less crowded. Estimates.
      king:{kind:'rail',name:'modeKing',board:'king',legMode:'SUBWAY|METRO',link:'ttc',walk:10,ride:[9,12],
        every:3,seats:500,share:1,last:25*60+30,roads:[]},
      walk:{kind:'walk',name:'modeWalk',board:'field',minutes:[40,48],roads:[]},
      rideshare:{kind:'rideshare',name:'modeRideshare',board:'meet',walk:6,ride:[12,20],roads:[]},
      drive:{kind:'drive',name:'modeDrive',board:'lot',walk:5,ride:[12,20],roads:[]},
    },
    notices:[],
    liveAlerts:null,
    links:{
      ttc:'https://www.ttc.ca/service-advisories',
      venue:'https://www.scotiabankarena.com/',
    },
    linkWords:{ttc:'checkTtc',venue:'checkVenue'},
    search:{box:'-79.95,43.40,-78.90,44.10',lat:43.65,lon:-79.38},
    traffic:{meet:'scotiabank-meet',lot:'scotiabank-lot'},
    map:null,mapFile:'trip-map-toronto-scotiabank.js?v=map-1',
    mapLabels:['Bremner Boulevard','York Street','Bay Street','Lake Shore Boulevard West','Front Street West','Gardiner Expressway'],
    events:null,
    roadData:false,
    words:{
      ...common({cityIn:['in Toronto','多伦多','à Toronto','en Toronto','в Торонто','في تورونتو'],
        area:['in the Toronto area','多伦多地区','dans la région de Toronto','en la zona de Toronto','в районе Торонто','في منطقة تورونتو'],
        dest:['Bloor–Yonge','Bloor–Yonge 站','Bloor–Yonge','Bloor–Yonge','Блур — Йонг','بلور–يونغ'],
        line:['Line 1','1 号线','de la ligne 1','de la línea 1','линия 1','الخط 1'],
        data:['TTC and GO','TTC 和 GO ','TTC et GO','TTC y GO','TTC и GO','TTC وGO'],
        crowds:sbCrowds,venue:arena}),
      crowdFull:['Full arena (about 19,800)','满场（约 1.98 万人）','Salle pleine (environ 19 800)','Pabellón lleno (unas 19 800)','Полная арена (около 19 800)','صالة ممتلئة (نحو 19٬800)'],
      placeField:['Scotiabank Arena','丰业银行体育馆','Scotiabank Arena','Scotiabank Arena','«Скотиабанк-арена»','سكوتيابنك أرينا'],
      placeUnion:['Bloor–Yonge','Bloor–Yonge 站','Bloor–Yonge','Bloor–Yonge','Блур — Йонг','بلور–يونغ'],
      placeUnionStn:['Union station (Line 1), through the PATH','Union 站（1 号线），经 PATH 地下通道','Station Union (ligne 1), par le PATH','Estación Union (línea 1), por el PATH','Станция Юнион (линия 1), через PATH','محطة يونيون (الخط 1) عبر ممر PATH'],
      placeKing:['King station (Line 1)','King 站（1 号线）','Station King (ligne 1)','Estación King (línea 1)','Станция Кинг (линия 1)','محطة كينغ (الخط 1)'],
      placeMeet:['Ride-hail pickup on Bremner Boulevard, west of the arena','场馆西侧 Bremner Boulevard 网约车上车点','Prise en charge VTC sur Bremner Boulevard, à l’ouest de la salle','Recogida de VTC en Bremner Boulevard, al oeste del pabellón','Посадка в такси на Бремнер-бульвар, к западу от арены','نقطة ركوب سيارات التطبيق في Bremner Boulevard غرب الصالة'],
      placeLot:['Car parks south of the arena','场馆南侧停车场','Parkings au sud de la salle','Aparcamientos al sur del pabellón','Парковки к югу от арены','المواقف جنوب الصالة'],
      modeLine1:['Subway Line 1','地铁 1 号线','Métro ligne 1','Metro línea 1','Метро, линия 1','المترو الخط 1'],
      modeKing:['Line 1 from King','1 号线（King 站上车）','Ligne 1 depuis King','Línea 1 desde King','Линия 1 от станции Кинг','الخط 1 من كينغ'],
      modeRideshare:taxi,
      loading:['Checking the subway and the weather…','正在查看地铁和天气…','Vérification du métro et de la météo…','Consultando el metro y el tiempo…','Проверяем метро и погоду…','جارٍ التحقق من المترو والطقس…'],
      streetcarTimes:['Line 1 frequency and last trains after the event are typical values','散场后 1 号线的班次和末班时间为一般情况估计','Fréquence de la ligne 1 après l’événement et derniers trains : valeurs habituelles','Frecuencia de la línea 1 tras el evento y últimos trenes: valores habituales','Частота линии 1 после события и последние поезда: обычные значения','تواتر الخط 1 بعد الحدث وآخر رحلاته قيم معتادة'],
      meetNote:['Bremner Boulevard is busy after events; walking a block west before booking saves time.','散场后 Bremner Boulevard 很堵，先往西走一个街区再叫车会快些。','Bremner Boulevard est saturé après l’événement : marchez un pâté de maisons vers l’ouest avant de réserver.','Bremner Boulevard se satura tras el evento: camina una cuadra al oeste antes de pedir el coche.','После события Бремнер-бульвар забит: пройдите квартал на запад, прежде чем заказывать машину.','يزدحم Bremner Boulevard بعد الحدث: امشِ مربعًا سكنيًا غربًا قبل الطلب.'],
      checkVenue:['Getting to Scotiabank Arena','丰业银行体育馆交通指南','Venir à la Scotiabank Arena','Cómo llegar al Scotiabank Arena','Как добраться до «Скотиабанк-арены»','الوصول إلى سكوتيابنك أرينا'],
    },
  };

  // The O2 → London Bridge. --------------------------------------------------------------------
  const o2Crowds={full:20000,half:10000,small:5000};
  const london={
    id:'o2-londonbridge',
    venue:'london-o2',
    zone:'Europe/London',
    city:'london',
    venueName:'The O2',
    crowds:o2Crowds,
    // Nearly everyone leaves by the Jubilee line; the boat and buses take some; parking is small.
    split:{rail:75,eastbound:85,ttc:10,car:6,ride:4},
    // A 7-car Jubilee train: about 1,000–1,100 people boarding here when packed.
    cases:[{people:.85,release:25,goSeats:1100},{people:1,release:12,goSeats:1000}],
    road:{carRelease:30,carOccupancy:2.5,ridePickups:15,rideOccupancy:2,rideWait:12},
    train:'tube',railDirection:'east',windowRail:false,
    // Jubilee after O2 events: about every 2–3 minutes towards central London (estimates).
    railEstimate:{every:3,until:24*60+30},
    places:{
      field:{word:'placeField',at:[0.0032,51.5030]},
      ngw:{word:'placeNgw',at:[0.0040,51.5004],walk:[[0.0032,51.5030],[0.0038,51.5016],[0.0040,51.5004]]},
      pier:{word:'placePier',at:[0.0058,51.5003],walk:[[0.0032,51.5030],[0.0050,51.5015],[0.0058,51.5003]]},
      meet:{word:'placeMeet',at:[0.0018,51.5000],walk:[[0.0032,51.5030],[0.0028,51.5012],[0.0018,51.5000]]},
      lot:{word:'placeLot',at:[0.0060,51.5035],walk:[[0.0032,51.5030],[0.0060,51.5035]]},
      union:{word:'placeUnion',at:[-0.0864,51.5050]}, // London Bridge, the preset destination
    },
    railNames:[['Uber Boat|Thames Clippers|RB\\d','modeBoat']],
    defaultModes:['tube','boat','rideshare'], // London Bridge is 9 km: no walking
    modes:{
      // Jubilee west: Canary Wharf, Canada Water, Bermondsey, London Bridge, about 9 min.
      tube:{kind:'train',name:'modeJubilee',board:'ngw',legMode:'SUBWAY|METRO',link:'tfl',walk:6,ride:[9,12],roads:[]},
      // Uber Boat RB1 from North Greenwich Pier to London Bridge City, about 30 min. After O2
      // events about every 20 min, a boat holds about 150–220 (estimates).
      boat:{kind:'rail',name:'modeBoat',board:'pier',legMode:'FERRY',link:'boat',walk:6,ride:[28,35],
        every:20,seats:200,share:1,last:23*60+30,roads:[]},
      rideshare:{kind:'rideshare',name:'modeRideshare',board:'meet',walk:7,ride:[20,35],roads:[]},
      drive:{kind:'drive',name:'modeDrive',board:'lot',walk:6,ride:[20,35],roads:[]},
    },
    notices:[],
    liveAlerts:{kind:'tfl',source:'TfL',lines:{
      jubilee:{mode:'tube',at:'north greenwich',stations:['stratford','west ham','canning town','north greenwich','canary wharf','canada water',
        'bermondsey','london bridge','southwark','waterloo','westminster','green park','bond street','baker street','st johns wood','swiss cottage',
        'finchley road','west hampstead','kilburn','willesden green','dollis hill','neasden','wembley park','kingsbury','queensbury','canons park','stanmore']},
    }},
    links:{
      tfl:'https://tfl.gov.uk/tube-dlr-overground/status/',
      boat:'https://www.thamesclippers.com/',
      venue:'https://www.theo2.co.uk/visit-us/getting-here',
    },
    linkWords:{tfl:'checkTfl',boat:'checkBoat',venue:'checkVenue'},
    search:{box:'-0.56,51.25,0.32,51.72',lat:51.51,lon:-0.12},
    traffic:{meet:'o2-meet',lot:'o2-lot'},
    map:null,mapFile:'trip-map-london-o2.js?v=map-1',
    mapLabels:['Millennium Way','Tunnel Avenue','Blackwall Tunnel Southern Approach','Ordnance Crescent'],
    events:null,
    roadData:false,
    words:{
      ...common({cityIn:['in London','伦敦','à Londres','en Londres','в Лондоне','في لندن'],
        area:['in the London area','伦敦地区','dans la région de Londres','en la zona de Londres','в районе Лондона','في منطقة لندن'],
        dest:['London Bridge','伦敦桥站','London Bridge','London Bridge','Лондон-Бридж','لندن بريدج'],
        line:['Jubilee line','Jubilee 线','de la ligne Jubilee','de la línea Jubilee','линия Jubilee','خط Jubilee'],
        data:['TfL','TfL ','TfL','TfL','TfL','TfL'],
        crowds:o2Crowds,venue:arena}),
      crowdFull:['Full arena (about 20,000)','满场（约 2 万人）','Salle pleine (environ 20 000)','Pabellón lleno (unas 20 000)','Полная арена (около 20 000)','صالة ممتلئة (نحو 20٬000)'],
      placeField:['The O2','O2 体育馆','The O2','The O2','«O2-арена»','ذا أو تو'],
      placeUnion:['London Bridge','伦敦桥站','London Bridge','London Bridge','Лондон-Бридж','لندن بريدج'],
      placeNgw:['North Greenwich station (Jubilee line)','北格林威治站（Jubilee 线）','Station North Greenwich (ligne Jubilee)','Estación North Greenwich (línea Jubilee)','Станция Норт-Гринвич (линия Jubilee)','محطة نورث غرينتش (خط Jubilee)'],
      placePier:['North Greenwich Pier (Uber Boat)','北格林威治码头（Uber Boat）','Embarcadère North Greenwich (Uber Boat)','Muelle North Greenwich (Uber Boat)','Причал Норт-Гринвич (Uber Boat)','رصيف نورث غرينتش (Uber Boat)'],
      placeMeet:['Taxi and ride-hail pickup by the bus station','公交总站旁出租车和网约车上车点','Taxis et VTC près de la gare routière','Taxis y VTC junto a la estación de autobuses','Такси у автовокзала','سيارات الأجرة قرب محطة الحافلات'],
      placeLot:['The O2 car parks','O2 体育馆停车场','Parkings de The O2','Aparcamientos de The O2','Парковки «O2»','مواقف ذا أو تو'],
      modeJubilee:['Tube (Jubilee line)','地铁（Jubilee 线）','Métro (ligne Jubilee)','Metro (línea Jubilee)','Метро (линия Jubilee)','المترو (خط Jubilee)'],
      modeBoat:['Uber Boat (river bus)','Uber Boat（泰晤士河船）','Uber Boat (navette fluviale)','Uber Boat (barco por el río)','Uber Boat (речной трамвай)','Uber Boat (حافلة نهرية)'],
      modeRideshare:taxi,
      loading:['Checking the Jubilee line and the weather…','正在查看 Jubilee 线和天气…','Vérification de la ligne Jubilee et de la météo…','Consultando la línea Jubilee y el tiempo…','Проверяем линию Jubilee и погоду…','جارٍ التحقق من خط Jubilee والطقس…'],
      streetcarTimes:['Jubilee frequency after the event, boats and last services are typical values','散场后 Jubilee 线班次、渡船和末班时间为一般情况估计','Fréquence Jubilee après l’événement, bateaux et derniers départs : valeurs habituelles','Frecuencia de la Jubilee tras el evento, barcos y últimos servicios: valores habituales','Частота Jubilee после события, катера и последние рейсы: обычные значения','تواتر خط Jubilee بعد الحدث والقوارب وآخر الرحلات قيم معتادة'],
      meetNote:['Roads on the peninsula are slow after events; book once you reach the pickup by the bus station.','散场后半岛上的道路很慢，走到公交总站旁的上车点再叫车。','Les routes de la péninsule sont lentes après l’événement : réservez une fois arrivé près de la gare routière.','Las calles de la península van lentas tras el evento: pide el coche al llegar junto a la estación de autobuses.','После события дороги на полуострове стоят: заказывайте машину, дойдя до автовокзала.','الطرق في شبه الجزيرة بطيئة بعد الحدث: اطلب السيارة بعد وصولك قرب محطة الحافلات.'],
      checkVenue:['Getting to The O2','O2 体育馆交通指南','Venir à The O2','Cómo llegar a The O2','Как добраться до «O2»','الوصول إلى ذا أو تو'],
      checkTfl:['TfL service status','TfL 运营状态','État du trafic TfL','Estado del servicio de TfL','Статус движения TfL','حالة خدمة TfL'],
      checkBoat:['Uber Boat timetable','Uber Boat 时刻表','Horaires Uber Boat','Horarios de Uber Boat','Расписание Uber Boat','جدول Uber Boat'],
    },
  };

  // Yankee Stadium → Grand Central. --------------------------------------------------------
  const ysCrowds={full:46500,half:23000,small:10000};
  const newyork={
    id:'yankee-grandcentral',
    venue:'newyork-yankee',
    zone:'America/New_York',
    city:'newyork',
    venueName:'Yankee Stadium',
    crowds:ysCrowds,
    // Most fans come by subway (4, B, D) or Metro-North; the rest drive or take a car.
    split:{rail:35,eastbound:85,ttc:30,car:20,ride:8},
    // A 10-car 4 train: about 1,500 people, already part full from the Bronx.
    cases:[{people:.85,release:30,goSeats:1300},{people:1,release:15,goSeats:1100}],
    road:{carRelease:45,carOccupancy:2.5,ridePickups:20,rideOccupancy:2,rideWait:12},
    train:'sub4',railDirection:'east',windowRail:false,
    // The 4 after games: about every 5 minutes, all night (estimates).
    railEstimate:{every:5,until:27*60},
    places:{
      field:{word:'placeField',at:[-73.9262,40.8296]},
      // The elevated 4 platform over River Avenue; the B and D under 161st Street.
      river:{word:'placeRiver',at:[-73.9258,40.8280],walk:[[-73.9262,40.8296],[-73.9259,40.8287],[-73.9258,40.8280]]},
      concourse:{word:'placeConcourse',at:[-73.9254,40.8277],walk:[[-73.9262,40.8296],[-73.9258,40.8285],[-73.9254,40.8277]]},
      mnr:{word:'placeMnr',at:[-73.9300,40.8254],walk:[[-73.9262,40.8296],[-73.9280,40.8280],[-73.9293,40.8265],[-73.9300,40.8254]]},
      meet:{word:'placeMeet',at:[-73.9290,40.8300],walk:[[-73.9262,40.8296],[-73.9290,40.8300]]},
      lot:{word:'placeLot',at:[-73.9282,40.8268],walk:[[-73.9262,40.8296],[-73.9275,40.8280],[-73.9282,40.8268]]},
      union:{word:'placeUnion',at:[-73.9772,40.7527]}, // Grand Central, the preset destination
    },
    railNames:[['Metro-North|Hudson','modeMnr']],
    defaultModes:['sub4','bd','mnr','rideshare'],
    modes:{
      // The 4 express to Grand Central–42 St: 125 St, 86 St, 59 St, about 18 min.
      sub4:{kind:'train',name:'modeSub4',board:'river',legMode:'SUBWAY|METRO',legRoute:'^4$',link:'mta',walk:5,ride:[17,22],roads:[]},
      // The D (and B on weekdays) to 42 St–Bryant Park, then the 7 or a walk: about 28 min.
      bd:{kind:'rail',name:'modeBd',board:'concourse',legMode:'SUBWAY|METRO',legRoute:'^[BD]$',link:'mta',walk:6,ride:[25,32],
        every:6,seats:1100,share:.6,last:null,roads:[]},
      // Metro-North Hudson Line from Yankees–E 153 St to Grand Central, about 15 min; extra
      // trains after games, about every 20 min (estimates).
      mnr:{kind:'rail',name:'modeMnr',board:'mnr',legMode:'RAIL|SUBURBAN|REGIONAL',link:'mnr',walk:8,ride:[15,18],
        every:20,seats:1200,share:.4,last:24*60+45,roads:[]},
      rideshare:{kind:'rideshare',name:'modeRideshare',board:'meet',walk:6,ride:[25,40],roads:[]},
      drive:{kind:'drive',name:'modeDrive',board:'lot',walk:8,ride:[25,40],roads:[]},
    },
    notices:[],
    // MTA subway alerts (public, no key): the 4 (stop 414) and the B and D (stop D11).
    liveAlerts:{kind:'mta',source:'MTA',routes:{'4':'sub4','B':'bd','D':'bd'},stop:'414',stops:['414','D11'],
      url:'https://api-endpoint.mta.info/Dataservice/mtagtfsfeeds/camsys%2Fsubway-alerts.json'},
    links:{
      mta:'https://new.mta.info/alerts',
      mnr:'https://new.mta.info/agency/metro-north-railroad',
      venue:'https://www.mlb.com/yankees/ballpark/directions',
    },
    linkWords:{mta:'checkMta',mnr:'checkMnr',venue:'checkVenue'},
    search:{box:'-74.30,40.45,-73.65,41.00',lat:40.75,lon:-73.98},
    traffic:{meet:'yankee-meet',lot:'yankee-lot'},
    map:null,mapFile:'trip-map-newyork-yankee.js?v=map-1',
    mapLabels:['East 161st Street','River Avenue','Jerome Avenue','Grand Concourse','Major Deegan Expressway','Macombs Dam Bridge'],
    events:null,
    roadData:false,
    words:{
      ...common({cityIn:['in New York','纽约','à New York','en Nueva York','в Нью-Йорке','في نيويورك'],
        area:['in the New York area','纽约地区','dans la région de New York','en la zona de Nueva York','в районе Нью-Йорка','في منطقة نيويورك'],
        dest:['Grand Central','中央车站','Grand Central','Grand Central','Гранд-Сентрал','غراند سنترال'],
        line:['4 train','4 号线','de la ligne 4','de la línea 4','линия 4','الخط 4'],
        data:['MTA','MTA ','MTA','la MTA','MTA','MTA'],
        crowds:ysCrowds}),
      placeField:['Yankee Stadium','洋基体育场','Yankee Stadium','Yankee Stadium','«Янки-стэдиум»','ملعب يانكي'],
      placeUnion:['Grand Central','中央车站','Grand Central','Grand Central','Гранд-Сентрал','غراند سنترال'],
      placeRiver:['161 St–Yankee Stadium (4), over River Avenue','161 St–Yankee Stadium 站（4 号线，River Avenue 高架）','161 St–Yankee Stadium (ligne 4), au-dessus de River Avenue','161 St–Yankee Stadium (línea 4), sobre River Avenue','161 St–Yankee Stadium (линия 4), над Ривер-авеню','محطة 161 St–Yankee Stadium (الخط 4) فوق River Avenue'],
      placeConcourse:['161 St–Yankee Stadium (B, D), under 161st Street','161 St–Yankee Stadium 站（B、D 线，161 街地下）','161 St–Yankee Stadium (B, D), sous la 161e Rue','161 St–Yankee Stadium (B, D), bajo la calle 161','161 St–Yankee Stadium (B, D), под 161-й улицей','محطة 161 St–Yankee Stadium (B وD) تحت الشارع 161'],
      placeMnr:['Yankees–E 153 St (Metro-North)','Yankees–E 153 St 站（大都会北方铁路）','Yankees–E 153 St (Metro-North)','Yankees–E 153 St (Metro-North)','Yankees–E 153 St (Metro-North)','محطة Yankees–E 153 St (Metro-North)'],
      placeMeet:['Taxi and ride-hail pickup west of the stadium, by Macombs Dam Park','球场西侧 Macombs Dam 公园旁的出租车和网约车上车点','Taxis et VTC à l’ouest du stade, près de Macombs Dam Park','Taxis y VTC al oeste del estadio, junto a Macombs Dam Park','Такси к западу от стадиона, у парка Макомбс-Дэм','سيارات الأجرة غرب الملعب قرب Macombs Dam Park'],
      placeLot:['Stadium garages south of the ballpark','球场南侧停车楼','Parkings du stade, au sud','Garajes del estadio, al sur','Гаражи стадиона к югу','مرائب الملعب جنوبًا'],
      modeSub4:['Subway 4 (express)','地铁 4 号线（快车）','Métro ligne 4 (express)','Metro línea 4 (exprés)','Метро, линия 4 (экспресс)','المترو الخط 4 (سريع)'],
      modeBd:['Subway B or D','地铁 B 或 D 线','Métro B ou D','Metro B o D','Метро B или D','المترو B أو D'],
      modeMnr:['Metro-North (Hudson Line)','大都会北方铁路（Hudson 线）','Metro-North (ligne Hudson)','Metro-North (línea Hudson)','Metro-North (линия Гудзон)','Metro-North (خط هدسون)'],
      modeRideshare:taxi,
      loading:['Checking the subway, Metro-North and the weather…','正在查看地铁、大都会北方铁路和天气…','Vérification du métro, de Metro-North et de la météo…','Consultando el metro, Metro-North y el tiempo…','Проверяем метро, Metro-North и погоду…','جارٍ التحقق من المترو وMetro-North والطقس…'],
      streetcarTimes:['Subway and Metro-North frequencies after the game and their last trains are typical values','赛后地铁和大都会北方铁路的班次、末班时间为一般情况估计','Fréquences du métro et de Metro-North après le match et derniers trains : valeurs habituelles','Frecuencias del metro y Metro-North tras el partido y últimos trenes: valores habituales','Частота метро и Metro-North после игры и последние поезда: обычные значения','تواتر المترو وMetro-North بعد المباراة وآخر رحلاتهما قيم معتادة'],
      meetNote:['Streets next to the stadium are jammed after games; walking west towards Jerome Avenue before booking saves time. Use licensed (TLC) cars only.','赛后球场周边街道很堵，往西走到 Jerome Avenue 附近再叫车会快些；只坐有 TLC 牌照的车。','Les rues voisines sont bouchées après le match : marchez vers Jerome Avenue avant de réserver. Uniquement des véhicules agréés TLC.','Las calles cercanas se atascan tras el partido: camina hacia Jerome Avenue antes de pedir el coche. Solo vehículos con licencia TLC.','После игры улицы рядом забиты: дойдите до Джером-авеню, прежде чем заказывать. Только машины с лицензией TLC.','تزدحم الشوارع المجاورة بعد المباراة: امشِ غربًا نحو Jerome Avenue قبل الطلب. استخدم السيارات المرخّصة (TLC) فقط.'],
      checkVenue:['Getting to Yankee Stadium','洋基体育场交通指南','Se rendre au Yankee Stadium','Cómo llegar al Yankee Stadium','Как добраться до «Янки-стэдиум»','الوصول إلى ملعب يانكي'],
      checkMta:['MTA service alerts','MTA 运营公告','Alertes MTA','Avisos de la MTA','Оповещения MTA','تنبيهات MTA'],
      checkMnr:['Metro-North service','大都会北方铁路运营信息','Service Metro-North','Servicio de Metro-North','Работа Metro-North','خدمة Metro-North'],
    },
  };

  // Parc des Princes → Châtelet. --------------------------------------------------------------
  const pdpCrowds={full:48000,half:24000,small:10000};
  const paris={
    id:'princes-chatelet',
    venue:'paris-princes',
    zone:'Europe/Paris',
    city:'paris',
    venueName:'Parc des Princes',
    crowds:pdpCrowds,
    // The Métro takes most; parking round the stadium is scarce.
    split:{rail:40,eastbound:90,ttc:35,car:8,ride:5},
    // A packed 5-car MF01 on line 9: about 600–700 people.
    cases:[{people:.85,release:30,goSeats:700},{people:1,release:15,goSeats:600}],
    road:{carRelease:40,carOccupancy:2.5,ridePickups:15,rideOccupancy:2,rideWait:12},
    train:'m9',railDirection:'east',windowRail:false,
    // Line 9 after matches: about every 3 minutes towards Paris (estimates).
    railEstimate:{every:3,until:25*60+15},
    noBusWithin:600,
    places:{
      field:{word:'placeField',at:[2.2530,48.8414]},
      stcloud:{word:'placeStCloud',at:[2.2567,48.8379],walk:[[2.2530,48.8414],[2.2548,48.8398],[2.2567,48.8379]]},
      molitor:{word:'placeMolitor',at:[2.2614,48.8448],walk:[[2.2530,48.8414],[2.2570,48.8430],[2.2614,48.8448]]},
      boulogne:{word:'placeBoulogne',at:[2.2389,48.8421],walk:[[2.2530,48.8414],[2.2460,48.8418],[2.2389,48.8421]]},
      meet:{word:'placeMeet',at:[2.2598,48.8395],walk:[[2.2530,48.8414],[2.2567,48.8390],[2.2598,48.8395]]},
      lot:{word:'placeLot',at:[2.2515,48.8432],walk:[[2.2530,48.8414],[2.2515,48.8432]]},
      union:{word:'placeUnion',at:[2.3470,48.8619]}, // Châtelet–Les Halles, the preset destination
    },
    railNames:[],
    defaultModes:['m9','molitor','m10','rideshare'],
    modes:{
      // Line 9 to Franklin D. Roosevelt, then line 1 to Châtelet: about 27 min.
      m9:{kind:'train',name:'modeM9',board:'stcloud',legMode:'SUBWAY|METRO',legRoute:'^9$',link:'idfm',walk:7,ride:[25,30],roads:[]},
      // Lines 9 and 10 at Michel-Ange–Molitor, 1 km north, away from the Porte de Saint-Cloud crowd.
      molitor:{kind:'rail',name:'modeMolitor',board:'molitor',legMode:'SUBWAY|METRO',legRoute:'^(9|10)$',link:'idfm',walk:13,ride:[23,28],
        every:4,seats:400,share:.6,last:25*60,roads:[]},
      // Line 10 from Boulogne–Jean Jaurès to Odéon, then line 4: about 35 min.
      m10:{kind:'rail',name:'modeM10',board:'boulogne',legMode:'SUBWAY|METRO',legRoute:'^10$',link:'idfm',walk:14,ride:[32,38],
        every:5,seats:550,share:.4,last:24*60+40,roads:[]},
      rideshare:{kind:'rideshare',name:'modeRideshare',board:'meet',walk:8,ride:[25,40],roads:[]},
      drive:{kind:'drive',name:'modeDrive',board:'lot',walk:6,ride:[25,40],roads:[]},
    },
    notices:[],
    liveAlerts:{kind:'idfm',source:'Île-de-France Mobilités',url:API+'alerts/idfm',
      lines:{'line:IDFM:C01379':'m9','line:IDFM:C01380':'m10'},
      at:{m9:/porte de saint-cloud|michel-ange|exelmans/i,m10:/boulogne|michel-ange|porte d.auteuil/i}},
    links:{
      idfm:'https://www.iledefrance-mobilites.fr/info-trafic',
      venue:'https://www.psg.fr/',
    },
    linkWords:{idfm:'checkIdfm',venue:'checkVenue'},
    search:{box:'1.45,48.12,3.56,49.24',lat:48.86,lon:2.35},
    traffic:{meet:'princes-meet',lot:'princes-lot'},
    map:null,mapFile:'trip-map-paris-princes.js?v=map-1',
    mapLabels:['Avenue de la Porte de Saint-Cloud','Boulevard Murat','Avenue de la Porte d\'Auteuil','Boulevard Périphérique Intérieur','Rue Molitor','Boulevard Jean Jaurès'],
    events:null,
    roadData:false,
    words:{
      ...common({cityIn:['in Paris','巴黎','à Paris','en París','в Париже','في باريس'],
        area:['in the Paris region','巴黎地区','en Île-de-France','en la región de París','в Парижском регионе','في منطقة باريس'],
        dest:['Châtelet','夏特雷站','Châtelet','Châtelet','Шатле','شاتليه'],
        line:['Métro 9','地铁 9 号线','du métro 9','del metro 9','метро, линия 9','المترو 9'],
        data:['Île-de-France Mobilités','法兰西岛大区交通局','Île-de-France Mobilités','Île-de-France Mobilités','Île-de-France Mobilités','Île-de-France Mobilités'],
        crowds:pdpCrowds}),
      placeField:['Parc des Princes','王子公园球场','Parc des Princes','Parque de los Príncipes','«Парк де Пренс»','حديقة الأمراء'],
      placeUnion:['Châtelet','夏特雷站','Châtelet','Châtelet','Шатле','شاتليه'],
      placeStCloud:['Porte de Saint-Cloud (Métro 9)','Porte de Saint-Cloud 站（地铁 9 号线）','Porte de Saint-Cloud (métro 9)','Porte de Saint-Cloud (metro 9)','Порт-де-Сен-Клу (метро 9)','بورت دو سان كلو (المترو 9)'],
      placeMolitor:['Michel-Ange–Molitor (Métro 9 and 10)','Michel-Ange–Molitor 站（地铁 9、10 号线）','Michel-Ange–Molitor (métro 9 et 10)','Michel-Ange–Molitor (metro 9 y 10)','Мишель-Анж — Молитор (метро 9 и 10)','ميشيل آنج–موليتور (المترو 9 و10)'],
      placeBoulogne:['Boulogne–Jean Jaurès (Métro 10)','Boulogne–Jean Jaurès 站（地铁 10 号线）','Boulogne–Jean Jaurès (métro 10)','Boulogne–Jean Jaurès (metro 10)','Булонь — Жан Жорес (метро 10)','بولون–جان جوريس (المترو 10)'],
      placeMeet:['Taxi or VTC pick-up at Place de la Porte de Saint-Cloud','Porte de Saint-Cloud 广场的出租车或网约车上车点','Prise en charge taxi ou VTC place de la Porte de Saint-Cloud','Recogida de taxi o VTC en la plaza de la Porte de Saint-Cloud','Посадка в такси на площади Порт-де-Сен-Клу','نقطة ركوب سيارات الأجرة في ساحة بورت دو سان كلو'],
      placeLot:['Car parks by the stadium','球场旁停车场','Parkings près du stade','Aparcamientos junto al estadio','Парковки у стадиона','المواقف قرب الملعب'],
      modeM9:['Métro line 9','地铁 9 号线','Métro ligne 9','Metro línea 9','Метро, линия 9','المترو الخط 9'],
      modeMolitor:['Métro 9 or 10 from Michel-Ange–Molitor','地铁 9 或 10 号线（Michel-Ange–Molitor 站上车）','Métro 9 ou 10 depuis Michel-Ange–Molitor','Metro 9 o 10 desde Michel-Ange–Molitor','Метро 9 или 10 от Мишель-Анж — Молитор','المترو 9 أو 10 من ميشيل آنج–موليتور'],
      modeM10:['Métro line 10','地铁 10 号线','Métro ligne 10','Metro línea 10','Метро, линия 10','المترو الخط 10'],
      modeRideshare:taxi,
      loading:['Checking the Métro and the weather…','正在查看地铁和天气…','Vérification du métro et de la météo…','Consultando el metro y el tiempo…','Проверяем метро и погоду…','جارٍ التحقق من المترو والطقس…'],
      streetcarTimes:['Métro frequencies after the match and last trains are typical values','赛后地铁班次和末班时间为一般情况估计','Fréquences du métro après le match et derniers trains : valeurs habituelles','Frecuencias del metro tras el partido y últimos trenes: valores habituales','Частота метро после матча и последние поезда: обычные значения','تواتر المترو بعد المباراة وآخر رحلاته قيم معتادة'],
      meetNote:['Streets round the stadium close after matches: meet your driver at Porte de Saint-Cloud or further away.','赛后球场周边道路封闭，请和司机约在 Porte de Saint-Cloud 或更远的地方。','Les rues autour du stade ferment après le match : retrouvez le chauffeur à la Porte de Saint-Cloud ou plus loin.','Las calles alrededor del estadio se cierran tras el partido: queda con el conductor en la Porte de Saint-Cloud o más lejos.','После матча улицы вокруг стадиона закрыты: встречайтесь с водителем у Порт-де-Сен-Клу или дальше.','تُغلق الشوارع حول الملعب بعد المباراة: قابل السائق عند بورت دو سان كلو أو أبعد.'],
      alertFrom:['Service change ({source}, in French)','运营调整（{source}，法文原文）','Changement de service ({source})','Cambio de servicio ({source}, en francés)','Изменение движения ({source}, на французском)','تغيير في الخدمة ({source}، بالفرنسية)'],
      checkVenue:['Getting to the Parc des Princes','王子公园球场交通指南','Venir au Parc des Princes','Cómo llegar al Parque de los Príncipes','Как добраться до «Парк де Пренс»','الوصول إلى حديقة الأمراء'],
      checkIdfm:['Île-de-France Mobilités traffic','法兰西岛交通运行信息','Info trafic Île-de-France Mobilités','Tráfico de Île-de-France Mobilités','Движение Île-de-France Mobilités','حركة Île-de-France Mobilités'],
    },
  };

  // Crypto.com Arena → Union Station. -------------------------------------------------------
  const ccaCrowds={full:20000,half:10000,small:5000};
  const losangeles={
    id:'arena-union',
    venue:'losangeles-arena',
    zone:'America/Los_Angeles',
    city:'losangeles',
    venueName:'Crypto.com Arena',
    crowds:ccaCrowds,
    // Most drive or take a car; the A and E Lines at Pico and the B and D at 7th St take the rest.
    split:{rail:14,eastbound:60,ttc:8,car:58,ride:12},
    // A 3-car light rail train: about 600–700 people when packed.
    cases:[{people:.85,release:25,goSeats:700},{people:1,release:12,goSeats:600}],
    road:{carRelease:60,carOccupancy:2.6,ridePickups:25,rideOccupancy:2,rideWait:12},
    train:'aline',railDirection:'east',windowRail:false,
    // The A Line through downtown: about every 10 minutes in the evening (estimates).
    railEstimate:{every:10,until:24*60+45},
    places:{
      field:{word:'placeField',at:[-118.2673,34.0430]},
      pico:{word:'placePico',at:[-118.2663,34.0407],walk:[[-118.2673,34.0430],[-118.2668,34.0418],[-118.2663,34.0407]]},
      seventh:{word:'placeSeventh',at:[-118.2590,34.0486],walk:[[-118.2673,34.0430],[-118.2650,34.0448],[-118.2620,34.0468],[-118.2590,34.0486]]},
      meet:{word:'placeMeet',at:[-118.2688,34.0452],walk:[[-118.2673,34.0430],[-118.2680,34.0442],[-118.2688,34.0452]]},
      lot:{word:'placeLot',at:[-118.2650,34.0425],walk:[[-118.2673,34.0430],[-118.2650,34.0425]]},
      union:{word:'placeUnion',at:[-118.2365,34.0560]}, // Union Station, the preset destination
    },
    railNames:[],
    defaultModes:['aline','bdline','rideshare'],
    modes:{
      // A Line north through the Regional Connector to Union Station: about 13 min.
      aline:{kind:'train',name:'modeALine',board:'pico',legMode:'SUBWAY|METRO|TRAM|RAIL',link:'metro',walk:5,ride:[12,15],roads:[]},
      // B or D Line from 7th St/Metro Center to Union Station: about 7 min. Every 10 min in the
      // evening, a 6-car train holds about 1,000 (estimates).
      bdline:{kind:'rail',name:'modeBdLine',board:'seventh',legMode:'SUBWAY|METRO',link:'metro',walk:13,ride:[7,10],
        every:10,seats:1000,share:1,last:24*60+30,roads:[]},
      rideshare:{kind:'rideshare',name:'modeRideshare',board:'meet',walk:6,ride:[10,20],roads:[]},
      drive:{kind:'drive',name:'modeDrive',board:'lot',walk:6,ride:[10,20],roads:[]},
    },
    notices:[],
    // LA Metro alerts through the Render API: the A Line (801) and the B and D Lines (802, 805);
    // stop 80122 is Pico on the A and E Lines.
    liveAlerts:{kind:'lametro',source:'LA Metro',url:API+'alerts/lametro',routes:{'801':'aline','802':'bdline','805':'bdline'},stop:'80122'},
    links:{
      metro:'https://alerts.metro.net/',
      venue:'https://www.cryptoarena.com/',
    },
    linkWords:{metro:'checkLaMetro',venue:'checkVenue'},
    search:{box:'-118.95,33.70,-117.65,34.35',lat:34.05,lon:-118.25},
    traffic:{meet:'cryptoarena-meet',lot:'cryptoarena-lot'},
    map:null,mapFile:'trip-map-losangeles-arena.js?v=map-1',
    mapLabels:['West 11th Street','West Olympic Boulevard','Harbor Freeway','West 12th Street','South Grand Avenue','Santa Monica Freeway'],
    events:null,
    roadData:false,
    words:{
      ...common({cityIn:['in Los Angeles','洛杉矶','à Los Angeles','en Los Ángeles','в Лос-Анджелесе','في لوس أنجلوس'],
        area:['in the Los Angeles area','洛杉矶地区','dans la région de Los Angeles','en la zona de Los Ángeles','в районе Лос-Анджелеса','في منطقة لوس أنجلوس'],
        dest:['Union Station','联合车站','Union Station','Union Station','Юнион-Стейшн','يونيون ستيشن'],
        line:['A Line','A 线','de la ligne A','de la línea A','линия A','الخط A'],
        data:['LA Metro','洛杉矶都会交通局','LA Metro','LA Metro','LA Metro','LA Metro'],
        crowds:ccaCrowds,venue:arena}),
      crowdFull:['Full arena (about 20,000)','满场（约 2 万人）','Salle pleine (environ 20 000)','Pabellón lleno (unas 20 000)','Полная арена (около 20 000)','صالة ممتلئة (نحو 20٬000)'],
      placeField:['Crypto.com Arena','Crypto.com 体育馆','Crypto.com Arena','Crypto.com Arena','«Крипто.ком-арена»','كريبتو.كوم أرينا'],
      placeUnion:['Union Station','联合车站','Union Station','Union Station','Юнион-Стейшн','يونيون ستيشن'],
      placePico:['Pico station (A and E Lines)','Pico 站（A、E 线）','Station Pico (lignes A et E)','Estación Pico (líneas A y E)','Станция Пико (линии A и E)','محطة بيكو (الخطان A وE)'],
      placeSeventh:['7th St/Metro Center (B and D Lines)','7th St/Metro Center 站（B、D 线）','7th St/Metro Center (lignes B et D)','7th St/Metro Center (líneas B y D)','7th St/Metro Center (линии B и D)','محطة 7th St/Metro Center (الخطان B وD)'],
      placeMeet:['Ride-hail pickup north of the arena, by Olympic Boulevard','场馆北侧 Olympic Boulevard 旁的网约车上车点','Prise en charge VTC au nord de la salle, près d’Olympic Boulevard','Recogida de VTC al norte del pabellón, junto a Olympic Boulevard','Посадка в такси к северу от арены, у Олимпик-бульвар','نقطة ركوب سيارات التطبيق شمال الصالة قرب Olympic Boulevard'],
      placeLot:['L.A. Live and arena car parks','L.A. Live 和场馆停车场','Parkings L.A. Live et de la salle','Aparcamientos de L.A. Live y del pabellón','Парковки L.A. Live и арены','مواقف L.A. Live والصالة'],
      modeALine:['Metro A Line','地铁 A 线','Metro ligne A','Metro línea A','Метро, линия A','المترو الخط A'],
      modeBdLine:['Metro B or D Line','地铁 B 或 D 线','Metro ligne B ou D','Metro línea B o D','Метро, линия B или D','المترو الخط B أو D'],
      modeRideshare:taxi,
      loading:['Checking Metro rail and the weather…','正在查看地铁和天气…','Vérification du métro et de la météo…','Consultando el metro y el tiempo…','Проверяем метро и погоду…','جارٍ التحقق من المترو والطقس…'],
      streetcarTimes:['A, B and D Line frequencies and last trains are typical values','A、B、D 线的班次和末班时间为一般情况估计','Fréquences et derniers trains des lignes A, B et D : valeurs habituelles','Frecuencias y últimos trenes de las líneas A, B y D: valores habituales','Частота и последние поезда линий A, B и D: обычные значения','تواتر الخطوط A وB وD وآخر رحلاتها قيم معتادة'],
      meetNote:['Figueroa Street is jammed after events; the signed ride-hail zones move from event to event, so follow the signs.','散场后 Figueroa Street 非常拥堵；网约车区的位置每场不同，请按现场指引。','Figueroa Street est saturée après l’événement ; les zones VTC changent selon l’événement, suivez les panneaux.','Figueroa Street se satura tras el evento; las zonas de VTC cambian según el evento, sigue las señales.','После события Фигероа-стрит забита; зоны посадки меняются от события к событию, следуйте указателям.','يزدحم Figueroa Street بعد الحدث، وتتغير مناطق سيارات التطبيق من حدث لآخر، فاتبع اللافتات.'],
      checkVenue:['Getting to Crypto.com Arena','Crypto.com 体育馆交通指南','Venir à la Crypto.com Arena','Cómo llegar al Crypto.com Arena','Как добраться до «Крипто.ком-арены»','الوصول إلى كريبتو.كوم أرينا'],
      checkLaMetro:['LA Metro service alerts','洛杉矶地铁运营公告','Alertes LA Metro','Avisos de LA Metro','Оповещения LA Metro','تنبيهات LA Metro'],
    },
  };

  // Hong Kong Coliseum → Central. ---------------------------------------------------------
  const hkcCrowds={full:12500,half:6000,small:3000};
  const hongkong={
    id:'coliseum-central',
    venue:'hongkong-coliseum',
    zone:'Asia/Hong_Kong',
    city:'hongkong',
    venueName:'Hong Kong Coliseum',
    crowds:hkcCrowds,
    // Hung Hom station is next door: most people take the MTR.
    split:{rail:60,eastbound:65,ttc:20,car:5,ride:8},
    // A 9-car East Rail train: about 2,500 packed, arriving part full from the New Territories.
    cases:[{people:.85,release:20,goSeats:1500},{people:1,release:10,goSeats:1200}],
    road:{carRelease:25,carOccupancy:2.5,ridePickups:20,rideOccupancy:2,rideWait:10},
    train:'erl',railDirection:'east',windowRail:false,
    // East Rail across the harbour: about every 4 minutes in the evening (estimates).
    railEstimate:{every:4,until:24*60+45},
    places:{
      field:{word:'placeField',at:[114.1820,22.3015]},
      hunghom:{word:'placeHungHom',at:[114.1819,22.3030],walk:[[114.1820,22.3015],[114.1822,22.3023],[114.1819,22.3030]]},
      tst:{word:'placeTst',at:[114.1755,22.2953],walk:[[114.1820,22.3015],[114.1800,22.2998],[114.1775,22.2972],[114.1755,22.2953]]},
      meet:{word:'placeMeet',at:[114.1810,22.3036],walk:[[114.1820,22.3015],[114.1818,22.3028],[114.1810,22.3036]]},
      lot:{word:'placeLot',at:[114.1832,22.3022],walk:[[114.1820,22.3015],[114.1832,22.3022]]},
      union:{word:'placeUnion',at:[114.1580,22.2820]}, // Central, the preset destination
    },
    railNames:[['(^|\\s)EAL$|East Rail','modeErl'],['(^|\\s)TWL$|Tsuen Wan','modeTwl']],
    defaultModes:['erl','twl','rideshare'],
    modes:{
      // East Rail to Admiralty (two stops under the harbour), then one stop on the Tsuen Wan or
      // Island Line to Central: about 10 min.
      erl:{kind:'train',name:'modeErl',board:'hunghom',legMode:'SUBWAY|METRO|RAIL|SUBURBAN',link:'mtr',walk:5,ride:[9,13],roads:[]},
      // Through the subway to East Tsim Sha Tsui, Tsuen Wan Line from Tsim Sha Tsui to Central:
      // about 15 min. Every 3 min, about 2,000 board an 8-car train (estimates).
      twl:{kind:'rail',name:'modeTwl',board:'tst',legMode:'SUBWAY|METRO',link:'mtr',walk:15,ride:[8,12],
        every:3,seats:2000,share:1,last:24*60+30,roads:[]},
      rideshare:{kind:'rideshare',name:'modeRideshare',board:'meet',walk:6,ride:[15,25],roads:[]},
      drive:{kind:'drive',name:'modeDrive',board:'lot',walk:5,ride:[15,25],roads:[]},
    },
    notices:[],
    // Transport Department special traffic news (public XML): messages about the roads round
    // Hung Hom, shown on the road ways; only for an evening within the next three hours.
    liveAlerts:{kind:'hktd',source:'Transport Department',modes:['rideshare','drive'],
      near:/hung hom|cross.harbour tunnel|chatham road|紅磡|红磡|海底隧道|漆咸道/i,
      url:{en:'https://resource.data.one.gov.hk/td/en/specialtrafficnews.xml',zh:'https://resource.data.one.gov.hk/td/tc/specialtrafficnews.xml'}},
    links:{
      mtr:'https://www.mtr.com.hk/en/customer/services/train_service_index.html',
      td:'https://www.td.gov.hk/en/traffic_notices/index.html',
      venue:'https://www.lcsd.gov.hk/en/hkc/',
    },
    linkWords:{mtr:'checkMtr',td:'checkTd',venue:'checkVenue'},
    search:{box:'113.82,22.15,114.45,22.57',lat:22.30,lon:114.17},
    traffic:{meet:'hkcoliseum-meet',lot:'hkcoliseum-lot'},
    map:null,mapFile:'trip-map-hongkong-coliseum.js?v=map-1',
    mapLabels:['暢運道 Cheong Wan Road','漆咸道北 Chatham Road North','康莊道 Hong Chong Road','紅磡繞道 Hung Hom Bypass','海底隧道 Cross-Harbour Tunnel','梳士巴利道 Salisbury Road'],
    events:null,
    roadData:false,
    words:{
      ...common({cityIn:['in Hong Kong','香港','à Hong Kong','en Hong Kong','в Гонконге','في هونغ كونغ'],
        area:['in Hong Kong','香港','à Hong Kong','en Hong Kong','в Гонконге','في هونغ كونغ'],
        dest:['Central','中环','Central','Central','Сентрал','سنترال'],
        line:['East Rail line','东铁线','de l’East Rail','de la East Rail','линия East Rail','خط East Rail'],
        data:['MTR','港铁','MTR','MTR','MTR','MTR'],
        crowds:hkcCrowds,venue:arena}),
      crowdFull:['Full arena (about 12,500)','满场（约 1.25 万人）','Salle pleine (environ 12 500)','Pabellón lleno (unas 12 500)','Полная арена (около 12 500)','صالة ممتلئة (نحو 12٬500)'],
      placeField:['Hong Kong Coliseum','红磡体育馆','Hong Kong Coliseum','Coliseo de Hong Kong','«Гонконг Колизей»','كولوسيوم هونغ كونغ'],
      placeUnion:['Central','中环','Central','Central','Сентрал','سنترال'],
      placeHungHom:['Hung Hom station (East Rail and Tuen Ma lines)','红磡站（东铁线、屯马线）','Station Hung Hom (East Rail et Tuen Ma)','Estación Hung Hom (East Rail y Tuen Ma)','Станция Хунхом (East Rail и Tuen Ma)','محطة هونغ هوم (East Rail وTuen Ma)'],
      placeTst:['East Tsim Sha Tsui / Tsim Sha Tsui (Tsuen Wan Line)','尖东／尖沙咀站（荃湾线）','East Tsim Sha Tsui / Tsim Sha Tsui (ligne Tsuen Wan)','East Tsim Sha Tsui / Tsim Sha Tsui (línea Tsuen Wan)','Ист-Чимсачёй / Чимсачёй (линия Чхюньвань)','إيست تسيم شا تسوي / تسيم شا تسوي (خط Tsuen Wan)'],
      placeMeet:['Taxi stand at Hung Hom station','红磡站的士站','Station de taxis de Hung Hom','Parada de taxis de la estación Hung Hom','Стоянка такси у станции Хунхом','موقف سيارات الأجرة في محطة هونغ هوم'],
      placeLot:['Hung Hom station car park','红磡站停车场','Parking de la gare de Hung Hom','Aparcamiento de la estación Hung Hom','Парковка станции Хунхом','موقف محطة هونغ هوم'],
      modeErl:['MTR East Rail line','港铁东铁线','MTR East Rail','MTR East Rail','MTR, линия East Rail','خط East Rail (MTR)'],
      modeTwl:['MTR Tsuen Wan Line from Tsim Sha Tsui','港铁荃湾线（尖沙咀站上车）','MTR ligne Tsuen Wan depuis Tsim Sha Tsui','MTR línea Tsuen Wan desde Tsim Sha Tsui','MTR, линия Чхюньвань от Чимсачёй','خط Tsuen Wan من تسيم شا تسوي'],
      modeRideshare:['Taxi','的士','Taxi','Taxi','Такси','سيارة أجرة'],
      loading:['Checking the MTR, the roads and the weather…','正在查看港铁、道路和天气…','Vérification du MTR, des routes et de la météo…','Consultando el MTR, las carreteras y el tiempo…','Проверяем MTR, дороги и погоду…','جارٍ التحقق من MTR والطرق والطقس…'],
      streetcarTimes:['MTR frequencies and last trains are typical values','港铁班次和末班时间为一般情况估计','Fréquences et derniers trains du MTR : valeurs habituelles','Frecuencias y últimos trenes del MTR: valores habituales','Частота и последние поезда MTR: обычные значения','تواتر MTR وآخر رحلاته قيم معتادة'],
      meetNote:['The taxi stand at Hung Hom station gets long queues after concerts; the Cross-Harbour Tunnel next to it is often slow.','演唱会散场后红磡站的士站排长队，旁边的红磡海底隧道也常常很慢。','La file de taxis à Hung Hom est longue après les concerts ; le tunnel sous le port voisin est souvent lent.','La cola de taxis en Hung Hom es larga tras los conciertos; el túnel bajo el puerto de al lado suele ir lento.','После концертов очередь на стоянке такси у Хунхома длинная; соседний тоннель под гаванью часто стоит.','تطول طوابير سيارات الأجرة في هونغ هوم بعد الحفلات، وغالبًا ما يكون نفق الميناء المجاور بطيئًا.'],
      checkVenue:['Hong Kong Coliseum information','红磡体育馆场馆资讯','Infos du Hong Kong Coliseum','Información del Coliseo de Hong Kong','Информация о «Гонконг Колизее»','معلومات كولوسيوم هونغ كونغ'],
      checkMtr:['MTR train service','港铁列车服务','Service du MTR','Servicio del MTR','Работа MTR','خدمة قطارات MTR'],
      checkTd:['Transport Department traffic news','运输署特别交通消息','Infos trafic du Transport Department','Noticias de tráfico del Transport Department','Дорожные новости Transport Department','أخبار المرور من إدارة النقل'],
    },
  };

  // Tokyo Dome → Tokyo Station. ---------------------------------------------------------------
  const tdCrowds={full:46000,half:23000,small:10000};
  const tokyo={
    id:'dome-tokyostation',
    venue:'tokyo-dome',
    zone:'Asia/Tokyo',
    city:'tokyo',
    venueName:'Tokyo Dome',
    crowds:tdCrowds,
    // No spectator parking to speak of: nearly everyone by train. Splits are estimates.
    split:{rail:45,eastbound:60,ttc:45,car:2,ride:3},
    // A 10-car E231 on the Chūō-Sōbu local: about 1,500 packed, arriving part full.
    cases:[{people:.85,release:30,goSeats:1200},{people:1,release:15,goSeats:1000}],
    road:{carRelease:15,carOccupancy:2.5,ridePickups:15,rideOccupancy:2,rideWait:15},
    train:'jr',railDirection:'east',windowRail:false,
    // JR Chūō-Sōbu local: about every 4 minutes in the evening (estimates).
    railEstimate:{every:4,until:24*60+30},
    places:{
      field:{word:'placeField',at:[139.7519,35.7056]},
      suidobashi:{word:'placeSuidobashi',at:[139.7533,35.7021],walk:[[139.7519,35.7056],[139.7528,35.7040],[139.7533,35.7021]]},
      korakuen:{word:'placeKorakuen',at:[139.7517,35.7076],walk:[[139.7519,35.7056],[139.7522,35.7068],[139.7517,35.7076]]},
      mitaStn:{word:'placeMitaStn',at:[139.7514,35.7037],walk:[[139.7519,35.7056],[139.7516,35.7046],[139.7514,35.7037]]},
      meet:{word:'placeMeet',at:[139.7548,35.7046],walk:[[139.7519,35.7056],[139.7535,35.7050],[139.7548,35.7046]]},
      lot:{word:'placeLot',at:[139.7538,35.7068],walk:[[139.7519,35.7056],[139.7538,35.7068]]},
      union:{word:'placeUnion',at:[139.7671,35.6812]}, // Tokyo Station, the preset destination
    },
    railNames:[['(^|\\s)JB$','modeJr'],['(^|\\s)JC$','modeJrRapid'],['(^|\\s)M$','modeMarunouchi'],['(^|\\s)I$','modeMita'],['(^|\\s)N$','modeNamboku'],['(^|\\s)E$','modeOedo']],
    defaultModes:['jr','marunouchi','mita','rideshare'],
    modes:{
      // JR Chūō-Sōbu local from Suidobashi to Ochanomizu, then the Chūō rapid to Tokyo: about 11 min.
      jr:{kind:'train',name:'modeJr',board:'suidobashi',legMode:'RAIL|SUBURBAN|REGIONAL',link:'jr',walk:6,ride:[10,14],roads:[]},
      // Marunouchi Line from Korakuen straight to Tokyo: about 9 min. Every 3 min, a 6-car
      // train holds about 1,000 more (estimates).
      marunouchi:{kind:'rail',name:'modeMarunouchi',board:'korakuen',legMode:'SUBWAY|METRO',link:'metro',walk:6,ride:[9,12],
        every:3,seats:900,share:.6,last:24*60+15,roads:[]},
      // Toei Mita Line from Suidobashi to Ōtemachi, then a walk: about 12 min.
      mita:{kind:'rail',name:'modeMita',board:'mitaStn',legMode:'SUBWAY|METRO',link:'toei',walk:6,ride:[11,15],
        every:5,seats:900,share:.4,last:24*60+20,roads:[]},
      rideshare:{kind:'rideshare',name:'modeRideshare',board:'meet',walk:6,ride:[12,20],roads:[]},
      drive:{kind:'drive',name:'modeDrive',board:'lot',walk:6,ride:[12,20],roads:[]},
    },
    notices:[],
    // Train information now (ODPT): Toei from the public API; JR East and Tokyo Metro through the
    // Render API with the developer key (ODPT_KEY), as at the National Stadium.
    liveAlerts:{kind:'odpt',source:'Toei',railways:{'odpt.Railway:Toei.Mita':'mita'},
      url:'https://api-public.odpt.org/api/v4/odpt:TrainInformation?odpt:operator=odpt.Operator:Toei',
      stations:{jr:'水道橋',marunouchi:'後楽園',mita:'水道橋'},
      lineStations:{
        jr:'三鷹 吉祥寺 西荻窪 荻窪 阿佐ケ谷 高円寺 中野 東中野 大久保 新宿 代々木 千駄ケ谷 信濃町 四ツ谷 市ケ谷 飯田橋 水道橋 御茶ノ水 秋葉原 浅草橋 両国 錦糸町 亀戸 平井 新小岩 小岩 市川 本八幡 下総中山 西船橋 船橋 東船橋 津田沼 幕張本郷 幕張 新検見川 稲毛 西千葉 千葉'.split(' '),
        marunouchi:'荻窪 南阿佐ケ谷 新高円寺 東高円寺 新中野 中野坂上 西新宿 新宿 新宿三丁目 新宿御苑前 四谷三丁目 四ツ谷 赤坂見附 国会議事堂前 霞ケ関 銀座 東京 大手町 淡路町 御茶ノ水 本郷三丁目 後楽園 茗荷谷 新大塚 池袋'.split(' '),
        mita:'目黒 白金台 白金高輪 三田 芝公園 御成門 内幸町 日比谷 大手町 神保町 水道橋 春日 白山 千石 巣鴨 西巣鴨 新板橋 板橋区役所前 板橋本町 本蓮沼 志村坂上 志村三丁目 蓮根 西台 高島平 新高島平 西高島平'.split(' '),
      },
      keyed:{url:API+'alerts/odpt',source:'Toei, JR East, Tokyo Metro',
        railways:[['^odpt\\.Railway:JR-East\\.Chuo.?Sobu','jr'],['^odpt\\.Railway:TokyoMetro\\.Marunouchi$','marunouchi']]}},
    links:{
      jr:'https://traininfo.jreast.co.jp/train_info/kanto.aspx',
      metro:'https://www.tokyometro.jp/unkou/',
      toei:'https://www.kotsu.metro.tokyo.jp/subway/',
      venue:'https://www.tokyo-dome.co.jp/dome/access/',
    },
    linkWords:{jr:'checkJrEast',metro:'checkTokyoMetro',toei:'checkToei',venue:'checkVenue'},
    search:{box:'138.90,35.40,140.10,35.95',lat:35.68,lon:139.76},
    traffic:{meet:'tokyodome-meet',lot:'tokyodome-lot'},
    map:null,mapFile:'trip-map-tokyo-dome.js?v=map-1',
    mapLabels:['白山通り','外堀通り','春日通り','首都高速5号池袋線','水道橋西通り','目白通り'],
    events:null,
    roadData:false,
    words:{
      ...common({cityIn:['in Tokyo','东京','à Tokyo','en Tokio','в Токио','في طوكيو'],
        area:['in the Tokyo area','东京地区','dans la région de Tokyo','en la zona de Tokio','в районе Токио','في منطقة طوكيو'],
        dest:['Tokyo Station','东京站','la gare de Tokyo','la estación de Tokio','станции Токио','محطة طوكيو'],
        line:['JR Chūō-Sōbu Line','JR 中央・总武线','de la ligne JR Chūō-Sōbu','de la línea JR Chūō-Sōbu','линия JR Тюо-Собу','خط JR Chūō-Sōbu'],
        data:['JR and Tokyo Metro','JR 和东京地铁','JR et du métro de Tokyo','JR y el metro de Tokio','JR и токийского метро','JR ومترو طوكيو'],
        crowds:tdCrowds}),
      crowdFull:['Full dome (about 46,000)','满场（约 4.6 万人）','Dôme plein (environ 46 000)','Domo lleno (unas 46 000)','Полный стадион (около 46 000)','قبة ممتلئة (نحو 46٬000)'],
      placeField:['Tokyo Dome','东京巨蛋','Tokyo Dome','Tokyo Dome','«Токио Доум»','قبة طوكيو'],
      placeUnion:['Tokyo Station','东京站','Gare de Tokyo','Estación de Tokio','Станция Токио','محطة طوكيو'],
      placeSuidobashi:['JR Suidobashi station','JR 水道桥站','Gare JR de Suidobashi','Estación JR Suidobashi','Станция JR Суйдобаси','محطة JR سويدوباشي'],
      placeKorakuen:['Korakuen station (Marunouchi and Namboku lines)','后乐园站（丸之内线、南北线）','Station Korakuen (lignes Marunouchi et Namboku)','Estación Korakuen (líneas Marunouchi y Namboku)','Станция Коракуэн (линии Маруноути и Намбоку)','محطة كوراكوين (خطا Marunouchi وNamboku)'],
      placeMitaStn:['Suidobashi station (Toei Mita Line)','水道桥站（都营三田线）','Station Suidobashi (ligne Toei Mita)','Estación Suidobashi (línea Toei Mita)','Станция Суйдобаси (линия Тоэй Мита)','محطة سويدوباشي (خط Toei Mita)'],
      placeMeet:['Taxis on Hakusan-dōri, east of the Dome','巨蛋东侧白山通的出租车','Taxis sur Hakusan-dōri, à l’est du dôme','Taxis en Hakusan-dōri, al este del domo','Такси на Хакусан-дори, к востоку от стадиона','سيارات الأجرة في Hakusan-dōri شرق القبة'],
      placeLot:['Tokyo Dome City car parks','东京巨蛋城停车场','Parkings de Tokyo Dome City','Aparcamientos de Tokyo Dome City','Парковки Tokyo Dome City','مواقف Tokyo Dome City'],
      modeJr:['JR Chūō-Sōbu Line','JR 中央・总武线','Ligne JR Chūō-Sōbu','Línea JR Chūō-Sōbu','Линия JR Тюо-Собу','خط JR Chūō-Sōbu'],
      modeJrRapid:['JR Chūō Line (rapid)','JR 中央线（快速）','Ligne JR Chūō (rapide)','Línea JR Chūō (rápido)','Линия JR Тюо (скорая)','خط JR Chūō (سريع)'],
      modeMarunouchi:['Tokyo Metro Marunouchi Line','东京地铁丸之内线','Ligne Marunouchi du métro de Tokyo','Línea Marunouchi del metro de Tokio','Линия Маруноути токийского метро','خط Marunouchi لمترو طوكيو'],
      modeMita:['Toei Mita Line','都营三田线','Ligne Toei Mita','Línea Toei Mita','Линия Тоэй Мита','خط Toei Mita'],
      modeNamboku:['Tokyo Metro Namboku Line','东京地铁南北线','Ligne Namboku du métro de Tokyo','Línea Namboku del metro de Tokio','Линия Намбоку токийского метро','خط Namboku لمترو طوكيو'],
      modeOedo:['Toei Ōedo Line','都营大江户线','Ligne Toei Ōedo','Línea Toei Ōedo','Линия Тоэй Оэдо','خط Toei Ōedo'],
      modeRideshare:['Taxi','出租车','Taxi','Taxi','Такси','سيارة أجرة'],
      loading:['Checking JR, the subway and the weather…','正在查看 JR、地铁和天气…','Vérification de JR, du métro et de la météo…','Consultando JR, el metro y el tiempo…','Проверяем JR, метро и погоду…','جارٍ التحقق من JR والمترو والطقس…'],
      streetcarTimes:['JR and subway frequencies and last trains are typical values','JR 和地铁的班次、末班时间为一般情况估计','Fréquences et derniers trains JR et métro : valeurs habituelles','Frecuencias y últimos trenes de JR y el metro: valores habituales','Частота и последние поезда JR и метро: обычные значения','تواتر قطارات JR والمترو وآخر رحلاتها قيم معتادة'],
      meetNote:['Taxis queue on Hakusan-dōri after games and concerts; the stations are usually faster.','比赛和演唱会散场后白山通打车要排队，坐电车通常更快。','Les taxis font la queue sur Hakusan-dōri après les matchs et concerts ; le train est souvent plus rapide.','Hay cola de taxis en Hakusan-dōri tras partidos y conciertos; el tren suele ser más rápido.','После матчей и концертов на Хакусан-дори очередь за такси; поезд обычно быстрее.','تصطف سيارات الأجرة في Hakusan-dōri بعد المباريات والحفلات، والقطار عادةً أسرع.'],
      alertFrom:['Service change ({source}, in Japanese)','运营调整（{source}，日文原文）','Changement de service ({source}, en japonais)','Cambio de servicio ({source}, en japonés)','Изменение движения ({source}, на японском)','تغيير في الخدمة ({source}، باليابانية)'],
      checkVenue:['Getting to Tokyo Dome','东京巨蛋交通指南','Venir au Tokyo Dome','Cómo llegar al Tokyo Dome','Как добраться до «Токио Доум»','الوصول إلى قبة طوكيو'],
      checkJrEast:['JR East service','JR 东日本运行信息','Service JR East','Servicio de JR East','Работа JR East','خدمة JR East'],
      checkTokyoMetro:['Tokyo Metro service','东京地铁运行信息','Service du métro de Tokyo','Servicio del metro de Tokio','Работа токийского метро','خدمة مترو طوكيو'],
      checkToei:['Toei Subway service','都营地铁运行信息','Service du métro Toei','Servicio del metro Toei','Работа метро Тоэй','خدمة مترو Toei'],
    },
  };

  // Words both mainland venues share: AMap for routes and traffic (as in trip-venues-china.js).
  const china=node?require('./trip-venues-china.js'):CityTripChinaVenues;
  const amapKeys=['sourceTransit','sourceTraffic','openGoogle','openMaps'];
  const amapWords=Object.fromEntries(amapKeys.map(key=>[key,china.beijing.words[key]]));
  const amap={transitApi:API+'transit',mapsLink:'amap',transitLink:'https://lbs.amap.com/',trafficLink:'https://lbs.amap.com/'};

  // Wukesong Arena → Wangfujing. ---------------------------------------------------------------
  const wksCrowds={full:18000,half:9000,small:4000};
  const beijing={
    id:'wukesong-wangfujing',
    venue:'beijing-wukesong',
    zone:'Asia/Shanghai',
    city:'beijing',
    venueName:'Wukesong Arena',
    crowds:wksCrowds,
    // Line 1 at Wukesong is next door and runs straight to Wangfujing; few drive. Estimates.
    split:{rail:55,eastbound:80,ttc:15,car:8,ride:12},
    // A 6-car Line 1 train (type B) holds about 1,400 packed; trains arrive part full from the west.
    cases:[{people:.85,release:20,goSeats:1000},{people:1,release:10,goSeats:800}],
    road:{carRelease:25,carOccupancy:2.5,ridePickups:25,rideOccupancy:3,rideWait:15},
    train:'line1',railDirection:'east',windowRail:false,
    // About every 3 minutes in the evening; the last eastbound train about 23:00 (estimates).
    railEstimate:{every:3,until:23*60},
    noBusWithin:500,
    places:{
      field:{word:'placeField',at:[116.2747,39.9100]},
      wukesong:{word:'placeWukesong',at:[116.2738,39.9062],walk:[[116.2747,39.9100],[116.2745,39.9075],[116.2738,39.9062]]},
      wanshoulu:{word:'placeWanshoulu',at:[116.2890,39.9062],walk:[[116.2747,39.9100],[116.2760,39.9066],[116.2850,39.9065],[116.2890,39.9062]]},
      meet:{word:'placeMeet',at:[116.2780,39.9105],walk:[[116.2747,39.9100],[116.2780,39.9105]]},
      lot:{word:'placeLot',at:[116.2725,39.9118],walk:[[116.2747,39.9100],[116.2725,39.9118]]},
      union:{word:'placeUnion',at:[116.4105,39.9140]}, // Wangfujing, the preset destination
    },
    railNames:[],
    defaultModes:['line1','wanshoulu','rideshare'],
    modes:{
      // Line 1 east from Wukesong to Wangfujing: 12 stops, about 30 min.
      line1:{kind:'train',name:'modeLine1',board:'wukesong',legMode:'SUBWAY|METRO',legRoute:'^1',link:'bjsubway',walk:7,ride:[28,33],roads:[]},
      // Line 1 from Wanshoulu, two stops east (1.6 km on foot), to skip the Wukesong queue. Estimates.
      wanshoulu:{kind:'rail',name:'modeWanshoulu',board:'wanshoulu',legMode:'SUBWAY|METRO',legRoute:'^1',link:'bjsubway',walk:20,ride:[24,29],
        every:3,seats:500,share:1,last:23*60+5,roads:[]},
      rideshare:{kind:'rideshare',name:'modeRideshare',board:'meet',walk:6,ride:[30,50],roads:[]},
      drive:{kind:'drive',name:'modeDrive',board:'lot',walk:6,ride:[30,50],roads:[]},
    },
    notices:[],
    liveAlerts:null,noAlertFeed:true,
    links:{
      bjsubway:'https://www.bjsubway.com/',
      venue:'https://www.huaxiweb.com/',
    },
    linkWords:{bjsubway:'checkBjSubway',venue:'checkVenue'},
    search:{box:'115.42,39.44,117.50,41.06',lat:39.91,lon:116.40},
    traffic:{meet:'wukesong-meet',lot:'wukesong-lot'},
    ...amap,
    map:null,mapFile:'trip-map-beijing-wukesong.js?v=map-1',
    mapLabels:['复兴路','西四环中路','西翠路','万寿路','玉渊潭南路','翠微路'],
    events:null,
    roadData:false,
    words:{
      ...common({cityIn:['in Beijing','北京','à Pékin','en Pekín','в Пекине','في بكين'],
        area:['in the Beijing area','北京地区','dans la région de Pékin','en la zona de Pekín','в районе Пекина','في منطقة بكين'],
        dest:['Wangfujing','王府井','Wangfujing','Wangfujing','Ванфуцзин','وانغفوجينغ'],
        line:['Line 1','地铁 1 号线','de la ligne 1','de la línea 1','линия 1','الخط 1'],
        data:['Beijing Subway','北京地铁','Beijing Subway','Beijing Subway','Beijing Subway','Beijing Subway'],
        crowds:wksCrowds,venue:arena}),
      ...amapWords,
      crowdFull:['Full arena (about 18,000)','满场（约 1.8 万人）','Salle pleine (environ 18 000)','Pabellón lleno (unas 18 000)','Полная арена (около 18 000)','صالة ممتلئة (نحو 18٬000)'],
      placeField:['Wukesong Arena','五棵松体育馆','Wukesong Arena','Pabellón Wukesong','Арена Укэсун','صالة ووكيسونغ'],
      placeUnion:['Wangfujing','王府井','Wangfujing','Wangfujing','Ванфуцзин','وانغفوجينغ'],
      placeWukesong:['Wukesong station (Line 1)','五棵松站（1 号线）','Station Wukesong (ligne 1)','Estación Wukesong (línea 1)','Станция Укэсун (линия 1)','محطة Wukesong (الخط 1)'],
      placeWanshoulu:['Wanshoulu station (Line 1)','万寿路站（1 号线）','Station Wanshoulu (ligne 1)','Estación Wanshoulu (línea 1)','Станция Ваньшоулу (линия 1)','محطة Wanshoulu (الخط 1)'],
      placeMeet:['Taxis and ride-hailing, east side of the arena','场馆东侧出租车、网约车上车点','Taxis et VTC, côté est de la salle','Taxis y VTC, lado este del pabellón','Такси, восточная сторона арены','سيارات الأجرة، الجهة الشرقية من الصالة'],
      placeLot:['Huaxi LIVE car parks','华熙 LIVE 停车场','Parkings Huaxi LIVE','Aparcamientos de Huaxi LIVE','Парковки Huaxi LIVE','مواقف Huaxi LIVE'],
      modeLine1:['Subway Line 1','地铁 1 号线','Métro ligne 1','Metro línea 1','Метро, линия 1','المترو الخط 1'],
      modeWanshoulu:['Line 1 from Wanshoulu','1 号线（万寿路站上车）','Ligne 1 depuis Wanshoulu','Línea 1 desde Wanshoulu','Линия 1 от Ваньшоулу','الخط 1 من Wanshoulu'],
      modeRideshare:taxi,
      loading:['Checking the subway, roads and the weather…','正在查看地铁、道路和天气…','Vérification du métro, des routes et de la météo…','Consultando el metro, las carreteras y el tiempo…','Проверяем метро, дороги и погоду…','جارٍ التحقق من المترو والطرق والطقس…'],
      streetcarTimes:['No open timetable: Line 1 frequency and last trains are estimates','地铁没有公开时刻表，1 号线班次和末班时间均为估计','Pas d’horaire ouvert : fréquence et derniers trains de la ligne 1 estimés','Sin horario abierto: frecuencia y últimos trenes de la línea 1 estimados','Открытого расписания нет: частота и последние поезда линии 1 оценены','لا يوجد جدول مفتوح: تواتر الخط 1 وآخر رحلاته تقديرات'],
      meetNote:['Fuxing Road is busy after concerts and games; taxis and ride-hailing pick up on the east side. Follow the signs on the day.','演唱会和比赛散场后复兴路很堵，出租车和网约车在东侧上车；以现场指引为准。','Fuxing Road est saturée après les concerts et matchs ; taxis et VTC côté est. Suivez les panneaux.','Fuxing Road se satura tras conciertos y partidos; taxis y VTC en el lado este. Sigue las señales.','После концертов и матчей Фусин-роуд забита; такси на восточной стороне, следуйте указателям.','يزدحم طريق Fuxing بعد الحفلات والمباريات؛ سيارات الأجرة في الجهة الشرقية، فاتبع اللافتات.'],
      checkVenue:['Wukesong Arena (Huaxi LIVE)','五棵松体育馆（华熙 LIVE）','Wukesong Arena (Huaxi LIVE)','Pabellón Wukesong (Huaxi LIVE)','Арена Укэсун (Huaxi LIVE)','صالة ووكيسونغ (Huaxi LIVE)'],
      checkBjSubway:['Beijing Subway service','北京地铁运营信息','Service du métro de Pékin','Servicio del metro de Pekín','Работа пекинского метро','خدمة مترو بكين'],
    },
  };

  // Mercedes-Benz Arena → People's Square. -------------------------------------------------
  const mbaCrowds={full:18000,half:9000,small:4000};
  const shanghai={
    id:'mbarena-peoplessquare',
    venue:'shanghai-mbarena',
    zone:'Asia/Shanghai',
    city:'shanghai',
    venueName:'Mercedes-Benz Arena',
    crowds:mbaCrowds,
    // Line 8 at China Art Museum runs straight to People's Square; Line 13 at Expo Avenue
    // takes some; taxis and ride-hailing. Estimates.
    split:{rail:50,eastbound:85,ttc:20,car:6,ride:14},
    // A 7-car Line 8 train (type C) holds about 1,800 packed.
    cases:[{people:.85,release:20,goSeats:1300},{people:1,release:10,goSeats:1100}],
    road:{carRelease:25,carOccupancy:2.5,ridePickups:30,rideOccupancy:3,rideWait:15},
    train:'line8',railDirection:'east',windowRail:false,
    // About every 4 minutes in the evening; Shanghai Metro sometimes extends Line 8 after big
    // concerts. The last train towards People's Square about 22:50 (estimates).
    railEstimate:{every:4,until:22*60+50},
    noBusWithin:500,
    places:{
      field:{word:'placeField',at:[121.4888,31.1910]},
      artMuseum:{word:'placeArtMuseum',at:[121.4894,31.1850],walk:[[121.4888,31.1910],[121.4886,31.1889],[121.4890,31.1868],[121.4894,31.1850]]},
      expoAve:{word:'placeExpoAve',at:[121.4786,31.1880],walk:[[121.4888,31.1910],[121.4869,31.1885],[121.4832,31.1877],[121.4786,31.1880]]},
      meet:{word:'placeMeet',at:[121.4880,31.1892],walk:[[121.4888,31.1910],[121.4880,31.1892]]},
      lot:{word:'placeLot',at:[121.4910,31.1925],walk:[[121.4888,31.1910],[121.4910,31.1925]]},
      union:{word:'placeUnion',at:[121.4737,31.2317]}, // People's Square, the preset destination
    },
    railNames:[],
    defaultModes:['line8','line13','rideshare'],
    modes:{
      // Line 8 north from China Art Museum to People's Square: 6 stops, about 18 min.
      line8:{kind:'train',name:'modeLine8',board:'artMuseum',legMode:'SUBWAY|METRO',legRoute:'^8',link:'shmetro',walk:10,ride:[17,22],roads:[]},
      // Line 13 from Expo Avenue, then a change for the centre: about 28 min. Every 6 min, about
      // 1,000 a train (estimates).
      line13:{kind:'rail',name:'modeLine13',board:'expoAve',legMode:'SUBWAY|METRO',legRoute:'^13',link:'shmetro',walk:14,ride:[25,32],
        every:6,seats:1000,share:1,last:22*60+40,roads:[]},
      rideshare:{kind:'rideshare',name:'modeRideshare',board:'meet',walk:6,ride:[20,35],roads:[]},
      drive:{kind:'drive',name:'modeDrive',board:'lot',walk:6,ride:[20,35],roads:[]},
    },
    notices:[],
    liveAlerts:null,noAlertFeed:true,
    links:{
      shmetro:'https://service.shmetro.com/',
      venue:'https://www.mercedes-benzarena.com/',
    },
    linkWords:{shmetro:'checkShMetro',venue:'checkVenue'},
    search:{box:'120.85,30.67,122.20,31.88',lat:31.23,lon:121.47},
    traffic:{meet:'mbarena-meet',lot:'mbarena-lot'},
    ...amap,
    map:null,mapFile:'trip-map-shanghai-mbarena.js?v=map-1',
    mapLabels:['世博大道','上南路','国展路','雪野路','长清北路','高科西路'],
    events:null,
    roadData:false,
    words:{
      ...common({cityIn:['in Shanghai','上海','à Shanghai','en Shanghái','в Шанхае','في شنغهاي'],
        area:['in the Shanghai area','上海地区','dans la région de Shanghai','en la zona de Shanghái','в районе Шанхая','في منطقة شنغهاي'],
        dest:['People’s Square','人民广场','la place du Peuple','la Plaza del Pueblo','Народной площади','ساحة الشعب'],
        line:['Line 8','地铁 8 号线','de la ligne 8','de la línea 8','линия 8','الخط 8'],
        data:['Shanghai Metro','上海地铁','Shanghai Metro','Shanghai Metro','Shanghai Metro','Shanghai Metro'],
        crowds:mbaCrowds,venue:arena}),
      ...amapWords,
      crowdFull:['Full arena (about 18,000)','满场（约 1.8 万人）','Salle pleine (environ 18 000)','Pabellón lleno (unas 18 000)','Полная арена (около 18 000)','صالة ممتلئة (نحو 18٬000)'],
      placeField:['Mercedes-Benz Arena','梅赛德斯-奔驰文化中心','Mercedes-Benz Arena','Mercedes-Benz Arena','«Мерседес-Бенц-арена»','مرسيدس-بنز أرينا'],
      placeUnion:['People’s Square','人民广场','Place du Peuple','Plaza del Pueblo','Народная площадь','ساحة الشعب'],
      placeArtMuseum:['China Art Museum station (Line 8)','中华艺术宫站（8 号线）','Station China Art Museum (ligne 8)','Estación China Art Museum (línea 8)','Станция Музей искусств Китая (линия 8)','محطة China Art Museum (الخط 8)'],
      placeExpoAve:['Expo Avenue station (Line 13)','世博大道站（13 号线）','Station Expo Avenue (ligne 13)','Estación Expo Avenue (línea 13)','Станция Экспо-авеню (линия 13)','محطة Expo Avenue (الخط 13)'],
      placeMeet:['Taxis and ride-hailing on Expo Avenue','世博大道出租车、网约车上车点','Taxis et VTC sur Expo Avenue','Taxis y VTC en Expo Avenue','Такси на Экспо-авеню','سيارات الأجرة في Expo Avenue'],
      placeLot:['Arena car parks','场馆停车场','Parkings de la salle','Aparcamientos del pabellón','Парковки арены','مواقف الصالة'],
      modeLine8:['Metro Line 8','地铁 8 号线','Métro ligne 8','Metro línea 8','Метро, линия 8','المترو الخط 8'],
      modeLine13:['Metro Line 13','地铁 13 号线','Métro ligne 13','Metro línea 13','Метро, линия 13','المترو الخط 13'],
      modeRideshare:taxi,
      loading:['Checking the metro, roads and the weather…','正在查看地铁、道路和天气…','Vérification du métro, des routes et de la météo…','Consultando el metro, las carreteras y el tiempo…','Проверяем метро, дороги и погоду…','جارٍ التحقق من المترو والطرق والطقس…'],
      streetcarTimes:['No open timetable: metro frequencies and last trains are estimates (Shanghai Metro sometimes extends Line 8 after big concerts)','地铁没有公开时刻表，班次和末班时间均为估计（大型演唱会后 8 号线有时延时运营）','Pas d’horaire ouvert : fréquences et derniers trains estimés (la ligne 8 est parfois prolongée après les grands concerts)','Sin horario abierto: frecuencias y últimos trenes estimados (la línea 8 a veces se prolonga tras grandes conciertos)','Открытого расписания нет: частота и последние поезда оценены (после больших концертов линия 8 иногда работает дольше)','لا يوجد جدول مفتوح: التواتر وآخر الرحلات تقديرات (يُمدَّد الخط 8 أحيانًا بعد الحفلات الكبيرة)'],
      meetNote:['Expo Avenue is controlled after big concerts; taxis and ride-hailing pick up at the signed spots. Follow the signs on the day.','大型演唱会后世博大道管制，出租车和网约车在指定地点上车；以现场指引为准。','Expo Avenue est réglementée après les grands concerts ; taxis et VTC aux points indiqués. Suivez les panneaux.','Expo Avenue se controla tras grandes conciertos; taxis y VTC en los puntos señalizados. Sigue las señales.','После больших концертов движение по Экспо-авеню ограничено; такси в отмеченных местах, следуйте указателям.','تُنظَّم حركة Expo Avenue بعد الحفلات الكبيرة؛ سيارات الأجرة في النقاط المحددة، فاتبع اللافتات.'],
      checkVenue:['Mercedes-Benz Arena information','梅赛德斯-奔驰文化中心场馆信息','Infos de la Mercedes-Benz Arena','Información del Mercedes-Benz Arena','Информация о «Мерседес-Бенц-арене»','معلومات مرسيدس-بنز أرينا'],
      checkShMetro:['Shanghai Metro service','上海地铁运营信息','Service du métro de Shanghai','Servicio del metro de Shanghái','Работа шанхайского метро','خدمة مترو شنغهاي'],
    },
  };

  return {toronto,london,newyork,paris,losangeles,hongkong,tokyo,beijing,shanghai};
})();
if(typeof module!=='undefined')module.exports=CityTripMoreVenues;

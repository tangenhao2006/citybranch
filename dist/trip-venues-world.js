'use strict';

// Four more stadiums for the attendee page, in the same shape as trip-venues.js: Stade de
// France (Paris), the LA Memorial Coliseum (Los Angeles), Kai Tak Stadium (Hong Kong) and the
// Japan National Stadium (Tokyo). Timetabled trains come from the Future events data window
// (Paris: Métro 13 at Saint-Denis–Porte de Paris; Los Angeles: E Line at Expo Park/USC; Tokyo:
// Toei Ōedo at Kokuritsu-Kyōgijō, all GTFS; Hong Kong: the MTR's published headways at Sung
// Wong Toi), so a missing timetable falls back to railEstimate. Numbers marked as estimates are
// typical values, not timetables; the page says so.
// Sources:
//  - Stade de France: stadefrance.com "How to get there" and its help pages (RER B La Plaine–
//    Stade de France, RER D Stade de France–Saint-Denis, Métro 13 Saint-Denis–Porte de Paris);
//    CGPC report on the stadium's RER service (2007, from 1998–2005 counts): RER 38/58/56% of
//    spectators at small/medium/large events, more than two thirds of them on the RER B, about
//    95% of RER riders head for Paris, Porte de Paris about 20% of public transport; up to 350
//    coaches (about a quarter at the biggest events).
//  - Coliseum: metro.net "Go Metro to the LA Memorial Coliseum" (E Line Expo Park/USC, about
//    10 minutes' walk; J Line at 37th St/USC); LAist on the Rams' 2016 season: about a quarter of
//    fans by train or bus, up to 20,000 a game, E Line every 6 minutes on game days; LAFC MLS Cup
//    2023 plan: rideshare at Vermont Avenue and Exposition Boulevard.
//  - Kai Tak: Hong Kong Government press releases (April 2025): Tuen Ma Line about every 2.5
//    minutes after events, special buses from the Sung Wong Toi Road pick-up area, taxis there
//    and at the stadium's taxi-only drop-off; Sing Tao (2025): more than half of visitors use the
//    MTR; SCMP (2025): police app walking times at the peak 10 min to Sung Wong Toi, 21 min to
//    Kai Tak station.
//  - National Stadium: jpnsport.go.jp access page (Ōedo Kokuritsu-Kyōgijō 1 min, JR Sendagaya
//    and Shinanomachi 5 min, Ginza Line Gaiemmae 9 min). No spectator parking. No published
//    split by station: all shares are estimates.
const CityTripWorldVenues=(()=>{
  // Words every venue needs, from a few names in the six languages (en, zh, fr, es, ru, ar).
  // cityIn: "in Paris" in each language; dest: the preset destination; line: the timetabled line.
  function common({cityIn,area,dest,line,data,crowds,venue=['stadium','球场','stade','estadio','стадиона','الملعب']}){
    const zhCount=n=>n>=10000?(n/10000)+' 万人':(n/1000)+' 千人';
    const group=(n,sep)=>String(n).replace(/\B(?=(\d{3})+(?!\d))/g,sep);
    const crowd=(n,[en,zh,fr,es,ru,ar])=>[en+group(n,',')+')',zh+zhCount(n)+'）',fr+group(n,' ')+')',es+group(n,' ')+')',ru+group(n,' ')+')',ar+group(n,'٬')+')'];
    return {
      crowdFull:crowd(crowds.full,['Full stadium (about ','满场（约 ','Stade plein (environ ','Estadio lleno (unas ','Полный стадион (около ','ملعب ممتلئ (نحو ']),
      crowdHalf:crowd(crowds.half,['About half full (','大约一半（','À moitié plein (','Medio lleno (','Наполовину (','نصف ممتلئ تقريبًا (']),
      crowdSmall:crowd(crowds.small,['Small crowd (','人不多（','Petite foule (','Poco público (','Немного людей (','حضور قليل (']),
      fieldToPlaceholder:['Address or place '+cityIn[0],cityIn[1]+'的地址或地点','Adresse ou lieu '+cityIn[2],'Dirección o lugar '+cityIn[3],'Адрес или место '+cityIn[4],'عنوان أو مكان '+cityIn[5]],
      noMatches:['No matching place '+area[0],area[1]+'没有找到这个地点','Aucun lieu correspondant '+area[2],'Ningún lugar coincide '+area[3],'Такого места '+area[4]+' нет','لا يوجد مكان مطابق '+area[5]],
      routeFailed:['The route service is not answering. Showing the trip to '+dest[0]+' on the '+line[0]+' timetable.',
        '路线服务暂时没有响应，先按'+line[1]+'时刻表显示去'+dest[1]+'的走法。',
        'Le service d’itinéraires ne répond pas. Voici le trajet vers '+dest[2]+' selon l’horaire '+line[2]+'.',
        'El servicio de rutas no responde. Se muestra el viaje a '+dest[3]+' con el horario '+line[3]+'.',
        'Сервис маршрутов не отвечает. Показываем путь до '+dest[4]+' по расписанию: '+line[4]+'.',
        'خدمة الطرق لا تستجيب. نعرض الرحلة إلى '+dest[5]+' وفق جدول '+line[5]+'.'],
      routeFailedPlace:['Could not get real routes to that address right now. Showing the trip to '+dest[0]+' instead; try again in a moment.',
        '暂时查不到去这个地址的真实路线，先显示去'+dest[1]+'的走法，请稍后再试。',
        'Impossible d’obtenir les itinéraires vers cette adresse pour l’instant. Voici le trajet vers '+dest[2]+' ; réessayez dans un instant.',
        'No se pudieron obtener rutas a esa dirección ahora. Se muestra el viaje a '+dest[3]+'; inténtalo en un momento.',
        'Сейчас не удалось получить маршруты до этого адреса. Показываем путь до '+dest[4]+'; попробуйте чуть позже.',
        'تعذّر الحصول على طرق إلى هذا العنوان الآن. نعرض الرحلة إلى '+dest[5]+'؛ حاول بعد قليل.'],
      rideTo:['{mode}: {from}–{to} min to '+dest[0],'{mode}：{from}–{to} 分钟到'+dest[1],'{mode} : {from} à {to} min jusqu’à '+dest[2],
        '{mode}: {from}–{to} min hasta '+dest[3],'{mode}: {from}–{to} мин до '+dest[4],'{mode}: من {from} إلى {to} د إلى '+dest[5]],
      nothingFits:['No way to '+dest[0]+' fits this time. Try an earlier end time or check with the venue.',
        '这个时间找不到合适的方式去'+dest[1]+'。请换个时间，或向场馆确认。',
        'Aucun trajet vers '+dest[2]+' ne convient à cette heure. Essayez une heure plus tôt ou renseignez-vous auprès du stade.',
        'Ninguna opción llega a '+dest[3]+' a esta hora. Prueba una hora más temprana o consulta con el estadio.',
        'В это время до '+dest[4]+' не добраться. Попробуйте более раннее время или уточните на стадионе.',
        'لا توجد طريقة مناسبة إلى '+dest[5]+' في هذا الوقت. جرّب وقتًا أبكر أو استفسر من الملعب.'],
      sourceTransit:['Routes and timetables: Transitous ('+data[0]+' open data)','路线和时刻表：Transitous（'+data[1]+'开放数据）',
        'Itinéraires et horaires : Transitous (données ouvertes '+data[2]+')','Rutas y horarios: Transitous (datos abiertos de '+data[3]+')',
        'Маршруты и расписание: Transitous (открытые данные '+data[4]+')','الطرق والجداول: Transitous (بيانات '+data[5]+' المفتوحة)'],
      mapNote:['Dotted line: the walk from the '+venue[0]+' to where you get on. Streets: © OpenStreetMap contributors.',
        '虚线是从'+venue[1]+'走到上车点的路线。街道数据：© OpenStreetMap 贡献者。',
        'Pointillés : le trajet à pied du '+venue[2]+' jusqu’au point de montée. Rues : © contributeurs OpenStreetMap.',
        'Línea de puntos: el camino a pie del '+venue[3]+' hasta donde subes. Calles: © colaboradores de OpenStreetMap.',
        'Пунктир: путь пешком от '+venue[4]+' до места посадки. Улицы: © участники OpenStreetMap.',
        'الخط المنقّط: طريق السير من '+venue[5]+' إلى نقطة الركوب. الشوارع: © مساهمو OpenStreetMap.'],
    };
  }
  const API='https://citybranch.onrender.com/api/';

  // Stade de France → Châtelet. ----------------------------------------------------------
  const sdfCrowds={full:80000,half:40000,small:20000};
  const paris={
    id:'sdf-chatelet',
    venue:'paris',
    zone:'Europe/Paris',
    city:'paris',
    venueName:'Stade de France',
    crowds:sdfCrowds,
    // RER 56% at large events, two thirds of it on the B (CGPC 2007); Métro 13 about 20% of
    // public transport, about 12% of everyone; coaches up to a quarter; car and VTC estimates.
    split:{rail:12,eastbound:85,ttc:56,car:12,ride:5},
    // A packed 5-car MF77 on line 13: about 600–700 people.
    cases:[{people:.85,release:30,goSeats:700},{people:1,release:15,goSeats:600}],
    road:{carRelease:40,carOccupancy:2.5,ridePickups:15,rideOccupancy:2,rideWait:12},
    train:'m13',railDirection:'east', // Châtillon–Montrouge (Paris-bound) trains are 'east' in the IDFM data window
    railEstimate:{every:4,until:25*60+15},
    // The streets round the stadium close after events (stadefrance.com), so a trip that starts on
    // a bus within 900 m is left out and the Métro and RER stations are asked instead.
    noBusWithin:900,
    places:{
      field:{word:'placeField',at:[2.3601,48.9245]},
      porte:{word:'placePorte',at:[2.3562,48.9299],walk:[[2.3601,48.9245],[2.3590,48.9270],[2.3572,48.9290],[2.3562,48.9299]]},
      plaine:{word:'placePlaine',at:[2.3623,48.9179],walk:[[2.3601,48.9245],[2.3612,48.9215],[2.3623,48.9179]]},
      sdfStn:{word:'placeSdfStn',at:[2.3505,48.9177],walk:[[2.3601,48.9245],[2.3560,48.9215],[2.3520,48.9190],[2.3505,48.9177]]},
      // No official taxi or VTC zone: a street south of the closed perimeter, by the RER B.
      meet:{word:'placeMeet',at:[2.3600,48.9160],walk:[[2.3601,48.9245],[2.3612,48.9215],[2.3618,48.9180],[2.3600,48.9160]]},
      lot:{word:'placeLot',at:[2.3627,48.9233],walk:[[2.3601,48.9245],[2.3627,48.9233]]},
      union:{word:'placeUnion',at:[2.3470,48.8619]}, // Châtelet–Les Halles, the preset destination
    },
    railNames:[['RER.*\\bB\\b|^\\S+ B$|^B$','modeRerB'],['RER.*\\bD\\b|^\\S+ D$|^D$','modeRerD']],
    defaultModes:['m13','rerB','rerD','rideshare'], // Châtelet is 8 km: no walking
    modes:{
      // Line 13 to Saint-Lazare or Champs-Élysées, then a change: about 30 min to Châtelet.
      m13:{kind:'train',name:'modeM13',board:'porte',legMode:'SUBWAY|METRO',link:'idfm',walk:10,ride:[28,35],roads:[]},
      // RER B: Gare du Nord in 5 min, Châtelet in about 10. After big events RATP adds trains:
      // one every 4 min is assumed; an MI79/MI84 double unit holds about 2,000. Estimates.
      rerB:{kind:'rail',name:'modeRerB',board:'plaine',legMode:'RAIL|SUBURBAN|REGIONAL',link:'idfm',walk:10,ride:[10,14],
        every:4,seats:2000,share:.67,last:24*60+56,roads:[]},
      // RER D: Gare du Nord in 5 min, Châtelet in about 11; every 6 min assumed, about 1,800 a train.
      rerD:{kind:'rail',name:'modeRerD',board:'sdfStn',legMode:'RAIL|SUBURBAN|REGIONAL',link:'idfm',walk:15,ride:[11,15],
        every:6,seats:1800,share:.33,last:24*60+30,roads:[]},
      rideshare:{kind:'rideshare',name:'modeRideshare',board:'meet',walk:13,ride:[25,45],roads:[]},
      drive:{kind:'drive',name:'modeDrive',board:'lot',walk:6,ride:[25,45],roads:[]},
    },
    notices:[],
    // Île-de-France Mobilités traffic messages (PRIM, free key kept on the server, read through
    // the Render API). lines: IDFM line ids; at: words in a message that mean the stadium's own
    // station. A blocking message that names it, or names no station, closes that way.
    liveAlerts:{kind:'idfm',source:'Île-de-France Mobilités',url:API+'alerts/idfm',
      lines:{'line:IDFM:C01383':'m13','line:IDFM:C01743':'rerB','line:IDFM:C01728':'rerD'},
      at:{m13:/porte de paris|saint-denis/i,rerB:/la plaine|stade de france/i,rerD:/stade de france|saint-denis/i}},
    links:{
      idfm:'https://www.iledefrance-mobilites.fr/info-trafic',
      venue:'https://www.stadefrance.com/en/groups/practical-information/how-get-there',
    },
    linkWords:{idfm:'checkIdfm',venue:'checkVenue'},
    search:{box:'1.45,48.12,3.56,49.24',lat:48.86,lon:2.35},
    traffic:{meet:'sdf-meet',lot:'sdf-lot'},
    map:null,mapFile:'trip-map-paris.js?v=map-1',
    mapLabels:['Avenue Jules Rimet','Avenue du Président Wilson','Rue du Landy','Avenue Francis de Pressensé','Autoroute du Nord','Boulevard Anatole France'],
    events:null,
    roadData:false,
    words:{
      ...common({cityIn:['in Paris','巴黎','à Paris','en París','в Париже','في باريس'],
        area:['in the Paris region','巴黎地区','en Île-de-France','en la región de París','в Парижском регионе','في منطقة باريس'],
        dest:['Châtelet','夏特雷站','Châtelet','Châtelet','Шатле','شاتليه'],
        line:['Métro 13','地铁 13 号线','du métro 13','del metro 13','метро, линия 13','المترو 13'],
        data:['Île-de-France Mobilités','法兰西岛大区交通局','Île-de-France Mobilités','Île-de-France Mobilités','Île-de-France Mobilités','Île-de-France Mobilités'],
        crowds:sdfCrowds}),
      placeField:['Stade de France','法兰西体育场','Stade de France','Stade de France','«Стад де Франс»','ملعب فرنسا'],
      placeUnion:['Châtelet','夏特雷站','Châtelet','Châtelet','Шатле','شاتليه'],
      placePorte:['Saint-Denis–Porte de Paris (Métro 13)','圣但尼-巴黎门站（地铁 13 号线）','Saint-Denis–Porte de Paris (métro 13)','Saint-Denis–Porte de Paris (metro 13)','Сен-Дени — Порт-де-Пари (метро 13)','سان دوني–بورت دو باري (المترو 13)'],
      placePlaine:['La Plaine–Stade de France (RER B)','La Plaine–Stade de France 站（RER B）','La Plaine–Stade de France (RER B)','La Plaine–Stade de France (RER B)','Ла-Плен — Стад-де-Франс (RER B)','لا بلين–ستاد دو فرانس (RER B)'],
      placeSdfStn:['Stade de France–Saint-Denis (RER D)','Stade de France–Saint-Denis 站（RER D）','Stade de France–Saint-Denis (RER D)','Stade de France–Saint-Denis (RER D)','Стад-де-Франс — Сен-Дени (RER D)','ستاد دو فرانس–سان دوني (RER D)'],
      placeMeet:['Taxi or VTC pick-up south of the stadium, by the RER B','球场南侧、RER B 车站旁的出租车或网约车上车点','Prise en charge taxi ou VTC au sud du stade, près du RER B','Recogida de taxi o VTC al sur del estadio, junto al RER B','Посадка в такси к югу от стадиона, у RER B','نقطة ركوب سيارات الأجرة جنوب الملعب قرب RER B'],
      placeLot:['Stade de France car parks','法兰西体育场停车场','Parkings du Stade de France','Aparcamientos del Stade de France','Парковки «Стад де Франс»','مواقف ملعب فرنسا'],
      modeM13:['Métro line 13','地铁 13 号线','Métro ligne 13','Metro línea 13','Метро, линия 13','المترو الخط 13'],
      modeRerB:['RER B','RER B 线','RER B','RER B','RER B','RER B'],
      modeRerD:['RER D','RER D 线','RER D','RER D','RER D','RER D'],
      modeRideshare:['Taxi or VTC','出租车或网约车','Taxi ou VTC','Taxi o VTC','Такси','سيارة أجرة أو عبر تطبيق'],
      loading:['Checking the Métro, the RER and the weather…','正在查看地铁、RER 和天气…','Vérification du métro, du RER et de la météo…','Consultando el metro, el RER y el tiempo…','Проверяем метро, RER и погоду…','جارٍ التحقق من المترو وRER والطقس…'],
      streetcarTimes:['RER B and D frequencies after the event and their last trains are typical values','RER B、D 散场后的班次和末班时间为一般情况估计','Fréquences des RER B et D après l’événement et derniers trains : valeurs habituelles','Frecuencias del RER B y D tras el evento y últimos trenes: valores habituales','Частота RER B и D после события и последние поезда: обычные значения','تواتر RER B وD بعد الحدث وآخر رحلاتهما قيم معتادة'],
      meetNote:['There is no official taxi or VTC zone: the streets around the stadium close after events, so agree on a spot about 10 minutes away with your driver.','球场没有官方出租车或网约车区，散场后周边道路封闭，请和司机约在约 10 分钟步行外的地点。','Il n’y a pas de zone taxi ou VTC officielle : les rues autour du stade ferment après l’événement, convenez d’un point à 10 minutes à pied avec le chauffeur.','No hay zona oficial de taxis ni VTC: las calles alrededor del estadio se cierran tras el evento; acuerda un punto a unos 10 minutos a pie con el conductor.','Официальной стоянки такси нет: после события улицы вокруг стадиона закрыты, договоритесь с водителем о месте в 10 минутах ходьбы.','لا توجد منطقة رسمية لسيارات الأجرة: تُغلق الشوارع حول الملعب بعد الحدث، فاتفق مع السائق على نقطة تبعد نحو 10 دقائق سيرًا.'],
      alertFrom:['Service change ({source}, in French)','运营调整（{source}，法文原文）','Changement de service ({source})','Cambio de servicio ({source}, en francés)','Изменение движения ({source}, на французском)','تغيير في الخدمة ({source}، بالفرنسية)'],
      checkVenue:['Getting to the Stade de France','法兰西体育场交通指南','Venir au Stade de France','Cómo llegar al Stade de France','Как добраться до «Стад де Франс»','الوصول إلى ملعب فرنسا'],
      checkIdfm:['Île-de-France Mobilités traffic','法兰西岛交通运行信息','Info trafic Île-de-France Mobilités','Tráfico de Île-de-France Mobilités','Движение Île-de-France Mobilités','حركة Île-de-France Mobilités'],
    },
  };

  // LA Memorial Coliseum → 7th St/Metro Center. ---------------------------------------------
  const lacCrowds={full:77000,half:38000,small:15000};
  const losangeles={
    id:'coliseum-7th',
    venue:'losangeles',
    zone:'America/Los_Angeles',
    city:'losangeles',
    venueName:'Los Angeles Memorial Coliseum',
    crowds:lacCrowds,
    // About a quarter of fans by train or bus (LAist, Rams 2016); most of the rest drive. The
    // E/J and car/rideshare division is an estimate.
    split:{rail:22,eastbound:55,ttc:3,car:58,ride:9},
    // A 3-car E Line train: about 600–700 people when packed.
    cases:[{people:.85,release:30,goSeats:700},{people:1,release:15,goSeats:600}],
    road:{carRelease:120,carOccupancy:2.8,ridePickups:25,rideOccupancy:2,rideWait:12},
    train:'eline',railDirection:'east', // downtown is east of Expo Park/USC
    railEstimate:{every:12,until:25*60},
    // Game days: E Line trains about every 6 minutes (LAist), against 12 on a usual weekend.
    eventService:{every:6,minutes:90},
    // Streets next to the Coliseum close after games: no trip starting on a bus within 900 m
    // (the J Line, 1.6 km away on the Harbor Transitway, is its own way).
    noBusWithin:900,
    places:{
      field:{word:'placeField',at:[-118.2878,34.0139]},
      expo:{word:'placeExpo',at:[-118.2857,34.0182],walk:[[-118.2878,34.0139],[-118.2880,34.0160],[-118.2868,34.0178],[-118.2857,34.0182]]},
      jline:{word:'placeJline',at:[-118.2733,34.0217],walk:[[-118.2878,34.0139],[-118.2840,34.0170],[-118.2790,34.0200],[-118.2733,34.0217]]},
      meet:{word:'placeMeet',at:[-118.2915,34.0183],walk:[[-118.2878,34.0139],[-118.2900,34.0160],[-118.2915,34.0183]]},
      lot:{word:'placeLot',at:[-118.2850,34.0120],walk:[[-118.2878,34.0139],[-118.2850,34.0120]]},
      union:{word:'placeUnion',at:[-118.2587,34.0487]}, // 7th St/Metro Center, the preset destination
    },
    // The E Line as the route answers name it ("Metro E Line", a light rail "tram"), in the page's language.
    railNames:[['(^|\\s)E Line$|(^|\\s)E$','modeEline']],
    defaultModes:['eline','jline','rideshare'],
    modes:{
      // E Line to 7th St/Metro Center: 5 stops, about 12 minutes.
      eline:{kind:'train',name:'modeEline',board:'expo',legMode:'TRAM|SUBWAY|METRO|RAIL|LIGHT',link:'metro',walk:10,ride:[14,18],roads:[]},
      // J Line buses on the Harbor Transitway, every 10–15 min in the evening; a bus holds about 80.
      jline:{kind:'rail',name:'modeJline',board:'jline',legMode:'BUS',legRoute:'^J|910|950|Silver',link:'metro',walk:20,ride:[10,15],
        every:10,seats:80,share:1,last:25*60,roads:[]},
      rideshare:{kind:'rideshare',name:'modeRideshare',board:'meet',walk:9,ride:[15,35],roads:[]},
      drive:{kind:'drive',name:'modeDrive',board:'lot',walk:8,ride:[15,35],roads:[]},
    },
    notices:[],
    // LA Metro service alerts (go.metro.net, read through the Render API: no CORS there).
    // routes: GTFS route ids; stop: Expo Park/USC.
    liveAlerts:{kind:'lametro',source:'LA Metro',url:API+'alerts/lametro',routes:{'804':'eline','910':'jline','950':'jline'},stop:'80125'},
    links:{
      metro:'https://alerts.metro.net/',
      venue:'https://www.metro.net/riding/la-coliseum/',
    },
    linkWords:{metro:'checkLaMetro',venue:'checkVenue'},
    search:{box:'-118.95,33.70,-117.65,34.35',lat:34.05,lon:-118.25},
    traffic:{meet:'coliseum-meet',lot:'coliseum-lot'},
    map:null,mapFile:'trip-map-losangeles.js?v=map-1',
    mapLabels:['South Figueroa Street','Exposition Boulevard','South Vermont Avenue','Martin Luther King Junior Boulevard','Harbor Freeway','South Coliseum Drive'],
    events:null,
    roadData:false,
    words:{
      ...common({cityIn:['in Los Angeles','洛杉矶','à Los Angeles','en Los Ángeles','в Лос-Анджелесе','في لوس أنجلوس'],
        area:['in the Los Angeles area','洛杉矶地区','dans la région de Los Angeles','en la zona de Los Ángeles','в районе Лос-Анджелеса','في منطقة لوس أنجلوس'],
        dest:['7th St/Metro Center','7th St/Metro Center 站','7th St/Metro Center','7th St/Metro Center','7th St/Metro Center','7th St/Metro Center'],
        line:['E Line','E 线','de la ligne E','de la línea E','линия E','الخط E'],
        data:['LA Metro','洛杉矶 Metro ','LA Metro','LA Metro','LA Metro','LA Metro'],
        crowds:lacCrowds}),
      placeField:['LA Memorial Coliseum','洛杉矶纪念体育场','LA Memorial Coliseum','LA Memorial Coliseum','«Мемориал Колизеум»','ملعب لوس أنجلوس التذكاري'],
      placeUnion:['7th St/Metro Center','7th St/Metro Center 站','7th St/Metro Center','7th St/Metro Center','7th St/Metro Center','7th St/Metro Center'],
      placeExpo:['Expo Park/USC station','Expo Park/USC 站','Station Expo Park/USC','Estación Expo Park/USC','Станция Expo Park/USC','محطة Expo Park/USC'],
      placeJline:['37th St/USC (J Line)','37th St/USC 站（J 线）','37th St/USC (ligne J)','37th St/USC (línea J)','37th St/USC (линия J)','37th St/USC (الخط J)'],
      placeMeet:['Rideshare, Vermont Ave at Exposition Blvd','网约车点（Vermont Ave 与 Exposition Blvd 路口）','VTC, Vermont Ave et Exposition Blvd','VTC, Vermont Ave con Exposition Blvd','Такси, Vermont Ave и Exposition Blvd','سيارات التطبيق، Vermont Ave عند Exposition Blvd'],
      placeLot:['Exposition Park parking','博览会公园停车场','Parkings d’Exposition Park','Estacionamientos de Exposition Park','Парковки Exposition Park','مواقف Exposition Park'],
      modeEline:['Metro E Line','Metro E 线','Metro ligne E','Metro línea E','Metro, линия E','مترو الخط E'],
      modeJline:['Metro J Line bus','Metro J 线快速巴士','Bus Metro ligne J','Autobús Metro línea J','Автобус Metro, линия J','حافلة مترو الخط J'],
      modeRideshare:['Rideshare','网约车','VTC','VTC','Такси по приложению','سيارة عبر تطبيق'],
      loading:['Checking Metro trains and the weather…','正在查看 Metro 列车和天气…','Vérification des trains Metro et de la météo…','Consultando los trenes de Metro y el tiempo…','Проверяем поезда Metro и погоду…','جارٍ التحقق من قطارات المترو والطقس…'],
      streetcarTimes:['J Line frequency and last bus are typical values','J 线班次和末班时间为一般情况估计','Fréquence et dernier bus de la ligne J : valeurs habituelles','Frecuencia y último autobús de la línea J: valores habituales','Частота и последний автобус линии J: обычные значения','تواتر الخط J وآخر حافلة قيم معتادة'],
      meetNote:['The rideshare point used for big events in Exposition Park. Streets next to the Coliseum close after games.','博览会公园大型活动使用的网约车点；比赛后纪念体育场旁的道路会封闭。','Le point VTC utilisé lors des grands événements à Exposition Park. Les rues proches du Coliseum ferment après les matchs.','El punto de VTC de los grandes eventos en Exposition Park. Las calles junto al Coliseum se cierran tras los partidos.','Точка посадки на крупных событиях в Exposition Park. Улицы у «Колизеума» после матчей закрыты.','نقطة سيارات التطبيق في الفعاليات الكبيرة بـ Exposition Park. تُغلق الشوارع المجاورة بعد المباريات.'],
      alertFrom:['Service change ({source})','运营调整（{source}，英文原文）','Changement de service ({source}, en anglais)','Cambio de servicio ({source}, en inglés)','Изменение движения ({source}, на английском)','تغيير في الخدمة ({source}، بالإنجليزية)'],
      eventTrains:['{mode}: trains every 6 minutes after the game assumed (estimate)','{mode}：按赛后每 6 分钟一班估计','{mode} : un train toutes les 6 minutes après le match supposé (estimation)','{mode}: se supone un tren cada 6 minutos tras el partido (estimación)','{mode}: после матча поезда каждые 6 минут (оценка)','{mode}: يُفترض قطار كل 6 دقائق بعد المباراة (تقدير)'],
      checkVenue:['Go Metro to the Coliseum','乘 Metro 去纪念体育场','Aller au Coliseum en Metro','Ir en Metro al Coliseum','На Metro до «Колизеума»','بالمترو إلى الكولوسيوم'],
      checkLaMetro:['LA Metro service alerts','LA Metro 运营公告','Alertes LA Metro','Avisos de LA Metro','Оповещения LA Metro','تنبيهات LA Metro'],
    },
  };

  // Kai Tak Stadium → Central. ----------------------------------------------------------------
  const ktCrowds={full:50000,half:25000,small:10000};
  const hongkong={
    id:'kaitak-central',
    venue:'hongkong',
    zone:'Asia/Hong_Kong',
    city:'hongkong',
    venueName:'Kai Tak Stadium',
    crowds:ktCrowds,
    // More than half by MTR (MTR, 2025); special buses most of the rest; taxi and car estimates.
    split:{rail:35,eastbound:60,ttc:25,car:5,ride:7},
    // An 8-car Tuen Ma Line train holds about 2,300; trains arrive part full: 1,200–1,500 board.
    cases:[{people:.85,release:30,goSeats:1500},{people:1,release:15,goSeats:1200}],
    road:{carRelease:20,carOccupancy:2.5,ridePickups:12,rideOccupancy:2.5,rideWait:15},
    train:'tml',railDirection:'east', // the MTR headways are the same both ways (an estimate either way)
    // The MTR publishes headways, not times: about 2.5 minutes after events (Government, 2025).
    railEstimate:{every:3,until:24*60+50},
    places:{
      field:{word:'placeField',at:[114.1974,22.3222]},
      suw:{word:'placeSuw',at:[114.1910,22.3262],walk:[[114.1974,22.3222],[114.1950,22.3240],[114.1925,22.3255],[114.1910,22.3262]]},
      kaitak:{word:'placeKaiTak',at:[114.1990,22.3303],walk:[[114.1974,22.3222],[114.1990,22.3250],[114.1995,22.3280],[114.1990,22.3303]]},
      meet:{word:'placeMeet',at:[114.1935,22.3238],walk:[[114.1974,22.3222],[114.1955,22.3232],[114.1935,22.3238]]},
      lot:{word:'placeLot',at:[114.1990,22.3215],walk:[[114.1974,22.3222],[114.1990,22.3215]]},
      union:{word:'placeUnion',at:[114.1580,22.2819]}, // Central, the preset destination
    },
    // MTR lines as the route answers name them (TML, EAL…), in the page's language.
    railNames:[['(^|\\s)TML$','modeTml'],['(^|\\s)EAL$','modeEal'],['(^|\\s)TWL$','modeTwl'],['(^|\\s)ISL$','modeIsl'],['(^|\\s)KTL$','modeKtl']],
    defaultModes:['tml','kaitak','rideshare'],
    modes:{
      // Tuen Ma Line to Hung Hom, East Rail Line to Admiralty, Tsuen Wan Line to Central: about 20 min.
      tml:{kind:'train',name:'modeTml',board:'suw',legMode:'SUBWAY|METRO|RAIL',link:'mtr',walk:10,ride:[20,26],roads:[]},
      kaitak:{kind:'rail',name:'modeKaiTak',board:'kaitak',legMode:'SUBWAY|METRO|RAIL',link:'mtr',walk:15,ride:[22,28],
        every:3,seats:1300,share:1,last:24*60+45,roads:[]},
      rideshare:{kind:'rideshare',name:'modeRideshare',board:'meet',walk:8,ride:[20,35],roads:[]},
      drive:{kind:'drive',name:'modeDrive',board:'lot',walk:8,ride:[20,35],roads:[]},
    },
    notices:[],
    // Transport Department special traffic news (free, no key, any web page): only messages
    // about the roads round the park, shown as notices; the MTR has no open status feed.
    liveAlerts:{kind:'hktd',source:'Transport Department',modes:['rideshare','drive'],
      near:/kai tak|啟德|宋皇臺|sung wong toi|太子道東|prince edward road east|承啟道|shing kai/i,
      url:{en:'https://resource.data.one.gov.hk/td/en/specialtrafficnews.xml',zh:'https://resource.data.one.gov.hk/td/tc/specialtrafficnews.xml'}},
    links:{
      mtr:'https://www.mtr.com.hk/en/customer/main/index.html',
      td:'https://www.td.gov.hk/en/special_news/spnews.htm',
      venue:'https://www.kaitaksportspark.com.hk/',
    },
    linkWords:{mtr:'checkMtr',td:'checkTd',venue:'checkVenue'},
    search:{box:'113.82,22.15,114.45,22.57',lat:22.30,lon:114.17},
    traffic:{meet:'kaitak-meet',lot:'kaitak-lot'},
    map:null,mapFile:'trip-map-hongkong.js?v=map-1',
    mapLabels:['宋皇臺道 Sung Wong Toi Road','承啟道 Shing Kai Road','太子道東 Prince Edward Road East','馬頭角道 Ma Tau Kok Road','土瓜灣道 To Kwa Wan Road','承豐道 Shing Fung Road'],
    events:null,
    roadData:false,
    words:{
      ...common({cityIn:['in Hong Kong','香港','à Hong Kong','en Hong Kong','в Гонконге','في هونغ كونغ'],
        area:['in Hong Kong','香港','à Hong Kong','en Hong Kong','в Гонконге','في هونغ كونغ'],
        dest:['Central','中环','Central','Central','Централ','سنترال'],
        line:['Tuen Ma Line','屯马线','de la ligne Tuen Ma','de la línea Tuen Ma','линия Tuen Ma','خط Tuen Ma'],
        data:['MTR and Citybus','港铁和巴士','MTR et bus','MTR y autobuses','MTR и автобусов','MTR والحافلات'],
        crowds:ktCrowds}),
      placeField:['Kai Tak Stadium','启德主场馆','Stade de Kai Tak','Estadio de Kai Tak','Стадион «Кай Так»','ملعب كاي تاك'],
      placeUnion:['Central','中环','Central','Central','Централ','سنترال'],
      placeSuw:['Sung Wong Toi station','宋皇台站','Station Sung Wong Toi','Estación Sung Wong Toi','Станция Sung Wong Toi','محطة Sung Wong Toi'],
      placeKaiTak:['Kai Tak station','启德站','Station Kai Tak','Estación Kai Tak','Станция Kai Tak','محطة Kai Tak'],
      placeMeet:['Taxis, Sung Wong Toi Road pick-up area','宋皇台道上落客区（的士）','Taxis, aire de prise en charge de Sung Wong Toi Road','Taxis, zona de recogida de Sung Wong Toi Road','Такси, площадка Sung Wong Toi Road','سيارات الأجرة، منطقة Sung Wong Toi Road'],
      placeLot:['Kai Tak Sports Park car park','启德体育园停车场','Parking du Kai Tak Sports Park','Aparcamiento del Kai Tak Sports Park','Парковка Kai Tak Sports Park','موقف Kai Tak Sports Park'],
      modeTml:['MTR Tuen Ma Line','港铁屯马线','MTR ligne Tuen Ma','MTR línea Tuen Ma','MTR, линия Tuen Ma','MTR خط Tuen Ma'],
      modeEal:['MTR East Rail Line','港铁东铁线','MTR ligne East Rail','MTR línea East Rail','MTR, линия East Rail','MTR خط East Rail'],
      modeTwl:['MTR Tsuen Wan Line','港铁荃湾线','MTR ligne Tsuen Wan','MTR línea Tsuen Wan','MTR, линия Tsuen Wan','MTR خط Tsuen Wan'],
      modeIsl:['MTR Island Line','港铁港岛线','MTR ligne Island','MTR línea Island','MTR, линия Island','MTR خط Island'],
      modeKtl:['MTR Kwun Tong Line','港铁观塘线','MTR ligne Kwun Tong','MTR línea Kwun Tong','MTR, линия Kwun Tong','MTR خط Kwun Tong'],
      modeKaiTak:['MTR from Kai Tak station','港铁（启德站上车）','MTR depuis Kai Tak','MTR desde Kai Tak','MTR со станции Kai Tak','MTR من محطة Kai Tak'],
      modeRideshare:['Taxi','的士','Taxi','Taxi','Такси','سيارة أجرة'],
      loading:['Checking the MTR, roads and the weather…','正在查看港铁、道路和天气…','Vérification du MTR, des routes et de la météo…','Consultando el MTR, las carreteras y el tiempo…','Проверяем MTR, дороги и погоду…','جارٍ التحقق من MTR والطرق والطقس…'],
      streetcarTimes:['MTR trains after events: about every 2.5 minutes (Government notice), times are estimates','港铁散场后约 2.5 分钟一班（政府公告），具体时间为估计','Trains MTR après l’événement : environ toutes les 2,5 minutes (avis officiel), horaires estimés','Trenes del MTR tras el evento: cada 2,5 minutos aprox. (aviso oficial), horarios estimados','Поезда MTR после события: примерно каждые 2,5 минуты (по данным правительства), время оценочное','قطارات MTR بعد الحدث: نحو كل 2.5 دقيقة (إشعار حكومي)، والأوقات تقديرية'],
      meetNote:['Taxis wait at the Sung Wong Toi Road pick-up area; special buses leave from there too. Queues are long after big events.','的士在宋皇台道上落客区等候，特别巴士也在这里开出；大型活动后排队较长。','Les taxis attendent à l’aire de Sung Wong Toi Road, d’où partent aussi les bus spéciaux. Longues files après les grands événements.','Los taxis esperan en la zona de Sung Wong Toi Road, de donde salen también los autobuses especiales. Colas largas tras grandes eventos.','Такси ждут на площадке Sung Wong Toi Road, оттуда же идут специальные автобусы. После крупных событий очереди длинные.','تنتظر سيارات الأجرة في منطقة Sung Wong Toi Road، ومنها تنطلق الحافلات الخاصة. الطوابير طويلة بعد الفعاليات الكبيرة.'],
      alertFrom:['Traffic news ({source})','交通消息（{source}）','Info routière ({source}, en anglais)','Noticias de tráfico ({source}, en inglés)','Дорожные новости ({source}, на английском)','أخبار المرور ({source}، بالإنجليزية)'],
      checkVenue:['Getting to Kai Tak Sports Park','启德体育园交通指南','Venir au Kai Tak Sports Park','Cómo llegar al Kai Tak Sports Park','Как добраться до Kai Tak Sports Park','الوصول إلى Kai Tak Sports Park'],
      checkMtr:['MTR service updates','港铁服务信息','Info service MTR','Servicio del MTR','Работа MTR','خدمة MTR'],
      checkTd:['Transport Department traffic news','运输署特别交通消息','Info routière du Transport Department','Tráfico del Transport Department','Дорожные новости Transport Department','أخبار المرور من دائرة النقل'],
    },
  };

  // Japan National Stadium → Shinjuku. -------------------------------------------------------
  const tkCrowds={full:68000,half:34000,small:15000};
  const tokyo={
    id:'kokuritsu-shinjuku',
    venue:'tokyo',
    zone:'Asia/Tokyo',
    city:'tokyo',
    venueName:'Japan National Stadium',
    crowds:tkCrowds,
    // No spectator parking: nearly everyone by train or on foot. The split between the Ōedo
    // Line, JR and the Ginza Line is not published: estimates.
    split:{rail:22,eastbound:50,ttc:65,car:2,ride:3},
    // An 8-car Ōedo train (small cars) holds about 800–900 packed.
    cases:[{people:.85,release:30,goSeats:900},{people:1,release:15,goSeats:800}],
    road:{carRelease:10,carOccupancy:2.5,ridePickups:10,rideOccupancy:2,rideWait:15},
    train:'oedo',railDirection:'east', // Shinjuku-bound (Tochōmae, Hikarigaoka) trains are 'east' in the Toei data window
    railEstimate:{every:5,until:24*60+30},
    places:{
      field:{word:'placeField',at:[139.7147,35.6779]},
      oedo:{word:'placeOedo',at:[139.7139,35.6801],walk:[[139.7147,35.6779],[139.7130,35.6795],[139.7139,35.6801]]},
      sendagaya:{word:'placeSendagaya',at:[139.7112,35.6812],walk:[[139.7147,35.6779],[139.7128,35.6798],[139.7112,35.6812]]},
      gaiemmae:{word:'placeGaiemmae',at:[139.7173,35.6706],walk:[[139.7147,35.6779],[139.7160,35.6745],[139.7173,35.6706]]},
      meet:{word:'placeMeet',at:[139.7135,35.6760],walk:[[139.7147,35.6779],[139.7135,35.6760]]},
      lot:{word:'placeLot',at:[139.7180,35.6765],walk:[[139.7147,35.6779],[139.7180,35.6765]]},
      union:{word:'placeUnion',at:[139.7006,35.6896]}, // Shinjuku, the preset destination
    },
    // Lines as the route answers name them (E, G, JB, JY…), in the page's language.
    railNames:[['(^|\\s)E$','modeOedo'],['(^|\\s)G$','modeGinza'],['(^|\\s)M$','modeMarunouchi'],['(^|\\s)JB$','modeJr'],['(^|\\s)JY$','modeYamanote']],
    defaultModes:['oedo','jr','ginza','rideshare'],
    modes:{
      // Ōedo Line: Kokuritsu-Kyōgijō → Yoyogi → Shinjuku, about 5 min.
      oedo:{kind:'train',name:'modeOedo',board:'oedo',legMode:'SUBWAY|METRO',link:'toei',walk:5,ride:[6,9],roads:[]},
      // JR Chūō-Sōbu local from Sendagaya: Yoyogi, Shinjuku, about 5 min; every 4 min, a 10-car
      // E231 about 1,500 packed. Estimates.
      jr:{kind:'rail',name:'modeJr',board:'sendagaya',legMode:'RAIL|SUBURBAN|REGIONAL',link:'jr',walk:7,ride:[5,8],
        every:4,seats:1500,share:.65,last:24*60+30,roads:[]},
      // Ginza Line from Gaiemmae, change at Akasaka-mitsuke for the Marunouchi Line: about 20 min.
      ginza:{kind:'rail',name:'modeGinza',board:'gaiemmae',legMode:'SUBWAY|METRO',link:'metro',walk:12,ride:[18,24],
        every:3,seats:700,share:.35,last:24*60+20,roads:[]},
      rideshare:{kind:'rideshare',name:'modeRideshare',board:'meet',walk:6,ride:[12,25],roads:[]},
      drive:{kind:'drive',name:'modeDrive',board:'lot',walk:8,ride:[12,25],roads:[]},
    },
    notices:[],
    // Train information now (ODPT): Toei from the public API (free, no key, any web page); JR East
    // (Chūō-Sōbu local at Sendagaya) and Tokyo Metro (Ginza Line at Gaiemmae) from the developer API
    // through the Render API, which keeps the key (ODPT_KEY). stations: the stadium's own stop per way.
    liveAlerts:{kind:'odpt',source:'Toei',railways:{'odpt.Railway:Toei.Oedo':'oedo'},
      url:'https://api-public.odpt.org/api/v4/odpt:TrainInformation?odpt:operator=odpt.Operator:Toei',
      stations:{oedo:'国立競技場',jr:'千駄ケ谷',ginza:'外苑前'},
      // Stations in order, to tell whether "A～B駅間" takes in the stadium's own (the Ōedo Line is a
      // loop, so there only a message naming Kokuritsu-Kyōgijō or no section closes it).
      lineStations:{
        jr:'三鷹 吉祥寺 西荻窪 荻窪 阿佐ケ谷 高円寺 中野 東中野 大久保 新宿 代々木 千駄ケ谷 信濃町 四ツ谷 市ケ谷 飯田橋 水道橋 御茶ノ水 秋葉原 浅草橋 両国 錦糸町 亀戸 平井 新小岩 小岩 市川 本八幡 下総中山 西船橋 船橋 東船橋 津田沼 幕張本郷 幕張 新検見川 稲毛 西千葉 千葉'.split(' '),
        ginza:'渋谷 表参道 外苑前 青山一丁目 赤坂見附 溜池山王 虎ノ門 新橋 銀座 京橋 日本橋 三越前 神田 末広町 上野広小路 上野 稲荷町 田原町 浅草'.split(' '),
      },
      keyed:{url:API+'alerts/odpt',source:'Toei, JR East, Tokyo Metro',
        railways:[['^odpt\\.Railway:JR-East\\.Chuo.?Sobu','jr'],['^odpt\\.Railway:TokyoMetro\\.Ginza$','ginza']]}},
    links:{
      toei:'https://www.kotsu.metro.tokyo.jp/subway/',
      jr:'https://traininfo.jreast.co.jp/train_info/kanto.aspx',
      metro:'https://www.tokyometro.jp/unkou/',
      venue:'https://www.jpnsport.go.jp/kokuritu/',
    },
    linkWords:{toei:'checkToei',jr:'checkJrEast',metro:'checkTokyoMetro',venue:'checkVenue'},
    search:{box:'138.90,35.40,140.10,35.95',lat:35.68,lon:139.76},
    traffic:{meet:'kokuritsu-meet',lot:'kokuritsu-lot'},
    map:null,mapFile:'trip-map-tokyo.js?v=map-1',
    mapLabels:['外苑西通り','明治通り','青山通り','外苑東通り','首都高速4号新宿線','東京都道414号四谷角筈線'],
    events:null,
    roadData:false,
    words:{
      ...common({cityIn:['in Tokyo','东京','à Tokyo','en Tokio','в Токио','في طوكيو'],
        area:['in the Tokyo area','东京地区','dans la région de Tokyo','en la zona de Tokio','в районе Токио','في منطقة طوكيو'],
        dest:['Shinjuku','新宿站','Shinjuku','Shinjuku','Синдзюку','شينجوكو'],
        line:['Ōedo Line','大江户线','de la ligne Ōedo','de la línea Ōedo','линия Оэдо','خط Ōedo'],
        data:['Toei and JR','都营和 JR ','Toei et JR','Toei y JR','Toei и JR','Toei وJR'],
        crowds:tkCrowds}),
      placeField:['Japan National Stadium','日本国立竞技场','Stade national du Japon','Estadio Nacional de Japón','Национальный стадион Японии','الملعب الوطني الياباني'],
      placeUnion:['Shinjuku','新宿站','Shinjuku','Shinjuku','Синдзюку','شينجوكو'],
      placeOedo:['Kokuritsu-Kyōgijō station (Ōedo Line)','国立竞技场站（大江户线）','Station Kokuritsu-Kyōgijō (ligne Ōedo)','Estación Kokuritsu-Kyōgijō (línea Ōedo)','Станция Кокурицу-Кёгидзё (линия Оэдо)','محطة Kokuritsu-Kyōgijō (خط Ōedo)'],
      placeSendagaya:['JR Sendagaya station','JR 千驮谷站','Gare JR de Sendagaya','Estación JR Sendagaya','Станция JR Сэндагая','محطة JR سينداغايا'],
      placeGaiemmae:['Gaiemmae station (Ginza Line)','外苑前站（银座线）','Station Gaiemmae (ligne Ginza)','Estación Gaiemmae (línea Ginza)','Станция Гайэммаэ (линия Гиндза)','محطة Gaiemmae (خط Ginza)'],
      placeMeet:['Taxis on Gaien-nishi-dōri, south of the stadium','球场南侧外苑西通的出租车','Taxis sur Gaien-nishi-dōri, au sud du stade','Taxis en Gaien-nishi-dōri, al sur del estadio','Такси на Гайэн-ниси-дори, к югу от стадиона','سيارات الأجرة في Gaien-nishi-dōri جنوب الملعب'],
      placeLot:['Paid car parks near Jingū Gaien','神宫外苑附近收费停车场','Parkings payants près de Jingū Gaien','Aparcamientos de pago junto a Jingū Gaien','Платные парковки у Дзингу-Гайэн','مواقف مدفوعة قرب Jingū Gaien'],
      modeOedo:['Toei Ōedo Line','都营大江户线','Ligne Toei Ōedo','Línea Toei Ōedo','Линия Тоэй Оэдо','خط Toei Ōedo'],
      modeJr:['JR Chūō-Sōbu Line (local)','JR 中央・总武线（各站停车）','Ligne JR Chūō-Sōbu (omnibus)','Línea JR Chūō-Sōbu (local)','Линия JR Тюо-Собу (местная)','خط JR Chūō-Sōbu (محلي)'],
      modeGinza:['Tokyo Metro Ginza Line','东京地铁银座线','Ligne Ginza du métro de Tokyo','Línea Ginza del metro de Tokio','Линия Гиндза токийского метро','خط Ginza لمترو طوكيو'],
      modeMarunouchi:['Tokyo Metro Marunouchi Line','东京地铁丸之内线','Ligne Marunouchi du métro de Tokyo','Línea Marunouchi del metro de Tokio','Линия Маруноути токийского метро','خط Marunouchi لمترو طوكيو'],
      modeYamanote:['JR Yamanote Line','JR 山手线','Ligne JR Yamanote','Línea JR Yamanote','Линия JR Яманотэ','خط JR Yamanote'],
      modeRideshare:['Taxi','出租车','Taxi','Taxi','Такси','سيارة أجرة'],
      loading:['Checking the Ōedo Line, JR and the weather…','正在查看大江户线、JR 和天气…','Vérification de la ligne Ōedo, de JR et de la météo…','Consultando la línea Ōedo, JR y el tiempo…','Проверяем линию Оэдо, JR и погоду…','جارٍ التحقق من خط Ōedo وJR والطقس…'],
      streetcarTimes:['JR and Ginza Line frequencies and last trains are typical values','JR 和银座线的班次、末班时间为一般情况估计','Fréquences et derniers trains JR et ligne Ginza : valeurs habituelles','Frecuencias y últimos trenes de JR y la línea Ginza: valores habituales','Частота и последние поезда JR и линии Гиндза: обычные значения','تواتر قطارات JR وخط Ginza وآخر رحلاتها قيم معتادة'],
      meetNote:['There is no spectator taxi rank: roads next to the stadium are busy after events, so walk out to Gaien-nishi-dōri.','球场没有观众专用出租车站，散场后周边道路拥挤，请走到外苑西通再打车。','Pas de station de taxis pour les spectateurs : les rues voisines sont saturées après l’événement, marchez jusqu’à Gaien-nishi-dōri.','No hay parada de taxis para el público: las calles cercanas se saturan tras el evento; camina hasta Gaien-nishi-dōri.','Стоянки такси для зрителей нет: после события улицы рядом забиты, выйдите на Гайэн-ниси-дори.','لا يوجد موقف سيارات أجرة للجمهور: الطرق المجاورة مزدحمة بعد الحدث، فامشِ إلى Gaien-nishi-dōri.'],
      alertFrom:['Service change ({source}, in Japanese)','运营调整（{source}，日文原文）','Changement de service ({source}, en japonais)','Cambio de servicio ({source}, en japonés)','Изменение движения ({source}, на японском)','تغيير في الخدمة ({source}، باليابانية)'],
      checkVenue:['Getting to the National Stadium','国立竞技场交通指南','Venir au Stade national','Cómo llegar al Estadio Nacional','Как добраться до Национального стадиона','الوصول إلى الملعب الوطني'],
      checkToei:['Toei Subway service','都营地铁运行信息','Service du métro Toei','Servicio del metro Toei','Работа метро Тоэй','خدمة مترو Toei'],
      checkJrEast:['JR East service','JR 东日本运行信息','Service JR East','Servicio de JR East','Работа JR East','خدمة JR East'],
      checkTokyoMetro:['Tokyo Metro service','东京地铁运行信息','Service du métro de Tokyo','Servicio del metro de Tokio','Работа токийского метро','خدمة مترو طوكيو'],
    },
  };

  return {paris,losangeles,hongkong,tokyo,common};
})();
if(typeof module!=='undefined')module.exports=CityTripWorldVenues;

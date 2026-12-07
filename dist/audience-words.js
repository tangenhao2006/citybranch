'use strict';

// Plain words for event-goers (the attendee page, P1). The planner pages talk about plans,
// cases, headways and feed coverage; a fan leaving BMO Field wants to know when to leave,
// where to get on, how long the wait is and when they will get there. GLOSSARY.md lists
// which planner term each of these replaces. Translations are drafted, not native-reviewed.
// Languages: en, zh, fr, es, ru, ar (same order as everywhere else).
const CityAudienceWords=(()=>{
  const languages=['en','zh','fr','es','ru','ar'];
  const words={
    // The three questions the first screen answers
    whenToLeave:['When should I leave?','什么时候走？','Quand partir ?','¿Cuándo salir?','Когда уходить?','متى أغادر؟'],
    howToGo:['How should I get there?','怎么走？','Comment y aller ?','¿Cómo llegar?','Как добираться?','كيف أصل؟'],
    whereToBoard:['Where do I get on?','去哪里上车？','Où monter ?','¿Dónde subo?','Где садиться?','من أين أركب؟'],
    // Result card
    leaveAt:['Leave at {time}','{time} 出发','Partir à {time}','Sal a las {time}','Выходите в {time}','غادر عند {time}'],
    leaveNow:['Leave now','现在就走','Partez maintenant','Sal ahora','Выходите сейчас','غادر الآن'],
    waitMinutes:['Wait {n} min, then go','再等 {n} 分钟再走','Attendez {n} min avant de partir','Espera {n} min y sal','Подождите {n} мин и выходите','انتظر {n} د ثم غادر'],
    lineNow:['Leaving now: about {n} min in line','现在走要排约 {n} 分钟','En partant maintenant : environ {n} min d’attente','Si sales ahora: unas {n} min de cola','Если выйти сейчас: около {n} мин в очереди','إذا غادرت الآن: نحو {n} د في الطابور'],
    waitTradeoff:['Wait {wait} min: {saved} min less in line, home {later} min later','多等 {wait} 分钟：少排 {saved} 分钟，晚到 {later} 分钟','Attendre {wait} min : {saved} min de file en moins, arrivée {later} min plus tard','Esperar {wait} min: {saved} min menos de cola, llegas {later} min más tarde','Подождать {wait} мин: на {saved} мин меньше в очереди, дома на {later} мин позже','انتظر {wait} د: {saved} د أقل في الطابور، وتصل بعد {later} د'],
    arriveBetween:['Arrive between {from} and {to}','预计 {from}–{to} 到达','Arrivée entre {from} et {to}','Llegada entre las {from} y las {to}','Прибытие между {from} и {to}','الوصول بين {from} و{to}'],
    boardAt:['Get on at {place}','在{place}上车','Montez à {place}','Sube en {place}','Садитесь: {place}','اركب من {place}'],
    walkTo:['{n} min walk to {place}','步行 {n} 分钟到{place}','{n} min à pied jusqu’à {place}','{n} min a pie hasta {place}','{n} мин пешком до {place}','{n} د سيرًا إلى {place}'],
    longestWait:['Longest wait: {step}','最久的一段：{step}','Attente la plus longue : {step}','Espera más larga: {step}','Дольше всего: {step}','أطول انتظار: {step}'],
    backup:['If that is full or closed','如果走不通','Si c’est plein ou fermé','Si está lleno o cerrado','Если не получится','إذا كان ممتلئًا أو مغلقًا'],
    // Steps and ways to travel
    stepWalk:['walking out','走出场馆','la sortie à pied','salir a pie','выход пешком','الخروج سيرًا'],
    stepQueue:['the line to board','排队上车','la file pour monter','la cola para subir','очередь на посадку','طابور الركوب'],
    stepRide:['the ride','坐车','le trajet','el viaje','поездка','الرحلة'],
    modeTrain:['GO train','GO 火车','Train GO','Tren GO','Поезд GO','قطار GO'],
    modeStreetcar:['TTC streetcar','TTC 有轨电车','Tramway TTC','Tranvía TTC','Трамвай TTC','ترام TTC'],
    modeWalk:['Walk','步行','À pied','A pie','Пешком','سيرًا'],
    modeRideshare:['Rideshare','网约车','VTC','Vehículo con conductor','Такси по приложению','سيارة أجرة عبر تطبيق'],
    modeDrive:['Drive','自驾','Voiture','Coche propio','На своей машине','سيارة خاصة'],
    modeShuttle:['Event shuttle','接驳巴士','Navette de l’événement','Autobús lanzadera','Шаттл','حافلة الفعالية'],
    // Warnings
    lastTrain:['Last train {time}: you may miss it','末班车 {time}：可能赶不上','Dernier train {time} : vous risquez de le manquer','Último tren {time}: puede que no llegues','Последний поезд в {time}: можете не успеть','آخر قطار {time}: قد يفوتك'],
    noService:['{mode} is not running today','{mode}今天停运','{mode} ne circule pas aujourd’hui','{mode} no funciona hoy','{mode} сегодня не ходит','{mode} لا يعمل اليوم'],
    roadClosed:['Road closed nearby: {road}','附近封路：{road}','Route fermée à proximité : {road}','Calle cortada cerca: {road}','Рядом перекрыта дорога: {road}','طريق مغلق قريبًا: {road}'],
    estimate:['Estimate','估计','Estimation','Estimación','Оценка','تقدير'],
    // Where the numbers come from (one line per source)
    updated:['Updated {time}','更新于 {time}','Mis à jour à {time}','Actualizado a las {time}','Обновлено в {time}','حُدّث عند {time}'],
    timetable:['Official timetable','官方时刻表','Horaire officiel','Horario oficial','Официальное расписание','الجدول الرسمي'],
    timetablePartial:['Timetable covers only part of the trip','时刻表只覆盖部分时间','L’horaire ne couvre qu’une partie du trajet','El horario solo cubre parte del viaje','Расписание покрывает только часть пути','الجدول يغطي جزءًا من الرحلة فقط'],
    timetableNotYet:['Timetable for this day is not out yet','这一天的时刻表还没公布','L’horaire de ce jour n’est pas encore publié','El horario de ese día aún no se ha publicado','Расписание на этот день ещё не опубликовано','لم يُنشر جدول هذا اليوم بعد'],
    everyFewMinutes:['Trains about every {n} min (estimate)','大约每 {n} 分钟一班（估计）','Un train toutes les {n} min environ (estimation)','Un tren cada {n} min aprox. (estimación)','Поезд примерно каждые {n} мин (оценка)','قطار كل {n} د تقريبًا (تقدير)'],
    forecast:['Weather forecast','天气预报','Prévisions météo','Pronóstico del tiempo','Прогноз погоды','توقعات الطقس'],
    forecastPartial:['Forecast covers only part of the evening','预报只覆盖部分时间','Les prévisions ne couvrent qu’une partie de la soirée','El pronóstico solo cubre parte de la noche','Прогноз покрывает только часть вечера','التوقعات تغطي جزءًا من المساء فقط'],
    forecastNotYet:['Too far ahead for a forecast: typical weather for the season','离现在太远，还没有预报：按往年同期天气估计','Trop loin pour une prévision : météo habituelle de la saison','Demasiado lejos para un pronóstico: tiempo típico de la época','Слишком рано для прогноза: обычная погода для сезона','ما زال الموعد بعيدًا عن التوقعات: طقس معتاد لهذا الموسم'],
    roadsChecked:['Road closures checked','已查看封路信息','Fermetures de routes vérifiées','Cortes de calles revisados','Перекрытия дорог проверены','تم التحقق من إغلاق الطرق'],
    noData:['No live data right now: using typical values','暂时拿不到实时数据：按一般情况估计','Pas de données en direct pour l’instant : valeurs habituelles','Sin datos en vivo ahora: valores habituales','Сейчас нет данных: используем обычные значения','لا توجد بيانات حية الآن: نستخدم قيمًا معتادة'],
    // The attendee page itself (trip.html)
    pageTitle:['After-event travel helper','散场出行助手','Rentrer après l’événement','Volver tras el evento','Как уехать после события','مساعد التنقل بعد الفعالية'],
    pageLead:['BMO Field → Union Station: how to go, when to leave, how long it takes.','BMO 球场 → 联合车站：怎么走、什么时候走、要多久。','BMO Field → Union Station : comment y aller, quand partir, combien de temps.','BMO Field → Union Station: cómo ir, cuándo salir y cuánto tarda.','BMO Филд → Юнион: как ехать, когда выходить и сколько времени это займёт.','ملعب BMO ← محطة يونيون: كيف تذهب، ومتى تغادر، وكم يستغرق ذلك.'],
    plannerLink:['Planner version','策划者版','Version organisateurs','Versión para organizadores','Версия для организаторов','نسخة المنظمين'],
    language:['Language','语言','Langue','Idioma','Язык','اللغة'],
    fieldEvent:['Event','场次','Événement','Evento','Событие','الفعالية'],
    customTime:['Enter the end time myself','自己填散场时间','Saisir l’heure de fin','Escribir la hora de fin','Указать время окончания','أدخل وقت الانتهاء بنفسي'],
    fieldDate:['Date','日期','Date','Fecha','Дата','التاريخ'],
    fieldEnd:['Ends at','散场时间','Fin à','Termina a las','Окончание в','ينتهي عند'],
    fieldTo:['To','目的地','Destination','Destino','Куда','إلى'],
    fieldCrowd:['How full','上座情况','Affluence','Asistencia','Заполненность','مدى الامتلاء'],
    crowdFull:['Full stadium (about 30,000)','满场（约 3 万人）','Stade plein (environ 30 000)','Estadio lleno (unas 30 000)','Полный стадион (около 30 000)','ملعب ممتلئ (نحو 30٬000)'],
    crowdHalf:['About half full (15,000)','大约一半（1.5 万人）','À moitié plein (15 000)','Medio lleno (15 000)','Наполовину (15 000)','نصف ممتلئ تقريبًا (15٬000)'],
    crowdSmall:['Small crowd (6,000)','人不多（6 千人）','Petite foule (6 000)','Poco público (6 000)','Немного людей (6 000)','حضور قليل (6٬000)'],
    drove:['I came by car','我开车来的','Je suis venu en voiture','Vine en coche','Я приехал на машине','جئت بالسيارة'],
    loading:['Checking trains, streetcars and the weather…','正在查看火车、电车和天气…','Vérification des trains, tramways et de la météo…','Consultando trenes, tranvías y el tiempo…','Проверяем поезда, трамваи и погоду…','جارٍ التحقق من القطارات والترام والطقس…'],
    howLong:['How long will it take?','要多久？','Combien de temps ?','¿Cuánto tarda?','Сколько ехать?','كم يستغرق؟'],
    minutesRange:['{from}–{to} min','{from}–{to} 分钟','{from} à {to} min','{from}–{to} min','{from}–{to} мин','من {from} إلى {to} د'],
    atUnion:['at Union {from}–{to}','{from}–{to} 到联合车站','à Union entre {from} et {to}','en Union entre las {from} y las {to}','на Юнион в {from}–{to}','في يونيون بين {from} و{to}'],
    atUnionAbout:['at Union about {time}','约 {time} 到联合车站','à Union vers {time}','en Union hacia las {time}','на Юнион около {time}','في يونيون نحو {time}'],
    minutesAbout:['About {n} min','约 {n} 分钟','Environ {n} min','Unos {n} min','Около {n} мин','نحو {n} د'],
    mainPick:['Best way for you','推荐','Le mieux pour vous','Lo mejor para ti','Лучший вариант','الخيار الأفضل لك'],
    compareTitle:['Leave now or wait {n} min?','现在走还是等 {n} 分钟？','Partir maintenant ou attendre {n} min ?','¿Salir ahora o esperar {n} min?','Выйти сейчас или подождать {n} мин?','تغادر الآن أم تنتظر {n} د؟'],
    waitResult:['Wait {wait} min: {saved} min less in line, arrive {later} min later','多等 {wait} 分钟：少排 {saved} 分钟，晚到 {later} 分钟','Attendre {wait} min : {saved} min de file en moins, arrivée {later} min plus tard','Esperar {wait} min: {saved} min menos de cola, llegas {later} min más tarde','Подождать {wait} мин: на {saved} мин меньше в очереди, прибытие на {later} мин позже','انتظر {wait} د: {saved} د أقل في الطابور، وتصل بعد {later} د'],
    waitSame:['Wait {wait} min: {saved} min less in line, same arrival time','多等 {wait} 分钟：少排 {saved} 分钟，到达时间不变','Attendre {wait} min : {saved} min de file en moins, même heure d’arrivée','Esperar {wait} min: {saved} min menos de cola, misma hora de llegada','Подождать {wait} мин: на {saved} мин меньше в очереди, прибытие то же','انتظر {wait} د: {saved} د أقل في الطابور، ووقت الوصول نفسه'],
    waitNoGain:['Waiting {wait} min does not shorten the line; you arrive {later} min later','多等 {wait} 分钟也不会少排队，只会晚到 {later} 分钟','Attendre {wait} min ne raccourcit pas la file ; vous arrivez {later} min plus tard','Esperar {wait} min no acorta la cola; llegas {later} min más tarde','Если подождать {wait} мин, очередь не станет короче, а приедете на {later} мин позже','الانتظار {wait} د لا يقصّر الطابور؛ ستصل بعد {later} د'],
    waitNoChange:['Waiting {wait} min changes nothing: same line, same arrival','多等 {wait} 分钟没有区别：排队和到达时间都一样','Attendre {wait} min ne change rien : même file, même arrivée','Esperar {wait} min no cambia nada: misma cola, misma llegada','Ожидание {wait} мин ничего не меняет: та же очередь, то же время','الانتظار {wait} د لا يغيّر شيئًا: الطابور نفسه ووقت الوصول نفسه'],
    noLine:['No line expected','预计不用排队','Pas de file prévue','Sin cola prevista','Очереди не ожидается','لا يُتوقع طابور'],
    lineRange:['About {from}–{to} min in line','排队约 {from}–{to} 分钟','Environ {from} à {to} min de file','Unos {from}–{to} min de cola','Около {from}–{to} мин в очереди','من {from} إلى {to} د في الطابور'],
    carWait:['Car pickup in about {from}–{to} min','约 {from}–{to} 分钟后接到车','Prise en charge dans environ {from} à {to} min','Te recogen en unos {from}–{to} min','Машина приедет примерно через {from}–{to} мин','يصل السائق بعد {from} إلى {to} د'],
    lotWait:['About {from}–{to} min to get out of the lot','开出停车场约 {from}–{to} 分钟','Environ {from} à {to} min pour sortir du stationnement','Unos {from}–{to} min para salir del estacionamiento','Около {from}–{to} мин, чтобы выехать с парковки','من {from} إلى {to} د للخروج من الموقف'],
    rideTo:['{mode}: {from}–{to} min to Union Station','{mode}：{from}–{to} 分钟到联合车站','{mode} : {from} à {to} min jusqu’à Union','{mode}: {from}–{to} min hasta Union','{mode}: {from}–{to} мин до Юнион','{mode}: من {from} إلى {to} د إلى يونيون'],
    changeTo504:['Change to the 504 King streetcar at King St','在 King St 换乘 504 King 电车','Correspondance avec le tramway 504 King à King St','Transbordo al tranvía 504 King en King St','Пересадка на трамвай 504 King на King St','بدّل إلى ترام 504 King عند King St'],
    arriveStep:['Union Station, {from}–{to}','{from}–{to} 到达联合车站','Union Station, entre {from} et {to}','Union Station, entre las {from} y las {to}','Юнион, {from}–{to}','محطة يونيون، بين {from} و{to}'],
    allWays:['Every way to Union Station','去联合车站的所有方式','Toutes les façons d’aller à Union','Todas las formas de llegar a Union','Все способы добраться до Юнион','كل الطرق إلى محطة يونيون'],
    notRunning:['Not running today','今天停运','Ne circule pas aujourd’hui','No funciona hoy','Сегодня не ходит','لا يعمل اليوم'],
    tooLate:['No room before the last service','末班前上不了车','Plus de place avant le dernier départ','Sin sitio antes del último servicio','Не успеть до последнего рейса','لا مكان قبل آخر رحلة'],
    serviceChange:['Service change','临时调整','Changement de service','Cambio de servicio','Изменение движения','تغيير في الخدمة'],
    insteadUse:['We suggest {mode} instead','已改为推荐{mode}','Nous proposons plutôt : {mode}','Te proponemos {mode}','Вместо этого советуем: {mode}','نقترح بدلًا من ذلك: {mode}'],
    lastAt:['Last {mode} about {time}','{mode}末班约 {time}','Dernier départ {mode} vers {time}','Último {mode} hacia las {time}','Последний {mode} около {time}','آخر {mode} نحو {time}'],
    lastRisk:['Last {mode} about {time}: you may miss it','{mode}末班约 {time}：可能赶不上','Dernier départ {mode} vers {time} : vous risquez de le manquer','Último {mode} hacia las {time}: puede que no llegues','Последний {mode} около {time}: можете не успеть','آخر {mode} نحو {time}: قد يفوتك'],
    nothingFits:['No way to Union fits this time. Try an earlier end time or check with the venue.','这个时间找不到合适的方式去联合车站。请换个时间，或向场馆确认。','Aucun trajet vers Union ne convient à cette heure. Essayez une heure plus tôt ou renseignez-vous auprès du stade.','Ninguna opción llega a Union a esta hora. Prueba una hora más temprana o consulta con el estadio.','В это время до Юнион не добраться. Попробуйте более раннее время или уточните на стадионе.','لا توجد طريقة مناسبة إلى يونيون في هذا الوقت. جرّب وقتًا أبكر أو استفسر من الملعب.'],
    mapTitle:['Where to get on','上车点地图','Où monter','Dónde subir','Где садиться','أين تركب'],
    towardUnion:['Union Station, 3.5 km','联合车站 3.5 公里','Union Station, 3,5 km','Union Station, 3,5 km','Юнион, 3,5 км','محطة يونيون، 3.5 كم'],
    mapNote:['Dotted line: the walk from the stadium to where you get on. Streets: City of Toronto open data.','虚线是从球场走到上车点的路线。街道数据来自多伦多市开放数据。','Pointillés : le trajet à pied du stade jusqu’au point de montée. Rues : données ouvertes de la Ville de Toronto.','Línea de puntos: el camino a pie del estadio hasta donde subes. Calles: datos abiertos de la Ciudad de Toronto.','Пунктир: путь пешком от стадиона до места посадки. Улицы: открытые данные г. Торонто.','الخط المنقّط: طريق السير من الملعب إلى نقطة الركوب. الشوارع: بيانات تورونتو المفتوحة.'],
    openMaps:['Walking directions in Google Maps','在 Google 地图中查看步行路线','Itinéraire à pied dans Google Maps','Ruta a pie en Google Maps','Пешеходный маршрут в Google Картах','اتجاهات السير في خرائط Google'],
    meetNote:['Suggested meeting spot, away from the crowd. Not an official pickup zone.','建议的集合点，避开人流；不是官方指定上车区。','Point de rencontre suggéré, à l’écart de la foule. Pas une zone officielle.','Punto de encuentro sugerido, lejos de la multitud. No es una zona oficial.','Предлагаемое место встречи вдали от толпы. Не официальная зона посадки.','نقطة لقاء مقترحة بعيدًا عن الزحام، وليست منطقة رسمية.'],
    sourcesTitle:['Where these numbers come from','这些数字从哪里来','D’où viennent ces chiffres','De dónde salen estos números','Откуда эти цифры','من أين تأتي هذه الأرقام'],
    modelNote:['Lines and travel times come from a crowd model, not live counts. Times are ranges on purpose.','排队和路上时间来自人流模型估计，不是实时人数，所以给的是时间范围。','Les files et les durées viennent d’un modèle de foule, pas de comptages en direct ; d’où des fourchettes.','Las colas y los tiempos salen de un modelo de multitudes, no de conteos en vivo; por eso son rangos.','Очереди и время в пути рассчитаны по модели толпы, а не по живым данным, поэтому даны диапазоны.','الطوابير وأوقات الرحلة مقدّرة من نموذج للحشود لا من أعداد حية، لذلك نعرضها كنطاقات.'],
    streetcarTimes:['Streetcar frequency and last cars are typical values','电车班次和末班时间为一般情况估计','Fréquence et derniers tramways : valeurs habituelles','Frecuencia y últimos tranvías: valores habituales','Частота и последние трамваи: обычные значения','تواتر الترام وآخر رحلاته قيم معتادة'],
    weatherIs:['Weather: {kind}','天气：{kind}','Météo : {kind}','Tiempo: {kind}','Погода: {kind}','الطقس: {kind}'],
    weatherDry:['dry','无雨雪','temps sec','seco','без осадков','جاف'],
    weatherLight:['light rain','小雨','pluie légère','lluvia ligera','небольшой дождь','مطر خفيف'],
    weatherRain:['rain','大雨','pluie','lluvia','дождь','مطر'],
    weatherFlurries:['light snow','小雪','neige légère','nieve ligera','небольшой снег','ثلج خفيف'],
    weatherSnow:['heavy snow','大雪','forte neige','nieve intensa','сильный снег','ثلج كثيف'],
    checkGo:['GO service updates','GO 服务公告','Avis de service GO','Avisos de servicio GO','Новости GO','تحديثات خدمة GO'],
    checkTtc:['TTC service changes','TTC 服务调整','Changements de service TTC','Cambios de servicio TTC','Изменения TTC','تغييرات خدمة TTC'],
    checkVenue:['Getting to BMO Field','BMO 球场交通指南','Se rendre au BMO Field','Cómo llegar a BMO Field','Как добраться до BMO Филд','الوصول إلى ملعب BMO'],
    offline:['Offline: using typical timetables and weather','离线：按一般时刻表和天气估计','Hors ligne : horaires et météo habituels','Sin conexión: horarios y tiempo habituales','Нет сети: обычное расписание и погода','بلا اتصال: جداول وطقس معتادة'],
    // Any destination (real routes)
    fieldToPlaceholder:['Address or place in Toronto','多伦多的地址或地点','Adresse ou lieu à Toronto','Dirección o lugar en Toronto','Адрес или место в Торонто','عنوان أو مكان في تورونتو'],
    searchGo:['Search','搜索','Chercher','Buscar','Найти','بحث'],
    searching:['Searching…','正在搜索…','Recherche…','Buscando…','Ищем…','جارٍ البحث…'],
    noMatches:['No matching place in the Toronto area','多伦多地区没有找到这个地点','Aucun lieu correspondant dans la région de Toronto','Ningún lugar coincide en la zona de Toronto','В районе Торонто такого места нет','لا يوجد مكان مطابق في منطقة تورونتو'],
    searchFailed:['Address search is not answering right now. Try again in a moment.','地址搜索暂时没有响应，请稍后再试。','La recherche d’adresse ne répond pas. Réessayez dans un instant.','La búsqueda de direcciones no responde. Inténtalo en un momento.','Поиск адресов сейчас не отвечает. Попробуйте чуть позже.','البحث عن العناوين لا يستجيب الآن. حاول بعد قليل.'],
    routeLoading:['Finding routes on today’s real timetables…','正在按真实时刻表查路线…','Recherche d’itinéraires sur les horaires réels…','Buscando rutas con los horarios reales…','Ищем маршруты по настоящему расписанию…','جارٍ البحث عن طرق وفق الجداول الفعلية…'],
    routeFailed:['The route service is not answering. Showing the trip to Union Station on the GO timetable and usual streetcar service.','路线服务暂时没有响应，先按 GO 时刻表和电车一般班次显示去联合车站的走法。','Le service d’itinéraires ne répond pas. Voici le trajet vers Union selon l’horaire GO et le service habituel des tramways.','El servicio de rutas no responde. Se muestra el viaje a Union con el horario GO y el servicio habitual de tranvías.','Сервис маршрутов не отвечает. Показываем путь до Юнион по расписанию GO и обычной работе трамваев.','خدمة الطرق لا تستجيب. نعرض الرحلة إلى يونيون وفق جدول GO وخدمة الترام المعتادة.'],
    noTransitFound:['No transit route came back for this address right now (the route service may be busy, or nothing runs at this hour). Showing the other ways; try again in a moment.','暂时没查到去这个地址的公共交通路线（路线服务可能繁忙，或这个时段没有车）。下面先列出其他方式，稍后再试一次。',"Aucun trajet en transport en commun pour cette adresse pour l'instant (service occupé, ou rien ne circule à cette heure). Voici les autres options ; réessayez dans un moment.",'Ahora no llega ninguna ruta de transporte público a esta dirección (el servicio puede estar ocupado o no hay servicio a esta hora). Mostramos las otras opciones; inténtelo de nuevo en un momento.','Сейчас нет маршрута на общественном транспорте до этого адреса (сервис занят или в это время ничего не ходит). Показаны другие варианты; попробуйте чуть позже.','لم يصل الآن أي مسار بالنقل العام إلى هذا العنوان (قد تكون الخدمة مشغولة أو لا تعمل وسائل النقل في هذه الساعة). نعرض الطرق الأخرى؛ حاول مرة أخرى بعد قليل.'],
    routeFailedPlace:['Could not get real routes to that address right now. Showing the trip to Union Station instead; try again in a moment.','暂时查不到去这个地址的真实路线，先显示去联合车站的走法，请稍后再试。','Impossible d’obtenir les itinéraires vers cette adresse pour l’instant. Voici le trajet vers Union ; réessayez dans un instant.','No se pudieron obtener rutas a esa dirección ahora. Se muestra el viaje a Union; inténtalo en un momento.','Сейчас не удалось получить маршруты до этого адреса. Показываем путь до Юнион; попробуйте чуть позже.','تعذّر الحصول على طرق إلى هذا العنوان الآن. نعرض الرحلة إلى يونيون؛ حاول بعد قليل.'],
    atPlace:['at {place} {from}–{to}','{from}–{to} 到{place}','à {place} entre {from} et {to}','en {place} entre las {from} y las {to}','{place}: {from}–{to}','في {place} بين {from} و{to}'],
    atPlaceAbout:['at {place} about {time}','约 {time} 到{place}','à {place} vers {time}','en {place} hacia las {time}','{place}: около {time}','في {place} نحو {time}'],
    arrivePlace:['{place}, {from}–{to}','{from}–{to} 到达{place}','{place}, entre {from} et {to}','{place}, entre las {from} y las {to}','{place}, {from}–{to}','{place}، بين {from} و{to}'],
    allWaysTo:['Every way to {place}','去{place}的所有方式','Toutes les façons d’aller à {place}','Todas las formas de llegar a {place}','Все способы добраться: {place}','كل الطرق إلى {place}'],
    towardPlace:['{place}, {km} km','{place} {km} 公里','{place}, {km} km','{place}, {km} km','{place}, {km} км','{place}، {km} كم'],
    lineN:['Line {n}','{n} 号线','Ligne {n}','Línea {n}','Линия {n}','الخط {n}'],
    busN:['Bus {n}','{n} 路公交','Bus {n}','Autobús {n}','Автобус {n}','حافلة {n}'],
    streetcarN:['Streetcar {n}','{n} 路电车','Tramway {n}','Tranvía {n}','Трамвай {n}','ترام {n}'],
    replacementBus:['Bus {n} (in place of the streetcar)','{n} 路替代巴士','Bus {n} (remplace le tramway)','Autobús {n} (sustituye al tranvía)','Автобус {n} (вместо трамвая)','حافلة {n} (بدل الترام)'],
    legRide:['{time} {route}: {from} → {to}','{time} 坐 {route}：{from} → {to}','{time} {route} : {from} → {to}','{time} {route}: {from} → {to}','{time} {route}: {from} → {to}','{time} {route}: {from} ← {to}'],
    walkEnd:['{n} min walk to your destination','步行 {n} 分钟到目的地','{n} min à pied jusqu’à destination','{n} min a pie hasta tu destino','{n} мин пешком до места','{n} د سيرًا إلى وجهتك'],
    exitCrowd:['In the crowd, getting out of the stadium can take up to {n} min more','人多时走出球场还要多花最多 {n} 分钟','Dans la foule, sortir du stade peut prendre jusqu’à {n} min de plus','Con la multitud, salir del estadio puede llevar hasta {n} min más','В толпе выход со стадиона может занять до {n} мин дольше','مع الزحام قد يستغرق الخروج من الملعب حتى {n} د إضافية'],
    driveTo:['{mode}: about {n} min to {place} (roads without live traffic)','{mode}：开车约 {n} 分钟到{place}（不含实时路况）','{mode} : environ {n} min jusqu’à {place} (sans trafic en direct)','{mode}: unos {n} min hasta {place} (sin tráfico en vivo)','{mode}: около {n} мин до {place} (без пробок в реальном времени)','{mode}: نحو {n} د إلى {place} (دون حركة المرور الحية)'],
    live:['live','实时','en direct','en vivo','онлайн','مباشر'],
    openGoogle:['Compare in Google Maps','在 Google 地图中对照','Comparer dans Google Maps','Comparar en Google Maps','Сравнить в Google Картах','قارن في خرائط Google'],
    sourceTransit:['Routes and timetables: Transitous (TTC, GO and UP Express open data)','路线和时刻表：Transitous（TTC、GO、UP Express 开放数据）','Itinéraires et horaires : Transitous (données ouvertes TTC, GO, UP Express)','Rutas y horarios: Transitous (datos abiertos de TTC, GO y UP Express)','Маршруты и расписание: Transitous (открытые данные TTC, GO, UP Express)','الطرق والجداول: Transitous (بيانات TTC وGO وUP Express المفتوحة)'],
    driveToTraffic:['{mode}: about {n} min to {place} (Google, with expected traffic)','{mode}：开车约 {n} 分钟到{place}（Google，已算路况）','{mode} : environ {n} min jusqu’à {place} (Google, trafic prévu inclus)','{mode}: unos {n} min hasta {place} (Google, con tráfico previsto)','{mode}: около {n} мин до {place} (Google, с учётом пробок)','{mode}: نحو {n} د إلى {place} (Google، مع حركة المرور المتوقعة)'],
    sourceTraffic:['Driving times: Google Maps, with live and expected traffic','开车时间：Google 地图，含实时和预计路况','Temps en voiture : Google Maps, avec le trafic en direct et prévu','Tiempos en coche: Google Maps, con tráfico en vivo y previsto','Время в пути на машине: Google Maps, с текущими и ожидаемыми пробками','أوقات القيادة: خرائط Google، مع حركة المرور الحالية والمتوقعة'],
    sourceRoads:['Driving times: OSRM on OpenStreetMap roads, without live traffic','开车时间：OSRM，基于 OpenStreetMap 道路，不含实时路况','Temps en voiture : OSRM sur les routes OpenStreetMap, sans trafic en direct','Tiempos en coche: OSRM sobre calles de OpenStreetMap, sin tráfico en vivo','Время в пути на машине: OSRM по дорогам OpenStreetMap, без пробок','أوقات القيادة: OSRM على طرق OpenStreetMap، دون حركة المرور الحية'],
    sourceGeo:['Address search: Photon, © OpenStreetMap contributors','地址搜索：Photon，© OpenStreetMap 贡献者','Recherche d’adresse : Photon, © contributeurs OpenStreetMap','Búsqueda de direcciones: Photon, © colaboradores de OpenStreetMap','Поиск адресов: Photon, © участники OpenStreetMap','البحث عن العناوين: Photon، © مساهمو OpenStreetMap'],
    contact:['Questions or problems','问题反馈','Questions ou problèmes','Preguntas o problemas','Вопросы и ошибки','أسئلة أو مشكلات'],
    placeField:['BMO Field','BMO 球场','BMO Field','BMO Field','BMO Филд','ملعب BMO'],
    placeGo:['Exhibition GO station','展览馆 GO 站','Gare Exhibition GO','Estación Exhibition GO','Станция Эксибишн GO','محطة إكزيبيشن GO'],
    placeLoop:['Exhibition Loop streetcar stop','Exhibition Loop 电车站','Arrêt de tramway Exhibition Loop','Parada de tranvía Exhibition Loop','Трамвайная остановка Exhibition Loop','محطة ترام Exhibition Loop'],
    placeMeet:['Princes’ Gates (Strachan Ave)','王子门（Strachan Ave）','Portes des Princes (Strachan Ave)','Puertas de los Príncipes (Strachan Ave)','Ворота Принцев (Strachan Ave)','بوابات الأمراء (Strachan Ave)'],
    placeLot:['Parking Lot 852','852 号停车场','Stationnement 852','Estacionamiento 852','Парковка 852','موقف السيارات 852'],
    // More stadiums (trip-venues.js): the stadium picker, rail lines named by word, live alerts
    fieldVenue:['Stadium','场馆','Stade','Estadio','Стадион','الملعب'],
    lineNamed:['{n} line','{n} 线','Ligne {n}','Línea {n}','Линия {n}','خط {n}'],
    alertFrom:['Service change ({source})','运营调整（{source}，英文原文）','Changement de service ({source}, en anglais)','Cambio de servicio ({source}, en inglés)','Изменение движения ({source}, на английском)','تغيير في الخدمة ({source}، بالإنجليزية)'],
    eventTrains:['{mode}: extra trains after the event assumed (estimate)','{mode}：按散场加开班次估计','{mode} : trains supplémentaires après l’événement supposés (estimation)','{mode}: se suponen trenes extra tras el evento (estimación)','{mode}: учтены дополнительные поезда после события (оценка)','{mode}: افترضنا قطارات إضافية بعد الفعالية (تقدير)'],
    noLiveAlerts:['The metro publishes no open live service updates: check its official site before you go','地铁没有公开的运营状态接口，出发前请看官方网站','Le métro ne publie pas d’état du service ouvert : consultez son site avant de partir','El metro no publica un estado del servicio abierto: consulta su web antes de salir','Метро не публикует открытый статус движения: проверьте официальный сайт перед выходом','لا ينشر المترو حالة خدمة مفتوحة: راجع موقعه الرسمي قبل الذهاب'],
    alertsChecked:['Live service alerts: {source}','实时停运通告：{source}','Alertes en direct : {source}','Avisos en vivo: {source}','Оповещения в реальном времени: {source}','تنبيهات الخدمة المباشرة: {source}'],
    alertsUnavailable:['Could not read live service alerts from {source} just now: check before you go','暂时读不到 {source} 的实时停运通告，出发前请自行查看','Impossible de lire les alertes de {source} pour l’instant : vérifiez avant de partir','No se pudieron leer los avisos de {source}: revísalos antes de salir','Не удалось получить оповещения {source}: проверьте перед выходом','تعذّرت قراءة تنبيهات {source} الآن: تحقّق قبل المغادرة'],
    placeUnion:['Union Station','联合车站','Union Station','Union Station','Юнион','محطة يونيون'],
  };

  // extra: a venue's own wording for some keys (trip-venues.js words), used before these.
  const pick=(key,language,extra)=>{
    const row=extra?.[key]||words[key];
    if(!row)throw new Error('Unknown audience word: '+key);
    return row[Math.max(0,languages.indexOf(language))];
  };
  const fill=(text,values)=>text.replace(/\{(\w+)\}/g,(_,name)=>String(values[name]??''));
  const say=(key,language,values={},extra)=>fill(pick(key,language,extra),values);

  // One plain line for a data source's status as the Future events window reports it.
  function sourceLine(kind,source,language){
    const status=source?.status;
    if(kind==='rail'){
      if(source?.suspended)return null; // shown as a noService warning instead
      if(status==='ok'||status==='regular')return say('timetable',language);
      if(status==='partial')return say('timetablePartial',language);
      if(status==='outside')return say('timetableNotYet',language);
      if(['headway','assumed','estimated'].includes(status)){
        // Spacing between the first two departure times, when the source does not state it.
        const times=[...new Set((source.departures||[]).map(train=>train.minute))];
        const n=source.headway??(times.length>1?times[1]-times[0]:null);
        if(n)return say('everyFewMinutes',language,{n});
      }
    }
    if(kind==='weather'){
      if(status==='ok')return say('forecast',language);
      if(status==='partial')return say('forecastPartial',language);
      if(status==='outside')return say('forecastNotYet',language);
    }
    if(kind==='roads'&&status==='ok')return say('roadsChecked',language);
    return say('noData',language);
  }

  return {languages,words,say,sourceLine};
})();
if(typeof module!=='undefined')module.exports=CityAudienceWords;

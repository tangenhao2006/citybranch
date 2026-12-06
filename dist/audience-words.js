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
  };

  const pick=(key,language)=>{
    const row=words[key];
    if(!row)throw new Error('Unknown audience word: '+key);
    return row[Math.max(0,languages.indexOf(language))];
  };
  const fill=(text,values)=>text.replace(/\{(\w+)\}/g,(_,name)=>String(values[name]??''));
  const say=(key,language,values={})=>fill(pick(key,language),values);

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

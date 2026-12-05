'use strict';

(() => {
  const labels={
    en:{
      launch:'Historical replay',kicker:'HISTORICAL INPUTS · SIMULATED OUTCOMES',title:'Replay weather and compare dispatch plans',
      intro:'Choose a city, date and local start time. Play a two-hour weather window on the usual map, or run the same comparison across dates.',
      close:'Close panel',city:'City',date:'Local date',start:'Local start time',count:'Extra shuttles in B',stop:'Send extra shuttles to',run:'Load into A / B',
      weather:'Historical hourly rain',weatherNote:'Totals apply to the hour starting at the listed time. The model uses intensity = rainfall ÷ 10 mm, capped at 100%. Clock-change dates with 23 or 25 hours are omitted.',rail:'Historical rail records',railNote:'Context only: reported delays are not proof that the modeled station closed. They do not change rail service in A or B. Use the normal scenario controls to test a hypothetical closure.',
      import:'Import local rail CSV',template:'Download CSV template',clearCSV:'Remove imported records',
      batch:'Batch test the same dispatch plan',batchNote:'Same clock time, crowd, rail setting and bus plan on every date. Only the historical weather changes.',
      filter:'Date filter',wet:'Rain in this 2-hour window',all:'All valid windows',runBatch:'Run batch',details:'See day-by-day results',
      lastA:'A last shuttle',lastB:'B last shuttle',gain:'Time saved',action:'Replay',one:'Open',
      modelNote:'Rain is a historical input estimate, not a stadium rain gauge. Shuttle queues and travel are simulated, not past observations. Crowd size, vehicle counts and service come from your current scenario (or the starter scenario for another city).',
      noWeather:'No complete weather window. Choose a different date or time.',loading:'Testing {n} dates…',finished:'{n} dates tested · {skipped} missing windows · {filtered} filtered out',noDays:'No dates match this selection.',
      wins:'B better',ties:'No difference',losses:'B worse',median:'Typical time saved (median)',worst:'Worst time saved',paired:'Days with both boarding times',incomplete:'Either run incomplete',
      rule:'Outcome ranking: more shuttle riders boarded, then earlier last boarding, then lower peak queue. Time saved only uses days where both shuttles clear their queues.',
      ready:'Loaded {city} · {date} at {time}. A and B use identical weather; B adds {n} shuttles.',noRail:'No matched rail record available. This does not mean there was no disruption.',
      railMatched:'{n} matched rail records in the local two-hour window (sample coverage only).',uploaded:'{n} local records loaded. Nothing uploaded.',badCSV:'CSV could not be read. Check the template, city IDs and local timestamps.',source:'{provider} · {tz} · {period}',
      unknown:'—',error:'Could not compare. Check the date, time and shuttle limit.',context:'Research estimates + simulation',
    },
    zh:{
      launch:'历史数据回放',kicker:'历史输入 · 模拟结果',title:'回放历史降雨，比较接驳方案',
      intro:'选城市、日期和当地时间。可以把当时两小时的降雨载入常规模型，也可以让同一套方案跨日期跑一遍。',
      close:'收起历史面板',city:'城市',date:'当地日期',start:'当地开始时间',count:'B 增派车数',stop:'增派到哪个站',run:'载入 A / B',
      weather:'历史逐小时降雨',weatherNote:'每条是从标注时刻开始的一小时雨量。模拟强度 = 雨量 ÷ 10 mm，上限 100%。夏令时切换时不足或超过 24 小时的日期不纳入。',rail:'历史轨道记录',railNote:'仅作背景。延误记录不等于模拟车站停运，不会自动改动 A 或 B 的轨道状态。要测假设停运，请用常规模型的场景控制。',
      import:'导入本地轨道 CSV',template:'下载 CSV 模板',clearCSV:'移除导入记录',
      batch:'批量测试同一套调度',batchNote:'每次使用相同当地时刻、客流、轨道设定和调度方案，只更换日期对应的历史天气。',
      filter:'筛选日期',wet:'这两小时内有雨',all:'所有资料完整的时段',runBatch:'开始批量模拟',details:'查看逐日结果',
      lastA:'A 最后一位上车',lastB:'B 最后一位上车',gain:'节省时间',action:'回放',one:'打开',
      modelNote:'降雨是历史再分析估计，不是场馆雨量计实测。接驳排队与通行是模拟结果，不是历史观测。人数、车辆和服务使用当前场景的设定，换城市则使用起始场景。',
      noWeather:'该时段缺少完整天气数据，请换日期或时间。',loading:'正在模拟 {n} 个日期…',finished:'已模拟 {n} 天 · 跳过 {skipped} 个资料缺失时段 · 筛掉 {filtered} 天',noDays:'没有符合条件的日期。',
      wins:'B 更好',ties:'无变化',losses:'B 更差',median:'节省时间中位数',worst:'最差日节省时间',paired:'可对比上车时间的日期',incomplete:'至少一案未运完',
      rule:'判断顺序：先看多运了多少人，再看最后上车是否提前，最后比较排队峰值。节省时间只统计两案都完成接驳的日期。',
      ready:'已载入{city} · {date} {time}。A 和 B 天气相同，B 增派 {n} 辆车。',noRail:'没有可匹配的轨道记录。不代表当时没有延误。',
      railMatched:'当地两小时内匹配了 {n} 条轨道记录（仅限已有样本）。',uploaded:'已载入 {n} 条本地记录，没有上传。',badCSV:'无法读取 CSV，请按模板填写城市编号与当地日期时间。',source:'{provider} · {tz} · {period}',
      unknown:'—',error:'无法运行对比，请检查日期、时间和接驳车数量。',context:'历史再分析＋交通模拟',
    },
    fr:{
      launch:'Rejeu historique',kicker:'DONNÉES HISTORIQUES · RÉSULTATS SIMULÉS',title:'Rejouer la météo et comparer les plans de navettes',
      intro:'Choisissez une ville, une date et une heure locale. Rejouez deux heures de météo sur la carte habituelle, ou lancez la même comparaison sur plusieurs dates.',
      close:'Fermer le panneau',city:'Ville',date:'Date locale',start:'Heure locale de début',count:'Navettes supplémentaires dans B',stop:'Envoyer les navettes à',run:'Charger dans A / B',
      weather:'Pluie horaire historique',weatherNote:'Chaque total couvre l’heure qui commence à l’heure indiquée. Le modèle utilise intensité = pluie ÷ 10 mm, plafonnée à 100 %. Les jours de changement d’heure (23 ou 25 heures) sont exclus.',rail:'Relevés ferroviaires historiques',railNote:'Contexte uniquement : un retard signalé ne prouve pas que la gare modélisée était fermée. Il ne modifie pas le service ferroviaire de A ou B. Utilisez les commandes habituelles pour tester une fermeture hypothétique.',
      import:'Importer un CSV ferroviaire local',template:'Télécharger le modèle CSV',clearCSV:'Retirer les relevés importés',
      batch:'Tester le même plan sur plusieurs dates',batchNote:'Même heure, même foule, même réglage ferroviaire et même plan de navettes chaque jour. Seule la météo historique change.',
      filter:'Filtre de dates',wet:'Pluie pendant ces 2 heures',all:'Toutes les plages valides',runBatch:'Lancer le test',details:'Voir les résultats jour par jour',
      lastA:'Dernière navette A',lastB:'Dernière navette B',gain:'Temps gagné',action:'Rejouer',one:'Ouvrir',
      modelNote:'La pluie est une estimation historique, pas la mesure d’un pluviomètre du stade. Les files et trajets des navettes sont simulés, pas observés. La foule, le nombre de véhicules et le service proviennent du scénario actuel (ou du scénario de départ pour une autre ville).',
      noWeather:'Pas de plage météo complète. Choisissez une autre date ou heure.',loading:'Test de {n} dates…',finished:'{n} dates testées · {skipped} plages manquantes · {filtered} exclues par le filtre',noDays:'Aucune date ne correspond à cette sélection.',
      wins:'B meilleur',ties:'Aucune différence',losses:'B moins bon',median:'Temps gagné typique (médiane)',worst:'Pire temps gagné',paired:'Jours avec les deux heures d’embarquement',incomplete:'Une simulation incomplète',
      rule:'Classement : plus de passagers embarqués, puis dernier embarquement plus tôt, puis file maximale plus courte. Le temps gagné ne compte que les jours où les deux plans vident leurs files.',
      ready:'{city} chargé · {date} à {time}. A et B ont la même météo ; B ajoute {n} navettes.',noRail:'Aucun relevé ferroviaire correspondant. Cela ne signifie pas qu’il n’y a pas eu de perturbation.',
      railMatched:'{n} relevés ferroviaires dans la fenêtre locale de deux heures (couverture de l’échantillon uniquement).',uploaded:'{n} relevés locaux chargés. Rien n’a été envoyé.',badCSV:'Impossible de lire le CSV. Vérifiez le modèle, les identifiants de ville et les horodatages locaux.',source:'{provider} · {tz} · {period}',
      unknown:'—',error:'Comparaison impossible. Vérifiez la date, l’heure et la limite de navettes.',context:'Estimations de recherche + simulation',
    },
    es:{
      launch:'Simulación histórica',kicker:'DATOS HISTÓRICOS · RESULTADOS SIMULADOS',title:'Reproducir el tiempo y comparar planes de lanzaderas',
      intro:'Elige una ciudad, una fecha y una hora local. Reproduce dos horas de tiempo en el mapa habitual o ejecuta la misma comparación en varias fechas.',
      close:'Cerrar panel',city:'Ciudad',date:'Fecha local',start:'Hora local de inicio',count:'Lanzaderas extra en B',stop:'Enviar las lanzaderas a',run:'Cargar en A / B',
      weather:'Lluvia horaria histórica',weatherNote:'Cada total corresponde a la hora que empieza en el momento indicado. El modelo usa intensidad = lluvia ÷ 10 mm, con un máximo del 100 %. Se omiten los días de cambio de hora (23 o 25 horas).',rail:'Registros ferroviarios históricos',railNote:'Solo contexto: un retraso registrado no prueba que la estación modelada cerrara. No cambia el servicio ferroviario de A o B. Usa los controles habituales del escenario para probar un cierre hipotético.',
      import:'Importar CSV ferroviario local',template:'Descargar plantilla CSV',clearCSV:'Quitar registros importados',
      batch:'Probar el mismo plan en varias fechas',batchNote:'Misma hora, multitud, ajuste ferroviario y plan de lanzaderas cada día. Solo cambia el tiempo histórico.',
      filter:'Filtro de fechas',wet:'Lluvia en estas 2 horas',all:'Todas las franjas válidas',runBatch:'Ejecutar prueba',details:'Ver resultados día a día',
      lastA:'Última lanzadera A',lastB:'Última lanzadera B',gain:'Tiempo ahorrado',action:'Reproducir',one:'Abrir',
      modelNote:'La lluvia es una estimación histórica, no la medida de un pluviómetro del estadio. Las colas y los trayectos de las lanzaderas son simulados, no observados. La multitud, los vehículos y el servicio vienen del escenario actual (o del escenario inicial para otra ciudad).',
      noWeather:'No hay una franja meteorológica completa. Elige otra fecha u hora.',loading:'Probando {n} fechas…',finished:'{n} fechas probadas · {skipped} franjas sin datos · {filtered} filtradas',noDays:'Ninguna fecha coincide con esta selección.',
      wins:'B mejor',ties:'Sin diferencia',losses:'B peor',median:'Tiempo ahorrado típico (mediana)',worst:'Peor tiempo ahorrado',paired:'Días con ambas horas de embarque',incomplete:'Alguna simulación incompleta',
      rule:'Orden: más pasajeros embarcados, luego último embarque más temprano y luego menor cola máxima. El tiempo ahorrado solo cuenta los días en que ambos planes vacían sus colas.',
      ready:'{city} cargado · {date} a las {time}. A y B tienen el mismo tiempo; B añade {n} lanzaderas.',noRail:'No hay registros ferroviarios coincidentes. Eso no significa que no hubiera incidencias.',
      railMatched:'{n} registros ferroviarios en la franja local de dos horas (solo cobertura de la muestra).',uploaded:'{n} registros locales cargados. No se subió nada.',badCSV:'No se pudo leer el CSV. Revisa la plantilla, los identificadores de ciudad y las horas locales.',source:'{provider} · {tz} · {period}',
      unknown:'—',error:'No se pudo comparar. Revisa la fecha, la hora y el límite de lanzaderas.',context:'Estimaciones de investigación + simulación',
    },
    ru:{
      launch:'Исторические данные',kicker:'ИСТОРИЧЕСКИЕ ДАННЫЕ · РЕЗУЛЬТАТЫ МОДЕЛИ',title:'Повторить погоду и сравнить планы автобусов',
      intro:'Выберите город, дату и местное время. Воспроизведите двухчасовое окно погоды на обычной карте или проведите то же сравнение по многим датам.',
      close:'Закрыть панель',city:'Город',date:'Местная дата',start:'Местное время начала',count:'Дополнительные автобусы в B',stop:'Куда отправить автобусы',run:'Загрузить в A / B',
      weather:'Исторические осадки по часам',weatherNote:'Каждое значение относится к часу, начинающемуся в указанное время. Модель использует интенсивность = осадки ÷ 10 мм, не более 100 %. Даты перевода часов (23 или 25 часов) исключены.',rail:'Исторические записи о поездах',railNote:'Только для контекста: зафиксированная задержка не доказывает закрытие моделируемой станции и не меняет движение поездов в A или B. Чтобы проверить гипотетическое закрытие, используйте обычные настройки сценария.',
      import:'Импортировать локальный CSV',template:'Скачать шаблон CSV',clearCSV:'Удалить импортированные записи',
      batch:'Проверить один план на многих датах',batchNote:'Каждый день — то же время, толпа, режим поездов и план автобусов. Меняется только историческая погода.',
      filter:'Фильтр дат',wet:'Дождь в эти 2 часа',all:'Все полные окна',runBatch:'Запустить проверку',details:'Результаты по дням',
      lastA:'Последний автобус A',lastB:'Последний автобус B',gain:'Сэкономлено времени',action:'Повтор',one:'Открыть',
      modelNote:'Осадки — историческая оценка, а не показания дождемера на стадионе. Очереди и поездки автобусов смоделированы, а не наблюдались. Число людей, автобусов и режим движения взяты из текущего сценария (или стартового сценария другого города).',
      noWeather:'Нет полного окна погоды. Выберите другую дату или время.',loading:'Проверяем дат: {n}…',finished:'Проверено дат: {n} · без данных: {skipped} · отфильтровано: {filtered}',noDays:'Нет дат, подходящих под выбор.',
      wins:'B лучше',ties:'Без разницы',losses:'B хуже',median:'Типичная экономия (медиана)',worst:'Худшая экономия',paired:'Дни с обоими временами посадки',incomplete:'Хотя бы один прогон не завершён',
      rule:'Порядок оценки: больше посаженных пассажиров, затем более ранняя последняя посадка, затем меньшая пиковая очередь. Экономия времени учитывает только дни, когда оба плана разобрали очереди.',
      ready:'Загружено: {city} · {date}, {time}. Погода в A и B одинакова; B добавляет автобусов: {n}.',noRail:'Нет подходящих записей о поездах. Это не значит, что сбоев не было.',
      railMatched:'Записей о поездах в местном двухчасовом окне: {n} (только из имеющейся выборки).',uploaded:'Загружено локальных записей: {n}. Ничего не отправлено.',badCSV:'Не удалось прочитать CSV. Проверьте шаблон, коды городов и местное время.',source:'{provider} · {tz} · {period}',
      unknown:'—',error:'Не удалось сравнить. Проверьте дату, время и лимит автобусов.',context:'Исследовательские оценки + моделирование',
    },
    ar:{
      launch:'إعادة محاكاة تاريخية',kicker:'مدخلات تاريخية · نتائج محاكاة',title:'إعادة تشغيل الطقس ومقارنة خطط الحافلات',
      intro:'اختر مدينة وتاريخاً ووقت بدء محلياً. شغّل نافذة طقس مدتها ساعتان على الخريطة المعتادة، أو أجرِ المقارنة نفسها عبر عدة تواريخ.',
      close:'إغلاق اللوحة',city:'المدينة',date:'التاريخ المحلي',start:'وقت البدء المحلي',count:'حافلات إضافية في B',stop:'أرسل الحافلات الإضافية إلى',run:'تحميل في A / B',
      weather:'الأمطار التاريخية كل ساعة',weatherNote:'كل قيمة تخص الساعة التي تبدأ في الوقت المذكور. يستخدم النموذج الشدة = المطر ÷ ١٠ مم بحد أقصى ١٠٠٪. تُستبعد أيام تغيير الساعة (٢٣ أو ٢٥ ساعة).',rail:'سجلات القطارات التاريخية',railNote:'للسياق فقط: التأخير المُبلّغ عنه لا يثبت إغلاق المحطة المُنمذجة، ولا يغيّر خدمة القطارات في A أو B. استخدم عناصر التحكم المعتادة لاختبار إغلاق افتراضي.',
      import:'استيراد ملف CSV محلي للقطارات',template:'تنزيل قالب CSV',clearCSV:'إزالة السجلات المستوردة',
      batch:'اختبار الخطة نفسها عبر عدة تواريخ',batchNote:'نفس الوقت والحشد وإعداد القطارات وخطة الحافلات في كل يوم. يتغير الطقس التاريخي فقط.',
      filter:'تصفية التواريخ',wet:'مطر خلال هاتين الساعتين',all:'كل النوافذ الصالحة',runBatch:'تشغيل الاختبار',details:'عرض النتائج يوماً بيوم',
      lastA:'آخر حافلة في A',lastB:'آخر حافلة في B',gain:'الوقت الموفَّر',action:'إعادة تشغيل',one:'فتح',
      modelNote:'المطر تقدير تاريخي وليس قياساً من مقياس أمطار في الملعب. طوابير الحافلات والرحلات محاكاة وليست ملاحظات سابقة. يأتي عدد الأشخاص والمركبات والخدمة من السيناريو الحالي (أو السيناريو الأولي لمدينة أخرى).',
      noWeather:'لا توجد نافذة طقس كاملة. اختر تاريخاً أو وقتاً آخر.',loading:'جارٍ اختبار {n} تاريخ…',finished:'اختُبر {n} تاريخ · {skipped} نافذة ناقصة · {filtered} مستبعدة بالتصفية',noDays:'لا توجد تواريخ مطابقة لهذا الاختيار.',
      wins:'B أفضل',ties:'لا فرق',losses:'B أسوأ',median:'الوقت الموفَّر المعتاد (الوسيط)',worst:'أسوأ وقت موفَّر',paired:'أيام فيها وقتا الصعود',incomplete:'إحدى المحاكاتين غير مكتملة',
      rule:'الترتيب: ركاب أكثر صعدوا، ثم آخر صعود أبكر، ثم ذروة طابور أقل. يُحسب الوقت الموفَّر فقط في الأيام التي تُفرغ فيها الخطتان طوابيرهما.',
      ready:'تم تحميل {city} · {date} عند {time}. الطقس متطابق في A وB؛ تضيف B عدد {n} حافلات.',noRail:'لا توجد سجلات قطارات مطابقة. هذا لا يعني عدم وجود اضطراب.',
      railMatched:'{n} سجل قطارات مطابق في نافذة الساعتين المحلية (ضمن العينة المتاحة فقط).',uploaded:'تم تحميل {n} سجل محلي. لم يُرفع أي شيء.',badCSV:'تعذرت قراءة ملف CSV. تحقق من القالب ورموز المدن والأوقات المحلية.',source:'{provider} · {tz} · {period}',
      unknown:'—',error:'تعذرت المقارنة. تحقق من التاريخ والوقت وحد الحافلات.',context:'تقديرات بحثية + محاكاة',
    }
  };
  const panel=$('history-panel'), fields=['hist-city','hist-date','hist-time','hist-count','hist-stop','hist-filter'];
  const ui={imports:[],epoch:0,busy:false,shown:null,last:null,upload:null,importEpoch:0};
  const t=(key,args={})=>(labels[language]?.[key]??labels.en[key]).replace(/\{(\w+)\}/g,(_,x)=>args[x]??'');
  const put=(id,key,args)=>{$(id).textContent=t(key,args);};
  const format=value=>numbers.format(value);
  const release=()=>new Promise(resolve=>setTimeout(resolve,0));
  const rangeFor=id=>CityWeatherData.cities[id];
  const minSec=()=>{
    const match=$('hist-time').value.match(/^(\d{2}):(\d{2})$/u);
    return match?Number(match[1])*3600+Number(match[2])*60:NaN;
  };
  const isShown=()=>!panel.hidden;
  function syncLabels(){
    for(const el of document.querySelectorAll('[data-hist]'))el.textContent=t(el.dataset.hist);
    const cityField=$('hist-city'),saved=cityField.value;
    cityField.replaceChildren(...Object.keys(CityVenues.all).map(key=>new Option(CityVenues.name(key,language),key)));
    cityField.value=saved||city;
    const stopField=$('hist-stop'),stop=stopField.value||'2';
    stopField.replaceChildren(...CityEngine.stations.map((_,i)=>new Option(stopName(i),String(i))));
    stopField.value=stop;
    if(isShown()){
      showWeather();
      if(ui.last)batchResult(ui.last);
      if(ui.upload)put('hist-import-status',ui.upload.error?'badCSV':'uploaded',{n:format(ui.imports.length)});
    }
  }
  function pickDates(){
    const key=$('hist-city').value, field=$('hist-date'), previous=field.value;
    const dates=CityHistory.days(key).slice().sort().reverse();
    field.replaceChildren(...dates.map(day=>new Option(day,day)));
    if(dates.includes(previous))field.value=previous;
    else if(key==='toronto'&&dates.includes('2024-07-15'))field.value='2024-07-15';
    else if(dates.length){
      const sec=minSec();
      field.value=dates.find(d=>{
        const weather=CityHistory.window(key,d,sec);
        return weather?.complete&&weather.wet;
      })??dates[0];
    }
  }
  function dataWindow(){
    const key=$('hist-city').value,date=$('hist-date').value,sec=minSec();
    return date&&Number.isFinite(sec)?CityHistory.window(key,date,sec):null;
  }
  function showWeather(){
    const key=$('hist-city').value, weather=dataWindow(), meta=rangeFor(key), src=CityWeatherData.source;
    const link=document.createElement('a');
    link.href=src.url||'https://open-meteo.com/en/docs/historical-weather-api';
    link.target='_blank';link.rel='noopener noreferrer';
    link.textContent=(src.name||src.provider||'Open-Meteo')+' / '+(src.model||'ERA5');
    const dates=CityHistory.days(key).slice().sort();
    const source=$('hist-source');
    const license=document.createElement('a');license.href=src.licenseUrl;
    license.target='_blank';license.rel='noopener noreferrer';license.textContent=src.license;
    source.replaceChildren(link,' · '+(meta?.tz??'')+' · '+(dates.length?dates[0]+' – '+dates.at(-1):'—'),' · ',license);
    const hours=$('hist-hours');
    hours.replaceChildren(...(weather?.samples??[]).map(sample=>{
      const li=document.createElement('li'), amount=document.createElement('b'), label=document.createElement('span');
      label.textContent=sample.date+' '+String(sample.hour).padStart(2,'0')+':00';
      label.dir='ltr';amount.textContent=sample.mm==null?'—':format(sample.mm)+' mm';
      li.append(label,amount);
      if(sample.mm!=null){
        const meter=document.createElement('meter');
        meter.min=0;meter.max=Math.max(8,...weather.samples.map(x=>x.mm??0));meter.value=sample.mm;
        meter.setAttribute('aria-label',amount.textContent);li.append(meter);
      }
      return li;
    }));
    if(!weather?.complete) put('hist-status','noWeather');
    else if(ui.shown&&scenarioSource===ui.source&&comparisonSource===ui.adjusted&&rainOverride===null){
      put('hist-status','ready',{...ui.shown,city:CityVenues.name(key,language),n:format(ui.shown.n)});
    }
    else $('hist-status').textContent='';
    $('hist-run').disabled=!weather?.complete;
    showRail();
  }
  function showRail(){
    const date=$('hist-date').value,sec=minSec(),key=$('hist-city').value;
    const list=$('hist-rail-list');
    let matches=[];
    if(date&&Number.isFinite(sec)){
      matches=CityHistoryTransit.select(key,date,sec,120,ui.imports);
    }
    put('hist-rail-status',matches.length?'railMatched':'noRail',{n:format(matches.length)});
    list.replaceChildren(...matches.slice(0,12).map(row=>{
      const li=document.createElement('li');
      li.textContent=[row.date,row.time,row.station,row.duration==null?'':row.duration+' min',row.source,row.description].filter(Boolean).join(' · ');
      if(row.verification==='official'){
        const info=Object.values(CityHistoryTransit.sources).find(s=>s.title===row.source||s.name===row.source);
        const href=info?.url||info?.dataset;
        if(typeof href==='string'&&href.startsWith('https://')){
          const a=document.createElement('a');a.target='_blank';a.rel='noopener noreferrer';a.href=href;a.textContent=' ↗';li.append(a);
        }
      }
      return li;
    }));
  }
  function makeInput(){
    const key=$('hist-city').value, sec=minSec(), number=$('hist-count').valueAsNumber, stop=Number($('hist-stop').value);
    if(!Number.isInteger(sec)||!Number.isInteger(number)||number<0||number>6||![0,1,2].includes(stop))throw new RangeError();
    const current=city===key&&scenarioSource.profile!=='attraction'?scenarioSource:CityEngine.defaults;
    const base={...current,start:sec,fleet:[...current.fleet]};
    delete base.reinforcement;
    if(number+base.fleet.reduce((a,b)=>a+b,0)>30)throw new RangeError();
    return {city:key,base,add:[0,1,2].map(i=>i===stop?number:0),hours:2};
  }
  function install(date,preset=null){
    if(commandBusy)return;
    try{
      const inputs=preset??makeInput();
      const result=CityHistory.compareDay({...inputs,date,summaryOnly:false});
      if(!result){put('hist-status','noWeather');return;}
      const a=result.runA.config,b=result.runB.config,next=CityVenues.all[inputs.city],previous=venue;
      const crowd=CityEngine.population(a.people,next,a);
      const runs=[result.runA,result.runB];
      if(rainFrame){cancelAnimationFrame(rainFrame);rainFrame=0;}
      setPlaying(false);exitDemo();invalidateShare();clearAdvisor();clearFork();
      venue=next;city=inputs.city;scenarioSource=config=a;comparisonSource=b;rainOverride=null;
      people=crowd;[baseline,variant]=runs;
      replayFocus=0;selected=null;time=0;feedback={prefix:'A'};
      localizePage(language,previous);rebuild();renderFeedback();
      $('hist-date').value=date;
      ui.shown={date,time:clock(config.start).slice(0,5),n:inputs.add.reduce((x,y)=>x+y,0)};
      ui.source=a;ui.adjusted=b;
      if(location.protocol!=='file:'){
        const url=new URL(location.href);url.hash='';
        url.searchParams.set('demo','history');url.searchParams.set('city',city);
        url.searchParams.set('date',date);history.replaceState(null,'',url);
      }
      showWeather();$('workspace').scrollIntoView({block:'start',behavior:'auto'});
    }catch(error){put('hist-status','error');}
  }
  function resetBatch(){
    ui.epoch++;ui.busy=false;ui.last=null;
    $('hist-run-batch').disabled=false;$('hist-batch-result').hidden=true;$('hist-batch-status').textContent='';
  }
  function saved(sec){
    if(!Number.isFinite(sec))return '—';
    return (sec>0?'+':sec<0?'−':'')+duration(Math.abs(Math.round(sec)));
  }
  function batchResult(model){
    const {results,summary,skipped,filtered,sec,inputs}=model;
    const {wins,ties,losses,median,worst,incomplete,clearancePairs}=summary;
    put('hist-batch-status','finished',{n:format(results.length),skipped:format(skipped),filtered:format(filtered)});
    $('hist-batch-result').hidden=!results.length;
    $('hist-kpis').replaceChildren(...[
      ['wins',format(wins)],['ties',format(ties)],['losses',format(losses)],['median',saved(median)],['worst',saved(worst)],['incomplete',format(incomplete)],['paired',format(clearancePairs)]
    ].map(([key,val])=>{
      const block=document.createElement('div'),dt=document.createElement('dt'),dd=document.createElement('dd');
      dt.textContent=t(key);dd.textContent=val;block.append(dt,dd);return block;
    }));
    const title=document.createElement('p');title.textContent=t('rule');$('hist-kpis').after(title);
    title.id='hist-rule-explanation';document.querySelectorAll('#hist-rule-explanation').forEach(e=>{if(e!==title)e.remove();});
    $('hist-batch-days').replaceChildren(...results.map(row=>{
      const tr=document.createElement('tr'),th=document.createElement('th');
      th.scope='row';th.textContent=row.date;tr.append(th);
      const {a,b}=row;
      const finished=r=>r.lastBoard===null?'—':clock(sec+r.lastBoard);
      for(const value of [finished(a),finished(b),saved(a.lastBoard!==null&&b.lastBoard!==null?a.lastBoard-b.lastBoard:null)]){
        const td=document.createElement('td');td.textContent=value;tr.append(td);
      }
      const td=document.createElement('td'),button=document.createElement('button');
      button.type='button';button.className='ghost';button.textContent=t('one');
      button.setAttribute('aria-label',t('one')+' '+row.date);button.addEventListener('click',()=>install(row.date,inputs));
      td.append(button);tr.append(td);return tr;
    }));
  }
  async function batch(){
    if(commandBusy||ui.busy)return;
    resetBatch();
    const token=ui.epoch;ui.busy=true;$('hist-run-batch').disabled=true;
    try{
      const inputs=makeInput(),wantWet=$('hist-filter').value==='wet',dates=CityHistory.days(inputs.city).slice().sort().reverse();
      let skipped=0,filtered=0;const results=[];
      put('hist-batch-status','loading',{n:format(dates.length)});
      await release();
      for(let i=0;i<dates.length;i++){
        if(token!==ui.epoch)return;
        const date=dates[i], weather=CityHistory.window(inputs.city,date,inputs.base.start);
        if(!weather?.complete)skipped++;
        else if(wantWet&&!weather.wet)filtered++;
        else {
          const res=CityHistory.compareDay({...inputs,date});
          if(res)results.push(res);else skipped++;
        }
        if(i%6===5)await release();
      }
      if(token!==ui.epoch)return;
      if(!results.length){put('hist-batch-status','noDays');return;}
      ui.last={results,summary:CityHistory.aggregate(results),skipped,filtered,sec:inputs.base.start,inputs};
      batchResult(ui.last);
    }catch(error){if(token===ui.epoch)put('hist-batch-status','error');}
    finally{if(token===ui.epoch){ui.busy=false;$('hist-run-batch').disabled=false;}}
  }
  function open(){
    if(commandBusy)return;
    panel.hidden=false;
    if(!$('hist-date').options.length){
      $('hist-city').value=city;pickDates();
      const url=new URLSearchParams(location.search);
      const date=url.get('date');
      if(Array.from($('hist-date').options).some(option=>option.value===date))$('hist-date').value=date;
    }
    showWeather();panel.scrollIntoView({block:'start',behavior:'auto'});$('hist-title').focus({preventScroll:true});
  }
  $('history-open').addEventListener('click',open);
  $('hist-close').addEventListener('click',()=>{
    panel.hidden=true;resetBatch();const menu=$('advanced-tools');
    (menu.open?$('history-open'):menu.querySelector('summary')).focus();
  });
  $('hist-form').addEventListener('submit',event=>{event.preventDefault();install($('hist-date').value);});
  $('hist-run-batch').addEventListener('click',batch);
  for(const id of fields)$(id).addEventListener('change',()=>{
    if(id==='hist-city')pickDates();
    if(id!=='hist-date')resetBatch();
    ui.shown=null;showWeather();
  });
  $('language').addEventListener('change',syncLabels);
  for(const id of ['city','profile','rain-intensity','rain-follow','scenario-form','intervention-form']){
    const el=$(id),event=el.tagName==='FORM'?'submit':el.tagName==='SELECT'?'change':id==='rain-intensity'?'input':'click';
    el.addEventListener(event,()=>{ui.shown=null;if(isShown())showWeather();});
  }
  $('hist-csv').addEventListener('change',async event=>{
    const file=event.target.files[0], token=++ui.importEpoch;
    if(!file)return;
    try{
      if(file.size>2_000_000)throw new RangeError();
      const imported=CityHistoryTransit.parseCSV(await file.text());
      if(token!==ui.importEpoch)return;
      ui.imports=imported;ui.upload={};put('hist-import-status','uploaded',{n:format(ui.imports.length)});
    }catch(error){if(token!==ui.importEpoch)return;ui.upload={error:true};put('hist-import-status','badCSV');}
    $('hist-clear-csv').hidden=!ui.imports.length;showRail();
  });
  $('hist-clear-csv').addEventListener('click',()=>{
    ui.importEpoch++;ui.imports=[];ui.upload=null;$('hist-csv').value='';
    $('hist-import-status').textContent='';$('hist-clear-csv').hidden=true;showRail();
  });
  $('hist-template').addEventListener('click',()=>{
    const csv=CityHistoryTransit.csvTemplate||'city,date,time,station,duration,source,description\n';
    const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
    const a=document.createElement('a');a.download='citybranch-rail-template.csv';a.href=url;a.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  });
  syncLabels();
  if(!snapshot&&new URLSearchParams(location.search).get('demo')==='history')open();
})();

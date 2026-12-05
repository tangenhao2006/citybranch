'use strict';

(() => {
  const $id=id=>document.getElementById(id);
  const words={
    launch:['Toronto future events','多伦多未来活动','Événements futurs à Toronto','Eventos futuros en Toronto','Будущие события в Торонто','فعاليات تورونتو المستقبلية'],
    title:['Plan an event dispersal','预测活动散场','Planifier la sortie du public','Planificar la salida del público','Планирование выхода зрителей','تخطيط مغادرة الجمهور'],
    back:['Back to simulator','返回模拟器','Retour au simulateur','Volver al simulador','К симулятору','العودة إلى المحاكي'],
    scenario:['Describe the event and conditions','描述活动与条件','Décrire l’événement et les conditions','Describe el evento y las condiciones','Опишите событие и условия','صف الفعالية والظروف'],
    exampleButton:['Use the BMO Field example','填入 BMO Field 示例','Exemple BMO Field','Ejemplo de BMO Field','Пример BMO Field','مثال BMO Field'],
    example:['BMO Field concert, 2,000 attendees, heavy snow, TTC subway suspended','BMO 场馆演唱会，2000 名观众，外面下大雪，地铁停运','Concert au BMO Field, 2 000 spectateurs, forte neige, métro fermé','Concierto en BMO Field, 2000 personas, nevada intensa, metro cerrado','Концерт на BMO Field, 2000 человек, сильный снег, метро закрыто','حفل في BMO Field، 2000 شخص، ثلوج كثيفة، المترو مغلق'],
    parse:['Apply description','应用描述','Appliquer','Aplicar descripción','Применить описание','تطبيق الوصف'],
    parsed:['Review the filled fields before comparing. The model covers the BMO Field area.','已填入识别到的条件，请在比较前核对。模型覆盖 BMO Field 周边。','Vérifiez les champs remplis. Le modèle couvre les environs du BMO Field.','Revisa los campos completados. El modelo cubre el entorno de BMO Field.','Проверьте заполненные поля. Модель охватывает район BMO Field.','راجع الحقول المعبأة. يغطي النموذج محيط BMO Field.'],
    noParse:['Enter attendance, a date (YYYY-MM-DD), a 24-hour time, weather or TTC status.','请输入人数、日期（YYYY-MM-DD）、24 小时时间、天气或 TTC 状态。','Indiquez le public, la date (AAAA-MM-JJ), l’heure, la météo ou l’état du TTC.','Indica aforo, fecha (AAAA-MM-DD), hora de 24 h, clima o estado de TTC.','Укажите число зрителей, дату (ГГГГ-ММ-ДД), время, погоду или состояние TTC.','أدخل عدد الحضور أو التاريخ (YYYY-MM-DD) أو الوقت أو الطقس أو حالة TTC.'],
    calendar:['Official calendar ↗','官方活动日历 ↗','Calendrier officiel ↗','Calendario oficial ↗','Официальный календарь ↗','التقويم الرسمي ↗'],
    chooseEvent:['Pick a calendar date or enter your own','选择官方活动日期或手动输入','Date du calendrier ou saisie manuelle','Fecha del calendario o manual','Дата из календаря или вручную','اختر تاريخًا من التقويم أو أدخله يدويًا'],
    custom:['Hypothetical event or manual date','假设活动或手动输入日期','Événement hypothétique ou date manuelle','Evento hipotético o fecha manual','Гипотетическое событие или дата вручную','فعالية افتراضية أو تاريخ يدوي'],
    date:['Toronto date','多伦多当地日期','Date à Toronto','Fecha en Toronto','Дата в Торонто','التاريخ في تورونتو'],
    time:['Dispersal starts (local)','开始散场（当地时间）','Début de sortie (heure locale)','Inicio de la salida (hora local)','Начало выхода (местное время)','بدء المغادرة (الوقت المحلي)'],
    assumptions:['Organizer inputs or estimates','主办方数据或估计值','Données organisateur ou estimations','Datos del organizador o estimaciones','Данные организатора или оценки','بيانات المنظم أو تقديرات'],
    rangeHelp:['Use a value or a range (e.g. 40–50). Gate percentages must add to 100. The remaining mode share is independent walking.','可填单值或区间（如 40–50）。三个出口比例之和须为 100。其余出行比例按自行步行计。','Saisissez une valeur ou une plage (40–50). Le total des portes doit être 100 %. Le reste part à pied.','Introduce un valor o intervalo (40–50). Las puertas deben sumar 100 %. El resto sale a pie.','Введите число или диапазон (40–50). Доли выходов в сумме 100 %. Остальные уходят пешком.','أدخل قيمة أو نطاقًا (40–50). يجب أن يكون مجموع نسب البوابات 100٪. الباقون يغادرون مشيًا.'],
    people:['Attendance','预计观众人数','Public','Asistencia','Число зрителей','عدد الحضور'],
    release:['Exit release (minutes)','观众分批出场时长（分钟）','Écoulement aux portes (min)','Salida por puertas (min)','Выход через ворота (мин)','مدة الخروج من البوابات (دقائق)'],
    gates:['West / BMO / east gates (%)','西 / BMO / 东门（%）','Portes ouest / BMO / est (%)','Puertas oeste / BMO / este (%)','Ворота запад / BMO / восток (%)','بوابات الغرب / BMO / الشرق (%)'],
    gateStress:['Higher-demand gate split (%)','高需求情形的出口分流（%）','Répartition en forte demande (%)','Reparto con mayor demanda (%)','Распределение при высокой нагрузке (%)','توزيع البوابات للطلب الأعلى (%)'],
    railShare:['Exhibition GO share (%)','乘 Exhibition GO（%）','Part Exhibition GO (%)','Cuota Exhibition GO (%)','Доля Exhibition GO (%)','حصة Exhibition GO (%)'],
    eastShare:['Toward Union (% of GO)','往 Union 方向（占 GO 乘客 %）','Vers Union (% de GO)','Hacia Union (% de GO)','К Union (% пассажиров GO)','نحو Union (٪ من ركاب GO)'],
    ttcShare:['TTC-dependent share (%)','依赖 TTC 的比例（%）','Dépendance au TTC (%)','Dependen de TTC (%)','Доля, зависящая от TTC (%)','نسبة المعتمدين على TTC (%)'],
    shuttleShare:['Shuttle share (%)','乘接驳车（%）','Part navette (%)','Cuota del lanzador (%)','Доля шаттлов (%)','حصة الحافلات المكوكية (%)'],
    railSeats:['Free places per GO train','每班 GO 估计可用名额','Places libres par train GO','Plazas libres por tren GO','Свободные места на поезд GO','الأماكن الشاغرة لكل قطار GO'],
    busSeats:['Seats per shuttle','每辆接驳车座位数','Places par navette','Asientos por lanzadera','Мест в шаттле','المقاعد لكل حافلة'],
    ttc:['TTC subway running','TTC 地铁正常运营','Métro TTC en service','Metro TTC operativo','Метро TTC работает','مترو TTC يعمل'],
    ttcChanged:['TTC in this plan','本方案的 TTC 状态','TTC dans ce plan','TTC en este plan','TTC в этом плане','حالة TTC في هذه الخطة'],
    same:['Use event setting','沿用活动设定','Paramètre de l’événement','Usar valor del evento','Как в условиях события','استخدام إعداد الفعالية'],
    on:['Running','正常运营','En service','Operativo','Работает','يعمل'],
    off:['Suspended','停运','Suspendu','Suspendido','Остановлено','متوقف'],
    plans:['Compare dispatch and weather','比较调度与天气','Comparer navettes et météo','Comparar lanzaderas y clima','Сравнить шаттлы и погоду','قارن النقل والطقس'],
    fleet:['Shuttles','接驳车数','Navettes','Lanzaderas','Шаттлы','عدد الحافلات'],
    weather:['Weather','天气','Météo','Clima','Погода','الطقس'],
    weatherCompare:['Test dry, light rain and heavy rain','对比干燥、小雨、暴雨','Tester sec, pluie légère et forte','Probar seco, lluvia ligera e intensa','Сравнить сухо, слабый дождь и ливень','اختبار الجفاف والمطر الخفيف والغزير'],
    redirect:['GO riders redirected to shuttles (%)','原计划乘 GO、现改乘接驳的比例（%）','Voyageurs GO redirigés vers les navettes (%)','Viajeros de GO desviados a lanzaderas (%)','Доля пассажиров GO, переведённых на шаттлы (%)','نسبة ركاب GO المحوّلين إلى الحافلات (%)'],
    flurries:['Light snow','小雪','Neige faible','Nieve ligera','Слабый снег','ثلوج خفيفة'],
    forecastBasis:['The forecast plan uses the most disruptive hourly condition in the four-hour window.','预报方案使用四小时内影响最大的一档逐小时天气。','Le plan utilise la condition horaire la plus pénalisante sur quatre heures.','El plan usa la condición horaria más adversa de las cuatro horas.','Берётся самый неблагоприятный час за четыре часа.','تستخدم الخطة أشد حالة جوية خلال الساعات الأربع.'],
    dry:['Dry','干燥','Sec','Seco','Сухо','جاف'],
    light:['Light rain','小雨','Pluie légère','Lluvia ligera','Слабый дождь','مطر خفيف'],
    rain:['Heavy rain','暴雨','Forte pluie','Lluvia intensa','Ливень','مطر غزير'],
    snow:['Heavy snow / ice','大雪 / 冰冻','Forte neige / verglas','Nieve intensa / hielo','Сильный снег / лёд','ثلوج كثيفة / جليد'],
    forecast:['Official hourly forecast','官方逐小时预报','Prévision horaire officielle','Pronóstico oficial por hora','Официальный почасовой прогноз','التوقع الرسمي للساعة'],
    run:['Compare A / B / C','比较 A / B / C','Comparer A / B / C','Comparar A / B / C','Сравнить A / B / C','مقارنة A / B / C'],
    loading:['Checking GO, road restrictions and weather…','正在查 GO 班表、道路限制及天气…','Vérification GO, routes et météo…','Consultando GO, vías y clima…','Проверка GO, дорог и погоды…','جارٍ التحقق من GO والطرق والطقس…'],
    invalid:['Check the dates, numeric ranges, gate totals and mode shares.','请检查日期、数值区间及出口和出行比例。','Vérifiez dates, plages et pourcentages.','Revisa fechas, intervalos y porcentajes.','Проверьте даты, диапазоны и доли.','تحقق من التواريخ والنطاقات والنسب.'],
    clockChange:['This window crosses a Toronto clock change. Choose another time.','此时段跨越多伦多夏令时切换，请换一个时段。','Cette plage traverse un changement d’heure à Toronto.','El intervalo cruza un cambio de hora de Toronto.','Интервал пересекает перевод часов в Торонто.','الفترة تعبر تغيير التوقيت في تورونتو.'],
    ready:['Comparison updated','已更新对照结果','Comparaison mise à jour','Comparación actualizada','Сравнение обновлено','تم تحديث المقارنة'],
    stale:['Inputs changed. Compare again to update the results.','输入已变更，请重新比较以刷新结果。','Paramètres modifiés. Relancez la comparaison.','Datos modificados. Compara de nuevo.','Данные изменились. Повторите сравнение.','تغيرت المدخلات. أعد المقارنة.'],
    missingForecast:['Choose a weather scenario for any plan without hourly forecast coverage.','至少一个方案缺少逐小时预报，请为该方案选择天气情景。','Choisissez une météo pour les plans sans prévision horaire.','Elige un escenario para los planes sin pronóstico por hora.','Выберите погоду для планов без почасового прогноза.','اختر حالة طقس للخطط بلا توقع ساعي.'],
    mapNote:['Toronto Centreline. The green line is the modeled shuttle route to the district boundary.','底图来自 Toronto Centreline。绿色为模拟接驳车驶离场区的路线。','Fond Toronto Centreline. Vert : trajet de navette jusqu’à la limite du secteur.','Fondo Toronto Centreline. En verde, la ruta hasta el límite del área.','Toronto Centreline. Зелёным показан маршрут до границы района.','الخريطة من Toronto Centreline. الخط الأخضر مسار الحافلة إلى حدود المنطقة.'],
    mapLabel:['BMO Field, Exhibition GO and the district shuttle route','BMO Field、Exhibition GO 和场区接驳路线','BMO Field, Exhibition GO et trajet de navette','BMO Field, Exhibition GO y ruta de lanzadera','BMO Field, Exhibition GO и маршрут шаттла','BMO Field وExhibition GO ومسار الحافلة'],
    pickup:['Shuttle pickup','接驳上车点','Arrêt navette','Parada lanzadera','Посадка на шаттл','موقف الحافلات'],
    sources:['Data used','数据来源与覆盖','Données utilisées','Datos utilizados','Использованные данные','البيانات المستخدمة'],
    counts:['Historical street measurements','历史车速、车流与行人计数','Mesures routières historiques','Mediciones viales históricas','Исторические дорожные измерения','قياسات المرور التاريخية'],
    license:['Contains information licensed under the Open Government Licence – Toronto.','包含依据《开放政府许可证 — 多伦多》使用的资料。','Contient des données sous licence du gouvernement ouvert de Toronto.','Incluye datos con Licencia de Gobierno Abierto de Toronto.','Данные по открытой лицензии города Торонто.','يتضمن معلومات مرخصة بموجب رخصة حكومة تورونتو المفتوحة.'],
    results:['Estimated district clearance','预计全部离场时间','Temps estimé de sortie du secteur','Tiempo estimado para desalojar el área','Оценка времени выхода из района','الوقت التقديري لمغادرة المنطقة'],
    modelNote:['Four-hour model. Counts GO departures, shuttles reaching the boundary, and modeled walking to the boundary or TTC. A TTC outage sends its assigned riders to shuttles. No late-train or platform capacity forecast.','模拟四小时。乘客随 GO 发车、接驳到达场区边界或步行至边界 / TTC 时计为离场。TTC 停运时，相应乘客改乘接驳车。未预测列车晚点或站台容量。','Simulation de quatre heures. Sortie par départ GO, arrivée de navette, marche vers la limite ou le TTC. Une panne TTC déporte ses usagers vers les navettes. Retards GO et capacité des quais non prévus.','Simulación de cuatro horas. Se cuenta la salida en GO, llegada de la lanzadera, o a pie al límite o TTC. Si se suspende TTC, sus viajeros usan lanzaderas. No estima retrasos de GO ni aforo de andenes.','Четыре часа: отправление GO, прибытие шаттла к границе, ходьба до границы или TTC. При закрытии TTC его пассажиры едут шаттлом. Задержки GO и вместимость платформ не прогнозируются.','محاكاة أربع ساعات. تُحسب المغادرة عند انطلاق GO أو وصول الحافلة إلى الحد أو المشي إليه أو إلى TTC. عند توقف TTC ينتقل ركابه إلى الحافلات. لا يتوقع النموذج تأخر GO أو سعة الأرصفة.'],
    caseNote:['The cases combine the input range endpoints. They are sensitivity tests, with fewer seats and shuttles in the constrained case.','两种情形组合输入区间的端点。受限情形使用较少的名额和车辆，供敏感性比较。','Les deux cas combinent les bornes. Le cas contraint utilise moins de places et de navettes.','Los casos combinan los extremos de cada intervalo. El caso restringido tiene menos plazas y vehículos.','Варианты используют границы диапазонов. В ограниченном варианте меньше мест и шаттлов.','تجمع الحالتان أطراف النطاقات. تستخدم الحالة المقيّدة مقاعد وحافلات أقل.'],
    plan:['Plan / case','方案 / 假设','Plan / cas','Plan / caso','План / случай','الخطة / الحالة'],
    lower:['Flexible','宽松','Souple','Flexible','Свободный','مرنة'],
    higher:['Constrained','受限','Contraint','Restringido','Ограниченный','مقيّدة'],
    clear:['Clearance','全部离场','Fin de sortie','Desalojo','Выход завершён','اكتمال المغادرة'],
    left:['Still in area','仍未离场','Encore sur place','Aún en el área','Остались в районе','ما زالوا في المنطقة'],
    rail:['Left by GO','经 GO 离场','Sortis par GO','Salieron por GO','Уехали на GO','غادروا عبر GO'],
    bus:['Left by shuttle','经接驳离场','Sortis en navette','Salieron en lanzadera','Уехали шаттлом','غادروا بالحافلة'],
    delta:['vs A','相对 A','vs A','frente a A','к A','مقابل A'],
    incomplete:['Over 4 h','4 小时内未清空','Plus de 4 h','Más de 4 h','Более 4 ч','أكثر من 4 ساعات'],
    minute:['min','分钟','min','min','мин','د'],
    chart:['Constrained case · cumulative departures from the district','受限情形 · 累计离场人数','Cas contraint · sorties cumulées','Caso restringido · salidas acumuladas','Ограниченный вариант · накопленный выход','الحالة المقيّدة · إجمالي المغادرين التراكمي'],
    outside:['Outside published coverage','超出已发布数据范围','Hors couverture publiée','Fuera de cobertura','Вне опубликованного периода','خارج التغطية المنشورة'],
    partial:['Partial coverage','部分时段有数据','Couverture partielle','Cobertura parcial','Частичное покрытие','تغطية جزئية'],
    unavailable:['Unavailable','暂不可用','Indisponible','No disponible','Недоступно','غير متاح'],
    ok:['Loaded','已载入','Chargé','Cargado','Загружено','تم التحميل'],
    static:['Live sources require the CityBranch server. Showing estimates from the bundled municipal data and available inputs.','实时数据需通过 CityBranch 服务加载。当前使用随应用附带的市府资料及已输入的假设。','Les sources en direct nécessitent le serveur CityBranch. Estimations à partir des données municipales intégrées.','Las fuentes en vivo requieren el servidor CityBranch. Se usan datos municipales incluidos y supuestos.','Для актуальных источников нужен сервер CityBranch. Используются встроенные данные и оценки.','تتطلب المصادر المباشرة خادم CityBranch. تُستخدم بيانات البلدية المضمنة والافتراضات.'],
    noTrains:['No scheduled trains with boarding in this window.','此时段没有可上车的计划班次。','Aucun départ avec embarquement sur cette plage.','No hay trenes con embarque en este intervalo.','В это время нет поездов с посадкой.','لا توجد قطارات مجدولة تسمح بالصعود خلال الفترة.'],
    east:['Toward Union','往 Union','Vers Union','Hacia Union','К Union','نحو Union'],
    west:['Westbound','往西','Vers l’ouest','Hacia el oeste','На запад','غربًا'],
    noRestrictions:['No overlapping records in the current municipal feed. Future restrictions can change.','当前市府馈送无重叠记录。未来封路仍可能变动。','Aucun relevé correspondant. Les restrictions peuvent changer.','No hay registros coincidentes. Las restricciones pueden cambiar.','Нет совпадающих записей. Ограничения могут измениться.','لا توجد سجلات متداخلة. قد تتغير القيود.'],
    closure:['Closure','封路','Fermeture','Cierre','Перекрытие','إغلاق'],
    restriction:['Restriction','通行限制','Restriction','Restricción','Ограничение','قيد'],
    planned:['Planned','计划','Planifié','Planificado','Плановое','مخطط'],
    unplanned:['Unplanned','临时','Non planifié','Imprevisto','Внеплановое','طارئ'],
    blocked:['No shuttle route through the modeled road network','模拟路网中已无可通行的接驳路线','Pas de trajet navette sur le réseau modélisé','No hay ruta de lanzadera en la red modelada','На моделируемой сети нет маршрута','لا يوجد مسار حافلات في الشبكة النموذجية'],
    vehicles:['vehicles','辆车','véhicules','vehículos','авто','مركبة'],
    pedestrians:['pedestrians','位行人','piétons','peatones','пешеходов','مشاة'],
  };
  const letters=['a','b','c'];
  const dateField=$id('future-date');
  const form=$id('future-form');
  const panel=$id('future-panel');
  const selectEvent=$id('future-event');
  const defaultRoute=CityFutureStreets.plan(CityTorontoStreets,{});
  const empty={status:'unavailable'};
  const locale=()=>$id('language').value;
  const t=key=>words[key]?.[Math.max(0,['en','zh','fr','es','ru','ar'].indexOf(locale()))]??key;
  const value=name=>$id('future-'+name).value;
  const n=value=>new Intl.NumberFormat(locale(),{maximumFractionDigits:1}).format(value);
  const localDate=date=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Toronto'}).format(date);
  const time=minute=>new Intl.DateTimeFormat(locale(),{timeZone:'UTC',hour:'2-digit',minute:'2-digit',hourCycle:'h23'})
    .format(new Date(Date.UTC(2020,0,1,0,minute)));
  function departureClock(date,minute){
    if(minute<1440||!date)return time(minute);
    const midnight=Date.parse(date+'T00:00:00Z');
    return new Intl.DateTimeFormat(locale(),{timeZone:'UTC',dateStyle:'short',timeStyle:'short',hourCycle:'h23'})
      .format(new Date(midnight+minute*60000));
  }
  const stamp=source=>new Intl.DateTimeFormat(locale(),{timeZone:'America/Toronto',dateStyle:'short',timeStyle:'short'}).format(new Date(source));
  const list=(id,text)=>$id(id).replaceChildren(...text.map(line=>{
    const element=document.createElement('li');
    element.textContent=line;
    return element;
  }));
  let current=null, events=[],eventsLoaded=false,statusKey='',parseKey='',dirty=false,requestId=0;
  let route=defaultRoute;
  let data={rail:empty,roads:empty,weather:empty};

  function setStatus(key){
    statusKey=key;
    $id('future-status').textContent=t(key);
  }

  function translatedOptions(select,keys,initial){
    const saved=select.value||initial;
    select.replaceChildren(...keys.map(key=>new Option(t(key),key)));
    select.value=saved;
  }

  function translate(){
    for(const node of document.querySelectorAll('[data-future]'))node.textContent=t(node.dataset.future);
    for(const letter of letters){
      translatedOptions($id('future-weather-'+letter),['dry','light','rain','snow','forecast'],'snow');
      if(letter!=='a')translatedOptions($id('future-ttc-'+letter),['same','on','off'],'same');
    }
    updateCalendar();
    $id('future-parse-status').textContent=t(parseKey);
    setStatus(statusKey);
    $id('future-map').setAttribute('aria-label',t('mapLabel'));
    drawMap();
    showSources();
    if(current)showResults();
  }

  function updateCalendar(){
    const chosen=selectEvent.value;
    selectEvent.replaceChildren(new Option(t('custom'),''),
      ...events.map((event,index)=>new Option(event.title+' · '+event.first+(event.last===event.first?'':' – '+event.last),String(index))));
    selectEvent.value=chosen;
    $id('future-event-field').hidden=!events.length;
  }

  async function get(path){
    if(location.protocol==='file:')return null;
    try{
      const response=await fetch(new URL('../api/toronto/'+path,document.baseURI),
        {signal:AbortSignal.timeout(28000),headers:{Accept:'application/json'}});
      if(response.status===400)return {clockChange:true};
      if(response.ok&&response.headers.get('Content-Type')?.includes('application/json'))return await response.json();
    }catch{/* The offline view still uses the bundled municipal data. */}
    return null;
  }

  async function open(){
    if(typeof commandBusy!=='undefined'&&commandBusy)return;
    if(typeof setPlaying==='function')setPlaying(false);
    $id('city-sandbox').hidden=true;
    panel.hidden=false;
    $id('future-title').focus({preventScroll:true});
    window.scrollTo(0,0);
    if(!eventsLoaded){
      eventsLoaded=true;
      const source=await get('events');
      if(source?.status==='ok'){
        events=source.items;
        updateCalendar();
      }else eventsLoaded=false;
    }
  }

  function changed(){
    if(!current&&statusKey!=='loading')return;
    dirty=true;
    if(statusKey!=='loading')setStatus('stale');
  }

  function parse(){
    const input=CityFutureToronto.readScenario(value('scenario'));
    parseKey=Object.keys(input).length?'parsed':'noParse';
    $id('future-parse-status').textContent=t(parseKey);
    if(input.people!==undefined)$id('future-people').value=input.people;
    if(input.date){dateField.value=input.date;selectEvent.value='';}
    if(input.time)$id('future-time').value=input.time;
    if(input.ttc!==undefined)$id('future-ttc').checked=input.ttc;
    if(input.weather)for(const letter of letters)$id('future-weather-'+letter).value=input.weather;
    if(parseKey==='parsed')changed();
  }

  function range(field,min,max){
    const text=CityFutureToronto.normalizeNumbers(value(field)).trim()
      .replace(/(\d)[, .\u202f](?=\d{3}(?:\D|$))/gu,'$1');
    const match=text.match(/^(\d+)\s*(?:[-–—~至]\s*(\d+))?$/u);
    if(!match)return null;
    const a=Number(match[1]),b=Number(match[2]??match[1]);
    return a>=min&&b<=max&&a<=b?[a,b]:null;
  }

  function gates(field){
    const split=CityFutureToronto.normalizeNumbers(value(field)).trim().split(/\s*\/\s*/u);
    return split.length===3&&split.every(x=>/^\d{1,3}$/u.test(x))&&split.reduce((sum,x)=>sum+Number(x),0)===100?
      split.map(Number):null;
  }

  function readForm(){
    const people=range('people',1,60000),release=range('release',1,180);
    const goSeats=range('go-seats',0,2000),shuttleSeats=range('seats',1,150);
    const splits=[gates('gates'),gates('gates2')];
    const [railShare,ttcShare,shuttleShare,eastbound]=['rail','ttc-share','shuttle-share','east'].map(field=>Number(value(field)));
    const [hour,minute]=value('time').split(':').map(Number);
    const fleets=letters.map(letter=>range('fleet-'+letter,0,200));
    if(!people||!release||!goSeats||!shuttleSeats||splits.includes(null)||fleets.includes(null)||
      railShare+ttcShare+shuttleShare>100||!dateField.value||!Number.isInteger(hour+minute))return null;
    const base={railShare,ttcShare,shuttleShare,eastbound,start:hour*60+minute,horizon:240,
      date:dateField.value,ttc:$id('future-ttc').checked};
    return {
      cases:[0,1].map(i=>({...base,people:people[i],release:release[i],goSeats:goSeats[1-i],
        shuttleSeats:shuttleSeats[1-i],gates:splits[i]})),
      plans:[1,0].map(i=>letters.map((letter,index)=>{
        const ttc=index===0?'same':value('ttc-'+letter);
        return {fleet:fleets[index][i],weather:value('weather-'+letter),ttc:ttc==='same'?base.ttc:ttc==='on',
          redirect:index===0?0:Number(value('redirect-'+letter))};
      }))
    };
  }

  async function submit(event){
    event.preventDefault();
    if($id('future-scenario').value!==lastDescription)applyDescription();
    const input=readForm();
    if(!input){setStatus('invalid');return;}
    const [base]=input.cases;
    const revision=++requestId;
    const button=$id('future-run');
    button.disabled=true;
    dirty=false;
    setStatus('loading');
    $id('future-results').hidden=true;
    const result=await get('window?'+new URLSearchParams({date:base.date,start:String(base.start)}));
    if(revision!==requestId)return;
    button.disabled=false;
    if(result?.clockChange){current=null;setStatus('clockChange');return;}
    data=result||{rail:empty,roads:empty,weather:empty};
    route=CityFutureStreets.plan(CityTorontoStreets,data.roads);
    drawMap();
    showSources();
    if(data.weather.status!=='ok'&&input.plans[0].some(plan=>plan.weather==='forecast')){
      current=null;
      setStatus('missingForecast');
      return;
    }
    current={...input,results:input.cases.map((a,i)=>
      CityFutureToronto.compare(a,{...data,shuttle:route},input.plans[i]))};
    showResults();
    $id('future-results').hidden=false;
    setStatus(dirty?'stale':result?'ready':'static');
    if(!panel.hidden)$id('future-results-title').focus({preventScroll:true});
  }

  function showSources(){
    const {rail,roads,weather}=data;
    const span=(id,source,suffix='')=>{
      $id(id).textContent=t(source.status)+(suffix?' · '+suffix:'')+(source.fetched?' · '+stamp(source.fetched):'');
    };
    span('future-rail-state',rail,rail.first?rail.first+' – '+rail.last:'');
    span('future-roads-state',roads);
    span('future-weather-state',weather,weather.issued?stamp(weather.issued):'');
    $id('future-snapshot').textContent='Toronto Centreline · '+CityTorontoStreets.collected;
    const trains=(rail.departures||[]).map(train=>departureClock(data.date,train.minute)+' · '+t(train.direction)+' · '+(train.headsign||'GO'));
    list('future-trains',trains.length?trains:rail.status==='ok'?[t('noTrains')]:[]);
    const report=(roads.items||[]).map(item=>[
      item.description||item.name,t(item.closed?'closure':'restriction'),t(item.planned?'planned':'unplanned'),
      item.intervals.map(([a,b])=>stamp(a)+' – '+stamp(b)).join(', ')
    ].join(' · '));
    if(route.status==='blocked')report.unshift(t('blocked'));
    list('future-restrictions',report.length?report:roads.status==='ok'?[t('noRestrictions')]:[]);
    const hours=(weather.hours||[]).map(hour=>stamp(hour.at)+' · '+(hour.condition[locale()]||hour.condition.en)+' · '+t(hour.kind));
    if(weather.status==='ok')hours.unshift(t('forecastBasis'));
    list('future-hours',hours);
    const speed=(route.samples||[]).map(sample=>[
      sample.name,sample.date,sample.speed===null?'—':n(sample.speed)+' km/h',
      sample.volume===null?'—':n(sample.volume)+' '+t('vehicles')+'/24 h'
    ].join(' · '));
    const counts=(route.counts||[]).map(sample=>[
      sample.name,sample.date,n(sample.vehicles)+' '+t('vehicles'),n(sample.pedestrians)+' '+t('pedestrians'),n(sample.hours)+' h'
    ].join(' · '));
    list('future-counts',[...speed,...counts]);
  }

  function showResults(){
    const tbody=$id('future-result-rows');
    tbody.replaceChildren();
    for(const [index,letter] of letters.entries()){
      for(const [caseIndex,a] of current.cases.entries()){
        const baseline=current.results[caseIndex][0], result=current.results[caseIndex][index];
        const plan=current.plans[caseIndex][index];
        const tr=tbody.insertRow();
        const th=document.createElement('th');
        th.scope='row';
        th.textContent=letter.toUpperCase()+' · '+t(caseIndex?'higher':'lower');
        th.title=[n(a.people),n(plan.fleet)+' '+t('fleet'),t(plan.weather),t(plan.ttc?'on':'off')].join(' · ');
        tr.append(th);
        let delta='—';
        if(index&&result.clear!==null&&baseline.clear!==null){
          delta=new Intl.NumberFormat(locale(),{signDisplay:'exceptZero'}).format(result.clear-baseline.clear)+' '+t('minute');
        }else if(index&&result.remaining!==baseline.remaining){
          delta=new Intl.NumberFormat(locale(),{signDisplay:'exceptZero'}).format(result.remaining-baseline.remaining)+' '+t('left');
        }
        const clear=result.clear===null?t('incomplete'):departureClock(a.date,a.start+result.clear)+' (+'+n(result.clear)+' '+t('minute')+')';
        for(const entry of [clear,n(result.remaining),n(result.rail),n(result.shuttle),delta])tr.insertCell().textContent=entry;
      }
    }
    drawChart();
  }

  function drawMap(){
    const canvas=$id('future-map'),ctx=canvas.getContext('2d');
    const x=lon=>(lon+79.430)/.026*840;
    const y=lat=>(43.643-lat)/.016*510;
    function line(path,color,width){
      if(!path?.length)return;
      ctx.beginPath();
      for(const [i,[lon,lat]] of path.entries()){
        if(i)ctx.lineTo(x(lon),y(lat));else ctx.moveTo(x(lon),y(lat));
      }
      ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();
    }
    function marker(point,label,colour,offset){
      const [lon,lat]=point, left=x(lon), top=y(lat);
      ctx.fillStyle=colour;ctx.beginPath();ctx.arc(left,top,5,0,Math.PI*2);ctx.fill();
      ctx.font='bold 15px system-ui';ctx.textAlign='start';
      ctx.strokeStyle='#0e1925';ctx.lineWidth=5;ctx.strokeText(label,left+11,top+offset);
      ctx.fillText(label,left+11,top+offset);
    }
    ctx.fillStyle='#0e1925';ctx.fillRect(0,0,840,510);
    ctx.lineJoin='round';ctx.lineCap='round';
    for(const [,,kind,,path] of CityTorontoStreets.roads){
      const style={
        'Major Arterial':['#476078',3],'Minor Arterial':['#395368',2.6],
        'Major Railway':['#617198',1.5],'Major Shoreline':['#3a7895',2.25]
      }[kind]||['#253a4c',1.3];
      line(path,...style);
    }
    line(route.outgoing,'#71e1c5',4);
    for(const item of data.roads.items||[])line(item.points,item.closed?'#ff998c':'#f1b760',4);
    marker(CityFutureStreets.field,'BMO Field','#f2fb94',4);
    marker(CityFutureStreets.go,'Exhibition GO','#a9bcff',-8);
    marker(CityFutureStreets.pickup,t('pickup'),'#71e1c5',18);
  }

  function drawChart(){
    const canvas=$id('future-chart'),ctx=canvas.getContext('2d');
    const people=current.cases[1].people;
    const [x,y,w,h]=[84,25,726,196];
    ctx.clearRect(0,0,840,292);
    ctx.font='14px system-ui';ctx.textAlign='right';
    ctx.fillStyle='#a4b1c1';ctx.strokeStyle='#35475a';ctx.lineWidth=1;
    for(const i of [0,1,2,3,4]){
      const row=y+h-i*h/4;
      ctx.beginPath();ctx.moveTo(x,row);ctx.lineTo(x+w,row);ctx.stroke();
      ctx.fillText(n(Math.round(people*i/4)),x-12,row+4);
      ctx.fillText(n(i*60)+'′',x+w*i/4,y+h+24);
    }
    for(const [i,result] of current.results[1].entries()){
      const color=['#f2fb94','#71e1c5','#9bbcff'][i];
      ctx.beginPath();ctx.strokeStyle=color;ctx.lineWidth=3;
      ctx.setLineDash([[],[9,4],[3,5]][i]);
      for(const [minute,count] of result.timeline.entries())ctx.lineTo(x+minute*w/240,y+h-count*h/people);
      ctx.stroke();ctx.setLineDash([]);
      ctx.fillStyle=color;ctx.fillText(letters[i].toUpperCase(),x+25+52*i,270);
    }
    canvas.setAttribute('aria-label',t('chart')+' · A / B / C');
  }

  let lastDescription='';
  function applyDescription(){
    parse();
    lastDescription=value('scenario');
  }
  $id('future-open').addEventListener('click',open);
  $id('future-back').addEventListener('click',()=>{
    panel.hidden=true;
    $id('city-sandbox').hidden=false;
    $id('future-open').focus();
  });
  $id('future-example').addEventListener('click',()=>{
    $id('future-scenario').value=t('example');
    applyDescription();
  });
  $id('future-parse').addEventListener('click',applyDescription);
  $id('future-weather-compare').addEventListener('click',()=>{
    const fleet=value('fleet-a');
    for(const [i,letter] of letters.entries()){
      $id('future-weather-'+letter).value=['dry','light','rain'][i];
      $id('future-fleet-'+letter).value=fleet;
      if(i){$id('future-ttc-'+letter).value='same';$id('future-redirect-'+letter).value=0;}
    }
    changed();
  });
  selectEvent.addEventListener('change',()=>{
    const event=selectEvent.value===''?null:events[Number(selectEvent.value)];
    if(event)dateField.value=event.first>dateField.min?event.first:dateField.min;
    changed();
  });
  dateField.addEventListener('input',()=>{selectEvent.value='';});
  form.addEventListener('input',changed);
  form.addEventListener('submit',submit);
  $id('language').addEventListener('change',translate);
  dateField.min=localDate(new Date());
  let nextDate=new Date(Date.now()+86400000);
  while(['Sat','Sun'].includes(new Intl.DateTimeFormat('en-US',{timeZone:'America/Toronto',weekday:'short'}).format(nextDate))){
    nextDate=new Date(nextDate.getTime()+86400000);
  }
  dateField.value=localDate(nextDate);
  translate();
})();

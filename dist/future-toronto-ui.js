'use strict';

(() => {
  const $id=id=>document.getElementById(id);
  const words={
    otherMode:["Other transit","其他公交","Autres transports","Otro transporte","Другой транспорт","نقل آخر"],
    railMode:["Rail","轨道","Rail","Tren","Рельсовый","قطار"],
    genericExample:["concert, 2,000 attendees, 22:00","演唱会，2000 名观众，22:00 散场","concert, 2 000 spectateurs, 22:00","concierto, 2000 personas, 22:00","концерт, 2000 человек, 22:00","حفل، 2000 شخص، 22:00"],
    londonSourceNote:['TfL road reports are for reference. The modeled route and ride-hail rates are assumptions.','TfL 道路通告供参考。模拟道路路线和网约车参数仍为假设。','Signalements TfL à titre indicatif. Trajet et VTC estimés.','Avisos TfL de referencia. Recorrido y viajes por app supuestos.','Сообщения TfL для справки. Маршрут и такси оценочные.','بلاغات TfL للمرجع. المسار وخدمة السيارات افتراضيان.'],
    noTflRestrictions:['No overlapping TfL reports near the venue in the current feed.','当前 TfL 馈送未列出与该时段重叠的场馆附近通告。','Aucun signalement TfL correspondant près du site.','Sin avisos TfL coincidentes cerca del recinto.','Рядом с площадкой нет совпадающих сообщений TfL.','لا بلاغات TfL متطابقة قرب المكان.'],
    nyRideMethod:['NYC TLC Zone 93 completed trips, June–July 2025, and Citi Field home games. Uses comparable hours and the extra pickups on game days. Summer observations are an approximation for other seasons.','使用 NYC TLC 第 93 区 2025 年 6–7 月完单和 Citi Field 主场赛程，按可比时段及比赛日接客增量估算。非夏季把这组数据作为近似。','Courses TLC zone 93, juin–juillet 2025, et matchs à Citi Field. Heures comparables et surplus les jours de match. Approximation hors été.','Viajes TLC de la zona 93, junio–julio de 2025, y partidos en Citi Field. Horas comparables y recogidas adicionales. Aproximación fuera de verano.','Поездки TLC в зоне 93 за июнь–июль 2025 и матчи Citi Field. Сравниваются часы и прирост поездок. Для других сезонов это приближение.','رحلات الدائرة 93 في يونيو ويوليو 2025 ومباريات سيتي فيلد. تُستخدم الساعات المتشابهة والرحلات الإضافية. تقدير لبقية الفصول.'],
    nyCoverage:['Parking release is modeled. Local road restrictions are unavailable.','停车放行为模拟假设，未接入当地封路资料。','Sortie du parking modélisée. Restrictions locales indisponibles.','Salida de aparcamiento simulada. Cierres locales no disponibles.','Выезд с парковки смоделирован. Данные о перекрытиях недоступны.','مغادرة المواقف محاكاة. الإغلاقات المحلية غير متاحة.'],
    nyRideAutomatic:['Ride-hail values use NYC TLC history. Mode shares are editable event assumptions.','网约车等待和接客量使用纽约 TLC 历史数据估算。出行比例可调整。','Les paramètres VTC proviennent de l’historique TLC. Les parts modales sont réglables.','Los parámetros por app usan el historial de TLC. Las cuotas son ajustables.','Используются данные TLC. Доли видов транспорта можно менять.','تُستخدم بيانات TLC التاريخية لخدمة السيارات. نسب وسائل النقل قابلة للتعديل.'],
    advancedAssumptions:['Advanced assumptions','高级假设','Hypothèses avancées','Supuestos avanzados','Расширенные допущения','افتراضات متقدمة'],
    advancedSummary:['{people} attendees · shuttles A {a} / B {b} / C {c}','{people} 名观众 · 接驳车 A {a} / B {b} / C {c} 辆','{people} spectateurs · navettes A {a} / B {b} / C {c}','{people} personas · autobuses A {a} / B {b} / C {c}','{people} зрителей · автобусы A {a} / B {b} / C {c}','{people} شخص · حافلات A {a} / B {b} / C {c}'],
    defaultsNote:['Calculated with the default assumptions. Open Advanced assumptions to change attendance, travel modes or plans, then compare again.','已按默认假设算出结果。要改人数、出行方式或调度方案，打开“高级假设”修改后再比较。','Calculé avec les hypothèses par défaut. Ouvrez Hypothèses avancées pour modifier le public, les modes ou les plans, puis comparez à nouveau.','Calculado con los supuestos predeterminados. Abre Supuestos avanzados para cambiar asistencia, modos o planes y vuelve a comparar.','Рассчитано по допущениям по умолчанию. Откройте «Расширенные допущения», чтобы изменить число зрителей, виды транспорта или планы, и сравните снова.','حُسبت النتائج بالافتراضات الافتراضية. افتح «افتراضات متقدمة» لتغيير عدد الحضور أو وسائل التنقل أو الخطط، ثم قارن مجددًا.'],
    replayFold:['Minute-by-minute replay: queues, chart and map','逐分钟回放：排队、曲线与地图','Rejeu minute par minute : files, graphique et carte','Reproducción minuto a minuto: colas, gráfico y mapa','Поминутный повтор: очереди, график и карта','إعادة عرض دقيقة بدقيقة: الطوابير والرسم والخريطة'],
    cityField:['City','城市','Ville','Ciudad','Город','المدينة'],
    venueInfo:['Venue and access ↗','场馆与交通 ↗','Site et accès ↗','Recinto y acceso ↗','Арена и доступ ↗','المكان والوصول ↗'],
    operatorSource:['Operator data','运营方资料','Données opérateur','Datos del operador','Данные оператора','بيانات المشغل'],
    localEstimates:['Estimates for this venue','此场馆的模拟假设','Hypothèses pour ce site','Supuestos del recinto','Параметры площадки','افتراضات هذا المكان'],
    localEstimateNote:['Use a train interval only when the operator’s timetable is missing. Zero leaves the rail data gap visible. Road and ride-hail inputs are local assumptions.','仅在缺少可用班表时使用假设班距。填 0 会保留数据缺口。道路和网约车参数为当地情景假设。','Intervalle simulé seulement si les horaires manquent. Zéro conserve le manque de données. Les paramètres routiers sont des hypothèses.','Usa intervalo supuesto solo si faltan horarios. Cero conserva el vacío. Los parámetros de carretera son supuestos.','Интервал задаётся только при отсутствии расписания. Ноль сохраняет пробел данных. Дорожные параметры оценочные.','يُستخدم الفاصل التقديري عند غياب الجدول. الصفر يبقي الفجوة ظاهرة. مدخلات الطرق تقديرية.'],
    headway:['Fallback trains every (min)','无班表时的假设班距（分钟）','Intervalle de secours (min)','Intervalo alternativo (min)','Запасной интервал (мин)','الفاصل البديل (دقيقة)'],
    lastRail:['Assumed last departure','假设末班时间','Dernier départ supposé','Última salida supuesta','Последний рейс по допущению','آخر مغادرة مفترضة'],
    roadMinutes:['Road exit travel (min)','到道路出口车程（分钟）','Trajet routier jusqu’à la sortie (min)','Viaje a la salida vial (min)','Время до выезда (мин)','زمن الوصول للمخرج (دقيقة)'],
    localRideWait:['Assumed ride-hail wait (min)','假设网约车等待（分钟）','Attente VTC supposée (min)','Espera por app supuesta (min)','Ожидание такси (допущение, мин)','انتظار سيارة التطبيق (افتراضي)'],
    localRideRate:['Assumed ride-hail pickups (cars/min)','假设网约车接客（辆／分钟）','Prises en charge VTC supposées (véh./min)','Recogidas supuestas (coches/min)','Посадки в такси (допущение, машин/мин)','ركوب سيارات التطبيقات المفترض (مركبة/دقيقة)'],
    history:['2024 seasonal rainfall','2024 同季历史降雨','Pluie saisonnière 2024','Lluvia estacional de 2024','Сезонные осадки 2024','أمطار الموسم لعام 2024'],
    historyNote:['Historical 2024 rainfall, same month and hours. Cases use the median and a wetter sample rank.','使用 2024 年同月同时段历史降雨。两种情形分别参考中位和偏湿样本。','Pluie de 2024, même mois et mêmes heures. Cas médian et humide.','Lluvia de 2024, mismo mes y horas. Caso mediano y húmedo.','Осадки 2024 года в тот же месяц и часы. Медианный и более дождливый случаи.','أمطار 2024 للشهر والساعات نفسها. حالة وسطية وأخرى أكثر مطرًا.'],
    localSourceNote:['Road closures and venue ride-hail records are unavailable in this profile.','当前方案缺少当地封路及场馆网约车历史记录。','Restrictions routières et relevés VTC du site indisponibles.','Cierres y registros de viajes por app no disponibles.','Перекрытия и история такси для площадки недоступны.','قيود الطرق وسجلات سيارات التطبيقات غير متاحة.'],
    headwaySource:['Published service intervals','运营方公布的班距','Intervalles publiés','Intervalos publicados','Опубликованные интервалы','الفواصل المنشورة'],
    headwayDataNote:['Simulated departures use the operator’s service hours and headways. Exact future times are unknown.','模拟发车以港铁运营时段和班距为依据，具体时点为推算。','Départs simulés à partir des heures et intervalles de l’opérateur.','Salidas simuladas a partir de horarios e intervalos del operador.','Отправления смоделированы по часам работы и интервалам.','انطلاقات محاكاة وفق ساعات الخدمة والفواصل.'],
    liveArrivals:['Live arrivals (reference)','实时到站（参考）','Arrivées en direct','Llegadas en vivo','Ближайшие поезда','الوصولات المباشرة'],
    regular:['Regular timetable','常规周时刻表','Horaires réguliers','Horario habitual','Типовое расписание','الجدول المعتاد'],
    regularNote:['Regular timetable. Check special-event and holiday service with the operator.','使用常规时刻表，节假日或活动特别班次请以运营方为准。','Horaire régulier. Vérifiez le service spécial auprès de l’opérateur.','Horario habitual. Consulta los cambios por festivos o eventos.','Типовое расписание. Уточняйте особый режим у оператора.','الجدول المعتاد. تحقّق من خدمات العطلات والفعاليات لدى المشغل.'],
    liveNote:['Next arrivals only. This feed cannot cover the full event window.','仅提供即将到站的列车，四小时窗口未完整覆盖。','Prochaines arrivées seulement. Couverture incomplète.','Solo próximas llegadas. Ventana incompleta.','Только ближайшие поезда. Неполное покрытие.','الوصولات القريبة فقط. الفترة غير مغطاة بالكامل.'],
    assumed:['Assumed timetable','假设班次','Horaire supposé','Horario supuesto','Расчётное расписание','جدول افتراضي'],
    primaryOperating:['Station serving the venue is operating','场馆主车站正常运营','Gare principale en service','Estación principal operativa','Основная станция работает','المحطة الرئيسية تعمل'],
    primaryPlan:['Main station in this plan','本方案的主车站状态','Gare principale dans ce plan','Estación principal en este plan','Основная станция в плане','المحطة الرئيسية في الخطة'],
    launch:["Future events","未来活动","Événements futurs","Eventos futuros","Будущие события","فعاليات مستقبلية"],
    title:['Plan an event dispersal','预测活动散场','Planifier la sortie du public','Planificar la salida del público','Планирование выхода зрителей','تخطيط مغادرة الجمهور'],
    back:['Back to simulator','返回模拟器','Retour au simulateur','Volver al simulador','К симулятору','العودة إلى المحاكي'],
    scenario:['Describe the event and conditions','描述活动与条件','Décrire l’événement et les conditions','Describe el evento y las condiciones','Опишите событие и условия','صف الفعالية والظروف'],
    exampleButton:['Use the BMO Field example','填入 BMO 球场示例','Exemple BMO Field','Ejemplo de BMO Field','Пример BMO Филд','مثال ملعب BMO'],
    example:['BMO Field concert, 2,000 attendees, heavy snow, TTC subway suspended','BMO 场馆演唱会，2000 名观众，外面下大雪，地铁停运','Concert au BMO Field, 2 000 spectateurs, forte neige, métro fermé','Concierto en BMO Field, 2000 personas, nevada intensa, metro cerrado','Концерт на BMO Филд, 2000 человек, сильный снег, метро закрыто','حفل في ملعب BMO، 2000 شخص، ثلوج كثيفة، المترو مغلق'],
    parse:['Apply description','应用描述','Appliquer','Aplicar descripción','Применить описание','تطبيق الوصف'],
    parsed:['Review the filled fields before comparing. The model covers the BMO Field area.','已填入识别到的条件，请在比较前核对。模型覆盖 BMO 球场周边。','Vérifiez les champs remplis. Le modèle couvre les environs du BMO Field.','Revisa los campos completados. El modelo cubre el entorno de BMO Field.','Проверьте заполненные поля. Модель охватывает район BMO Филд.','راجع الحقول المعبأة. يغطي النموذج محيط ملعب BMO.'],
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
    railShare:['Exhibition GO share (%)','乘展览馆 GO（%）','Part Exhibition GO (%)','Cuota Exhibition GO (%)','Доля Эксибишн GO (%)','حصة إكزيبيشن GO (%)'],
    eastShare:['Toward Union (% of GO)','往联合车站方向（占 GO 乘客 %）','Vers Union (% de GO)','Hacia Union (% de GO)','К Юнион (% пассажиров GO)','نحو يونيون (٪ من ركاب GO)'],
    ttcShare:['TTC-dependent share (%)','依赖 TTC 的比例（%）','Dépendance au TTC (%)','Dependen de TTC (%)','Доля, зависящая от TTC (%)','نسبة المعتمدين على TTC (%)'],
    shuttleShare:['Shuttle share (%)','乘接驳车（%）','Part navette (%)','Cuota del lanzador (%)','Доля шаттлов (%)','حصة الحافلات المكوكية (%)'],
    carShare:['Drive and park (%)','自驾停车（%）','Venir en voiture (%)','Coche particular (%)','Личный автомобиль (%)','سيارة خاصة (%)'],
    rideShare:['Ride-hailing, e.g. Uber (%)','网约车，例如 Uber（%）','VTC, par ex. Uber (%)','Viaje por app, p. ej. Uber (%)','Такси через приложение, например Uber (%)','سيارة عبر تطبيق مثل Uber (٪)'],
    mixed:['Use example mode split','恢复混合出行示例','Exemple de répartition','Usar reparto de ejemplo','Пример распределения','استخدام توزيع تجريبي'],
    modeSettings:['Parking, ride-hailing and TTC assumptions','停车、网约车与 TTC 假设','Hypothèses parking, VTC et TTC','Supuestos de aparcamiento, viajes por app y TTC','Параметры парковки, такси и TTC','افتراضات مواقف السيارات والتطبيقات وTTC'],
    modeNote:['Parking, ride-hailing and shuttles share one modeled road exit. Parking and TTC service parameters are estimates.','自驾、网约车和接驳车共用模拟道路出口。停车场放行与 TTC 等候仍用估算。','Le parking, les VTC et les navettes partagent une sortie modélisée. Les paramètres du parking et du TTC sont estimés.','Aparcamiento, viajes por app y lanzaderas comparten una salida simulada. Los parámetros de aparcamiento y TTC son estimaciones.','Парковка, такси и шаттлы используют общий выезд. Параметры парковки и TTC оценочные.','تتشارك السيارات الخاصة وسيارات التطبيقات والحافلات مخرجًا افتراضيًا. معلمات المواقف وTTC تقديرية.'],
    rideAutomatic:['Ride-hail waits and pickup rates are estimated automatically from Toronto historical data. Mode shares are editable event assumptions.','网约车等待与接客量按多伦多历史数据自动估算。出行比例是可调整的活动假设。','Attente et prises en charge VTC estimées avec les données historiques de Toronto. Les parts modales restent modifiables.','La espera y las recogidas se estiman con datos históricos de Toronto. Las cuotas de cada modo se pueden ajustar.','Ожидание и посадка в такси рассчитываются по истории Торонто. Доли видов транспорта можно менять.','تُقدّر أوقات انتظار سيارات التطبيقات وعدد الرحلات من سجل تورونتو. يمكن تعديل نسب وسائل النقل.'],
    rideEvidence:['Ride-hail historical data','网约车历史依据','Historique des VTC','Historial de viajes por app','История поездок на такси','بيانات سيارات التطبيقات التاريخية'],
    rideDataMissing:['Historical coverage is insufficient for this time. No ride-hail pickups are assumed.','此时段的历史数据不足，模拟暂不计网约车上车。','Historique insuffisant. Aucune prise en charge VTC simulée.','Historial insuficiente. No se simulan recogidas por app.','Недостаточно данных. Посадки в такси не моделируются.','البيانات التاريخية غير كافية. لا تُحسب عمليات ركوب سيارات التطبيقات.'],
    rideMethod:['Ward 10 hourly data. Rates proxy event service using the extra completed trips on World Cup match days versus comparable hours. Waits use matched Toronto hours and observed match-day changes. The ward includes trips unrelated to the stadium.','使用第 10 选区逐小时记录。接客量用世界杯比赛时段相对可比时段增加的完单量估算；等待按同星期、同小时历史均值与比赛日差异估算。选区记录包含与球场无关的行程。','Données horaires du quartier 10. Les courses supplémentaires les jours de Coupe du monde servent de proxy. Attentes estimées à partir des heures comparables et des écarts les jours de match.','Datos por hora del distrito 10. Los viajes adicionales en días de Mundial aproximan la capacidad. La espera se estima con horas comparables y cambios observados en días de partido.','Данные округа 10 по часам. Дополнительные поездки в дни ЧМ служат оценкой подачи машин. Ожидание рассчитано по сопоставимым часам и изменениям в дни матчей.','بيانات ساعية للدائرة 10. الرحلات الإضافية في أيام كأس العالم مؤشر تقريبي للخدمة، والانتظار مقدّر من الساعات المماثلة وتغيرات أيام المباريات.'],
    rideMatches:['match windows','场比赛的散场窗口','fenêtres de match','ventanas de partidos','окон после матчей','فترات مباريات'],
    rideRateUnit:['vehicles/h','辆／小时','véh./h','vehículos/h','машин/ч','مركبة/ساعة'],
    carOccupancy:['People per private car','自驾每车人数','Personnes par voiture','Personas por coche','Людей в автомобиле','أشخاص لكل سيارة خاصة'],
    carRelease:['Parking exits (cars/min)','停车场放行（辆／分钟）','Sorties du parking (véh./min)','Salidas del aparcamiento (coches/min)','Выезд с парковки (машин/мин)','خروج المواقف (سيارة/دقيقة)'],
    rideOccupancy:['People per ride-hail car','网约车每车人数','Personnes par VTC','Personas por vehículo de app','Людей в такси','أشخاص لكل سيارة عبر تطبيق'],
    roadCapacity:['Shared road exit (vehicles/min)','共用道路出口（辆／分钟）','Sortie routière commune (véh./min)','Salida vial compartida (vehículos/min)','Общий выезд (машин/мин)','المخرج المشترك (مركبة/دقيقة)'],
    ttcWait:['TTC wait after walking (min)','步行到 TTC 后预计等候（分钟）','Attente TTC après la marche (min)','Espera de TTC tras caminar (min)','Ожидание TTC после подхода (мин)','انتظار TTC بعد المشي (دقيقة)'],
    modeTotals:['Departures by mode','按交通方式查看离场人数','Sorties par mode','Salidas por medio','Выход по видам транспорта','المغادرة حسب وسيلة النقل'],
    carMode:['Private car','自驾','Voiture','Coche propio','Автомобиль','سيارة خاصة'],
    rideMode:['Ride-hail','网约车','VTC','Via app','Такси','سيارة عبر تطبيق'],
    walkMode:['Walking','步行','À pied','A pie','Пешком','مشي'],
    shuttleMode:['Shuttle','接驳','Navette','Lanzadera','Шаттл','حافلة مكوكية'],
    waitingCar:['Waiting at parking','等停车场放行','Attente parking','Espera salida parking','Ждут выезда','انتظار الموقف'],
    waitingRide:['Waiting for ride-hail','等网约车','Attente VTC','Espera de viaje por app','Ждут такси','انتظار سيارة تطبيق'],
    carRideEvent:['Car and ride-hail exits','自驾、网约车驶离','Sorties voitures et VTC','Salidas de coches y viajes por app','Выезд автомобилей и такси','مغادرة السيارات الخاصة وسيارات التطبيقات'],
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
    weatherFallback:['Weather replacement used','已采用替代天气情景','Météo de remplacement utilisée','Se usó una opción meteorológica alternativa','Использован запасной вариант погоды','استُخدم طقس بديل'],
    updating:['Refreshing the timetable','正在更新班表','Horaires en cours de mise à jour','Actualizando horarios','Расписание обновляется','جارٍ تحديث الجدول'],
    mapNote:['Toronto Centreline. The green line is the modeled shuttle route to the district boundary.','底图来自 Toronto Centreline。绿色为模拟接驳车驶离场区的路线。','Fond Toronto Centreline. Vert : trajet de navette jusqu’à la limite du secteur.','Fondo Toronto Centreline. En verde, la ruta hasta el límite del área.','Toronto Centreline. Зелёным показан маршрут до границы района.','الخريطة من Toronto Centreline. الخط الأخضر مسار الحافلة إلى حدود المنطقة.'],
    mapLabel:['BMO Field, Exhibition GO and the district shuttle route','BMO 球场、展览馆 GO 和场区接驳路线','BMO Field, Exhibition GO et trajet de navette','BMO Field, Exhibition GO y ruta de lanzadera','BMO Филд, Эксибишн GO и маршрут шаттла','ملعب BMO وإكزيبيشن GO ومسار الحافلة'],
    googleMaps:['View venue in Google Maps ↗','在 Google 地图查看场馆 ↗','Voir le site dans Google Maps ↗','Ver recinto en Google Maps ↗','Площадка в Google Картах ↗','عرض المكان في خرائط Google ↗'],
    pickup:['Shuttle pickup','接驳上车点','Arrêt navette','Parada lanzadera','Посадка на шаттл','موقف الحافلات'],
    sources:['Data used','数据来源与覆盖','Données utilisées','Datos utilizados','Использованные данные','البيانات المستخدمة'],
    counts:['Historical street measurements','历史车速、车流与行人计数','Mesures routières historiques','Mediciones viales históricas','Исторические дорожные измерения','قياسات المرور التاريخية'],
    license:['Contains information licensed under the Open Government Licence – Toronto.','包含依据《开放政府许可证 — 多伦多》使用的资料。','Contient des données sous licence du gouvernement ouvert de Toronto.','Incluye datos con Licencia de Gobierno Abierto de Toronto.','Данные по открытой лицензии города Торонто.','يتضمن معلومات مرخصة بموجب رخصة حكومة تورونتو المفتوحة.'],
    results:['Estimated district clearance','预计全部离场时间','Temps estimé de sortie du secteur','Tiempo estimado para desalojar el área','Оценка времени выхода из района','الوقت التقديري لمغادرة المنطقة'],
    modelNote:['Four-hour model. GO and TTC riders leave at boarding. Road passengers leave when their vehicle reaches and clears the district exit. TTC outages divert riders to shuttles.','模拟四小时。GO 和 TTC 乘客在上车时计为离场。接驳、自驾和网约车乘客在车辆驶过场区出口时计为离场。TTC 停运时，相应乘客改乘接驳车。','Simulation de quatre heures. GO et TTC sont comptés à l’embarquement, les véhicules à la sortie du secteur. Une panne TTC redirige vers les navettes.','Simulación de cuatro horas. GO y TTC salen al embarcar; los vehículos, al cruzar la salida del área. La suspensión de TTC desvía a las lanzaderas.','Четыре часа. Выход через GO и TTC учитывается при посадке, на дороге — после выезда из района. При остановке TTC пассажиры пересаживаются на шаттлы.','محاكاة أربع ساعات. تُحسب مغادرة ركاب GO وTTC عند الصعود، وركاب السيارات بعد عبور المخرج. عند توقف TTC ينتقل ركابه إلى الحافلات.'],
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
    chart:['Cumulative district departures · A / B / C','累计离场人数 · A / B / C','Sorties cumulées du secteur · A / B / C','Salidas acumuladas del área · A / B / C','Накопленный выход из района · A / B / C','إجمالي المغادرين من المنطقة · A / B / C'],
    replay:['Dispersal replay','散场回放','Rejeu de la sortie','Reproducción de la salida','Повтор выхода зрителей','إعادة عرض المغادرة'],
    replayCase:['Case','情形','Cas','Caso','Сценарий','الحالة'],
    replayPlan:['Plan','方案','Plan','Plan','План','الخطة'],
    replaySpeed:['Playback speed','播放速度','Vitesse de lecture','Velocidad de reproducción','Скорость воспроизведения','سرعة العرض'],
    sharedTime:['Shared A / B / C timeline','A / B / C 共用时间轴','Chronologie commune A / B / C','Cronología común A / B / C','Общая шкала времени A / B / C','الخط الزمني المشترك A / B / C'],
    playReplay:['Play','播放','Lire','Reproducir','Пуск','تشغيل'],
    pauseReplay:['Pause','暂停','Pause','Pausa','Пауза','إيقاف مؤقت'],
    restartReplay:['Play from start','从头播放','Rejouer','Volver a reproducir','С начала','تشغيل من البداية'],
    waitingGO:['Waiting for GO','等 GO','Attente GO','Esperan GO','Ждут GO','ينتظرون GO'],
    waitingShuttle:['Waiting for shuttle','等接驳','Attente navette','Esperan lanzadera','Ждут шаттл','ينتظرون الحافلة'],
    leftNow:['Left by this time','累计离场','Déjà sortis','Ya salieron','Уже вышли','غادروا حتى الآن'],
    chartSeek:['Cumulative departures. Tap the curve to jump to that minute.','累计离场曲线。点击曲线可跳到对应时刻。','Sorties cumulées. Touchez la courbe pour choisir la minute.','Salidas acumuladas. Toca la curva para ir a ese minuto.','Накопленный выход. Нажмите на график для перехода к минуте.','المغادرون تراكميًا. اضغط على المنحنى للانتقال إلى الدقيقة.'],
    goEvent:['GO departures','GO 发车','Départs GO','Salidas de GO','Отправления GO','مغادرة GO'],
    shuttleEvent:['Shuttle egress','接驳驶离场区','Sorties en navette','Lanzaderas fuera del área','Выезд шаттлов','مغادرة الحافلات للمنطقة'],
    goBoarded:['Boarded GO','搭乘 GO 离场','Montés dans GO','Subieron a GO','Сели в GO','صعدوا إلى GO'],
    previousEvent:['Previous event','上一个事件','Événement précédent','Evento anterior','Предыдущее событие','الحدث السابق'],
    nextEvent:['Next event','下一个事件','Événement suivant','Evento siguiente','Следующее событие','الحدث التالي'],
    replayEvents:['Events at this minute','当前时刻的事件','Événements à cette minute','Eventos en este minuto','События в эту минуту','أحداث هذه الدقيقة'],
    noReplayEvent:['No GO departures or vehicle exits at this minute.','此刻没有 GO 发车或车辆驶离场区。','Aucun départ GO ni sortie de véhicule à cette minute.','Sin salidas de GO ni de vehículos en este minuto.','В эту минуту нет отправлений GO и выездов автомобилей.','لا توجد مغادرات GO أو مركبات في هذه الدقيقة.'],
    mapPlan:['Map plan','地图显示方案','Plan sur la carte','Plan del mapa','План на карте','الخطة على الخريطة'],
    mapReplayNote:['Rings show queues. Moving dots show modeled outbound shuttles.','圆环显示等车队列，移动圆点代表驶离中的模拟接驳车。','Les cercles indiquent les files. Les points mobiles montrent les navettes simulées.','Los anillos indican colas. Los puntos en movimiento son lanzaderas simuladas.','Кольца обозначают очереди. Движущиеся точки показывают шаттлы с пассажирами.','الحلقات تمثل الطوابير. النقاط المتحركة تمثل الحافلات في طريق المغادرة.'],
    replayPartial:['Only part of the GO schedule is available for this window.','此时段只有部分 GO 班表可用。','Seule une partie des horaires GO est disponible.','Solo hay horarios parciales de GO para este periodo.','Для этого периода расписание GO доступно частично.','لا يتوفر سوى جزء من جدول GO لهذه الفترة.'],
    replayNoGO:['No published GO schedule was loaded for this window.','此时段未载入已发布的 GO 班表。','Aucun horaire GO publié n’a été chargé pour cette période.','No se cargó un horario publicado de GO para este periodo.','Для этого периода расписание GO не загружено.','لم يُحمّل جدول GO منشور لهذه الفترة.'],
    outside:['Outside published coverage','超出已发布数据范围','Hors couverture publiée','Fuera de cobertura','Вне опубликованного периода','خارج التغطية المنشورة'],
    partial:['Partial coverage','部分时段有数据','Couverture partielle','Cobertura parcial','Частичное покрытие','تغطية جزئية'],
    railSuspended:['GO’s published timetable has no trains stopping at Exhibition on this day (often a weekend construction closure). Riders planning to take GO are counted as taking shuttles instead. GO usually runs replacement buses; check GO service alerts.','GO 官方班表显示当天没有列车停靠展览馆站（常见于周末施工停运）。原计划乘 GO 的观众改按接驳车计算。GO 通常会安排替代巴士，请以 GO 公告为准。','Les horaires GO publiés n’ont aucun train à Exhibition ce jour-là (souvent des travaux de fin de semaine). Les voyageurs GO sont comptés en navette. Vérifiez les avis GO.','El horario publicado de GO no tiene trenes en Exhibition ese día (a menudo por obras de fin de semana). Los viajeros de GO se cuentan en lanzadera. Consulta los avisos de GO.','В опубликованном расписании GO в этот день нет поездов на Эксибишн (часто это ремонт в выходные). Пассажиры GO учтены как пассажиры шаттлов. Проверьте уведомления GO.','لا يتضمن جدول GO المنشور أي قطار يتوقف في إكزيبيشن في هذا اليوم (غالبًا بسبب أعمال نهاية الأسبوع). يُحتسب ركاب GO على الحافلات. راجع تنبيهات GO.'],
    railEstimated:['The GO timetable could not be loaded. Departures are estimated from GO’s published service of about one train every 30 minutes each way. Treat the result as a rough guide.','未能载入 GO 班表。发车按 GO 公布的约每方向 30 分钟一班估算，结果仅供粗略参考。','Horaires GO indisponibles. Départs estimés selon le service publié d’environ un train toutes les 30 minutes par sens. Résultat indicatif.','No se pudo cargar el horario de GO. Las salidas se estiman con el servicio publicado de un tren cada 30 minutos por sentido. Resultado orientativo.','Расписание GO не загрузилось. Отправления оценены по опубликованному интервалу около 30 минут в каждую сторону. Результат ориентировочный.','تعذر تحميل جدول GO. قُدّرت المغادرات وفق الخدمة المنشورة بقطار كل 30 دقيقة تقريبًا في كل اتجاه. النتيجة تقريبية.'],
    railStale:['The latest GO timetable download failed. Using the last copy that loaded.','本次 GO 班表更新失败，使用上次成功载入的版本。','Le dernier téléchargement GO a échoué. Dernière copie chargée utilisée.','Falló la última descarga de GO. Se usa la última copia cargada.','Последняя загрузка GO не удалась. Используется предыдущая копия.','فشل آخر تنزيل لجدول GO. تُستخدم آخر نسخة محمّلة.'],
    estimated:['Estimated from published intervals','按公布班距估算','Estimé selon les intervalles publiés','Estimado con intervalos publicados','Оценка по опубликованным интервалам','تقدير وفق الفواصل المنشورة'],
    unavailable:['Unavailable','暂不可用','Indisponible','No disponible','Недоступно','غير متاح'],
    ok:['Loaded','已载入','Chargé','Cargado','Загружено','تم التحميل'],
    static:['Live sources require the CityBranch server. Showing estimates from the bundled municipal data and available inputs.','实时数据需通过 CityBranch 服务加载。当前使用随应用附带的市府资料及已输入的假设。','Les sources en direct nécessitent le serveur CityBranch. Estimations à partir des données municipales intégrées.','Las fuentes en vivo requieren el servidor CityBranch. Se usan datos municipales incluidos y supuestos.','Для актуальных источников нужен сервер CityBranch. Используются встроенные данные и оценки.','تتطلب المصادر المباشرة خادم CityBranch. تُستخدم بيانات البلدية المضمنة والافتراضات.'],
    noTrains:['No scheduled trains with boarding in this window.','此时段没有可上车的计划班次。','Aucun départ avec embarquement sur cette plage.','No hay trenes con embarque en este intervalo.','В это время нет поездов с посадкой.','لا توجد قطارات مجدولة تسمح بالصعود خلال الفترة.'],
    east:['Toward Union','开往联合车站','Vers Union','Hacia Union','К Юнион','نحو يونيون'],
    west:['Westbound','往西','Vers l’ouest','Hacia el oeste','На запад','غربًا'],
    noRestrictions:['No overlapping records in the current municipal feed. Future restrictions can change.','当前市府馈送无重叠记录。未来封路仍可能变动。','Aucun relevé correspondant. Les restrictions peuvent changer.','No hay registros coincidentes. Las restricciones pueden cambiar.','Нет совпадающих записей. Ограничения могут измениться.','لا توجد سجلات متداخلة. قد تتغير القيود.'],
    closure:['Closure','封路','Fermeture','Cierre','Перекрытие','إغلاق'],
    restriction:['Restriction','通行限制','Restriction','Restricción','Ограничение','قيد'],
    planned:['Planned','计划','Planifié','Planificado','Плановое','مخطط'],
    unplanned:['Unplanned','临时','Non planifié','Imprevisto','Внеплановое','طارئ'],
    blocked:['No shuttle route through the modeled road network','模拟路网中已无可通行的接驳路线','Pas de trajet navette sur le réseau modélisé','No hay ruta de lanzadera en la red modelada','На моделируемой сети нет маршрута','لا يوجد مسار حافلات في الشبكة النموذجية'],
    vehicles:['vehicles','辆车','véhicules','vehículos','авто','مركبة'],
    pedestrians:['pedestrians','位行人','piétons','peatones','пешеходов','مشاة'],
    insightSame:['{case}: A, B and C clear at the same time.','{case}：A、B、C 同时全部离场。','{case} : A, B et C se vident à la même heure.','{case}: A, B y C desalojan a la misma hora.','{case}: A, B и C освобождают район одновременно.','{case}: تنتهي A وB وC من المغادرة في الوقت نفسه.'],
    insightSooner:['{case}: plan {plan} clears {n} min sooner than A.','{case}：方案 {plan} 比 A 早 {n} 分钟全部离场。','{case} : le plan {plan} se vide {n} min plus tôt que A.','{case}: el plan {plan} desaloja {n} min antes que A.','{case}: план {plan} освобождает район на {n} мин раньше A.','{case}: الخطة {plan} تنتهي قبل A بـ {n} دقيقة.'],
    insightFinishes:['{case}: plan {plan} clears everyone within 4 h; A does not.','{case}：方案 {plan} 能在 4 小时内全部离场，A 不能。','{case} : le plan {plan} vide le secteur en 4 h, pas A.','{case}: el plan {plan} desaloja a todos en 4 h; A no.','{case}: план {plan} выводит всех за 4 ч, A — нет.','{case}: الخطة {plan} تُخلي الجميع خلال 4 ساعات، بخلاف A.'],
    insightNoBetter:['{case}: no plan clears sooner than A.','{case}：没有方案比 A 更早全部离场。','{case} : aucun plan ne se vide avant A.','{case}: ningún plan desaloja antes que A.','{case}: ни один план не освобождает район раньше A.','{case}: لا توجد خطة تنتهي قبل A.'],
    insightUnfinished:['{case}: no plan clears everyone within 4 h.','{case}：所有方案都无法在 4 小时内全部离场。','{case} : aucun plan ne vide le secteur en 4 h.','{case}: ningún plan desaloja a todos en 4 h.','{case}: ни один план не выводит всех за 4 ч.','{case}: لا توجد خطة تُخلي الجميع خلال 4 ساعات.'],
    lastToLeave:['Last to leave: {modes}.','最后离场的是：{modes}。','Derniers à partir : {modes}.','Últimos en salir: {modes}.','Последними уходят: {modes}.','آخر المغادرين: {modes}.'],
    shuttleNoHelp:['More shuttles alone will not shorten this.','单靠增加接驳车无法缩短这个时间。','Ajouter des navettes ne suffira pas à raccourcir ce délai.','Añadir lanzaderas por sí solo no acortará este tiempo.','Одни дополнительные шаттлы это время не сократят.','زيادة الحافلات وحدها لن تقصّر هذا الوقت.'],
    limitRail:['GO train riders','GO 列车乘客','voyageurs GO','viajeros de GO','пассажиры GO','ركاب قطار GO'],
    limitShuttle:['shuttle riders','接驳车乘客','passagers des navettes','pasajeros de lanzadera','пассажиры шаттлов','ركاب الحافلات'],
    limitCar:['drivers leaving parking','从停车场驶出的自驾车','automobilistes quittant les parkings','conductores que salen del estacionamiento','водители с парковок','السائقون الخارجون من المواقف'],
    limitRide:['ride-hail riders','网约车乘客','clients VTC','pasajeros de VTC','пассажиры такси по приложению','ركاب سيارات الأجرة عبر التطبيقات'],
    reportTitle:['Event dispersal forecast report','活动散场预测报告','Rapport de prévision de sortie du public','Informe de previsión de salida del público','Отчёт: прогноз выхода зрителей','تقرير توقع مغادرة الجمهور'],
    reportCaseBest:['{case}: recommended plan {plan}.','{case}：推荐方案 {plan}。','{case} : plan recommandé {plan}.','{case}: plan recomendado {plan}.','{case}: рекомендуемый план {plan}.','{case}: الخطة الموصى بها {plan}.'],
    reportCaseMargin:['{case}: recommended plan {plan}, clears {n} min sooner than A.','{case}：推荐方案 {plan}，比 A 早 {n} 分钟全部离场。','{case} : plan recommandé {plan}, secteur vidé {n} min plus tôt que A.','{case}: plan recomendado {plan}, desaloja {n} min antes que A.','{case}: рекомендуемый план {plan}, район освобождается на {n} мин раньше A.','{case}: الخطة الموصى بها {plan}، تنتهي قبل A بـ {n} دقيقة.'],
    reportCaseKeep:['{case}: keep plan A; no other plan does better.','{case}：保持方案 A，其他方案没有更好。','{case} : garder le plan A, aucun autre ne fait mieux.','{case}: mantener el plan A; ningún otro mejora.','{case}: оставить план A, другие не лучше.','{case}: الإبقاء على الخطة A، لا توجد خطة أفضل.'],
    reportCase:['Case','假设','Cas','Caso','Случай','الحالة'],
    reportShares:['Travel mode shares','出行方式比例','Répartition modale','Reparto modal','Доли способов поездки','حصص وسائل التنقل'],
  };
  const localWords={
    railSuspended:['The published timetable has no trains at this station on this day. Rail riders are counted as taking shuttles instead. Check the operator’s service alerts.','官方班表显示当天没有列车停靠此站。原计划乘轨道交通的观众改按接驳车计算，请以运营方公告为准。','Les horaires publiés n’ont aucun train à cette gare ce jour-là. Les voyageurs rail sont comptés en navette. Vérifiez les avis de l’opérateur.','El horario publicado no tiene trenes en esta estación ese día. Los viajeros se cuentan en lanzadera. Consulta los avisos del operador.','В опубликованном расписании в этот день нет поездов на станции. Пассажиры учтены как пассажиры шаттлов. Проверьте уведомления оператора.','لا يتضمن الجدول المنشور أي قطار في هذه المحطة في هذا اليوم. يُحتسب ركاب القطار على الحافلات. راجع تنبيهات المشغل.'],
    limitRail:['train riders','列车乘客','voyageurs du train','viajeros de tren','пассажиры поездов','ركاب القطار'],
    parsed:['Review the filled fields before comparing. The model covers the area around the selected venue.','已填入识别到的条件，请在比较前核对。模型覆盖所选场馆周边。','Vérifiez les champs remplis avant de comparer. Le modèle couvre les environs du site choisi.','Revisa los campos completados antes de comparar. El modelo cubre los alrededores del recinto elegido.','Проверьте заполненные поля перед сравнением. Модель охватывает район выбранной площадки.','راجع الحقول المعبأة قبل المقارنة. يغطي النموذج محيط المكان المختار.'],
    exampleButton:['Use venue example','填入场馆示例','Exemple du site','Ejemplo del recinto','Пример площадки','مثال المكان'],
    forecast:['Hourly forecast','逐小时天气预报','Prévision horaire','Pronóstico por hora','Почасовой прогноз','التوقع الساعي'],
    date:['Local event date','活动当地日期','Date locale','Fecha local','Местная дата','تاريخ الفعالية المحلي'],
    railShare:['Rail station share (%)','乘场馆主站轨道交通（%）','Part gare (%)','Cuota de estación (%)','Доля основной станции (%)','حصة المحطة (٪)'],
    eastShare:['Direction 1 (% of rail riders)','方向 1（占轨道乘客 %）','Sens 1 (% du rail)','Sentido 1 (% tren)','Направление 1 (% пассажиров)','الاتجاه 1 (٪ من الركاب)'],
    ttcShare:['Other transit share (%)','乘其他公交（%）','Part autres transports (%)','Cuota de otro transporte (%)','Доля другого транспорта (%)','حصة النقل الآخر (٪)'],
    railSeats:['Free places per train','每班列车估计可用名额','Places libres par train','Plazas libres por tren','Свободные места в поезде','الأماكن الشاغرة للقطار'],
    ttc:['Other local transit running','其他公共交通正常运营','Autres transports en service','Otro transporte operativo','Другой транспорт работает','النقل الآخر يعمل'],
    ttcChanged:['Other transit in this plan','本方案的其他公共交通','Autres transports dans ce plan','Otro transporte en este plan','Другой транспорт в плане','النقل الآخر في الخطة'],
    ttcWait:['Other transit wait (min)','其他公共交通预计等候（分钟）','Attente autres transports (min)','Espera de otro transporte (min)','Ожидание другого транспорта (мин)','انتظار النقل الآخر (دقيقة)'],
    redirect:['Rail riders redirected to shuttles (%)','改乘接驳的轨道乘客（%）','Voyageurs rail vers navettes (%)','Viajeros desviados a lanzaderas (%)','Пересадка с поезда на шаттл (%)','ركاب القطار المحوّلون للحافلات (%)'],
    rail:['Left by rail','经轨道离场','Sortis en train','Salieron en tren','Выехали поездом','غادروا بالقطار'],
    waitingGO:['Waiting for rail','等列车','Attente du train','Esperan tren','Ждут поезд','ينتظرون القطار'],
    goEvent:['Train departures','列车发车','Départs trains','Salidas de tren','Отправления поездов','مغادرة القطارات'],
    goBoarded:['Boarded rail','搭乘列车离场','Montés en train','Subieron al tren','Сели на поезд','صعدوا إلى القطار'],
    east:['Direction 1','方向 1','Sens 1','Sentido 1','Направление 1','الاتجاه 1'],
    west:['Direction 2','方向 2','Sens 2','Sentido 2','Направление 2','الاتجاه 2'],
    noReplayEvent:['No train departures or vehicle exits this minute.','此刻没有列车发车或车辆驶离。','Aucun départ ou véhicule à cette minute.','Sin salidas de tren o vehículos en este minuto.','Нет отправлений или выездов в эту минуту.','لا مغادرة قطارات أو مركبات في هذه الدقيقة.'],
    replayPartial:['Only part of the rail window has departures data.','此时段只有部分轨道班次资料。','Horaires ferroviaires partiels.','Horarios ferroviarios parciales.','Доступна часть расписания.','تغطية جزئية لجدول القطار.'],
    replayNoGO:['Rail timetable unavailable. Unserved riders remain in the model.','缺少班表，未获服务的轨道乘客保留在模拟中。','Horaires indisponibles. Les passagers restent dans le modèle.','Horarios no disponibles. Los viajeros siguen en el modelo.','Расписание недоступно. Пассажиры остаются в модели.','الجدول غير متاح. الركاب باقون في المحاكاة.'],
    gates:['West / venue / east gates (%)','西 / 场馆 / 东门（%）','Portes ouest / site / est (%)','Puertas oeste / recinto / este (%)','Ворота запад / арена / восток (%)','بوابات الغرب / المكان / الشرق (%)'],
    mapNote:['Green shows a modeled pickup and shuttle path on mapped roads.','绿色标出模拟上车点，以及沿实际道路规划的接驳路线。','En vert, arrêt et trajet de navette simulés sur les routes cartographiées.','En verde, parada y ruta simuladas sobre vías cartografiadas.','Зелёным отмечены расчётные остановка и маршрут по дорогам.','الأخضر يبيّن نقطة صعود ومسارًا تقديريين على الطرق المرسومة.'],
    mapLabel:['Venue, rail station and shuttle route','场馆、轨道站和模拟接驳路线','Site, gare et trajet des navettes','Recinto, estación y recorrido de lanzadera','Площадка, станция и маршрут шаттла','المكان والمحطة ومسار الحافلة'],
    rideAutomatic:['Ride-hail values are assumptions for this city. Set local rates in venue estimates.','此城的网约车参数为假设，可在场馆假设里调整。','Les paramètres VTC sont des hypothèses locales réglables.','Los parámetros por app son supuestos locales ajustables.','Параметры такси — настраиваемые допущения.','قيم سيارات التطبيقات افتراضات محلية قابلة للتعديل.'],
    modeNote:['Road modes share a modeled exit. Transit waiting and road capacity are assumptions.','道路交通共用模拟出口。候车时间和道路容量仍包含假设。','Sortie routière partagée. Attente et capacité sont estimées.','Salida vial compartida. La espera y la capacidad son supuestas.','Общий выезд. Ожидание и пропускная способность оценочные.','مخرج مشترك. الانتظار وسعة الطريق افتراضيان.'],
    modelNote:['Four-hour simulation. Rail riders leave at train departure and road riders after clearing the district exit. A station outage diverts its assigned riders to shuttles.','模拟四小时。轨道乘客随列车发车离场，道路乘客随车辆驶出场区离场。主站停运时，相关乘客改乘接驳。','Simulation de quatre heures. Sortie au départ du train ou au-delà du secteur. Une gare fermée reporte les voyageurs vers les navettes.','Simulación de cuatro horas. Se sale al partir el tren o al cruzar la salida. Una estación cerrada desvía viajeros a lanzaderas.','Четыре часа. Выход при отправлении поезда или выезде из района. Закрытие станции переводит пассажиров на шаттлы.','محاكاة أربع ساعات. تُحسب المغادرة عند انطلاق القطار أو عبور المخرج. عند إغلاق المحطة ينتقل الركاب إلى الحافلات.'],
    loading:['Checking local transport and weather…','正在查询当地交通和天气…','Vérification du transport et de la météo…','Consultando transporte y clima…','Проверяем транспорт и погоду…','جارٍ التحقق من النقل والطقس…'],
    static:['Showing the bundled historical and modeled inputs. Start the local server for online data.','当前使用随附的历史资料及模拟假设。在线数据需通过本地服务器加载。','Historique et hypothèses intégrés. Serveur local requis pour les sources en ligne.','Historial y supuestos incluidos. Los datos en línea requieren el servidor local.','Используются встроенная история и допущения. Для онлайн-данных нужен сервер.','تُستخدم البيانات المضمنة والافتراضات. يحتاج الاتصال إلى الخادم المحلي.'],
    clockChange:['This window crosses a local clock change. Choose another time.','此时段跨越当地时钟切换，请换一个时段。','Cette plage traverse un changement d’heure.','El intervalo cruza un cambio de hora.','Интервал пересекает перевод часов.','الفترة تعبر تغيير التوقيت.'],
  };
  const letters=['a','b','c'];
  const dateField=$id('future-date');
  const form=$id('future-form');
  const panel=$id('future-panel');
  const selectEvent=$id('future-event');
  const citySelect=$id('future-city');
  let cityId='toronto',site=CityFutureVenues.layout(cityId);
  const isToronto=()=>cityId==='toronto';
  const hasRideData=()=>isToronto()||cityId==='newyork';
  const empty={status:'unavailable'};
  const locale=()=>$id('language').value;
  const t=key=>((cityId==='newyork'&&key==='rideAutomatic'&&words.nyRideAutomatic)||(!isToronto()&&localWords[key])||words[key])?.[Math.max(0,['en','zh','fr','es','ru','ar'].indexOf(locale()))]??key;
  const value=name=>$id('future-'+name).value;
  const n=value=>new Intl.NumberFormat(locale(),{maximumFractionDigits:1}).format(value);
  const localDate=date=>new Intl.DateTimeFormat('sv-SE',{timeZone:site.zone}).format(date);
  const time=minute=>new Intl.DateTimeFormat(locale(),{timeZone:'UTC',hour:'2-digit',minute:'2-digit',hourCycle:'h23'})
    .format(new Date(Date.UTC(2020,0,1,0,minute)));
  function departureClock(date,minute){
    if(minute<1440||!date)return time(minute);
    const nextDate=new Date(Date.parse(date+'T00:00:00Z')+minute*60000).toISOString().slice(0,10);
    return '\u2066'+nextDate+' '+time(minute)+'\u2069';
  }
  const replay=CityFutureReplay.create({t,n,clock:departureClock});
  const stamp=source=>new Intl.DateTimeFormat(locale(),{timeZone:site.zone,dateStyle:'short',timeStyle:'short'}).format(new Date(source));
  const list=(id,text)=>$id(id).replaceChildren(...text.map(line=>{
    const element=document.createElement('li');
    element.textContent=line;
    return element;
  }));
  let current=null, autoRun=false, events=[],eventsLoaded=false,statusKey='',parseKey='',dirty=false,requestId=0;
  let route=CityFutureVenues.roadRoute(cityId,{},10);
  let data={rail:empty,roads:empty,weather:empty};

  function setStatus(key){
    statusKey=key;
    $id('future-status').textContent=t(key);
  }

  // The folded "Advanced assumptions" heading still says what will be compared.
  function summarizeAssumptions(){
    const values={people:value('people'),a:value('fleet-a'),b:value('fleet-b'),c:value('fleet-c')};
    $id('future-advanced-summary').textContent=t('advancedSummary').replace(/\{(\w+)\}/gu,(match,name)=>values[name]??match);
  }

  function translatedOptions(select,keys,initial){
    const saved=select.value||initial;
    select.replaceChildren(...keys.map(key=>new Option(t(key),key)));
    select.value=saved;
  }

  function translate(){
    for(const node of document.querySelectorAll('[data-future]'))node.textContent=t(node.dataset.future);
    for(const node of document.querySelectorAll('[data-future-shared]'))node.textContent=CityI18n.message(locale(),node.dataset.futureShared);
    reportStatus('');
    citySelect.replaceChildren(...Object.keys(CityFutureVenues.local).map(id=>new Option(CityVenues.name(id,locale()),id)));
    citySelect.value=cityId;
    for(const letter of letters){
      translatedOptions($id('future-weather-'+letter),['dry','light','rain','snow','forecast','history'],isToronto()?'snow':'history');
      if(letter!=='a'){
        translatedOptions($id('future-ttc-'+letter),['same','on','off'],'same');
        translatedOptions($id('future-station-'+letter),['same','on','off'],'same');
      }
    }
    const venueName=CityFutureVenues.displayName(site.venue,locale());
    $id('future-venue-heading').textContent=venueName+' · '+CityVenues.name(cityId,locale());
    $id('future-rail-title').textContent=CityPlaceNames.rail(site.venue,locale());
    $id('future-rail-link').href=site.rail;
    $id('future-rail-link').textContent=isToronto()?'Metrolinx GTFS · Access and Use Agreement':t('operatorSource');
    $id('future-road-panel').hidden=!isToronto()&&cityId!=='london';
    $id('future-road-title').textContent=isToronto()?'Toronto RoDARS':'TfL';
    $id('future-road-link').href=isToronto()?'https://open.toronto.ca/dataset/road-restrictions/':'https://api.tfl.gov.uk/';
    $id('future-road-link').textContent=isToronto()?'City of Toronto · Road Restrictions':'Transport for London · Road Disruptions';
    $id('future-calendar-link').href=isToronto()?'https://www.explace.on.ca/upcoming-events/':site.venue.source;
    $id('future-calendar-link').textContent=t(isToronto()?'calendar':'venueInfo');
    for(const element of panel.querySelectorAll('[data-toronto-only]'))element.hidden=!isToronto();
    for(const element of panel.querySelectorAll('[data-local-only],#future-local-estimates,#future-local-coverage'))element.hidden=isToronto();
    for(const element of panel.querySelectorAll('[data-modeled-rides]'))element.hidden=hasRideData();
    $id('future-ride-evidence').hidden=!hasRideData();
    $id('future-ride-method').textContent=t(isToronto()?'rideMethod':'nyRideMethod');
    $id('future-ride-link').href=isToronto()?'https://open.toronto.ca/dataset/private-transportation-companies-summary-and-trip-data/':'https://data.cityofnewyork.us/d/nt46-nv3c';
    $id('future-ride-link').textContent=isToronto()?'Toronto Open Data · PTC trips':'NYC TLC · High-volume FHV trips';
    $id('future-match-link').href=isToronto()?'https://www.toronto.ca/news/torontos-fifa-world-cup-2026-final-match-schedule-is-now-available/':'https://www.mlb.com/mets/schedule/2025-06';
    $id('future-match-link').textContent=isToronto()?'2026 Toronto match schedule':'MLB · New York Mets schedule';
    updateCalendar();
    $id('future-parse-status').textContent=t(parseKey);
    setStatus(statusKey);
    $id('future-map').setAttribute('aria-label',t('mapLabel'));
    $id('future-map-osm').hidden=isToronto();
    $id('future-map-external').href=CityFutureVenues.googleMapsURL(site);
    drawMap();
    showSources();
    if(current)showResults();
    replay.translate();
    summarizeAssumptions();
  }

  function updateCalendar(){
    const chosen=selectEvent.value;
    selectEvent.replaceChildren(new Option(t('custom'),''),
      ...events.map((event,index)=>new Option(event.title+' · '+event.first+(event.last===event.first?'':' – '+event.last),String(index))));
    selectEvent.value=chosen;
    $id('future-event-field').hidden=!isToronto()||!events.length;
  }

  async function get(path){
    if(location.protocol==='file:')return null;
    try{
      const response=await fetch(new URL('../api/'+path,document.baseURI),
        {signal:AbortSignal.timeout(cityId==='paris'?65000:30000),headers:{Accept:'application/json'}});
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
    runDefaults();
    if(isToronto()&&!eventsLoaded){
      eventsLoaded=true;
      const source=await get('toronto/events');
      if(source?.status==='ok'){
        events=source.items;
        updateCalendar();
      }else eventsLoaded=false;
    }
  }

  // Opening Future events (or switching city) shows a result for the default plans right away;
  // the assumptions stay folded until the planner wants to change them.
  function runDefaults(){
    if(current||statusKey==='loading')return;
    autoRun=true;
    form.requestSubmit();
  }

  function changed(){
    summarizeAssumptions();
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
    if(input.ttc!==undefined)$id(isToronto()?'future-ttc':'future-rail-open').checked=input.ttc;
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
    const [railShare,ttcShare,shuttleShare,carShare,rideShare,eastbound]=
      ['rail','ttc-share','shuttle-share','car-share','ride-share','east'].map(field=>Number(value(field)));
    const [hour,minute]=value('time').split(':').map(Number);
    const fleets=letters.map(letter=>range('fleet-'+letter,0,200));
    if(!people||!release||!goSeats||!shuttleSeats||splits.includes(null)||fleets.includes(null)||
      railShare+ttcShare+shuttleShare+carShare+rideShare>100||!dateField.value||!Number.isInteger(hour+minute))return null;
    const road=Object.fromEntries(Object.entries({
      carOccupancy:'car-occupancy',carRelease:'car-release',rideOccupancy:'ride-occupancy',
      roadCapacity:'road-capacity',ttcWait:'ttc-wait'
    }).map(([key,field])=>[key,Number(value(field))]));
    const base={...road,railShare,ttcShare,shuttleShare,carShare,rideShare,eastbound,start:hour*60+minute,
      railOpen:isToronto()||$id('future-rail-open').checked,
      rideWait:Number(value('local-ride-wait')),ridePickups:Number(value('local-ride-rate')),
      horizon:240,date:dateField.value,ttc:$id('future-ttc').checked};
    return {
      cityId,headway:Number(value('headway')),lastRail:value('last-rail'),roadMinutes:Number(value('road-minutes')),
      cases:[0,1].map(i=>({...base,people:people[i],release:release[i],goSeats:goSeats[1-i],
        shuttleSeats:shuttleSeats[1-i],gates:splits[i]})),
      plans:[1,0].map(i=>letters.map((letter,index)=>{
        const ttc=index===0?'same':value('ttc-'+letter);
        const station=isToronto()||index===0?'same':value('station-'+letter);
        return {fleet:fleets[index][i],weather:value('weather-'+letter),ttc:ttc==='same'?base.ttc:ttc==='on',
          railOpen:station==='same'?base.railOpen:station==='on',
          redirect:index===0?0:Number(value('redirect-'+letter))};
      }))
    };
  }

  async function submit(event){
    event.preventDefault();
    const automatic=autoRun;
    autoRun=false;
    if($id('future-scenario').value!==lastDescription)applyDescription();
    const input=readForm();
    if(!input){setStatus('invalid');return;}
    const [base]=input.cases;
    const revision=++requestId;
    const button=$id('future-run');
    button.disabled=true;
    dirty=false;
    setStatus('loading');
    replay.reset();
    reportStatus('');
    $id('future-results').hidden=true;
    const result=await get('future/window?'+new URLSearchParams({city:input.cityId,date:base.date,start:String(base.start)}));
    if(revision!==requestId)return;
    button.disabled=false;
    if(result?.clockChange){current=null;setStatus('clockChange');return;}
    data=result||{rail:empty,roads:empty,weather:empty};
    const railStatus=data.rail.status;
    if(!isToronto()&&input.headway>0&&!['ok','regular','headway','partial'].includes(railStatus)){
      const [hour,minute]=input.lastRail.split(':').map(Number);
      let last=hour*60+minute;
      if(last<360&&base.start>=1080)last+=1440;
      data.rail={...CityFutureVenues.assumedRail(base.start,base.horizon,input.headway,last),sourceStatus:railStatus};
    }
    if(isToronto())data.rail=CityFutureVenues.torontoRail(data.rail,base.start,base.horizon);
    data.seasonal=CityFutureVenues.seasonalRain(cityId,base.date,base.start,base.horizon);
    route=CityFutureVenues.roadRoute(cityId,data.roads,input.roadMinutes);
    const weatherChanges=[];
    for(const plans of input.plans){
      for(const [i,plan] of plans.entries()){
        const effective=CityFutureVenues.scenarioWeather(plan.weather,data.weather.status,Boolean(data.seasonal));
        if(effective!==plan.weather&&plans===input.plans[0])weatherChanges.push([letters[i].toUpperCase(),effective]);
        plan.weather=effective;
      }
    }
    const weatherStatus=weatherChanges.length?'weatherFallback':null;
    data.weatherChanges=weatherChanges;
    drawMap();
    showSources();
    const rideHistory=hasRideData()?CityFutureRideHistory.estimate(isToronto()?CityTorontoRideData:CityNYCRideData,base):null;
    current={...input,rideHistory,results:input.cases.map((a,i)=>CityFutureToronto.compare(
      {...a,rideProfile:rideHistory?.cases[i]}, {...data,shuttle:route,historyWeather:data.seasonal?.kinds[i]},input.plans[i]))};
    showResults();
    $id('future-results').hidden=false;
    replay.install(current,route,data.rail.status,site);
    setStatus(dirty?'stale':weatherStatus||(result?'ready':'static'));
    $id('future-defaults-note').hidden=!automatic;
    if(!panel.hidden&&!automatic)$id('future-results-title').focus();
  }

  function showSources(){
    const {rail,roads,weather}=data;
    const usingMet=weather.provider==='met-no';
    $id('future-weather-title').textContent=isToronto()?'ECCC':usingMet?'MET Norway':'Open-Meteo';
    $id('future-weather-link').href=isToronto()?'https://api.weather.gc.ca/collections/citypageweather-realtime':
      usingMet?'https://docs.api.met.no/doc/TermsOfService.html':'https://open-meteo.com/en/docs';
    $id('future-weather-link').textContent=isToronto()?'Environment and Climate Change Canada':
      usingMet?'MET Norway · CC BY 4.0':'Open-Meteo';
    const span=(id,source,suffix='')=>{
      $id(id).textContent=t(source.status==='headway'?'headwaySource':source.status)+(suffix?' · '+suffix:'')+(source.fetched?' · '+stamp(source.fetched):'');
    };
    span('future-rail-state',rail,rail.first?rail.first+' – '+rail.last:'');
    span('future-roads-state',roads);
    span('future-weather-state',weather,weather.issued?stamp(weather.issued):'');
    $id('future-snapshot').textContent=isToronto()?'Toronto Centreline · '+CityTorontoStreets.collected:
      'OpenStreetMap · '+site.streets.collected;
    $id('future-local-coverage').textContent=t(cityId==='london'?'londonSourceNote':cityId==='newyork'?'nyCoverage':'localSourceNote');
    const trains=(rail.departures||[]).map(train=>departureClock(data.date,train.minute)+' · '+t(train.direction)+' · '+(train.headsign?CityPlaceNames.local(train.headsign,locale()):$id('future-rail-title').textContent));
    if(rail.kind==='regular')trains.unshift(t('regularNote'));
    if(rail.sourceStatus==='updating')trains.unshift(t('updating'));
    if(rail.kind==='headway')trains.unshift(t('headwayDataNote'));
    for(const note of railNotes(rail))trains.unshift(t(note));
    if(rail.live?.length)trains.unshift(t('liveArrivals')+' · '+rail.live.map(train=>
      departureClock(data.date,train.minute)+' '+CityPlaceNames.local(train.headsign,locale())).join(' / '));
    if(rail.kind==='live')trains.unshift(t('liveNote'));
    list('future-trains',trains.length?trains:rail.status==='ok'?[t('noTrains')]:[]);
    const report=(roads.items||[]).map(item=>[
      item.description||item.name,t(item.closed?'closure':'restriction'),
      ...(roads.kind==='context'?[]:[t(item.planned?'planned':'unplanned')]),
      item.intervals.map(([a,b])=>stamp(a)+' – '+stamp(b)).join(', ')
    ].join(' · '));
    if(route.status==='blocked')report.unshift(t('blocked'));
    list('future-restrictions',report.length?report:roads.status==='ok'?[t(roads.kind==='context'?'noTflRestrictions':'noRestrictions')]:[]);
    const hours=(weather.hours||[]).map(hour=>stamp(hour.at)+' · '+(hour.condition?.[locale()]||hour.condition?.en||
      (usingMet?n(hour.precipitation)+' mm':n(hour.rain)+' mm / '+n(hour.snow)+' cm'))+' · '+t(hour.kind));
    if(data.weatherChanges?.length)hours.unshift(t('weatherFallback')+' · '+
      data.weatherChanges.map(([plan,kind])=>plan+' '+t(kind)).join(' / '));
    if(weather.status==='ok')hours.unshift(t('forecastBasis'));
    if(data.seasonal)hours.push(t('historyNote')+' · '+n(data.seasonal.sample)+' · '+data.seasonal.kinds.map(t).join(' / '));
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

  // Notes that explain a GO closure or a timetable gap. Shown with the sources and under the result.
  function railNotes(rail){
    const notes=[];
    if(rail.suspended)notes.push('railSuspended');
    if(rail.kind==='estimate')notes.push('railEstimated');
    if(rail.stale)notes.push('railStale');
    return notes;
  }

  function showResults(){
    const ride=current.rideHistory;
    const base=current.cases[0];
    const hasHistory=ride?.cases[0].length>0;
    $id('future-ride-coverage').textContent=hasHistory?
      ride.from+' – '+ride.to+' · '+n(ride.events)+' '+t('rideMatches'):t('rideDataMissing');
    list('future-ride-estimates',(ride?.cases[0]||[]).filter(row=>row.at<base.horizon).map((row,index)=>{
      const constrained=ride.cases[1][index];
      const profile=[row,constrained].map((value,i)=>[t(i?'higher':'lower'),
        n(value.wait)+' '+t('minute'),n(value.rides)+' '+t('rideRateUnit')].join(' '));
      return departureClock(base.date,base.start+row.at)+' · '+profile.join(' / ');
    }));
    const tbody=$id('future-result-rows'),modes=$id('future-mode-rows');
    tbody.replaceChildren();
    modes.replaceChildren();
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
        const modeRow=modes.insertRow();
        modeRow.append(th.cloneNode(true));
        const counts=[result.rail,result.ttc,result.shuttle,result.car,result.ride];
        const walking=a.people-result.remaining-counts.reduce((sum,count)=>sum+count,0);
        for(const count of [...counts,walking])modeRow.insertCell().textContent=n(count);
      }
    }
    const notes=railNotes(data.rail).filter(note=>note!=='railStale').map(note=>{
      const line=document.createElement('p');
      line.className='future-insight-warning';
      line.textContent=t(note);
      return line;
    });
    $id('future-insight').replaceChildren(...current.results.map((results,caseIndex)=>{
      const line=document.createElement('p');
      line.textContent=resultInsight(results,t(caseIndex?'higher':'lower'));
      return line;
    }),...notes);
  }

  // One plain-language line per case: which plan finishes first, and which group sets the finish time.
  function resultInsight(results,label){
    const fill=(key,values)=>t(key).replace(/\{(\w+)\}/gu,(match,name)=>values[name]??match);
    const finish=result=>result.clear===null?Infinity:result.clear;
    const base=results[0];
    let best=0;
    results.forEach((result,i)=>{if(finish(result)<finish(results[best]))best=i;});
    const plan=letters[best].toUpperCase();
    let summary;
    if(results.every(result=>result.clear===null))summary=fill('insightUnfinished',{case:label});
    else if(results.every(result=>result.clear===base.clear))summary=fill('insightSame',{case:label});
    else if(best&&base.clear===null)summary=fill('insightFinishes',{case:label,plan});
    else if(best)summary=fill('insightSooner',{case:label,plan,n:n(base.clear-results[best].clear)});
    else summary=fill('insightNoBetter',{case:label});
    const modes=CityFutureToronto.limitingModes(results[best]);
    if(!modes.length)return summary;
    const names=modes.map(mode=>t('limit'+mode[0].toUpperCase()+mode.slice(1))).join(' / ');
    const parts=[summary,fill('lastToLeave',{modes:names})];
    if(base.clear!==null&&results.every(result=>result.clear===base.clear)&&!modes.includes('shuttle'))parts.push(t('shuttleNoHelp'));
    return parts.join(' ');
  }

  // Export: a printable report (save as PDF) and a CSV of the current comparison.
  const shared=(key,values={})=>CityI18n.message(locale(),key,values);
  const plain=text=>String(text??'').replace(/[⁦-⁩‎‏]/gu,'');
  const caseName=caseIndex=>t(caseIndex?'higher':'lower');
  function recommendation(results,caseIndex){
    const fill=(key,values)=>t(key).replace(/\{(\w+)\}/gu,(match,name)=>values[name]??match);
    const pick=CityReport.recommend(results.map(result=>({remaining:result.remaining,finish:result.clear})));
    const plan=letters[pick.index].toUpperCase();
    if(!pick.better)return fill('reportCaseKeep',{case:caseName(caseIndex)});
    return pick.margin>0?fill('reportCaseMargin',{case:caseName(caseIndex),plan,n:n(pick.margin)}):fill('reportCaseBest',{case:caseName(caseIndex),plan});
  }
  // One row per plan and case. raw=true keeps plain numbers for spreadsheets.
  // Returns the result columns and the departures-by-mode columns separately so the printed tables fit a page.
  function reportRows(raw){
    const num=value=>raw?value:n(value);
    const results={head:[t('plan'),t('fleet'),t('weather'),t('clear'),t('clear')+' ('+t('minute')+')',t('left'),t('rail'),t('bus'),t('delta')+' ('+t('minute')+')'],rows:[]};
    const modes={head:[t('plan'),t('railMode'),t('otherMode'),t('shuttleMode'),t('carMode'),t('rideMode'),t('walkMode')],rows:[]};
    for(const [index,letter] of letters.entries()){
      for(const [caseIndex,a] of current.cases.entries()){
        const result=current.results[caseIndex][index],base=current.results[caseIndex][0],plan=current.plans[caseIndex][index];
        const counts=[result.rail,result.ttc,result.shuttle,result.car,result.ride];
        const walking=a.people-result.remaining-counts.reduce((sum,count)=>sum+count,0);
        const delta=index&&result.clear!==null&&base.clear!==null?result.clear-base.clear:'';
        const label=letter.toUpperCase()+' · '+caseName(caseIndex);
        results.rows.push([label,num(plan.fleet),t(plan.weather),
          result.clear===null?t('incomplete'):plain(departureClock(a.date,a.start+result.clear)),result.clear===null?'':num(result.clear),
          num(result.remaining),num(result.rail),num(result.shuttle),delta===''?'':raw?delta:new Intl.NumberFormat(locale(),{signDisplay:'exceptZero'}).format(delta)]);
        modes.rows.push([label,...[...counts,walking].map(num)]);
      }
    }
    return {results,modes};
  }
  function reportSettings(){
    const [a,b]=current.cases;
    const both=key=>a[key]===b[key]?n(a[key]):caseName(0)+' '+n(a[key])+' · '+caseName(1)+' '+n(b[key]);
    return [
      [t('date'),a.date],[t('time'),plain(time(a.start))],[t('people'),both('people')],[t('release'),both('release')],
      [t('reportShares'),[['railShare','railShare'],['ttcShare','ttcShare'],['shuttleShare','shuttleShare'],['carShare','carShare'],['rideShare','rideShare']]
        .map(([label,key])=>t(label)+' '+n(a[key])).join(' · ')],
      ...letters.map((letter,index)=>{
        const [x,y]=[0,1].map(i=>current.plans[i][index].fleet);
        return [letter.toUpperCase()+' · '+t('fleet'),x===y?n(x):caseName(0)+' '+n(x)+' · '+caseName(1)+' '+n(y)];
      })
    ];
  }
  function reportSources(){
    const items=[];
    const add=(title,state,link)=>{
      const label=[title,state].map(id=>$id(id)?.textContent.trim()).filter(Boolean).join(' · ');
      const anchor=$id(link);
      if(label)items.push({text:label+(anchor?' — '+anchor.textContent.trim():''),href:anchor?.href});
    };
    add('future-rail-title','future-rail-state','future-rail-link');
    if(!$id('future-road-panel').hidden)add('future-road-title','future-roads-state','future-road-link');
    add('future-weather-title','future-weather-state','future-weather-link');
    for(const id of ['future-ride-coverage','future-snapshot','future-local-coverage'])
      if(!$id(id).hidden&&$id(id).textContent.trim())items.push(plain($id(id).textContent.trim()));
    items.push(t('modelNote'),shared('reportModel'));
    return items;
  }
  const venueLine=()=>{
    const base=current.cases[0];
    return CityFutureVenues.displayName(site.venue,locale())+' · '+CityVenues.name(cityId,locale())+' · '+base.date+' '+plain(time(base.start));
  };
  const generated=()=>shared('reportGenerated',{time:new Intl.DateTimeFormat(locale(),{dateStyle:'long',timeStyle:'short'}).format(new Date())});
  function reportPage(){
    const insight=[...$id('future-insight').children].map(line=>plain(line.textContent));
    const {results,modes}=reportRows(false);
    const image=CityReport.snapshot($id('future-map'));
    return CityReport.html({
      lang:document.documentElement.lang,dir:document.documentElement.dir,title:t('reportTitle'),venue:venueLine(),
      generated:generated(),printLabel:shared('reportPrint'),
      conclusion:{kicker:shared('reportConclusion'),headline:current.results.map(recommendation).join(' '),lines:insight},
      sections:[
        {title:shared('reportResults'),table:results},
        {title:t('modeTotals'),table:modes},
        {title:shared('reportParams'),pairs:reportSettings()},
        image?{title:$id('future-map').getAttribute('aria-label'),images:[{src:image,caption:venueLine()}]}:null,
        {title:shared('reportSources'),items:reportSources()}
      ].filter(Boolean),
      footer:shared('reportApp')
    });
  }
  function reportCsv(){
    const {results,modes}=reportRows(true);
    return CityReport.csv([
      [t('reportTitle')],[venueLine()],[generated()],
      [shared('reportConclusion'),...current.results.map(recommendation)],[],
      [shared('reportResults')],results.head,...results.rows,[],
      [t('modeTotals')],modes.head,...modes.rows,[],
      [shared('reportParams')],...reportSettings(),[],
      [shared('reportSources')],...reportSources().map(item=>typeof item==='string'?[item]:[item.text,item.href||''])
    ]);
  }
  const reportName=()=>CityReport.fileName('citybranch-future',[cityId,current.cases[0].date]);
  function reportStatus(key){
    const line=$id('future-report-status');
    line.hidden=!key;line.textContent=key?shared(key):'';
  }

  function drawMap(){
    const canvas=$id('future-map'),ctx=canvas.getContext('2d');
    const project=site.project;
    const unit=Math.max(1,840/(canvas.clientWidth||840));
    function trace(path){
      for(const [i,point] of path.entries()){
        const [x,y]=project(point);
        if(i)ctx.lineTo(x,y);else ctx.moveTo(x,y);
      }
    }
    function line(path,color,width){
      if(!path?.length)return;
      ctx.beginPath();trace(path);
      ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();
    }
    const boxes=[];
    function text(x,y,label,colour,font,size){
      ctx.font=font+' '+size*unit+'px system-ui';
      ctx.textAlign='left';ctx.textBaseline='middle';ctx.direction='ltr';
      const width=ctx.measureText(label).width;
      const left=Math.max(8,Math.min(832-width,x));
      const top=Math.max(size*unit,Math.min(510-size*unit,y));
      const bounds=[left-4,top-size*unit*.6,left+width+4,top+size*unit*.6];
      if(boxes.some(([a,b,c,d])=>bounds[0]<c&&bounds[1]<d&&bounds[2]>a&&bounds[3]>b))return false;
      boxes.push(bounds);
      ctx.strokeStyle='#0e1925';ctx.lineWidth=3*unit;ctx.strokeText(label,left,top);
      ctx.fillStyle=colour;ctx.fillText(label,left,top);
      return true;
    }
    ctx.fillStyle='#0e1925';ctx.fillRect(0,0,840,510);
    ctx.lineJoin='round';ctx.lineCap='round';
    for(const [,,kind,,path] of isToronto()?CityTorontoStreets.roads:[]){
      const style={
        'Major Arterial':['#476078',3],'Minor Arterial':['#395368',2.6],
        'Major Railway':['#617198',1.5],'Major Shoreline':['#3a7895',2.25]
      }[kind]||['#253a4c',1.3];
      line(path,...style);
    }
    if(site.streets){
      const {layers}=site.streets;
      for(const [kind,fill,border] of [
        ['green','#12272e','#1a343d'],['water','#173945','#2c5568'],
        ['building','#182733','#20313f'],['stadium','#223a43','#46626f']
      ]){
        ctx.beginPath();
        for(const path of layers[kind]||[]){trace(path);ctx.closePath();}
        ctx.fillStyle=fill;ctx.fill();
        ctx.strokeStyle=border;ctx.lineWidth=1;ctx.stroke();
      }
      for(const [kind,colour,width] of [
        ['path','#273d4a',1.15],['road','#354e62',1.8],['major','#526c82',3],
        ['rail','#6979a3',1.8],['tunnel','#5b6c91',1.6]
      ]){
        ctx.setLineDash(kind==='tunnel'?[5,5]:[]);
        for(const path of layers[kind]||[])line(path,colour,width);
      }
      ctx.setLineDash([]);
      line(route.outgoing,'#0e1925',7);
    }
    line(route.outgoing,'#71e1c5',4);
    for(const item of data.roads.items||[])line(item.points,item.closed?'#ff998c':'#f1b760',4);
    const markers=[
      [project(site.field),CityFutureVenues.displayName(site.venue,locale()),'#f2fb94',-11],
      [project(site.railPoint),$id('future-rail-title').textContent,'#a9bcff',-9],
      [project(site.pickup),t('pickup'),'#71e1c5',18]
    ];
    for(const [[left,top],,colour] of markers){
      ctx.beginPath();ctx.arc(left,top,4.5*unit,0,Math.PI*2);
      ctx.strokeStyle='#0e1925';ctx.lineWidth=2.5*unit;ctx.stroke();
      ctx.fillStyle=colour;ctx.fill();
      boxes.push([left-5*unit,top-5*unit,left+5*unit,top+5*unit]);
    }
    for(const [[left,top],label,colour,offset] of markers){
      ctx.font='bold '+14*unit+'px system-ui';
      const right=left+12*unit;
      const leftOfMarker=left-12*unit-ctx.measureText(label).width;
      const placements=[[right,offset],[right,-offset],[leftOfMarker,offset],[leftOfMarker,-offset]];
      placements.some(([x,y])=>text(x,top+y*unit,label,colour,'bold',14));
    }
    if(site.streets){
      const scale=250*840/site.streets.width;
      const x=16*unit,y=510-17*unit;
      ctx.beginPath();ctx.moveTo(x,y-4);ctx.lineTo(x,y);ctx.lineTo(x+scale,y);ctx.lineTo(x+scale,y-4);
      ctx.strokeStyle='#a6b7c8';ctx.lineWidth=1.4*unit;ctx.stroke();
      text(x,y-13*unit,'250 m','#a6b7c8','500',11);
      text(840-31*unit,17*unit,'↑ N','#a6b7c8','600',11);
      let shown=0;
      for(const [label,point] of site.streets.labels){
        const [left,top]=project(point);
        if(text(left+4,top-8,label,'#a6b7c8','500',11))shown++;
        if(shown>=(unit>1.8?3:7))break;
      }
    }
  }
  new ResizeObserver(drawMap).observe($id('future-map'));

  let lastDescription='';
  function applyDescription(){
    parse();
    lastDescription=value('scenario');
  }
  $id('future-open').addEventListener('click',open);
  $id('future-back').addEventListener('click',()=>{
    replay.pause();
    panel.hidden=true;
    $id('city-sandbox').hidden=false;
    $id('future-open').focus();
  });
  $id('future-example').addEventListener('click',()=>{
    $id('future-scenario').value=isToronto()?t('example'):
      CityFutureVenues.displayName(site.venue,locale())+' · '+t('genericExample');
    applyDescription();
  });
  $id('future-parse').addEventListener('click',applyDescription);
  $id('future-mixed').addEventListener('click',()=>{
    for(const [field,share] of Object.entries({rail:20,'ttc-share':15,'shuttle-share':25,'car-share':25,'ride-share':15})){
      $id('future-'+field).value=share;
    }
    changed();
  });
  $id('future-weather-compare').addEventListener('click',()=>{
    const fleet=value('fleet-a');
    for(const [i,letter] of letters.entries()){
      $id('future-weather-'+letter).value=['dry','light','rain'][i];
      $id('future-fleet-'+letter).value=fleet;
      if(i){$id('future-ttc-'+letter).value='same';$id('future-station-'+letter).value='same';$id('future-redirect-'+letter).value=0;}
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
  form.addEventListener('invalid',event=>{
    for(let fields=event.target.closest('details');fields;fields=fields.parentElement.closest('details'))fields.open=true;
  },true);
  $id('future-report-export').addEventListener('click',()=>{
    if(current)reportStatus(CityReport.open(reportPage(),reportName())?'reportOpened':'reportBlocked');
  });
  $id('future-report-csv').addEventListener('click',()=>{
    if(!current)return;
    CityReport.download(reportCsv(),reportName()+'.csv','text/csv;charset=utf-8');
    reportStatus('reportCsvDone');
  });
  form.addEventListener('submit',submit);
  $id('language').addEventListener('change',translate);
  function initializeDate(){
    dateField.min=localDate(new Date());
    let nextDate=new Date(Date.now()+86400000);
    while(['Sat','Sun'].includes(new Intl.DateTimeFormat('en-US',{timeZone:site.zone,weekday:'short'}).format(nextDate))){
      nextDate=new Date(nextDate.getTime()+86400000);
    }
    dateField.value=localDate(nextDate);
  }

  citySelect.addEventListener('change',()=>{
    cityId=citySelect.value;
    site=CityFutureVenues.layout(cityId);
    requestId++;
    replay.reset();
    current=null;
    data={rail:empty,roads:empty,weather:empty};
    route=CityFutureVenues.roadRoute(cityId,{},Number(value('road-minutes')));
    $id('future-results').hidden=true;
    $id('future-run').disabled=false;
    $id('future-scenario').value='';
    $id('future-rail-open').checked=true;
    $id('future-ttc').checked=false;
    for(const letter of letters){
      $id('future-weather-'+letter).value=isToronto()?'snow':'history';
      if(letter!=='a'){
        $id('future-station-'+letter).value='same';
        $id('future-ttc-'+letter).value='same';
      }
    }
    const estimatedRail=['beijing','shanghai'].includes(cityId);
    $id('future-headway').value=estimatedRail?10:0;
    $id('future-last-rail').value=estimatedRail?'23:00':'00:30';
    $id('future-road-minutes').value=10;
    $id('future-local-ride-wait').value=10;
    $id('future-local-ride-rate').value=3;
    lastDescription='';
    parseKey='';
    setStatus('');
    initializeDate();
    translate();
    if(!panel.hidden)runDefaults();
    if(isToronto()&&!eventsLoaded){
      get('toronto/events').then(result=>{
        if(result?.status==='ok'){events=result.items;eventsLoaded=true;updateCalendar();}
      });
    }
  });

  initializeDate();
  translate();
})();

'use strict';

// Display names for the real places and fictional model features drawn on the
// venue maps. Keys are the English names stored in the venue data; each entry
// lists [zh, fr, es, ru, ar]. Unknown names fall back to the English name.
const CityPlaceNames = (() => {
  const languages=['zh','fr','es','ru','ar'];
  const names={
    // Toronto · Exhibition Place
    'Exhibition Place':['展览广场','Exhibition Place','Exhibition Place','Эксибишн-Плейс','إكزيبيشن بليس'],
    'Exhibition GO':['展览馆 GO','Exhibition GO','Exhibition GO','Эксибишн GO','إكزيبيشن GO'],
    'BMO Field':['BMO 球场','BMO Field','BMO Field','BMO Филд','ملعب BMO'],
    'Bandshell Park':['音乐台公园','Parc Bandshell','Parque Bandshell','Парк Бэндшелл','حديقة باندشل'],
    'Enercare Centre':['Enercare 中心','Centre Enercare','Centro Enercare','Энеркэр-центр','مركز إنركير'],
    'Princes’ Gates':['王子门','Princes’ Gates','Princes’ Gates','Ворота Принцев','بوابة الأمراء'],
    'Better Living Centre':['美好生活中心','Centre Better Living','Centro Better Living','Беттер-Ливинг-центр','مركز بيتر ليفينغ'],
    'Coca-Cola Coliseum':['可口可乐体育馆','Coca-Cola Coliseum','Coca-Cola Coliseum','Кока-Кола Колизей','كوكا كولا كوليسيوم'],
    'Hotel X':['X 酒店','Hôtel X','Hotel X','Отель X','فندق X'],
    'Princes’ Boulevard':['王子大道','Boulevard Princes’','Bulevar Princes’','Бульвар Принсес','شارع برينسز'],
    'Manitoba Drive':['马尼托巴路','Promenade Manitoba','Calle Manitoba','Манитоба-драйв','طريق مانيتوبا'],
    'Lake Shore Boulevard W':['湖滨大道西','Boulevard Lake Shore Ouest','Bulevar Lake Shore Oeste','Бульвар Лейк-Шор (запад)','شارع ليك شور الغربي'],
    'Ontario Drive':['安大略路','Promenade Ontario','Calle Ontario','Онтарио-драйв','طريق أونتاريو'],
    'Newfoundland Drive':['纽芬兰路','Promenade Newfoundland','Calle Newfoundland','Ньюфаундленд-драйв','طريق نيوفاوندلاند'],
    'Canada Boulevard':['加拿大大道','Boulevard Canada','Bulevar Canadá','Бульвар Канада','شارع كندا'],
    'Strachan Avenue':['斯特拉恩大道','Avenue Strachan','Avenida Strachan','Страхан-авеню','جادة ستراكان'],
    'Nova Scotia Avenue':['新斯科舍大道','Avenue Nova Scotia','Avenida Nueva Escocia','Нова-Скотия-авеню','جادة نوفا سكوتيا'],
    'West access':['西侧通道','Accès ouest','Acceso oeste','Западный подъезд','المدخل الغربي'],
    'Service lane':['服务车道','Voie de service','Carril de servicio','Служебный проезд','مسار الخدمة'],
    'Designated east service route':['东侧指定服务路线','Itinéraire de service est désigné','Ruta de servicio este designada','Восточный служебный маршрут','مسار الخدمة الشرقي المخصص'],
    'Central shuttle road':['中央接驳道路','Route centrale des navettes','Vía central de lanzaderas','Центральная дорога автобусов','طريق الحافلات المركزي'],
    'Approach to Marina Loop':['码头环路引道','Accès à la boucle de la marina','Acceso al circuito del puerto deportivo','Подъезд к кольцу у марины','مدخل حلقة المرسى'],
    'Tuen Ma Line':['屯马线','Ligne Tuen Ma','Línea Tuen Ma','Линия Тхюньма','خط تون ما'],
    'Lake Ontario':['安大略湖','Lac Ontario','Lago Ontario','Озеро Онтарио','بحيرة أونتاريو'],
    // Toronto · fictional waterfront attraction
    'Lakefront Discovery District (fictional)':['湖畔探索景区（虚构）','Quartier Découverte du lac (fictif)','Distrito Descubrimiento del Lago (ficticio)','Озёрный квартал открытий (вымышленный)','حي اكتشاف الواجهة البحرية (خيالي)'],
    'Waterfront Station (model)':['湖畔站（模型）','Gare du front de lac (modèle)','Estación del Frente Lacustre (modelo)','Набережная (модель)','محطة الواجهة البحرية (نموذج)'],
    'Ticket Pavilion':['售票亭','Pavillon billetterie','Pabellón de taquillas','Кассовый павильон','جناح التذاكر'],
    'Lakefront Gallery':['湖畔画廊','Galerie du lac','Galería del Lago','Озёрная галерея','معرض البحيرة'],
    'Waterfront Garden':['湖畔花园','Jardin du front de lac','Jardín del Frente Lacustre','Сад на набережной','حديقة الواجهة البحرية'],
    'Marina Boardwalk':['码头栈道','Promenade de la marina','Paseo del puerto deportivo','Променад у марины','ممشى المرسى'],
    'North Service Road':['北侧服务路','Route de service nord','Vía de servicio norte','Северный служебный проезд','طريق الخدمة الشمالي'],
    'Garden Street':['花园街','Rue du Jardin','Calle del Jardín','Садовая улица','شارع الحديقة'],
    'Marina Loop':['码头环路','Boucle de la marina','Circuito del puerto deportivo','Кольцо у марины','حلقة المرسى'],
    'Modeled harbour':['港湾（模型）','Port (modèle)','Puerto (modelo)','Гавань (модель)','الميناء (نموذج)'],
    'Visitor entrance (model)':['景区入口（模型）','Entrée visiteurs (modèle)','Entrada de visitantes (modelo)','Вход для посетителей (модель)','مدخل الزوار (نموذج)'],
    // Beijing
    'National Stadium (Bird’s Nest)':['国家体育场（鸟巢）','Stade national (Nid d’oiseau)','Estadio Nacional (Nido de Pájaro)','Национальный стадион («Птичье гнездо»)','الاستاد الوطني (عش الطائر)'],
    'Olympic Sports Center':['奥体中心','Centre sportif olympique','Centro Deportivo Olímpico','Олимпийский спортивный центр','المركز الرياضي الأولمبي'],
    'Water Cube':['水立方','Cube d’eau','Cubo de Agua','Водный куб','المكعب المائي'],
    'Olympic Green':['奥林匹克公园','Parc olympique','Parque Olímpico','Олимпийский парк','الحديقة الأولمبية'],
    // Shanghai
    'Shanghai Stadium':['上海体育场','Stade de Shanghai','Estadio de Shanghái','Шанхайский стадион','استاد شنغهاي'],
    'Shanghai Indoor Stadium Station':['上海体育馆站','Palais des sports de Shanghai','Pabellón de Shanghái','Шанхайский крытый стадион','صالة شنغهاي الرياضية'],
    'Shanghai Indoor Stadium':['上海体育馆','Palais des sports de Shanghai','Pabellón de Shanghái','Шанхайский крытый стадион','صالة شنغهاي الرياضية'],
    'Xujiahui Sports Park':['徐家汇体育公园','Parc sportif de Xujiahui','Parque Deportivo Xujiahui','Спортивный парк Сюйцзяхуэй','منتزه شوجياهوي الرياضي'],
    'Lingling Road':['零陵路','Rue Lingling','Calle Lingling','Улица Линлин','طريق لينغلينغ'],
    'North Caoxi Road':['漕溪北路','Rue Caoxi Nord','Calle Caoxi Norte','Улица Цаоси Северная','طريق تساوشي الشمالي'],
    // New York
    'Citi Field':['花旗球场','Citi Field','Citi Field','Сити-Филд','سيتي فيلد'],
    'Mets–Willets Point':['大都会–威利茨角','Mets–Willets Point','Mets–Willets Point','Метс — Уиллетс-Пойнт','ميتس – ويليتس بوينت'],
    'Flushing Meadows Corona Park':['法拉盛草原可乐娜公园','Parc Flushing Meadows–Corona','Parque Flushing Meadows–Corona','Парк Флашинг-Медоус — Корона','حديقة فلاشينغ ميدوز كورونا'],
    'Jackie Robinson Rotunda':['杰基·罗宾森圆厅','Rotonde Jackie Robinson','Rotonda Jackie Robinson','Ротонда Джеки Робинсона','قاعة جاكي روبنسون'],
    'Roosevelt Avenue':['罗斯福大道','Avenue Roosevelt','Avenida Roosevelt','Рузвельт-авеню','جادة روزفلت'],
    // Tokyo
    'Japan National Stadium':['日本国立竞技场','Stade national du Japon','Estadio Nacional de Japón','Национальный стадион Японии','الاستاد الوطني الياباني'],
    'Kokuritsu-Kyogijo':['国立竞技场站','Kokuritsu-Kyōgijō','Kokuritsu-Kyōgijō','Кокурицу-Кёгидзё','كوكوريتسو كيوغيجو'],
    'Tokyo Metropolitan Gymnasium':['东京体育馆','Gymnase métropolitain de Tokyo','Gimnasio Metropolitano de Tokio','Токийский столичный гимнастический зал','صالة طوكيو الرياضية'],
    'Meiji Jingu Gaien':['明治神宫外苑','Meiji Jingū Gaien','Meiji Jingū Gaien','Мэйдзи Дзингу Гайэн','حديقة ميجي جينغو غاين'],
    'Gaien Nishi-dori':['外苑西通','Gaien Nishi-dōri','Gaien Nishi-dōri','Гайэн-Ниси-дори','شارع غاين نيشي'],
    // Paris
    'Stade de France':['法兰西体育场','Stade de France','Stade de France','Стад де Франс','ستاد دو فرانس'],
    'Saint-Denis – Porte de Paris':['圣但尼·巴黎门站','Saint-Denis – Porte de Paris','Saint-Denis – Porte de Paris','Сен-Дени — Порт-де-Пари','سان دوني – بورت دو باري'],
    'Canal Saint-Denis':['圣但尼运河','Canal Saint-Denis','Canal de Saint-Denis','Канал Сен-Дени','قناة سان دوني'],
    // London
    'Wembley Stadium':['温布利球场','Stade de Wembley','Estadio de Wembley','Стадион «Уэмбли»','ملعب ويمبلي'],
    'Wembley Park':['温布利公园站','Wembley Park','Wembley Park','Уэмбли-Парк','ويمبلي بارك'],
    'OVO Arena Wembley':['温布利 OVO 体育馆','OVO Arena Wembley','OVO Arena Wembley','OVO Арена Уэмбли','أوفو أرينا ويمبلي'],
    'Olympic Way':['奥林匹克大道','Olympic Way','Olympic Way','Олимпик-Уэй','طريق أولمبيك'],
    // Hong Kong
    'Kai Tak Stadium':['启德主场馆','Stade de Kai Tak','Estadio Kai Tak','Стадион Кайтак','استاد كاي تاك'],
    'Sung Wong Toi':['宋皇臺','Sung Wong Toi','Sung Wong Toi','Сун Вон Той','سونغ وونغ توي'],
    'Kai Tak Arena':['启德体艺馆','Kai Tak Arena','Kai Tak Arena','Арена Кайтак','صالة كاي تاك'],
    'Kai Tak Sports Ground':['启德公众运动场','Terrain de sport de Kai Tak','Campo deportivo Kai Tak','Спортплощадка Кайтак','ملعب كاي تاك العام'],
    'Shing Kai Road':['承启道','Shing Kai Road','Shing Kai Road','Шинг-Кай-роуд','طريق شينغ كاي'],
    'Kowloon Bay':['九龙湾','Baie de Kowloon','Bahía de Kowloon','Залив Коулун','خليج كولون'],
    // Los Angeles
    'BMO Stadium':['BMO 体育场','Stade BMO','Estadio BMO','Стадион BMO','استاد BMO'],
    'Expo Park / USC':['博览公园／南加大站','Expo Park / USC','Expo Park / USC','Экспо-Парк / USC','إكسبو بارك / USC'],
    'Memorial Coliseum':['纪念体育场','Memorial Coliseum','Memorial Coliseum','Мемориал Колизеум','ميموريال كوليسيوم'],
    'Exposition Park Rose Garden':['博览公园玫瑰园','Roseraie d’Exposition Park','Rosaleda de Exposition Park','Розарий Экспозишн-парка','حديقة الورود في إكسبوزيشن بارك'],
    'Exposition Boulevard':['博览大道','Boulevard Exposition','Bulevar Exposition','Бульвар Экспозишн','شارع إكسبوزيشن'],
    'Figueroa Street':['菲格罗亚街','Rue Figueroa','Calle Figueroa','Фигероа-стрит','شارع فيغيروا'],
    'MLK Jr. Boulevard':['马丁·路德·金大道','Boulevard MLK Jr.','Bulevar MLK Jr.','Бульвар Мартина Лютера Кинга','شارع مارتن لوثر كينغ']
  };
  // Synthetic visitor districts reuse the stadium's name.
  const visitorDistrict={
    en:'Modeled visitor district near {site}',zh:'{site}周边景区（模拟）',
    fr:'Quartier touristique modélisé près de {site}',es:'Distrito turístico modelado cerca de {site}',
    ru:'Модельный туристический район у объекта «{site}»',ar:'حي زوار نموذجي قرب {site}'
  };

  function local(name,language){
    const index=languages.indexOf(language);
    return (index>=0&&names[name]?.[index])||name;
  }
  function site(venue,language){
    if(venue.visitorOf){
      const template=visitorDistrict[language]||visitorDistrict.en;
      return template.replace('{site}',local(venue.visitorOf,language));
    }
    return (language==='zh'&&venue.siteZh)||local(venue.siteName,language);
  }
  function rail(venue,language){
    return (language==='zh'&&venue.railZh)||local(venue.railName,language);
  }
  // Every spelling of the venue's station that the natural-language parser should accept.
  function railAliases(venue){
    return [...new Set([venue.railName,venue.railZh,...(names[venue.railName]||[])].filter(Boolean))];
  }
  // The language of the page, for renderers that are rebuilt when it changes.
  function current(){
    if(typeof document==='undefined')return 'en';
    const lang=(document.documentElement.lang||'en').slice(0,2);
    return lang;
  }
  return {names,languages,local,site,rail,railAliases,current};
})();
if (typeof module !== 'undefined') module.exports=CityPlaceNames;

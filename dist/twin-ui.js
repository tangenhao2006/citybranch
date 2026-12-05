'use strict';

(() => {
  const $=id=>document.getElementById(id);
  const labels={
    en:{
      launch:'Two districts, one city', eyebrow:'CITY NETWORK · SYNTHETIC TORONTO',title:'One storm. Two districts.',
      intro:'A waterfront attraction and a concert share the same station and shuttle fleet. See who waits when the storm hits and when buses are moved between districts.',
      back:'Back to CityBranch',stormMin:'Storm starts (minute)',rainLen:'Storm duration (min)',shiftCount:'Shuttles moved to concert',shiftAt:'Request transfer (minute)',apply:'Run comparison',invalid:'Use whole minutes, 0–2 buses, and a storm that ends by minute 57.',
      a:'A · Dry',b:'B · Storm + choices',c:'C · B + bus transfer',compare:'Jump to B queue peak',rainJump:'Show visitor choices during storm',choices:'Across this run: {s} go indoors, {w} delay entry, {e} leave early, {c} keep their plans.',
      left:'Waterfront attraction',right:'Concert venue',hub:'Shared rail station',map:'Schematic map of two linked districts',wait:'{n} waiting',
      dry:'Clear',wet:'Heavy rain',weather:'{weather} · Active shuttles: attraction {left}, concert {right}, transferring {moving}',
      play:'Play',pause:'Pause',restart:'Start over',shelter:'Sheltering indoors now',waitRain:'Waiting out the rain now',early:'Left early so far',
      counts:'Same-time counts and full-run wait',metric:'Metric',attractionQ:'Attraction shuttle queue',concertQ:'Concert shuttle queue',railQ:'Shared train queue',totalQ:'All transport queues',
      attractionW:'Attraction total wait (avg)',concertW:'Concert total wait (avg)',allW:'Overall total wait (avg)',
      explain:'At {time}, B → C: attraction {a1} → {a2}, concert {b1} → {b2}, shared station {r1} → {r2}. Total waiting: {all1} → {all2}. The transfer uses the same number of buses; fewer waiting at one stop does not always mean a shorter whole-city wait.',
      limitations:'Synthetic map and demand. Queues count people waiting, not those walking or aboard. Average wait includes shuttle and train queues for passengers who boarded the train; walking and riding are excluded. Weather and visitor decisions change together from A to B; B and C keep the same weather and visitors.',
      notTransferred:'No new buses are added. Moving a bus takes time.',
    },
    zh:{
      launch:'同城双场景',eyebrow:'同城交通网 · 虚构多伦多街区',title:'同一场暴雨，两个街区',
      intro:'湖畔景区和演唱会共用一座车站和一支接驳车队。看看暴雨来时游客怎么选，以及调车后哪一边要多等。',
      back:'返回 CityBranch',stormMin:'第几分钟开始下雨',rainLen:'暴雨持续几分钟',shiftCount:'从景区调往场馆的车数',shiftAt:'第几分钟发出调车指令',apply:'运行对比',invalid:'请输入整分钟和 0–2 辆车，且暴雨须在第 57 分钟前结束。',
      a:'A · 晴天',b:'B · 暴雨＋游客反应',c:'C · 在 B 基础上调车',compare:'跳到 B 排队峰值',rainJump:'看暴雨中的游客选择',choices:'全程游客选择：{s} 人转入室内，{w} 人延后入场，{e} 人提前离开，{c} 人按原计划。',
      left:'湖畔景区',right:'演唱会场馆',hub:'共享轨道车站',map:'两个联动街区的示意地图',wait:'{n} 人排队',
      dry:'无雨',wet:'暴雨',weather:'{weather} · 接驳车：景区 {left} 辆，场馆 {right} 辆，调车中 {moving} 辆',
      play:'播放',pause:'暂停',restart:'回到开场',shelter:'正在室内避雨',waitRain:'正在等雨停再进场',early:'累计提前离开',
      counts:'同一时刻的人数与全程平均等待',metric:'指标',attractionQ:'景区接驳排队',concertQ:'场馆接驳排队',railQ:'共享车站排队',totalQ:'交通排队合计',
      attractionW:'景区游客平均等待',concertW:'场馆观众平均等待',allW:'全体乘客平均等待',
      explain:'{time} 从 B 到 C：景区 {a1} → {a2} 人，场馆 {b1} → {b2} 人，共享车站 {r1} → {r2} 人，合计 {all1} → {all2} 人。调车不增加总车数，一个站少排一些人，不代表全城等车更快。',
      limitations:'地图与客流均为模拟。排队不计步行途中或已上车的人。平均等待统计已登车的乘客，把接驳和火车排队时间相加，不算步行和乘车时间。A 到 B 同时加入暴雨和游客反应；B 和 C 使用同一批游客和同样的天气。',
      notTransferred:'调车不会新增车辆，车辆需要时间驶到场馆。'
    },
    fr:{
      launch:'Deux quartiers, une ville',eyebrow:'RÉSEAU URBAIN · TORONTO FICTIF',title:'Un orage, deux quartiers',
      intro:'Un site touristique au bord du lac et un concert partagent la même gare et la même flotte de navettes. Voyez qui attend quand l’orage éclate et quand des bus changent de quartier.',
      back:'Retour à CityBranch',stormMin:'Début de l’orage (minute)',rainLen:'Durée de l’orage (min)',shiftCount:'Navettes transférées au concert',shiftAt:'Demande de transfert (minute)',apply:'Lancer la comparaison',invalid:'Utilisez des minutes entières, 0 à 2 bus, et un orage terminé avant la minute 57.',
      a:'A · Temps sec',b:'B · Orage + choix',c:'C · B + transfert de bus',compare:'Voir le pic de file de B',rainJump:'Voir les choix des visiteurs pendant l’orage',choices:'Sur toute la simulation : {s} s’abritent, {w} retardent leur entrée, {e} partent plus tôt, {c} gardent leur programme.',
      left:'Site touristique',right:'Salle de concert',hub:'Gare partagée',map:'Carte schématique de deux quartiers reliés',wait:'{n} en attente',
      dry:'Temps sec',wet:'Forte pluie',weather:'{weather} · Navettes actives : site {left}, concert {right}, en transfert {moving}',
      play:'Lecture',pause:'Pause',restart:'Recommencer',shelter:'À l’abri en ce moment',waitRain:'Attendent la fin de la pluie',early:'Partis plus tôt jusqu’ici',
      counts:'Effectifs au même instant et attente sur toute la simulation',metric:'Indicateur',attractionQ:'File navette du site',concertQ:'File navette du concert',railQ:'File du train partagé',totalQ:'Toutes les files de transport',
      attractionW:'Attente totale du site (moy.)',concertW:'Attente totale du concert (moy.)',allW:'Attente totale globale (moy.)',
      explain:'À {time}, B → C : site {a1} → {a2}, concert {b1} → {b2}, gare partagée {r1} → {r2}. Total en attente : {all1} → {all2}. Le transfert utilise le même nombre de bus ; moins d’attente à un arrêt ne signifie pas toujours une attente plus courte pour toute la ville.',
      limitations:'Carte et demande fictives. Les files comptent les personnes qui attendent, pas celles qui marchent ou sont à bord. L’attente moyenne additionne les files de navette et de train des passagers montés dans le train ; la marche et le trajet sont exclus. La météo et les décisions des visiteurs changent ensemble de A à B ; B et C gardent la même météo et les mêmes visiteurs.',
      notTransferred:'Aucun bus n’est ajouté. Déplacer un bus prend du temps.'
    },
    es:{
      launch:'Dos barrios, una ciudad',eyebrow:'RED URBANA · TORONTO FICTICIO',title:'Una tormenta, dos barrios',
      intro:'Una atracción junto al lago y un concierto comparten la misma estación y la misma flota de lanzaderas. Mira quién espera cuando llega la tormenta y cuando se mueven autobuses entre barrios.',
      back:'Volver a CityBranch',stormMin:'Inicio de la tormenta (minuto)',rainLen:'Duración de la tormenta (min)',shiftCount:'Lanzaderas trasladadas al concierto',shiftAt:'Solicitar traslado (minuto)',apply:'Ejecutar comparación',invalid:'Usa minutos enteros, de 0 a 2 autobuses y una tormenta que termine antes del minuto 57.',
      a:'A · Sin lluvia',b:'B · Tormenta + decisiones',c:'C · B + traslado de autobuses',compare:'Ir al pico de cola de B',rainJump:'Ver las decisiones de los visitantes durante la tormenta',choices:'En toda la simulación: {s} se resguardan, {w} retrasan la entrada, {e} se van antes y {c} mantienen sus planes.',
      left:'Atracción turística',right:'Recinto de conciertos',hub:'Estación compartida',map:'Mapa esquemático de dos barrios conectados',wait:'{n} en cola',
      dry:'Despejado',wet:'Lluvia intensa',weather:'{weather} · Lanzaderas activas: atracción {left}, concierto {right}, en traslado {moving}',
      play:'Reproducir',pause:'Pausa',restart:'Reiniciar',shelter:'Resguardados ahora',waitRain:'Esperan a que escampe',early:'Se fueron antes hasta ahora',
      counts:'Recuentos en el mismo instante y espera en toda la simulación',metric:'Indicador',attractionQ:'Cola de lanzadera de la atracción',concertQ:'Cola de lanzadera del concierto',railQ:'Cola del tren compartido',totalQ:'Todas las colas de transporte',
      attractionW:'Espera total en la atracción (media)',concertW:'Espera total en el concierto (media)',allW:'Espera total global (media)',
      explain:'A las {time}, B → C: atracción {a1} → {a2}, concierto {b1} → {b2}, estación compartida {r1} → {r2}. Total en espera: {all1} → {all2}. El traslado usa el mismo número de autobuses; menos espera en una parada no siempre significa menos espera en toda la ciudad.',
      limitations:'Mapa y demanda ficticios. Las colas cuentan a quienes esperan, no a quienes caminan o van a bordo. La espera media suma las colas de lanzadera y de tren de los pasajeros que subieron al tren; se excluyen la caminata y el trayecto. El tiempo y las decisiones de los visitantes cambian juntos de A a B; B y C mantienen el mismo tiempo y los mismos visitantes.',
      notTransferred:'No se añaden autobuses. Mover un autobús lleva tiempo.'
    },
    ru:{
      launch:'Два района, один город',eyebrow:'ГОРОДСКАЯ СЕТЬ · ВЫМЫШЛЕННЫЙ ТОРОНТО',title:'Один ливень, два района',
      intro:'Достопримечательность на набережной и концерт делят одну станцию и один парк автобусов. Посмотрите, кто ждёт, когда начинается ливень и когда автобусы перебрасывают между районами.',
      back:'Назад к CityBranch',stormMin:'Начало ливня (минута)',rainLen:'Длительность ливня (мин)',shiftCount:'Автобусов к концерту',shiftAt:'Запрос переброски (минута)',apply:'Запустить сравнение',invalid:'Укажите целые минуты, 0–2 автобуса и ливень, который заканчивается до 57-й минуты.',
      a:'A · Без дождя',b:'B · Ливень + решения',c:'C · B + переброска автобусов',compare:'К пику очереди B',rainJump:'Решения посетителей во время ливня',choices:'За всю симуляцию: {s} укрываются внутри, {w} откладывают вход, {e} уходят раньше, {c} не меняют планы.',
      left:'Достопримечательность',right:'Концертная площадка',hub:'Общая станция',map:'Схема двух связанных районов',wait:'Ожидают: {n}',
      dry:'Ясно',wet:'Сильный дождь',weather:'{weather} · Автобусы в работе: достопримечательность {left}, концерт {right}, в пути {moving}',
      play:'Пуск',pause:'Пауза',restart:'С начала',shelter:'Сейчас под крышей',waitRain:'Сейчас пережидают дождь',early:'Ушли раньше к этому моменту',
      counts:'Значения в один момент и ожидание за всю симуляцию',metric:'Показатель',attractionQ:'Очередь автобуса у достопримечательности',concertQ:'Очередь автобуса у концерта',railQ:'Очередь на общий поезд',totalQ:'Все транспортные очереди',
      attractionW:'Общее ожидание у достопримечательности (сред.)',concertW:'Общее ожидание у концерта (сред.)',allW:'Общее ожидание в целом (сред.)',
      explain:'В {time}, B → C: достопримечательность {a1} → {a2}, концерт {b1} → {b2}, общая станция {r1} → {r2}. Всего ожидают: {all1} → {all2}. Переброска не добавляет автобусов; меньше ожидающих на одной остановке не всегда означает меньшее ожидание по всему городу.',
      limitations:'Карта и спрос вымышлены. Очереди учитывают ожидающих, а не идущих пешком или уже едущих. Среднее ожидание складывает очереди на автобус и поезд для пассажиров, севших в поезд; ходьба и поездка не учитываются. От A к B одновременно меняются погода и решения посетителей; B и C используют одну погоду и одних посетителей.',
      notTransferred:'Новые автобусы не добавляются. Переброска занимает время.'
    },
    ar:{
      launch:'حيّان في مدينة واحدة',eyebrow:'شبكة المدينة · تورونتو افتراضية',title:'عاصفة واحدة، وحيّان',
      intro:'يتشارك معلم سياحي على الواجهة البحرية وحفل موسيقي المحطة نفسها وأسطول الحافلات نفسه. شاهد من ينتظر عندما تهب العاصفة وعندما تُنقل الحافلات بين الحيّين.',
      back:'العودة إلى CityBranch',stormMin:'بداية العاصفة (بالدقيقة)',rainLen:'مدة العاصفة (دقيقة)',shiftCount:'الحافلات المنقولة إلى الحفل',shiftAt:'طلب النقل (بالدقيقة)',apply:'تشغيل المقارنة',invalid:'استخدم دقائق كاملة ومن ٠ إلى ٢ حافلة، وعاصفة تنتهي قبل الدقيقة ٥٧.',
      a:'A · بلا مطر',b:'B · عاصفة + قرارات الزوار',c:'C · B + نقل الحافلات',compare:'الانتقال إلى ذروة طابور B',rainJump:'عرض قرارات الزوار أثناء العاصفة',choices:'على امتداد المحاكاة: {s} يحتمون في الداخل، {w} يؤخرون الدخول، {e} يغادرون مبكراً، {c} يلتزمون بخططهم.',
      left:'المعلم السياحي',right:'قاعة الحفلات',hub:'المحطة المشتركة',map:'خريطة تخطيطية لحيّين مترابطين',wait:'ينتظر {n}',
      dry:'صافٍ',wet:'مطر غزير',weather:'{weather} · الحافلات العاملة: المعلم {left}، الحفل {right}، قيد النقل {moving}',
      play:'تشغيل',pause:'إيقاف مؤقت',restart:'من البداية',shelter:'يحتمون في الداخل الآن',waitRain:'ينتظرون توقف المطر الآن',early:'غادروا مبكراً حتى الآن',
      counts:'الأعداد في اللحظة نفسها والانتظار طوال المحاكاة',metric:'المؤشر',attractionQ:'طابور حافلة المعلم',concertQ:'طابور حافلة الحفل',railQ:'طابور القطار المشترك',totalQ:'كل طوابير النقل',
      attractionW:'إجمالي انتظار زوار المعلم (متوسط)',concertW:'إجمالي انتظار جمهور الحفل (متوسط)',allW:'إجمالي الانتظار العام (متوسط)',
      explain:'عند {time}، من B إلى C: المعلم {a1} ← {a2}، الحفل {b1} ← {b2}، المحطة المشتركة {r1} ← {r2}. إجمالي المنتظرين: {all1} ← {all2}. لا يضيف النقل حافلات؛ قلة المنتظرين في محطة واحدة لا تعني دائماً انتظاراً أقصر في المدينة كلها.',
      limitations:'الخريطة والطلب افتراضيان. تحسب الطوابير المنتظرين فقط، لا من يمشون أو على متن المركبات. يجمع متوسط الانتظار طوابير الحافلة والقطار للركاب الذين استقلوا القطار، دون المشي أو الرحلة. يتغير الطقس وقرارات الزوار معاً من A إلى B؛ ويحتفظ B وC بالطقس والزوار أنفسهم.',
      notTransferred:'لا تُضاف حافلات جديدة. نقل الحافلة يستغرق وقتاً.'
    }
  };
  const state={runs:null,time:0,peak:0,branch:1,raf:0,playing:false,anchor:null,base:0,previousURL:null};
  const panel=$('twin-panel'), input=$('twin-time');
  const rows=['attractionQ','concertQ','railQ','totalQ','attractionW','concertW','allW'];
  const cells=[], reactions=[];
  const t=(key,args={})=>(labels[language]?.[key]??labels.en[key]).replace(/\{(\w+)\}/g,(_,x)=>args[x]??'');
  const n=v=>numbers.format(v??0);
  const start=16*3600;
  const clockAt=seconds=>clock(start+Math.floor(seconds)).slice(0,8);
  const set=(el,text)=>{if(el.textContent!==String(text))el.textContent=text;};
  const waiting=f=>[f.attraction.queue,f.concert.queue,f.rail.queue];
  const sum=list=>list.reduce((a,b)=>a+b,0);
  const seekFrame=(run,at)=>run.frameAt(at);
  const peakTime=run=>{
    let peak=-1, at=0;
    for(const frame of run.frames){
      const next=sum(waiting(frame));
      if(next>peak){peak=next;at=frame.time;}
    }
    return at;
  };
  for(const key of rows){
    const tr=document.createElement('tr'),th=document.createElement('th');
    th.scope='row';th.dataset.twin=key;tr.append(th);
    const values=[0,1,2].map(()=>document.createElement('td'));
    tr.append(...values);$('twin-compare').append(tr);cells.push(values);
  }
  for(const key of ['shelter','waitRain','early']){
    const li=document.createElement('li'), label=document.createElement('span'),val=document.createElement('strong');
    label.dataset.twin=key;li.append(label,val);$('twin-reactions').append(li);reactions.push(val);
  }
  function translate(){
    for(const el of document.querySelectorAll('[data-twin]'))set(el,t(el.dataset.twin));
    for(const [id,key] of [['twin-map-label','map'],['twin-label-left','left'],['twin-label-right','right'],['twin-label-hub','hub']])set($(id),t(key));
    if(!panel.hidden&&state.runs)draw();
  }
  function dots(count,x,y,color){
    const shown=Math.min(45,count);
    return Array.from({length:shown},(_,i)=>`<circle cx="${x+(i%9)*8}" cy="${y+Math.floor(i/9)*7}" r="2.5" fill="${color}"/>`).join('');
  }
  function draw(){
    const {runs,time,branch,playing}=state;
    const fs=runs.map(run=>seekFrame(run,time));
    const f=fs[branch];
    const queues=fs.map(waiting);
    const values=queues.map(([a,b,r],i)=>{
      const {attraction:x,concert:y}=runs[i].stats, count=x.boarded+y.boarded;
      return [a,b,r,a+b+r,x.avgWait,y.avgWait,count?((x.avgWait??0)*x.boarded+(y.avgWait??0)*y.boarded)/count:null];
    });
    values.forEach((list,i)=>list.forEach((value,j)=>set(cells[j][i],j<4?n(value):Number.isFinite(value)?duration(Math.round(value)):'—')));
    const at=time;
    input.value=time;
    set($('twin-clock'),clockAt(time));
    set($('twin-play'),t(playing?'pause':'play'));
    for(const btn of panel.querySelectorAll('[data-twin-branch]'))btn.setAttribute('aria-pressed',String(Number(btn.dataset.twinBranch)===branch));
    for(const [i,id] of ['twin-map-left-queue','twin-map-right-queue','twin-map-rail-queue'].entries())set($(id),t('wait',{n:n(queues[branch][i])}));
    $('twin-rain-overlay').setAttribute('opacity',String(f.rain*.8));
    const active=area=>f.buses.filter(x=>x.state!=='transfer'&&x.district===area).length;
    const left=active('attraction'),right=active('concert'),moving=f.buses.length-left-right;
    set($('twin-weather'),t('weather',{weather:t(f.rain?'wet':'dry'),left:n(left),right:n(right),moving:n(moving)}));
    [f.sheltered,f.waitingForRain,f.earlyExited].forEach((v,i)=>set(reactions[i],n(v)));
    const groups=runs[branch].stats.behavior.groups;
    const total=$('twin-reaction-total');total.hidden=!groups;
    if(groups)set(total,t('choices',{s:n(groups.shelter),w:n(groups.wait),e:n(groups.earlyExit),c:n(groups.continue)}));
    const pos=(bus)=>{
      const x=bus.district==='concert'?584:176, p=Math.max(0,Math.min(1,bus.progress||0));
      if(bus.state==='transfer'){
        const from=bus.at==='hub'?380:x;
        return [from+(584-from)*p,211+80*Math.sin(Math.PI*p)-(bus.at==='hub'?30*(1-p):0)];
      }
      const u=bus.state==='return'?1-p:bus.state==='outbound'?p:bus.at==='hub'?1:0;
      const stagger=Number(bus.id)||0;
      return [x+(380-x)*u+(u===0?(stagger%5-2)*13:0),211+40*Math.sin(Math.PI*u)-30*u];
    };
    $('twin-svg-crowds').innerHTML=dots(f.attraction.queue,128,179,'#a4f2b8')+dots(f.concert.queue,570,179,'#e1ccff')+
      dots(f.rail.queue,347,169,'#ffd486')+dots(f.sheltered||0,78,145,'#bceafd')+
      dots(f.waitingForRain||0,205,140,'#f5deab')+f.buses.map(b=>{
        const [x,y]=pos(b);
        return `<rect x="${x-5}" y="${y-3}" width="10" height="6" rx="2" fill="${b.state==='transfer'?'#fbc88c':'#7bf0db'}" stroke="#152731"/>`;
      }).join('');
    const [,b,c]=queues;
    set($('twin-explain'),t('explain',{time:clockAt(at),a1:n(b[0]),a2:n(c[0]),b1:n(b[1]),b2:n(c[1]),r1:n(b[2]),r2:n(c[2]),all1:n(sum(b)),all2:n(sum(c))}));
  }
  function halt(){
    if(state.raf)cancelAnimationFrame(state.raf);
    state.raf=0;state.playing=false;state.anchor=null;
  }
  function animate(now){
    if(!state.playing || panel.hidden)return;
    if(state.anchor===null)state.anchor=now;
    const elapsed=Math.floor((now-state.anchor)*.125);
    state.time=Math.min(Number(input.max),state.base+elapsed);
    if(state.time>=Number(input.max))halt();
    draw();
    if(state.playing)state.raf=requestAnimationFrame(animate);
  }
  function seek(at){
    halt();state.time=at;draw();
  }
  function choicesAt(){
    const {at,end}=state.runs[1].config.storm;
    state.branch=1;seek(Math.min(end-5,at+Math.round((end-at)/2/5)*5));
  }
  function install(initial=false){
    const [begin,length,count,request]=['twin-storm','twin-length','twin-shift','twin-shifttime'].map(id=>$(id).valueAsNumber);
    const error=$('twin-error');
    if(![begin,length,count,request].every(Number.isInteger)||begin+length>57){
      set(error,t('invalid'));error.hidden=false;return false;
    }
    const storm={at:begin*60,end:(begin+length)*60,intensity:1};
    const shift={at:request*60,count,from:'attraction',to:'concert'};
    state.runs=[CityTwinModel.run({storm:null,react:false}),CityTwinModel.run({storm,react:true}),
      CityTwinModel.run({storm,react:true,shift:count?shift:null})];
    state.peak=peakTime(state.runs[1]);
    input.max=Math.max(...state.runs.map(run=>run.duration));
    error.hidden=true;if(initial)choicesAt();else seek(state.peak);return true;
  }
  function open(keepURL=false){
    if(commandBusy)return;
    setPlaying(false);
    if(!keepURL && location.protocol!=='file:'){
      state.previousURL=location.href;const url=new URL(location.href);
      url.searchParams.set('demo','districts');url.hash='';history.replaceState(null,'',url);
    }
    $('city-sandbox').hidden=true;panel.hidden=false;
    if(!state.runs)install(true);
    else draw();
    $('twin-title').focus({preventScroll:true});window.scrollTo(0,0);
  }
  $('twin-open').addEventListener('click',()=>open());
  $('twin-back').addEventListener('click',()=>{
    halt();panel.hidden=true;$('city-sandbox').hidden=false;
    if(location.protocol!=='file:'){
      const url=new URL(state.previousURL??location.href);
      if(url.searchParams.get('demo')==='districts')url.searchParams.delete('demo');
      history.replaceState(null,'',url);
    }
    const menu=$('more-demos');
    (menu.open?$('twin-open'):menu.querySelector('summary')).focus();
  });
  $('twin-plan').addEventListener('submit',event=>{event.preventDefault();install();});
  for(const btn of panel.querySelectorAll('[data-twin-branch]'))btn.addEventListener('click',()=>{state.branch=Number(btn.dataset.twinBranch);draw();});
  $('twin-rain-jump').addEventListener('click',choicesAt);
  $('twin-peak').addEventListener('click',()=>seek(state.peak));
  $('twin-restart').addEventListener('click',()=>seek(0));
  $('twin-play').addEventListener('click',()=>{
    if(state.playing){halt();draw();return;}
    if(state.time>=Number(input.max))state.time=0;
    state.base=state.time;state.playing=true;state.raf=requestAnimationFrame(animate);draw();
  });
  input.addEventListener('input',()=>seek(Number(input.value)));
  $('language').addEventListener('change',translate);
  translate();
  if(!snapshot && new URLSearchParams(location.search).get('demo')==='districts')open(true);
})();

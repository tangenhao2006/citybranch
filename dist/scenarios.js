'use strict';

// Hypothetical crowd-flow templates, not measured event or transit data.
// The simulation supplies a seeded RNG and still computes actual local routes.
const CityScenarios = (() => {
  const at=(hours,minutes)=>(hours*60+minutes)*60;
  const profiles=Object.freeze({
    festival: {minutes:22,people:600,start:at(22,0),rain:true,metro:false,fleet:[3,1,1],rail:.26,
      beats:[[0,.18,.24,[.55,.30,.15]],[.18,.53,.38,[.48,.33,.19]],[.53,.82,.26,[.39,.33,.28]],[.82,1,.12,[.38,.29,.33]]]},
    concert: {minutes:16,people:900,start:at(22,30),rain:false,metro:true,fleet:[4,3,2],rail:.35,
      beats:[[0,.16,.53,[.63,.22,.15]],[.16,.43,.27,[.55,.23,.22]],[.43,.74,.14,[.43,.29,.28]],[.74,1,.06,[.38,.31,.31]]]},
    gala: {minutes:35,people:360,start:at(21,30),rain:false,metro:true,fleet:[2,2,1],rail:.19,
      beats:[[0,.24,.13,[.35,.38,.27]],[.24,.51,.29,[.35,.36,.29]],[.51,.79,.34,[.32,.34,.34]],[.79,1,.24,[.27,.34,.39]]]},
    sports: {minutes:12,people:1400,start:at(21,45),rain:false,metro:true,fleet:[5,3,3],rail:.42,
      beats:[[0,.12,.23,[.43,.14,.43]],[.12,.39,.50,[.44,.16,.40]],[.39,.68,.20,[.45,.21,.34]],[.68,1,.07,[.38,.28,.34]]]},
    other: {minutes:25,people:500,start:at(19,0),rain:false,metro:true,fleet:[3,2,2],rail:.25,
      beats:[[0,.25,.24,[.39,.33,.28]],[.25,.5,.28,[.36,.33,.31]],[.5,.75,.26,[.33,.34,.33]],[.75,1,.22,[.32,.31,.37]]]},
    commute: {minutes:45,people:1500,start:at(17,30),rain:false,metro:false,fleet:[5,4,4],rail:.59},
    attraction: {minutes:38,people:620,start:at(16,0),rain:false,metro:true,fleet:[2,2,2],rail:.32,
      dwellMinutes:27,closingMinutes:60,entryRate:35}
  });

  function has(id){return typeof id==='string' && Object.hasOwn(profiles,id);}
  function valid(config) {
    if(!config || typeof config!=='object') return false;
    const {profile,arrivalMinutes}=config;
    const properties=[['dwellMinutes',5,90],['closingMinutes',10,110],['entryRate',1,250]];
    return (profile===undefined || has(profile)) &&
      (arrivalMinutes===undefined || (Number.isInteger(arrivalMinutes)&&arrivalMinutes>=5&&arrivalMinutes<=90)) &&
      properties.every(([key,min,max])=>config[key]===undefined ||
        (profile==='attraction'&&Number.isInteger(config[key])&&config[key]>=min&&config[key]<=max));
  }
  function inputs(id){
    if(!has(id)) return null;
    const {minutes,people,start,rain,metro,fleet}=profiles[id];
    const out={profile:id,arrivalMinutes:minutes,people,start,rain,metro,fleet:[...fleet]};
    if(id==='attraction'){
      for(const key of ['dwellMinutes','closingMinutes','entryRate'])out[key]=profiles[id][key];
    }
    return out;
  }
  function pick(weights,u){
    for(let i=0;i<weights.length-1;i++){u-=weights[i];if(u<0)return i;}
    return weights.length-1;
  }
  function commuteSeconds(seconds,draw){
    const backlog=draw();
    const within=draw();
    if(backlog<.10) return Math.floor(within*Math.min(40,seconds));
    // Regular train/street inflow over consecutive five-minute blocks.
    // Per-block density is a little higher near the center of the rush;
    // a short final block receives proportionate weight, not a full wave.
    const blocks=[];
    let total=0;
    for(let start=0;start<seconds;start+=300){
      const length=Math.min(300,seconds-start);
      const t=(start+length*.5)/seconds;
      const weight=length*(.86+.31*(1-Math.abs(2*t-1))-.12*t);
      blocks.push({start,length,weight});
      total+=weight;
    }
    let tail=(backlog-.10)/.90*total;
    let block=blocks.at(-1);
    for(const candidate of blocks){
      if(tail<candidate.weight){block=candidate;break;}
      tail-=candidate.weight;
    }
    // Denser immediately after each feeder wave, but arrivals continue
    // through every minute, rather than snapping people to five-minute marks.
    const phase=within<.47 ? within/.47*.30 : .30+(within-.47)/.53*.70;
    return Math.floor(block.start+phase*block.length);
  }
  function sample(id,minutes,random){
    const p=has(id)?profiles[id]:profiles.other;
    const seconds=(Number.isInteger(minutes)&&minutes>=5&&minutes<=90?minutes:p.minutes)*60;
    if(id==='commute'){
      const start=commuteSeconds(seconds,random);
      const origin=start<40?[.60,.24,.16]:start<seconds*.53?[.48,.32,.20]:[.42,.32,.26];
      return {start,exit:pick(origin,random()),railShare:p.rail};
    }
    const beats=p.beats || profiles.other.beats;
    const [from,to,,origin]=beats[pick(beats.map(beat=>beat[2]),random())];
    const start=Math.floor(seconds*(from+(to-from)*random()));
    return {start,exit:pick(origin,random()),railShare:p.rail};
  }

  const kinds={
    attraction:/(?:景[点點]|景[区區]|[参參][观觀](?:景[点點]|博物[馆館]|美[术術][馆館]|[动動]物[园園]|公[园園]|水族[馆館])|博物[馆館]|美[术術][馆館]|[动動]物[园園]|游[乐樂][园園]|水族[馆館])|\b(?:tourist attraction|museum visit|visitors? (?:to|at) (?:the )?(?:museum|zoo|aquarium)|aquarium|theme park|zoo|attraction touristique|visite du musée|parque temático|museo turístico|atracción turística)\b|музей|туристическ\p{L}+\s+достопримечательност|متحف|حديقة\s+الحيوانات/iu,
    festival:/(?:音乐节|音樂節|艺术节|藝術節|文化节|文化節)|\b(?:music\s+festival|festival|festivales)\b|фестивал[ьяюеий]|مهرجان/iu,
    concert:/(?:演唱会|演唱會|音乐会|音樂會|演奏会|演奏會)|\b(?:concerts?|concertos?|conciertos?|recital)\b|концерт|حفلة\s+موسيقية|حفل\s+غنائي/iu,
    gala:/(?:晚会|晚會|晚间演出|晚間演出|晚宴|慈善晚会|慈善晚會|颁奖典礼|頒獎典禮|庆典|慶典|庆功宴|慶功宴|酒会|酒會)|\b(?:gala|banquets?|award\s+(?:ceremony|show)|evening\s+show|formal\s+dinner|banquete|cena\s+formal|soirée\s+de\s+gala)\b|гала|банкет|حفل\s+(?:عشاء|رسمي|خيري)/iu,
    sports:/(?:体育赛事|體育賽事|体育比赛|體育比賽|球赛|球賽|足球比赛|足球比賽|篮球比赛|籃球比賽|赛事散场|賽事散場)|\b(?:(?:sports?|football|soccer|basketball|baseball|hockey)\s+(?:match|game|event)|match\s+de\s+(?:football|basket)|partido\s+de\s+(?:fútbol|baloncesto)|sporting\s+event)\b|(?:футбольный|спортивн\p{L}+)\s+матч|матч\s+по\s+футболу|مباراة|حدث\s+رياضي/iu,
    other:/(?:其他活动|其他活動|展会|展會|博览会|博覽會|展览|展覽|会议散场|會議散場)|\b(?:other\s+event|exhibition|trade\s+show|conference|exposición|conferencia|salon\s+professionnel)\b|презентаци|выставк|مؤتمر|معرض/iu
  };
  const commute=/(?:通勤|上下班|[早晚]\s*高峰|上班高峰|下班高峰)|\b(?:rush[\s-]+hours?|commut(?:e|es|ing|ers?)|heures?\s+de\s+pointe|horas?\s+punta|horas?\s+pico)\b|час[а-яё]*\s+пик[а-яё]*|ساعة\s+الذروة|ذروة\s+التنقل/iu;
  const outage=/(?:停运|停運|中断|中斷|故障|关闭|關閉|延误|延誤)|\b(?:outage|breakdown|disruption|closed|closure|suspended|stoppage|delay(?:ed|s)?|interruption|fermé(?:e)?|ferm[ée]ture|cerrad[oa]|cierre|suspensión|retraso)\b|закрыт|останов|перебо|задерж|توقف|تعطل|إغلاق|تأخير/iu;
  function detect(text){
    const s=String(text).normalize('NFKC');
    const event=['festival','concert','gala','sports','attraction'].find(id=>kinds[id].test(s));
    if(commute.test(s) && (!event || outage.test(s))) return 'commute';
    if(event) return event;
    // Exhibition GO / Exhibition Place is a proper name, not an expo.
    return kinds.other.test(s.replace(/\bExhibition\s+(?:GO|Place)\b/giu,''))?'other':null;
  }

  return {profiles,valid,inputs,sample,detect};
})();
if(typeof module!=='undefined') module.exports=CityScenarios;

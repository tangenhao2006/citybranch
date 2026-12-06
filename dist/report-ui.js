'use strict';

// Export the current A/B/C comparison as a printable report (save as PDF) or a CSV file.
// Runs after app.js and reads its state (baseline, variant, fork, config, venue, msg …).
(() => {
  const runs=()=>activeRuns();
  const finishSeconds=run=>run.lastBoard ?? (run.remaining?null:0);
  const finishText=run=>run.lastBoard===null?msg(run.remaining?'incomplete':'noPassengers'):clock(run.config.start+run.lastBoard);
  const firstClear=run=>{
    const candidates=run.cleared.map((t,i)=>({t,i})).filter(x=>x.t!==null).sort((a,b)=>a.t-b.t);
    if(!candidates.length)return msg('noClear');
    return joinNames(candidates.filter(x=>x.t===candidates[0].t).map(x=>msg(CityEngine.stations[x.i].id)));
  };
  const railText=c=>c.railReopensAt!==undefined?msg('profileRailAt',{rail:context(venue).rail,time:clock(c.start+c.railReopensAt)}):msg(c.metro?'metroOpen':'metroClosed');
  const stops=()=>CityEngine.stations.map(station=>msg(station.id));
  const plain=text=>String(text).replace(/[⁦-⁩‎‏]/gu,'');

  function recommendation(){
    const list=runs();
    const pick=CityReport.recommend(list.map(([run])=>({remaining:run.remaining,finish:finishSeconds(run)})));
    const plan=side(list[pick.index][1]);
    if(list.length<2)return null;
    if(!pick.better)return msg('reportKeepA');
    return pick.margin>0?msg('reportRecommendMargin',{plan,time:duration(pick.margin)}):msg('reportRecommend',{plan});
  }

  // Rows shared by the report and the CSV: [label, A, B, C], with display text.
  function resultRows(raw){
    const list=runs();
    const profile=baseline.config.profile==='commute'?'profileLast':'last';
    const rows=[
      [msg(profile),...list.map(([run])=>finishText(run))],
      [msg('first'),...list.map(([run])=>firstClear(run))],
      [msg('peak'),...list.map(([run])=>raw?run.peakTotal:countLabel(run.peakTotal))],
      [msg('transported'),...list.map(([run])=>raw?run.shuttleDemand-run.remaining:numbers.format(run.shuttleDemand-run.remaining))]
    ];
    if(list.some(([run])=>run.remaining))rows.push([msg('incomplete'),...list.map(([run])=>raw?run.remaining:countLabel(run.remaining))]);
    if(baseline.config.profile==='commute'||list.some(([run])=>run.config.railReopensAt!==undefined))
      rows.push([msg('profileRailRiders'),...list.map(([run])=>raw?run.metroTotal:numbers.format(run.metroTotal))]);
    return rows;
  }
  function settingRows(raw){
    const list=runs();
    return [
      [msg('attendees'),...list.map(([run])=>raw?run.config.people:numbers.format(run.config.people))],
      [msg('reportStart'),...list.map(([run])=>clock(run.config.start))],
      [msg('reportWeather'),...list.map(([run])=>weatherLabel(CityRain.initial(run.config)))],
      [msg('reportRail'),...list.map(([run])=>railText(run.config))],
      [msg('reportFleet')+' ('+stops().join(' / ')+')',...list.map(([run])=>run.config.fleet.join(' / '))],
      [msg('reportSeats'),...list.map(([run])=>raw?run.config.capacity:numbers.format(run.config.capacity))]
    ];
  }
  const header=()=>runs().map(([,index])=>side(index)+' · '+msg(index===2?'branchFrom':index?'adjusted':'original',{source:forkFrom}));
  const venueLine=()=>CityVenues.name(city,language)+' · '+context(venue).site;
  const generated=()=>new Intl.DateTimeFormat(language,{dateStyle:'long',timeStyle:'short'}).format(new Date());

  function maps(){
    render();  // Draw now so WebGL maps still hold the frame when they are copied.
    const names=header();
    return cards.map((card,i)=>({src:CityReport.snapshot(card.element.querySelector('canvas')),caption:plain(names[i]??'')}))
      .filter(image=>image.src);
  }

  function build(){
    const story=resultSummary();
    const images=maps();
    const sources=[msg('footer')];
    if(venue.source)sources.unshift({text:msg('citySource')+' · '+venue.source,href:venue.source});
    sources.push(msg('reportModel'));
    return CityReport.html({
      lang:document.documentElement.lang,dir:document.documentElement.dir,
      title:msg('reportTitle'),venue:plain(venueLine()),generated:msg('reportGenerated',{time:generated()}),
      printLabel:msg('reportPrint'),
      conclusion:{kicker:msg('reportConclusion'),headline:plain(recommendation()??story.summary),
        lines:[story.summary,story.detail,story.times&&msg(baseline.config.profile==='commute'?'profileLast':'last')+': '+story.times,
          fork&&side(2)+' · '+finishText(fork)].filter(Boolean).map(plain)},
      sections:[
        {title:msg('reportResults'),table:{head:[msg('reportMetric'),...header()],rows:resultRows(false).map(row=>row.map(plain))}},
        {title:msg('reportParams'),table:{head:[msg('reportSetting'),...header()],rows:settingRows(false).map(row=>row.map(plain))}},
        images.length?{title:msg('reportMaps',{time:clock(config.start+Math.floor(time))}),images}:null,
        {title:msg('reportSources'),items:sources.map(item=>typeof item==='string'?plain(item):item)}
      ].filter(Boolean),
      footer:msg('reportApp')
    });
  }

  function csvText(){
    const head=[msg('reportMetric'),...header()];
    return CityReport.csv([
      [msg('reportTitle')],[plain(venueLine())],[msg('reportGenerated',{time:generated()})],
      [msg('reportConclusion'),plain(recommendation()??resultSummary().summary)],[],
      [msg('reportResults')],head,...resultRows(true),[],
      [msg('reportParams')],[msg('reportSetting'),...head.slice(1)],...settingRows(true),[],
      [msg('reportSources'),venue.source||''],[msg('reportModel')]
    ].map(row=>row.map(cell=>typeof cell==='string'?plain(cell):cell)));
  }

  const name=()=>CityReport.fileName('citybranch-report',[city]);
  function status(key){
    const line=$('report-status');
    line.hidden=false;line.textContent=msg(key);
  }
  $('report-export').addEventListener('click',()=>{
    status(CityReport.open(build(),name())?'reportOpened':'reportBlocked');
  });
  $('report-csv').addEventListener('click',()=>{
    CityReport.download(csvText(),name()+'.csv','text/csv;charset=utf-8');
    status('reportCsvDone');
  });
  // Hide the old message once the comparison or language changes.
  for(const id of ['scenario-form','intervention-form','language','city'])
    $(id)?.addEventListener(id==='language'||id==='city'?'change':'submit',()=>{$('report-status').hidden=true;});
})();

'use strict';

// Future events export: a printable report (save as PDF) and a CSV of the current comparison.
// future-toronto-ui.js creates one and passes its helpers and a state() reader for the current result, city and site.
const CityFutureReport={
  create({$id,t,n,time,locale,departureClock,letters,state}){
    let current,cityId,site;
    const sync=()=>({current,cityId,site}=state());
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
      add('future-traffic-title','future-traffic-state','future-traffic-link');
      for(const line of $id('future-traffic').children)items.push(plain(line.textContent.trim()));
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
    // The attendee page's QR code and link (future-toronto-ui.js showAttendee), for signs and tickets.
    function attendeeSection(){
      const box=$id('future-attendee'),qr=$id('future-attendee-qr')?.getAttribute('src')||'';
      if(!box||box.hidden||!qr.startsWith('data:image/png;base64,'))return null;
      return {title:t('attendeeTitle'),images:[{src:qr,caption:$id('future-attendee-link').href}]};
    }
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
          attendeeSection(),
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
    return {
      page(){sync();return reportPage();},
      csv(){sync();return reportCsv();},
      name(){sync();return reportName();},
      status:reportStatus
    };
  }
};

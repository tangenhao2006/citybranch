const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const D=require('../dist/data-source.js');
const I=require('../dist/i18n.js');

const html=fs.readFileSync(path.join(__dirname,'../dist/index.html'),'utf8');
const NOW=Date.parse('2026-12-06T02:00:00Z');
const pages={protocol:'https:',hostname:'tangenhao2006.github.io',href:'https://tangenhao2006.github.io/citybranch/dist/'};
const render={protocol:'https:',hostname:'citybranch.onrender.com',href:'https://citybranch.onrender.com/'};

function server(routes){
  const calls=[];
  const fetch=async url=>{
    calls.push(url);
    const value=routes[url];
    if(value===undefined)return {ok:false,status:404,headers:{get:()=>'text/html'}};
    if(value instanceof Error)throw value;
    if(typeof value==='number')return {ok:false,status:value,headers:{get:()=>'application/json'}};
    return {ok:true,status:200,headers:{get:()=>'application/json; charset=utf-8'},json:async()=>value};
  };
  return {fetch,calls};
}
const file='https://tangenhao2006.github.io/citybranch/dist/'+D.windowPath('toronto','2026-12-07',1320);
const api='https://citybranch.onrender.com/api/future/window?city=toronto&date=2026-12-07&start=1320';
const request={file:D.windowPath('toronto','2026-12-07',1320),api:'future/window?city=toronto&date=2026-12-07&start=1320'};
const env=(s,location=pages)=>({fetch:s.fetch,location,base:location.href,now:NOW});

test('a fresh static file is used without waking the server',async()=>{
  const saved={rail:{status:'ok'},generated:'2026-12-06T01:37:00+00:00'};
  const s=server({[file]:saved});
  assert.deepEqual(await D.load(request,env(s)),saved);
  assert.deepEqual(s.calls,[file]);
});

test('a missing or old file asks the server; if it does not answer, the old file is kept',async()=>{
  const live={rail:{status:'ok'},fresh:true};
  let s=server({[api]:live});
  assert.deepEqual(await D.load(request,env(s)),live);
  assert.deepEqual(s.calls,[file,api],'Pages asks Render, not its own origin');

  const old={rail:{status:'ok'},generated:'2026-12-05T20:00:00+00:00'};
  s=server({[file]:old,[api]:live});
  assert.deepEqual(await D.load(request,env(s)),live);
  s=server({[file]:old,[api]:new Error('asleep')});
  assert.deepEqual(await D.load(request,env(s)),old);
  s=server({});
  assert.equal(await D.load(request,env(s)),null);
});

test('a window across a clock change works from the file and from the server',async()=>{
  let s=server({[file]:{clockChange:true,generated:'2026-12-06T01:37:00+00:00'}});
  assert.equal((await D.load(request,env(s))).clockChange,true);
  s=server({[api]:400});
  assert.deepEqual(await D.load(request,env(s)),{clockChange:true});
});

test('on Render and locally the API stays on the same origin; a file:// page reads nothing',async()=>{
  assert.equal(D.apiURL('toronto/events',render.href,render),'https://citybranch.onrender.com/api/toronto/events');
  assert.equal(D.apiURL('toronto/events','http://127.0.0.1:8765/',{hostname:'127.0.0.1'}),'http://127.0.0.1:8765/api/toronto/events');
  assert.equal(D.apiURL('toronto/events',pages.href,pages),'https://citybranch.onrender.com/api/toronto/events');
  const s=server({});
  assert.equal(await D.load(request,env(s,{protocol:'file:',hostname:'',href:'file:///CityBranch.html'})),null);
  assert.deepEqual(s.calls,[]);
});

test('freshness: under three hours old, and not from the future',()=>{
  assert.ok(D.fresh({generated:'2026-12-06T00:00:01Z'},NOW));
  assert.ok(!D.fresh({generated:'2026-12-05T22:59:00Z'},NOW));
  assert.ok(!D.fresh({generated:'2026-12-06T03:00:00Z'},NOW));
  assert.ok(!D.fresh({},NOW));
});

const eager=[...html.matchAll(/<script defer src="\.\/([\w.-]+\.js)/g)].map(m=>m[1]);
const lazy=[...html.matchAll(/<script data-lazy="([\w ]+)" data-src="\.\/([\w.-]+\.js)/g)].map(m=>({groups:m[1].split(' '),file:m[2]}));

test('the first screen does not download the Future events or historical replay data',()=>{
  for(const file of ['future-map-data.js','toronto-streets.js','weather-data.js','toronto-ride-data.js','future-words.js',
    'future-toronto-ui.js','history-ui.js','data-source.js'])
    assert.ok(!eager.includes(file),file+' is not loaded up front');
  assert.ok(eager.includes('lazy.js'));
  const group=name=>lazy.filter(entry=>entry.groups.includes(name)).map(entry=>entry.file);
  assert.deepEqual(group('futureMaps'),['future-map-data.js','future-map-more.js','trip-route.js','trip-venues-world.js','trip-venues-china.js','trip-venues-more.js','trip-venues.js'],
    'other districts and their nearby stations load only when chosen');
  for(const file of ['weather-data.js','future-venues.js','data-source.js','future-toronto-ui.js'])assert.ok(group('future').includes(file),file);
  assert.equal(group('future').at(-1),'future-toronto-ui.js','the panel script runs after its data');
  assert.deepEqual(group('history'),['weather-data.js','history-transit.js','history.js','history-ui.js']);
});

test('the launch buttons are labelled before their panel loads, in every language',()=>{
  assert.match(html,/id="future-open"[^>]*data-copy="futureLaunch"/);
  assert.match(html,/id="history-open"[^>]*data-copy="historyLaunch"/);
  for(const language of Object.keys(I.names))for(const key of ['futureLaunch','historyLaunch'])
    assert.ok(I.locales[language][key],language+' '+key);
});

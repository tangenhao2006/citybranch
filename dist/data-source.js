'use strict';

// Where Future events reads its data. GitHub Actions writes the venue windows as static
// JSON next to the page (dist/data, see scripts/build_static_data.py), so the page reads
// those first and only asks the Render server, which can take a minute to wake up, when a
// file is missing or more than three hours old. If the server does not answer either, an
// old static file is still better than nothing.
const CityDataSource=(()=>{
  const RENDER='https://citybranch.onrender.com/';
  const MAX_AGE=3*3600*1000;

  const windowPath=(city,date,start)=>'data/windows/'+city+'/'+date+'/'+start+'.json';
  const eventsPath='data/toronto-events.json';

  // GitHub Pages has no server, so its pages ask Render; elsewhere (Render, a local
  // server.py) the API is on the same origin as the page.
  function apiURL(path,base,location){
    if(/\.github\.io$/i.test(location.hostname))return new URL('api/'+path,RENDER).href;
    return new URL('../api/'+path,base).href;
  }

  function fresh(value,now=Date.now()){
    const made=Date.parse(value?.generated);
    return Number.isFinite(made)&&now-made<MAX_AGE&&made-now<5*60*1000;
  }

  async function json(fetcher,url,ms){
    try{
      const response=await fetcher(url,{signal:AbortSignal.timeout(ms),headers:{Accept:'application/json'}});
      if(response.status===400)return {clockChange:true};
      if(response.ok&&response.headers.get('Content-Type')?.includes('application/json'))return await response.json();
    }catch{/* Missing file, offline or a sleeping server: the caller falls back. */}
    return null;
  }

  // load({file, api, timeout}) → the static file when fresh, else the API answer, else the
  // stale file, else null. A 400 from the API means the window crosses a clock change.
  async function load({file,api,timeout=30000},env={}){
    const location=env.location||globalThis.location;
    const base=env.base||globalThis.document?.baseURI||location.href;
    const fetcher=env.fetch||globalThis.fetch;
    if(location.protocol==='file:')return null;
    let saved=null;
    if(file){
      saved=await json(fetcher,new URL(file,base).href,8000);
      if(saved?.clockChange&&!('generated' in saved))saved=null; // a 400 from a static host is not data
      if(saved&&fresh(saved,env.now))return saved;
    }
    const live=api?await json(fetcher,apiURL(api,base,location),timeout):null;
    return live||saved;
  }

  return {load,windowPath,eventsPath,apiURL,fresh,MAX_AGE};
})();
if(typeof module!=='undefined')module.exports=CityDataSource;

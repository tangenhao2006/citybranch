'use strict';

// Load the large panels only when someone opens them. index.html lists their scripts as
// script tags with data-lazy="group" and data-src (not src), which the browser does not run.
// CityLazy.load(group) adds them in order. The offline build (scripts/build_offline.py)
// inlines those scripts like any other, so there every group is ready from the start.
const CityLazy=(()=>{
  const added=new Map(); // src → promise
  const groups=()=>{
    const result={};
    for(const tag of document.querySelectorAll('script[data-lazy][data-src]'))
      for(const group of tag.dataset.lazy.split(/\s+/))(result[group]??=[]).push(tag.dataset.src);
    return result;
  };
  const pending=group=>(groups()[group]||[]).filter(src=>!added.has(src)||added.get(src).state!=='done');

  function add(src){
    if(added.has(src))return added.get(src).promise;
    const entry={state:'loading'};
    entry.promise=new Promise((resolve,reject)=>{
      const script=document.createElement('script');
      script.src=src;
      script.async=false; // run in the order added, like the deferred scripts
      script.onload=()=>{entry.state='done';resolve();};
      script.onerror=()=>{added.delete(src);script.remove();reject(new Error('Could not load '+src));};
      document.body.append(script);
    });
    added.set(src,entry);
    return entry.promise;
  }

  const ready=group=>pending(group).length===0;
  const load=group=>Promise.all((groups()[group]||[]).map(add));

  // A launch button whose panel script is not loaded yet: load it, then click again so the
  // panel's own handler (added by that script) opens it.
  function launcher(id,group){
    const button=document.getElementById(id);
    if(!button)return;
    button.addEventListener('click',async event=>{
      if(ready(group))return;
      event.stopImmediatePropagation();
      if(button.getAttribute('aria-busy')==='true')return;
      button.setAttribute('aria-busy','true');
      try{
        await load(group);
        button.removeAttribute('aria-busy');
        button.click();
      }catch(error){
        button.removeAttribute('aria-busy');
        console.warn(error);
      }
    });
  }

  return {load,ready,launcher};
})();

CityLazy.launcher('future-open','future');
CityLazy.launcher('history-open','history');
// A shared historical-replay link opens that panel on arrival.
if(new URLSearchParams(location.search).get('demo')==='history'&&!CityLazy.ready('history'))CityLazy.load('history').catch(console.warn);

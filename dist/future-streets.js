'use strict';

const CityFutureStreets=(()=>{
  const pickup=[-79.4191,43.6324], go=[-79.418927,43.635549], field=[-79.4186,43.6332];
  const exits=[[-79.42664,43.63707],[-79.41085,43.63929]];
  const driveable=new Set(['Major Arterial','Minor Arterial','Collector','Local','Access Road','Laneway']);
  const metres=(a,b)=>Math.hypot((a[0]-b[0])*80500,(a[1]-b[1])*111000);
  const roadName=name=>String(name||'').toLowerCase().replace(/[^a-z0-9 ]/g,'').trim();
  const key=point=>point.map(value=>value.toFixed(6)).join(',');
  const length=path=>path.slice(1).reduce((sum,point,i)=>sum+metres(point,path[i]),0);

  function offSegment(point,from,to){
    const x=(to[0]-from[0])*80500,y=(to[1]-from[1])*111000;
    const dx=(point[0]-from[0])*80500,dy=(point[1]-from[1])*111000;
    const along=Math.min(1,Math.max(0,(x*dx+y*dy)/(x*x+y*y||1)));
    return Math.hypot(dx-x*along,dy-y*along);
  }

  function graph(data,restrictions){
    const speeds=new Map(data.speed.map(sample=>[sample.id,sample]));
    const nodes=new Map();
    const register=point=>{
      const id=key(point);
      if(!nodes.has(id))nodes.set(id,{id,point,links:[]});
      return nodes.get(id);
    };
    for(const [id,name,kind,oneWay,path] of data.roads){
      if(!driveable.has(kind)||path.length<2)continue;
      const from=register(path[0]),to=register(path.at(-1));
      const normalized=roadName(name);
      const relevant=restrictions.filter(item=>roadName(item.name)===normalized&&item.points.some(point=>
        path.slice(1).some((end,i)=>offSegment(point,path[i],end)<35)));
      const sample=speeds.get(id);
      const km=length(path)/1000;
      const baselineSpeed=sample?.speed>0?sample.speed:25;
      const background=sample?.volume==null?1:1+Math.min(.45,sample.volume/50000);
      const minutes=km*60/baselineSpeed*background*(relevant.length?1.5:1)+.07;
      const blocked=relevant.some(item=>item.closed);
      if(blocked)continue;
      if(oneWay!=='Against-Digitization')from.links.push({to:to.id,minutes,path,id});
      if(oneWay!=='Follow-Digitization')to.links.push({to:from.id,minutes,path:path.slice().reverse(),id});
    }
    return {nodes,speeds};
  }

  function nearest(nodes,point){
    return [...nodes.values()].reduce((best,node)=>!best||metres(node.point,point)<metres(best.point,point)?node:best,null)?.id;
  }

  function shortest(nodes,origin,destination){
    const costs=new Map([[origin,0]]), previous=new Map(), pending=new Set([origin]);
    while(pending.size){
      const current=[...pending].reduce((best,id)=>costs.get(id)<costs.get(best)?id:best);
      pending.delete(current);
      if(current===destination){
        const edges=[];
        let step=current;
        while(previous.has(step)){
          const entry=previous.get(step);
          edges.unshift(entry.edge);
          step=entry.from;
        }
        return {minutes:costs.get(current),path:edges.flatMap(edge=>edge.path),ids:edges.map(edge=>edge.id)};
      }
      for(const edge of nodes.get(current).links){
        const time=costs.get(current)+edge.minutes;
        if(time<(costs.get(edge.to)??Infinity)){
          costs.set(edge.to,time);
          previous.set(edge.to,{from:current,edge});
          pending.add(edge.to);
        }
      }
    }
    return null;
  }

  function plan(data,roads){
    const {nodes,speeds}=graph(data,roads?.items||[]);
    const from=nearest(nodes,pickup);
    if(!from)return {status:'unavailable'};
    const choices=[];
    for(const exit of exits){
      const to=nearest(nodes,exit);
      const outbound=shortest(nodes,from,to),back=shortest(nodes,to,from);
      if(outbound&&back)choices.push({outbound,back,exit});
    }
    if(!choices.length)return {status:'blocked'};
    choices.sort((a,b)=>a.outbound.minutes+a.back.minutes-b.outbound.minutes-b.back.minutes);
    const {outbound,back,exit}=choices[0];
    const samples=[...new Set([...outbound.ids,...back.ids])].map(id=>speeds.get(id)).filter(Boolean);
    const counts=data.counts.filter(sample=>metres(sample.at,field)<900&&sample.hours>0)
      .sort((a,b)=>metres(a.at,field)-metres(b.at,field)).slice(0,3);
    const crossing=counts.length?counts.reduce((sum,sample)=>sum+Math.min(.6,
      (sample.pedestrians+sample.vehicles*.2)/sample.hours/2000),0)/counts.length:0;
    return {status:'ok',outbound:outbound.minutes+2,return:back.minutes+2,
      outgoing:outbound.path,incoming:back.path,exit,samples,counts,crossing};
  }
  return {plan,pickup,go,field};
})();
if(typeof module!=='undefined')module.exports=CityFutureStreets;

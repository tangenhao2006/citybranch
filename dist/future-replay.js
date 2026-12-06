'use strict';

const CityFutureReplay=(()=>{
  const planColors=['#f2fb94','#71e1c5','#9bbcff'];
  const goColor='#a9bcff', shuttleColor='#71e1c5', carColor='#ffc38d';
  const project=([lon,lat])=>[(lon+79.430)/.026*840,(43.643-lat)/.016*510];

  function preparePath(project,points=[]){
    let distance=0;
    return points.map((point,index)=>{
      const xy=project(point);
      if(index){
        const previous=project(points[index-1]);
        distance+=Math.hypot(xy[0]-previous[0],xy[1]-previous[1]);
      }
      return {xy,distance};
    });
  }

  function position(path,fraction){
    const distance=fraction*path.at(-1).distance;
    const index=path.findIndex(point=>point.distance>distance);
    if(index<1)return path.at(-1).xy;
    const start=path[index-1],end=path[index];
    const step=(distance-start.distance)/(end.distance-start.distance);
    return start.xy.map((value,i)=>value+(end.xy[i]-value)*step);
  }

  function prepareCanvas(canvas,width,height){
    const ratio=Math.min(window.devicePixelRatio||1,2);
    const pixels=[Math.round(width*ratio),Math.round(height*ratio)];
    if(canvas.width!==pixels[0])canvas.width=pixels[0];
    if(canvas.height!==pixels[1])canvas.height=pixels[1];
    const ctx=canvas.getContext('2d');
    ctx.setTransform(pixels[0]/width,0,0,pixels[1]/height,0,0);
    ctx.clearRect(0,0,width,height);
    return ctx;
  }

  function create({t,n,clock}){
    const get=name=>document.getElementById('future-'+name);
    const [slider,chart,map,figure,caseSelect,mapPlan,play,previous,next,events]=[
      'replay-time','chart','map-motion','map-figure','replay-case','replay-map-plan',
      'replay-play','replay-previous','replay-next','replay-events'
    ].map(get);
    const rows=[...get('replay-queues').rows];
    const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
    let model=null,layout=null,path=[],moments=[],minute=0,playhead=0,animation=0;
    let lastTick=0,lastDraw=0;
    const active=()=>model.results[Number(caseSelect.value)];
    const horizon=()=>model.cases[0].horizon;
    const box=width=>({left:width<370?43:52,right:width-15,top:12});
    const labelTime=offset=>clock(model.cases[0].date,model.cases[0].start+offset);

    function collectEvents(){
      const runs=active();
      moments=runs[0].frames.flatMap((frame,index)=>{
        const shuttle=runs.some(run=>run.frames[index].leftShuttle>0);
        const cars=runs.some(run=>run.frames[index].leftCar+run.frames[index].leftRide>0);
        const go=runs.some(run=>run.frames[index].trains>0);
        return go||shuttle||cars?[{minute:index,go,shuttle,cars}]:[];
      });
    }

    function updateButton(){
      play.textContent=t(animation?'pauseReplay':minute===model?.cases[0].horizon?'restartReplay':'playReplay');
    }

    function pause(){
      if(animation)cancelAnimationFrame(animation);
      animation=0;
      playhead=minute;
      updateButton();
      drawMap();
    }

    function showMinute(){
      const when=labelTime(minute);
      get('replay-clock').textContent=when;
      slider.value=minute;
      slider.setAttribute('aria-valuetext',when+' · +'+n(minute)+' '+t('minute'));
      const descriptions=[];
      for(const [index,run] of active().entries()){
        const frame=run.frames[minute];
        const counts=[frame.waitingGO,frame.waitingShuttle,frame.waitingCar,frame.waitingRide,run.timeline[minute]];
        counts.forEach((count,i)=>{rows[index].cells[i+1].textContent=n(count);});
        const parts=[];
        if(frame.trains)parts.push(t('goEvent')+' '+n(frame.trains)+' · '+t('goBoarded')+' '+n(frame.boardedGO));
        if(frame.leftShuttle)parts.push(t('shuttleEvent')+' +'+n(frame.leftShuttle));
        if(frame.leftCar)parts.push(t('carMode')+' +'+n(frame.leftCar));
        if(frame.leftRide)parts.push(t('rideMode')+' +'+n(frame.leftRide));
        if(parts.length)descriptions.push('ABC'[index]+' · '+parts.join(' / '));
      }
      events.replaceChildren(...descriptions.map(description=>{
        const li=document.createElement('li');
        li.textContent=description;
        return li;
      }));
      get('replay-no-event').hidden=descriptions.length>0;
      previous.disabled=!moments.some(event=>event.minute<minute);
      next.disabled=!moments.some(event=>event.minute>minute);
      drawChart();
    }

    function drawChart(){
      const {width,height}=chart.getBoundingClientRect();
      if(!model||!width||!height)return;
      const ctx=prepareCanvas(chart,width,height);
      const {left,right,top}=box(width), bottom=height-60;
      const people=model.cases[Number(caseSelect.value)].people;
      const scaleX=at=>left+at*(right-left)/horizon();
      const scaleY=count=>bottom-count*(bottom-top)/people;
      ctx.font='11px system-ui';
      ctx.fillStyle='#a4b1c1';
      ctx.strokeStyle='#35475a';
      ctx.textAlign='right';
      const divisions=Math.min(people,width>=360?4:2);
      for(let i=0;i<=divisions;i++){
        const count=Math.round(people*i/divisions),y=scaleY(count);
        ctx.beginPath();ctx.moveTo(left,y);ctx.lineTo(right,y);ctx.stroke();
        ctx.fillText(n(count),left-6,y+4);
      }
      ctx.textAlign='center';
      for(let i=0;i<=4;i++){
        if(width<340&&i%2)continue;
        ctx.fillText(n(Math.round(i*horizon()/4))+'′',scaleX(i*horizon()/4),height-7);
      }
      for(const event of moments){
        const x=scaleX(event.minute);
        if(event.go){ctx.fillStyle=goColor;ctx.fillRect(x-1,bottom+7,2,8);}
        if(event.shuttle){ctx.fillStyle=shuttleColor;ctx.fillRect(x-1,bottom+19,2,4);}
        if(event.cars){ctx.fillStyle=carColor;ctx.fillRect(x-1,bottom+27,2,4);}
      }
      const x=scaleX(minute);
      ctx.strokeStyle='#d7e5f2';ctx.lineWidth=1;
      ctx.beginPath();ctx.moveTo(x,top);ctx.lineTo(x,bottom+32);ctx.stroke();
      for(const [index,run] of active().entries()){
        ctx.strokeStyle=planColors[index];ctx.lineWidth=1.7;
        ctx.setLineDash([[],[7,3],[2,3]][index]);
        ctx.beginPath();
        ctx.moveTo(left,scaleY(run.timeline[0]));
        for(let m=1;m<run.timeline.length;m++){
          ctx.lineTo(scaleX(m),scaleY(run.timeline[m-1]));
          ctx.lineTo(scaleX(m),scaleY(run.timeline[m]));
        }
        ctx.stroke();ctx.setLineDash([]);
        ctx.fillStyle=planColors[index];
        ctx.beginPath();ctx.arc(x,scaleY(run.timeline[minute]),3,0,Math.PI*2);ctx.fill();
      }
    }

    function drawMap(){
      if(!model||map.hidden)return;
      const {width,height}=map.getBoundingClientRect();
      if(!width||!height)return;
      const ctx=prepareCanvas(map,width,height), unit=840/width;
      ctx.scale(width/840,height/510);
      const run=active()[Number(mapPlan.value)],frame=run.frames[minute];
      function ring([x,y],count,color,flash){
        if(!count&&!flash)return;
        ctx.strokeStyle=color;ctx.lineWidth=(flash?3:1.5)*unit;
        ctx.beginPath();ctx.arc(x,y,(7+Math.min(6,Math.sqrt(count)/3))*unit,0,2*Math.PI);ctx.stroke();
      }
      ring(layout.project(layout.railPoint),frame.waitingGO,goColor,frame.trains);
      ring(layout.project(layout.pickup),frame.waitingShuttle,shuttleColor,false);
      if(!path.length)return;
      const at=reducedMotion.matches?minute:playhead;
      ctx.fillStyle=shuttleColor;
      for(const trip of run.shuttleTrips){
        if(trip.start>at)break;
        if(at>=trip.end)continue;
        const [x,y]=position(path,(at-trip.start)/(trip.end-trip.start));
        ctx.beginPath();ctx.arc(x,y,(trip.vehicles>1?5:3.5)*unit,0,2*Math.PI);ctx.fill();
      }
      if(frame.leftShuttle)ring(path.at(-1).xy,frame.leftShuttle,shuttleColor,true);
    }

    function seek(at){
      pause();
      minute=Math.max(0,Math.min(horizon(),Math.round(at)));
      playhead=minute;
      showMinute();
      updateButton();
      drawMap();
    }

    function tick(now){
      playhead=Math.min(horizon(),playhead+Math.min(120,now-lastTick)*Number(get('replay-speed').value)/1000);
      lastTick=now;
      const current=Math.floor(playhead);
      if(current!==minute){
        minute=current;
        showMinute();
      }
      if(now-lastDraw>=32){
        drawMap();
        lastDraw=now;
      }
      if(playhead>=horizon())pause();
      else animation=requestAnimationFrame(tick);
    }

    function translate(){
      updateButton();
      chart.setAttribute('aria-label',t('chart'));
      events.setAttribute('aria-label',t('replayEvents'));
      if(!model)return;
      get('replay-coverage').textContent=['ok','regular','headway','assumed'].includes(model.coverage)?'':t(
        model.coverage==='partial'?'replayPartial':'replayNoGO');
      showMinute();
    }

    play.addEventListener('click',()=>{
      if(!model)return;
      if(animation){pause();return;}
      if(minute===horizon())seek(0);
      lastTick=performance.now();
      animation=requestAnimationFrame(tick);
      updateButton();
    });
    slider.addEventListener('input',()=>seek(Number(slider.value)));
    chart.addEventListener('click',event=>{
      const bounds=chart.getBoundingClientRect(),{left,right}=box(bounds.width);
      seek((event.clientX-bounds.left-left)*horizon()/(right-left));
    });
    caseSelect.addEventListener('change',()=>{
      collectEvents();
      seek(minute);
    });
    mapPlan.addEventListener('change',drawMap);
    previous.addEventListener('click',()=>{
      const moment=moments.findLast(event=>event.minute<minute);
      if(moment)seek(moment.minute);
    });
    next.addEventListener('click',()=>{
      const moment=moments.find(event=>event.minute>minute);
      if(moment)seek(moment.minute);
    });
    document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();});
    new ResizeObserver(drawChart).observe(chart);
    new ResizeObserver(drawMap).observe(map);

    // The replay is folded by default. While it is closed the map stays at the top of the board
    // as a static map; opening the replay moves it next to the queues so it can animate.
    const fold=get('replay-fold');
    function placeMap(){
      const inReplay=Boolean(model)&&(!fold||fold.open);
      if(inReplay){
        get('replay-map').append(figure);
        get('map-home').hidden=true;
        map.hidden=false;
      }else{
        if(!fold?.open)pause();
        map.hidden=true;
        get('map-home').hidden=false;
        get('map-home').append(figure);
      }
    }
    fold?.addEventListener('toggle',placeMap);

    function reset(){
      pause();
      model=null;
      placeMap();
    }

    function install(result,route,coverage,site){
      pause();
      model={...result,coverage};
      layout=site;
      path=preparePath(site.project,route.outgoing);
      slider.max=horizon();
      caseSelect.value='1';
      mapPlan.value='0';
      placeMap();
      collectEvents();
      seek(0);
      translate();
    }
    return {install,reset,pause,translate};
  }

  return {create,project};
})();

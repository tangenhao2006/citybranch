'use strict';

class CityMap {
  static colors = ['#fce38f','#82d7fc','#c0a8fc','#87e8be'];
  constructor(canvas, pins, venue) {
    this.canvas=canvas;
    this.ctx=canvas.getContext('2d');
    this.pins=pins;
    this.venue=venue;
    this.language=CityPlaceNames.current();
    this.railLandmark=venue.landmarks.find(place=>place.kind==='rail'&&place.label)||null;
    this.background=document.createElement('canvas');
  }
  project(x,y,z=0) {
    return [this.width*.5+((x-100)-(y-15)*.64)*this.scale,this.height*.50+((x-100)*.23+(y-15)*.47-z)*this.scale];
  }
  ready() {
    const {width,height}=this.canvas.getBoundingClientRect();
    if (!width || !height) return false;
    const ratio=Math.min(window.devicePixelRatio || 1,2);
    if (width===this.width && height===this.height && ratio===this.ratio) return true;
    this.width=width; this.height=height; this.ratio=ratio;
    this.scale=Math.min(width/1650,height/670);
    this.canvas.width=this.background.width=Math.ceil(width*ratio);
    this.canvas.height=this.background.height=Math.ceil(height*ratio);
    this.ctx.setTransform(ratio,0,0,ratio,0,0);
    this.bg=this.background.getContext('2d');
    this.bg.setTransform(ratio,0,0,ratio,0,0);
    this.drawLandscape();
    this.anchors=this.pins.map((pin,i)=>this.project(...this.venue.stopPoints[i],10));
    return true;
  }
  polygon(ctx,points,fill,stroke) {
    ctx.beginPath();
    points.forEach(([x,y,z],i)=>ctx[i?'lineTo':'moveTo'](...this.project(x,y,z)));
    ctx.closePath();
    if (fill) {ctx.fillStyle=fill;ctx.fill();}
    if (stroke) {ctx.strokeStyle=stroke;ctx.stroke();}
  }
  ground(ctx,x,y,w,d,color,stroke) {
    this.polygon(ctx,[[x,y],[x+w,y],[x+w,y+d],[x,y+d]],color,stroke);
  }
  block(ctx,x,y,w,d,h,colors) {
    this.polygon(ctx,[[x,y+d,0],[x+w,y+d,0],[x+w,y+d,h],[x,y+d,h]],colors[0]);
    this.polygon(ctx,[[x+w,y,0],[x+w,y+d,0],[x+w,y+d,h],[x+w,y,h]],colors[1]);
    this.polygon(ctx,[[x,y,h],[x+w,y,h],[x+w,y+d,h],[x,y+d,h]],colors[2],colors[3]);
  }
  line(ctx,points,color,width) {
    ctx.beginPath();
    points.forEach(([x,y,z],i)=>ctx[i?'lineTo':'moveTo'](...this.project(x,y,z)));
    ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();
  }
  glow(ctx,x,y,z,r,color) {
    const [sx,sy]=this.project(x,y,z);
    const gradient=ctx.createRadialGradient(sx,sy,0,sx,sy,r);
    gradient.addColorStop(0,color);gradient.addColorStop(1,'transparent');
    ctx.fillStyle=gradient;ctx.fillRect(sx-r,sy-r,2*r,2*r);
  }
  drawLandscape() {
    const ctx=this.bg;
    const shade=ctx.createLinearGradient(0,0,this.width,this.height);
    shade.addColorStop(0,'#0a1323');shade.addColorStop(.48,'#142a3b');shade.addColorStop(1,'#07121e');
    ctx.fillStyle=shade;ctx.fillRect(0,0,this.width,this.height);
    const isToronto=this.venue.id==='toronto';
    const shore=[[-565,410],[-210,373],[116,322],[433,278],[797,211],[968,224]];
    const land=isToronto
      ? [[-550,-406],[880,-406],[968,224],...shore.slice(0,-1).reverse()]
      : [[-690,-400],[785,-410],[930,260],[576,435],[-620,435],[-780,115]];
    ctx.lineWidth=1;
    this.polygon(ctx,land,'#172738',this.venue.accent || '#4b6477');
    if(isToronto){
      this.polygon(ctx,[...shore,[1000,670],[-629,690]],'#112f47');
      this.line(ctx,shore,'#7392a5',1.2);
      for(let n=0;n<7;n++){
        const shift=27+n*22;
        this.line(ctx,shore.map(([x,y])=>[x,y+shift]),'#41769535',.8);
      }
      this.line(ctx,[[-534,-280],[100,-352],[834,-402]],'#536174',3.4);
      this.line(ctx,[[-534,-271],[100,-343],[834,-393]],'#8995a866',1);
    } else if(this.venue.water){
      this.polygon(ctx,this.venue.water.points,'#112f47','#456982');
    }
    for(const [x,y,w,d] of this.venue.parks || [[-429,148,163,132],[130,125,196,79],[395,132,123,61],[637,-90,95,57],[-367,-105,137,72]]){
      this.ground(ctx,x,y,w,d,'#204043','#3b585e');
      for(let i=0;i<Math.floor(w/21);i++) this.tree(ctx,x+10+i*20,y+11);
    }
    for(const road of this.venue.roads){
      const {points}=this.venue.route(road.nodes);
      const width=Math.max(2,this.scale*(road.arterial?25:17));
      this.line(ctx,points,'#50647a',width+1.5);
      this.line(ctx,points,road.arterial?'#33465a':'#273b50',width);
      ctx.setLineDash([4,5]);
      this.line(ctx,points,'#9bb2c252',.85);
      ctx.setLineDash([]);
    }
    for(const path of this.venue.pedestrianLinks) this.line(ctx,this.venue.route(path).points,'#7796ad77',1.2);
    this.venue.shuttles.forEach((route,i)=>{
      ctx.setLineDash([3,6]);
      ctx.lineDashOffset=i*3;
      this.line(ctx,route.points,CityMap.colors[i]+'76',1.3);
      ctx.setLineDash([]);
    });
    const objects=[
      ...this.venue.landmarks.map(landmark=>({depth:this.project(...landmark.center)[1],draw:()=>this.drawLandmark(ctx,landmark)})),
      ...this.venue.stopPoints.slice(0,3).map(([x,y],i)=>({depth:this.project(x,y)[1],draw:()=>this.shelter(ctx,x,y,i)}))
    ];
    objects.sort((a,b)=>a.depth-b.depth).forEach(object=>object.draw());
    const name=text=>CityPlaceNames.local(text,this.language);
    if(this.width>=510){
      this.venue.roads.filter(road=>road.label).forEach(road=>this.label(ctx,road.label,name(road.name),'#8fa7b8',10));
    }
    // The station label is drawn with each frame so it can switch to its closed state in place.
    this.venue.landmarks.filter(place=>place.label&&place!==this.railLandmark)
      .forEach(place=>this.label(ctx,place.label,name(place.name),'#ccdcea',this.width>=510?11:9));
    if(isToronto) this.label(ctx,[585,425],name('Lake Ontario'),'#8cbece',12);
    else if(this.venue.water) this.label(ctx,this.venue.water.label,name(this.venue.water.name),'#8cbece',11);
    if(!isToronto) return;
    const [sx,sy]=[this.width-27,this.height-23];
    ctx.fillStyle='#9db3c5';ctx.font='10px system-ui';ctx.textAlign='center';ctx.direction='ltr';
    ctx.fillText('N',sx+6,sy-10);
    ctx.beginPath();ctx.moveTo(sx-6,sy+5);ctx.lineTo(sx+2,sy-8);ctx.strokeStyle='#9db3c5';ctx.lineWidth=1;ctx.stroke();
  }
  label(ctx,point,text,color,size){
    const [x,y]=this.project(...point);
    ctx.fillStyle=color;ctx.direction=this.language==='ar'?'rtl':'ltr';ctx.textAlign='center';
    ctx.font='600 '+size+'px system-ui';
    ctx.strokeStyle='#0d1b2c';ctx.lineWidth=2.5;ctx.lineJoin='round';
    ctx.strokeText(text,x,y);ctx.fillText(text,x,y);
    return {x,y:y+3,w:ctx.measureText(text).width+6,h:size+5};
  }
  drawLandmark(ctx,{center:[x,y],size:[w,d],height:h,kind}){
    if(kind==='park'){
      this.glow(ctx,x,y,7,32,'#9466eb62');
      this.block(ctx,x-20,y-12,40,24,11,['#493a69','#564677','#a18ed8','#c4b1ff']);
      this.line(ctx,[[x-17,y-10,13],[x+17,y-10,13]],'#d5b0ff',1.3);
      return;
    }
    const left=x-w/2,top=y-d/2;
    if(kind==='green' || kind==='water') return;
    const colors=kind==='gate' ? ['#74644b','#594f41','#c7ac79','#bda77c'] :
      ['#304960','#233751','#4c657a',this.venue.accent || '#688397'];
    this.ground(ctx,left-6,top-5,w+12,d+10,'#203346');
    this.block(ctx,left,top,w,d,h,colors);
    if(kind==='stadium'){
      this.polygon(ctx,[[left+12,top+12,h+.4],[left+w-12,top+12,h+.4],[left+w-12,top+d-12,h+.4],[left+12,top+d-12,h+.4]],'#233f4c','#7894a6');
      this.polygon(ctx,[[left+24,top+26,h+.6],[left+w-24,top+26,h+.6],[left+w-24,top+d-26,h+.6],[left+24,top+d-26,h+.6]],'#41786b','#8ba798');
      this.line(ctx,[[x,top+26,h+1],[x,top+d-26,h+1]],'#9bac9c',.9);
    }
    for(let dx=11;dx<w-7;dx+=14){
      this.line(ctx,[[left+dx,top+d,h*.55],[left+dx+5,top+d,h*.55]],'#b6a780',1);
    }
  }
  tree(ctx,x,y){
    this.block(ctx,x-4,y-4,8,8,10,['#254951','#1c3945','#527f75']);
  }
  shelter(ctx,x,y,i){
    const color=CityMap.colors[i];
    this.glow(ctx,x,y,0,24,color+'5a');
    this.ground(ctx,x-13,y-6,26,12,'#304760',color+'a0');
    this.block(ctx,x-10,y-5,20,10,6,['#426080','#31465f',color]);
  }
  routePosition(route,progress) {
    let left=Math.max(0,Math.min(1,progress))*route.metres;
    const {points,lengths}=route;
    for(let i=0;i<lengths.length;i++){
      const [x,y]=points[i], [dx,dy]=[points[i+1][0]-x,points[i+1][1]-y];
      const length=lengths[i];
      if(left<=length) return [x+dx*left/length,y+dy*left/length,dx,dy];
      left-=length;
    }
    return [...points.at(-1),1,0];
  }
  draw(run,time,metroClosed,selected) {
    if (!this.ready()) return;
    const ctx=this.ctx;
    ctx.drawImage(this.background,0,0,this.width,this.height);
    if(selected!==null){
      ctx.setLineDash([4,5]);
      for(const routes of run.walks) this.line(ctx,routes[selected].points,'#e2eff88c',1.4);
      ctx.setLineDash([]);
      this.line(ctx,this.venue.shuttles[selected].points,CityMap.colors[selected]+'a8',2);
    }
    const railOpen=CityEngine.railOpen(run.config,time);
    // Stop labels move off the station label, which says whether rail is closed.
    const obstacles=[];
    if(this.railLandmark){
      const text=railOpen ? CityPlaceNames.rail(this.venue,this.language) : '× '+metroClosed;
      obstacles.push(this.label(ctx,this.railLandmark.label,text,railOpen?'#ccdcea':'#f59a97',this.width>=510?11:9));
    } else if(!railOpen){
      const [x,y]=this.project(...this.venue.stopPoints[3],4);
      ctx.fillStyle='#f59a97'; ctx.font='12px system-ui';ctx.textAlign='center';ctx.direction=document.documentElement.dir;ctx.fillText('× '+metroClosed,x,y+13);
    }
    CityPinLayout.apply(this.pins,this.anchors,this.width,this.height,obstacles);
    if(run.incidentMark && CityIncident.active(run.config.incident,time)){
      ctx.setLineDash([3,4]);
      for(const bus of run.buses){
        if(selected!==null&&bus.stop!==selected) continue;
        const trip=bus.trips.find(leg=>leg.arrive>time&&leg.start<=time);
        if(trip?.detours) for(const seg of trip.segments) this.line(ctx,[seg.from,seg.to],'#71e6c7ac',1.8);
      }
      ctx.setLineDash([6,3]);
      if(run.incidentMark.length>1) this.line(ctx,run.incidentMark,'#ff7e70',4);
      ctx.setLineDash([]);
      for(const point of run.incidentMark){
        const [x,y]=this.project(...point,8);
        ctx.fillStyle='#ff7e70';ctx.beginPath();ctx.arc(x,y,4,0,Math.PI*2);ctx.fill();
      }
    }
    const queues=[0,0,0,0];
    const sample=Math.max(1,Math.ceil(run.agents.length/760));
    for(const p of run.agents){
      if(p.id%sample || (p.boarded!==null && p.boarded<=time)) continue;
      const visiting=CityEngine.visitorPosition(this.venue,p,time);
      if(p.start>time && !visiting) continue;
      const end=this.venue.stopPoints[p.stop];
      let x,y;
      if(visiting) [x,y]=visiting;
      else if(time>=p.arrival){
        const row=queues[p.stop]++;
        x=end[0]-9-(row%12)*3.6; y=end[1]+10+Math.floor(row/12)*3.4;
      } else {
        const progress=run.weather.progress(p.start,p.arrival,time);
        [x,y]=this.routePosition(p.route,progress);
        x+=((p.id%13)-6)*.85; y+=((p.jitter%11)-5)*.9;
      }
      const [sx,sy]=this.project(x,y,2);
      ctx.fillStyle=visiting?{inbound:'#90d8fc',waiting:'#ffd281',inside:'#9bd2fc'}[visiting[2]]:CityMap.colors[p.stop];
      ctx.globalAlpha=visiting?.[2]==='inside'?.65:.87;
      ctx.beginPath();ctx.arc(sx,sy,Math.max(1.1,this.scale*2.55),0,Math.PI*2);ctx.fill();
    }
    ctx.globalAlpha=1;
    run.buses.forEach(bus=>{
      const position=CityEngine.busPosition(run,bus,time);
      if(!position) return;
      const [x,y,dx,dy]=position;
      const [sx,sy]=this.project(x,y,4),[tx,ty]=this.project(x+dx,y+dy,4);
      ctx.save();ctx.translate(sx,sy);ctx.rotate(Math.atan2(ty-sy,tx-sx));
      const width=Math.max(10,this.scale*17);
      ctx.fillStyle='#68eccb';ctx.shadowColor='#50eac9';ctx.shadowBlur=8;
      ctx.fillRect(-width*.5,-3,width,6);
      ctx.shadowBlur=0;ctx.fillStyle='#24475b';ctx.fillRect(width*.09,-2,width*.20,4);
      ctx.fillStyle='#ecfff3';ctx.fillRect(width*.42,-2,2,4);ctx.restore();
    });
    const level=run.weather.at(time);
    if(level>0){
      ctx.strokeStyle='rgba(136,186,253,'+(.08+level*.23)+')';
      ctx.lineWidth=.6+level*.55;ctx.beginPath();
      const count=Math.ceil((12+this.width*.17)*level);
      const length=4+level*11;
      for(let i=0;i<count;i++){
        const x=(i*73.117+time*(1.2+level*1.3))%this.width;
        const y=(i*34.443+time*(3+level*6))%this.height;
        ctx.moveTo(x,y);ctx.lineTo(x-length*.42,y+length);
      }
      ctx.stroke();
    }
  }
}

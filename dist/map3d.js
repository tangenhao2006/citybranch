'use strict';

// Dependency-free WebGL viewport. World coordinates are local metres: x east,
// y south and z above the ground. The simulator remains the source of all motion.
const CityMap3D = (() => {
  const near=35, far=6200, focal=1.56;
  const viewDefault={yaw:-1.07,pitch:.82,zoom:1};
  const palette=['#fce38f','#82d7fc','#c0a8fc','#87e8be'];
  const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
  const rgb=hex=>[1,3,5].map(i=>Number.parseInt(hex.slice(i,i+2),16)/255);
  const shade=(col,n)=>col.map(v=>Math.min(1,v*n));
  const subtract=(a,b)=>a.map((v,i)=>v-b[i]);
  const dot=(a,b)=>a.reduce((v,n,i)=>v+n*b[i],0);
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const unit=a=>a.map(v=>v/Math.hypot(...a));

  function pose(width,height,camera) {
    const aspect=width/height;
    const radius=Math.max(1330,1150/aspect)/camera.zoom;
    const target=[57,18,-10];
    const h=radius*Math.cos(camera.pitch);
    const eye=[target[0]+h*Math.cos(camera.yaw),target[1]+h*Math.sin(camera.yaw),target[2]+radius*Math.sin(camera.pitch)];
    const forward=unit(subtract(target,eye));
    const right=unit(cross(forward,[0,0,1]));
    const up=cross(right,forward);
    return {width,height,aspect,eye,right,up,forward};
  }
  function project(p,cam) {
    const v=subtract(p,cam.eye), depth=dot(v,cam.forward);
    if(depth<near || depth>far) return null;
    const nx=dot(v,cam.right)*focal/(cam.aspect*depth);
    const ny=dot(v,cam.up)*focal/depth;
    return [(nx+1)*cam.width/2,(1-ny)*cam.height/2,depth];
  }

  class Mesh {
    constructor(){this.data=[];}
    vertex(p,color){this.data.push(...p,...color);}
    tri(a,b,c,col){this.vertex(a,col);this.vertex(b,col);this.vertex(c,col);}
    quad(a,b,c,d,col){this.tri(a,b,c,col);this.tri(a,c,d,col);}
    polygon(points,z,col){
      const coords=points.map(([x,y])=>[x,y,z]);
      for(let i=2;i<coords.length;i++) this.tri(coords[0],coords[i-1],coords[i],col);
    }
    box(x,y,z,w,d,h,col,yaw=0) {
      const co=Math.cos(yaw), si=Math.sin(yaw);
      const floor=[[-w/2,-d/2],[w/2,-d/2],[w/2,d/2],[-w/2,d/2]]
        .map(([u,v])=>[x+u*co-v*si,y+u*si+v*co,z]);
      const roof=floor.map(([a,b])=>[a,b,z+h]);
      for(let i=0;i<4;i++){
        const j=(i+1)%4;
        this.quad(floor[i],floor[j],roof[j],roof[i],shade(col,[.67,.86,.81,.56][i]));
      }
      this.quad(...roof,shade(col,1.18));
    }
    strip(a,b,width,z,col) {
      const dx=b[0]-a[0],dy=b[1]-a[1],len=Math.hypot(dx,dy);
      if(!len) return;
      const x=-dy/len*width/2,y=dx/len*width/2;
      this.quad([a[0]+x,a[1]+y,z],[b[0]+x,b[1]+y,z],[b[0]-x,b[1]-y,z],[a[0]-x,a[1]-y,z],col);
    }
    path(points,width,z,col,dashes=false){
      for(let i=1;i<points.length;i++){
        const a=points[i-1],b=points[i];
        if(!dashes){this.strip(a,b,width,z,col);continue;}
        const dx=b[0]-a[0],dy=b[1]-a[1],len=Math.hypot(dx,dy);
        for(let t=0;t<len;t+=15) {
          const stop=Math.min(t+6,len);
          this.strip([a[0]+dx*t/len,a[1]+dy*t/len],[a[0]+dx*stop/len,a[1]+dy*stop/len],width,z,col);
        }
      }
    }
  }

  function stadium(mesh,cx,cy,w,d,h,col) {
    const N=36;
    const ring=(angle,scale,z)=>[cx+Math.cos(angle)*scale*w/2,cy+Math.sin(angle)*scale*d/2,z];
    for(let i=0;i<N;i++){
      const a=i*2*Math.PI/N,b=(i+1)*2*Math.PI/N;
      const outer=shade(col,i%3===0?1.1:.75+Math.sin(a)*.21);
      mesh.quad(ring(a,1,1),ring(b,1,1),ring(b,1,h),ring(a,1,h),outer);
      mesh.quad(ring(a,1,h),ring(b,1,h),ring(b,.70,h),ring(a,.70,h),shade(col,1.35));
      mesh.quad(ring(a,.70,h),ring(b,.70,h),ring(b,.53,6),ring(a,.53,6),shade(col,.59));
      mesh.tri([cx,cy,5.9],ring(a,.54,5.9),ring(b,.54,5.9),rgb('#2f625c'));
    }
    mesh.strip([cx,cy-d*.17],[cx,cy+d*.17],1.7,6.1,rgb('#6da396'));
  }
  function tree(mesh,x,y,h) {
    mesh.box(x,y,.7,2.6,2.6,h*.72,rgb('#4a5150'));
    const col=rgb('#358173');
    const d=h*.29;
    const verts=[[x-d,y-d,h*.40],[x+d,y-d,h*.40],[x+d,y+d,h*.40],[x-d,y+d,h*.40]];
    for(let i=0;i<4;i++) mesh.tri(verts[i],verts[(i+1)%4],[x,y,h],shade(col,.70+i*.14));
  }
  function landscape(venue) {
    const mesh=new Mesh();
    const accent=rgb(venue.accent || '#829cae');
    const land=rgb('#243945');
    mesh.box(64,45,-76,1500,875,68,rgb('#2e4553'));
    mesh.box(64,45,-8,1500,875,8,land);
    if(venue.id==='toronto') {
      const shore=[[-667,383],[-362,353],[-210,373],[116,322],[433,278],[797,211]];
      for(let i=1;i<shore.length;i++){
        const a=shore[i-1],b=shore[i];
        mesh.quad([...a,.1],[...b,.1],[b[0],481,.1],[a[0],481,.1],rgb('#193e57'));
      }
      mesh.path(shore,3,.20,rgb('#3c6981'));
    } else if(venue.water) {
      mesh.polygon(venue.water.points.map(([x,y])=>[clamp(x,-685,813),clamp(y,-391,481)]),.14,rgb('#234e67'));
    }
    const parks=venue.parks||[[-429,148,163,132],[130,125,196,79],[395,132,123,61],[637,-90,95,57],[-367,-105,137,72]];
    for(const [x,y,w,d] of parks) {
      mesh.box(x+w/2,y+d/2,.30,w,d,.4,rgb('#285145'));
      for(let a=14;a<w-8;a+=22) for(const b of [9,d-12]) tree(mesh,x+a,y+b,14+(a%5));
    }
    for(const road of venue.roads){
      const pts=venue.route(road.nodes).points;
      const w=road.arterial?27:16;
      mesh.path(pts,w+4,1.0,rgb('#567283'));
      mesh.path(pts,w,1.18,rgb('#293945'));
      mesh.path(pts,1.25,1.32,rgb('#80939e'),true);
    }
    venue.pedestrianLinks.forEach((path,i)=>mesh.path(venue.route(path).points,2.3,1.38,rgb(i%2?'#5a6058':'#677878')));
    venue.shuttles.forEach((r,i)=>mesh.path(r.points,1.6,1.55,shade(rgb(palette[i]),.57),true));
    for(const [i,place] of venue.landmarks.entries()){
      const {center:[x,y],size:[w,d],kind,height}=place;
      const h=Math.max(6,height*1.35);
      if(kind==='stadium') stadium(mesh,x,y,w,d,h,accent);
      else if(kind==='park'){
        mesh.box(x,y,1,w*.8,d*.7,1,rgb('#315947'));
        mesh.box(x-10,y-5,2,45,34,14,rgb('#9b77b8'));
      } else if(kind!=='green' && kind!=='water'){
        const col=shade(accent,.67+(i%3)*.07);
        mesh.box(x,y,1,w,d,h,col);
        mesh.box(x,y,h+1,w*.88,d*.86,2,shade(col,1.05));
        for(let dx=-w/2+9;dx<w/2-5;dx+=13){
          mesh.box(x+dx,y+d/2+.45,Math.max(5,h*.37),4.3,1.2,2.9,rgb('#d8b680'));
          mesh.box(x+dx,y-d/2-.45,Math.max(5,h*.59),4.3,1.2,2.9,rgb('#9cbdd0'));
        }
      }
    }
    venue.stopPoints.slice(0,3).forEach(([x,y],i)=>{
      const color=rgb(palette[i]);
      mesh.box(x,y,1.4,30,24,.8,shade(color,.62));
      for(const dx of [-8,8]) mesh.box(x+dx,y,2,2,2,10,rgb('#677b93'));
      mesh.box(x,y,12,23,12,2.2,color);
    });
    return mesh;
  }

  function routeAt(route,p) {
    let left=clamp(p,0,1)*route.metres;
    for(let i=0;i<route.lengths.length;i++){
      const [x,y]=route.points[i], [a,b]=route.points[i+1], len=route.lengths[i];
      if(!len) continue;
      if(left<=len) return [x+(a-x)*left/len,y+(b-y)*left/len,Math.atan2(b-y,a-x)];
      left-=len;
    }
    return [...route.points.at(-1),0];
  }

  const vertexSource=`
attribute vec3 aPosition;
attribute vec3 aColor;
uniform vec3 uEye, uRight, uUp, uForward;
uniform float uAspect, uPixels;
varying vec3 vColor;
void main() {
  vec3 v=aPosition-uEye;
  float z=dot(v,uForward);
  float n=${near.toFixed(1)};
  float f=${far.toFixed(1)};
  gl_Position=vec4(dot(v,uRight)*${focal.toFixed(2)}/uAspect,dot(v,uUp)*${focal.toFixed(2)},z*(f+n)/(f-n)-2.0*f*n/(f-n),z);
  gl_PointSize=clamp(5900.0/max(1.0,z),2.6,8.4)*uPixels;
  vColor=mix(aColor,vec3(.06,.10,.15),smoothstep(1050.0,3100.0,z)*.64);
}`;
  const fragmentSource=`
precision mediump float;
uniform float uAlpha;
uniform bool uPoints;
varying vec3 vColor;
void main() {
  if(uPoints){
    float r=length(gl_PointCoord-vec2(.5,.5));
    if(r>.5) discard;
    gl_FragColor=vec4(vColor*(1.13-r*.55),1.0-smoothstep(.36,.5,r));
  }else{
    gl_FragColor=vec4(vColor,uAlpha);
  }
}`;

  function makeShader(gl,type,source) {
    const shader=gl.createShader(type);
    gl.shaderSource(shader,source);gl.compileShader(shader);
    if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) {
      const error=gl.getShaderInfoLog(shader);gl.deleteShader(shader);throw new Error(error || '3D shader failed');
    }
    return shader;
  }
  // Canvas fallback with a software depth buffer, not a flattened 2.5D view.
  // Cache the city colour/depth layers until the camera or viewport changes.
  class Raster {
    constructor(ctx){
      if(!ctx) throw new Error('Canvas unavailable');
      this.ctx=ctx;
      this.littleEndian=new Uint8Array(new Uint32Array([1]).buffer)[0]===1;
    }
    color(r,g,b) {
      return this.littleEndian ? (r | g<<8 | b<<16 | 255<<24) : (r<<24 | g<<16 | b<<8 | 255);
    }
    start(w,h,cam,terrain) {
      if(this.w!==w||this.h!==h){
        this.w=w;this.h=h;
        this.image=this.ctx.createImageData(w,h);
        this.rgba=this.image.data;
        this.pixels=new Uint32Array(this.rgba.buffer);
        this.depth=new Float32Array(w*h);
        this.staticPixels=new Uint32Array(w*h);
        this.staticDepth=new Float32Array(w*h);
        this.key=null;
      }
      this.cam=cam;
      const key=[...cam.eye,cam.aspect,w,h].join(',');
      if(this.key!==key){
        this.pixels.fill(this.color(11,20,30));this.depth.fill(0);
        this.draw(terrain,'triangles',1);
        this.staticPixels.set(this.pixels);this.staticDepth.set(this.depth);
        this.key=key;
      } else {
        this.pixels.set(this.staticPixels);this.depth.set(this.staticDepth);
      }
    }
    position(data,i){
      const cam=this.cam,x=data[i]-cam.eye[0],y=data[i+1]-cam.eye[1],z=data[i+2]-cam.eye[2];
      const d=v=>x*v[0]+y*v[1]+z*v[2];
      return [d(cam.right),d(cam.up),d(cam.forward)];
    }
    screen(p){
      const inv=1/p[2];
      return [(1+p[0]*focal*inv/this.cam.aspect)*this.w*.5,(1-p[1]*focal*inv)*this.h*.5,inv];
    }
    clip(points){
      const result=[];
      let prev=points.at(-1), was=prev[2]>=near;
      for(const next of points) {
        const inside=next[2]>=near;
        if(inside!==was){
          const f=(near-prev[2])/(next[2]-prev[2]);
          result.push([prev[0]+(next[0]-prev[0])*f,prev[1]+(next[1]-prev[1])*f,near]);
        }
        if(inside) result.push(next);
        prev=next;was=inside;
      }
      return result;
    }
    triangle(A,B,C,col){
      const [ax,ay,az]=A,[bx,by,bz]=B,[cx,cy,cz]=C;
      const aX=cy-by,aY=bx-cx,bX=ay-cy,bY=cx-ax;
      const area=aX*(ax-bx)+aY*(ay-by);
      if(Math.abs(area)<1e-5) return;
      const x0=Math.max(0,Math.floor(Math.min(ax,bx,cx)));
      const x1=Math.min(this.w-1,Math.ceil(Math.max(ax,bx,cx)));
      const y0=Math.max(0,Math.floor(Math.min(ay,by,cy)));
      const y1=Math.min(this.h-1,Math.ceil(Math.max(ay,by,cy)));
      if(x1<x0 || y1<y0) return;
      const daX=aX/area,dbX=bX/area;
      const pixels=this.pixels, depth=this.depth, w=this.w;
      for(let y=y0;y<=y1;y++){
        let a=(aX*(x0+.5-bx)+aY*(y+.5-by))/area;
        let b=(bX*(x0+.5-cx)+bY*(y+.5-cy))/area;
        for(let x=x0,i=x0+y*w;x<=x1;x++,i++,a+=daX,b+=dbX){
          const c=1-a-b;
          if(a<-.000001 || b<-.000001 || c<-.000001) continue;
          const z=a*az+b*bz+c*cz;
          if(z>=depth[i]){depth[i]=z;pixels[i]=col;}
        }
      }
    }
    dot(x,y,z,r,g,b,alpha,writeDepth){
      if(x<0 || x>=this.w || y<0 || y>=this.h) return;
      const idx=x+y*this.w;
      if(z<this.depth[idx]) return;
      const j=idx*4,p=this.rgba,a=1-alpha;
      p[j]=p[j]*a+r*alpha;p[j+1]=p[j+1]*a+g*alpha;p[j+2]=p[j+2]*a+b*alpha;
      if(writeDepth) this.depth[idx]=z;
    }
    draw(data,primitive,alpha=1){
      const stride=primitive==='triangles'?18:primitive==='lines'?12:6;
      for(let i=0;i<data.length;i+=stride){
        const a=this.position(data,i);
        const r=Math.round(data[i+3]*255),g=Math.round(data[i+4]*255),b=Math.round(data[i+5]*255);
        if(primitive==='triangles'){
          const q=this.position(data,i+6),p=this.position(data,i+12);
          const list=(Math.min(a[2],q[2],p[2])<near ? this.clip([a,q,p]) : [a,q,p]).map(v=>this.screen(v));
          const col=this.color(r,g,b);
          for(let j=2;j<list.length;j++) this.triangle(list[0],list[j-1],list[j],col);
        } else if(primitive==='lines'){
          const p=this.position(data,i+6);
          if(Math.min(a[2],p[2])<near) continue;
          const [x,y,z]=this.screen(a),[u,v,d]=this.screen(p);
          const len=Math.max(1,Math.ceil(Math.hypot(u-x,v-y)));
          const inc=Math.max(1,Math.ceil(len/80));
          for(let j=0;j<=len;j+=inc) this.dot(Math.round(x+(u-x)*j/len),Math.round(y+(v-y)*j/len),z+(d-z)*j/len,r,g,b,alpha,false);
        } else if(a[2]>=near) {
          const [x,y,z]=this.screen(a), h=clamp(2950*z,1.3,4.2)*this.w/this.cam.width;
          for(let yp=Math.floor(y-h);yp<=y+h;yp++)
            for(let xp=Math.floor(x-h);xp<=x+h;xp++){
              const f=Math.hypot(xp+.5-x,yp+.5-y)/h;
              if(f<1.2) this.dot(xp,yp,z,r,g,b,clamp((1.2-f)*2.5,0,1),true);
            }
        }
      }
    }
    present(){this.ctx.putImageData(this.image,0,0);}
  }

  class View {
    constructor(canvas,pins,venue,camera,change,onLost,software=false) {
      this.canvas=canvas;this.pins=pins;this.venue=venue;this.camera=camera;
      this.terrain=new Float32Array(landscape(venue).data);
      if(software) this.raster=new Raster(canvas.getContext('2d',{alpha:false}));
      else {
        this.gl=canvas.getContext('webgl',{alpha:false,antialias:true,powerPreference:'low-power'});
        if(!this.gl) throw new Error('WebGL is not available');
        const gl=this.gl;
        const vs=makeShader(gl,gl.VERTEX_SHADER,vertexSource),fs=makeShader(gl,gl.FRAGMENT_SHADER,fragmentSource);
        const program=gl.createProgram();gl.attachShader(program,vs);gl.attachShader(program,fs);
        gl.linkProgram(program);gl.deleteShader(vs);gl.deleteShader(fs);
        if(!gl.getProgramParameter(program,gl.LINK_STATUS)) {gl.deleteProgram(program);throw new Error('3D program failed');}
        this.program=program;
        this.u=Object.fromEntries(['Eye','Right','Up','Forward','Aspect','Pixels','Alpha','Points'].map(n=>[n,gl.getUniformLocation(program,'u'+n)]));
        this.a=['Position','Color'].map(n=>gl.getAttribLocation(program,'a'+n));
        this.ground=gl.createBuffer();this.dynamic=gl.createBuffer();
        const terrain=this.terrain;
        this.terrainCount=terrain.length/6;
        gl.bindBuffer(gl.ARRAY_BUFFER,this.ground);gl.bufferData(gl.ARRAY_BUFFER,terrain,gl.STATIC_DRAW);
        gl.clearColor(.043,.078,.119,1);gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);
        gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
      }
      this.labels=venue.landmarks.filter(p=>p.kind==='stadium'||p.kind==='rail'||p.kind==='gate').slice(0,5)
        .map(p=>{
          const element=document.createElement('span');
          element.className='landmark-3d';element.textContent=CityPlaceNames.local(p.name,CityPlaceNames.current());element.dir='auto';
          element.setAttribute('aria-hidden','true');
          if(p.kind==='rail') element.dataset.rail='true';
          canvas.parentElement.append(element);
          return {element,point:[...p.center,Math.max(17,p.height*1.35+7)]};
        });
      this.attach(change);
      canvas.addEventListener('webglcontextlost',event=>{
        event.preventDefault();
        if(!this.disposed) onLost();
      });
    }
    attach(change) {
      const c=this.canvas, touches=new Map();
      const gap=()=>{const [a,b]=[...touches.values()];return Math.max(1,Math.hypot(a[0]-b[0],a[1]-b[1]));};
      c.addEventListener('pointerdown',e=>{
        if(e.pointerType==='mouse' && e.button!==0) return;
        if(touches.size>=2) return;
        touches.set(e.pointerId,[e.clientX,e.clientY]);c.setPointerCapture(e.pointerId);
        if(e.pointerType==='mouse') c.focus({preventScroll:true});
        c.classList.add('grabbing');
      });
      c.addEventListener('pointermove',e=>{
        if(!touches.has(e.pointerId)) return;
        const [x,y]=touches.get(e.pointerId);
        const g=touches.size===2?gap():0;
        touches.set(e.pointerId,[e.clientX,e.clientY]);
        if(g) change(0,0,gap()/g);
        else change((x-e.clientX)*.009,(e.clientY-y)*.007,1);
      });
      const release=e=>{touches.delete(e.pointerId);if(!touches.size)c.classList.remove('grabbing');};
      for(const ev of ['pointerup','pointercancel','lostpointercapture']) c.addEventListener(ev,release);
      c.addEventListener('wheel',e=>{e.preventDefault();change(0,0,Math.exp(-clamp(e.deltaY,-120,120)*.003));},{passive:false});
      c.addEventListener('keydown',e=>{
        const action={ArrowLeft:[.15,0,1],ArrowRight:[-.15,0,1],ArrowUp:[0,.12,1],ArrowDown:[0,-.12,1],
          '+':[0,0,1.18],'=':[0,0,1.18],'-':[0,0,1/1.18]}[e.key];
        if(action){e.preventDefault();change(...action);}
      });
    }
    dispose() {
      this.disposed=true;
      const gl=this.gl;
      if(gl){
        gl.deleteBuffer(this.ground);gl.deleteBuffer(this.dynamic);gl.deleteProgram(this.program);
        gl.getExtension('WEBGL_lose_context')?.loseContext();
      }
    }
    geometry(buffer,count,type,alpha=1,points=false){
      const gl=this.gl;
      gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
      this.a.forEach((loc,i)=>{gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,3,gl.FLOAT,false,24,i*12);});
      gl.uniform1f(this.u.Alpha,alpha);
      gl.uniform1i(this.u.Points,Number(points));
      gl.drawArrays(type,0,count);
    }
    drawMesh(mesh,type,alpha=1,points=false){
      if(!mesh.data.length) return;
      const gl=this.gl;
      if(!gl){this.raster.draw(mesh.data,type,alpha);return;}
      gl.bindBuffer(gl.ARRAY_BUFFER,this.dynamic);
      gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(mesh.data),gl.DYNAMIC_DRAW);
      const mode=type==='triangles'?gl.TRIANGLES:type==='points'?gl.POINTS:gl.LINES;
      this.geometry(this.dynamic,mesh.data.length/6,mode,alpha,points);
    }
    draw(run,time,metroClosed,selected) {
      const {width,height}=this.canvas.getBoundingClientRect();
      if(!width||!height||this.disposed) return;
      const pixels=this.raster ? Math.min(1,680/width,480/height) : Math.min(window.devicePixelRatio||1,1.75);
      const w=Math.ceil(width*pixels),h=Math.ceil(height*pixels);
      if(this.canvas.width!==w||this.canvas.height!==h){this.canvas.width=w;this.canvas.height=h;}
      const cam=pose(width,height,this.camera),gl=this.gl;
      if(this.raster) this.raster.start(w,h,cam,this.terrain);
      else {
        gl.viewport(0,0,w,h);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.useProgram(this.program);
        for(const key of ['Eye','Right','Up','Forward']) gl.uniform3fv(this.u[key],cam[key.toLowerCase()]);
        gl.uniform1f(this.u.Aspect,cam.aspect);gl.uniform1f(this.u.Pixels,pixels);
        this.geometry(this.ground,this.terrainCount,gl.TRIANGLES);
      }

      const objects=new Mesh();
      if(selected!==null){
        const color=rgb(palette[selected]);
        run.walks.forEach(routes=>objects.path(routes[selected].points,3,2.0,rgb('#e1eff8'),true));
        objects.path(this.venue.shuttles[selected].points,4.1,2.2,color);
      }
      for(const bus of run.buses){
        const position=CityEngine.busPosition(run,bus,time);
        if(!position) continue;
        const [x,y,dx,dy]=position,a=Math.atan2(dy,dx);
        objects.box(x,y,2,24,9,7,rgb('#60d5b7'),a);
        objects.box(x+7*Math.cos(a),y+7*Math.sin(a),9,6,7.9,1,rgb('#c5f5de'),a);
      }
      if(run.incidentMark && CityIncident.active(run.config.incident,time)){
        const alternate=rgb('#71e6c7');
        for(const bus of run.buses){
          if(selected!==null&&bus.stop!==selected) continue;
          const trip=bus.trips.find(leg=>leg.arrive>time&&leg.start<=time);
          if(trip?.detours) for(const seg of trip.segments) objects.path([seg.from,seg.to],3.5,4.1,alternate,true);
        }
        const mark=rgb('#ff7e70');
        if(run.incidentMark.length>1) objects.path(run.incidentMark,9,5,mark,true);
        for(const [x,y] of run.incidentMark) objects.box(x,y,4,10,10,16,mark);
      }
      this.drawMesh(objects,'triangles');

      const crowd=new Mesh(), rows=[0,0,0,0], sample=Math.max(1,Math.ceil(run.agents.length/850));
      const colors=palette.map(rgb), visitors={inbound:rgb('#90d8fc'),waiting:rgb('#ffd281'),inside:rgb('#9bd2fc')};
      for(const person of run.agents){
        if(person.id%sample || (person.boarded!==null && person.boarded<=time)) continue;
        const visiting=CityEngine.visitorPosition(this.venue,person,time);
        if(person.start>time && !visiting) continue;
        let x,y;
        if(visiting) [x,y]=visiting;
        else if(time>=person.arrival){
          const row=rows[person.stop]++, [a,b]=this.venue.stopPoints[person.stop];
          x=a-9-(row%12)*3.6;y=b+11+Math.floor(row/12)*3.4;
        } else{
          [x,y]=routeAt(person.route,run.weather.progress(person.start,person.arrival,time));
          x+=(person.id%13-6)*.85;y+=(person.jitter%11-5)*.9;
        }
        crowd.vertex([x,y,6.5],visiting?visitors[visiting[2]]:colors[person.stop]);
      }
      this.drawMesh(crowd,'points',1,true);
      const level=run.weather.at(time);
      if(level>0){
        const rain=new Mesh(), col=rgb('#8bcaff');
        for(let i=0;i<Math.ceil(260*level);i++){
          const z=190-(i*13.07+time*(20+level*17))%190;
          const x=(i*73.137+z*.27)%1410-635,y=(i*41.443)%850-380;
          rain.vertex([x,y,z],col);rain.vertex([x-4,y+2,Math.max(0,z-15-level*13)],col);
        }
        gl?.depthMask(false);this.drawMesh(rain,'lines',.17+level*.28);gl?.depthMask(true);
      }
      this.raster?.present();
      const place=(element,point,pad)=>{
        const at=project(point,cam);
        const hide=!at||at[0]<pad||at[0]>width-pad||at[1]<25||at[1]>height-8;
        if(element.hidden!==hide) element.hidden=hide;
        if(!hide){
          if(element.classList.contains('map-pin')) element.style.setProperty('--pin-x',at[0]+'px');
          else element.style.left=at[0]+'px';
          element.style.top=at[1]+'px';
        }
      };
      this.pins.forEach((pin,i)=>place(pin,[...this.venue.stopPoints[i],21],32));
      this.labels.forEach(({element,point})=>place(element,point,43));
      const railIndex=this.labels.findIndex(({element})=>element.dataset.rail==='true');
      if(railIndex>=0){
        const rail=this.labels[railIndex].element;
        const label=CityEngine.railOpen(run.config,time) ? CityPlaceNames.rail(this.venue,CityPlaceNames.current()) : '× '+metroClosed;
        if(rail.textContent!==label){
          rail.dir=CityEngine.railOpen(run.config,time)?'auto':document.documentElement.dir;
          rail.textContent=label;
        }
        rail.classList.toggle('rail-closed',!CityEngine.railOpen(run.config,time));
      }
      this.canvas.dataset.rendered='3d';
      this.canvas.dataset.renderer=this.raster?'canvas':'webgl';
    }
  }
  return {View,Raster,pose,project,landscape,routeAt,viewDefault};
})();
if(typeof module!=='undefined') module.exports=CityMap3D;

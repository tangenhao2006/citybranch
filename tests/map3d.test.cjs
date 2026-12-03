const {test}=require('node:test');
const assert=require('node:assert/strict');
const D=require('../dist/map3d.js');
const {all}=require('../dist/venues.js');

test('camera projects depth, responds to orbit, and magnifies without changing the model',()=>{
  const base=D.pose(640,380,D.viewDefault);
  const moved=D.pose(640,380,{...D.viewDefault,yaw:D.viewDefault.yaw+.7});
  const zoomed=D.pose(640,380,{...D.viewDefault,zoom:1.5});
  const focus=[57,18,-10];
  const point=[350,-145,70];
  assert.deepEqual(D.project(focus,base).slice(0,2).map(Math.round),[320,190]);
  assert.equal(D.project(base.eye,base),null);
  const distance=p=>Math.hypot(p[0]-320,p[1]-190);
  assert.ok(distance(D.project(point,zoomed))>distance(D.project(point,base)));
  assert.notDeepEqual(D.project(point,moved),D.project(point,base));
});

test('all nine venues build elevated geometry and accessible station positions',()=>{
  const cam=D.pose(360,235,D.viewDefault);
  const sizes=new Set();
  for(const venue of Object.values(all)){
    const {data}=D.landscape(venue);
    assert.ok(data.length>5000);
    assert.equal(data.length%18,0);
    assert.ok(data.every(Number.isFinite));
    assert.ok(data.some((n,i)=>i%6===2 && n>25));
    for(const stop of venue.stopPoints.slice(0,3)){
      const [x,y]=D.project([...stop,21],cam);
      assert.ok(x>10 && x<350 && y>12 && y<227,venue.id+' '+[x,y]);
    }
    sizes.add(data.length);
  }
  assert.ok(sizes.size>=8);
});

test('3D motion traverses the same route endpoints as the simulator',()=>{
  for(const venue of Object.values(all)){
    for(const route of [...venue.shuttles,...venue.walks.flat()]){
      assert.deepEqual(D.routeAt(route,0).slice(0,2),route.points[0]);
      assert.ok(Math.hypot(...D.routeAt(route,1).slice(0,2).map((v,i)=>v-route.points.at(-1)[i]))<1e-8);
      assert.ok(D.routeAt(route,.37).every(Number.isFinite));
    }
  }
});

test('the software renderer draws all cities and occludes objects using depth',()=>{
  const ctx={createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(){}};
  const r=new D.Raster(ctx);
  const cam=D.pose(430,270,D.viewDefault);
  for(const venue of Object.values(all)){
    r.key=null;
    r.start(430,270,cam,D.landscape(venue).data);
    assert.ok(r.depth.filter(z=>z>0).length>4000,venue.id);
    assert.ok(new Set(r.pixels).size>22,venue.id);
  }
  const w=28,h=28,centerCam=D.pose(w,h,D.viewDefault);
  r.start(w,h,centerCam,[]);
  const a=[2,2,.01],b=[26,3,.01],c=[14,25,.01];
  const front=r.color(255,0,0),back=r.color(0,0,255);
  r.triangle(a,b,c,front);
  r.triangle(a.map((n,i)=>i===2?.005:n),b.map((n,i)=>i===2?.005:n),c.map((n,i)=>i===2?.005:n),back);
  assert.equal(r.pixels[14+w*10],front>>>0);
});

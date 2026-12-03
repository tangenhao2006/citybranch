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

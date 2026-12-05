const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const L=require('../dist/pin-layout.js');
const F=require('../dist/future-toronto.js');

const overlap=(a,b)=>Math.abs(a.x-b.x)<(a.w+b.w)/2 && a.y-a.h<b.y && b.y-b.h<a.y;

test('map labels that would cover each other are moved apart',()=>{
  // North Gate and East Gate pins nearly on top of each other, as in the London 3D demo.
  const boxes=[{x:300,y:200,w:140,h:24},{x:360,y:205,w:130,h:24},{x:330,y:230,w:150,h:20}];
  const placed=L.layout(boxes,800,400).map((p,i)=>({...boxes[i],...p}));
  for(let i=0;i<placed.length;i++)
    for(let j=i+1;j<placed.length;j++) assert.equal(overlap(placed[i],placed[j]),false,`${i} and ${j} overlap`);
  assert.deepEqual(placed[0],{...boxes[0]},'the first label keeps its place');
});

test('a label near the map edge stays fully inside the map',()=>{
  const [right,left,top]=L.layout([{x:630,y:40,w:120,h:24},{x:5,y:300,w:100,h:24},{x:300,y:4,w:90,h:24}],640,320);
  assert.ok(right.x+60<=640,'right edge');
  assert.ok(left.x-50>=0,'left edge');
  assert.ok(top.y-24>=0,'top edge');
});

test('hidden labels are skipped',()=>{
  assert.deepEqual(L.layout([null,{x:100,y:100,w:50,h:20}],400,300),[null,{x:100,y:100}]);
});

test('future events name the group that sets the clearance time',()=>{
  const frame=(o={})=>({waitingGO:0,boardedGO:0,waitingShuttle:0,leftShuttle:0,waitingCar:0,leftCar:0,waitingRide:0,leftRide:0,...o});
  const frames=[frame({waitingShuttle:40,waitingGO:30}),frame({leftShuttle:40,waitingGO:30}),frame({boardedGO:30}),frame()];
  assert.deepEqual(F.limitingModes({frames}),['rail']);
  assert.deepEqual(F.limitingModes({frames:[frame({leftCar:4,leftShuttle:40})]}),['shuttle','car']);
  assert.deepEqual(F.limitingModes({frames:[frame()]}),[]);
});

test('hidden form rows stay hidden in Future events',()=>{
  // A display rule on .future-check used to override [hidden], showing the rail checkbox for Toronto
  // and splitting the TTC checkbox from its label.
  const css=fs.readFileSync(path.join(__dirname,'../dist/style.css'),'utf8');
  const rules=[...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .filter(([,selector,body])=>/\.future-check\b/.test(selector)&&/(^|;)display\s*:/.test(body));
  assert.ok(rules.length>0);
  for(const [,selector] of rules) assert.match(selector,/:not\(\[hidden\]\)/,selector.trim());
});

test('new Future events insight text has all six languages',()=>{
  const source=fs.readFileSync(path.join(__dirname,'../dist/future-toronto-ui.js'),'utf8');
  const lines=source.split('\n').filter(line=>/^\s+(insight\w+|lastToLeave|shuttleNoHelp|limit\w+):\[/.test(line));
  assert.ok(lines.length>=12);
  for(const line of lines){
    const [,key,list]=line.match(/^\s+(\w+):(\[.*\]),\s*$/);
    const values=Function('return '+list)();
    assert.equal(values.length,6,key);
    assert.ok(values.every(value=>typeof value==='string'&&value.trim()),key);
  }
});

test('stop labels move off the station-closed label drawn on the map',()=>{
  const station={x:300,y:150,w:160,h:16};
  const [pin]=L.layout([{x:320,y:160,w:90,h:24}],800,400,[station]);
  assert.equal(overlap({...pin,w:90,h:24},station),false);
});

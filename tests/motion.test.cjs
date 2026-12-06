const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');

const read=file=>fs.readFileSync(path.join(__dirname,'../dist',file),'utf8');
const html=read('index.html');
// Page order, including the panels lazy.js loads on demand (they always run after the deferred scripts).
const scripts=[...html.matchAll(/<script (?:defer src|data-lazy="[\w ]+" data-src)="\.\/([\w.-]+\.js)(?:\?[^"]*)?"><\/script>\n/g)].map(m=>m[1]);

// Load motion.js with a fake GSAP, reduce-motion setting and page direction.
function load({gsap=true,reduce=false,dir='ltr'}={}){
  const calls=[];
  const fake={
    fromTo:(target,from,to)=>{calls.push(['fromTo',target,from,to]);return {from,to};},
    killTweensOf:target=>calls.push(['kill',target]),
    set:(target,vars)=>calls.push(['set',target,vars]),
  };
  global.window={gsap:gsap?fake:undefined,matchMedia:query=>({matches:reduce&&/reduce/.test(query)}),
    document:{documentElement:{dir}}};
  delete require.cache[require.resolve('../dist/motion.js')];
  const motion=require('../dist/motion.js');
  delete global.window;
  return {motion,calls};
}

test('GSAP is self-hosted and loads before the scripts that animate',()=>{
  assert.doesNotMatch(html,/cdn|unpkg|jsdelivr/i,'no CDN: the offline build must work');
  const order=name=>scripts.indexOf(name);
  assert.ok(order('gsap.min.js')>=0,'gsap.min.js is a regular deferred script the offline build inlines');
  assert.ok(order('gsap.min.js')<order('motion.js'));
  for(const user of ['app-view.js','app-scenario.js','app-advanced.js','future-toronto-ui.js'])
    assert.ok(order('motion.js')<order(user),user);
  const gsap=read('gsap.min.js');
  assert.doesNotMatch(gsap,/<\/script/i,'inline build forbids a literal closing script tag');
  assert.match(gsap,/GSAP 3\.15\.1/);
  assert.match(html,/gsap\.min\.js\?v=gsap-3\.15\.1/);
});

test('the exported report page never uses GSAP',()=>{
  for(const file of ['report.js','report-ui.js','future-report.js'])
    assert.doesNotMatch(read(file),/gsap|CityMotion/,file);
});

test('motion never touches the simulation',()=>{
  for(const file of ['engine.js','branch.js','advisor.js','future-toronto.js','replay.js'])
    assert.doesNotMatch(read(file),/gsap|CityMotion/,file);
});

test('enter fades and lifts an element, then clears its inline styles',()=>{
  const {motion,calls}=load();
  const element={};
  assert.ok(motion.enter(element,{y:12}));
  const [,target,from,to]=calls.find(call=>call[0]==='fromTo');
  assert.equal(target,element);
  assert.deepEqual([from.autoAlpha,from.y,to.autoAlpha,to.y],[0,12,1,0]);
  assert.match(to.clearProps,/opacity/);
  assert.ok(to.duration>0&&to.duration<.6,'short enough not to slow reading');
});

test('Arabic mirrors the horizontal slide',()=>{
  for(const [dir,x] of [['ltr',14],['rtl',-14]]){
    const {motion,calls}=load({dir});
    motion.enter({},{x:14,y:0});
    assert.equal(calls.find(call=>call[0]==='fromTo')[2].x,x,dir);
  }
});

test('reduce motion and missing GSAP both leave the final state with no animation',()=>{
  for(const options of [{reduce:true},{gsap:false}]){
    const {motion,calls}=load(options);
    assert.equal(motion.allowed(),false);
    assert.equal(motion.enter({}),null);
    assert.equal(motion.flash({}),null);
    const details={open:false,dataset:{}};
    assert.equal(motion.setFold(details,true),null);
    assert.equal(details.open,true,'the fold still opens, instantly');
    motion.setFold(details,false);
    assert.equal(details.open,false);
    assert.equal(calls.length,0);
  }
});

test('changed() only reports real changes, never the first render',()=>{
  const {motion}=load();
  const element={dataset:{}};
  assert.equal(motion.changed(element,'a|1'),false,'first render stays still');
  assert.equal(motion.changed(element,'a|1'),false);
  assert.equal(motion.changed(element,'a|2'),true);
});

test('result card is keyed on numbers so switching language does not animate it',()=>{
  const scenario=read('app-scenario.js');
  assert.match(scenario,/const key=\[demo\?'demo':'story',baseline\.config\.people,baseline\.lastBoard,variant\?\.lastBoard,candidate\?\.last\]/);
  assert.doesNotMatch(scenario.match(/const key=.*$/m)[0],/language|msg\(/);
  assert.match(read('app-view.js'),/previous\.language===language/,'metrics only glow within one language');
});

test('folds that animate are the tidy-away panels',()=>{
  const motion=read('motion.js');
  for(const id of ['advanced-analysis','future-advanced','future-replay-fold','future-sources-fold','incident-panel'])
    assert.ok(motion.includes('details.'+id),id);
  assert.doesNotMatch(motion,/launch-menu/,'the dropdown menu keeps its instant open');
});

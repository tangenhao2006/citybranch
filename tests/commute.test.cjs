const {test}=require('node:test');
const assert=require('node:assert/strict');
const E=require('../dist/engine');
const R=require('../dist/rail-timing');
const S=require('../dist/scenarios');
const I=require('../dist/i18n');
const {all}=require('../dist/venues');

test('synthetic rush-hour demand uses station approaches and remains spread throughout the window',()=>{
  for(const site of Object.values(all)){
    assert.equal(site.transitOrigins[0],site.rail);
    assert.ok(site.transitOrigins.every(n=>!site.exits.includes(n)));
    const c={...E.defaults,...S.inputs('commute')};
    const p=E.population(c.people,site,c);
    assert.deepEqual(p,E.population(c.people,site,c));
    assert.equal(p.length,c.people);
    for(let offset=0;offset<2700;offset+=300) assert.ok(p.some(x=>x.start>=offset && x.start<offset+300),site.id);
    assert.ok(p.filter(x=>x.start<40).length<250);
    const a=E.simulate(c,p,site), b=E.simulate({...c,railReopensAt:1200},p,site);
    assert.equal(a.metroTotal,0,site.id);
    assert.ok(b.metroTotal>0 && b.metroTotal<c.people,site.id);
    assert.ok(b.agents.filter(x=>x.stop===3).every(x=>x.start>=1200),site.id);
    assert.ok(b.agents.every((x,i)=>x.start===a.agents[i].start),site.id);
    assert.equal(b.shuttleDemand+b.metroTotal,c.people,site.id);
  }
});

test('an explicit timetable works in the shortcut texts across all six languages',()=>{
  for(const lang of Object.keys(I.names)) assert.deepEqual(R.parse(I.message(lang,'caseReopenInput')),{at:1200,rest:''},lang);
  assert.deepEqual(R.parse('大雨，20 分钟后恢复地铁，接着加两辆车'),{at:1200,rest:'大雨; 接着加两辆车'});
  assert.equal(E.railOpen({metro:false,railReopensAt:1200},1199),false);
  assert.equal(E.railOpen({metro:false,railReopensAt:1200},1200),true);
  assert.equal(S.detect('晚会结束，500人等接驳'), 'gala');
  assert.throws(()=>R.parse('120分钟后恢复地铁'),{code:'railTimingError'});
});

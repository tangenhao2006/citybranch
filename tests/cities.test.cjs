const {test}=require('node:test');
const assert=require('node:assert/strict');
const E=require('../dist/engine.js');
const I=require('../dist/i18n.js');
const L=require('../dist/locale-input.js');
const {all,name}=require('../dist/venues.js');

const parse=(input,language,kind,base,venue)=>
  E.parse(L.normalize(L.replaceRailName(input,venue),language),kind,base);

test('original Toronto results are unchanged',()=>{
  const baseline=E.simulate(E.defaults);
  assert.deepEqual(baseline.demand,[303,107,190]);
  assert.equal(baseline.lastBoard,25*60+11);
  assert.equal(E.simulate({...E.defaults,fleet:[5,2,1]}).lastBoard,23*60+44);
});

test('nine venue graphs produce nine different route and demand profiles',()=>{
  assert.equal(Object.keys(all).length,9);
  const distances=new Set(), distributions=new Set();
  for(const v of Object.values(all)){
    const roads=new Set(v.roads.flatMap(r=>r.nodes.slice(1).map((b,i)=>[r.nodes[i],b].sort().join('/'))));
    for(const [i,s] of v.stops.entries()){
      assert.equal(s.loop[0],s.node,v.id);
      assert.equal(s.loop.at(-1),s.node,v.id);
      s.loop.slice(1).forEach((b,j)=>assert.ok(roads.has([s.loop[j],b].sort().join('/')),v.id+': '+s.loop[j]+' → '+b));
      assert.ok(v.shuttles[i].metres>100);
    }
    v.walks.flat().forEach(r=>assert.ok(r.metres>0 && r.lengths.every(n=>n>0)));
    const people=E.population(600,v);
    const a=E.simulate(E.defaults,people,v);
    const b=E.simulate({...E.defaults,fleet:v.id==='toronto' ? [5,2,1] : [3,2,2]},people,v);
    assert.deepEqual(a.agents.map(p=>p.arrival),b.agents.map(p=>p.arrival));
    assert.deepEqual(a.demand,b.demand);
    assert.equal(a.remaining,0,v.id);
    assert.equal(b.remaining,0,v.id);
    assert.ok(b.lastBoard>0 && b.lastBoard<a.lastBoard,v.id);
    assert.equal(E.simulate({...E.defaults,metro:true},undefined,v).metroTotal,people.filter(p=>p.metro).length);
    distances.add(v.shuttles.map(r=>Math.round(r.metres)).join(','));
    distributions.add(a.demand.join(','));
  }
  assert.equal(distances.size,9);
  assert.equal(distributions.size,9);
});

test('all six languages can load, parse and compare in every venue',()=>{
  for(const v of Object.values(all)){
    for(const language of Object.keys(I.names)){
      assert.ok(name(v.id,language));
      const ctx={
        site:language==='zh' ? v.siteZh || v.siteName : v.siteName,
        rail:language==='zh' ? v.railZh || v.railName : v.railName,
      };
      const sample=I.message(language,'scenarioSample',ctx);
      if(v.id!=='toronto') assert.doesNotMatch(sample,/Toronto|多伦多/);
      assert.match(sample,new RegExp(ctx.rail.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')));
      const base=parse(sample,language,'scenario',E.defaults,v);
      assert.deepEqual(base,E.defaults,v.id+' '+language);
      assert.equal(parse(sample.replace('600','800').replace('٦٠٠','٨٠٠'),language,'scenario',E.defaults,v).people,800);
      assert.equal(parse('Reopen '+ctx.rail,'en','intervention',base,v).metro,true);
      const sampleKey=v.id==='toronto' ? 'interventionSample' : 'cityInterventionSample';
      assert.deepEqual(parse(I.message(language,sampleKey),language,'intervention',base,v).fleet,
        v.id==='toronto' ? [5,2,1] : [3,2,2],v.id+' '+language);
    }
  }
});

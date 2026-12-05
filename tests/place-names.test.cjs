const {test}=require('node:test');
const assert=require('node:assert/strict');
const E=require('../dist/engine.js');
const I=require('../dist/i18n.js');
const L=require('../dist/locale-input.js');
const P=require('../dist/place-names.js');
const {all,attractions}=require('../dist/venues.js');

const venues=[...Object.values(all),...Object.values(attractions)];
const languages=Object.keys(I.names).filter(language=>language!=='en');

function shownNames(v){
  return [v.siteName,v.railName,
    ...v.landmarks.filter(place=>place.label).map(place=>place.name),
    ...v.roads.filter(road=>road.label).map(road=>road.name),
    ...(v.water?[v.water.name]:[]),...(v.id==='toronto'?['Lake Ontario']:[])]
    .filter(name=>!name.startsWith('Modeled visitor district'));
}

test('every place name drawn on a venue map has a name in all six languages',()=>{
  for(const v of venues){
    for(const name of shownNames(v)){
      assert.ok(P.names[name],v.id+': missing translations for '+name);
      assert.equal(P.names[name].length,languages.length,name);
      for(const language of ['zh','ru','ar']){
        const local=P.local(name,language);
        // Brand initialisms such as BMO, GO, OVO, USC and Enercare may stay in Latin script.
        assert.doesNotMatch(local.replace(/\b(?:BMO|GO|OVO|USC|MLK|Jr|X|Enercare)\b/g,''),/[A-Za-z]{2,}/,v.id+' '+language+': '+local);
      }
    }
  }
});

test('station and venue display names follow the interface language',()=>{
  const beijing=all.beijing;
  assert.equal(P.site(beijing,'zh'),'国家体育场（鸟巢）');
  assert.equal(P.rail(beijing,'ru'),'Олимпийский спортивный центр');
  assert.equal(P.site(beijing,'en'),'National Stadium (Bird’s Nest)');
  assert.equal(P.site(all.toronto,'zh'),'展览广场');
  assert.equal(P.rail(all.newyork,'zh'),'大都会–威利茨角');
  assert.equal(P.site(attractions.beijing,'zh'),'国家体育场（鸟巢）周边景区（模拟）');
  assert.equal(P.site(attractions.beijing,'fr'),'Quartier touristique modélisé près de Stade national (Nid d’oiseau)');
  assert.equal(P.local('Unknown place','ar'),'Unknown place');
});

test('localized station names are understood in every language',()=>{
  for(const v of Object.values(all)){
    for(const language of Object.keys(I.names)){
      const rail=P.rail(v,language);
      assert.equal(L.replaceRailName('Reopen '+rail,v),'Reopen Exhibition GO',v.id+' '+language);
    }
  }
});

test('scenario presets parse the same with localized place names',()=>{
  const old=(v,language)=>({site:language==='zh'?v.siteZh||v.siteName:v.siteName,rail:language==='zh'?v.railZh||v.railName:v.railName});
  const outcome=text=>{
    try {return E.parse(text,'scenario',E.defaults);} catch(error){return error.code;}
  };
  for(const v of venues){
    for(const language of languages){
      for(const key of ['profileScenarioEvent','profileScenarioTransit','attractionScenario']){
        const values={n:'600',time:'22:00',event:I.message(language,'profileConcert')};
        const parse=names=>outcome(L.normalize(L.replaceRailName(I.message(language,key,{...values,...names}),v),language));
        assert.deepEqual(parse({site:P.site(v,language),rail:P.rail(v,language)}),parse(old(v,language)),v.id+' '+language+' '+key);
      }
    }
  }
});

const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const I=require('../dist/i18n.js');
const E=require('../dist/engine.js');
const B=require('../dist/branch.js');
const A=require('../dist/advisor.js');
const N=require('../dist/natural-input.js');
const P=require('../dist/place-names.js');
const languages=Object.keys(I.names);

function labelsOf(file){
  const source=fs.readFileSync(path.join(__dirname,'../dist',file),'utf8');
  const literal=source.match(/const labels=(\{[\s\S]*?\n  \});/)[1];
  return Function('return '+literal)();
}

test('every interface text has all six languages',()=>{
  for(const language of languages){
    const missing=Object.keys(I.locales.en).filter(key=>!(key in I.locales[language]));
    assert.deepEqual(missing,[],'i18n '+language);
  }
  for(const file of ['history-ui.js','twin-ui.js']){
    const labels=labelsOf(file);
    for(const language of languages){
      const missing=Object.keys(labels.en).filter(key=>!(key in labels[language]));
      assert.deepEqual(missing,[],file+' '+language);
    }
  }
});

test('the timed-branch example and syntax hints parse in every language',()=>{
  const rainy={config:{...E.defaults,rain:true,rainPlan:[{at:0,intensity:.5},{at:300,intensity:0}]}};
  const runs={A:rainy,B:rainy};
  for(const language of languages){
    const labels=['main','east','north'].map(key=>I.message(language,key));
    const result=B.parse(I.message(language,'branchExample'),{runs,labels});
    assert.deepEqual(result,{source:'B',at:300,stop:0,count:2,trigger:'rainStops',rest:''},language);
  }
  const labels=language=>['main','east','north'].map(key=>I.message(language,key));
  for(const [language,text,expected] of [
    ['fr','Depuis A, ajouter 3 navettes à la porte nord dans 10 minutes',{source:'A',at:600,stop:2,count:3,trigger:'minutes'}],
    ['es','Desde A, enviar un autobús a la parada central ahora',{source:'A',at:0,stop:0,count:1,trigger:'immediate'}],
    ['ru','Из A добавить 2 автобуса к Восточным воротам на 15-й минуте',{source:'A',at:900,stop:1,count:2,trigger:'minutes'}],
    ['ar','من A، أضف ٣ حافلات إلى البوابة الشمالية بعد ١٠ دقائق',{source:'A',at:600,stop:2,count:3,trigger:'minutes'}],
    ['ar','من A، أضف حافلة للبوابة الشرقية بعد ٥ دقائق',{source:'A',at:300,stop:1,count:1,trigger:'minutes'}]
  ]) assert.deepEqual(B.parse(text,{runs,labels:labels(language)}),{...expected,rest:''},text);
});

test('the advisor rule example is in each language and parses to the same rules',()=>{
  for(const language of languages){
    const text=I.message(language,'advisorRuleExample');
    if(language!=='en') assert.notEqual(text,I.message('en','advisorRuleExample'),language);
    assert.deepEqual(A.parseRequest(text,language),
      {budget:2,objective:language==='zh'?'last':'peak',rules:[{type:'stationMax',station:1,n:0}]},language);
  }
  assert.deepEqual(A.parseRequest('Jusqu’à 3 navettes, au moins 1 navette à la porte nord, garder la file de la porte est sous 40','fr'),
    {budget:3,objective:'last',rules:[{type:'stationMin',station:2,n:1},{type:'queueMax',station:1,n:40}]});
  assert.deepEqual(A.parseRequest('До 3 автобусов, не более 1 автобуса к центральной остановке, минимизировать максимальное ожидание','ru'),
    {budget:3,objective:'wait',rules:[{type:'stationMax',station:0,n:1}]});
});

test('Chinese seat changes match the English "switch to 40 seats"',()=>{
  for(const text of ['换成40座的车','改成40座','座位改为40','车都换成四十座大巴','雨停了，换成40座的车']){
    const prepared=N.prepare(text,22*3600,'zh',{strict:true});
    assert.deepEqual(prepared.unsupported,[],text);
    assert.equal(E.parse(prepared.text,'intervention',E.defaults).capacity,40,text);
  }
});

test('changing attendance in B explains that both branches share it',()=>{
  for(const text of ['3000 people','把人数改成3000人']){
    assert.throws(()=>E.parse(text,'intervention',E.defaults),{code:'sameOrigin'},text);
  }
  assert.throws(()=>E.parse('把人数改成3000人','scenario',E.defaults),{code:'range'});
});

test('timetable line names and incident road names are localized',()=>{
  assert.equal(P.local('Tuen Ma Line','zh'),'屯马线');
  for(const name of ['Service lane','Strachan Avenue','Canada Boulevard'])
    for(const language of ['zh','ru','ar']) assert.notEqual(P.local(name,language),name,name+' '+language);
});

test('the guided demo shows its C command in the reader’s language, and it parses',()=>{
  const run={config:{...E.defaults}};
  for(const language of languages){
    const text=I.message(language,'tourCommand',{minute:'53'});
    const command=text.match(/[«“「]\s*(.*?)\s*[»”」]/u)[1];
    const labels=['main','east','north'].map(key=>I.message(language,key));
    assert.deepEqual(B.parse(command,{runs:{A:run,B:run},labels}),
      {source:'B',at:53*60,stop:0,count:2,trigger:'minutes',rest:''},language);
  }
});

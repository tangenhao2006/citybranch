const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const R=require('../dist/report.js');
const I=require('../dist/i18n.js');

const dist=file=>fs.readFileSync(path.join(__dirname,'../dist',file),'utf8');

test('CSV quotes commas, quotes and line breaks and starts with a byte-order mark',()=>{
  const text=R.csv([['Plan','Note'],['B','2,000 people'],['C','say "hi"\nthen go'],['A',12]]);
  assert.ok(text.startsWith('﻿'));
  assert.equal(text,'﻿Plan,Note\r\nB,"2,000 people"\r\nC,"say ""hi""\nthen go"\r\nA,12\r\n');
});

test('CSV cells cannot run as spreadsheet formulas, but signed numbers stay numbers',()=>{
  assert.equal(R.csvCell('=HYPERLINK("x")'),'"\'=HYPERLINK(""x"")"');
  assert.equal(R.csvCell('@SUM(A1)'),"'@SUM(A1)");
  assert.equal(R.csvCell('+12 min'),'+12 min');
  assert.equal(R.csvCell(-5),'-5');
  assert.equal(R.csvCell('-3'),'-3');
  assert.equal(R.csvCell(null),'');
});

test('the recommended plan has the fewest people left, then the earliest finish; A wins ties',()=>{
  assert.deepEqual(R.recommend([{remaining:0,finish:3600},{remaining:0,finish:3000},{remaining:0,finish:3300}]),{index:1,better:true,margin:600});
  assert.deepEqual(R.recommend([{remaining:0,finish:3000},{remaining:0,finish:3000}]),{index:0,better:false,margin:null});
  // A finishes first but leaves people behind; C gets everyone out.
  assert.deepEqual(R.recommend([{remaining:40,finish:null},{remaining:10,finish:null},{remaining:0,finish:200}]),{index:2,better:true,margin:null});
  // No plan finishes: fewer people left still wins.
  assert.deepEqual(R.recommend([{remaining:40,finish:null},{remaining:5,finish:null}]),{index:1,better:true,margin:null});
  assert.deepEqual(R.recommend([{remaining:0,finish:100}]),{index:0,better:false,margin:null});
});

test('the report page escapes text, keeps only http links and embedded images, and prints',()=>{
  const page=R.html({lang:'ar',dir:'rtl',title:'<b>T</b>',venue:'V & W',generated:'G',printLabel:'Print',
    conclusion:{kicker:'K',headline:'H <script>',lines:['one',null,'two']},
    sections:[
      {title:'Results',table:{head:['Metric','A','B'],rows:[['Last','22:10','22:05']]}},
      {title:'Settings',pairs:[['People','600']]},
      {title:'Maps',images:[{src:'data:image/png;base64,AAAA',caption:'A'},{src:'https://evil.example/x.png',caption:'B'}]},
      {title:'Sources',items:[{text:'Ok',href:'https://example.org/a?b=1&c=2'},{text:'Bad',href:'javascript:alert(1)'},'Plain']}
    ],footer:'F'});
  assert.match(page,/^<!DOCTYPE html>/);
  assert.match(page,/<html lang="ar" dir="rtl">/);
  assert.match(page,/&lt;b&gt;T&lt;\/b&gt;/);
  assert.doesNotMatch(page,/<script/i,'no script tags, so the offline single-file build stays valid');
  assert.match(page,/onclick="print\(\)"/);
  assert.match(page,/<th scope="row">Last<\/th><td>22:10<\/td><td>22:05<\/td>/);
  assert.match(page,/href="https:\/\/example.org\/a\?b=1&amp;c=2"/);
  assert.doesNotMatch(page,/javascript:/);
  assert.match(page,/data:image\/png;base64,AAAA/);
  assert.doesNotMatch(page,/evil\.example/);
  assert.match(page,/@media print/);
  assert.equal((page.match(/<p>/g)||[]).length,2,'empty conclusion lines are skipped');
});

test('report file names are safe and dated',()=>{
  assert.equal(R.fileName('citybranch-report',['hongkong','2026-12-06'],new Date(2026,11,6,9,5)),'citybranch-report-hongkong-2026-12-06-2026-12-06-0905');
  assert.equal(R.fileName('x',['São Paulo/..'],new Date(2026,0,2,3,4)),'x-s-o-paulo-2026-01-02-0304');
});

test('report text exists in all six languages',()=>{
  const keys=Object.keys(I.locales.en).filter(key=>key.startsWith('report'));
  assert.ok(keys.length>=20);
  for(const language of Object.keys(I.names)){
    for(const key of keys){
      assert.ok(I.locales[language][key]?.trim(),language+' '+key);
      if(['zh','ru','ar'].includes(language)&&key!=='reportCsv') assert.notEqual(I.locales[language][key],I.locales.en[key],language+' '+key);
    }
  }
  const lines=dist('future-words.js').split('\n').filter(line=>/^\s+report\w+:\[/.test(line));
  assert.ok(lines.length>=6);
  for(const line of lines){
    const [,key,list]=line.match(/^\s+(\w+):(\[.*\]),\s*$/);
    const values=Function('return '+list)();
    assert.equal(values.length,6,key);
    assert.ok(values.every(value=>typeof value==='string'&&value.trim()),key);
  }
});

test('export buttons are on the page and the report scripts load after the app',()=>{
  const page=dist('index.html');
  for(const id of ['report-export','report-csv','report-status','future-report-export','future-report-csv','future-report-status'])
    assert.match(page,new RegExp('id="'+id+'"'),id);
  const order=['app.js','report.js','report-ui.js','future-report.js','future-toronto-ui.js'].map(file=>page.indexOf('src="./'+file));
  assert.ok(order.every(index=>index>0),'all scripts present');
  assert.deepEqual([...order].sort((a,b)=>a-b),order);
  for(const file of ['report.js','report-ui.js','future-report.js']) assert.doesNotMatch(dist(file),/<\/script/i,file);
});

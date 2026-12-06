const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const I=require('../dist/i18n.js');

const read=file=>fs.readFileSync(path.join(__dirname,'../dist',file),'utf8');
const html=read('index.html');

// The outer HTML of the element whose opening tag contains `marker`, matching nested tags of the same name.
function element(marker){
  const start=html.indexOf(marker);
  assert.ok(start>=0,marker);
  const open=html.lastIndexOf('<',start);
  const tag=html.slice(open+1).match(/^\w+/)[0];
  const pattern=new RegExp(`<(/?)${tag}\\b`,'g');
  pattern.lastIndex=open;
  let depth=0,match;
  while((match=pattern.exec(html))){
    depth+=match[1]?-1:1;
    if(!depth)return html.slice(open,html.indexOf('>',match.index)+1);
  }
  throw new Error('unclosed '+marker);
}

test('advanced tools are folded under the results, away from the main flow',()=>{
  const advanced=element('id="advanced-analysis"');
  assert.match(advanced,/^<details class="advanced-analysis" id="advanced-analysis">/,'closed by default');
  for(const id of ['branch-form','advisor-options','stress-form','peak-buttons','share-copy'])
    assert.ok(advanced.includes(`id="${id}"`),id+' is inside advanced analysis');
  for(const id of ['scenario-form','intervention-form','workspace','metrics','demo-story'])
    assert.ok(!advanced.includes(`id="${id}"`),id+' stays in the main flow');
  assert.ok(html.indexOf('id="metrics"')<html.indexOf('id="advanced-analysis"'),'results come first');
});

test('advanced analysis tabs each control one pane and start on timeline C',()=>{
  const tabs=[...html.matchAll(/<button type="button" role="tab" id="([\w-]+)" aria-controls="([\w-]+)" aria-selected="(\w+)"/g)];
  assert.equal(tabs.length,3);
  assert.deepEqual(tabs.map(tab=>tab[3]),['true','false','false']);
  for(const [,id,pane] of tabs){
    const panel=element(`id="${pane}"`);
    assert.match(panel,new RegExp(`role="tabpanel" id="${pane}" aria-labelledby="${id}"`));
    assert.equal(/^[^>]*\shidden>/.test(panel),pane!=='advanced-pane-branch',pane);
  }
});

test('the advisor no longer relies on its own fold',()=>{
  const app=read('app-advanced.js');
  assert.doesNotMatch(app,/\$\('advisor'\)\.open/);
  assert.match(app,/showAdvanced\('advisor',false\)/,'a B advisor run selects the tab without unfolding it');
  assert.match(html,/<section class="advisor" id="advisor"/);
});

test('Future events keeps assumptions folded and the run button visible',()=>{
  const advanced=element('id="future-advanced"');
  assert.match(advanced,/^<details class="future-advanced" id="future-advanced">/);
  for(const id of ['future-people','future-gates','future-fleet-a','future-fleet-c','future-redirect-c'])
    assert.ok(advanced.includes(`id="${id}"`),id);
  for(const id of ['future-city','future-scenario','future-date','future-time','future-run'])
    assert.ok(!advanced.includes(`id="${id}"`),id+' stays visible');
  const replay=element('id="future-replay-fold"');
  assert.ok(replay.includes('id="future-replay-play"')&&replay.includes('id="future-replay-map"'));
  const sources=element('id="future-sources-fold"');
  assert.ok(sources.includes('id="future-trains"'));
  assert.ok(!sources.includes('permission of Metrolinx'),'the Metrolinx notice stays visible');
  assert.ok(!sources.includes('id="future-local-coverage"'),'coverage limits stay visible');
});

test('Future events runs the default plans when it opens',()=>{
  const ui=read('future-toronto-ui.js');
  const open=ui.slice(ui.indexOf('async function open()'),ui.indexOf('function changed()'));
  assert.match(open,/runDefaults\(\)/);
  assert.match(ui,/defaults-note'\)\.hidden=!automatic/);
  // A field that fails validation inside nested folds opens every fold around it.
  assert.match(ui,/fields=fields\.parentElement\.closest\('details'\)/);
});

test('new folding text has all six languages',()=>{
  for(const key of ['advancedAnalysis','advancedAnalysisHint','advancedTabBranch','advancedTabAdvisor','advancedTabReview'])
    for(const language of Object.keys(I.names))
      assert.ok(I.locales[language][key]?.trim(),key+' '+language);
  const ui=read('future-toronto-ui.js');
  for(const key of ['advancedAssumptions','advancedSummary','defaultsNote','replayFold']){
    const line=ui.split('\n').find(row=>row.trimStart().startsWith(key+':['));
    assert.ok(line,key);
    const values=Function('return '+line.trim().replace(/^\w+:/,'').replace(/,$/,''))();
    assert.equal(values.length,6,key);
    assert.ok(values.every(value=>value.trim()),key);
  }
});

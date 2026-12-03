'use strict';

const $ = id => document.getElementById(id);
const mapRegion = $('maps');
const transport = {play:$('play'),timeline:$('timeline'),clock:$('clock'),elapsed:$('elapsed'),speed:$('speed')};
let config = CityEngine.parse($('scenario').value,'scenario');
let people = CityEngine.population(config.people);
let baseline = CityEngine.simulate(config,people);
let variant = null;
let cards = [];
let selected = null;
let time = 0;
let playing = false;
let lastTick = 0;
let frameRequest = 0;
let llmEnabled = false;

function clock(seconds) {
  return [Math.floor(seconds/3600)%24,Math.floor(seconds/60)%60,Math.floor(seconds)%60]
    .map(value=>String(value).padStart(2,'0')).join(':');
}
function duration(seconds) {
  return Math.floor(seconds/60)+' 分 '+String(seconds%60).padStart(2,'0')+' 秒';
}
function setFeedback(message, error=false) {
  $('feedback').textContent=message;
  $('feedback').classList.toggle('error',error);
}
function createCard(run,index) {
  const element=document.createElement('article');
  const name=index?'调整方案':'原始场景';
  element.className='map-card'+(index?' variant':'');
  element.innerHTML='<div class="map-viewport"><canvas role="img"></canvas><div class="map-badge"></div><div class="weather"></div></div><div class="queues" aria-label="站点实时排队人数"></div><div class="inspector" hidden></div>';
  element.querySelector('canvas').setAttribute('aria-label',name+'的 2.5D 城市动态示意图');
  element.querySelector('.map-badge').textContent=(index?'B / ':'A / ')+name;
  element.querySelector('.weather').textContent=run.config.rain?'☂ 降雨':'☼ 晴朗';
  const viewport=element.querySelector('.map-viewport');
  const queues=element.querySelector('.queues');
  const queueButtons=[],pins=[];
  CityEngine.stations.forEach((station,i)=>{
    for(const [parent,buttons,style] of [[viewport,pins,'map-pin'],[queues,queueButtons,'queue']]){
      const button=document.createElement('button');
      button.type='button';button.className=style;
      const label=document.createElement('span');label.textContent=station.name;
      button.append(label,document.createElement('strong'));
      button.addEventListener('click',()=>{
        selected=selected===i?null:i;
        render();
      });
      parent.append(button);buttons.push(button);
    }
  });
  mapRegion.append(element);
  const map=new CityMap(element.querySelector('canvas'),pins);
  return {element,map,run,inspector:element.querySelector('.inspector'),queueButtons,pins};
}
function rebuild() {
  mapRegion.replaceChildren();
  mapRegion.classList.toggle('compare',Boolean(variant));
  cards=[createCard(baseline,0)];
  if(variant) cards.push(createCard(variant,1));
  transport.timeline.max=Math.max(1,endTime());
  renderMetrics();
  render();
}
function endTime() {
  return Math.max(baseline.duration,variant?.duration || 0);
}
function inspect(run,index,time,frame) {
  const station=CityEngine.stations[index];
  const queue=frame.queues[index];
  const next=CityEngine.nextBus(run,index,time+1);
  const cleared=run.cleared[index];
  const soon=next===null?'本站没有车辆':'预计 '+duration(Math.max(0,next-time))+' 后下一辆车到站';
  const detail=queue>0 ? (next===null?'排队积压，本站没有车辆可接走乘客。':
    queue>run.config.capacity?'当前排队人数超过一辆车的座位数，需要等待多班车。':'观众已到站，正等待下一班接驳车。') :
    cleared!==null && time>=cleared?'本站队伍已清空。':'目前没有排队，观众可能仍在步行途中。';
  return station.name+' · '+run.config.fleet[index]+' 辆车 × '+run.config.capacity+' 座 · '+soon+'。'+detail;
}
function render() {
  const t=Math.floor(time);
  const finished=t>=endTime();
  transport.timeline.value=t;
  transport.timeline.setAttribute('aria-valuetext',clock(config.start+t));
  transport.clock.value=clock(config.start+t);
  transport.elapsed.textContent='+'+clock(t).slice(3);
  transport.play.textContent=playing?'Ⅱ':'▶';
  transport.play.setAttribute('aria-label',playing?'暂停':finished?'重新播放':'播放');
  $('run-status').textContent=finished?'模拟结束':playing?'模拟中':t?'已暂停':'就绪';
  $('live-dot').classList.toggle('active',playing);
  for(const card of cards){
    const frame=card.run.frames[Math.min(card.run.duration,t)];
    card.map.draw(card.run,Math.min(time,card.run.duration));
    frame.queues.forEach((count,i)=>{
      for(const button of [card.queueButtons[i],card.pins[i]]){
        button.lastElementChild.textContent=count+' 人';
        button.setAttribute('aria-pressed',String(selected===i));
      }
    });
    card.inspector.hidden=selected===null;
    if(selected!==null) card.inspector.textContent=inspect(card.run,selected,Math.min(t,card.run.duration),frame);
  }
}
function renderMetrics() {
  const finish=run=>run.lastBoard===null ? (run.remaining?'未完成':'无接驳乘客') : clock(run.config.start+run.lastBoard);
  const first=run=>{
    const candidates=run.cleared.map((t,i)=>({t,i})).filter(x=>x.t!==null).sort((a,b)=>a.t-b.t);
    if(!candidates.length) return '未清空';
    return candidates.filter(x=>x.t===candidates[0].t).map(x=>CityEngine.stations[x.i].name).join('、');
  };
  const diff=variant && baseline.lastBoard!==null && variant.lastBoard!==null ? baseline.lastBoard-variant.lastBoard : null;
  const boardDelta=diff===null?'':diff===0?'两组同时完成':(diff>0?'提前 ':'延后 ')+duration(Math.abs(diff));
  const peakDifference=variant?baseline.peakTotal-variant.peakTotal:0;
  const rows=[
    ['最后一位观众上接驳车',finish(baseline),variant&&finish(variant),boardDelta],
    ['最先清空的站点',first(baseline),variant&&first(variant),''],
    ['全城排队峰值',baseline.peakTotal+' 人',variant&&variant.peakTotal+' 人',variant&&peakDifference?(peakDifference>0?'减少 ':'增加 ')+Math.abs(peakDifference)+' 人':''],
    ['接驳车运送人数',baseline.shuttleDemand-baseline.remaining,variant&&variant.shuttleDemand-variant.remaining,'']
  ];
  const items=rows.map(([label,a,b,delta])=>{
    const card=document.createElement('div');
    card.className='metric';
    const title=document.createElement('p'),value=document.createElement('strong'),note=document.createElement('small');
    title.textContent=label;value.textContent=variant?a+' → '+b:a;note.textContent=delta || (variant?'A 原始 · B 调整':'A 原始');
    card.append(title,value,note);
    return card;
  });
  $('metrics').replaceChildren(...items);
}
function tick(now) {
  frameRequest=0;
  if(!playing) return;
  if(lastTick) time=Math.min(endTime(),time+Math.min(now-lastTick,100)*Number(transport.speed.value)/1000);
  lastTick=now;
  if(time>=endTime()) setPlaying(false);
  else {render();frameRequest=requestAnimationFrame(tick);}
}
function setPlaying(active) {
  playing=active;
  lastTick=0;
  if(frameRequest) cancelAnimationFrame(frameRequest);
  frameRequest=playing?requestAnimationFrame(tick):0;
  render();
}
function configSummary(c) {
  return c.people+' 人 · '+(c.rain?'降雨':'晴朗')+' · 地铁'+(c.metro?'开放':'关闭')+' · 接驳车 '+c.fleet.join(' / ')+' 辆（中央 / 东门 / 北门）';
}
async function parseInput(text,kind,base) {
  if(llmEnabled){
    const response=await fetch('/api/parse',{
      method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text,kind,base}),
      signal:AbortSignal.timeout(16000)
    });
    const payload=await response.json();
    if(!response.ok) throw new Error(payload.error || 'LLM 解析失败。');
    return CityEngine.validate(payload.config);
  }
  return CityEngine.parse(text,kind,base);
}
async function submit(event,kind) {
  event.preventDefault();
  const buttons=document.querySelectorAll('.command button');
  buttons.forEach(button=>button.disabled=true);
  try {
    const isScenario=kind==='scenario';
    const input=$(kind).value.trim();
    if(!input) throw new Error('请输入一句话。');
    const next=await parseInput(input,kind,isScenario?CityEngine.defaults:config);
    if(isScenario){
      config=next;
      people=CityEngine.population(config.people);
      baseline=CityEngine.simulate(config,people);
      variant=null;
    } else {
      if(next.people!==config.people || next.start!==config.start) throw new Error('对比分支使用同一批观众与散场时间。请在场景输入框修改这两个条件。');
      variant=CityEngine.simulate(next,people);
    }
    time=0;
    rebuild();
    setPlaying(true);
    setFeedback((isScenario?'A / ':'B / ')+configSummary(next)+(llmEnabled?' · LLM 已解析':''));
  } catch(error) {
    setFeedback(error.name==='TimeoutError'?'解析超时，请重试。':error.message,true);
  } finally {
    buttons.forEach(button=>button.disabled=false);
  }
}
$('scenario-form').addEventListener('submit',event=>submit(event,'scenario'));
$('intervention-form').addEventListener('submit',event=>submit(event,'intervention'));
transport.play.addEventListener('click',()=>{
  if(time>=endTime()) time=0;
  setPlaying(!playing);
});
$('reset').addEventListener('click',()=>{time=0;setPlaying(false);});
transport.timeline.addEventListener('input',()=>{
  time=Number(transport.timeline.value);setPlaying(false);
});
transport.speed.addEventListener('change',()=>{lastTick=0;});
$('model').addEventListener('click',()=>$('model-dialog').showModal());
new ResizeObserver(()=>render()).observe(mapRegion);
if(location.protocol==='http:' || location.protocol==='https:'){
  fetch('/api/status').then(response=>response.ok?response.json():null)
    .then(status=>{llmEnabled=status?.llm===true;}).catch(()=>{});
}
rebuild();
setFeedback('A / '+configSummary(config));

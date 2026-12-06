'use strict';
// Interface motion (GSAP): result cards, folds, tabs and changed numbers.
// Only presentation: nothing here touches the simulation or its timing.
// With "reduce motion" turned on, or without GSAP, every call simply leaves the final state.
const CityMotion=(()=>{
  const root=typeof window!=='undefined'?window:globalThis;
  const engine=()=>root.gsap||null;
  const reduced=()=>Boolean(root.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  const allowed=()=>Boolean(engine())&&!reduced();
  const rtl=()=>root.document?.documentElement.dir==='rtl';
  const FAST=.22, ENTER=.38, EASE='power2.out';

  // Fade and lift an element (or its children, staggered) into place.
  function enter(target,{y=10,x=0,stagger=0,delay=0}={}){
    if(!target||!allowed())return null;
    const gsap=engine();
    gsap.killTweensOf(target);
    return gsap.fromTo(target,{autoAlpha:0,y,x:rtl()?-x:x},
      {autoAlpha:1,y:0,x:0,duration:ENTER,ease:EASE,stagger,delay,overwrite:'auto',clearProps:'opacity,visibility,transform'});
  }
  // A short accent glow on a value that just changed.
  function flash(target){
    if(!target||!allowed())return null;
    return engine().fromTo(target,{backgroundColor:'rgba(242,251,148,.22)'},
      {backgroundColor:'rgba(242,251,148,0)',duration:1.1,ease:'power1.out',overwrite:'auto',clearProps:'backgroundColor'});
  }
  // True when `key` differs from the last key seen for this element. The first key only primes it,
  // so the page's first render never animates.
  function changed(element,key){
    if(!element)return false;
    const previous=element.dataset.motionKey;
    element.dataset.motionKey=key;
    return previous!==undefined&&previous!==key;
  }
  // Height of a <details> with only its summary showing.
  function closedHeight(details){
    const summary=details.querySelector(':scope>summary');
    const style=getComputedStyle(details), summaryStyle=getComputedStyle(summary);
    const px=value=>parseFloat(value)||0;
    return summary.getBoundingClientRect().height+px(summaryStyle.marginTop)+px(summaryStyle.marginBottom)+
      px(style.paddingTop)+px(style.paddingBottom)+px(style.borderTopWidth)+px(style.borderBottomWidth);
  }
  function setFold(details,open){
    if(!allowed()){delete details.dataset.motion;details.open=open;return null;}
    const gsap=engine();
    gsap.killTweensOf(details);
    const from=details.getBoundingClientRect().height;
    details.dataset.motion=open?'opening':'closing';
    if(open)details.open=true;
    const to=open?details.scrollHeight+(details.offsetHeight-details.clientHeight):closedHeight(details);
    const body=[...details.children].filter(child=>child.tagName!=='SUMMARY');
    const tl=gsap.timeline({onComplete(){
      delete details.dataset.motion;
      if(!open)details.open=false;
      gsap.set(details,{clearProps:'height,overflow'});
    }});
    tl.fromTo(details,{height:from,overflow:'hidden'},{height:to,duration:FAST+.06,ease:'power2.inOut'});
    if(open&&body.length)tl.fromTo(body,{autoAlpha:0,y:-4},{autoAlpha:1,y:0,duration:FAST,ease:EASE,stagger:.03,clearProps:'opacity,visibility,transform'},'<.06');
    return tl;
  }
  // Animate a <details> open and closed instead of letting it snap.
  function fold(details){
    const summary=details?.querySelector(':scope>summary');
    if(!summary||details.dataset.motionFold)return;
    details.dataset.motionFold='1';
    summary.addEventListener('click',event=>{
      if(!allowed())return;
      event.preventDefault();
      const wanted=details.dataset.motion==='closing'?true:details.dataset.motion==='opening'?false:!details.open;
      setFold(details,wanted);
    });
  }
  function init(){
    if(!root.document)return;
    for(const details of document.querySelectorAll('details.advanced-analysis,details.future-advanced,details.future-replay-fold,details.future-sources-fold,details.incident-panel'))fold(details);
  }
  return {allowed,reduced,enter,flash,changed,fold,setFold,init};
})();
if(typeof module!=='undefined') module.exports=CityMotion;
else CityMotion.init();

/* Original cover and scroll narrative. No dependency; order logic remains separate. */
const motionPreference=matchMedia('(prefers-reduced-motion: reduce)');
const object=document.querySelector('#book-object');
const turn=document.querySelector('#book-turn');
const zoom=document.querySelector('#book-zoom');
const caption=document.querySelector('#book-caption');
const dialog=document.querySelector('#cover-dialog');
const preview=document.querySelector('#cover-preview');
const previewCaption=document.querySelector('#cover-view-caption');
let side='front';
const covers={front:{image:'/assets/book-front.webp',label:'الغلاف الأمامي الأصلي'},back:{image:'/assets/book-back.webp',label:'الغلاف الخلفي الأصلي'}};
function selectCover(which){
 if(!covers[which])return;
 preview.src=covers[which].image;
 preview.alt=covers[which].label;
 previewCaption.textContent=covers[which].label;
 dialog.querySelectorAll('[data-cover-view]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.coverView===which)));
}
if(object&&turn&&zoom&&dialog){
 document.querySelector('.book-controls').hidden=false;
 turn.addEventListener('click',()=>{
  side=side==='front'?'back':'front';
  object.classList.toggle('is-turned',side==='back');
  object.querySelector('.book-front').setAttribute('aria-hidden',String(side==='back'));
  object.querySelector('.book-back').setAttribute('aria-hidden',String(side==='front'));
  turn.setAttribute('aria-pressed',String(side==='back'));
  turn.querySelector('span').textContent=side==='back'?'العودة إلى الأمام':'اقلب الغلاف';
  caption.textContent=covers[side].label;
 });
 zoom.addEventListener('click',()=>{selectCover(side);dialog.showModal()});
 dialog.querySelectorAll('[data-cover-view]').forEach(button=>button.addEventListener('click',()=>selectCover(button.dataset.coverView)));
}
const journey=document.querySelector('.journey');
const stage=document.querySelector('.journey-stage');
const steps=[...document.querySelectorAll('.journey-step')];
const clamp=(n,min,max)=>Math.min(max,Math.max(min,n));
let frame=0;
function updateChapter(){
 frame=0;
 if(!journey||!stage||!steps.length)return;
 const h=innerHeight||1;
 const bounds=journey.getBoundingClientRect();
 if(bounds.bottom<0||bounds.top>h)return;
 const anchor=h*.53;
 let best=0;
 let distance=Infinity;
 steps.forEach((step,i)=>{
  const b=step.getBoundingClientRect();
  const d=b.top<=anchor&&b.bottom>=anchor?0:Math.abs((b.top+b.bottom)/2-anchor);
  if(d<distance){distance=d;best=i}
 });
 stage.dataset.active=String(best);
 steps.forEach((step,i)=>step.classList.toggle('active',i===best));
 const first=steps[0].getBoundingClientRect(),last=steps.at(-1).getBoundingClientRect();
 const progress=clamp((anchor-first.top)/Math.max(1,last.bottom-first.top),.09,1);
 journey.style.setProperty('--journey-progress',motionPreference.matches?'1':progress.toFixed(3));
}
function schedule(){if(!frame)frame=requestAnimationFrame(updateChapter)}
if(journey&&stage){
 window.addEventListener('scroll',schedule,{passive:true});
 window.addEventListener('resize',schedule,{passive:true});
 motionPreference.addEventListener?.('change',schedule);
 schedule();
}

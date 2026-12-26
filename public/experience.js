/* Motion is isolated from the order and admin flow. All content is visible without JS. */
const hero = document.querySelector('.hero');
const story = document.querySelector('.story');
const quote = document.querySelector('.quote-band');
const header = document.querySelector('.site-header');
const stage = document.querySelector('.hero-book');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const fine = matchMedia('(hover: hover) and (pointer: fine) and (min-width: 741px)');
const clamp = (n,min,max)=>Math.min(max,Math.max(min,n));
let pending = 0;
let pointer = null;
let frame = 0;
let sections = [];
const chapterLinks = [...document.querySelectorAll('#main-nav a[href^="#"]')];
const chapterSections = chapterLinks.map(l=>({link:l,section:document.querySelector(l.getAttribute('href'))})).filter(x=>x.section);
const setVar=(el,name,value)=>{if(el)el.style.setProperty(name,value)};
const resetPointer=()=>{
 pointer=null;stage?.classList.remove('is-tracking');
 for(const p of ['--water-x','--water-y','--book-y','--book-x'])setVar(hero,p,'0px');
 for(const p of ['--book-rx','--book-ry'])setVar(hero,p,'0deg');
};
function updatePage(){
 pending=0;
 const viewport=innerHeight||1, doc=document.documentElement;
 const scroll=window.scrollY||doc.scrollTop;
 const extent=Math.max(1,doc.scrollHeight-viewport);
 setVar(doc,'--reading',String(clamp(scroll/extent,0,1)));
 header?.classList.toggle('is-scrolled',scroll>24);
 const line=Math.min(viewport*.34,240);
 let active=null;
 for(const item of chapterSections){const b=item.section.getBoundingClientRect();if(b.top<=line&&b.bottom>line)active=item.link}
 for(const item of chapterSections){if(item.link===active)item.link.setAttribute('aria-current','location');else item.link.removeAttribute('aria-current')}
 if(reduced.matches){
   setVar(hero,'--lake-scroll','0px');setVar(hero,'--book-scroll','0px');setVar(story,'--story-drift','0px');setVar(quote,'--quote-drift','0px');return;
 }
 if(hero){const b=hero.getBoundingClientRect();if(b.bottom>0&&b.top<viewport){
  const d=clamp(-b.top,0,b.height);setVar(hero,'--lake-scroll',Math.round(d*.11)+'px');setVar(hero,'--book-scroll',Math.round(d*.045)+'px');
 }}
 if(story){const b=story.getBoundingClientRect();if(b.bottom>0&&b.top<viewport)setVar(story,'--story-drift',Math.round(clamp((viewport*.5-(b.top+b.height*.5))*.045,-26,26))+'px')}
 if(quote){const b=quote.getBoundingClientRect();if(b.bottom>0&&b.top<viewport)setVar(quote,'--quote-drift',Math.round(clamp((viewport*.5-(b.top+b.height*.5))*.07,-38,38))+'px')}
}
const schedule=()=>{if(!pending)pending=requestAnimationFrame(updatePage)};
function pointerFrame(){
 frame=0;if(!pointer||reduced.matches||!fine.matches||!hero){resetPointer();return}
 const rect=hero.getBoundingClientRect();if(rect.bottom<0||rect.top>innerHeight){resetPointer();return}
 const x=clamp((pointer.x-rect.left)/rect.width*2-1,-1,1),y=clamp((pointer.y-rect.top)/rect.height*2-1,-1,1);
 setVar(hero,'--water-x',(-x*9).toFixed(1)+'px');setVar(hero,'--water-y',(-y*5).toFixed(1)+'px');
 setVar(hero,'--book-x',(x*7).toFixed(1)+'px');setVar(hero,'--book-y',(y*6).toFixed(1)+'px');
 setVar(hero,'--book-rx',(-y*3).toFixed(1)+'deg');setVar(hero,'--book-ry',(x*6).toFixed(1)+'deg');
}
hero?.addEventListener('pointermove',e=>{
 if(e.pointerType==='touch'||reduced.matches||!fine.matches)return;
 pointer={x:e.clientX,y:e.clientY};stage?.classList.add('is-tracking');
 if(!frame)frame=requestAnimationFrame(pointerFrame)
},{passive:true});
hero?.addEventListener('pointerleave',resetPointer,{passive:true});
window.addEventListener('scroll',schedule,{passive:true});
window.addEventListener('resize',()=>{schedule();if(!fine.matches)resetPointer()},{passive:true});
document.addEventListener('visibilitychange',()=>{if(document.hidden)resetPointer();else schedule()});
fine.addEventListener?.('change',()=>{resetPointer();schedule()});
let observer;
function setupReveals(){
 if(observer)observer.disconnect();
 document.documentElement.classList.toggle('motion-capable',!reduced.matches);
 if(reduced.matches){
  resetPointer();document.querySelectorAll('.is-entering').forEach(x=>x.classList.remove('is-entering'));schedule();return;
 }
 if(!('IntersectionObserver' in window))return;
 sections=[...document.querySelectorAll('.story-copy,.story-art,.quote-band,.editions,.author-copy,.author-art')];
 observer=new IntersectionObserver(entries=>{
   for(const entry of entries)if(entry.isIntersecting){
      entry.target.classList.add('is-entering');
      observer.unobserve(entry.target);
   }
 },{threshold:.14});
 for(const section of sections){
  if(section.matches('.story-copy,.story-art,.author-copy,.author-art'))section.classList.add('scene-reveal');
  if(!section.classList.contains('is-entering'))observer.observe(section);
 }
}
reduced.addEventListener?.('change',setupReveals);
setupReveals();schedule();


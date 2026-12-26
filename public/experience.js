/* Quiet motion: section navigation + reading progress, not decorative effects on every element. */
const hero=document.querySelector('.hero');
const header=document.querySelector('.site-header');
const water=document.querySelector('.hero-water');
const storyArt=document.querySelector('.story-art img');
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const links=[...document.querySelectorAll('#main-nav a[href^="#"]')].map(link=>({link,section:document.querySelector(link.getAttribute('href'))})).filter(x=>x.section);
const progress=document.querySelector('.reading-progress');
let pending=0;
const clamp=(v,min,max)=>Math.min(max,Math.max(min,v));
function update(){pending=0;const doc=document.documentElement,y=window.scrollY,h=innerHeight||1;const fraction=clamp(y/Math.max(1,doc.scrollHeight-h),0,1);if(progress)progress.style.transform=`scaleX(${fraction})`;header?.classList.toggle('is-scrolled',y>24);for(const {link,section} of links){const r=section.getBoundingClientRect();if(r.top<=h*.32&&r.bottom>h*.32)link.setAttribute('aria-current','location');else link.removeAttribute('aria-current')}
 if(!reduced.matches&&hero&&water){const b=hero.getBoundingClientRect();if(b.bottom>0&&b.top<h)water.style.transform=`translate3d(0,${Math.round(clamp(-b.top,0,b.height)*.065)}px,0) scale(1.045)`}else if(water)water.style.removeProperty('transform');
 if(storyArt&&!reduced.matches){const b=storyArt.parentElement.getBoundingClientRect();if(b.bottom>0&&b.top<h)storyArt.style.transform=`translate3d(0,${Math.round(clamp((h*.5-(b.top+b.height*.5))*.035,-16,16))}px,0) scale(1.02)`}else if(storyArt)storyArt.style.removeProperty('transform');}
function schedule(){if(!pending)pending=requestAnimationFrame(update)}
window.addEventListener('scroll',schedule,{passive:true});window.addEventListener('resize',schedule,{passive:true});reduced.addEventListener?.('change',schedule);schedule();

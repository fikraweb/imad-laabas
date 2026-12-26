/* Native scrolling, measured sticky-header offset and one frame per scroll. */
const doc=document.documentElement;
const hero=document.querySelector('.hero');
const header=document.querySelector('.site-header');
const water=document.querySelector('.hero-water');
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const links=[...document.querySelectorAll('#main-nav a[href^="#"]')].map(link=>({link,section:document.querySelector(link.getAttribute('href'))})).filter(x=>x.section);
const progress=document.querySelector('.reading-progress');
let pending=0,headerHeight=0,lastActive=null;
const clamp=(v,min,max)=>Math.min(max,Math.max(min,v));
function measureHeader(){
 const height=header?.offsetHeight||0;
 if(height!==headerHeight){headerHeight=height;doc.style.setProperty('--site-header-h',height+'px')}
 schedule();
}
function update(){
 pending=0;
 const y=window.scrollY,h=window.innerHeight||1,max=Math.max(0,doc.scrollHeight-h);
 const marker=headerHeight+Math.min(150,h*.21);
 let current=null;
 for(const item of links){if(item.section.getBoundingClientRect().top<=marker)current=item.link}
 if(y>=max-4&&max>0)current=links.at(-1)?.link||current;
 const heroRect=hero?.getBoundingClientRect();
 const moving=heroRect&&heroRect.bottom>0&&heroRect.top<h&&!reduced.matches;
 if(progress)progress.style.transform=`scaleX(${max?clamp(y/max,0,1):0})`;
 header?.classList.toggle('is-scrolled',y>24);
 if(current!==lastActive){for(const {link} of links){if(link===current)link.setAttribute('aria-current','location');else link.removeAttribute('aria-current')}lastActive=current}
 if(water){if(moving)water.style.transform=`translate3d(0,${Math.round(clamp(-heroRect.top,0,heroRect.height)*.045)}px,0) scale(1.045)`;else if(reduced.matches)water.style.removeProperty('transform')}
}
function schedule(){if(!pending)pending=requestAnimationFrame(update)}
window.addEventListener('scroll',schedule,{passive:true});
window.addEventListener('resize',measureHeader,{passive:true});
window.addEventListener('hashchange',schedule);
window.addEventListener('pageshow',measureHeader);
reduced.addEventListener?.('change',schedule);
if('ResizeObserver' in window&&header)new ResizeObserver(measureHeader).observe(header);
measureHeader();

/* A single restrained introduction per edition, never gate visibility or scrolling. */
if('IntersectionObserver' in window&&!reduced.matches){
 const reveal=new IntersectionObserver(entries=>{for(const entry of entries){if(entry.isIntersecting){reveal.unobserve(entry.target);if(!reduced.matches)entry.target.animate([{opacity:.72,transform:'translateY(10px)'},{opacity:1,transform:'translateY(0)'}],{duration:360,easing:'cubic-bezier(.2,.8,.2,1)'})}}},{threshold:.23});
 document.querySelectorAll('.edition').forEach(row=>reveal.observe(row));
}

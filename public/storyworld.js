/* The real PDF covers rotate with the drag; keyboard and reduced-motion users remain supported. */
const book=document.querySelector('#book-scene');
const object=document.querySelector('#book-object');
const status=document.querySelector('#book-status');
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
let turns=0,gesture=null;
const clamp=(n,min,max)=>Math.min(max,Math.max(min,n));
function backSide(){return Math.abs(turns)%2===1}
function showSide(){const back=backSide();object.classList.toggle('is-turned',back);object.querySelector('.book-front').setAttribute('aria-hidden',String(back));object.querySelector('.book-back').setAttribute('aria-hidden',String(!back));book.setAttribute('aria-pressed',String(back));status.textContent=back?'الغلاف الخلفي':'الغلاف الأمامي'}
function rotation(deg){if(!reduced.matches)object.style.transform=`rotateY(${deg}deg)`;else object.style.removeProperty('transform')}
function settle(direction=0,instant=false){if(direction)turns+=direction;book.classList.remove('is-dragging');object.classList.toggle('no-motion',instant||reduced.matches);rotation(turns*180);showSide();if(instant&&!reduced.matches){void object.offsetWidth;object.classList.remove('no-motion')}}
function renderedAngle(){if(reduced.matches)return turns*180;const transform=getComputedStyle(object).transform;if(transform==='none')return turns*180;try{const m=new DOMMatrixReadOnly(transform),raw=Math.atan2(m.m31,m.m11)*180/Math.PI;return raw+Math.round((turns*180-raw)/360)*360}catch{return turns*180}}
if(book&&object){
 let didDrag=false;
 book.addEventListener('pointerdown',e=>{if(e.button!==0||gesture)return;gesture={id:e.pointerId,x:e.clientX,y:e.clientY,base:renderedAngle(),t:performance.now(),moving:false,last:e.clientX};didDrag=false;book.setPointerCapture(e.pointerId)});
 book.addEventListener('pointermove',e=>{if(!gesture||e.pointerId!==gesture.id)return;const dx=e.clientX-gesture.x,dy=e.clientY-gesture.y;if(!gesture.moving){if(Math.abs(dx)<8)return;if(Math.abs(dy)>Math.abs(dx)*1.2)return;gesture.base=renderedAngle();gesture.moving=true;didDrag=true;book.classList.add('is-dragging')}gesture.last=e.clientX;rotation(gesture.base+clamp(dx/Math.max(140,book.clientWidth)*180,-180,180))});
 function end(e,cancelled=false){if(!gesture||e.pointerId!==gesture.id)return;const g=gesture;gesture=null;const dx=e.clientX-g.x,dt=Math.max(1,performance.now()-g.t);const enough=Math.abs(dx)>Math.min(68,book.clientWidth*.24)||Math.abs(dx)>24&&Math.abs(dx)/dt>.45;settle(!cancelled&&g.moving&&enough?(dx>0?1:-1):0);if(book.hasPointerCapture(e.pointerId))book.releasePointerCapture(e.pointerId);if(cancelled)didDrag=true;}
 book.addEventListener('pointerup',e=>end(e));book.addEventListener('pointercancel',e=>end(e,true));book.addEventListener('lostpointercapture',()=>{if(gesture){gesture=null;settle(0)}});
 book.addEventListener('click',()=>{if(didDrag){didDrag=false;return}settle(1)});
 book.addEventListener('keydown',e=>{if(['Enter',' ','ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();settle(e.key==='ArrowLeft'?-1:1,true)}});
 reduced.addEventListener?.('change',()=>settle(0,true));showSide();
}

const dialog=document.querySelector('#edition-gallery');
const image=document.querySelector('#gallery-image');
const caption=document.querySelector('#gallery-caption');
const titles=['classic','collector','both'];
const tabs=[...dialog.querySelectorAll('[data-photo]')];
const photos={
 classic:{src:'/assets/book-classic.webp',width:768,height:1191,alt:'الغلاف الأمامي للنسخة العادية',caption:'الغلاف الأمامي للنسخة العادية'},
 collector:{src:'/assets/book-gold.webp',width:900,height:1401,alt:'الغلاف الأمامي للنسخة الخاصة بالطابع الذهبي',caption:'الغلاف الأمامي للنسخة الخاصة'},
 both:{src:'/assets/editions.webp',width:1600,height:1234,alt:'صورة حقيقية للنسختين العادية والخاصة جنبًا إلى جنب',caption:'صورة النسختين كما تبدوان في الواقع'}
};
let current=0,gesture=null;
function display(photo){
 const item=photos[photo];if(!item)return;
 current=titles.indexOf(photo);
 image.width=item.width;image.height=item.height;image.alt=item.alt;image.src=item.src;caption.textContent=item.caption;
 tabs.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.photo===photo)));
}
function advance(delta){display(titles[(current+delta+titles.length)%titles.length])}
document.querySelectorAll('[data-gallery]').forEach(trigger=>trigger.addEventListener('click',()=>{
 display(trigger.dataset.gallery);dialog.showModal();dialog.scrollTop=0;
}));
tabs.forEach(tab=>tab.addEventListener('click',()=>display(tab.dataset.photo)));
const viewer=dialog.querySelector('.cover-gallery');
viewer.addEventListener('pointerdown',e=>{if(e.button===0)gesture={id:e.pointerId,x:e.clientX,y:e.clientY}});
viewer.addEventListener('pointerup',e=>{if(!gesture||gesture.id!==e.pointerId)return;const dx=e.clientX-gesture.x,dy=e.clientY-gesture.y;gesture=null;if(Math.abs(dx)>42&&Math.abs(dx)>Math.abs(dy)*1.35)advance(dx>0?1:-1)});
viewer.addEventListener('pointercancel',()=>{gesture=null});
viewer.addEventListener('pointerleave',()=>{gesture=null});
dialog.addEventListener('keydown',e=>{if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();advance(e.key==='ArrowRight'?1:-1)}});
dialog.addEventListener('close',()=>{gesture=null});

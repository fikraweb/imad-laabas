const dialog=document.querySelector('#edition-gallery');
const image=document.querySelector('#gallery-image');
const caption=document.querySelector('#gallery-caption');
const title=document.querySelector('#gallery-title');
const tabs=[...dialog.querySelectorAll('[data-photo]')];
const fronts={
 classic:{src:'/assets/book-classic.webp',width:768,height:1191,alt:'الغلاف الأمامي للنسخة العادية',name:'النسخة العادية'},
 collector:{src:'/assets/book-gold.webp',width:900,height:1401,alt:'الغلاف الأمامي للنسخة الخاصة بالطابع الذهبي',name:'النسخة الخاصة'}
};
let edition='classic';
function display(photo){
 const item=photo==='both'?{src:'/assets/editions.webp',width:1600,height:1234,alt:'صورة حقيقية للنسختين العادية والخاصة جنبًا إلى جنب'}:fronts[edition];
 image.width=item.width;image.height=item.height;image.alt=item.alt;image.src=item.src;
 caption.textContent=photo==='both'?'صورة النسختين كما تبدوان في الواقع':'الغلاف الأمامي الأصلي';
 tabs.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.photo===photo)));
}
document.querySelectorAll('[data-gallery]').forEach(trigger=>trigger.addEventListener('click',()=>{
 edition=trigger.dataset.gallery;
 if(!fronts[edition])return;
 title.textContent=fronts[edition].name;
 display('front');
 dialog.showModal();
 dialog.scrollTop=0;
}));
tabs.forEach(tab=>tab.addEventListener('click',()=>display(tab.dataset.photo)));

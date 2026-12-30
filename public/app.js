import {mailbox} from './mailbox.js';
import {quantityLimit} from './quantity.js';

import {applyContent} from './editorial.js';
import {installCart} from './cart.js';
import {deliveredEditionPrice} from './pricing.js';
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const money=v=>new Intl.NumberFormat('ar-MA',{style:'decimal',maximumFractionDigits:2}).format(v/100)+' د.م.';
const names={classic:'النسخة العادية',collector:'نسخة الكاتب'};
const statuses={new:'تم تسجيل الطلب',awaiting_transfer:'في انتظار التحويل البنكي',transfer_submitted:'في انتظار التحقق من التحويل',confirmed:'تم تأكيد الطلب',shipped:'تم الشحن',delivered:'تم التسليم',cancelled:'تم الإلغاء'};
let cfg=null,selected=null,toastTimer;
async function api(path,opts={}){let response=await fetch(path,{...opts,headers:{...(opts.body instanceof FormData?{}:{'content-type':'application/json'}),...(opts.headers||{})}});let data;try{data=await response.json()}catch{throw new Error('تعذر الاتصال بالخادم. حاول مجددًا.')}if(!response.ok)throw new Error(data.error||'تعذر إتمام العملية.');return data}
const el=(tag,text,cls)=>{const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e};
const notify=t=>{const box=$('#toast');box.textContent=t;box.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>box.classList.remove('show'),2600)};
const menuBtn=$('#menu'),navDialog=$('#navigation-dialog');
let menuFrame=0;const siteHeader=menuBtn.closest('header');
const readingProgress=document.querySelector('.reading-progress');
function updateMenuCompact(){menuFrame=0;siteHeader.classList.toggle('is-compact',scrollY>180);const max=document.documentElement.scrollHeight-innerHeight;readingProgress.style.setProperty('--reading',Math.max(0,Math.min(1,max>0?scrollY/max:0)))}
function requestMenuUpdate(){if(!menuFrame)menuFrame=requestAnimationFrame(updateMenuCompact)}
window.addEventListener('scroll',requestMenuUpdate,{passive:true});window.addEventListener('resize',requestMenuUpdate,{passive:true});updateMenuCompact();
let menuEntry=null;
menuBtn.addEventListener('click',()=>{
 if(navDialog.open||menuEntry)return;
 menuEntry=crypto.randomUUID();
 history.pushState({novelMenu:menuEntry},'');
 syncMenuSection();navDialog.showModal();menuBtn.setAttribute('aria-expanded','true');
});
window.addEventListener('popstate',()=>{
 if(!menuEntry||history.state?.novelMenu===menuEntry)return;
 menuEntry=null;
 if(navDialog.open)navDialog.close();
 menuBtn.focus({preventScroll:true});
});
navDialog.addEventListener('close',()=>{
 menuBtn.setAttribute('aria-expanded','false');
 if(menuEntry&&history.state?.novelMenu===menuEntry)history.back();
});
$$('#main-nav a[href^="#"]').forEach(link=>link.addEventListener('click',event=>{
 if(event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
 event.preventDefault();
 const target=$(link.hash);
 if(!target)return;
 const same=location.hash===link.hash;
 if(!same) {history.replaceState(null,'',link.hash);menuEntry=null}
 navDialog.close();
 requestAnimationFrame(()=>{target.focus({preventScroll:true});target.scrollIntoView()});
}));
const navAnchors=$$('#main-nav a[href^="#"]');
function selectNavScene(link){
 if(!link)return;
 navDialog.dataset.section=link.hash.slice(1);
 navDialog.querySelector('.nav-chapter').textContent=link.querySelector('span:last-child').textContent;
}
function syncMenuSection(){
 const atEnd=scrollY+innerHeight>=document.documentElement.scrollHeight-8;
 const active=atEnd?navAnchors.at(-1):navAnchors.filter(link=>document.getElementById(link.hash.slice(1)).getBoundingClientRect().top<=innerHeight*.45).at(-1)||navAnchors[0];
 for(const link of navAnchors){if(link===active)link.setAttribute('aria-current','location');else link.removeAttribute('aria-current')}
 selectNavScene(active);
}
for(const link of navAnchors){
 link.addEventListener('pointerenter',()=>selectNavScene(link));
 link.addEventListener('focus',()=>selectNavScene(link));
}
$('#year').textContent=new Date().getFullYear();
$$('dialog').forEach(d=>{d.querySelector('[data-close]').addEventListener('click',()=>d.close());d.addEventListener('click',e=>{if(e.target!==d||(d.id==='order-dialog'&&orderSubmitting)||(d.id==='cart-dialog'&&d.dataset.busy==='true'))return;
 if(d===navDialog||d.id==="cart-dialog"){
  const r=d.getBoundingClientRect();
  if(e.clientX>=r.left&&e.clientX<=r.right&&e.clientY>=r.top&&e.clientY<=r.bottom)return;
 }
 d.close()})});
function setDialogError(s,t=''){$(s).textContent=t}
function priceFor(v){return cfg?.products?.[v]?.price??null}
function stockFor(v){return cfg?.products?.[v]?.stock??null}
// Public preview stays in the browser when the seller has not confirmed prices.
// The production server still requires orders_enabled and complete payment settings.
let currentStep=0,publicDemo=false,orderSubmitting=false;
const orderForm=$('#order-form'),orderDialog=$('#order-dialog'),deliveryKeys=['name','phone','city','email','address','dedication'];
const fieldLabels={email:'البريد الإلكتروني',dedication:'اسم الإهداء',name:'الاسم الكامل',phone:'رقم الهاتف',city:'المدينة',address:'عنوان التوصيل'};
const sampleData={dedication:'',name:'اسم تجريبي',email:'reader@example.test',phone:'0600000000',city:'مدينة تجريبية',address:'عنوان تجريبي لا يستخدم للتوصيل'};
function demoAvailable(){return Boolean(cfg&&!cfg.canOrder&&cfg.prices_provisional)}
function editionReady(edition){return Boolean(cfg&&((cfg.canOrder&&cfg.cart_ready)||demoAvailable())&&priceFor(edition)>0&&stockFor(edition)!==0)}
function renderConfig(){
 const mail=orderForm.elements.email,collect=cfg?.email_required===true&&cfg.canOrder;
 mail.disabled=!collect;mail.required=!!collect;mail.closest('label').hidden=!collect;
 applyContent(cfg.content||{},names);
 const preview=$('#preview-note'),isDemo=demoAvailable();preview.hidden=!(cfg.preview||isDemo);
 preview.textContent=cfg.preview?'معاينة محلية؛ الطلبات هنا تجريبية ومنفصلة عن البيع الحقيقي.':'الطلب متاح للتجربة فقط. لا تُحفظ بيانات ولا تُحصّل مبالغ.';
 $$('[data-price]').forEach(x=>{
  const total=deliveredEditionPrice(priceFor(x.dataset.price),cfg.shipping);
  x.textContent=total===null?'يُحدّد لاحقًا':new Intl.NumberFormat('ar-MA',{maximumFractionDigits:2}).format(total/100)+' درهم';
  const note=$('[data-price-included="'+x.dataset.price+'"]');
  note.hidden=total===null;
  if(total!==null)note.textContent=cfg.shipping===0?'التوصيل مجاني':'التوصيل مشمول في السعر';
 });
 $('#edition-delivery-note').hidden=!Object.keys(cfg.products||{}).some(k=>deliveredEditionPrice(priceFor(k),cfg.shipping)!==null);
 $$('[data-order]').forEach(b=>{const edition=b.dataset.order,stock=stockFor(edition),ready=editionReady(edition);b.disabled=!ready;b.textContent=stock===0?'نفدت النسخة':ready?'اطلب الآن':'سيتاح الطلب قريبًا';
 b.setAttribute('aria-label',ready?'اطلب الآن: '+names[edition]:b.textContent+' - '+names[edition]);
});
 $$('[data-stock]').forEach(x=>{const stock=stockFor(x.dataset.stock),low=stock!==null&&stock<=5;x.hidden=!low;x.textContent=low?(stock===0?'نفدت النسخة':'تبقّى '+stock+' نسخة'):'';x.classList.toggle('stock-low',low)});
 window.dispatchEvent(new CustomEvent('store:catalog',{detail:cfg}));
}
async function loadConfig(){try{cfg=await api('/api/catalog');renderConfig();return true}catch(e){cfg=null;$$('[data-price]').forEach(x=>x.textContent='يُحدّد لاحقًا');$$('[data-price-included]').forEach(x=>x.hidden=true);$('#edition-delivery-note').hidden=true;$$('[data-order]').forEach(b=>{b.disabled=true;b.textContent='تعذر تحميل معلومات الطلب'});notify('تعذر تحميل معلومات الطلب. أعد تحميل الصفحة.');return false}}loadConfig();
window.addEventListener('focus',()=>loadConfig());
function maxQuantity(){return Math.max(1,quantityLimit(stockFor(selected)))}
function quantityValue(){const q=Number(orderForm.elements.quantity.value);return Number.isInteger(q)?Math.min(maxQuantity(),Math.max(1,q)):1}
function recalc(){
 const q=quantityValue(),p=priceFor(selected)||0,ship=cfg?.shipping??0;
 $('#subtotal').textContent=money(p*q);
 $('#shipping').textContent=money(ship);
 const totalLabel=money(p*q+ship);
 $('#total').textContent=totalLabel;$('#order-total').textContent=(publicDemo?'المجموع التجريبي: ':'المجموع: ')+totalLabel;
 $('#summary-quantity').textContent=q===1?'نسخة واحدة':q===2?'نسختان':q+' نسخ';
 $('#quantity-minus').disabled=q<=1;$('#quantity-plus').disabled=q>=maxQuantity();
}
function setOrderEdition(edition){
 if(!editionReady(edition)||orderSubmitting)return;selected=edition;orderForm.elements.edition.value=edition;orderForm.elements.quantity.max=String(maxQuantity());orderForm.elements.quantity.value=String(quantityValue());
 $('#order-cover').src=edition==='collector'?'/assets/official-signed.webp':'/assets/official-paper.webp';
 $('#selected-edition').textContent=names[edition];
 $('#selected-payment').textContent=edition==='classic'?'الدفع عند الاستلام':'التحويل البنكي قبل الشحن';
 $('#payment-note').textContent=publicDemo?(edition==='classic'?'في البيع الحقيقي، تدفع المبلغ عند الاستلام. هذه تجربة فقط.':'في البيع الحقيقي، تظهر معلومات التحويل بعد التأكيد. لا تحول أي مبلغ أثناء التجربة.'):(edition==='classic'?'الدفع عند الاستلام: ادفع المجموع عند استلام طلبك.':'بعد التأكيد، تظهر معلومات التحويل وإرفاق الإثبات. لن يتم الشحن قبل التحقق من التحويل.');
 $('#summary-payment').textContent=publicDemo?'لا تدفع أي مبلغ خلال المعاينة.':edition==='classic'?'الدفع عند استلام الرواية.':'الشحن بعد التحقق من التحويل البنكي.';
 $$('[data-switch-edition]').forEach(b=>{const key=b.dataset.switchEdition;b.disabled=!editionReady(key);b.setAttribute('aria-pressed',String(key===edition));b.querySelector('small').textContent=priceFor(key)?money(priceFor(key))+(key==='classic'?' · عند الاستلام':' · تحويل بنكي'):'غير متاح حاليا'});
 setDialogError('#order-error');recalc();updateDedicationHint();
}
function validationMessage(key){
 if(orderForm.elements[key].disabled)return '';
 if(key==='dedication'&&orderForm.elements.dedication.disabled)return '';
 const value=orderForm.elements[key].value.trim();
 if(key==='dedication'&&/[<>\p{Cc}\p{Cf}]/u.test(value))return 'أدخل اسمًا صالحًا للإهداء.';
 if(key==='name'&&value.length<2)return 'يرجى إدخال الاسم الكامل.';
 if(key==='email'&&!mailbox(value))return 'أدخل بريدًا إلكترونيًا صالحًا.';
 if(key==='phone'){
  const phone=value.replace(/[٠-٩۰-۹]/g,c=>String(c.charCodeAt(0)-(c.charCodeAt(0)>=0x6f0?0x6f0:0x660))).replace(/[\s()-]/g,'');
  if(!/^\+?\d{8,15}$/.test(phone))return 'يرجى إدخال رقم هاتف صالح.';
 }
 if(key==='city'&&value.length<2)return 'يرجى إدخال المدينة.';
 if(key==='address'&&value.length<4)return 'يرجى إدخال عنوان توصيل واضح.';
 if(value.length>Number(orderForm.elements[key].maxLength)&&orderForm.elements[key].maxLength>0)return 'البيانات أطول من الحد المسموح.';
 return '';
}
function validateField(key){
 const field=orderForm.elements[key],message=validationMessage(key),error=$('#'+key+'-error');
 field.setAttribute('aria-invalid',String(Boolean(message)));if(error)error.textContent=message;
 return message;
}
function clearFieldSummary(){$('#checkout-field-summary').hidden=true;$('#checkout-field-summary').replaceChildren()}
function validateDelivery(){
 if(publicDemo)return true;
 const errors=deliveryKeys.map(key=>[key,validateField(key)]).filter(x=>x[1]);
 const summary=$('#checkout-field-summary');summary.replaceChildren();
 if(!errors.length){summary.hidden=true;return true}
 summary.hidden=false;summary.append(el('strong','يرجى مراجعة المعلومات التالية:'));
 errors.forEach(([key,message])=>{const a=el('a',message);a.href='#'+orderForm.elements[key].id;a.addEventListener('click',e=>{e.preventDefault();orderForm.elements[key].focus()});summary.append(a)});
 summary.focus();return false;
}
deliveryKeys.forEach(key=>{
 const f=orderForm.elements[key];f.addEventListener('blur',()=>{if(!publicDemo&&f.value.trim())validateField(key)});
 f.addEventListener('input',()=>{if(f.getAttribute('aria-invalid')==='true')validateField(key);clearFieldSummary()});
});
function updateDedicationHint(){
 $('#dedication-info').textContent=selected==='classic'?'اسم الشخص الذي تهدي إليه الرواية. الإهداء المكتوب من الكاتب خاص بنسخة الكاتب.':'الاسم الذي ترغب في كتابة الإهداء له.';
}
function syncRecipient(){
 const gift=orderForm.elements.recipient.value==='gift';
 const input=orderForm.elements.dedication;
 $('#dedication-field').hidden=!gift;
 input.disabled=!gift;
 $('#sample-gift').hidden=!gift||!publicDemo;
 if(!gift){input.value='';input.removeAttribute('aria-invalid');$('#dedication-error').textContent='';$('#sample-gift').textContent='تجربة اسم افتراضي للإهداء';clearFieldSummary();}
 updateDedicationHint();
}
orderForm.querySelectorAll('input[name="recipient"]').forEach(r=>r.addEventListener('change',syncRecipient));
$('#sample-gift').onclick=()=>{
 const input=$('#dedication');
 input.value=input.value?'':'اسم تجريبي';
 $('#sample-gift').textContent=input.value?'حذف الاسم التجريبي':'تجربة اسم افتراضي للإهداء';
};
function updateReview(){
 const gift=orderForm.elements.recipient.value==='gift';
 $('#review-recipient').textContent=gift?'هدية لشخص آخر':'لنفسي';
 $('#review-dedication-row').hidden=!gift;
 for(const k of deliveryKeys){const node=$('#review-'+k);if(node)node.textContent=orderForm.elements[k].value.trim()||'—';}
 recalc();
}
function setStep(step,focus=true){
 if(orderSubmitting)return;currentStep=Math.max(0,Math.min(2,step));orderDialog.dataset.checkoutCurrent=String(currentStep);
 $$('[data-checkout-step]').forEach(x=>x.hidden=Number(x.dataset.checkoutStep)!==currentStep);
 $$('[data-step-marker]').forEach(x=>{const n=Number(x.dataset.stepMarker);x.classList.toggle('done',n<currentStep);if(n===currentStep)x.setAttribute('aria-current','step');else x.removeAttribute('aria-current')});
 $('#checkout-back').hidden=currentStep===0;$('#checkout-next').hidden=currentStep===2;$('#submit-order').hidden=currentStep!==2;$('#edit-edition').hidden=currentStep===0;
 if(currentStep===2)updateReview();setDialogError('#order-error');orderDialog.scrollTop=0;
 if(focus)$('#checkout-step-'+(currentStep+1)).focus({preventScroll:true});
}
function nextStep(){
 if(orderSubmitting)return;
 if(currentStep===0){
  if(!editionReady(selected)){setDialogError('#order-error','اختر نسخة متاحة للطلب.');return}
  orderForm.elements.quantity.value=String(quantityValue());recalc();setStep(1);return;
 }
 if(currentStep===1&&validateDelivery())setStep(2);
}
function openOrder(edition){
 if(!editionReady(edition)||orderSubmitting)return;
 publicDemo=demoAvailable();$('#order-body').hidden=false;$('#order-success').hidden=true;$('#order-success').replaceChildren();
 orderForm.reset();orderForm.dataset.key=crypto.randomUUID().replaceAll('-','')+crypto.randomUUID().replaceAll('-','').slice(0,16);$('#sample-gift').textContent='تجربة اسم افتراضي للإهداء';orderForm.elements.quantity.value=1;
 clearFieldSummary();
 deliveryKeys.forEach(key=>{const f=orderForm.elements[key];f.readOnly=publicDemo;f.value=publicDemo?sampleData[key]:'';f.removeAttribute('aria-invalid');const error=$('#'+key+'-error');if(error)error.textContent=''});
 syncRecipient();
 $('#checkout-mode').hidden=!(publicDemo||cfg.preview);$('#checkout-mode').textContent=publicDemo?'طلب تجريبي فقط · لا يتم تسجيل البيانات أو شحن أي طلب.':'معاينة محلية؛ سيتم تسجيل طلب تجريبي فقط.';
 $('#summary-mode').hidden=!(publicDemo||cfg.preview);
 $('#delivery-intro').textContent=publicDemo?'هذه بيانات وهمية جاهزة للمعاينة، ولا يتم إرسال أي معلومات.':'أدخل البيانات التي سيُرسل إليها طلبك.';
 $('#submit-order').textContent=publicDemo?'تأكيد الطلب التجريبي':'تأكيد الطلب';
 setOrderEdition(edition);setStep(0,false);orderDialog.showModal();orderDialog.scrollTop=0;$('#order-title').focus({preventScroll:true});
}
let openingCheckout=false;
$$('[data-order]').forEach(b=>b.addEventListener('click',async()=>{if(openingCheckout)return;openingCheckout=true;try{if(await loadConfig()&&editionReady(b.dataset.order))cart.open(b.dataset.order,b)}finally{openingCheckout=false}}));
$$('[data-switch-edition]').forEach(b=>b.addEventListener('click',()=>setOrderEdition(b.dataset.switchEdition)));
$('#checkout-next').addEventListener('click',nextStep);
$('#checkout-back').addEventListener('click',()=>setStep(currentStep-1));
$$('[data-edit-step]').forEach(b=>b.addEventListener('click',()=>setStep(Number(b.dataset.editStep))));
const quantityInput=orderForm.elements.quantity;
quantityInput.addEventListener('input',recalc);
quantityInput.addEventListener('change',()=>{quantityInput.value=String(quantityValue());recalc()});
$('#quantity-minus').addEventListener('click',()=>{quantityInput.value=String(Math.max(1,quantityValue()-1));recalc()});
$('#quantity-plus').addEventListener('click',()=>{quantityInput.value=String(Math.min(maxQuantity(),quantityValue()+1));recalc()});
function showDemoSuccess(){
 $('#order-body').hidden=true;const container=$('#order-success');container.hidden=false;container.className='success-panel';
 container.replaceChildren(el('h3','اكتملت تجربة الطلب'),el('p','هذه معاينة ناجحة للنموذج فقط. لم يُسجل طلب ولم تُرسل أي بيانات أو مبالغ.','demo-success'));
 const ref=el('div',null,'success-ref');ref.append(el('strong',names[selected]),el('p','الكمية: '+quantityValue()),el('p','التوصيل: '+money(cfg.shipping)),el('p','المجموع التجريبي: '+money((priceFor(selected)||0)*quantityValue()+(cfg.shipping||0))));container.append(ref);
 const close=el('button','العودة إلى الرواية','button primary full');close.type='button';close.addEventListener('click',()=>orderDialog.close());container.append(close);
 container.querySelector('h3').tabIndex=-1;container.querySelector('h3').focus({preventScroll:true});orderDialog.scrollTop=0;
}

function renderBank(bank){const box=el('div',null,'bank-box');if(!bank?.rib){box.append(el('strong','معلومات التحويل لم تُضف بعد.'));return box}box.append(el('strong','معلومات التحويل البنكي'));for(const [label,value] of [['البنك',bank.bank],['المستفيد',bank.holder],['رقم الحساب (RIB)',bank.rib]]){if(value){const line=el('div');const displayed=el('bdi',value);
 if(label==='رقم الحساب (RIB)'){line.className='rib-line';displayed.dir='ltr';displayed.tabIndex=0}
 line.append(el('span',label+': '),displayed);box.append(line)}}return box}
function makeCopyButton(label,value){const b=el('button',label,'button primary');b.type='button';b.addEventListener('click',async()=>{try{await navigator.clipboard.writeText(value);notify('تم النسخ')}catch{notify('انسخ الرابط يدويًا من الحقل')}});return b}
function showSuccess(o){
 $('#order-body').hidden=true;
 const c=$('#order-success');c.hidden=false;c.className='success-box';
 const h=el('h3','تم تأكيد طلبك');h.tabIndex=-1;
 const done=el('button','العودة إلى الرواية','button primary');done.type='button';done.onclick=()=>orderDialog.close();
 c.replaceChildren(h,el('p','الدفع عند الاستلام · '+money(o.total)),el('bdi',o.id),done);h.focus();
}


orderForm.addEventListener('submit',async e=>{
 e.preventDefault();if(orderSubmitting)return;if(currentStep<2){nextStep();return}
 setDialogError('#order-error');
 if(!editionReady(selected)){setDialogError('#order-error','هذه النسخة غير متاحة حاليًا.');return}
 if(publicDemo){showDemoSuccess();return}
 if(!cfg?.canOrder){setDialogError('#order-error','الطلبات الحقيقية غير مفعلة.');return}
 if(deliveryKeys.some(k=>validationMessage(k))){setStep(1);validateDelivery();return}
 orderSubmitting=true;const b=$('#submit-order'),close=orderDialog.querySelector('[data-close]');b.disabled=true;close.disabled=true;$('#checkout-back').disabled=true;$$('[data-edit-step]').forEach(x=>x.disabled=true);b.textContent='جارٍ تسجيل الطلب…';
 try{const data=Object.fromEntries(new FormData(orderForm));data.checkout_key=orderForm.dataset.key;data.quantity=quantityValue();data.expected_total=(priceFor(selected)||0)*data.quantity+(cfg.shipping||0);const o=await api('/api/orders',{method:'POST',body:JSON.stringify(data)});showSuccess(o)}
 catch(err){if(err.message.startsWith('تغيّر مجموع الطلب')){try{cfg=await api('/api/catalog');renderConfig();recalc()}catch{}}setDialogError('#order-error',err.message);$('#order-error').focus()}
 finally{orderSubmitting=false;b.disabled=false;close.disabled=false;$('#checkout-back').disabled=false;$$('[data-edit-step]').forEach(x=>x.disabled=false);b.textContent='تأكيد الطلب'}
});
orderDialog.addEventListener('cancel',e=>{if(orderSubmitting)e.preventDefault()});
// Clear obsolete fragment credentials without fetching or persisting them.
if(/^#track(?:=|$)/i.test(location.hash))history.replaceState(null,'',location.pathname+location.search);
const cart=installCart({copyNames:names,api,notify,money,renderBank,makeCopyButton,getConfig:()=>cfg,reloadConfig:loadConfig});


















// Stage only the visible spread. Every card remains readable without JS.
if ('IntersectionObserver' in window) {
 const reveal = new IntersectionObserver(entries => {
  let delay = 0;
  for (const {target, isIntersecting} of entries) {
   if (!isIntersecting) continue;
   reveal.unobserve(target);
   target.style.setProperty('--arrival', delay + 'ms');
   target.classList.add('in-view');
   delay += 85;
  }
 }, {rootMargin:'0px 0px -5% 0px'});
 $$('.edition-grid > article').forEach(card => reveal.observe(card));
}

// Keep each volume's playhead when the reader leaves the gallery.
const galleryVolumes = document.querySelector('.volumes');
if (galleryVolumes && 'IntersectionObserver' in window) {
 const volumeObserver = new IntersectionObserver(([entry]) => {
  if (entry.isIntersecting) galleryVolumes.classList.add('shelved');
  galleryVolumes.classList.toggle('on-stage', entry.isIntersecting);
 });
 volumeObserver.observe(galleryVolumes);
}

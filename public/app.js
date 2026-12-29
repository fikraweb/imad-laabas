import {applyContent} from './editorial.js';
import {installCart} from './cart.js';
import {deliveredEditionPrice} from './pricing.js';
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const money=v=>new Intl.NumberFormat('ar-MA',{style:'decimal',maximumFractionDigits:2}).format(v/100)+' د.م.';
const names={classic:'النسخة العادية',collector:'نسخة الكاتب'};
const statuses={new:'تم تسجيل الطلب',awaiting_transfer:'في انتظار التحويل البنكي',transfer_submitted:'في انتظار التحقق من التحويل',confirmed:'تم تأكيد الطلب',shipped:'تم الشحن',delivered:'تم التسليم',cancelled:'تم الإلغاء'};
let cfg=null,selected=null,toastTimer,trackContext=null;
async function api(path,opts={}){let response=await fetch(path,{...opts,headers:{...(opts.body instanceof FormData?{}:{'content-type':'application/json'}),...(opts.headers||{})}});let data;try{data=await response.json()}catch{throw new Error('تعذر الاتصال بالخادم. حاول مجددًا.')}if(!response.ok)throw new Error(data.error||'تعذر إتمام العملية.');return data}
const el=(tag,text,cls)=>{const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e};
const notify=t=>{const box=$('#toast');box.textContent=t;box.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>box.classList.remove('show'),2600)};
const menuBtn=$('#menu'),navDialog=$('#navigation-dialog');
let menuFrame=0;const siteHeader=menuBtn.closest('header');
const readingProgress=document.querySelector('.reading-progress');
function updateMenuCompact(){menuFrame=0;siteHeader.classList.toggle('is-compact',scrollY>180);const max=document.documentElement.scrollHeight-innerHeight;readingProgress.style.setProperty('--reading',Math.max(0,Math.min(1,max>0?scrollY/max:0)))}
function requestMenuUpdate(){if(!menuFrame)menuFrame=requestAnimationFrame(updateMenuCompact)}
window.addEventListener('scroll',requestMenuUpdate,{passive:true});window.addEventListener('resize',requestMenuUpdate,{passive:true});updateMenuCompact();
menuBtn.addEventListener('click',()=>{if(!navDialog.open){syncMenuSection();navDialog.showModal();menuBtn.setAttribute('aria-expanded','true')}});
navDialog.addEventListener('close',()=>menuBtn.setAttribute('aria-expanded','false'));
$$('#main-nav a,#main-nav button').forEach(link=>link.addEventListener('click',()=>{
 if(navDialog.open)navDialog.close();
 if(link.matches('a[href^="#"]')){const target=$(link.getAttribute('href'));requestAnimationFrame(()=>target?.focus({preventScroll:true}))}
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
const orderForm=$('#order-form'),orderDialog=$('#order-dialog'),deliveryKeys=['name','phone','city','address','dedication','note'];
const fieldLabels={dedication:'اسم الإهداء',name:'الاسم الكامل',phone:'رقم الهاتف',city:'المدينة',address:'عنوان التوصيل',note:'الملاحظة'};
const sampleData={dedication:'',name:'اسم تجريبي',phone:'0600000000',city:'مدينة تجريبية',address:'عنوان تجريبي لا يستخدم للتوصيل',note:'ملاحظة تجريبية'};
function demoAvailable(){return Boolean(cfg&&!cfg.canOrder&&cfg.prices_provisional)}
function editionReady(edition){return Boolean(cfg&&((cfg.canOrder&&cfg.cart_ready)||demoAvailable())&&priceFor(edition)>0&&stockFor(edition)!==0)}
function renderConfig(){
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
 $$('[data-stock]').forEach(x=>{const stock=stockFor(x.dataset.stock);x.hidden=stock===null;if(stock!==null)x.textContent=stock===0?'نفدت النسخة':stock<=5?'تبقّى '+stock+' نسخة':'متوفرة في المخزون';x.classList.toggle('stock-low',stock!==null&&stock<=5)});
 window.dispatchEvent(new CustomEvent('store:catalog',{detail:cfg}));
}
async function loadConfig(){try{cfg=await api('/api/catalog');renderConfig()}catch(e){$$('[data-price]').forEach(x=>x.textContent='يُحدّد لاحقًا');$$('[data-price-included]').forEach(x=>x.hidden=true);$('#edition-delivery-note').hidden=true;$$('[data-order]').forEach(b=>{b.disabled=true;b.textContent='تعذر تحميل معلومات الطلب'});notify('تعذر تحميل معلومات الطلب. أعد تحميل الصفحة.')}}loadConfig();
function maxQuantity(){return Math.max(1,Math.min(10,stockFor(selected)??10))}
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
 $('#order-cover').src=edition==='collector'?'/assets/edition-signed.svg':'/assets/edition-paper.svg';
 $('#selected-edition').textContent=names[edition];
 $('#selected-payment').textContent=edition==='classic'?'الدفع عند الاستلام':'التحويل البنكي قبل الشحن';
 $('#payment-note').textContent=publicDemo?(edition==='classic'?'في البيع الحقيقي، تدفع المبلغ عند الاستلام. هذه تجربة فقط.':'في البيع الحقيقي، تظهر معلومات التحويل بعد التأكيد. لا تحول أي مبلغ أثناء التجربة.'):(edition==='classic'?'الدفع عند الاستلام: ادفع المجموع عند استلام طلبك.':'بعد التأكيد، تظهر معلومات التحويل وإرفاق الإثبات. لن يتم الشحن قبل التحقق من التحويل.');
 $('#summary-payment').textContent=publicDemo?'لا تدفع أي مبلغ خلال المعاينة.':edition==='classic'?'الدفع عند استلام الرواية.':'الشحن بعد التحقق من التحويل البنكي.';
 $$('[data-switch-edition]').forEach(b=>{const key=b.dataset.switchEdition;b.disabled=!editionReady(key);b.setAttribute('aria-pressed',String(key===edition));b.querySelector('small').textContent=priceFor(key)?money(priceFor(key))+(key==='classic'?' · عند الاستلام':' · تحويل بنكي'):'غير متاح حاليا'});
 setDialogError('#order-error');recalc();updateDedicationHint();
}
function validationMessage(key){
 if(key==='dedication'&&orderForm.elements.dedication.disabled)return '';
 const value=orderForm.elements[key].value.trim();
 if(key==='dedication'&&/[<>\p{Cc}\p{Cf}]/u.test(value))return 'أدخل اسمًا صالحًا للإهداء.';
 if(key==='name'&&value.length<2)return 'يرجى إدخال الاسم الكامل.';
 if(key==='phone'){
  const phone=value.replace(/[٠-٩۰-۹]/g,c=>String(c.charCodeAt(0)-(c.charCodeAt(0)>=0x6f0?0x6f0:0x660))).replace(/[\s()-]/g,'');
  if(!/^\+?\d{8,15}$/.test(phone))return 'يرجى إدخال رقم هاتف صالح.';
 }
 if(key==='city'&&value.length<2)return 'يرجى إدخال المدينة.';
 if(key==='address'&&value.length<4)return 'يرجى إدخال عنوان توصيل واضح.';
 if(key==='note'&&value.length>500)return 'الملاحظة طويلة جدًا.';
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
 $('#review-note-row').hidden=!orderForm.elements.note.value.trim();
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
 orderForm.reset();$('#sample-gift').textContent='تجربة اسم افتراضي للإهداء';$('#order-note').open=false;orderForm.elements.quantity.value=1;
 clearFieldSummary();
 deliveryKeys.forEach(key=>{const f=orderForm.elements[key];f.readOnly=publicDemo;f.value=publicDemo?sampleData[key]:'';f.removeAttribute('aria-invalid');const error=$('#'+key+'-error');if(error)error.textContent=''});
 syncRecipient();
 $('#checkout-mode').hidden=!(publicDemo||cfg.preview);$('#checkout-mode').textContent=publicDemo?'طلب تجريبي فقط · لا يتم تسجيل البيانات أو شحن أي طلب.':'معاينة محلية؛ سيتم تسجيل طلب تجريبي فقط.';
 $('#summary-mode').hidden=!(publicDemo||cfg.preview);
 $('#delivery-intro').textContent=publicDemo?'هذه بيانات وهمية جاهزة للمعاينة، ولا يتم إرسال أي معلومات.':'أدخل البيانات التي سيُرسل إليها طلبك.';
 $('#submit-order').textContent=publicDemo?'تأكيد الطلب التجريبي':'تأكيد الطلب';
 setOrderEdition(edition);setStep(0,false);orderDialog.showModal();orderDialog.scrollTop=0;$('#order-title').focus({preventScroll:true});
}
$$('[data-order]').forEach(b=>b.addEventListener('click',()=>{if(editionReady(b.dataset.order))cart.open(b.dataset.order,b)}));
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
function makeTrackURL(id,token){return location.origin+'/#track='+encodeURIComponent(id)+':'+encodeURIComponent(token)}
function renderBank(bank){const box=el('div',null,'bank-box');if(!bank?.rib){box.append(el('strong','معلومات التحويل لم تُضف بعد.'));return box}box.append(el('strong','معلومات التحويل البنكي'));for(const [label,value] of [['البنك',bank.bank],['المستفيد',bank.holder],['رقم الحساب (RIB)',bank.rib]]){if(value){const line=el('div');line.append(el('span',label+': '),el('bdi',value));box.append(line)}}return box}
function makeCopyButton(label,value){const b=el('button',label,'button primary');b.type='button';b.addEventListener('click',async()=>{try{await navigator.clipboard.writeText(value);notify('تم النسخ')}catch{notify('انسخ الرابط يدويًا من الحقل')}});return b}
function showSuccess(o){$('#order-body').hidden=true;const container=$('#order-success');container.hidden=false;container.className='success-panel';container.replaceChildren(el('h3','تم تسجيل طلبك!'),el('p',o.edition==='classic'?'سنقوم بمتابعة طلبك، وسيتم الدفع عند الاستلام.':'طلبك مسجل، ويرجى إتمام التحويل البنكي ثم إرفاق إثبات التحويل.'));const ref=el('div',null,'success-ref');ref.append(el('strong','رقم الطلب: '),el('bdi',o.id),el('p','ثمن النسخة: '+money(o.price)),el('p','رسوم التوصيل: '+money(o.shipping)),el('p','المجموع: '+money(o.total)));container.append(ref);
if(o.edition==='collector')container.append(renderBank(o.bank),el('p','لن يتم تأكيد الشحن قبل مراجعة التحويل من طرف الإدارة.'));
const url=makeTrackURL(o.id,o.token);const link=el('input');link.value=url;link.readOnly=true;link.dir='ltr';link.setAttribute('aria-label','رابط التتبع الخاص');container.append(el('p','احتفظ برابط التتبع الخاص بك ولا تشاركه مع الآخرين.'),link,makeCopyButton('نسخ رابط التتبع',url));const b=el('button','متابعة حالة الطلب','button gold');b.type='button';b.addEventListener('click',()=>{$('#order-dialog').close();openTrack(o.id,o.token);});container.append(b);$('#order-dialog').scrollTop=0;container.querySelector('h3').tabIndex=-1;container.querySelector('h3').focus({preventScroll:true})}
orderForm.addEventListener('submit',async e=>{
 e.preventDefault();if(orderSubmitting)return;if(currentStep<2){nextStep();return}
 setDialogError('#order-error');
 if(!editionReady(selected)){setDialogError('#order-error','هذه النسخة غير متاحة حاليًا.');return}
 if(publicDemo){showDemoSuccess();return}
 if(!cfg?.canOrder){setDialogError('#order-error','الطلبات الحقيقية غير مفعلة.');return}
 if(deliveryKeys.some(k=>validationMessage(k))){setStep(1);validateDelivery();return}
 orderSubmitting=true;const b=$('#submit-order'),close=orderDialog.querySelector('[data-close]');b.disabled=true;close.disabled=true;$('#checkout-back').disabled=true;$$('[data-edit-step]').forEach(x=>x.disabled=true);b.textContent='جارٍ تسجيل الطلب…';
 try{const data=Object.fromEntries(new FormData(orderForm));data.quantity=quantityValue();data.expected_total=(priceFor(selected)||0)*data.quantity+(cfg.shipping||0);const o=await api('/api/orders',{method:'POST',body:JSON.stringify(data)});showSuccess(o)}
 catch(err){if(err.message.startsWith('تغيّر مجموع الطلب')){try{cfg=await api('/api/catalog');renderConfig();recalc()}catch{}}setDialogError('#order-error',err.message);$('#order-error').focus()}
 finally{orderSubmitting=false;b.disabled=false;close.disabled=false;$('#checkout-back').disabled=false;$$('[data-edit-step]').forEach(x=>x.disabled=false);b.textContent='تأكيد الطلب'}
});
orderDialog.addEventListener('cancel',e=>{if(orderSubmitting)e.preventDefault()});
function openTrack(id='',token=''){const f=$('#track-form');f.elements.id.value=id;f.elements.token.value=token;$('#track-result').replaceChildren();setDialogError('#track-error');if(!$('#track-dialog').open)$('#track-dialog').showModal();if(id&&token)getTrack(id,token)}
$$('[data-track]').forEach(b=>b.addEventListener('click',()=>openTrack()));
async function getTrack(id,token){setDialogError('#track-error');try{const o=await api('/api/orders/track',{method:'POST',body:JSON.stringify({id:id.trim(),token:token.trim()})});trackContext={id:id.trim(),token:token.trim()};if(Array.isArray(o.orders))cart.renderTracking(o,trackContext.token);else renderTrack(o)}catch(e){$('#track-result').replaceChildren();setDialogError('#track-error',e.message)}}
async function prepareProof(file){
 if(!file)return null;if(file.size<=1000000)return file;
 if(file.size>12000000||!['image/jpeg','image/png'].includes(file.type)||typeof createImageBitmap!=='function')throw new Error('الملف كبير جدًا. اختر صورة أو PDF بحجم لا يتجاوز 1 ميغابايت.');
 const bitmap=await createImageBitmap(file);
 try{const canvas=document.createElement('canvas');const ratio=Math.min(1,1600/Math.max(bitmap.width,bitmap.height));canvas.width=Math.max(1,Math.round(bitmap.width*ratio));canvas.height=Math.max(1,Math.round(bitmap.height*ratio));const c=canvas.getContext('2d');if(!c)throw new Error();c.fillStyle='#fff';c.fillRect(0,0,canvas.width,canvas.height);c.drawImage(bitmap,0,0,canvas.width,canvas.height);for(const quality of [.9,.82,.72]){const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',quality));if(blob&&blob.size<=1000000)return new File([blob],'receipt.jpg',{type:'image/jpeg'});}throw new Error('الملف كبير جدًا. اختر صورة أصغر أو ملف PDF لا يتجاوز 1 ميغابايت.')}finally{bitmap.close()}
}
function renderTrack(o){
 const c=$('#track-result');c.replaceChildren();const s=el('div',null,'track-status');s.append(el('h3',statuses[o.status]||'حالة الطلب'),el('p',names[o.edition]+' · '+o.quantity+' نسخة'),el('p','ثمن النسخة: '+money(o.price)),el('p','رسوم التوصيل: '+money(o.shipping)),el('p','المجموع: '+money(o.total)),el('bdi',o.id));if(o.has_receipt)s.append(el('p','✓ تم استلام إثبات التحويل.','receipt-ready'));c.append(s);
 if(o.edition==='collector'&&['awaiting_transfer','transfer_submitted'].includes(o.status)){
 c.append(renderBank(o.bank));const f=el('form',null,'receipt-form');const label=el('label','مرجع التحويل البنكي (اختياري عند إرفاق الإثبات)');const input=el('input');input.name='reference';input.minLength=4;input.maxLength=120;input.value=o.reference||'';label.append(input);
 const fileLabel=el('label','إثبات التحويل البنكي (صورة أو PDF)');const file=el('input');file.type='file';file.name='receipt';file.accept='image/jpeg,image/png,application/pdf';fileLabel.append(file);
 const note=el('p','أرفق إيصال التحويل فقط (حتى 1 ميغابايت بعد ضغط الصورة). لا ترفع كشف الحساب أو بيانات البطاقة. الإثبات متاح للإدارة فقط.','subnote');
 const b=el('button','إرسال إثبات التحويل','button primary full');b.type='submit';
 f.append(el('p','تتحقق الإدارة من التحويل يدويًا قبل تأكيد الشحن.'),label,fileLabel,note,b);
 f.addEventListener('submit',async e=>{e.preventDefault();setDialogError('#track-error');if(!file.files?.[0]&&input.value.trim().length<4){setDialogError('#track-error','يرجى إرفاق الإثبات أو إدخال مرجع التحويل.');return}b.disabled=true;b.textContent='جارٍ الإرسال…';try{let updated;if(file.files?.[0]){const proof=await prepareProof(file.files[0]);const data=new FormData();data.set('id',trackContext.id);data.set('token',trackContext.token);data.set('reference',input.value.trim());data.set('receipt',proof);updated=await api('/api/orders/receipt',{method:'POST',body:data})}else{updated=await api('/api/orders/transfer',{method:'POST',body:JSON.stringify({...trackContext,reference:input.value})})}renderTrack(updated);notify('تم إرسال معلومات التحويل بنجاح')}catch(err){setDialogError('#track-error',err.message||'تعذر إرسال الملف. حاول مجددًا.')}finally{b.disabled=false;b.textContent='إرسال إثبات التحويل'}});
 c.append(f)
 }
}
$('#track-form').addEventListener('submit',e=>{e.preventDefault();const f=e.currentTarget;getTrack(f.elements.id.value,f.elements.token.value)});
const cart=installCart({copyNames:names,api,notify,money,openTrack,renderBank,makeTrackURL,makeCopyButton,getConfig:()=>cfg,reloadConfig:loadConfig});
if(location.hash.startsWith('#track=')){try{const [id,token]=location.hash.slice(7).split(':').map(decodeURIComponent);if(id&&token)openTrack(id,token)}catch{}}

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

const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const money=v=>new Intl.NumberFormat('ar-MA',{style:'decimal',maximumFractionDigits:2}).format(v/100)+' د.م.';
const names={classic:'النسخة العادية',collector:'النسخة الخاصة'};
const statuses={new:'تم تسجيل الطلب',awaiting_transfer:'في انتظار التحويل البنكي',transfer_submitted:'في انتظار التحقق من التحويل',confirmed:'تم تأكيد الطلب',shipped:'تم الشحن',delivered:'تم التسليم',cancelled:'تم الإلغاء'};
let cfg=null,selected=null,toastTimer,trackContext=null;
async function api(path,opts={}){let response=await fetch(path,{...opts,headers:{...(opts.body instanceof FormData?{}:{'content-type':'application/json'}),...(opts.headers||{})}});let data;try{data=await response.json()}catch{throw new Error('تعذر الاتصال بالخادم. حاول مجددًا.')}if(!response.ok)throw new Error(data.error||'تعذر إتمام العملية.');return data}
const el=(tag,text,cls)=>{const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e};
const notify=t=>{const box=$('#toast');box.textContent=t;box.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>box.classList.remove('show'),2600)};
function toggleMenu(open){$('#main-nav').classList.toggle('open',open);$('#menu').setAttribute('aria-expanded',String(open))}
$('#menu').addEventListener('click',()=>toggleMenu(!$('#main-nav').classList.contains('open')));
$$('#main-nav a,#main-nav button').forEach(a=>a.addEventListener('click',()=>{const wasOpen=$('#main-nav').classList.contains('open');toggleMenu(false);if(wasOpen&&a.matches('a[href^="#"]')){const target=$(a.getAttribute('href'));requestAnimationFrame(()=>target?.focus({preventScroll:true}))}}));document.addEventListener('keydown',e=>{if(e.key==='Escape'&&$('#main-nav').classList.contains('open')){toggleMenu(false);$('#menu').focus()}});document.addEventListener('pointerdown',e=>{if($('#main-nav').classList.contains('open')&&!e.target.closest('.site-header'))toggleMenu(false)});
$('#year').textContent=new Date().getFullYear();
$$('dialog').forEach(d=>{d.querySelector('[data-close]').addEventListener('click',()=>d.close());d.addEventListener('click',e=>{if(e.target===d)d.close()})});
function setDialogError(s,t=''){$(s).textContent=t}
function priceFor(v){return cfg?.products?.[v]?.price??null}
function stockFor(v){return cfg?.products?.[v]?.stock??null}
function renderConfig(){const preview=$('#preview-note');preview.hidden=!cfg.preview; const provisional=$('#price-provisional');if(provisional)provisional.hidden=!cfg.prices_provisional; $$('[data-price]').forEach(x=>{const p=priceFor(x.dataset.price);x.textContent=p?new Intl.NumberFormat('ar-MA',{maximumFractionDigits:2}).format(p/100)+' درهم':'يُحدّد لاحقًا'});$$('[data-order]').forEach(b=>{const edition=b.dataset.order,stock=stockFor(edition);const ready=cfg.canOrder&&priceFor(edition)>0&&stock!==0;b.disabled=!ready;b.textContent=stock===0?'نفدت النسخة':ready?'اطلب '+names[edition]:'سيتاح الطلب قريبًا'});$$('[data-stock]').forEach(x=>{const stock=stockFor(x.dataset.stock);x.hidden=stock===null;if(stock!==null)x.textContent=stock===0?'نفدت النسخة':stock<=5?'تبقّى '+stock+' نسخة':'متوفرة في المخزون';x.classList.toggle('stock-low',stock!==null&&stock<=5)})}
async function loadConfig(){try{cfg=await api('/api/catalog');renderConfig()}catch(e){$$('[data-price]').forEach(x=>x.textContent='يُحدّد لاحقًا');$$('[data-order]').forEach(b=>{b.disabled=true;b.textContent='تعذر تحميل معلومات الطلب'});notify('تعذر تحميل معلومات الطلب. أعد تحميل الصفحة.')}}loadConfig();
function editionReady(edition){return Boolean(cfg?.canOrder&&priceFor(edition)>0&&stockFor(edition)!==0)}
function maxQuantity(){return Math.max(1,Math.min(10,stockFor(selected)??10))}
function quantityValue(){const q=Number($('#order-form').elements.quantity.value);return Number.isInteger(q)?Math.min(maxQuantity(),Math.max(1,q)):1}
function recalc(){const q=quantityValue(),p=priceFor(selected)||0,ship=cfg?.shipping??0;
$('#subtotal').textContent=money(p*q);$('#shipping').textContent=ship?money(ship):'مجانًا';$('#total').textContent=money(p*q+ship);$('#order-total').textContent=money(p*q+ship);
$('#quantity-minus').disabled=q<=1;$('#quantity-plus').disabled=q>=maxQuantity()}
function setOrderEdition(edition){if(!editionReady(edition))return;selected=edition;const f=$('#order-form');f.elements.edition.value=edition;f.elements.quantity.max=String(maxQuantity());f.elements.quantity.value=String(quantityValue());
$('#order-cover').src=edition==='collector'?'/assets/book-gold.webp':'/assets/book-classic.webp';$('#selected-edition').textContent=names[edition];$('#selected-payment').textContent=edition==='classic'?'الدفع عند الاستلام':'التحويل البنكي قبل الشحن';$('#payment-note').textContent=edition==='classic'?'الدفع عند الاستلام: ادفع المجموع عند استلام طلبك.':'بعد التأكيد، تظهر معلومات التحويل وإرفاق الإثبات. لن يتم الشحن قبل التحقق من التحويل.';
$$('[data-switch-edition]').forEach(b=>{const key=b.dataset.switchEdition;b.disabled=!editionReady(key);b.setAttribute('aria-pressed',String(key===edition));b.querySelector('small').textContent=priceFor(key)?money(priceFor(key))+(key==='classic'?' · عند الاستلام':' · تحويل بنكي'):'غير متاح حاليا'});
setDialogError('#order-error');recalc()}
function openOrder(edition){if(!editionReady(edition))return;$('#order-body').hidden=false;$('#order-success').hidden=true;$('#order-success').replaceChildren();const f=$('#order-form');f.reset();$('#order-note').open=false;f.elements.quantity.value=1;setOrderEdition(edition);$('#order-dialog').showModal();$('#order-dialog').scrollTop=0;document.getElementById('order-title').focus({preventScroll:true})}
$$('[data-order]').forEach(b=>b.addEventListener('click',()=>openOrder(b.dataset.order)));
$$('[data-switch-edition]').forEach(b=>b.addEventListener('click',()=>setOrderEdition(b.dataset.switchEdition)));
const quantityInput=$('#order-form').elements.quantity;
quantityInput.addEventListener('input',recalc);
quantityInput.addEventListener('change',()=>{quantityInput.value=String(quantityValue());recalc()});
$('#quantity-minus').addEventListener('click',()=>{quantityInput.value=String(Math.max(1,quantityValue()-1));recalc()});
$('#quantity-plus').addEventListener('click',()=>{quantityInput.value=String(Math.min(maxQuantity(),quantityValue()+1));recalc()});
function makeTrackURL(id,token){return location.origin+'/#track='+encodeURIComponent(id)+':'+encodeURIComponent(token)}
function renderBank(bank){const box=el('div',null,'bank-box');if(!bank?.rib){box.append(el('strong','معلومات التحويل لم تُضف بعد.'));return box}box.append(el('strong','معلومات التحويل البنكي'));for(const [label,value] of [['البنك',bank.bank],['المستفيد',bank.holder],['رقم الحساب (RIB)',bank.rib]]){if(value){const line=el('div');line.append(el('span',label+': '),el('bdi',value));box.append(line)}}return box}
function makeCopyButton(label,value){const b=el('button',label,'button primary');b.type='button';b.addEventListener('click',async()=>{try{await navigator.clipboard.writeText(value);notify('تم النسخ')}catch{notify('انسخ الرابط يدويًا من الحقل')}});return b}
function showSuccess(o){$('#order-body').hidden=true;const container=$('#order-success');container.hidden=false;container.className='success-panel';container.replaceChildren(el('h3','تم تسجيل طلبك!'),el('p',o.edition==='classic'?'سنقوم بمتابعة طلبك، وسيتم الدفع عند الاستلام.':'طلبك مسجل، ويرجى إتمام التحويل البنكي ثم إرفاق إثبات التحويل.'));const ref=el('div',null,'success-ref');ref.append(el('strong','رقم الطلب: '),el('bdi',o.id),el('p','المجموع: '+money(o.total)));container.append(ref);
if(o.edition==='collector')container.append(renderBank(o.bank),el('p','لن يتم تأكيد الشحن قبل مراجعة التحويل من طرف الإدارة.'));
const url=makeTrackURL(o.id,o.token);const link=el('input');link.value=url;link.readOnly=true;link.dir='ltr';link.setAttribute('aria-label','رابط التتبع الخاص');container.append(el('p','احتفظ برابط التتبع الخاص بك ولا تشاركه مع الآخرين.'),link,makeCopyButton('نسخ رابط التتبع',url));const b=el('button','متابعة حالة الطلب','button gold');b.type='button';b.addEventListener('click',()=>{$('#order-dialog').close();openTrack(o.id,o.token);});container.append(b);$('#order-dialog').scrollTop=0;container.querySelector('h3').tabIndex=-1;container.querySelector('h3').focus({preventScroll:true})}
$('#order-form').addEventListener('submit',async e=>{e.preventDefault();setDialogError('#order-error');const f=e.currentTarget,b=$('#submit-order');b.disabled=true;b.textContent='جارٍ تسجيل الطلب…';try{const data=Object.fromEntries(new FormData(f));data.quantity=Number(data.quantity);const o=await api('/api/orders',{method:'POST',body:JSON.stringify(data)});showSuccess(o)}catch(err){setDialogError('#order-error',err.message)}finally{b.disabled=false;b.textContent='تأكيد الطلب'}});
function openTrack(id='',token=''){const f=$('#track-form');f.elements.id.value=id;f.elements.token.value=token;$('#track-result').replaceChildren();setDialogError('#track-error');if(!$('#track-dialog').open)$('#track-dialog').showModal();if(id&&token)getTrack(id,token)}
$$('[data-track]').forEach(b=>b.addEventListener('click',()=>openTrack()));
async function getTrack(id,token){setDialogError('#track-error');try{const o=await api('/api/orders/track',{method:'POST',body:JSON.stringify({id:id.trim(),token:token.trim()})});trackContext={id:id.trim(),token:token.trim()};renderTrack(o)}catch(e){$('#track-result').replaceChildren();setDialogError('#track-error',e.message)}}
async function prepareProof(file){
 if(!file)return null;if(file.size<=1000000)return file;
 if(file.size>12000000||!['image/jpeg','image/png'].includes(file.type)||typeof createImageBitmap!=='function')throw new Error('الملف كبير جدًا. اختر صورة أو PDF بحجم لا يتجاوز 1 ميغابايت.');
 const bitmap=await createImageBitmap(file);
 try{const canvas=document.createElement('canvas');const ratio=Math.min(1,1600/Math.max(bitmap.width,bitmap.height));canvas.width=Math.max(1,Math.round(bitmap.width*ratio));canvas.height=Math.max(1,Math.round(bitmap.height*ratio));const c=canvas.getContext('2d');if(!c)throw new Error();c.fillStyle='#fff';c.fillRect(0,0,canvas.width,canvas.height);c.drawImage(bitmap,0,0,canvas.width,canvas.height);for(const quality of [.9,.82,.72]){const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',quality));if(blob&&blob.size<=1000000)return new File([blob],'receipt.jpg',{type:'image/jpeg'});}throw new Error('الملف كبير جدًا. اختر صورة أصغر أو ملف PDF لا يتجاوز 1 ميغابايت.')}finally{bitmap.close()}
}
function renderTrack(o){
 const c=$('#track-result');c.replaceChildren();const s=el('div',null,'track-status');s.append(el('h3',statuses[o.status]||'حالة الطلب'),el('p',names[o.edition]+' · '+o.quantity+' نسخة'),el('p','المجموع: '+money(o.total)),el('bdi',o.id));if(o.has_receipt)s.append(el('p','✓ تم استلام إثبات التحويل.','receipt-ready'));c.append(s);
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
if(location.hash.startsWith('#track=')){try{const [id,token]=location.hash.slice(7).split(':').map(decodeURIComponent);if(id&&token)openTrack(id,token)}catch{}}

// Mixed cart: browser persists quantities only; personal data is kept in the current form.
const $=s=>document.querySelector(s);
const $$=s=>[...document.querySelectorAll(s)];
const editions=['collector','classic'];
const copyNames={collector:'نسخة الكاتب',classic:'النسخة العادية'};
const artwork={collector:'/assets/edition-signed.svg',classic:'/assets/edition-paper.svg'};
const paymentNames={collector:'التحويل البنكي قبل الشحن',classic:'الدفع عند الاستلام'};
const statusNames={new:'تم تسجيل الطلب',awaiting_transfer:'في انتظار التحويل البنكي',transfer_submitted:'في انتظار التحقق من التحويل',confirmed:'تم التأكيد',shipped:'تم الشحن',delivered:'تم التسليم',cancelled:'تم الإلغاء'};
const storageKey='imad-cart-10-9';
const contactFields=['name','phone','city','address','note'];
const demoData={name:'اسم تجريبي',phone:'0600000000',city:'مدينة تجريبية',address:'عنوان تجريبي لا يستخدم للتوصيل',note:''};
const el=(tag,text,cls)=>{const node=document.createElement(tag);if(text!==null&&text!==undefined)node.textContent=text;if(cls)node.className=cls;return node};
const button=(text,fn,cls='cart-secondary')=>{const b=el('button',text,cls);b.type='button';b.addEventListener('click',fn);return b};
const validQty=v=>Number.isInteger(v)&&v>=0&&v<=10?v:0;
function loadCart(){try{const s=JSON.parse(localStorage.getItem(storageKey)||'{}');return {collector:validQty(s?.collector),classic:validQty(s?.classic)}}catch{return {collector:0,classic:0}}}
function saveCart(c){try{localStorage.setItem(storageKey,JSON.stringify({collector:c.collector,classic:c.classic}))}catch{}}
const newKey=()=>Array.from(crypto.getRandomValues(new Uint8Array(24)),x=>x.toString(16).padStart(2,'0')).join('');
const normalizedPhone=v=>v.replace(/[٠-٩۰-۹]/g,c=>String(c.charCodeAt(0)-(c.charCodeAt(0)>=0x6f0?0x6f0:0x660))).replace(/[\s()-]/g,'');
export function installCart({api,notify,money,openTrack,renderBank,makeTrackURL,makeCopyButton,getConfig,reloadConfig}){
 const cartDialog=$('#cart-dialog'),form=$('#cart-form'),countBadge=$('#cart-count'),trigger=$('#cart-button');
 let quantities=loadCart(),copies={collector:[],classic:[]},step=0,busy=false,key=null,publicDemo=false;
 const config=()=>getConfig();
 const demo=()=>Boolean(config()&&!config().canOrder&&config().prices_provisional);
 const isEnabled=()=>Boolean(config()&&(demo()||(config().canOrder&&config().cart_ready)));
 const price=k=>config()?.products?.[k]?.price||0;
 const limit=k=>Math.min(10,Math.max(0,config()?.products?.[k]?.stock??10));
 const count=()=>editions.reduce((n,k)=>n+quantities[k],0);
 const sum=()=>{const shipping=count()?(config()?.shipping||0):0,cod=price('classic')*quantities.classic+(quantities.classic?shipping:0),transfer=price('collector')*quantities.collector+(!quantities.classic?shipping:0);return {cod,transfer,shipping,total:cod+transfer}};
 const available=()=>isEnabled()&&count()>0&&editions.every(k=>!quantities[k]||(price(k)>0&&quantities[k]<=limit(k)));
 function setError(message=''){const e=$('#cart-error');e.textContent=message;e.hidden=!message;if(message)e.focus({preventScroll:true})}
 function badge(){countBadge.textContent=String(count());trigger.setAttribute('aria-label','سلة المشتريات، '+count()+' نسخ');trigger.hidden=Boolean(config()?.canOrder&&!config()?.cart_ready);trigger.setAttribute('aria-expanded',String(cartDialog.open))}
 function setQty(k,amount){
  if(busy||!editions.includes(k))return;
  quantities[k]=Math.max(0,Math.min(10,Math.trunc(amount)));
  if(copies[k].length>quantities[k])copies[k].length=quantities[k];
  while(copies[k].length<quantities[k])copies[k].push({recipient:'self',dedication:''});
  saveCart(quantities);badge();renderTotals();
 }
 function add(k){
  if(!isEnabled()||!editions.includes(k)||!price(k))return;
  if(quantities[k]>=limit(k)){notify('تم بلوغ الكمية المتاحة لهذه النسخة');return}
  setQty(k,quantities[k]+1);
  notify('أضيفت '+copyNames[k]+' إلى السلة · '+count()+' نسخ');
  trigger.classList.remove('cart-pulse');requestAnimationFrame(()=>trigger.classList.add('cart-pulse'));
 }
 function renderLines(focusEdition='',focusKind=''){
  const c=$('#cart-lines');c.replaceChildren();
  const empty=!count();$('#cart-empty').hidden=!empty;
  for(const k of editions){
   const row=el('article',null,'cart-line');row.dataset.edition=k;
   const cover=el('img');cover.src=artwork[k];cover.alt='';cover.width=1349;cover.height=2100;cover.loading='lazy';
   const text=el('div',null,'cart-line-copy');
   const title=el('h4',copyNames[k]),meta=el('p',paymentNames[k]),unit=el('strong',price(k)?money(price(k)):'غير متاح');
   text.append(title,meta,unit);
   const controls=el('div',null,'cart-quantity');controls.setAttribute('aria-label','كمية '+copyNames[k]);
   const minus=button('−',()=>{setQty(k,quantities[k]-1);renderLines(k,'minus')},'cart-stepper');minus.disabled=quantities[k]===0;minus.dataset.action='minus';minus.setAttribute('aria-label','حذف نسخة من '+copyNames[k]);
   const value=el('output',String(quantities[k]));value.setAttribute('aria-label','الكمية');
   const plus=button('+',()=>{add(k);renderLines(k,'plus')},'cart-stepper');plus.disabled=!isEnabled()||!price(k)||quantities[k]>=limit(k);plus.dataset.action='plus';plus.setAttribute('aria-label','إضافة نسخة من '+copyNames[k]);
   controls.append(minus,value,plus);
   const cost=el('div',null,'cart-line-cost');cost.append(el('small','المجموع'),el('b',money(price(k)*quantities[k])));
   if(quantities[k]>limit(k)){cost.append(el('p','المتاح: '+limit(k),'cart-warning'))}
   row.append(cover,text,controls,cost);if(!quantities[k])row.classList.add('cart-line-zero');c.append(row);
  }
  renderTotals();
  if(focusEdition){const hit=c.querySelector('[data-edition="'+focusEdition+'"] [data-action="'+focusKind+'"]');if(hit&&!hit.disabled)hit.focus({preventScroll:true});else c.querySelector('[data-edition="'+focusEdition+'"] button:not(:disabled)')?.focus({preventScroll:true})}
 }
 function renderTotals(){
  const b=$('#cart-breakdown');b.replaceChildren();for(const k of editions){if(!quantities[k])continue;const r=el('div',null,'cart-pay-row');r.append(el('span',copyNames[k]+' × '+quantities[k]),el('b',money(price(k)*quantities[k])));b.append(r)}
  const s=sum();$('#cart-shipping').textContent=s.shipping?money(s.shipping):'مشمول في السعر';$('#cart-total').textContent=money(s.total);
  $('#cart-transfer-row').hidden=!quantities.collector;$('#cart-cod-row').hidden=!quantities.classic;$('#cart-transfer').textContent=money(s.transfer);$('#cart-cod').textContent=money(s.cod);
  $('#cart-payment-hint').textContent=quantities.collector?(quantities.classic?'يُشحن الطلب بعد مراجعة تحويل نسخة الكاتب. النسخة العادية تُدفع عند الاستلام.':'يُشحن الطلب بعد مراجعة التحويل البنكي.'):'التوصيل مشمول في الطلب، ولا يُحسب لكل نسخة.';
  $('#cart-next').disabled=!available()||busy;$('#cart-submit').disabled=!available()||busy;
  if(!count())$('#cart-next').textContent='اختر نسختك أولًا';
  else if(!available())$('#cart-next').textContent='راجع الكميات المتاحة';
  else $('#cart-next').textContent=step===0?'متابعة إلى التوصيل ←':'مراجعة الطلب ←';
 }
 function renderGifts(){
  const c=$('#cart-gifts');c.replaceChildren();
  for(const k of editions){
   if(!quantities[k])continue;
   const group=el('fieldset',null,'cart-gift-group');group.append(el('legend',copyNames[k]+' · '+quantities[k]+' نسخ'));
   copies[k].length=Math.min(copies[k].length,quantities[k]);
   for(let n=0;n<quantities[k];n++){
    if(!copies[k][n])copies[k][n]={recipient:'self',dedication:''};
    const cpy=copies[k][n],box=el('div',null,'cart-gift-copy'),check=el('input');check.type='checkbox';check.checked=cpy.recipient==='gift';check.id='copy-gift-'+k+'-'+n;
    const label=el('label',null,'cart-gift-check');label.htmlFor=check.id;label.append(check,el('span','النسخة '+(n+1)+' · هدية لشخص آخر'));
    const details=el('div',null,'cart-dedication'),nameLabel=el('label','اسم المُهدى إليه (اختياري)'),input=el('input');input.maxLength=80;input.value=cpy.dedication;input.autocomplete='off';input.id='copy-name-'+k+'-'+n;nameLabel.htmlFor=input.id;nameLabel.append(input);
    input.readOnly=publicDemo;details.hidden=!check.checked;input.disabled=!check.checked;
    check.setAttribute('aria-controls',input.id);
    check.addEventListener('change',()=>{cpy.recipient=check.checked?'gift':'self';if(!check.checked){cpy.dedication='';input.value=''}details.hidden=!check.checked;input.disabled=!check.checked;setError()});
    input.addEventListener('input',()=>{cpy.dedication=input.value;input.setCustomValidity('')});
    details.append(nameLabel);
    if(publicDemo)details.append(button('استخدام اسم تجريبي',()=>{input.value=input.value?'':'اسم تجريبي';cpy.dedication=input.value},'cart-secondary cart-demo-name'));
    box.append(label,details);group.append(box);
   }
   c.append(group);
  }
 }
 function validateDelivery(){
  let first=null;
  for(const k of contactFields){const f=form.elements[k],value=f.value.trim(),min=Number(f.minLength||0);let error='';if(k!=='note'&&value.length<Math.max(1,min))error='يرجى إدخال المعلومات المطلوبة.';if(k==='phone'&&!/^\+?\d{8,15}$/.test(normalizedPhone(value)))error='يرجى إدخال رقم هاتف صالح.';if(value.length>Number(f.maxLength))error='البيانات أطول من الحد المسموح.';f.setCustomValidity(error);if(error&&!first)first=f}
  for(const k of editions)for(let n=0;n<quantities[k];n++){
   const c=copies[k][n],f=$('#copy-name-'+k+'-'+n);if(c.recipient==='gift'&&f){const error=c.dedication.length>80||/[<>\p{Cc}\p{Cf}]/u.test(c.dedication)?'أدخل اسمًا صالحًا للإهداء.':'';f.setCustomValidity(error);if(error&&!first)first=f}
  }
  if(first){first.reportValidity();first.focus();return false}return true;
 }
 for(const k of contactFields)form.elements[k].addEventListener('input',e=>{e.currentTarget.setCustomValidity('');setError()});
 function review(){
  const container=$('#cart-review');container.replaceChildren();
  const delivery=el('div',null,'cart-review-box');delivery.append(el('h4','التوصيل إلى'),el('p',form.elements.name.value+' · '+form.elements.phone.value),el('p',form.elements.address.value+'، '+form.elements.city.value));if(form.elements.note.value)delivery.append(el('p',form.elements.note.value));
  delivery.append(button('تعديل بيانات التوصيل',()=>setStep(1)));container.append(delivery);
  for(const k of editions){if(!quantities[k])continue;const section=el('div',null,'cart-review-box');section.append(el('h4',copyNames[k]+' × '+quantities[k]),el('p',paymentNames[k]));copies[k].forEach((c,i)=>section.append(el('p','النسخة '+(i+1)+': '+(c.recipient==='gift'?'هدية'+(c.dedication.trim()?' · '+c.dedication.trim():''):'لنفسي'))));container.append(section)}
  $('#cart-review-note').textContent=publicDemo?'تأكيد تجريبي فقط. لا يتم تسجيل بيانات أو تحصيل أية مبالغ.':quantities.collector?'تظهر معلومات التحويل بعد تأكيد الطلب. تُدفع النسخ العادية عند الاستلام، ولا يُرسل الطلب قبل التحقق من التحويل.':'يتم الدفع عند استلام الطلب.';
 }
 function setStep(next,focus=true){
  if(busy)return;step=Math.max(0,Math.min(2,next));cartDialog.dataset.step=String(step);
  if(step===1)renderGifts();if(step===2)review();
  $$('[data-cart-step]').forEach(p=>p.hidden=Number(p.dataset.cartStep)!==step);
  $$('[data-cart-marker]').forEach(p=>{const n=Number(p.dataset.cartMarker);p.classList.toggle('done',n<step);if(n===step)p.setAttribute('aria-current','step');else p.removeAttribute('aria-current')});
  $('#cart-back').hidden=step===0;$('#cart-next').hidden=step===2;$('#cart-submit').hidden=step!==2;
  setError();renderTotals();cartDialog.scrollTop=0;if(focus)$('#cart-step-'+step).focus({preventScroll:true});
 }
 function next(){
  if(busy||!available()){setError('راجع النسخ والكميات المتاحة قبل المتابعة.');return}
  if(step===0)setStep(1);
  else if(step===1&&validateDelivery())setStep(2);
 }
 function open(){
  if(busy)return;
  publicDemo=demo();form.reset();key=null;copies={classic:[],collector:[]};
  for(const k of contactFields){const f=form.elements[k];f.readOnly=publicDemo;f.value=publicDemo?demoData[k]:'';f.setCustomValidity('')}
  $('#cart-title').textContent='سلة مشترياتك';$('#cart-demo').hidden=!(publicDemo||config()?.preview);
  $('#cart-demo').textContent=publicDemo?'طلب تجريبي فقط · لا يتم حفظ البيانات أو شحن أي طلب.':'معاينة محلية · طلب تجريبي منفصل عن البيع الحقيقي.';
  $('#cart-submit').textContent=publicDemo?'تأكيد الطلب التجريبي':'تأكيد الطلب';
  $('#cart-body').hidden=false;$('#cart-success').hidden=true;$('#cart-success').replaceChildren();renderLines();setStep(0,false);
  cartDialog.showModal();badge();$('#cart-title').focus({preventScroll:true});
 }
 trigger.addEventListener('click',open);
 cartDialog.addEventListener('close',()=>{badge();if(!busy){form.reset();copies={classic:[],collector:[]};key=null;$('#cart-gifts').replaceChildren();$('#cart-review').replaceChildren();$('#cart-success').replaceChildren()}});
 cartDialog.addEventListener('cancel',e=>{if(busy)e.preventDefault()});
 $('#cart-continue').addEventListener('click',()=>{cartDialog.close();$('#editions').scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});$('#editions').focus({preventScroll:true})});
 $('#cart-next').addEventListener('click',next);$('#cart-back').addEventListener('click',()=>setStep(step-1));
 window.addEventListener('store:catalog',()=>{badge();if(cartDialog.open&&step===0)renderLines();else renderTotals()});
 function clearCart(){quantities={collector:0,classic:0};copies={collector:[],classic:[]};saveCart(quantities);badge()}
 function showSuccess(result,simulation){
  const amount=sum(),c=$('#cart-success');$('#cart-body').hidden=true;c.hidden=false;
  const h=el('h3',simulation?'اكتملت تجربة الطلب':'تم تسجيل طلبك بنجاح!');h.tabIndex=-1;c.replaceChildren(h,el('p',simulation?'هذه محاكاة ناجحة. لم يتم تسجيل طلب حقيقي أو تحصيل أي مبلغ.':'سلتك مسجلة كتوصيل واحد، ومبالغ الأداء منفصلة بحسب النسخة.'));
  const info=el('div',null,'cart-success-ref');if(!simulation)info.append(el('p','رقم الطلب'),el('bdi',result.id));
  for(const k of editions)if(quantities[k])info.append(el('p',copyNames[k]+' · '+quantities[k]+' نسخ'));
  const v=simulation?amount:result;info.append(el('p','المجموع: '+money(v.total)),el('p','التوصيل: '+(v.shipping?money(v.shipping):'مشمول في السعر')));
  if(v.transfer)info.append(el('p','التحويل البنكي: '+money(v.transfer)));if(v.cod)info.append(el('p','عند الاستلام: '+money(v.cod)));c.append(info);
  if(!simulation){const collector=result.orders.find(o=>o.edition==='collector');if(collector)c.append(renderBank(collector.bank),el('p','حوّل فقط مبلغ نسخة الكاتب. يتم التحقق من التحويل قبل الشحن.'));
   const url=makeTrackURL(result.id,result.token),link=el('input');link.value=url;link.readOnly=true;link.dir='ltr';link.setAttribute('aria-label','رابط تتبع الطلب الخاص');c.append(el('p','احتفظ برابط التتبع الخاص بك ولا تشاركه مع الآخرين.'),link,makeCopyButton('نسخ رابط التتبع',url),button('تتبع الطلب',()=>{cartDialog.close();openTrack(result.id,result.token)},'button gold full'))}
  c.append(button('العودة إلى الرواية',()=>cartDialog.close(),'button primary full'));clearCart();cartDialog.scrollTop=0;h.focus({preventScroll:true});
 }
 form.addEventListener('submit',async e=>{
  e.preventDefault();if(busy)return;if(step<2){next();return}
  if(!available()){setStep(0);setError('راجع الكميات المتاحة والأسعار.');return}
  if(publicDemo){showSuccess(null,true);return}
  // The user can safely retry the same confirmation if a response was interrupted.
  key??=newKey();
  const data=Object.fromEntries(contactFields.map(k=>[k,form.elements[k].value.trim()]));
  data.checkout_key=key;data.expected_total=sum().total;data.items=editions.filter(k=>quantities[k]).map(k=>({edition:k,quantity:quantities[k],copies:copies[k].map(c=>({recipient:c.recipient,dedication:c.recipient==='gift'?c.dedication.trim():''}))}));
  busy=true;cartDialog.dataset.busy='true';const submit=$('#cart-submit');submit.disabled=true;$('#cart-back').disabled=true;cartDialog.querySelector('[data-close]').disabled=true;submit.textContent='جارٍ تسجيل الطلب…';setError();
  try{const result=await api('/api/cart-orders',{method:'POST',body:JSON.stringify(data)});showSuccess(result,false)}
  catch(err){setError(err.message||'تعذر تسجيل الطلب. حاول مجددًا.');if(err.message?.includes('تغيّر مجموع الطلب')){try{await reloadConfig();review()}catch{}}}
  finally{busy=false;cartDialog.dataset.busy='false';$('#cart-back').disabled=false;cartDialog.querySelector('[data-close]').disabled=false;submit.textContent='تأكيد الطلب';renderTotals()}
 });
 function renderTracking(order,token){
  const c=$('#track-result');c.replaceChildren();
  const summary=el('div',null,'track-status');summary.append(el('h3','تفاصيل طلب السلة'),el('bdi',order.id),el('p','المجموع: '+money(order.total)),el('p','التوصيل: '+(order.shipping?money(order.shipping):'مشمول في السعر')));if(order.transfer)summary.append(el('p','التحويل البنكي: '+money(order.transfer)));if(order.cod)summary.append(el('p','عند الاستلام: '+money(order.cod)));c.append(summary);
  for(const item of order.orders){const card=el('div',null,'cart-track-line');card.append(el('h4',copyNames[item.edition]+' × '+item.quantity),el('p',statusNames[item.status]||'حالة الطلب'),el('p',money(item.total)),button(item.edition==='collector'&&['awaiting_transfer','transfer_submitted'].includes(item.status)?'تفاصيل التحويل والإثبات':'تفاصيل هذه النسخة',()=>openTrack(item.id,token),'button primary full'));c.append(card)}
 }
 badge();renderTotals();
 return {add,renderTracking};
}

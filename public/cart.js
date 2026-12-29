import {prepareProof,sampleReceipt} from './proof.js';
// Direct mixed-edition checkout: selections and personal data stay within the current order window.
const $=s=>document.querySelector(s);
const $$=s=>[...document.querySelectorAll(s)];
const editions=['collector','classic'];
const artwork={collector:'/assets/edition-signed.svg',classic:'/assets/edition-paper.svg'};
const statusNames={new:'تم تسجيل الطلب',awaiting_transfer:'في انتظار التحويل البنكي',transfer_submitted:'في انتظار التحقق من التحويل',confirmed:'تم التأكيد',shipped:'تم الشحن',delivered:'تم التسليم',cancelled:'تم الإلغاء'};
const contactFields=['name','phone','city','address','note'];
const demoData={name:'اسم تجريبي',phone:'0600000000',city:'مدينة تجريبية',address:'عنوان تجريبي لا يستخدم للتوصيل',note:''};
const el=(tag,text,cls)=>{const node=document.createElement(tag);if(text!==null&&text!==undefined)node.textContent=text;if(cls)node.className=cls;return node};
const button=(text,fn,cls='cart-secondary')=>{const b=el('button',text,cls);b.type='button';b.addEventListener('click',fn);return b};
const newKey=()=>Array.from(crypto.getRandomValues(new Uint8Array(24)),x=>x.toString(16).padStart(2,'0')).join('');
const normalizedPhone=v=>v.replace(/[٠-٩۰-۹]/g,c=>String(c.charCodeAt(0)-(c.charCodeAt(0)>=0x6f0?0x6f0:0x660))).replace(/[\s()-]/g,'');
export function installCart({copyNames,api,notify,money,openTrack,renderBank,makeTrackURL,makeCopyButton,getConfig,reloadConfig}){
 const cartDialog=$('#cart-dialog'),form=$('#cart-form');
 let quantities={collector:0,classic:0},copies={collector:[],classic:[]},step=0,busy=false,key=null,publicDemo=false,selectedEdition='collector';
 const config=()=>getConfig();
 const demo=()=>Boolean(config()&&!config().canOrder&&config().prices_provisional);
 const isEnabled=()=>Boolean(config()&&(demo()||(config().canOrder&&config().cart_ready)));
 const price=k=>config()?.products?.[k]?.price||0;
 const limit=k=>Math.min(10,Math.max(0,config()?.products?.[k]?.stock??10));
 const count=()=>editions.reduce((n,k)=>n+quantities[k],0);
 const deliveryNote=({shipping,cod,transfer})=>cod&&transfer
  ? (shipping?'تُحصّل رسوم التوصيل مع المبلغ عند الاستلام.':'')
  : transfer?'مع نسخة الكاتب، يُحوّل كامل مبلغ الطلب مسبقًا'+(shipping?' بما فيه التوصيل مرة واحدة.':'.')
  : shipping?'رسوم التوصيل مرة واحدة عند الاستلام.':'';
 const sum=()=>{
  const shipping=count()?(config()?.shipping||0):0;
  const total=price('classic')*quantities.classic+price('collector')*quantities.collector+shipping;
  return {cod:quantities.collector?0:total,transfer:quantities.collector?total:0,shipping,total};
 };

 const available=()=>isEnabled()&&count()>0&&editions.every(k=>!quantities[k]||(price(k)>0&&quantities[k]<=limit(k)));
 function setError(message=''){const e=$('#cart-error');e.textContent=message;e.hidden=!message;if(message)e.focus()}
 function setQty(k,amount){
  if(busy||!editions.includes(k))return;
  quantities[k]=Math.max(0,Math.min(10,Math.trunc(amount)));
  if(copies[k].length>quantities[k])copies[k].length=quantities[k];
  while(copies[k].length<quantities[k])copies[k].push({recipient:'self',dedication:''});
  renderTotals();
 }
 function add(k){
  if(!isEnabled()||!editions.includes(k)||!price(k))return;
  if(quantities[k]>=limit(k)){notify('تم بلوغ الكمية المتاحة لهذه النسخة');return}
  setQty(k,quantities[k]+1);
 }
 function renderLines(focusEdition='',focusKind=''){
  const c=$('#cart-lines');c.replaceChildren();
  const empty=!count();$('#cart-empty').hidden=!empty;
  for(const k of [selectedEdition,...editions.filter(k=>k!==selectedEdition)]){
   const row=el('article',null,'cart-line');row.dataset.edition=k;
   const cover=el('img');cover.src=artwork[k];cover.alt='';cover.width=1349;cover.height=2100;cover.loading='lazy';
   const text=el('div',null,'cart-line-copy');
   const title=el('h4',copyNames[k]),unit=el('strong',price(k)?money(price(k)):'غير متاح');
   text.append(title,unit);
   const controls=el('div',null,'cart-quantity');controls.setAttribute('role','group');controls.setAttribute('aria-label','كمية '+copyNames[k]);
   const minus=button('−',()=>{setQty(k,quantities[k]-1);renderLines(k,'minus')},'cart-stepper');minus.disabled=quantities[k]===0;minus.dataset.action='minus';minus.setAttribute('aria-label','حذف نسخة من '+copyNames[k]);
   const value=el('output',String(quantities[k]));value.setAttribute('aria-label','الكمية');
   const plus=button('+',()=>{add(k);renderLines(k,'plus')},'cart-stepper');plus.disabled=!isEnabled()||!price(k)||quantities[k]>=limit(k);plus.dataset.action='plus';plus.setAttribute('aria-label','إضافة نسخة من '+copyNames[k]);
   controls.append(minus,value,plus);
   if(quantities[k]>limit(k)){text.append(el('p','المتاح: '+limit(k),'cart-warning'))}
   row.append(cover,text,controls);if(!quantities[k])row.classList.add('cart-line-zero');c.append(row);
  }
  renderTotals();
  if(focusEdition){const hit=c.querySelector('[data-edition="'+focusEdition+'"] [data-action="'+focusKind+'"]');if(hit&&!hit.disabled)hit.focus({preventScroll:true});else c.querySelector('[data-edition="'+focusEdition+'"] button:not(:disabled)')?.focus({preventScroll:true})}
 }
 function renderTotals(){
  const s=sum();$('#cart-subtotal').textContent=money(s.total-s.shipping);$('#cart-shipping').textContent=money(s.shipping);$('#cart-total').textContent=money(s.total);
  $('#cart-transfer-row').hidden=!quantities.collector;$('#cart-cod-row').hidden=!s.cod;$('#cart-transfer').textContent=money(s.transfer);$('#cart-cod').textContent=money(s.cod);
  $('#cart-payment-hint').textContent=deliveryNote(s);
  $('#cart-next').disabled=!available()||busy;syncProof();
  $('[data-cart-marker="3"]').hidden=!quantities.collector;
  if(!count())$('#cart-next').textContent='اختر نسختك أولًا';
  else if(!available())$('#cart-next').textContent='راجع الكميات المتاحة';
  else $('#cart-next').textContent=step===0?'إتمام الطلب ←':step===1?'مراجعة الطلب ←':'بيانات التحويل ←';
 }
 function renderGifts(){
  const c=$('#cart-gifts');c.replaceChildren();
  for(const k of editions){
   if(!quantities[k])continue;
   const group=el('fieldset',null,'cart-gift-group');group.append(el('legend',copyNames[k]+' × '+quantities[k]));
   copies[k].length=Math.min(copies[k].length,quantities[k]);
   for(let n=0;n<quantities[k];n++){
    if(!copies[k][n])copies[k][n]={recipient:'self',dedication:''};
    const cpy=copies[k][n],box=el('div',null,'cart-gift-copy');
    const number='النسخة '+(n+1),key=k+'-'+n;
    const choices=el('div',null,'copy-choice');
    choices.setAttribute('role','radiogroup');
    choices.setAttribute('aria-label',copyNames[k]+'، '+number);
    const details=el('div',null,'cart-dedication');
    details.id='dedication-'+key;
    const nameLabel=el('label',k==='collector'?'الاسم في الإهداء (اختياري)':'اسم متلقّي الهدية (اختياري)');
    const input=el('input');
    input.maxLength=80;input.value=cpy.dedication;input.autocomplete='off';
    input.id='copy-name-'+key;nameLabel.htmlFor=input.id;nameLabel.append(input);
    input.readOnly=publicDemo;
    details.hidden=input.disabled=cpy.recipient!=='gift';
    for(const [value,title] of [['self','لي'],['gift','هدية']]){
     const radio=el('input'),label=el('label');
     radio.type='radio';radio.name='recipient-'+key;radio.value=value;
     radio.checked=cpy.recipient===value;radio.id='copy-'+value+'-'+key;
     radio.setAttribute('aria-controls',details.id);
     label.htmlFor=radio.id;label.append(radio,el('span',title));choices.append(label);
     radio.addEventListener('change',()=>{
      if(!radio.checked)return;
      cpy.recipient=value;
      details.hidden=input.disabled=value!=='gift';
      if(details.hidden){cpy.dedication='';input.value='';input.setCustomValidity('')}
      setError();
     });
    }
    box.append(el('span',number),choices);
    input.addEventListener('input',()=>{cpy.dedication=input.value;input.setCustomValidity('')});
    details.append(nameLabel);
    if(publicDemo)details.append(button('استخدام اسم تجريبي',()=>{input.value=input.value?'':'اسم تجريبي';cpy.dedication=input.value},'cart-secondary cart-demo-name'));
    box.append(details);group.append(box);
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
  if(first){if(first.closest("#cart-contact"))$("#cart-contact").open=true;first.reportValidity();first.focus();return false}return true;
 }
 for(const k of contactFields)form.elements[k].addEventListener('input',e=>{e.currentTarget.setCustomValidity('');setError()});
 let proof=null,proofURL='',revision=0,bankSnapshot='',quoted=0,uploading=false;
 const lastStep=()=>quantities.collector?3:2;
 function clearProof(){
  revision++;proof=null;uploading=false;bankSnapshot='';quoted=0;
  if(proofURL)URL.revokeObjectURL(proofURL);
  proofURL='';$('#proof-image').removeAttribute('src');$('#proof-figure').hidden=true;
  $('#proof-file').value='';$('#proof-status').textContent='';codeVersion++;$('#transfer-account').replaceChildren();
 }
 function syncProof(){
  const test=publicDemo||config()?.preview;
  $('#proof-choose').textContent=proof?'استبدال الصورة':publicDemo?'تجربة إرفاق إيصال نموذجي':'اختيار صورة الإثبات';
  $('#proof-choose').disabled=uploading||busy;
  $('#proof-remove').disabled=busy||uploading;
  $('#proof-limit').textContent=publicDemo?'لن يُرفع أي ملف شخصي أو تُحفظ البيانات.':'صورة JPG أو PNG حتى 1 ميغابايت';
  $('#cart-submit').disabled=busy||!available()||step===3&&(!proof||uploading||(!test&&!bankSnapshot));
 }
 async function selectProof(file){
  const current=++revision;
  uploading=true;syncProof();setError();
  try{
   const next=publicDemo?await sampleReceipt(money(sum().transfer)):await prepareProof(file);
   if(current!==revision)return;
   if(proofURL)URL.revokeObjectURL(proofURL);
   proof=next;proofURL=URL.createObjectURL(next);
   $('#proof-image').src=proofURL;$('#proof-figure').hidden=false;
   $('#proof-status').textContent='الصورة جاهزة للمراجعة قبل الإرسال.';
  }catch(err){
   if(current===revision)$('#proof-status').textContent=err.message+(proof?' ما زالت الصورة السابقة محددة.':'');
  }finally{if(current===revision){uploading=false;syncProof()}}
 }
 $('#proof-file').onchange=e=>{const file=e.target.files[0];e.target.value='';if(file)selectProof(file)};
 $('#proof-choose').onclick=()=>publicDemo?selectProof():$('#proof-file').click();
 $('#proof-remove').onclick=()=>{proof=null;URL.revokeObjectURL(proofURL);proofURL='';$('#proof-image').removeAttribute('src');$('#proof-figure').hidden=true;$('#proof-status').textContent='';syncProof();$('#proof-choose').focus()};
 function checkoutData(){
  key??=newKey();
  const data=Object.fromEntries(contactFields.map(k=>[k,form.elements[k].value.trim()]));
  data.checkout_key=key;data.expected_total=sum().total;data.items=editions.filter(k=>quantities[k]).map(k=>({edition:k,quantity:quantities[k],copies:copies[k].map(c=>({recipient:c.recipient,dedication:c.recipient==='gift'?c.dedication.trim():''}))}));
  data.expected_transfer=sum().transfer;
  return data;
 }
 let codeVersion=0;
 async function documentView(account,src,test,current){
  const image=new Image();
  image.src=src;
  await Promise.all([image.decode(),import('./vendor/jsQR.js')]);
  if(current!==codeVersion||step!==3||!cartDialog.open)return;
  const canvas=document.createElement('canvas');
  canvas.width=image.naturalWidth;canvas.height=image.naturalHeight;
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  ctx.drawImage(image,0,0);
  function decode(c){
   const {data}=c.getContext('2d').getImageData(0,0,c.width,c.height);
   return window.jsQR(data,c.width,c.height,{inversionAttempts:'dontInvert'});
  }
  const original=decode(canvas);
  if(!original?.binaryData.length)throw Error();
  const {topLeftCorner,topRightCorner,bottomLeftCorner,bottomRightCorner}=original.location;
  const points=[topLeftCorner,topRightCorner,bottomLeftCorner,bottomRightCorner];
  const bound=(k,fn)=>fn(...points.map(p=>p[k]));
  const x=Math.floor(bound('x',Math.min)),y=Math.floor(bound('y',Math.min));
  const w=Math.ceil(bound('x',Math.max))-x,h=Math.ceil(bound('y',Math.max))-y;
  if(Math.abs(w-h)>Math.max(w,h)*.06||Math.abs(topLeftCorner.y-topRightCorner.y)>w*.04)throw Error();
  // Keep original modules. At least five white modules on each side.
  const side=Math.max(w,h),margin=Math.ceil(side*5/(17+4*original.version));
  const qr=document.createElement('canvas');
  qr.width=qr.height=side+2*margin;
  const out=qr.getContext('2d',{willReadFrequently:true});
  out.fillStyle='white';out.fillRect(0,0,qr.width,qr.height);
  out.drawImage(canvas,x,y,w,h,margin,margin,w,h);
  canvas.width=0;
  const result=decode(qr);
  if(result?.binaryData.length!==original.binaryData.length||
     !original.binaryData.every((v,i)=>result.binaryData[i]===v))throw Error();
  const label=test?'تكبير الرمز التجريبي':'تكبير رمز الحساب';
  const open=button(label,()=>{
   const dialog=document.createElement('dialog');
   dialog.className='transfer-view';dialog.setAttribute('aria-label',label);
   const close=button('إغلاق',()=>dialog.close(),'cart-secondary');
   dialog.append(close,qr);
   dialog.addEventListener('close',()=>{dialog.remove();if(open.isConnected){open.prepend(qr);open.focus()}},{once:true});
   dialog.onclick=e=>{if(e.target===dialog)dialog.close()};
   account.append(dialog);dialog.showModal();
  },'transfer-zoom');
  qr.setAttribute('aria-hidden','true');open.prepend(qr);account.append(open);
 }
 function showCode(account,src,test){
  const current=++codeVersion;
  documentView(account,src,test,current).catch(()=>{
   if(step===3&&codeVersion===current&&cartDialog.open)account.append(el('p',test?'تعذر عرض الرمز التجريبي.':'تعذّر التحقق من الرمز. استخدم رقم الحساب أعلاه.'));
  });
 }
 async function payment(){
  const {transfer}=sum();
  if(quoted!==transfer)clearProof();
  quoted=transfer;
  const account=$('#transfer-account');
  $('#transfer-amount').textContent=money(transfer);
  $('#cod-balance').textContent='كامل الطلب · لا دفع عند الاستلام';
  account.replaceChildren();
  if(publicDemo||config()?.preview){
   account.append(el('p','تجربة فقط. لا تحوّل أي مبلغ. لا توجد بيانات بنكية في المعاينة.'));
   account.append(makeCopyButton('نسخ نص تجريبي','DEMO ONLY - NO PAYMENT'));
   showCode(account,'/assets/demo-transfer.png',true);
   syncProof();return;
  }
  const current=++revision;
  const old=bankSnapshot;bankSnapshot='';uploading=true;syncProof();
  account.textContent='جارٍ تحميل بيانات التحويل…';
  try{
   const {bank,snapshot,jpeg}=await api('/api/transfer-info',{method:'POST',body:JSON.stringify(checkoutData())});
   if(current!==revision)return;
   if(!/^\d{24}$/.test(bank?.rib)||!snapshot||!jpeg)throw Error('بيانات التحويل غير متاحة.');
   if(old&&old!==snapshot){clearProof();quoted=transfer;$('#proof-status').textContent='تغيّرت بيانات البنك. تحقّق منها قبل المتابعة.'}
   bankSnapshot=snapshot;
   account.replaceChildren(renderBank(bank),makeCopyButton('نسخ رقم الحساب',bank.rib));
   showCode(account,'data:image/jpeg;base64,'+jpeg,false);
  }catch(err){
   if(current===revision)account.replaceChildren(el('p',err.message),button('إعادة المحاولة',payment,'cart-secondary'));
  }finally{if(current===revision)uploading=false;syncProof()}
 }
 function review(){
  const container=$('#cart-review');container.replaceChildren();
  const delivery=el('div',null,'cart-review-box');delivery.append(el('h4','التوصيل إلى'),el('p',form.elements.name.value+' · '+form.elements.phone.value),el('p',form.elements.address.value+'، '+form.elements.city.value));if(form.elements.note.value)delivery.append(el('p',form.elements.note.value));
  if(!publicDemo)delivery.append(button('تعديل بيانات التوصيل',()=>setStep(1),'cart-secondary'));
  container.append(delivery);
  for(const k of editions){if(!quantities[k])continue;const section=el('div',null,'cart-review-box');section.append(el('h4',copyNames[k]+' × '+quantities[k]),el('strong',money(price(k)*quantities[k])));copies[k].forEach((c,i)=>section.append(el('p','النسخة '+(i+1)+': '+(c.recipient==='gift'?'هدية'+(c.dedication.trim()?' · '+c.dedication.trim():''):'لنفسي'))));container.append(section)}
  $('#cart-review-note').textContent=publicDemo?'لن يُحصّل أي مبلغ في هذه التجربة.':quantities.collector?'حوّل المجموع كاملًا قبل الشحن.':'يتم الدفع عند استلام الطلب.';
 }
 function setStep(next,focus=true){
  if(busy)return;step=Math.max(0,Math.min(lastStep(),next));cartDialog.dataset.step=String(step);
  $('#cart-title').textContent=['اختر نسختك','التوصيل والإهداء','راجع طلبك','التحويل البنكي'][step];
  if(step!==3){revision++;uploading=false;codeVersion++;$('#transfer-account').replaceChildren()}
  if(step===1)renderGifts();if(step===2)review();if(step===3)payment();
  $$('[data-cart-step]').forEach(p=>p.hidden=Number(p.dataset.cartStep)!==step);
  $$('[data-cart-marker]').forEach(p=>{const n=Number(p.dataset.cartMarker);p.classList.toggle('done',n<step);if(n===step)p.setAttribute('aria-current','step');else p.removeAttribute('aria-current')});
  $('#cart-back').hidden=step===0;$('#cart-next').hidden=step===lastStep();$('#cart-submit').hidden=step!==lastStep();
  setError();renderTotals();$('.cart-layout').scrollTop=0;if(focus)$('#cart-title').focus({preventScroll:true});
 }
 function next(){
  if(busy||!available()){setError('راجع النسخ والكميات المتاحة قبل المتابعة.');return}
  if(step===0)setStep(1);
  else if(step===1&&validateDelivery())setStep(2);else if(step===2&&quantities.collector)setStep(3);
 }
 // Only an opaque marker goes into browser history. Never persist form data.
 let returnPoint=null;
 function markDialog(){
  history.pushState({novelCheckout:returnPoint.id},'');
 }
 function restorePage(point){
  requestAnimationFrame(()=>{
   if(returnPoint||location.href!==point.url||document.querySelector('dialog[open]'))return;
   window.scrollTo({left:point.x,top:point.y,behavior:'instant'});
   point.button?.focus({preventScroll:true});
  });
 }
 window.addEventListener('popstate',()=>{
  const point=returnPoint;
  if(!point||history.state?.novelCheckout===point.id)return;
  // While a request is in flight keep its result and private tracking link available.
  if(busy&&cartDialog.open){markDialog();return}
  returnPoint=null;
  if(cartDialog.open)cartDialog.close();
  restorePage(point);
 });
 cartDialog.addEventListener('close',()=>{
  const point=returnPoint;
  if(!point)return;
  if(history.state?.novelCheckout===point.id)history.back();
  else{returnPoint=null;restorePage(point)}
 });
 function open(edition,button){
  if(returnPoint||busy||cartDialog.open||!editions.includes(edition)||!isEnabled()||!price(edition)||limit(edition)<1)return;
  selectedEdition=edition;quantities={collector:0,classic:0};quantities[edition]=1;
  publicDemo=demo();form.reset();key=null;copies={classic:[],collector:[]};
  for(const k of contactFields){const f=form.elements[k];f.readOnly=publicDemo;f.value=publicDemo?demoData[k]:'';f.setCustomValidity('')}
  $('#cart-contact').open=!publicDemo;
  $('#cart-contact summary').hidden=!publicDemo;
  $('#cart-demo').hidden=!(publicDemo||config()?.preview);
  $('#cart-demo').textContent=publicDemo?'تجربة فقط، دون حفظ أو شحن.':'معاينة محلية · طلب تجريبي منفصل عن البيع الحقيقي.';
  $('#cart-submit').textContent=publicDemo?'تأكيد الطلب التجريبي':'تأكيد الطلب';
  $('#cart-body').hidden=false;$('#cart-success').hidden=true;$('#cart-success').replaceChildren();renderLines();setStep(0,false);
  returnPoint={id:Date.now()+':'+performance.now(),url:location.href,x:scrollX,y:scrollY,button};
  try{markDialog()}catch{returnPoint=null}
  cartDialog.showModal();$('#cart-title').focus({preventScroll:true});
 }
 cartDialog.addEventListener('close',()=>{clearProof();if(!busy){quantities={collector:0,classic:0};form.reset();copies={classic:[],collector:[]};key=null;$('#cart-gifts').replaceChildren();$('#cart-review').replaceChildren();$('#cart-success').replaceChildren()}});
 cartDialog.addEventListener('cancel',e=>{if(busy)e.preventDefault()});
 $('#cart-next').addEventListener('click',next);$('#cart-back').addEventListener('click',()=>setStep(step-1));
 window.addEventListener('store:catalog',()=>{if(cartDialog.open&&step===0)renderLines();else renderTotals()});
 function clearCart(){quantities={collector:0,classic:0};copies={collector:[],classic:[]}}
 function showSuccess(result,simulation){
  clearProof();const amount=sum(),c=$('#cart-success');$('#cart-body').hidden=true;c.hidden=false;$('#cart-title').textContent=simulation?'معاينة الطلب':'تأكيد الطلب';c.scrollTop=0;
  const h=el('h3',simulation?'اكتملت تجربة الطلب':'تم تسجيل طلبك بنجاح!');h.tabIndex=-1;c.replaceChildren(h,el('p',simulation?'هذه محاكاة ناجحة. لم يتم تسجيل طلب حقيقي أو تحصيل أي مبلغ.':'تم تسجيل طلبك. ستصلك النسخ في شحنة واحدة.'));
  const info=el('div',null,'cart-success-ref');if(!simulation)info.append(el('p','رقم الطلب'),el('bdi',result.id));
  for(const k of editions)if(quantities[k])info.append(el('p',copyNames[k]+' × '+quantities[k]));
  const v=simulation?amount:result;info.append(el('p','المجموع: '+money(v.total)),el('p','التوصيل: '+money(v.shipping)),el('p',deliveryNote(v)));
  if(v.transfer)info.append(el('p','التحويل البنكي: '+money(v.transfer)));if(v.cod)info.append(el('p','عند الاستلام: '+money(v.cod)));c.append(info);
  if(!simulation){const collector=result.orders.find(o=>o.edition==='collector');if(collector)c.append(el('p','استلمنا الإثبات. طلبك بانتظار مراجعة التحويل، ولا يلزم تحويل جديد.'));
   const url=makeTrackURL(result.id,result.token),link=el('input');link.value=url;link.readOnly=true;link.dir='ltr';link.setAttribute('aria-label','رابط تتبع الطلب الخاص');c.append(el('p','احتفظ برابط التتبع الخاص بك ولا تشاركه مع الآخرين.'),link,makeCopyButton('نسخ رابط التتبع',url),button('تتبع الطلب',()=>{cartDialog.close();openTrack(result.id,result.token)},'button gold full'))}
  c.append(button('العودة إلى الرواية',()=>cartDialog.close(),'button primary full'));clearCart();cartDialog.scrollTop=0;h.focus({preventScroll:true});
 }
 form.addEventListener('submit',async e=>{
  e.preventDefault();if(busy)return;if(step<lastStep()){next();return}
  if(quantities.collector&&(!proof||uploading||quoted!==sum().transfer||(!publicDemo&&!config()?.preview&&!bankSnapshot))){setStep(3);return}
  if(!available()){setStep(0);setError('راجع الكميات المتاحة والأسعار.');return}
  if(publicDemo){showSuccess(null,true);return}
  // The user can safely retry the same confirmation if a response was interrupted.
  key??=newKey();
  const data=checkoutData();
  let payload=JSON.stringify(data);
  if(quantities.collector){
   data.expected_transfer=sum().transfer;data.bank_snapshot=bankSnapshot;
   payload=new FormData();payload.set('order',JSON.stringify(data));payload.set('receipt',proof,'proof.png');
  }
  busy=true;syncProof();cartDialog.dataset.busy='true';const submit=$('#cart-submit');submit.disabled=true;$('#cart-back').disabled=true;cartDialog.querySelector('[data-close]').disabled=true;submit.textContent='جارٍ تسجيل الطلب…';setError();
  try{const result=await api('/api/cart-orders',{method:'POST',body:payload});showSuccess(result,false)}
  catch(err){setError(err.message||'تعذر تسجيل الطلب. حاول مجددًا.');if(/تغيّر مجموع الطلب|تغيّر مبلغ التحويل|تغيّرت بيانات التحويل/.test(err.message)){try{await reloadConfig();clearProof();review()}catch{}}}
  finally{busy=false;cartDialog.dataset.busy='false';$('#cart-back').disabled=false;cartDialog.querySelector('[data-close]').disabled=false;submit.textContent='تأكيد الطلب';renderTotals();if(step===3&&!quoted)setStep(2)}
 });
 function renderTracking(order,token){
  const c=$('#track-result');c.replaceChildren();
  const summary=el('div',null,'track-status');summary.append(el('h3','تفاصيل الطلب'),el('bdi',order.id),el('p','المجموع: '+money(order.total)),el('p','التوصيل: '+money(order.shipping)),el('p',deliveryNote(order)));if(order.transfer)summary.append(el('p','التحويل البنكي: '+money(order.transfer)));if(order.cod)summary.append(el('p','عند الاستلام: '+money(order.cod)));c.append(summary);
  for(const item of order.orders){const card=el('div',null,'cart-track-line');card.append(el('h4',copyNames[item.edition]+' × '+item.quantity),el('p',statusNames[item.status]||'حالة الطلب'),el('p','ثمن النسخة: '+money(item.price)),el('p','قيمة هذا الجزء: '+money(item.total)),button(item.edition==='collector'&&['awaiting_transfer','transfer_submitted'].includes(item.status)?'تفاصيل التحويل والإثبات':'تفاصيل هذه النسخة',()=>openTrack(item.id,token),'button primary full'));c.append(card)}
 }
 renderTotals();
 return {open,renderTracking};
}

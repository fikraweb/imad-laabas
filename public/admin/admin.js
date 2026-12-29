import {fields,defaults} from '../editorial.js';
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const labels={new:'طلب جديد',awaiting_transfer:'في انتظار التحويل',transfer_submitted:'بانتظار مراجعة التحويل',confirmed:'مؤكد',shipped:'تم الشحن',delivered:'تم التسليم',cancelled:'ملغى'};
const editions={classic:'النسخة العادية',collector:'نسخة الكاتب'};
const money=n=>new Intl.NumberFormat('ar-MA',{maximumFractionDigits:2}).format(n/100)+' د.م.';
let totals=null,rows=[],allowed={},preview=false,inventory={classic:null,collector:null},stockSnapshot={classic_stock:null,collector_stock:null};
const el=(tag,text,cls)=>{const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e};
async function api(path,method='GET',body){let r=await fetch('/api/admin/'+path,{method,headers:{'content-type':'application/json'},body:body===undefined?undefined:JSON.stringify(body)});let data=await r.json();if(r.status===401&&path!=='login'){showLogin();throw new Error('يرجى تسجيل الدخول.')}if(!r.ok)throw new Error(data.error||'حدث خطأ.');return data}
const docInput=$('#private-document'),docCheck=$('#document-check');
function resetDocument(){
 docInput.value='';docCheck.hidden=true;docCheck.removeAttribute('src');
}
docInput.onchange=async()=>{
 const file=docInput.files[0];docCheck.hidden=true;
 if(!file)return;
 if(file.type!=='image/jpeg'||file.size>300000){resetDocument();$('#document-state').textContent='اختر صورة JPEG حتى 300 كيلوبايت.';return}
 const reader=new FileReader();
 reader.onload=()=>{if(docInput.files[0]===file){docCheck.src=reader.result;docCheck.hidden=false;$('#document-state').textContent='تحقق من تطابق الرقم والاسم والرمز قبل الحفظ.'}};
 reader.readAsDataURL(file);
};
function showLogin(){resetDocument();$$('.admin-proof img').forEach(i=>i.removeAttribute('src'));$('#editor-form').hidden=true;$('#editor-fields').replaceChildren();$('#settings-form').reset();$('#orders').replaceChildren();rows=[];$('#login').hidden=false;$('#dashboard').hidden=true;$('#login-form').reset()}
function showDashboard(){$('[data-tab=orders]').click();$('#login').hidden=true;$('#dashboard').hidden=false;$('#admin-preview').hidden=!preview}
function updateStoreBadge(enabled){const badge=$('#store-badge');badge.classList.toggle('open',Boolean(enabled));badge.textContent=enabled?'الطلبات مفعّلة':'الطلبات غير مفعّلة'}
async function loadSettings(){const data=await api('settings');$('#document-state').textContent=data.settings.documentRevision?'تم حفظ صورة خاصة.':'لم تُربط صورة بالحساب.';preview=data.preview;const f=$('#settings-form'),s=data.settings;
 f.elements.shipping.readOnly=!data.editor_ready;
 $('#migration-msg').textContent=[!data.cart_ready?'يلزم التحديث 003 للطلبات المشتركة.':'',!data.editor_ready?'يلزم التحديث 004 لتعديل المحتوى ورسوم التوصيل وتتبع تجهيز النسخ.':''].join(' ');
 Object.assign(editions,{classic:data.content.classic||'النسخة العادية',collector:data.content.collector||'نسخة الكاتب'});
 for(const key of ['classic_price','collector_price','shipping'])f.elements[key].value=s[key]/100;for(const key of ['bank','holder','rib'])f.elements[key].value=s[key]||'';for(const key of ['classic_stock','collector_stock']){f.elements[key].value=s[key]??'';stockSnapshot[key]=s[key]??null}inventory={classic:s.classic_stock??null,collector:s.collector_stock??null};f.elements.orders_enabled.checked=!!s.orders_enabled;$('#settings-provisional').hidden=!data.prices_provisional;updateStoreBadge(s.orders_enabled)}
function renderStats(){const c=$('#stats');c.replaceChildren();const data=[['إجمالي الطلبات',totals?.count??rows.length],['طلبات تحتاج متابعة',totals?.pending??rows.filter(o=>['new','awaiting_transfer','transfer_submitted'].includes(o.status)).length],['تحويلات للمراجعة',totals?.transfers??rows.filter(o=>o.status==='transfer_submitted').length,'priority'],['قيمة الطلبات المسلّمة',money(totals?.delivered_total??0)],['مخزون النسخة العادية',inventory.classic??'غير محدد'],['مخزون نسخة الكاتب',inventory.collector??'غير محدد']];for(const [label,v,cls] of data){const card=el('div',null,'stat');if(cls)card.classList.add(cls);if(label.startsWith('مخزون')&&typeof v==='number'&&v<=5)card.classList.add('stock-warning');card.append(el('span',label),el('strong',String(v)));c.append(card)}}
function info(label,value){const box=el('div');box.append(el('span',label),el('bdi',value||'—'));return box}
function render(){const q=$('#search').value.trim().toLowerCase(),status=$('#status-filter').value,edition=$('#edition-filter').value;const filtered=rows.filter(o=>(!status||o.status===status)&&(!edition||o.edition===edition)&&(!q||[o.id,o.cart_id,o.name,o.phone,o.city].some(v=>String(v).toLowerCase().includes(q))));const list=$('#orders');list.replaceChildren();$('#result-count').textContent=filtered.length+' سجل دفع / طلب'+(rows.length===500?' من أحدث 500 طلب':'');if(!filtered.length){const empty=el('div',null,'empty');empty.append(el('strong',rows.length?'لا توجد نتائج مطابقة':'لا توجد طلبات بعد'),el('span',rows.length?'غيّر البحث أو حالة الطلب لعرض نتائج أخرى.':'ستظهر هنا الطلبات التي يستقبلها الموقع.'));list.append(empty);return}
for(const o of filtered){const card=el('article',null,'order-card'),top=el('div',null,'order-top'),heading=el('div');heading.append(el('h3',o.name),el('bdi',o.id));if(o.cart_id)heading.append(el('span','طلب سلة واحد / '+o.cart_id,'order-date cart-admin-group'));const date=new Date(o.created_at);if(!Number.isNaN(date.valueOf()))heading.append(el('span',new Intl.DateTimeFormat('ar-MA',{dateStyle:'medium',timeStyle:'short'}).format(date),'order-date'));const badge=el('span',labels[o.status]||o.status,'badge');badge.dataset.status=o.status;top.append(heading,badge);const meta=el('div',null,'order-meta');meta.append(info('النسخة',editions[o.edition]),info('الهاتف',o.phone),info('المدينة',o.city),info('الكمية',String(o.quantity)),info('ثمن النسخة',money(o.price)),info('التوصيل لهذا الجزء',money(o.shipping)),info(o.full_transfer?'قيمة هذا الجزء':'المجموع',money(o.total)));const detail=el('details',null,'order-detail'),detailGrid=el('div',null,'order-detail-grid');detailGrid.append(info('لمن النسخة؟',o.recipient==='gift'?'هدية لشخص آخر':o.recipient==='self'?'لصاحب الطلب':'—'),info('اسم الإهداء',o.dedication||'—'),info('العنوان',o.address),info('طريقة الدفع',o.full_transfer?'تحويل كامل السلة · '+money(o.full_transfer):o.edition==='classic'?'عند الاستلام':'تحويل بنكي'),info('مرجع التحويل',o.reference),info('ملاحظة',o.note));if(Array.isArray(o.copies)){const copies=el('div',null,'cart-admin-copies');copies.append(el('strong','الإهداء لكل نسخة'));o.copies.forEach((item,i)=>copies.append(preparation(o,i,item)));detailGrid.append(copies)}detail.append(el('summary','تفاصيل التوصيل والدفع'),detailGrid);card.append(top,meta,detail);if(o.full_transfer)card.append(el('p','تحويل واحد للسلة كاملة: '+money(o.full_transfer)+' · لا تحصيل عند التسليم.','subnote'));
paymentReview(o,card);
if(o.full_transfer&&o.edition==='classic'){
 card.append(el('p','تتبع حالة هذه النسخ قرار نسخة الكاتب في نفس السلة.','subnote'));list.append(card);continue;
}
const choices=(allowed[o.status]||[]).filter(v=>!(o.edition==='collector'&&v==='confirmed'&&!o.has_receipt));if(choices.length){const bottom=el('div',null,'order-bottom');const label=el('label','تغيير الحالة'),select=el('select');if(o.status==='transfer_submitted')select.add(new Option('اختر قرار المراجعة','',true,true));
for(const v of choices){const option=el('option',o.status==='transfer_submitted'?({confirmed:reviewLabels.accepted,awaiting_transfer:reviewLabels.resubmit,cancelled:reviewLabels.rejected}[v]):labels[v]);option.value=v;select.append(option)}label.append(select);const b=el('button','حفظ الحالة','button primary');b.type='button';b.addEventListener('click',async()=>{const state=select.value;if(!state)return;let verified_amount;
if(o.full_transfer&&state==='confirmed'){
 const value=prompt('أدخل المبلغ المستلم فعليًا بالدرهم لتأكيد السلة كاملة.');
 if(value===null)return;
 verified_amount=Math.round(Number(value.trim().replace(',','.'))*100);
 if(!/^\d+(?:[.,]\d{1,2})?$/.test(value.trim())||verified_amount!==o.full_transfer){$('#orders-error').textContent='المبلغ لا يطابق مجموع السلة.';return}
}
if(o.edition==='collector'&&state==='confirmed'&&!confirm('هل تحققت من وصول التحويل البنكي الفعلي قبل تأكيد الطلب؟'))return;if(state==='cancelled'&&!confirm('هل تريد إلغاء هذا الطلب؟'))return;b.disabled=true;try{await api('status','POST',{id:o.id,status:state,verified_amount,receipt_version:o.receipt_version});await loadOrders()}catch(e){$('#orders-error').textContent=e.message}finally{b.disabled=false}});bottom.append(label,b);if(o.edition==='collector'&&['awaiting_transfer','transfer_submitted'].includes(o.status))bottom.append(el('p','لا تؤكد الشحن إلا بعد التحقق من وصول التحويل البنكي.','subnote'));card.append(bottom)}list.append(card)}}
async function loadOrders(){const data=await api('orders');rows=data.orders;allowed=data.allowed;totals=data.totals||null;inventory=data.inventory||inventory;renderStats();render()}
for(const [key,label] of Object.entries(labels)){const o=el('option',label);o.value=key;$('#status-filter').append(o)}
$('#search').addEventListener('input',render);$('#status-filter').addEventListener('change',render);$('#edition-filter').addEventListener('change',render);
$('#refresh').addEventListener('click',()=>loadOrders().catch(e=>$('#orders-error').textContent=e.message));
$$('[data-tab]').forEach(b=>b.addEventListener('click',()=>{$$('[data-tab]').forEach(x=>{x.classList.toggle('active',x===b);x.setAttribute('aria-pressed',String(x===b))});const editor=b.dataset.tab==='editor';$('#editor-panel').hidden=!editor;
 if(editor&&$('#editor-form').hidden)loadEditor();
 $('#orders-panel').hidden=b.dataset.tab!=='orders';$('#settings-panel').hidden=b.dataset.tab!=='settings';$('#stats').hidden=b.dataset.tab!=='orders';$('#admin-page-title').textContent=b.dataset.tab==='orders'?'نظرة عامة':editor?'محتوى الموقع':'إعدادات المتجر';$('.admin-subtitle').textContent=b.dataset.tab==='orders'?'متابعة الطلبات والمبيعات والمخزون في مكان واحد.':editor?'تحرير النصوص وبيانات التواصل.':'إعداد الأثمنة والتوصيل والمخزون والتحويل البنكي.'}));
$('#login-form').addEventListener('submit',async e=>{e.preventDefault();const f=e.currentTarget,b=f.querySelector('button');b.disabled=true;$('#login-error').textContent='';try{await api('login','POST',{password:f.elements.password.value});await loadSettings();await loadOrders();showDashboard();f.reset()}catch(err){$('#login-error').textContent=err.message}finally{b.disabled=false}});
$('#logout').addEventListener('click',async()=>{try{await api('logout','POST',{});showLogin();rows=[];$('#orders').replaceChildren()}catch(e){$('#orders-error').textContent=e.message}});
$('#settings-form').addEventListener('submit',async e=>{e.preventDefault();const f=e.currentTarget,b=f.querySelector('button'),msg=$('#settings-msg');const data=Object.fromEntries(new FormData(f));for(const k of ['classic_price','collector_price','shipping'])data[k]=Math.round(Number(data[k])*100);for(const key of ['classic_stock','collector_stock']){data[key]=data[key]===''?null:Number(data[key]);if(data[key]===stockSnapshot[key])delete data[key]}data.orders_enabled=f.elements.orders_enabled.checked;b.disabled=true;try{
 if(docInput.files.length){
  if(docCheck.hidden||!docCheck.naturalWidth)throw Error('انتظر معاينة الصورة وتحقق منها.');
  data.jpeg=docCheck.src.split(',')[1];
 }
 await api('settings','POST',data);resetDocument();await loadSettings();msg.className='status-success';msg.textContent='تم حفظ الإعدادات بنجاح.';$('#settings-provisional').hidden=true;updateStoreBadge(data.orders_enabled);for(const key of ['classic_stock','collector_stock'])if(Object.hasOwn(data,key)){stockSnapshot[key]=data[key];inventory[key==='classic_stock'?'classic':'collector']=data[key]}renderStats()}catch(err){msg.className='status-fail';msg.textContent=err.message}finally{b.disabled=false}});
(async()=>{try{await loadSettings();await loadOrders();showDashboard()}catch{showLogin()}})();

let initial,revision;
async function loadEditor(){
 const msg=$('#editor-status'),form=$('#editor-form');
 form.hidden=true;
 msg.textContent='جارٍ تحميل المحتوى…';
 try{
  const response=await fetch('/',{cache:'no-store'});
  if(!response.ok)throw Error('تعذر تحميل الصفحة.');
  initial=defaults(new DOMParser().parseFromString(await response.text(),'text/html'));
  const data=await api('content');
  revision=data.revision;
  const area=$('#editor-fields');area.replaceChildren();
  for(const [key,[title,,limit,type]] of Object.entries(fields)){
   const multiline=['li','p'].includes(type);
   const label=el('label',title),control=el(multiline?'textarea':'input');
   if(multiline){control.rows=key==='synopsis'?8:4;label.className='wide'}
   else if(type){control.type=type;control.dir='ltr'}
   control.name=key;control.maxLength=limit;control.required=true;
   control.value=data.content[key]??initial[key];
   label.append(control);area.append(label);
  }
  form.hidden=false;msg.textContent='';
 }catch(error){msg.textContent=error.message}
}
$('#editor-defaults').onclick=()=>{
 for(const [key,value] of Object.entries(initial))$('#editor-form').elements[key].value=value;
 $('#editor-status').textContent='تمت استعادة النصوص في النموذج فقط. احفظ لتطبيقها.';
};
$('#editor-form').onsubmit=async e=>{
 e.preventDefault();
 const form=e.currentTarget,msg=$('#editor-status'),content={};
 for(const [key,value] of new FormData(form)){
  const normalized=value.replaceAll('\r\n','\n').trim();
  if(normalized!==initial[key])content[key]=normalized;
 }
 const button=form.querySelector('[type=submit]');button.disabled=true;
 try{
  const result=await api('content','POST',{content,revision});
  revision=result.revision;
  for(const k of ['collector','classic'])editions[k]=result.content[k]??initial[k];
  render();msg.textContent='حُفظ المحتوى. افتح الموقع لمعاينة التغييرات.';
 }catch(err){msg.textContent=err.message}
 finally{button.disabled=false}
};
function preparation(o,i,item){
 const line=el('div',null,'prepare-line');
 line.append(el('span','النسخة '+(i+1)+' · '+(item.recipient==='gift'?'هدية'+(item.dedication?' · '+item.dedication:''):'لصاحب الطلب')));
 if(o.prepared){
  const label=el('label'),check=el('input'),msg=el('span');
  check.type='checkbox';check.checked=o.prepared[i];check.disabled=['cancelled','shipped','delivered'].includes(o.status);
  msg.setAttribute('role','status');
  check.onchange=async()=>{
   check.disabled=true;
   try{await api('preparation','POST',{id:o.id,position:i,ready:check.checked});o.prepared[i]=check.checked;msg.textContent='تم الحفظ'}
   catch(e){check.checked=o.prepared[i];msg.textContent=e.message}
   finally{check.disabled=false}
  };
  label.append(check,'تم التجهيز');line.append(label,msg);
 }
 return line;
}

const reviewLabels={accepted:'تأكيد وصول التحويل',resubmit:'طلب إثبات جديد',rejected:'رفض التحويل وإلغاء الطلب'};
function paymentReview(o,card){
 const pending=o.status==='transfer_submitted';
 if(o.reviews?.length){
  const log=el('details',null,'decision-log');
  log.append(el('summary','سجل مراجعة التحويل'));
  for(const event of o.reviews)log.append(el('p',reviewLabels[event.decision]+' · '+money(event.amount)+' · '+new Date(event.decided_at).toLocaleString('ar-MA')));
  card.append(log);
 }
 if(!o.has_receipt)return;
 const box=el('div',null,'admin-proof');
 box.append(el('strong','مبلغ التحويل · '+money(o.full_transfer||o.total)));
 const link=el('a','تحميل الإثبات','header-cta');
 link.href='/api/admin/receipt?id='+encodeURIComponent(o.id);
 link.download='';
 const view=el('button','عرض الإثبات','button primary');
 view.type='button';
 const message=el('p',pending?'طابق المبلغ مع حسابك البنكي قبل القبول. الصورة وحدها لا تؤكد الدفع.':o.status==='awaiting_transfer'?'طُلب إثبات جديد. الصورة السابقة غير معتمدة.':'إثبات محفوظ','subnote');
 const image=el('img');image.alt='إثبات التحويل';image.hidden=true;
 view.onclick=async()=>{
  if(!image.hidden){image.hidden=true;image.removeAttribute('src');view.textContent='عرض الإثبات';return}
  view.disabled=true;
  try{
   const response=await fetch(link.href,{cache:'no-store'});
   if(!response.ok)throw Error('تعذّر فتح الإثبات. تحقّق من الجلسة.');
   const blob=await response.blob();
   if(!['image/png','image/jpeg'].includes(blob.type))throw Error('استعمل رابط التحميل للملف السابق.');
   if(!box.isConnected)return;
   const url=URL.createObjectURL(blob);
   try{image.src=url;await image.decode();image.hidden=false;view.textContent='إخفاء الإثبات'}
   finally{URL.revokeObjectURL(url)}
  }catch(e){message.textContent=e.message}
  finally{view.disabled=false}
 };
 box.append(message,view,link,image);card.append(box);
}

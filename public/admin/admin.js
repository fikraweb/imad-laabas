import {ticketRows} from './ticket.js';
import {prepareProof} from '/proof.js';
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
function showLogin(){$('#ticket').close();$('#slip').replaceChildren();$('#sort').selectedIndex=0;$('#orders-error').textContent='';$('#search').value='';$('#status-filter').selectedIndex=0;$('#edition-filter').selectedIndex=0;$("#order-sheet").close();$("#sheet-body").replaceChildren();$("#stats").replaceChildren();resetDocument();$$('.admin-proof img').forEach(i=>i.removeAttribute('src'));$('#editor-form').hidden=true;$('#editor-fields').replaceChildren();$('#settings-form').reset();$('#orders').replaceChildren();rows=[];$('#login').hidden=false;$('#dashboard').hidden=true;$('#login-form').reset()}
function showDashboard(){$('[data-tab=orders]').click();$('#login').hidden=true;$('#dashboard').hidden=false;$('#admin-preview').hidden=!preview}
function updateStoreBadge(enabled){const badge=$('#store-badge');badge.classList.toggle('open',Boolean(enabled));badge.textContent=enabled?'الطلبات مفعّلة':'الطلبات غير مفعّلة'}
async function loadSettings(){const data=await api('settings');$('#document-state').textContent=data.settings.documentRevision?'تم حفظ صورة خاصة.':'لم تُربط صورة بالحساب.';preview=data.preview;const f=$('#settings-form'),s=data.settings;
 f.elements.shipping.readOnly=!data.editor_ready;
 $('#migration-msg').textContent=[!data.cart_ready?'يلزم التحديث 003 للطلبات المشتركة.':'',!data.editor_ready?'يلزم التحديث 004 لتعديل المحتوى ورسوم التوصيل وتتبع تجهيز النسخ.':''].join(' ');
 Object.assign(editions,{classic:data.content.classic||'النسخة العادية',collector:data.content.collector||'نسخة الكاتب'});
 for(const key of ['classic_price','collector_price','shipping'])f.elements[key].value=s[key]/100;for(const key of ['bank','holder','rib'])f.elements[key].value=s[key]||'';for(const key of ['classic_stock','collector_stock']){f.elements[key].value=s[key]??'';stockSnapshot[key]=s[key]??null}inventory={classic:s.classic_stock??null,collector:s.collector_stock??null};f.elements.orders_enabled.checked=!!s.orders_enabled;$('#settings-provisional').hidden=!data.prices_provisional;updateStoreBadge(s.orders_enabled)}
function renderStats(){
 const stats=$('#stats');stats.replaceChildren();
 for(const [label,key] of [['إجمالي الطلبات','count'],['قيد المعالجة','pending'],['مراجعة التحويل','transfers'],['تم التسليم','delivered']]){
  const stat=el('div',null,'stat-card');stat.dataset.metric=key;stat.append(el('span',label),el('strong',String(totals?.[key]??0)));stats.append(stat);
 }
}
function info(label,value){const box=el('div');box.append(el('span',label),el('bdi',value||'—'));return box}
const sheet=$('#order-sheet');
$('#dismiss').onclick=()=>sheet.close();
sheet.onclose=()=>{$('#sheet-body').replaceChildren();$('#sheet-error').textContent=''};
$('#sort').onchange=render;
function render(){
 const q=$('#search').value.trim().toLowerCase(),status=$('#status-filter').value,edition=$('#edition-filter').value;
 const groups=new Map();
 for(const row of rows){
  const id=row.cart_id||row.id;
  if(!groups.has(id))groups.set(id,[]);
  groups.get(id).push(row);
 }
 const matches=[...groups].filter(([,items])=>items.some(o=>
  (!status||o.status===status)&&(!edition||o.edition===edition)&&
  (!q||[o.id,o.cart_id,o.name,o.phone,o.city].some(v=>String(v||'').toLowerCase().includes(q)))));
 const sort=$('#sort').value;
 const total=items=>items.reduce((n,o)=>n+o.total,0);
 if(sort==='old')matches.reverse();
 if(sort==='high'||sort==='low')matches.sort((a,b)=>(total(a[1])-total(b[1]))*(sort==='high'?-1:1));
 $('#result-count').textContent='عدد الطلبات المعروضة '+matches.length+(rows.length>=500?' · أحدث 500 سجل مع كامل السلال':'');
 const list=$('#orders');list.replaceChildren();
 if(!matches.length){list.append(el('p',rows.length?'لا توجد نتائج مطابقة.':'لا توجد طلبات بعد.','empty'));return}
 const table=el('table'),head=table.createTHead().insertRow(),body=table.createTBody();
 table.setAttribute('aria-label','سجل الطلبات');
 for(const title of ['الطلب','العميل','النسخ','طريقة الدفع','المجموع','الحالة','الإجراءات']){
  const th=el('th',title);th.scope='col';head.append(th);
 }
 for(const [id,items] of matches){
  const row=body.insertRow(),first=items[0];
  const cell=cls=>{const td=row.insertCell();td.className=cls;return td};
  const date=new Intl.DateTimeFormat('ar-MA',{day:'numeric',month:'short',year:'numeric'}).format(new Date(first.created_at));
  cell('number').append(el('bdi',id.replace(/^IMAD-(CART-)?/,'')),el('small',date));
  cell('client').append(el('strong',first.name),el('small',first.city));
  const copies=cell('copies');
  for(const o of items)copies.append(el('div',(o.edition==='classic'?'العادية':'الكاتب')+' × '+o.quantity));
  const transfer=first.full_transfer||items.find(o=>o.edition==='collector')?.total||0;
  const cod=first.full_transfer?0:items.find(o=>o.edition==='classic')?.total||0;
  const pay=cell('method');
  if(transfer)pay.append(el('div',cod?'تحويل '+money(transfer):'تحويل بنكي'));
  if(cod)pay.append(el('div',transfer?'استلام '+money(cod):'عند الاستلام'));
  cell('sum').append(el('strong',money(cod+transfer)));
  const state=cell('state');
  for(const key of new Set(items.map(o=>o.status))){
   const badge=el('span',labels[key],'badge');badge.dataset.status=key;state.append(badge);
  }
  const open=el('button','التفاصيل','inspect');
  open.setAttribute('aria-label','تفاصيل طلب '+first.name+' '+id);
  open.onclick=()=>{renderDetails(items);present(sheet,open);sheet.scrollTop=0;$('#dismiss').focus()};
  const actions=el('div',null,'row-actions');actions.append(open,printer(id),removeButton(items));open.dataset.key=id;cell('actions').append(actions);
 }
 list.append(table);
}
function renderDetails(items){
 const list=$('#sheet-body');list.replaceChildren();
 const strip=el('div',null,'overview');
 strip.append(info('إجمالي الطلب',money(items.reduce((v,o)=>v+o.total,0))),printer(items[0].cart_id||items[0].id),removeButton(items));
 const who=items[0],customer=el('section',null,'recipient-info');
 customer.append(el('h3',who.name),el('bdi',who.phone),el('p',who.address+'، '+who.city));
 if(who.note)customer.append(el('p',who.note));
 list.append(strip,customer);
 const filtered=[...items].sort((a,b)=>Number(b.edition==='collector')-Number(a.edition==='collector'));
for(const o of filtered){const card=el('article',null,'order-card'),top=el('div',null,'order-top'),heading=el('div');heading.append(el('h3',editions[o.edition]+' × '+o.quantity),el('bdi',o.id));if(o.cart_id)heading.append(el('span','طلب سلة واحد / '+o.cart_id,'order-date cart-admin-group'));const date=new Date(o.created_at);if(!Number.isNaN(date.valueOf()))heading.append(el('span',new Intl.DateTimeFormat('ar-MA',{dateStyle:'medium',timeStyle:'short'}).format(date),'order-date'));const badge=el('span',labels[o.status]||o.status,'badge');badge.dataset.status=o.status;top.append(heading,badge);const meta=el('div',null,'order-meta');meta.append(info('النسخة',editions[o.edition]),info('الكمية',String(o.quantity)),info('ثمن النسخة',money(o.price)),info('التوصيل لهذا الجزء',money(o.shipping)),info(o.full_transfer?'قيمة هذا الجزء':'المجموع',money(o.total)));const detail=el('details',null,'order-detail'),detailGrid=el('div',null,'order-detail-grid');detailGrid.append(info('لمن النسخة؟',o.recipient==='gift'?'هدية لشخص آخر':o.recipient==='self'?'لصاحب الطلب':'—'),info('اسم الإهداء',o.dedication||'—'),...(o.email?[info('البريد الإلكتروني',o.email),info('رسالة التأكيد',({preview:'معاينة فقط',waiting:'بانتظار اعتماد التحويل',unconfigured:'غير مهيأة',queued:'في الانتظار',sending:'قيد الإرسال',accepted:'قبلها مزود البريد',failed:'تعذر تأكيد الإرسال'})[o.email_state]||'—')]:[]),info('طريقة الدفع',o.full_transfer?'تحويل كامل السلة · '+money(o.full_transfer):o.edition==='classic'?'عند الاستلام':'تحويل بنكي'),info('مرجع التحويل',o.reference));if(Array.isArray(o.copies)){const copies=el('div',null,'cart-admin-copies');copies.append(el('strong','الإهداء لكل نسخة'));o.copies.forEach((item,i)=>copies.append(preparation(o,i,item)));detailGrid.append(copies)}detail.open=false;detail.append(el('summary','تفاصيل التوصيل والدفع'),detailGrid);card.append(top,meta,detail);if(o.full_transfer)card.append(el('p','تحويل واحد للسلة كاملة: '+money(o.full_transfer)+' · لا تحصيل عند التسليم.','subnote'));
paymentReview(o,card);
if(o.full_transfer&&o.edition==='classic'){
 card.append(el('p','تُدار هذه النسخ مع نسخة الكاتب في السلة نفسها.','subnote'));list.append(card);continue;
}
const choices=(allowed[o.status]||[]).filter(v=>!(o.edition==='collector'&&v==='confirmed'&&!o.has_receipt));if(choices.length){const bottom=el('div',null,'order-bottom');for(const state of choices){
 const title=o.status==='transfer_submitted'?({confirmed:reviewLabels.accepted,awaiting_transfer:reviewLabels.resubmit,cancelled:reviewLabels.rejected}[state]):({confirmed:'تأكيد الطلب',cancelled:'إلغاء الطلب',shipped:'تأكيد الشحن',delivered:'تأكيد التسليم'}[state]||labels[state]);
 const b=el('button',title,state==='cancelled'?'danger':'button primary');b.type='button';b.dataset.state=state;
 b.onclick=async()=>{
 if(busy)return;
 if(o.edition==='classic'&&state!=='cancelled'&&!confirm('هل تريد تنفيذ «'+title+'»؟'))return;
 let verified_amount;
if(o.edition==='collector'&&state==='confirmed'){
 const value=prompt('أدخل المبلغ المستلم فعليًا بالدرهم لتأكيد التحويل.');
 if(value===null)return;
 verified_amount=Math.round(Number(value.trim().replace(',','.'))*100);
 if(!/^\d+(?:[.,]\d{1,2})?$/.test(value.trim())||verified_amount!==(o.full_transfer??o.total)){$('#sheet-error').textContent='المبلغ لا يطابق مبلغ التحويل المطلوب.';return}
}
if(o.edition==='collector'&&state==='confirmed'&&!confirm('هل تحققت من وصول التحويل البنكي الفعلي قبل تأكيد الطلب؟'))return;if(state==='cancelled'&&!confirm('هل تريد إلغاء هذا الطلب؟'))return;busy=true;b.disabled=true;try{await api('status','POST',{id:o.id,status:state,verified_amount,receipt_version:o.receipt_version});notify('تم تحديث حالة الطلب');await loadOrders()}catch(e){notify(e.message);$('#sheet-error').textContent=e.message}finally{busy=false;b.disabled=false}};bottom.append(b)}if(o.edition==='collector'&&['awaiting_transfer','transfer_submitted'].includes(o.status))bottom.append(el('p','لا تؤكد الشحن إلا بعد التحقق من وصول التحويل البنكي.','subnote'));if(o.status==='transfer_submitted')card.append(bottom);else card.insertBefore(bottom,detail)}list.append(card)}}
async function loadOrders(){const data=await api('orders');$('#orders-error').textContent='';if(sheet.open)sheet.close();rows=data.orders;allowed=data.allowed;totals=data.totals||null;inventory=data.inventory||inventory;const f=$('#settings-form');for(const [edition,key] of [['classic','classic_stock'],['collector','collector_stock']]){const field=f.elements[key],value=field.value===''?null:Number(field.value);if(value===stockSnapshot[key]){stockSnapshot[key]=inventory[edition];field.value=inventory[edition]??''}}renderStats();render()}
for(const [key,label] of Object.entries(labels)){const o=el('option',label);o.value=key;$('#status-filter').append(o)}
$('#search').addEventListener('input',render);$('#status-filter').addEventListener('change',render);$('#edition-filter').addEventListener('change',render);
$('#refresh').addEventListener('click',()=>loadOrders().catch(e=>$('#orders-error').textContent=e.message));
$$('[data-tab]').forEach(b=>b.addEventListener('click',()=>{$$('[data-tab]').forEach(x=>{x.classList.toggle('active',x===b);x.setAttribute('aria-pressed',String(x===b))});const editor=b.dataset.tab==='editor';$('#editor-panel').hidden=!editor;
 if(editor&&$('#editor-form').hidden)loadEditor();
 $('#orders-panel').hidden=b.dataset.tab!=='orders';$('#settings-panel').hidden=b.dataset.tab!=='settings';$('#stats').hidden=b.dataset.tab!=='orders';$('#admin-page-title').textContent=b.dataset.tab==='orders'?'سجل الطلبات':editor?'محتوى الموقع':'إعدادات المتجر';$('.admin-subtitle').textContent=b.dataset.tab==='orders'?'تابع الطلبات ومراجعة الدفع والتسليم في مكان واحد.':editor?'تحرير النصوص وبيانات التواصل.':'إعداد الأثمنة والتوصيل والمخزون والتحويل البنكي.'}));
$('#login-form').addEventListener('submit',async e=>{e.preventDefault();const f=e.currentTarget,b=f.querySelector('button');b.disabled=true;$('#login-error').textContent='';try{await api('login','POST',{password:f.elements.password.value});await loadSettings();await loadOrders();showDashboard();f.reset()}catch(err){$('#login-error').textContent=err.message}finally{b.disabled=false}});
$('#logout').addEventListener('click',async()=>{try{await api('logout','POST',{});showLogin();rows=[];$('#orders').replaceChildren()}catch(e){$('#orders-error').textContent=e.message}});
$('#settings-form').addEventListener('submit',async e=>{e.preventDefault();const f=e.currentTarget,b=f.querySelector('button'),msg=$('#settings-msg');const data=Object.fromEntries(new FormData(f));for(const k of ['classic_price','collector_price','shipping'])data[k]=Math.round(Number(data[k])*100);for(const key of ['classic_stock','collector_stock']){data[key]=data[key]===''?null:Number(data[key]);if(data[key]===stockSnapshot[key])delete data[key];else data[key+'_expected']=stockSnapshot[key]}data.orders_enabled=f.elements.orders_enabled.checked;b.disabled=true;try{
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
 if(o.edition==='collector'&&(o.status==='awaiting_transfer'||o.status==='transfer_submitted'&&!o.has_receipt)){
  const label=el('label','إرفاق إثبات بديل بعد استلامه من العميل · حتى 10 ميغابايت');
  const input=el('input');input.type='file';input.accept='image/*';label.append(input);
  const upload=el('button','حفظ الإثبات للمراجعة','primary');upload.type='button';
  upload.onclick=async()=>{
   upload.disabled=true;input.disabled=true;upload.textContent='جار تجهيز الإثبات…';
   try{
    if(!input.files.length)throw Error('اختر صورة الإثبات.');
    const form=new FormData();form.set('id',o.id);
    if(o.full_transfer)form.set('expected_transfer',String(o.full_transfer));
    form.set('receipt',await prepareProof(input.files[0]),'proof.png');
    const response=await fetch('/api/admin/receipt',{method:'POST',body:form});
    if(response.status===401){showLogin();return}
    if(!response.ok)throw Error((await response.json()).error||'تعذر حفظ الإثبات.');
    await loadOrders();
   }catch(e){$('#sheet-error').textContent=e.message}finally{upload.disabled=false;input.disabled=false;upload.textContent='حفظ الإثبات للمراجعة'}
  };
  card.append(label,upload);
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
   if(response.status===401){showLogin();return}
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

const ticket=$('#ticket'),slip=$('#slip'),printNow=$('#print-now');
let generation=0;
function printer(id){
 const button=el('button','طباعة الملصق','printer');
 button.type='button';
 button.innerHTML='<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M6 9V3h12v6M6 18H2V9h20v9h-4M6 14h12v8H6zM17 11.5h2"/></svg>طباعة الملصق';
 button.setAttribute('aria-label','طباعة الملصق '+id);
 button.onclick=async()=>{
  const seq=++generation;
  slip.replaceChildren();printNow.disabled=true;
  const msg=$('#ticket-msg');msg.textContent='جارٍ تحديث بيانات الطلب…';
  present(ticket,button);ticket.scrollTop=0;
  try{
   const data=await api('orders');
   if(!ticket.open||seq!==generation)return;
   const items=data.orders.filter(o=>(o.cart_id||o.id)===id);
   if(!items.length)throw Error();
   const head=el('header');const brand=el('div');brand.dir='ltr';
   brand.append(el('strong','IMAD LAABAS'),el('small','SHIPPING LABEL'));head.append(brand,el('h2','ملصق الشحن'));slip.append(head);
   for(const [key,value,cls] of ticketRows(items,editions,labels,money)){
    const row=info(key,value);row.className=cls||'';slip.append(row);
   }
   slip.classList.toggle('dense',items[0].address.length+items[0].name.length+items[0].city.length>200);msg.textContent='';printNow.disabled=false;
  }catch{if(seq===generation)msg.textContent='تعذر تحديث الطلب. أغلق المعاينة وأعد المحاولة.'}
 };
 return button;
}
$('#paper').onchange=()=>{slip.dataset.size=$('#paper').value;ticket.dataset.size=slip.dataset.size};
$('#paper').onchange();
$('#ticket-close').onclick=()=>ticket.close();
ticket.onclose=()=>{if(!ticket.open){generation++;slip.replaceChildren();printNow.disabled=true}};
printNow.onclick=()=>{if(ticket.open&&!printNow.disabled)window.print()};

let busy=false,timer;
function notify(text){
 const bar=$('#notice');bar.textContent=text;clearTimeout(timer);
 timer=setTimeout(()=>bar.textContent='',4000);
}
const ask=$('#question');
function removeButton(items){
 const button=el('button','حذف','danger remove');
 button.insertAdjacentHTML('afterbegin','<svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7"/></svg>');
 button.onclick=()=>{
  if(busy)return;
  const eligible=items.every(o=>['cancelled','delivered'].includes(o.status));
  $('#ask-title').textContent=eligible?'حذف الطلب من السجل؟':'لا يمكن حذف طلب نشط';
  $('#ask-text').textContent=eligible?'سيُحذف طلب '+items[0].name+' من القائمة مع حفظ سجل المراجعة والإثبات. لن يتغير المخزون.':'يجب إلغاء الطلب أو إتمام تسليمه أولاً. الحذف لا يلغي الطلب.';
  $('#no').textContent=eligible?'لا، رجوع':'رجوع';
  $('#yes').hidden=!eligible;
  present(ask,button);$('#no').focus();
  $('#yes').onclick=async()=>{
   if(!eligible||busy)return;
   busy=true;$('#yes').disabled=true;
   try{
    await api('archive','POST',{id:items[0].cart_id||items[0].id});
    ask.close();notify('حُذف الطلب من السجل');
    await loadOrders();
   }catch(e){if(ask.open)$('#ask-text').textContent=e.message;else notify(e.message)}
   finally{busy=false;$('#yes').disabled=false}
  };
 };
 return button;
}
$('#no').onclick=()=>ask.close();
const stack=[];
function present(dialog,trigger){
 const entry={dialog,trigger,y:scrollY,token:crypto.randomUUID()};
 stack.push(entry);history.pushState({modal:entry.token},'');dialog.showModal();
}
function restore(entry){
 window.scrollTo({top:entry.y,behavior:'instant'});
 const target=entry.trigger.isConnected?entry.trigger:$$('.inspect').find(x=>x.dataset.key===entry.trigger.dataset.key)||$('#refresh');
 target.focus({preventScroll:true});
}
window.addEventListener('popstate',()=>{
 const entry=stack.at(-1);
 if(entry&&history.state?.modal!==entry.token){
  stack.pop();entry.dialog.close();restore(entry);
 }else if(!entry&&history.state?.modal)history.replaceState(null,'');
});
for(const d of [sheet,ticket,ask]){
 d.addEventListener('close',()=>{
  const i=stack.findIndex(e=>e.dialog===d);
  if(i<0||d.open)return;
  const [entry]=stack.splice(i,1);
  if(history.state?.modal===entry.token)history.back();
  restore(entry);
 });
 let outside=false;
 const beyond=e=>{const r=d.getBoundingClientRect();return e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom};
 d.addEventListener('pointerdown',e=>outside=beyond(e));
 d.addEventListener('click',e=>{if(outside&&beyond(e)&&!busy&&![...d.querySelectorAll('input[type=file]')].some(i=>i.files.length))d.close();outside=false});
}

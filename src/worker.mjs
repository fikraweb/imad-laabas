import {enabled as emailEnabled,afterApproval,afterCommit,drain,enqueue} from './mail.mjs';
import {mailbox} from '../public/mailbox.js';
import {MAX_COPIES_PER_EDITION,CHECKOUT_JSON_LIMIT} from '../public/quantity.js';
function buyerEmail(value,env){
 // 007 requires a non-null value. This marker is not a mailbox and cannot be sent.
 if(!emailEnabled(env))return 'no-mail';
 const email=mailbox(value);
 if(!email)fail('أدخل بريدًا إلكترونيًا صالحًا.');
 return email;
}
import {validPNG} from './proof.mjs';
const encoder=new TextEncoder();
const headers={'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff','referrer-policy':'same-origin','x-frame-options':'DENY'};
const json=(x,status=200,h={})=>new Response(JSON.stringify(x),{status,headers:{...headers,...h}});
class Problem extends Error{constructor(message,status=400){super(message);this.status=status}}
const fail=(s,status=400)=>{throw new Problem(s,status)};
const text=(x,max,min=1)=>typeof x==='string'&&x.trim().length>=min&&x.trim().length<=max?x.trim():fail('يرجى مراجعة المعلومات المدخلة.');
const match=(x,re)=>typeof x==='string'&&re.test(x);
function toHex(b){return Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,'0')).join('')}
async function sha(s){return toHex(await crypto.subtle.digest('SHA-256',encoder.encode(s)))}
async function hmac(s,secret){let key=await crypto.subtle.importKey('raw',encoder.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);return toHex(await crypto.subtle.sign('HMAC',key,encoder.encode(s)))}
function safeEqual(a,b){if(typeof a!=='string'||typeof b!=='string'||a.length!==b.length)return false;let x=0;for(let i=0;i<a.length;i++)x|=a.charCodeAt(i)^b.charCodeAt(i);return x===0}
const nonce=(bytes=24)=>toHex(crypto.getRandomValues(new Uint8Array(bytes)));
const demo=env=>env.PREVIEW_MODE==='true';
const timestamp=()=>new Date().toISOString();
function requireDb(env){if(!env.DB)fail('المتجر قيد الإعداد. حاول لاحقًا.',503)}
async function body(request,limit=12000){if(Number(request.headers.get('content-length')||0)>limit)fail('البيانات كبيرة جدًا.',413);const raw=await request.text();if(raw.length>limit)fail('البيانات كبيرة جدًا.',413);try{const b=JSON.parse(raw);if(!b||typeof b!=='object'||Array.isArray(b))throw Error();return b}catch{fail('البيانات غير صالحة.')}}
function ensureOrigin(request){const origin=request.headers.get('origin');if(origin&&origin!==new URL(request.url).origin)fail('الطلب غير مسموح به.',403);const fetchSite=request.headers.get('sec-fetch-site');if(fetchSite==='cross-site')fail('الطلب غير مسموح به.',403)}
const contentLimits={author:50,bio:950,synopsis:2200,statement:120,description:100,
 classic:32,collector:32,classicBenefits:480,collectorBenefits:650,email:120,instagram:240};
function checkedContent(values){
 if(!values||typeof values!=='object'||Array.isArray(values))fail('المحتوى غير صالح.');
 const clean={};
 for(const [key,raw] of Object.entries(values)){
  if(!Object.hasOwn(contentLimits,key)||typeof raw!=='string')fail('حقل غير صالح.');
  const value=raw.trim();
  const lines=value.split('\n'),list=key.endsWith('Benefits');
  if(!value||value.length>contentLimits[key]||/[<>\p{Cf}\r\t\x00-\x09\x0b-\x1f\x7f]/u.test(value)
    ||lines.length>(list?8:['bio','synopsis'].includes(key)?12:1)
    ||lines.some(l=>!l.trim()||(list&&l.length>90)))fail('راجع طول النص وعدد الأسطر والرموز.');
  if(key==='email'&&!/^[a-z0-9._+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(value))fail('البريد الإلكتروني غير صالح.');
  if(key==='instagram'&&!/^https:\/\/(?:www\.)?instagram\.com\/[a-zA-Z0-9_][a-zA-Z0-9_.]{0,29}\/?(?:\?[a-zA-Z0-9_=&%-]+)?$/.test(value))fail('أدخل رابط حساب إنستغرام صحيحًا.');
  clean[key]=value;
 }
 return clean;
}
async function profile(env){
 const found=await env.DB.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE type='table' AND name IN ('site_profile','copy_preparation')").first();
 if(found.n!==2)return null;
 return env.DB.prepare('SELECT content,revision,delivery_configured FROM site_profile WHERE id=1').first();
}
async function editorial(request,env){
 const current=await profile(env);
 if(!current)fail('يلزم تثبيت تحديث لوحة التحكم 004.',503);
 if(request.method==='POST'){
  const {content,revision}=await body(request);
  if(!Number.isSafeInteger(revision))fail('رقم المراجعة غير صالح.');
  const clean=checkedContent(content);
  const result=await env.DB.prepare('UPDATE site_profile SET content=?,revision=revision+1 WHERE id=1 AND revision=?').bind(JSON.stringify(clean),revision).run();
  if(!result.meta.changes)fail('تغيّر المحتوى. حدّث الصفحة قبل الحفظ.',409);
  return json({content:clean,revision:revision+1});
 }
 return json({content:checkedContent(JSON.parse(current.content)),revision:current.revision});
}
async function prepareCopy(request,env){
 const {id,position,ready}=await body(request);
 if(typeof id!=='string'||!/^IMAD-[A-F0-9]{10}$/.test(id)||!Number.isInteger(position)||position<0||typeof ready!=='boolean')fail('بيانات النسخة غير صالحة.');
 if(!await profile(env)||!await cartTablesReady(env))fail('يلزم تحديث قاعدة البيانات.',503);
 const result=await env.DB.prepare(`INSERT INTO copy_preparation(order_id,position,ready)
 SELECT o.id,?,? FROM orders o JOIN cart_order_items i ON i.order_id=o.id
 WHERE o.id=? AND o.demo=? AND o.quantity>? AND o.status NOT IN ('cancelled','delivered','shipped')
 ON CONFLICT(order_id,position) DO UPDATE SET ready=excluded.ready`).bind(position,+ready,id,demoFlag(env),position).run();
 if(!result.meta.changes)fail('تعذر تحديث حالة تجهيز النسخة.',409);
 return json({ok:true});
}
async function settings(env){requireDb(env);const s=await env.DB.prepare('SELECT * FROM settings WHERE id=1').first();if(!s)fail('المتجر قيد الإعداد.',503);const site=await profile(env);
 const ready=await env.DB.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='private_transfer_document'").first();
 const doc=ready&&await env.DB.prepare('SELECT revision,binding FROM private_transfer_document WHERE id=1').first();
 const documentRevision=doc&&doc.binding===await sha(JSON.stringify(bankOf(s)))?doc.revision:null;
 return {...s,documentRevision,shipping:site?.delivery_configured?s.shipping:ORDER_DELIVERY,site}}
const bankOf=s=>({bank:s.bank,holder:s.holder,rib:s.rib});
const demoFlag=env=>demo(env)?1:0;
async function inventory(env){const rows=await env.DB.prepare('SELECT edition,stock FROM inventory WHERE demo=?').bind(demoFlag(env)).all();return Object.fromEntries(['classic','collector'].map(e=>[e,rows.results.find(x=>x.edition===e)?.stock??null]))}
const PROVISIONAL_PRICES={classic:8500,collector:18500};
// New quotes only. Historical orders always use their recorded amounts.
const ORDER_DELIVERY=3500;
async function settingsInfo(env){const [s,stock]=await Promise.all([settings(env),inventory(env)]);return {editor_ready:!!s.site,cart_ready:await cartTablesReady(env),content:s.site?checkedContent(JSON.parse(s.site.content)):{},settings:{...s,site:undefined,shipping:s.shipping,classic_price:s.classic_price||PROVISIONAL_PRICES.classic,collector_price:s.collector_price||PROVISIONAL_PRICES.collector,classic_stock:stock.classic,collector_stock:stock.collector},prices_provisional:!s.classic_price||!s.collector_price,preview:demo(env)}}
async function cartTablesReady(env){return (await env.DB.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE type='table' AND name IN ('cart_orders','cart_order_items')").first())?.n===2}
async function catalog(env){const [s,stock,cart_ready]=await Promise.all([settings(env),inventory(env),cartTablesReady(env)]);return {...config(s,env,stock),email_required:emailEnabled(env),content:s.site?checkedContent(JSON.parse(s.site.content)):{},cart_ready}}

function config(s,env,stock={classic:null,collector:null}){const p=demo(env),classic=s.classic_price||PROVISIONAL_PRICES.classic,collector=s.collector_price||PROVISIONAL_PRICES.collector;
return {preview:p,prices_provisional:!s.classic_price||!s.collector_price,canOrder:p||!!(s.orders_enabled&&s.classic_price&&s.collector_price&&s.documentRevision&&s.holder&&s.rib),shipping:s.shipping,products:{classic:{price:classic,stock:stock.classic??null},collector:{price:collector,stock:stock.collector??null}}}}
async function checkLimit(env,key,limit,windowSeconds=600){const now=Math.floor(Date.now()/1000/windowSeconds);const row=await env.DB.prepare('INSERT INTO login_limits(key,window,count) VALUES(?,?,1) ON CONFLICT(key) DO UPDATE SET count=CASE WHEN window=excluded.window THEN count+1 ELSE 1 END,window=excluded.window RETURNING count').bind(key,now).first();if(row?.count>limit)fail('محاولات كثيرة. حاول لاحقًا.',429)}
async function ipKey(request,scope){const ip=request.headers.get('cf-connecting-ip')||'local';return scope+':'+(await sha(ip))}
async function auth(request,env){const s=env.ADMIN_PASSWORD;if(typeof s!=='string'||s.length<12)fail('فضاء الإدارة غير مهيأ.',503);const cookies=request.headers.get('cookie')||'';let c=cookies.split(';').map(x=>x.trim()).find(x=>x.startsWith('imad_session='))?.slice(13);if(!c)fail('يرجى تسجيل الدخول.',401);const [expiry,n,sig,...rest]=c.split('.');if(rest.length||!match(expiry,/^\d+$/)||!match(n,/^[a-f0-9]{32}$/)||!match(sig,/^[a-f0-9]{64}$/)||Number(expiry)<Date.now()||!safeEqual(sig,await hmac(expiry+'.'+n,s)))fail('انتهت جلسة الإدارة. يرجى تسجيل الدخول.',401)}
function cookie(request,value,maxAge){return 'imad_session='+value+'; Path=/api/admin; HttpOnly; SameSite=Strict; Max-Age='+maxAge+(new URL(request.url).protocol==='https:'?'; Secure':'')}
async function login(request,env){requireDb(env);const password=env.ADMIN_PASSWORD;if(typeof password!=='string'||password.length<12)fail('فضاء الإدارة غير مهيأ.',503);await checkLimit(env,await ipKey(request,'login'),8,600);const b=await body(request);if(typeof b.password!=='string'||b.password.length>300||!safeEqual(await sha(b.password),await sha(password)))fail('كلمة المرور غير صحيحة.',401);const value=(Date.now()+4*3600*1000)+'.'+nonce(16);return json({ok:true},200,{'set-cookie':cookie(request,value+'.'+await hmac(value,password),14400)})}
function validOrder(b){if(!['classic','collector'].includes(b.edition))fail('اختر نسخة صالحة.');const quantity=Number(b.quantity);if(!Number.isInteger(quantity)||quantity<1||quantity>MAX_COPIES_PER_EDITION)fail('الكمية غير صالحة.');const phone=text(b.phone,20,8).replace(/[٠-٩۰-۹]/g,c=>String(c.charCodeAt(0)-(c.charCodeAt(0)>=0x6f0?0x6f0:0x660))).replace(/[\s()-]/g,'');if(!match(phone,/^\+?\d{8,15}$/))fail('رقم الهاتف غير صالح.');
const recipient=b.recipient===undefined?'self':b.recipient;
if(!['self','gift'].includes(recipient))fail('اختر لمن هذه النسخة.');
const nameForBook=b.dedication===undefined?'':b.dedication;
if(typeof nameForBook!=='string'||nameForBook.length>80||/[<>\p{Cc}\p{Cf}]/u.test(nameForBook))fail('أدخل اسمًا صالحًا للإهداء.');
return {recipient,dedication:recipient==='gift'?(nameForBook.trim()||null):null,edition:b.edition,quantity,name:text(b.name,100,2),phone,city:text(b.city,100,2),address:text(b.address,500,4),note:text(b.note||'',500,0)}}
async function newOrder(request,env,ctx){const s=await settings(env),stock=await inventory(env),c=config(s,env,stock);if(!c.canOrder)fail('الطلبات غير متاحة حاليًا.',503);await checkLimit(env,await ipKey(request,'order'),12,600);const payload=await body(request),o=validOrder(payload);if(payload.items!==undefined||o.edition==='collector')fail('استعمل نافذة الطلب لإرفاق الإثبات.');const price=c.products[o.edition].price,shipping=c.shipping;if(stock[o.edition]!==null&&o.quantity>stock[o.edition])fail('الكمية المطلوبة غير متوفرة في المخزون.',409);if(!price)fail('هذه النسخة غير متاحة حاليًا.',503);const id='IMAD-'+nonce(5).toUpperCase();const token=nonce();const total=price*o.quantity+shipping;if(payload.expected_total!==undefined&&(!Number.isSafeInteger(payload.expected_total)||payload.expected_total!==total))fail('تغيّر مجموع الطلب. راجع المبلغ المحدّث ثم أعد التأكيد.',409);const status=o.edition==='classic'?'new':'awaiting_transfer';const t=timestamp(),bank=o.edition==='collector'?bankOf(s):{bank:'',holder:'',rib:''};
const email=buyerEmail(payload.email,env);
if(!demo(env)&&!match(payload.checkout_key,/^[a-f0-9]{48}$/))fail('أعد فتح نافذة الطلب.');
const legacyKey=demo(env)?null:await sha('legacy:'+payload.checkout_key);
async function replay(){
 if(!legacyKey)return null;
 const old=await env.DB.prepare('SELECT o.id,o.edition,o.quantity,o.price,o.shipping,o.total FROM order_notifications n JOIN orders o ON n.reference=o.id WHERE n.legacy_key=? AND o.demo=0').bind(legacyKey).first();
 return old?json(old,201):null;
}
const previous=await replay();if(previous)return previous;
try{await env.DB.batch([env.DB.prepare('INSERT INTO orders(id,token_hash,edition,name,phone,city,address,note,recipient,dedication,quantity,price,shipping,total,status,bank,holder,rib,created_at,updated_at,demo) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)').bind(id,await sha(token),o.edition,o.name,o.phone,o.city,o.address,o.note,o.recipient,o.dedication,o.quantity,price,shipping,total,status,bank.bank,bank.holder,bank.rib,t,t,demoFlag(env)),
 enqueue(env,id,email,[{...o,price}],shipping,total,false,legacyKey)])}catch(e){
 const existing=await replay();if(existing)return existing;if(String(e?.message||'').includes('insufficient_stock'))fail('الكمية المطلوبة غير متوفرة في المخزون.',409);throw e}
afterCommit(env,ctx,id);return json({id,edition:o.edition,quantity:o.quantity,price,shipping,total,status,bank},201)}
// Mixed carts created under this policy have one payment owner. The original
// unprefixed request hashes and line allocations remain valid for old orders.
const fullPrefix='full:';
async function fullPayment(env,id){
 if(!await cartTablesReady(env))return null;
 return env.DB.prepare(`SELECT c.id AS cart_id,owner.total AS full_transfer,owner.id AS payment_owner
  FROM cart_order_items i JOIN cart_orders c ON c.id=i.cart_id
  JOIN cart_order_items peer ON peer.cart_id=c.id JOIN orders owner ON owner.id=peer.order_id
  WHERE i.order_id=? AND c.demo=? AND owner.demo=c.demo AND owner.edition='collector'
  AND c.request_hash LIKE 'full:%'`).bind(id,demoFlag(env)).first();
}
function lineView(o,amount){
 if(!amount)return o;
 return {...o,total:o.quantity*o.price+o.shipping,full_transfer:amount};
}


function validCart(b,env){
 if(!match(b.checkout_key,/^[a-f0-9]{48}$/)||!Array.isArray(b.items)||b.items.length<1||b.items.length>2)fail('بيانات السلة غير صالحة.');
 const seen=new Set(),items=[];
 let contact;
 for(const item of b.items){
  if(!item||typeof item!=='object'||Array.isArray(item)||seen.has(item.edition)||!Number.isInteger(item.quantity)||!Array.isArray(item.copies)||item.copies.length!==item.quantity)fail('تحقق من النسخ والكميات.');
  const o=validOrder({...b,edition:item.edition,quantity:item.quantity,recipient:'self',dedication:''});
  contact={email:buyerEmail(b.email,env),name:o.name,phone:o.phone,city:o.city,address:o.address,note:o.note};seen.add(o.edition);
  const copies=item.copies.map(copy=>{
   if(!copy||typeof copy!=='object'||Array.isArray(copy)||!['self','gift'].includes(copy.recipient))fail('حدد المستفيد من كل نسخة.');
   const c=validOrder({...o,recipient:copy.recipient,dedication:copy.dedication??''});
   return {recipient:c.recipient,dedication:c.dedication};
  });
  items.push({edition:o.edition,quantity:o.quantity,copies});
 }
 items.sort((a,b)=>a.edition.localeCompare(b.edition));
 return {...contact,items};
}
async function readCart(env,id,hash){
 const group=await env.DB.prepare('SELECT id,shipping,request_hash FROM cart_orders WHERE id=? AND token_hash=? AND demo=?').bind(id,hash,demoFlag(env)).first();
 if(!group)return null;
 const rows=await env.DB.prepare('SELECT orders.*, EXISTS(SELECT 1 FROM payment_receipts WHERE order_id=orders.id) AS has_receipt FROM orders JOIN cart_order_items i ON i.order_id=orders.id WHERE i.cart_id=? AND orders.demo=? ORDER BY orders.edition').bind(id,demoFlag(env)).all();
 const orders=rows.results.map(publicOrder);
 const cod=orders.filter(o=>o.edition==='classic').reduce((a,o)=>a+o.total,0);
 const transfer=orders.filter(o=>o.edition==='collector').reduce((a,o)=>a+o.total,0);
 return {id:group.id,shipping:group.shipping,total:cod+transfer,cod,transfer,
  orders:group.request_hash.startsWith(fullPrefix)?orders.map(o=>lineView(o,transfer)):orders};
}
async function findCartByKey(env,hash){return env.DB.prepare('SELECT id,request_hash FROM cart_orders WHERE token_hash=? AND demo=?').bind(hash,demoFlag(env)).first()}
async function proofImage(file){
 if(!file||typeof file.arrayBuffer!=='function')fail('أرفق صورة إثبات التحويل.');
 if(!file.size||file.size>RECEIPT_MAX)fail('الحد الأقصى للصورة 10 ميغابايت.',413);
 if(file.size>STORED_PROOF_MAX)fail('أعد اختيار الصورة لتجهيزها قبل الإرسال.',413);
 const buffer=await file.arrayBuffer();
 if(file.type!=='image/png'||!await validPNG(buffer))fail('صورة الإثبات غير صالحة.',415);
 return buffer;
}
async function reviewReady(env){
 const r=await env.DB.prepare("SELECT count(*) n FROM sqlite_master WHERE (type='table' AND name='transfer_reviews') OR (type='trigger' AND name='record_transfer_review')").first();
 return r.n===2;
}
// Bind the quote to the exact validated cart and the current private document.
async function quoteId(s,order,key){
 return sha(JSON.stringify(["prepaid-v1",s.documentRevision,bankOf(s),order,key,s.classic_price,s.collector_price,s.shipping]));
}
async function transferInfo(request,env){
 await checkLimit(env,await ipKey(request,'quote'),30,600);
 const s=await settings(env);
 if(!config(s,env).canOrder||!await reviewReady(env))fail('التحويل غير متاح.',503);
 if(demo(env)||!s.documentRevision||!await cartTablesReady(env))fail('التحويل غير متاح.',503);
 const payload=await body(request,CHECKOUT_JSON_LIMIT),order=validCart(payload,env);
 const special=order.items.find(i=>i.edition==='collector');
 if(!special)fail('لا تتطلب هذه السلة تحويلاً.',403);
 const stock=await inventory(env),products=config(s,env,stock).products;
 const total=order.items.reduce((v,i)=>v+i.quantity*products[i.edition].price,s.shipping);
 const amount=total;
 if(total!==payload.expected_total||amount!==payload.expected_transfer||
    order.items.some(i=>stock[i.edition]!=null&&stock[i.edition]<i.quantity))fail('راجع الكميات والمبلغ.',409);
 const doc=await env.DB.prepare('SELECT jpeg FROM private_transfer_document WHERE id=1 AND revision=?').bind(s.documentRevision).first();
 if(!doc)fail('راجع بيانات التحويل.',409);
 return json({bank:bankOf(s),jpeg:doc.jpeg,snapshot:await quoteId(s,order,payload.checkout_key)},200,{'cache-control':'private, no-store'});

}
async function cartBody(request){
 if(!request.headers.get('content-type')?.startsWith('multipart/form-data'))return [await body(request,CHECKOUT_JSON_LIMIT),null];
 const f=await boundedForm(request),raw=f.get('order');
 if(typeof raw!=='string'||raw.length>CHECKOUT_JSON_LIMIT||f.getAll('receipt').length!==1)fail('بيانات الطلب غير صالحة.');
 return [await body(new Request(request.url,{method:'POST',body:raw}),CHECKOUT_JSON_LIMIT),f.get('receipt')];
}
async function newCart(request,env,ctx){
 const s=await settings(env),stock=await inventory(env),c=config(s,env,stock);
 if(!c.canOrder||!await cartTablesReady(env))fail('الطلبات من السلة غير متاحة حاليًا.',503);
 await checkLimit(env,await ipKey(request,'order'),12,600);
 const [payload,file]=await cartBody(request),o=validCart(payload,env),key=payload.checkout_key,hash=await sha(key);
 // The repeat key never contains contact information; only a digest is persisted.
 const digest=await sha(JSON.stringify({order:o,expected_total:payload.expected_total}));
 async function existing(){
  const old=await findCartByKey(env,hash);
  if(!old)return null;
  if(old.request_hash.startsWith(fullPrefix)){
   const stored=await readCart(env,old.id,hash);
   if(payload.expected_transfer!==stored.transfer)fail('تغيّر مبلغ التحويل. راجع الطلب.',409);
  }
  if(old.request_hash!==digest&&old.request_hash!==fullPrefix+digest)fail('هذه السلة سبق تسجيلها ببيانات مختلفة.',409);
  // A retry acknowledges the original amount only. Never expose live order state.
  const {id,shipping,total,cod,transfer}=await readCart(env,old.id,hash);
  return json({id,shipping,total,cod,transfer},201);
 }
 const previous=await existing();if(previous)return previous;
 const shipping=c.shipping||0,total=o.items.reduce((sum,i)=>sum+c.products[i.edition].price*i.quantity,shipping);
 if(!Number.isSafeInteger(payload.expected_total)||payload.expected_total!==total)fail('تغيّر مجموع الطلب. راجع الأسعار ثم أعد التأكيد.',409);
 for(const item of o.items){if(!c.products[item.edition].price)fail('سعر النسخة غير متاح.',503);if(stock[item.edition]!==null&&stock[item.edition]<item.quantity)fail('الكمية المطلوبة غير متوفرة في المخزون.',409)}
 const collector=o.items.find(i=>i.edition==='collector');
 const transfer=collector?total:0;
 if(collector&&!await reviewReady(env))fail('التحويل غير متاح.',503);
 if((collector||payload.expected_transfer!==undefined)&&payload.expected_transfer!==transfer)fail('تغيّر مبلغ التحويل. راجع الطلب.',409);
 if(collector&&!demo(env)&&payload.bank_snapshot!==await quoteId(s,o,key))fail('تغيّرت بيانات التحويل. راجع الإدارة قبل الدفع.',409);
 if(!collector&&file)fail('لا يلزم إثبات للدفع عند الاستلام.');
 const proof=collector?await proofImage(file):null;
 const cartId='IMAD-CART-'+nonce(6).toUpperCase(),now=timestamp(),demoValue=demoFlag(env);
 const statements=[env.DB.prepare('INSERT INTO cart_orders(id,token_hash,request_hash,demo,shipping,created_at) VALUES(?,?,?,?,?,?)').bind(cartId,hash,o.items.length===2?fullPrefix+digest:digest,demoValue,shipping,now)];
 let owner=null;
 const payer=collector?'collector':'classic';
 for(const item of o.items){
  const id='IMAD-'+nonce(5).toUpperCase(),price=c.products[item.edition].price;
  // Store the collectible amount once. The existing review trigger records
  // owner.total and revenue sums it once. Line values use snapshot price × qty.
  const delivery=item.edition===payer?shipping:0,amount=item.edition===payer?total:0;
  const status=collector?'transfer_submitted':'new';
  const bank={bank:'',holder:'',rib:''};
  if(item.edition==='collector')owner=id;
  const gift=item.copies.some(c=>c.recipient==='gift');
  const dedication=item.quantity===1?item.copies[0].dedication:null;
  statements.push(env.DB.prepare('INSERT INTO orders(id,token_hash,edition,name,phone,city,address,note,recipient,dedication,quantity,price,shipping,total,status,bank,holder,rib,created_at,updated_at,demo) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)').bind(id,hash,item.edition,o.name,o.phone,o.city,o.address,o.note,gift?'gift':'self',dedication,item.quantity,price,delivery,amount,status,bank.bank,bank.holder,bank.rib,now,now,demoValue));
  if(item.edition==='collector')statements.push(env.DB.prepare("INSERT INTO payment_receipts(order_id,mime,contents,bytes,updated_at) VALUES(?,'image/png',?,?,?)").bind(id,proof,proof.byteLength,now));
  statements.push(env.DB.prepare('INSERT INTO cart_order_items(order_id,cart_id,gifts) VALUES(?,?,?)').bind(id,cartId,JSON.stringify(item.copies)));
 }
 statements.push(enqueue(env,cartId,o.email,o.items.map(i=>({...i,price:c.products[i.edition].price})),shipping,total,transfer,null,owner));
 try{await env.DB.batch(statements)}catch(e){
  const repeat=await existing();if(repeat)return repeat;
  if(String(e?.message||'').includes('insufficient_stock'))fail('الكمية المطلوبة غير متوفرة في المخزون.',409);
  throw e;
 }
 if(!collector)afterCommit(env,ctx,cartId);
 return json(await readCart(env,cartId,hash),201);
}
function publicOrder(o){return {id:o.id,edition:o.edition,quantity:o.quantity,price:o.price,shipping:o.shipping,total:o.total,status:o.status,reference:o.reference,has_receipt:!!o.has_receipt}}
// Source file plus bounded multipart overhead. Only normalized PNGs enter the existing D1 row.
const RECEIPT_MAX=10*1024*1024;
const STORED_PROOF_MAX=1000000;
async function boundedForm(request){
 const type=request.headers.get('content-type')||'';if(!type.toLowerCase().startsWith('multipart/form-data;'))fail('الملف غير صالح.',400);
 const limit=RECEIPT_MAX+CHECKOUT_JSON_LIMIT+8192;const length=Number(request.headers.get('content-length')||0);if(length>limit)fail('حجم إثبات التحويل يتجاوز 10 ميغابايت.',413);
 const reader=request.body?.getReader();if(!reader)fail('الملف غير صالح.');
 const chunks=[];let size=0;try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>limit){await reader.cancel();fail('حجم إثبات التحويل يتجاوز 10 ميغابايت.',413)}chunks.push(value)}}finally{reader.releaseLock()}
 const buffer=new Uint8Array(size);let offset=0;for(const x of chunks){buffer.set(x,offset);offset+=x.byteLength}
 try{return await new Request(request.url,{method:'POST',headers:{'content-type':type},body:buffer}).formData()}catch{fail('تعذر قراءة الملف.')}
}
async function uploadReceipt(request,env){
 await checkLimit(env,await ipKey(request,'receipt'),12,600);
 const f=await boundedForm(request);
 const id=text(f.get('id'),40);
 const r=await env.DB.prepare('SELECT id,edition,status,reference,quantity,price,total,shipping,EXISTS(SELECT 1 FROM payment_receipts WHERE order_id=orders.id) AS has_receipt FROM orders WHERE id=? AND demo=?').bind(id,demoFlag(env)).first();
 if(!r)fail('الطلب غير موجود.',404);
 const group=await fullPayment(env,r.id);
 if(group&&f.get('expected_transfer')!==String(group.full_transfer))fail('تحقق من مبلغ التحويل الكامل.',409);
 if(r.edition!=='collector'||!['awaiting_transfer','transfer_submitted'].includes(r.status))fail('لا يمكن إرفاق إثبات لهذا الطلب.');
 if(r.status==='transfer_submitted'&&r.has_receipt)fail('الإثبات قيد المراجعة.',409);
 const buffer=await proofImage(f.get('receipt')),bytes=new Uint8Array(buffer),mime='image/png';
 const reference=text(f.get('reference')||r.reference||'',120,0),now=timestamp();
 const insertion=env.DB.prepare("INSERT INTO payment_receipts(order_id,mime,contents,bytes,updated_at) SELECT id,?,?,?,? FROM orders WHERE id=? AND demo=? AND edition='collector' AND (status='awaiting_transfer' OR (status='transfer_submitted' AND NOT EXISTS(SELECT 1 FROM payment_receipts WHERE order_id=orders.id))) ON CONFLICT(order_id) DO UPDATE SET mime=excluded.mime,contents=excluded.contents,bytes=excluded.bytes,updated_at=excluded.updated_at").bind(mime,buffer,bytes.length,now,r.id,demoFlag(env));
 const update=env.DB.prepare("UPDATE orders SET reference=?,status='transfer_submitted',updated_at=? WHERE id=? AND demo=? AND edition='collector' AND status IN ('awaiting_transfer','transfer_submitted') AND changes()=1").bind(reference,now,r.id,demoFlag(env));
 const writes=[insertion,update];
 if(group)writes.push(env.DB.prepare("UPDATE orders SET status='transfer_submitted',updated_at=? WHERE id IN (SELECT order_id FROM cart_order_items WHERE cart_id=?) AND edition='classic' AND status='awaiting_transfer' AND demo=? AND changes()=1").bind(now,group.cart_id,demoFlag(env)));
 const result=await env.DB.batch(writes);if(!result[0]?.meta?.changes||!result[1]?.meta?.changes)fail('تغيرت حالة الطلب. أعد المحاولة.',409);
 return json(lineView(publicOrder({...r,reference,status:'transfer_submitted',has_receipt:true}),group?.full_transfer));
}
async function downloadReceipt(env,id){
 if(!match(id,/^IMAD-[A-F0-9]{10}$/))fail('الملف غير موجود.',404);
 const r=await env.DB.prepare('SELECT p.mime,p.contents,p.bytes FROM payment_receipts p JOIN orders o ON o.id=p.order_id WHERE o.id=? AND o.demo=? LIMIT 1').bind(id,demoFlag(env)).first();
 if(!r)fail('الملف غير موجود.',404);
 const ext={'image/jpeg':'jpg','image/png':'png','application/pdf':'pdf'}[r.mime];
 if(!ext)fail('الملف غير صالح.',500);
 return new Response(new Uint8Array(r.contents),{headers:{...headers,'content-type':r.mime,'content-disposition':'attachment; filename="receipt-'+id+'.'+ext+'"','content-length':String(r.bytes),'content-security-policy':"default-src 'none'; sandbox",'cache-control':'private, no-store'}});
}
const allowed={new:['confirmed','cancelled'],awaiting_transfer:['cancelled'],transfer_submitted:['confirmed','awaiting_transfer','cancelled'],confirmed:['shipped','cancelled'],shipped:['delivered'],delivered:[],cancelled:[]};
async function updateStatus(env,b){const id=text(b.id,40),status=text(b.status,30);const r=await env.DB.prepare('SELECT status,edition,total FROM orders WHERE id=? AND demo=?').bind(id,demo(env)?1:0).first();if(!r)fail('الطلب غير موجود.',404);const group=await fullPayment(env,id);
 if(group&&id!==group.payment_owner)fail('تُدار السلة كاملة من نسخة الكاتب.',409);
 if(!allowed[r.status]?.includes(status))fail('هذا الانتقال غير مسموح به.');if(r.edition==='collector'&&['transfer_submitted','awaiting_transfer'].includes(r.status)){
 if(!await reviewReady(env))fail('سجل المراجعة غير متاح.',503);
 if(status==='confirmed'&&(typeof b.receipt_version!=='string'||!b.receipt_version))fail('راجع صورة الإثبات أولاً.',409);
 if(status==='confirmed'&&b.verified_amount!==(group?.full_transfer??r.total))fail('يجب مطابقة كامل مبلغ التحويل.',409);
}
if(group){
  if(status==='confirmed'&&b.verified_amount!==group.full_transfer)fail('يجب مطابقة كامل مبلغ التحويل.',409);
  // One compare-and-set for both rows. A stale receipt or decision updates neither.
  const result=await env.DB.prepare(`UPDATE orders SET status=?,updated_at=? WHERE demo=? AND status=? AND id IN (
   SELECT i.order_id FROM cart_order_items i JOIN orders owner ON owner.id=?
   WHERE i.cart_id=? AND owner.demo=? AND owner.status=? AND owner.total=?
   AND (SELECT count(*) FROM cart_order_items j JOIN orders line ON line.id=j.order_id
        WHERE j.cart_id=i.cart_id AND line.demo=owner.demo AND line.status=owner.status)=2
   AND (owner.status!='transfer_submitted' OR EXISTS (
    SELECT 1 FROM payment_receipts p WHERE p.order_id=owner.id AND p.updated_at=?))
  )`).bind(status,timestamp(),demoFlag(env),r.status,id,group.cart_id,demoFlag(env),r.status,group.full_transfer,
   typeof b.receipt_version==='string'?b.receipt_version:'').run();
  if(result.meta.changes!==2)fail('تغيرت حالة الطلب، أعد تحميل القائمة.',409);
  return json({ok:true});
 }
 if(status==='shipped'&&await cartTablesReady(env)){const blocked=await env.DB.prepare("SELECT 1 AS blocked FROM cart_order_items i JOIN cart_order_items j ON j.cart_id=i.cart_id JOIN orders o ON o.id=j.order_id WHERE i.order_id=? AND o.demo=? AND o.edition='collector' AND o.status IN ('awaiting_transfer','transfer_submitted')").bind(id,demoFlag(env)).first();if(blocked)fail('لا يمكن شحن السلة قبل تأكيد تحويل نسخة الكاتب، أو إلغائها.',409)};const decision=r.edition==='collector'&&r.status==='transfer_submitted';
 const result=await env.DB.prepare("UPDATE orders SET status=?,updated_at=? WHERE id=? AND status=? AND demo=? AND (?=0 OR COALESCE((SELECT updated_at FROM payment_receipts WHERE order_id=orders.id),'')=?)").bind(status,timestamp(),id,r.status,demoFlag(env),+decision,typeof b.receipt_version==='string'?b.receipt_version:'').run();if(!result.meta.changes)fail('تغيرت حالة الطلب، أعد تحميل القائمة.',409);return json({ok:true})}
function validDocument(value){
 if(typeof value!=='string'||value.length>400000||!/^[/+A-Za-z0-9]+={0,2}$/.test(value))return false;
 let raw;
 try{raw=atob(value)}catch{return false}
 const byte=i=>raw.charCodeAt(i),word=i=>byte(i)*256+byte(i+1);
 if(word(0)!==0xffd8||word(raw.length-2)!==0xffd9)return false;
 let frame=false;
 for(let i=2;i<raw.length-4;){
  if(byte(i++)!==255)return false;
  const tag=byte(i++),size=word(i);
  if(size<2||i+size>=raw.length)return false;
  if(tag===192||tag===194){
   const w=word(i+5),h=word(i+3);
   if(size<11||!w||!h||w>4096||h>4096)return false;
   frame=true;
  }
  if(tag===218)return frame&&size>=8&&i+size<raw.length-2;
  i+=size;
 }
 return false;
}
async function saveSettings(env,b){function cents(v){if(!Number.isSafeInteger(v)||v<0||v>100000000)fail('الأثمنة غير صالحة.');return v}const cp=cents(b.classic_price),dp=cents(b.collector_price),shipping=cents(b.shipping);const site=await profile(env);if(typeof b.orders_enabled!=='boolean'||shipping>100000||(!site&&shipping!==ORDER_DELIVERY))fail('راجع إعدادات التوصيل والطلب.');const bank=text(b.bank||'',100,0),holder=text(b.holder||'',100,0),rib=text(b.rib||'',50,0).replace(/\s/g,'');const enabled=b.orders_enabled===true?1:0;const previous=await settings(env);
 const binding=await sha(JSON.stringify({bank,holder,rib}));
 const same=binding===await sha(JSON.stringify(bankOf(previous)));
 if(b.jpeg!==undefined){
  if(!holder||!/^\d{24}$/.test(rib)||!validDocument(b.jpeg))fail('تحقق من اسم المستفيد ورقم الحساب والصورة.');
  if(!await env.DB.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='private_transfer_document'").first())fail('تخزين الصورة غير جاهز.',503);
 }
 if(enabled&&(!cp||!dp||!holder||!/^\d{24}$/.test(rib)||!(b.jpeg||same&&previous.documentRevision)||!await reviewReady(env)||!await cartTablesReady(env)))fail('يرجى إدخال الأثمنة ومعلومات التحويل قبل تفعيل الطلبات.');const statements=[env.DB.prepare('UPDATE settings SET classic_price=?,collector_price=?,shipping=?,bank=?,holder=?,rib=?,orders_enabled=? WHERE id=1').bind(cp,dp,shipping,bank,holder,rib,enabled)];
if(b.jpeg)statements.push(env.DB.prepare('INSERT INTO private_transfer_document(id,jpeg,binding,revision) VALUES(1,?,?,?) ON CONFLICT(id) DO UPDATE SET jpeg=excluded.jpeg,binding=excluded.binding,revision=excluded.revision').bind(b.jpeg,binding,crypto.randomUUID()));
if(site)statements.push(env.DB.prepare('UPDATE site_profile SET delivery_configured=1 WHERE id=1'));
for(const edition of ['classic','collector']){
 const key=edition+'_stock',v=b[key],expected=b[key+'_expected'];if(v===undefined)continue;
 const validStock=n=>n===null||(Number.isInteger(n)&&n>=0&&n<=1000000);
 if(!validStock(v)||expected!==undefined&&!validStock(expected))fail('كمية المخزون غير صالحة.');
 // CHECK(stock >= 0) intentionally aborts the entire atomic batch on a stale stock count.
 // Optional expectation preserves compatibility for existing administrative API callers.
 statements.push(expected===undefined?env.DB.prepare('UPDATE inventory SET stock=? WHERE edition=? AND demo=?').bind(v,edition,demoFlag(env)):
  env.DB.prepare('UPDATE inventory SET stock=CASE WHEN stock IS ? THEN ? ELSE -1 END WHERE edition=? AND demo=?').bind(expected,v,edition,demoFlag(env)));
}
try{await env.DB.batch(statements)}catch(e){
 if(/CHECK constraint failed:.*stock/i.test(String(e?.message||'')))fail('تغير المخزون منذ فتح الصفحة. أعد تحميلها وراجع الكميات قبل الحفظ.',409);
 throw e;
}return json({ok:true})}
async function route(request,env,ctx){const url=new URL(request.url),path=url.pathname,method=request.method;if(path.startsWith('/api/')){
 if(['/api/orders/track','/api/orders/receipt','/api/orders/transfer'].includes(path))return json({error:'هذه الخدمة غير متاحة.'},410);
 if(method==='POST')ensureOrigin(request);requireDb(env);
if(method==='POST'&&['/api/admin/archive','/api/admin/status','/api/admin/settings','/api/cart-orders','/api/admin/receipt','/api/transfer-info'].includes(path)&&request.headers.get('origin')!==url.origin)fail('الطلب غير مسموح به.',403);
if(path==='/api/transfer-info'&&method==='POST')return transferInfo(request,env);
if(path==='/api/catalog'&&method==='GET')return json(await catalog(env));
if(path==='/api/orders'&&method==='POST')return newOrder(request,env,ctx);
if(path==='/api/cart-orders'&&method==='POST')return newCart(request,env,ctx);
if(path==='/api/admin/login'&&method==='POST')return login(request,env);
if(path==='/api/admin/logout'&&method==='POST')return json({ok:true},200,{'set-cookie':cookie(request,'',0)});
if(path.startsWith('/api/admin/')){await auth(request,env);
if(path==='/api/admin/receipt'&&method==='POST')return uploadReceipt(request,env);
if(method==='POST'&&['/api/admin/archive','/api/admin/content','/api/admin/preparation','/api/admin/settings'].includes(path)){
 if(request.headers.get('origin')!==url.origin||!/^application\/json(?:;|$)/i.test(request.headers.get('content-type')||''))fail('الطلب غير مسموح به.',403);
}
if(path==='/api/admin/content'&&['GET','POST'].includes(method))return editorial(request,env);
if(path==='/api/admin/archive'&&method==='POST'){
 const {id}=await body(request);
 if(typeof id!=='string'||!id||id.length>100)fail('طلب غير صالح.',400);
 const carts=await cartTablesReady(env);
 // Lazy additive migration on first authenticated archive. Preserve orders, proofs and reservations.
 await env.DB.prepare('CREATE TABLE IF NOT EXISTS order_archive (order_id TEXT PRIMARY KEY, archived_at TEXT NOT NULL)').run();
 const group=carts?'LEFT JOIN cart_order_items i ON o.id=i.order_id':'';
 const key=carts?'COALESCE(i.cart_id,o.id)':'o.id';
 const result=await env.DB.prepare(`WITH members AS (SELECT o.id,o.status FROM orders o ${group} WHERE o.demo=? AND ${key}=?)
 INSERT OR IGNORE INTO order_archive(order_id,archived_at)
 SELECT id,? FROM members WHERE NOT EXISTS (SELECT 1 FROM members WHERE status NOT IN ('cancelled','delivered'))`)
 .bind(demoFlag(env),id,new Date().toISOString()).run();
 if(!result.meta.changes)fail('يمكن حذف الطلبات الملغاة أو المسلّمة فقط. حدّث القائمة.',409);
 return json({ok:true});
}
if(path==='/api/admin/preparation'&&method==='POST')return prepareCopy(request,env);
if(path==='/api/admin/settings'&&method==='GET')return json(await settingsInfo(env));if(path==='/api/admin/settings'&&method==='POST')return saveSettings(env,await body(request,410000));if(path==='/api/admin/orders'&&method==='GET'){
 // Keep both lines of the boundary cart even when the recent 500-row window bisects it.
 const groupedReady=await cartTablesReady(env);
 const archived=await env.DB.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='order_archive'").first();
 const visible=archived?' AND id NOT IN (SELECT order_id FROM order_archive)':'';
 const recent='SELECT id FROM orders WHERE demo=?'+visible+' ORDER BY created_at DESC,id DESC LIMIT 500';
 const selected=groupedReady?`WITH recent AS (${recent}), selected AS (
  SELECT id FROM recent UNION SELECT peer.order_id FROM cart_order_items i
  JOIN recent r ON r.id=i.order_id JOIN cart_order_items peer ON peer.cart_id=i.cart_id
  JOIN orders o ON o.id=peer.order_id WHERE o.demo=?
 ) `:`WITH selected AS (${recent}) `;
 const selectionArgs=groupedReady?[demoFlag(env),demoFlag(env)]:[demoFlag(env)];
 const rows=await env.DB.prepare(selected+'SELECT (SELECT updated_at FROM payment_receipts WHERE order_id=orders.id) AS receipt_version,id,edition,name,phone,city,address,note,recipient,dedication,quantity,price,shipping,total,status,reference,created_at,updated_at,EXISTS(SELECT 1 FROM payment_receipts WHERE order_id=orders.id) AS has_receipt FROM orders WHERE id IN (SELECT id FROM selected) ORDER BY created_at DESC,id DESC').bind(...selectionArgs).all();const totals=await env.DB.prepare("SELECT COUNT(*) AS count,COALESCE(SUM(CASE WHEN status IN ('new','awaiting_transfer','transfer_submitted') THEN 1 ELSE 0 END),0) AS pending,COALESCE(SUM(CASE WHEN status='transfer_submitted' THEN 1 ELSE 0 END),0) AS transfers,COALESCE(SUM(CASE WHEN status='delivered' THEN total ELSE 0 END),0) AS delivered_total,COALESCE(SUM(CASE WHEN status='delivered' THEN 1 ELSE 0 END),0) AS delivered FROM orders WHERE demo=?"+visible).bind(demoFlag(env)).first();if(groupedReady){const grouped=await env.DB.prepare(selected+'SELECT i.order_id,i.cart_id,i.gifts,CASE WHEN c.request_hash LIKE \'full:%\' THEN (SELECT a.total FROM cart_order_items j JOIN orders a ON a.id=j.order_id WHERE j.cart_id=c.id AND a.edition=\'collector\') END AS full_transfer FROM cart_order_items i JOIN cart_orders c ON c.id=i.cart_id JOIN orders o ON o.id=i.order_id WHERE o.demo=? AND o.id IN (SELECT id FROM selected)').bind(...selectionArgs,demoFlag(env)).all();const map=new Map(grouped.results.map(r=>[r.order_id,r]));for(const row of rows.results){const item=map.get(row.id);if(item){Object.assign(row,lineView(row,item.full_transfer));row.cart_id=item.cart_id;row.copies=JSON.parse(item.gifts)}}if(await profile(env)){
 const prepared=await env.DB.prepare(selected+'SELECT p.order_id,p.position FROM copy_preparation p JOIN selected o ON o.id=p.order_id WHERE p.ready=1').bind(...selectionArgs).all();
 const marked=new Set(prepared.results.map(r=>r.order_id+':'+r.position));
 for(const row of rows.results)if(row.copies)row.prepared=row.copies.map((_,i)=>marked.has(row.id+':'+i));
}
const stats=await env.DB.prepare("SELECT COUNT(DISTINCT COALESCE(i.cart_id,o.id)) AS count,COUNT(DISTINCT CASE WHEN o.status IN ('new','awaiting_transfer','transfer_submitted') THEN COALESCE(i.cart_id,o.id) END) AS pending,COUNT(DISTINCT CASE WHEN o.status='transfer_submitted' THEN COALESCE(i.cart_id,o.id) END) AS transfers,COUNT(DISTINCT CASE WHEN o.status='delivered' THEN COALESCE(i.cart_id,o.id) END) AS delivered FROM orders o LEFT JOIN cart_order_items i ON o.id=i.order_id WHERE o.demo=?"+visible.replace("AND id","AND o.id")).bind(demoFlag(env)).first();Object.assign(totals,stats)}if(await reviewReady(env)){
 const history=await env.DB.prepare(selected+'SELECT h.order_id,h.amount,h.decision,h.decided_at FROM transfer_reviews h JOIN selected o ON o.id=h.order_id ORDER BY h.sequence DESC').bind(...selectionArgs).all();
 const records=new Map(rows.results.map(o=>[o.id,o]));
 for(const h of history.results){const row=records.get(h.order_id);if(row)(row.reviews??=[]).push(h)}
}
const refs=[...new Set(rows.results.map(o=>o.cart_id||o.id))];
 const notices={results:[]};
 for(let offset=0;offset<refs.length;offset+=90){
  const ids=refs.slice(offset,offset+90);
  const batch=await env.DB.prepare('SELECT reference,email,state FROM order_notifications WHERE reference IN ('+ids.map(()=>'?').join(',')+')').bind(...ids).all();
  notices.results.push(...batch.results);
 }
 const byRef=new Map(notices.results.map(n=>[n.reference,n]));
 for(const row of rows.results){const n=byRef.get(row.cart_id||row.id);if(n&&n.email!=='no-mail'){row.email=n.email;row.email_state=n.state}}
 return json({orders:rows.results,allowed,inventory:await inventory(env),totals})}if(path==='/api/admin/receipt'&&method==='GET')return downloadReceipt(env,url.searchParams.get('id'));if(path==='/api/admin/status'&&method==='POST'){
 const decision=await body(request);
 const response=await updateStatus(env,decision);
 if(decision.status==='confirmed')afterApproval(env,ctx,decision.id);
 return response;
}}
return json({error:'الصفحة غير موجودة.'},404)}
if(!env.ASSETS)return new Response('Not found',{status:404});return env.ASSETS.fetch(request)}
export default{async scheduled(_event,env){await drain(env)},async fetch(request,env,ctx){try{return await route(request,env,ctx)}catch(e){if(e instanceof Problem)return json({error:e.message},e.status);console.error('Request failed:',e?.name||'Error');return json({error:'حدث خطأ. حاول مجددًا.'},500)}}};

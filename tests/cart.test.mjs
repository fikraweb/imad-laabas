import {single,withProof,png,decision} from './proof-fixture.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import worker from '../src/worker.mjs';
import {createAdapter} from '../src/preview.mjs';
const schema=readFileSync(new URL('../schema.sql',import.meta.url),'utf8');
const migration=readFileSync(new URL('../migrations/003-mixed-cart.sql',import.meta.url),'utf8');
function setup(preview=true){
 const db=new DatabaseSync(':memory:');db.exec(schema);
 const env={DB:createAdapter(db),PREVIEW_MODE:preview?'true':'false',ADMIN_PASSWORD:'test-only-password-123'};
 async function req(path,method='GET',data,cookie,origin='http://test.local'){
  if(path==='/api/cart-orders'&&data?.items)data=withProof(data);
  const headers={'content-type':'application/json',origin};if(cookie)headers.cookie=cookie;
  if(data instanceof FormData)delete headers['content-type'];
  const r=await worker.fetch(new Request('http://test.local'+path,{method,headers,body:data===undefined?undefined:data instanceof FormData?data:JSON.stringify(data)}),env,env.testContext);
  return {status:r.status,data:await r.json(),cookie:r.headers.get('set-cookie')?.split(';')[0]}
 }
 return {db,req,env};
}
const person={name:'قارئ تجريبي',email:'delivered+imadorder@resend.dev',phone:'0600000000',city:'فاس',address:'عنوان تجريبي فقط',note:''};
const self={recipient:'self',dedication:''},gift={recipient:'gift',dedication:'اسم للتجربة'};
const mixed=(key='a'.repeat(48))=>({...person,checkout_key:key,expected_total:76000,items:[{edition:'classic',quantity:2,copies:[self,gift]},{edition:'collector',quantity:3,copies:[gift,self,{recipient:'gift',dedication:''}]}]});
async function login(req){const a=await req('/api/admin/login','POST',{password:'test-only-password-123'});assert.equal(a.status,200);return a.cookie}
test('mixed cart charges each edition correctly, one shipping, private individual gift list, retired public lookup',async()=>{
 const {db,req}=setup(),cookie=await login(req);const data=mixed();
 const result=await req('/api/cart-orders','POST',data);assert.equal(result.status,201);
 const group=result.data;assert.match(group.id,/^IMAD-CART-[A-F0-9]{12}$/);assert.equal(group.total,76000);assert.equal(group.cod,0);assert.equal(group.transfer,76000);assert.equal(group.shipping,3500);assert.equal(group.orders.length,2);
 const classic=group.orders.find(o=>o.edition==='classic'),collector=group.orders.find(o=>o.edition==='collector');assert.equal(classic.status,'transfer_submitted');assert.equal(collector.status,'transfer_submitted');
 assert.equal(db.prepare('SELECT COUNT(*) AS n FROM cart_orders').get().n,1);assert.equal(db.prepare('SELECT COUNT(*) AS n FROM orders').get().n,2);
 assert.equal('token' in group,false);
 for(const path of ['/api/orders/track','/api/orders/receipt','/api/orders/transfer']){
  for(const method of ['GET','POST']){
   const gone=await req(path,method,method==='POST'?{id:group.id,token:data.checkout_key}:undefined);
   assert.equal(gone.status,410);assert.deepEqual(Object.keys(gone.data),['error']);
  }
 }



 const admin=(await req('/api/admin/orders','GET',undefined,cookie)).data;assert.equal(admin.totals.count,1);assert.equal(admin.orders.every(o=>o.cart_id===group.id),true);
 assert.equal(admin.orders.find(o=>o.edition==='classic').copies[1].dedication,gift.dedication);assert.equal(admin.orders.find(o=>o.edition==='collector').copies[1].dedication,null);
 assert.equal((await req('/api/admin/orders')).status,401);
 assert.equal((await req('/api/admin/status','POST',{id:classic.id,status:'confirmed'},cookie)).status,409);
 assert.equal((await req('/api/admin/status','POST',{id:classic.id,status:'shipped'},cookie)).status,409);
 assert.equal((await decision(req,cookie,collector.id,'awaiting_transfer')).status,200);
 const f=new FormData();f.set('id',collector.id);f.set('expected_transfer','76000');f.set('receipt',new Blob([png],{type:'image/png'}),'test.png');
 assert.equal((await req('/api/admin/receipt','POST',f,cookie)).status,200);
 assert.equal((await decision(req,cookie,collector.id,'confirmed')).status,200);
 assert.equal((await req('/api/admin/status','POST',{id:collector.id,status:'shipped'},cookie)).status,200);
});
test('cart repeat key is idempotent and rejects different payload, including after stock exhausted',async()=>{
 const {db,req}=setup();db.exec("UPDATE inventory SET stock=CASE edition WHEN 'classic' THEN 2 ELSE 3 END WHERE demo=1");
 const data=mixed(),first=await req('/api/cart-orders','POST',data);assert.equal(first.status,201);
 const repeat=await req('/api/cart-orders','POST',data);assert.equal(repeat.status,201);assert.equal(repeat.data.id,first.data.id);assert.equal('orders' in repeat.data,false);
 assert.equal((await req('/api/cart-orders','POST',{...data,note:'مختلف'})).status,409);
 assert.equal(db.prepare('SELECT COUNT(*) AS n FROM orders').get().n,2);
});
test('invalid and stale carts make no order, gifts per unit strictly validated, production disabled',async()=>{
 const {db,req}=setup();const base=mixed();
 for(const data of [{...base,expected_total:3},{...base,items:[]},{...base,items:[base.items[0],base.items[0]]},{...base,items:[{...base.items[0],quantity:3}]},{...base,items:[{...base.items[0],copies:[self,{recipient:'other',dedication:''}]}]},{...base,items:[{...base.items[0],copies:[self,{recipient:'gift',dedication:'<b>'}]}]}]){
  const res=await req('/api/cart-orders','POST',data);assert.ok([400,409].includes(res.status),JSON.stringify(res))
 }
 assert.equal(db.prepare('SELECT COUNT(*) AS n FROM cart_orders').get().n,0);assert.equal(db.prepare('SELECT COUNT(*) AS n FROM orders').get().n,0);
 assert.equal((await setup(false).req('/api/cart-orders','POST',base)).status,503);
 assert.equal((await req('/api/cart-orders','POST',base,undefined,'https://other.example')).status,403);
});
test('cart stock reservation is atomic across both editions and cancellation restores inventory',async()=>{
 const {db,req}=setup(),cookie=await login(req);db.exec("UPDATE inventory SET stock=CASE edition WHEN 'classic' THEN 2 ELSE 3 END WHERE demo=1");
 const results=await Promise.all([req('/api/cart-orders','POST',mixed('c'.repeat(48))),req('/api/cart-orders','POST',mixed('d'.repeat(48)))]);
 assert.deepEqual(results.map(r=>r.status).sort(),[201,409]);assert.equal(db.prepare('SELECT COUNT(*) AS n FROM cart_orders').get().n,1);assert.equal(db.prepare('SELECT COUNT(*) AS n FROM orders').get().n,2);
 const accepted=results.find(r=>r.status===201).data;
 assert.equal((await decision(req,cookie,accepted.orders.find(o=>o.edition==='collector').id,'cancelled')).status,200);
 const c=(await req('/api/catalog')).data;assert.equal(c.products.classic.stock,2);assert.equal(c.products.collector.stock,3);
});
test('second insert failure rolls back entire cart and first-edition stock',async()=>{
 const {db,req}=setup();db.exec("UPDATE inventory SET stock=10 WHERE demo=1; CREATE TRIGGER forced_cart_rollback BEFORE INSERT ON orders WHEN NEW.edition='collector' BEGIN SELECT RAISE(ABORT,'insufficient_stock'); END;");
 const r=await req('/api/cart-orders','POST',mixed());assert.equal(r.status,409);
 assert.equal(db.prepare('SELECT COUNT(*) AS n FROM orders').get().n,0);assert.equal(db.prepare('SELECT COUNT(*) AS n FROM cart_orders').get().n,0);
 assert.equal((await req('/api/catalog')).data.products.classic.stock,10);
});
test('missing cart migration leaves original checkout and authenticated admin working; migration is idempotent',async()=>{
 const {db,req}=setup();const cookie=await login(req);db.exec('DROP TABLE cart_order_items; DROP TABLE cart_orders');
 assert.equal((await req('/api/catalog')).data.cart_ready,false);
 assert.equal((await req('/api/cart-orders','POST',mixed())).status,503);
 const legacy=await req('/api/orders','POST',{...person,edition:'classic',quantity:1});assert.equal(legacy.status,201);
 assert.equal((await req('/api/admin/orders','GET',undefined,cookie)).status,200);
 db.exec(migration);db.exec(migration);assert.equal((await req('/api/catalog')).data.cart_ready,true);
 assert.equal(db.prepare('SELECT COUNT(*) AS n FROM orders').get().n,1);
});

for(const [classic,collector,cod,transfer] of [
 [1,0,12000,0],[0,1,0,22000],[2,0,20500,0],[0,3,0,59000],
 [1,1,0,30500],[2,3,0,76000]
]){
 test(`flat shipping allocated once for ${classic} classic and ${collector} collector`,async()=>{
  const {req,db}=setup();
  const items=[['collector',collector],['classic',classic]].filter(([,q])=>q)
   .map(([edition,quantity])=>({edition,quantity,copies:Array(quantity).fill(self)}));
  const payload={...mixed(),items,expected_total:cod+transfer,shipping:0};
  const result=await req('/api/cart-orders','POST',payload);
  assert.equal(result.status,201);
  const group=result.data;
  assert.deepEqual([group.shipping,group.total,group.cod,group.transfer],[3500,cod+transfer,cod,transfer]);
  for(const row of group.orders){
   assert.equal(row.price,row.edition==='classic'?8500:18500);
   assert.equal(row.shipping,row.edition===(collector?'collector':'classic')?3500:0);
   assert.equal(row.total,row.price*row.quantity+row.shipping);
  }
  const admin=await req('/api/admin/orders','GET',undefined,await login(req));
  assert.equal(admin.data.orders.reduce((a,o)=>a+o.shipping,0),3500);
  db.exec('UPDATE settings SET classic_price=9000,collector_price=19500,shipping=0');
  assert.equal((await req('/api/orders/track','POST',{id:group.id,token:payload.checkout_key})).status,410);


 });
}
test('empty order and stale V10.11 quote create no delivery or order',async()=>{
 const {req,db}=setup();
 for(const [changes,status] of [[{items:[],expected_total:0},400],[{expected_total:90000},409]]){
  assert.equal((await req('/api/cart-orders','POST',{...mixed(),...changes})).status,status);
 }
 assert.equal(db.prepare('SELECT count(*) AS n FROM cart_orders').get().n,0);
 assert.equal(db.prepare('SELECT count(*) AS n FROM orders').get().n,0);
});

const dashboardMigration=readFileSync(new URL('../migrations/004-site-dashboard.sql',import.meta.url),'utf8');
test('editor requires authentication and matching origin, validates and resets content without exposing settings',async()=>{
 const {req}=setup(),path='/api/admin/content';
 const content={author:'اسم تجريبي',classic:'نسخة ورقية',bio:'فقرة أولى\nفقرة ثانية',email:'test@example.org',instagram:'https://www.instagram.com/demo/'};
 const data={revision:0,content};
 assert.equal((await req(path,'POST',data)).status,401);
 const cookie=await login(req);
 assert.equal((await req(path,'POST',data,cookie,'https://other.test')).status,403);
 for(const fields of [{author:'<b>نص</b>'},{instagram:'https://instagram.com.example.org/a'},{email:'a@b.co?bcc=x'},{bank:'test'},{bio:'a'.repeat(951)}]){
  assert.equal((await req(path,'POST',{...data,content:fields},cookie)).status,400);
 }
 assert.equal((await req(path,'POST',data,cookie)).status,200);
 assert.equal((await req(path,'POST',data,cookie)).status,409);
 const catalog=(await req('/api/catalog')).data;
 assert.deepEqual(catalog.content,content);
 for(const key of ['bank','holder','rib','site','settings','orders'])assert.equal(key in catalog,false);
 assert.equal((await req(path,'POST',{revision:1,content:{}},cookie)).status,200);
 assert.deepEqual((await req('/api/catalog')).data.content,{});
});
test('unmigrated catalog, additive editor and single fee remain compatible',async()=>{
 const {db,req}=setup(false),cookie=await login(req);
 db.exec('DROP TABLE copy_preparation; DROP TABLE site_profile; DROP TABLE cart_order_items; DROP TABLE cart_orders; UPDATE settings SET shipping=0');
 const old=(await req('/api/catalog')).data;
 assert.equal(old.shipping,3500);assert.equal(old.cart_ready,false);assert.equal(old.canOrder,false);
 assert.equal((await req('/api/admin/settings','GET',undefined,cookie)).data.editor_ready,false);
 assert.equal((await req('/api/admin/content','GET',undefined,cookie)).status,503);
 db.exec(migration+dashboardMigration+dashboardMigration);
 const settings={classic_price:8500,collector_price:18500,shipping:2700,orders_enabled:false};
 assert.equal((await req('/api/admin/settings','POST',settings,cookie)).status,200);
 const current=(await req('/api/catalog')).data;
 assert.equal(current.shipping,2700);assert.equal(current.canOrder,false);
 assert.equal((await req('/api/cart-orders','POST',mixed())).status,503);
});
test('per-copy preparation is private, reversible and independent of the historic gift',async()=>{
 const {db,req}=setup(),cookie=await login(req),path='/api/admin/preparation';
 const group=(await req('/api/cart-orders','POST',mixed())).data;
 const id=group.orders.find(o=>o.edition==='classic').id;
 const snapshot=()=>db.prepare('SELECT gifts FROM cart_order_items WHERE order_id=?').get(id).gifts;
 const before=snapshot(),data={id,position:1,ready:true};
 assert.equal((await req(path,'POST',data)).status,401);
 assert.equal((await req(path,'POST',{...data,position:2},cookie)).status,409);
 for(const ready of [true,false]){
  assert.equal((await req(path,'POST',{...data,ready},cookie)).status,200);
  const order=(await req('/api/admin/orders','GET',undefined,cookie)).data.orders.find(o=>o.id===id);
  assert.deepEqual(order.prepared,[false,ready]);
  assert.equal(snapshot(),before);
 }
 assert.equal('prepared' in (await req('/api/orders/track','POST',{id,token:group.token})).data,false);
});

test('transfer requires a bounded, fully decoded PNG, exact split and same-origin request before any writes',async()=>{
 const {db,req}=setup(),data=mixed(),missing=withProof(data);
 missing.delete('receipt');
 for(const form of [missing,withProof(data,png,'image/svg+xml'),withProof(data,'<html></html>'),withProof(data,'<svg/>'),withProof(data,png.subarray(0,-2)),withProof(data,Buffer.alloc(1000001))]){
  const r=await req('/api/cart-orders','POST',form);
  assert.ok([400,413,415,422].includes(r.status),JSON.stringify(r));
 }
 assert.equal((await req('/api/cart-orders','POST',withProof({...data,expected_transfer:55500}))).status,409);
 assert.equal((await req('/api/cart-orders','POST',withProof(data),undefined,'https://other.invalid')).status,403);
 for(const table of ['orders','payment_receipts','transfer_reviews'])assert.equal(db.prepare('SELECT count(*) n FROM '+table).get().n,0);
});
test('review migration is repeatable, decisions require login and current proof, audit retains the exact amount',async()=>{
 const {db,req}=setup(),cookie=await login(req);
 const post=()=>req('/api/cart-orders','POST',mixed());
 const r=await post(),id=r.data.orders.find(o=>o.edition==='collector').id;
 await post();
 assert.equal(db.prepare('SELECT count(*) n FROM payment_receipts').get().n,1);
 const sql=readFileSync(new URL('../migrations/005-transfer-review.sql',import.meta.url),'utf8');
 db.exec(sql);db.exec(sql);
 const body={id,status:'confirmed',receipt_version:'old'};
 assert.equal((await req('/api/admin/status','POST',body)).status,401);
 assert.equal((await req('/api/admin/status','POST',body,cookie)).status,409);
 assert.ok((await decision(req,cookie,id,'shipped')).status>=400);
 assert.equal(db.prepare('SELECT count(*) n FROM transfer_reviews').get().n,0);
 assert.equal((await decision(req,cookie,id,'confirmed')).status,200);
 const log=db.prepare('SELECT * FROM transfer_reviews').all();
 assert.equal(log.length,1);assert.equal(log[0].amount,76000);assert.equal(log[0].decision,'accepted');
 assert.ok(Date.parse(log[0].decided_at)&&log[0].receipt_version);
});
test('bank details remain unavailable with disabled sales, missing migration blocks proof orders',async()=>{
 assert.ok((await setup(false).req('/api/transfer-info','POST',{})).status>=400);
 const {db,req}=setup();db.exec('DROP TRIGGER record_transfer_review');
 assert.equal((await req('/api/cart-orders','POST',mixed())).status,503);
});

import {documentSettings as privateDoc} from './document-fixture.mjs';
test('private JPEG requires an authorized admin, live eligible cart, current quote and matching amount',async()=>{
 const {req,db}=setup(false),cookie=await login(req);
 const save=(settings,auth)=>req('/api/admin/settings','POST',settings,auth);
 const quote=b=>req('/api/transfer-info','POST',b);
 const data={...mixed(),expected_transfer:76000};
 const sql=readFileSync(new URL('../migrations/006-private-transfer.sql',import.meta.url),'utf8');
 db.exec(sql);db.exec(sql);
 assert.equal((await save(privateDoc)).status,401);
 assert.equal((await save({...privateDoc,jpeg:btoa('<svg/>')},cookie)).status,400);
 assert.equal((await save({...privateDoc,rib:'123'},cookie)).status,400);
 assert.equal((await save({...privateDoc,orders_enabled:false},cookie)).status,200);
 assert.equal((await quote(data)).status,503);
 assert.equal((await save(privateDoc,cookie)).status,200);
 assert.equal((await quote({...data,items:[data.items[0]]})).status,403);
 assert.equal((await quote({...data,expected_transfer:55500})).status,409);
 assert.equal((await req('/api/transfer-info','POST',data,undefined,'https://other.invalid')).status,403);
 const q=await quote(data);
 assert.equal(q.status,200);assert.ok(q.data.jpeg===privateDoc.jpeg&&q.data.bank.rib===privateDoc.rib);
 const hidden=r=>{const raw=JSON.stringify(r.data);assert.ok(!raw.includes(privateDoc.rib)&&!raw.includes(privateDoc.jpeg)&&!raw.includes(privateDoc.holder))};
 hidden(await req('/api/catalog'));
 const create=()=>req('/api/cart-orders','POST',{...data,bank_snapshot:q.data.snapshot});
 assert.equal((await save(privateDoc,cookie)).status,200);
 assert.equal((await create()).status,409);
 q.data=(await quote(data)).data;
 const result=await create();assert.equal(result.status,201);hidden(result);
 const child=result.data.orders.find(o=>o.edition==='collector');
 const tracked=await req('/api/orders/track','POST',{id:child.id,token:result.data.token});
 assert.equal(tracked.status,410);hidden(tracked);
 assert.equal((await save({...privateDoc,holder:'OTHER',jpeg:undefined},cookie)).status,400);
});

test('legacy split retained on checkout retry, review history, retry and independent fulfilment',async()=>{
 const {req,db}=setup(),cookie=await login(req),payload=mixed();
 const group=(await req('/api/cart-orders','POST',payload)).data;
 // Reproduce the unprefixed V10.19 snapshot in this isolated fixture only.
 db.exec(`UPDATE cart_orders SET request_hash=substr(request_hash,6);
 UPDATE orders SET total=20500,shipping=3500,status='new' WHERE edition='classic';
 UPDATE orders SET total=55500,shipping=0 WHERE edition='collector';`);
 const classic=group.orders.find(o=>o.edition==='classic'),author=group.orders.find(o=>o.edition==='collector');
 assert.equal((await decision(req,cookie,author.id,'confirmed')).status,200);
 assert.equal((await decision(req,cookie,classic.id,'confirmed')).status,200);
 const before=db.prepare('SELECT * FROM transfer_reviews').all();
 assert.equal(before[0].amount,55500);

 for(const result of [await req('/api/cart-orders','POST',withProof({...payload,expected_transfer:55500}))]){
  assert.deepEqual([result.data.total,result.data.transfer,result.data.cod],[76000,55500,20500]);

 }
 assert.equal((await decision(req,cookie,classic.id,'shipped')).status,200);
 const list=(await req('/api/admin/orders','GET',undefined,cookie)).data.orders;
 assert.equal(list.find(o=>o.edition==='collector').status,'confirmed');
 assert.deepEqual(db.prepare('SELECT * FROM transfer_reviews').all(),before);
});

test('full mixed transfer is reviewed and shipped once, with exact receipt version and amount',async()=>{
 const {req,db}=setup(),cookie=await login(req),data=mixed();
 assert.equal((await req('/api/orders','POST',{...data,edition:'classic',quantity:2,expected_total:20500})).status,400);
 const old=()=>req('/api/cart-orders','POST',withProof({...data,expected_transfer:55500}));
 assert.equal((await old()).status,409);
 assert.equal(db.prepare('SELECT COUNT(*) n FROM orders').get().n,0);
 const [a,b]=await Promise.all([1,2].map(()=>req('/api/cart-orders','POST',data)));
 assert.equal(a.status,201);assert.equal(a.data.id,b.data.id);
 assert.equal((await old()).status,409);
 const rows=async()=> (await req('/api/admin/orders','GET',undefined,cookie)).data.orders;
 const all=await rows();assert.equal(all.length,2);
 assert.equal(all.reduce((v,o)=>v+o.total,0),76000);
 assert.ok(all.every(o=>o.full_transfer===76000));
 const author=all.find(o=>o.edition==='collector'),classic=all.find(o=>o.edition==='classic');
 const act=extra=>req('/api/admin/status','POST',{id:author.id,status:'confirmed',receipt_version:author.receipt_version,verified_amount:76000,...extra},cookie);
 for(const extra of [{verified_amount:55500},{verified_amount:76001},{verified_amount:undefined},{id:classic.id},{receipt_version:'stale'}])
  assert.equal((await act(extra)).status,409);
 assert.equal((await act({status:'awaiting_transfer'})).status,200);
 const form=new FormData();form.set('id',author.id);form.set('receipt',new Blob([png],{type:'image/png'}),'test.png');
 for(const value of ['55500','76000']){
  form.set('expected_transfer',value);
  assert.equal((await req('/api/admin/receipt','POST',form,cookie)).status,value==='55500'?409:200);
 }
 const version=(await rows()).find(o=>o.edition==='collector').receipt_version;
 assert.notEqual(version,author.receipt_version);
 assert.equal((await act({})).status,409);
 const race=await Promise.all([act({receipt_version:version}),act({receipt_version:version})]);
 assert.equal(race.filter(r=>r.status===200).length,1);
 assert.ok((await rows()).every(o=>o.status==='confirmed'));
 for(const status of ['shipped','delivered']){
  assert.equal((await act({status})).status,200);
  assert.ok((await rows()).every(o=>o.status===status));
 }
 const stats=(await req('/api/admin/orders','GET',undefined,cookie)).data.totals;
 assert.equal(stats.delivered_total,76000);assert.equal(stats.delivered,1);
 assert.deepEqual(db.prepare('SELECT amount,decision FROM transfer_reviews ORDER BY sequence').all().map(o=>[o.amount,o.decision]),[[76000,'resubmit'],[76000,'accepted']]);
});

test('a private checkout key cannot read updated fulfillment or attach a new receipt',async()=>{
 const {req,db}=setup(),cookie=await login(req),payload=mixed();
 const created=(await req('/api/cart-orders','POST',payload)).data;
 const author=created.orders.find(o=>o.edition==='collector');
 assert.equal((await decision(req,cookie,author.id,'confirmed')).status,200);
 assert.equal((await decision(req,cookie,author.id,'shipped')).status,200);
 const retry=await req('/api/cart-orders','POST',payload);
 assert.equal(retry.status,201);
 assert.deepEqual(Object.keys(retry.data).sort(),['cod','id','shipping','total','transfer']);
 assert.equal(retry.data.id,created.id);
 assert.equal(db.prepare('SELECT count(*) n FROM orders').get().n,2);
 const old={id:author.id,token:payload.checkout_key};
 const gone=await req('/api/orders/track','POST',old);
 assert.equal(gone.status,410);
 assert.deepEqual(gone.data,(await req('/api/orders/track','POST',{})).data);
 const f=new FormData();f.set('id',author.id);f.set('token',old.token);
 f.set('receipt',new Blob([png],{type:'image/png'}),'test.png');
 assert.equal((await req('/api/orders/receipt','POST',f)).status,410);
 assert.equal((await req('/api/admin/receipt','POST',f)).status,401);
 assert.equal((await req('/api/admin/receipt','POST',f,cookie,'https://other.invalid')).status,403);
 assert.equal((await req('/api/admin/orders','GET',undefined,cookie)).data.orders[0].status,'shipped');
});

import {drain,dispatch,confirmation} from '../src/mail.mjs';
import {mailbox} from '../public/mailbox.js';
const mailOptions={ORDER_EMAIL_PROVIDER:'resend',ORDER_EMAIL_ENABLED:'true',ORDER_EMAIL_FROM:'confirm@example.test',ORDER_EMAIL_VERIFIED_DOMAIN:'example.test',RESEND_API_KEY:'re_'+'mock'.repeat(5)};
async function storeForEmail(preview=false,configured=true){
 const {db,req,env}=setup(preview),cookie=await login(req);
 if(configured)Object.assign(env,mailOptions);
 if(!preview)assert.equal((await req('/api/admin/settings','POST',privateDoc,cookie)).status,200);
 const notices=()=>db.prepare('SELECT * FROM order_notifications').all();
 const create=async(data)=>{
  if(data.items.some(i=>i.edition==='collector')&&!preview){
   const quote=await req('/api/transfer-info','POST',data);
   assert.equal(quote.status,200);
   data={...data,bank_snapshot:quote.data.snapshot};
  }
  return req('/api/cart-orders','POST',data);
 };
 return {db,req,env,cookie,notices,create};
}
const codCart=()=>({...mixed(),expected_transfer:0,expected_total:20500,items:[mixed().items[0]]});
test('mailboxes: bounded single recipient, no header injection, no invalid order',async()=>{
 for(const email of [null,'','A@localhost','a,b@example.test','a@b.test\r\nBcc:x@y.test','a..b@example.org','a'.repeat(65)+'@x.test','Name <x@y.test>'])assert.equal(mailbox(email),null);
 assert.equal(mailbox(' Reader+tag@EXAMPLE.TEST '),'Reader+tag@example.test');
 const {create,notices}=await storeForEmail();
 assert.equal((await create({...codCart(),email:'bad'})).status,400);
 assert.equal(notices().length,0);
});
test('COD: atomic queue, one buyer, private admin read, exact replay and concurrent claims',async()=>{
 const {env,db,req,create,cookie,notices}=await storeForEmail();
 const sql=readFileSync(new URL('../migrations/007-order-notifications.sql',import.meta.url),'utf8');
 db.exec(sql+sql);
 const data=codCart(),first=await create(data);
 assert.equal(first.status,201);assert.ok(!JSON.stringify(first.data).includes(data.email));
 assert.equal((await create(data)).data.id,first.data.id);
 assert.equal((await create({...data,email:'other@example.test'})).status,409);
 assert.equal(notices().length,1);assert.equal(notices()[0].state,'queued');
 assert.equal((await req('/api/admin/orders')).status,401);
 assert.equal((await req('/api/admin/orders','GET',undefined,cookie)).data.orders[0].email,data.email);
 let calls=0;
 const send=async(_,row)=>{calls++;const msg=confirmation(row.reference,JSON.parse(row.snapshot));assert.match(msg.text,/205/);assert.match(msg.text,/عند الاستلام/);assert.doesNotMatch(msg.html,/عنوان تجريبي|0600000000/);return 'accepted'};
 await Promise.all([dispatch(env,first.data.id,send),drain(env,send)]);
 await drain(env,send);
 assert.equal(calls,1);assert.equal(notices()[0].state,'accepted');
});
for(const mixedOrder of [true,false])test('bank approval is the only release event: '+(mixedOrder?'mixed':'collector'),async()=>{
 const {req,env,cookie,create,notices}=await storeForEmail();
 const data={...mixed(),expected_transfer:76000};
 if(!mixedOrder){data.items=[data.items[1]];data.expected_total=data.expected_transfer=59000}
 const first=await create(data);assert.equal(first.status,201);
 const id=first.data.orders.find(i=>i.edition==='collector').id;
 let sent=0;const send=async()=>{sent++;return 'accepted'};
 assert.equal(notices()[0].state,'waiting');await drain(env,send);
 assert.equal((await decision(req,cookie,id,'awaiting_transfer')).status,200);
 const form=new FormData();form.set('id',id);form.set('receipt',new Blob([png],{type:'image/png'}),'proof.png');
 form.set('expected_transfer',String(data.expected_total));
 assert.equal((await req('/api/admin/receipt','POST',form,cookie)).status,200);
 const stale={id,status:'confirmed',receipt_version:'old',verified_amount:data.expected_total};
 assert.ok((await req('/api/admin/status','POST',stale,cookie)).status>=400);
 await drain(env,send);assert.equal(sent,0);
 assert.equal((await decision(req,cookie,id,'confirmed')).status,200);
 assert.ok((await decision(req,cookie,id,'confirmed')).status>=400);
 assert.equal(notices().length,1);const row=notices()[0];assert.equal(row.state,'queued');
 const msg=confirmation(row.reference,JSON.parse(row.snapshot));
 assert.match(msg.text,/تم التحقق/);assert.ok(msg.text.includes(String(data.expected_total/100)));
 assert.equal(msg.text.includes('النسخة العادية'),mixedOrder);
 assert.equal(msg.text.split('35 د.م.').length,2);
 await drain(env,send);await drain(env,send);assert.equal(sent,1);
});
test('cancelled and historical bank orders never create a sendable notification',async()=>{
 const {env,create,req,db,cookie}=await storeForEmail();
 for(const k of ['a','b']){
  const o=await create({...mixed(k.repeat(48)),expected_transfer:76000});
  if(k==='b')db.prepare('DELETE FROM order_notifications WHERE reference=?').run(o.data.id);
  const id=o.data.orders.find(i=>i.edition==='collector').id;
  assert.equal((await decision(req,cookie,id,k==='b'?'confirmed':'cancelled')).status,200);
 }
 let n=0;await drain(env,async()=>{n++});assert.equal(n,0);
});
test('no preview or unconfigured send; provider outage, retry and exhaustion',async()=>{
 for(const [preview,config] of [[true,true],[false,false],[false,true]]){
  const {env,notices,create}=await storeForEmail(preview,config);
  const order=await create(codCart());assert.equal(order.status,201);
  let n=0;const send=async()=>{n++;throw Error('offline')};
  for(let i=0;i<6;i++)await drain(env,send,notices()[0].due);
  assert.equal(n,preview||!config?0:4);
  assert.equal(notices()[0].state,preview?'preview':config?'failed':'unconfigured');
 }
 const {env,create,notices}=await storeForEmail();await create(codCart());
 await drain(env,async()=> 'retry');const r=notices()[0];assert.equal(r.state,'queued');
 await drain(env,async()=> 'accepted',r.due);assert.equal(notices()[0].state,'accepted');
 assert.doesNotMatch(confirmation('<ref>',JSON.parse(r.snapshot)).html,/<ref>|&lt;ref&gt;|رقم الطلب/);
});
test('worker waitUntil sends COD on commit and mixed only after approval via intercepted HTTPS',async t=>{
 const {env,db,req,create,cookie,notices}=await storeForEmail();
 const jobs=[],calls=[];
 env.testContext={waitUntil:p=>jobs.push(p)};
 t.mock.method(globalThis,'fetch',async(url,options)=>{
  calls.push({url,key:options.headers['Idempotency-Key'],payload:JSON.parse(options.body)});
  return Response.json({id:'fixture-only'});
 });
 const flush=()=>Promise.all(jobs.splice(0));
 const cod=await create(codCart());await flush();
 assert.equal(cod.status,201);assert.equal(calls.length,1);
 await create(codCart());await flush();assert.equal(calls.length,1);
 const data={...mixed('b'.repeat(48)),expected_transfer:76000};
 const order=await create(data);await flush();assert.equal(calls.length,1);
 const id=order.data.orders.find(x=>x.edition==='collector').id;
 const version=db.prepare('SELECT updated_at v FROM payment_receipts WHERE order_id=?').get(id).v;
 const approve=()=>req('/api/admin/status','POST',{id,status:'confirmed',verified_amount:76000,receipt_version:version},cookie);
 const race=await Promise.all([approve(),approve()]);await flush();
 assert.equal(race.filter(r=>r.status===200).length,1);
 assert.equal(calls.length,2);
 for(const {url,key,payload} of calls){
  assert.equal(url,'https://api.resend.com/emails');
  assert.equal(payload.from,mailOptions.ORDER_EMAIL_FROM);
  assert.equal(payload.reply_to,'imad.laa.02@gmail.com');
  assert.deepEqual(payload.to,[person.email]);
  assert.ok(payload.text&&payload.html&&key);
  assert.doesNotMatch(payload.text+payload.html,/رقم الحساب|إثبات|عنوان تجريبي|0600000000|<img|<a /);
 }
 assert.match(calls[1].payload.text,/760/);
 assert.ok(notices().every(row=>row.state==='accepted'));
});
test('legacy COD replay has one reference and one notification',async()=>{
 const {req,notices}=await storeForEmail();
 const data={...person,edition:'classic',quantity:1,checkout_key:'d'.repeat(48)};
 const first=await req('/api/orders','POST',data);
 const again=await req('/api/orders','POST',data);
 assert.equal(first.status,201);assert.equal(again.data.id,first.data.id);
 assert.equal(notices().length,1);
});

test('production sender must match explicitly verified domain and all gates; no fallback sends',async t=>{
 const fetchMock=t.mock.method(globalThis,'fetch',async()=>{throw Error('no network')});
 for(const change of [
  {RESEND_API_KEY:undefined},{RESEND_API_KEY:' '},{RESEND_API_KEY:'bad'},
  {ORDER_EMAIL_ENABLED:undefined},{PREVIEW_MODE:undefined},{PREVIEW_MODE:'true'},
  {ORDER_EMAIL_FROM:undefined},{ORDER_EMAIL_VERIFIED_DOMAIN:undefined},{ORDER_EMAIL_VERIFIED_DOMAIN:'different.test'},
  {ORDER_EMAIL_FROM:'sender@example.test\r\nBcc: hidden@example.test'},
  ...['gmail.com','resend.dev','workers.dev','sub.workers.dev','googlemail.com'].map(d=>({
    ORDER_EMAIL_FROM:d==='resend.dev'?'onboarding@resend.dev':'from@'+d,ORDER_EMAIL_VERIFIED_DOMAIN:d}))
 ]){
  const {env,notices,create}=await storeForEmail();
  Object.assign(env,change);
  const result=await create(codCart());
  if(change.PREVIEW_MODE==='true')continue; // demo settings are deliberately isolated
  assert.equal(result.status,201);
  assert.ok(['preview','unconfigured'].includes(notices()[0].state));
  await drain(env);
  assert.equal(notices()[0].attempts,0);
 }
 assert.equal(fetchMock.mock.callCount(),0);
});

test('Resend must acknowledge a provider ID, never a bare HTTP success',async t=>{
 const {env,create,notices}=await storeForEmail();
 t.mock.method(globalThis,'fetch',async()=>Response.json({id:' '}));
 await create(codCart());await drain(env);
 assert.equal(notices()[0].state,'failed');
 assert.equal(notices()[0].accepted,null);
});

import {stagingPayload} from './resend-fixture.mjs';
test('offline staging can only produce two synthetic Resend sink payloads',()=>{
 for(const kind of ['cod','verified']){
  const payload=stagingPayload(kind);
  assert.deepEqual(payload.to,['delivered+imad'+kind+'@resend.dev']);
  assert.equal(payload.reply_to,'imad.laa.02@gmail.com');
  assert.equal(payload.from,'onboarding@resend.dev');
  assert.ok(payload.text.includes(kind==='cod'?'120':'305'));
  assert.doesNotMatch(payload.text,/TEST-IMAD-|رقم الطلب/);
 }
 assert.throws(()=>stagingPayload('other'));
});

const gmailSettings={
 ORDER_EMAIL_ENABLED:'true',ORDER_EMAIL_PROVIDER:'gmail',ORDER_EMAIL_FROM:'synthetic.orders@gmail.com',
 GMAIL_CLIENT_ID:'fixture.apps.googleusercontent.com',GMAIL_CLIENT_SECRET:'fixture',GMAIL_REFRESH_TOKEN:'fixture'
};
const sendScope='https://www.googleapis.com/auth/gmail.send';
function interceptGoogle(t){
 const log={tokens:[],sends:[],mode:'ok'};
 t.mock.method(globalThis,'fetch',async(url,init)=>{
  if(url==='https://oauth2.googleapis.com/token'){
   log.tokens.push(Object.fromEntries(init.body));
   if(log.mode==='offline')throw new Error('no token response');
   if(log.mode==='invalid')return Response.json({error:'invalid_grant'},{status:400});
   return Response.json({access_token:'fake',token_type:'Bearer',scope:log.mode==='extra'?sendScope+' other':sendScope});
  }
  if(url!=='https://gmail.googleapis.com/gmail/v1/users/me/messages/send')throw Error('unexpected URL');
  log.sends.push(Buffer.from(JSON.parse(init.body).raw,'base64url').toString());
  if(log.mode==='timeout')throw Error('response lost');
  if(log.mode==='malformed')return Response.json({});
  if(typeof log.mode==='number')return new Response(null,{status:log.mode});
  return Response.json({id:'mock-accepted'});
 });
 return log;
}
test('Gmail COD and verified bank mail only: immediate, scoped and private MIME',async t=>{
 const log=interceptGoogle(t),{env,req,cookie,notices,create}=await storeForEmail();
 Object.assign(env,gmailSettings);
 const jobs=[];env.testContext={waitUntil:p=>jobs.push(p)};
 const flush=()=>Promise.all(jobs.splice(0));
 assert.equal((await req('/api/catalog')).data.email_required,true);
 const cod=await create(codCart());await flush();
 assert.equal(cod.status,201);assert.equal(log.sends.length,1);
 await create(codCart());await flush();assert.equal(log.sends.length,1);
 const mixedOrder=await create({...mixed('b'.repeat(48)),expected_transfer:76000});
 await flush();assert.equal(log.tokens.length,1);
 const id=mixedOrder.data.orders.find(o=>o.edition==='collector').id;
 assert.equal((await decision(req,cookie,id,'confirmed')).status,200);await flush();
 await decision(req,cookie,id,'confirmed');await flush();await drain(env);
 assert.equal(log.sends.length,2);assert.equal(log.tokens.length,2);
 assert.deepEqual(Object.keys(log.tokens[0]).sort(),['client_id','client_secret','grant_type','refresh_token']);
 assert.equal(log.tokens[0].grant_type,'refresh_token');
 for(const [i,m] of log.sends.entries()){
  assert.ok(m.startsWith('From: =?UTF-8?B?')&&m.includes('\r\n <'+gmailSettings.ORDER_EMAIL_FROM+'>\r\nTo: '+person.email+'\r\nReply-To: imad.laa.02@gmail.com\r\n'));
  assert.match(m,/multipart\/alternative/);
  const parts=[...m.matchAll(/Encoding: base64\r\n\r\n([\s\S]+?)\r\n--/g)].map(x=>Buffer.from(x[1],'base64').toString());
  assert.equal(parts.length,2);
  for(const body of parts){
   assert.ok(body.includes(i?'760':'205'));assert.ok(body.includes(i?'تم التحقق':'تم تأكيد'));
   assert.doesNotMatch(body,/0600000000|عنوان تجريبي|إثبات|<img|RIB|QR/);
  }
 }
 assert.ok(notices().every(row=>row.state==='accepted'));
});
test('Gmail uncertain responses and expired sending leases are never retried',async t=>{
 const log=interceptGoogle(t);
 for(const mode of ['timeout','malformed',503,'crash']){
  const {env,db,create,notices}=await storeForEmail();
  Object.assign(env,gmailSettings);log.mode=mode;
  await create(codCart());const initial=log.sends.length;
  if(mode==='crash')db.exec("UPDATE order_notifications SET state='sending',attempts=1");
  await drain(env);await drain(env,undefined,Date.now()+3600000);
  assert.equal(log.sends.length,initial+(mode==='crash'?0:1));
  assert.equal(notices()[0].state,'failed');
  Object.assign(env,mailOptions);await drain(env);
  assert.equal(notices()[0].attempts,1);
 }
});
test('Gmail token errors, rejected sends and provider isolation',async t=>{
 const log=interceptGoogle(t);
 for(const mode of ['offline','extra','invalid',429,401]){
  const {env,create,notices}=await storeForEmail();
  Object.assign(env,gmailSettings);log.mode=mode;
  const base=log.sends.length;await create(codCart());
  Object.assign(env,mailOptions);await drain(env);assert.equal(notices()[0].attempts,0);
  Object.assign(env,gmailSettings);await drain(env);
  assert.equal(log.sends.length,base+(typeof mode==='number'?1:0));
  const retry=mode==='offline'||typeof mode==='number';
  assert.equal(notices()[0].state,retry?'queued':'failed');
  log.mode='ok';await drain(env,undefined,notices()[0].due);
  assert.equal(notices()[0].state,retry?'accepted':'failed');
 }
});
test('mail off or missing dedicated configuration: ignore addresses and accept checkout without email',async t=>{
 const log=interceptGoogle(t);
 for(const change of [{ORDER_EMAIL_ENABLED:'false'},{GMAIL_REFRESH_TOKEN:''},{ORDER_EMAIL_FROM:'imad.laa.02@gmail.com'},{GMAIL_CLIENT_SECRET:''},{ORDER_EMAIL_PROVIDER:undefined}]){
  const {env,req,create,notices,cookie}=await storeForEmail();
  Object.assign(env,gmailSettings,change);
  assert.equal((await req('/api/catalog')).data.email_required,false);
  assert.equal((await create({...codCart(),email:undefined})).status,201);
  assert.equal((await create({...codCart(),checkout_key:'b'.repeat(48)})).status,201);
  await drain(env);assert.equal(log.tokens.length,0);
  assert.ok(notices().every(n=>n.email==='no-mail'));
  assert.ok((await req('/api/admin/orders','GET',undefined,cookie)).data.orders.every(o=>!o.email));
 }
});

import {rawMessage} from '../src/gmail.mjs';
test('RFC 2047 sender and subject, date, stable ID, matching Arabic alternatives and no tracking',()=>{
 const ref='IMAD-CART-ABCDEF123456';
 for(const transfer of [true,false]){
  const msg=confirmation(ref,{items:transfer?[['classic',1,8500],['collector',1,18500]]:[['classic',1,8500]],shipping:3500,total:transfer?30500:12000,transfer});
  const render=()=>Buffer.from(rawMessage('sender@example.test','buyer@example.test','reply@example.test',ref,msg),'base64url').toString();
  const raw=render(),head=raw.split('\r\n\r\n')[0];
  const decode=s=>[...s.matchAll(/=\?UTF-8\?B\?([^?]+)\?=/g)].map(([word,b])=>{
   assert.ok(word.length<=75);return Buffer.from(b,'base64').toString()
  }).join('');
  const field=name=>{
   const fields=head.replace(/\r\n /g,' ').split('\r\n').filter(h=>h.startsWith(name+': '));
   assert.equal(fields.length,1);return fields[0].slice(name.length+2)
  };
  assert.equal(decode(field('From')),'الكاتب عماد لعباس');
  assert.ok(field('From').endsWith(' <sender@example.test>'));
  assert.equal(field('Reply-To'),'reply@example.test');
  assert.equal(decode(field('Subject')),msg.subject);assert.equal(msg.subject,'تأكيد طلبك');assert.ok(!msg.subject.includes(ref));
  assert.ok(Math.abs(Date.parse(field('Date'))-Date.now())<5000);
  assert.equal(field('Message-ID'),'<'+ref+'@gmail.com>');
  assert.ok(render().includes('Message-ID: '+field('Message-ID')));
  assert.match(field('Content-Type'),/^multipart\/alternative/);
  assert.ok(raw.split('\r\n').every(l=>l.length<=78));
  const parts=[...raw.matchAll(/Encoding: base64\r\n\r\n([\s\S]+?)\r\n--/g)].map(m=>Buffer.from(m[1],'base64').toString());
  assert.deepEqual(parts,[msg.text,msg.html.replace(/\r?\n/g,'\r\n')]);
  for(const body of parts){
   assert.ok(!body.includes(ref)&&body.includes(transfer?'305 د.م.':'120 د.م.'));
   assert.equal(body.split('35 د.م.').length,2);
   assert.ok(body.includes('النسخة العادية')&&body.includes('العدد 1'));
   assert.equal(body.includes('نسخة الكاتب'),transfer);
   assert.ok(body.includes('85 د.م.'));assert.equal(body.includes('185 د.م.'),transfer);
   assert.doesNotMatch(body,/رقم الطلب|البحيرة|IMAD-CART-/);
   assert.doesNotMatch(body,/https?:|<img|<a |display:\s*none|attachment|RIB|QR/i);
  }
 }
});

test('confirmation uses stored historical line prices, with accurate legacy fallback',()=>{
 const ref='IMAD-CART-AAA111';
 const cases=[
  {items:[['classic',2,9200],['collector',1,20100]],shipping:3500,total:42000,transfer:true,want:['184 د.م.','201 د.م.','420 د.م.']},
  {items:[['collector',1,18500]],shipping:3500,total:22000,transfer:true,want:['185 د.م.','220 د.م.']},
  {items:[['classic',3]],shipping:3500,total:29000,transfer:false,want:['255 د.م.','290 د.م.']},
  {items:[['classic',1],['collector',1]],shipping:3500,total:32500,transfer:true,want:['مجموع النسخ','290 د.م.','325 د.م.']}
 ];
 for(const {want,...snapshot} of cases){
  const msg=confirmation(ref,snapshot);
  for(const val of want){assert.ok(msg.text.includes(val));assert.ok(msg.html.includes(val))}
  assert.ok(!msg.text.includes(ref)&&!msg.html.includes(ref)&&!msg.subject.includes(ref));
  assert.equal(msg.text.split('35 د.م.').length,2);
 }
});
test('notification snapshots preserve unit prices captured at checkout',async()=>{
 const {create,notices}=await storeForEmail();
 await create(codCart());
 const snap=JSON.parse(notices()[0].snapshot);
 assert.deepEqual(snap.items,[['classic',2,8500]]);
 assert.equal(snap.total,20500);
});

test('delayed confirmation is suppressed when the order was cancelled before sending',async()=>{
 for(const mode of ['cod','bank']){
  const {env,req,create,cookie,notices}=await storeForEmail();
  const response=await create(mode==='cod'?codCart():{...mixed(),expected_transfer:76000});
  assert.equal(response.status,201);
  const id=response.data.orders.find(o=>o.edition===(mode==='cod'?'classic':'collector')).id;
  if(mode==='bank')assert.equal((await decision(req,cookie,id,'confirmed')).status,200);
  await drain(env,async()=> 'retry');
  assert.equal(notices()[0].state,'queued');
  assert.equal((await decision(req,cookie,id,'cancelled')).status,200);
  let sent=0;const send=async()=>{sent++;return 'accepted'};
  await dispatch(env,response.data.id,send,notices()[0].due);
  await drain(env,send,notices()[0].due);
  assert.equal(sent,0);assert.equal(notices()[0].state,'failed');assert.equal(notices()[0].attempts,1);
 }
});
test('collector only cannot be confirmed with a missing or wrong verified amount',async()=>{
 const {req,env,create,cookie,notices}=await storeForEmail();
 const data={...mixed(),items:[mixed().items[1]],expected_total:59000,expected_transfer:59000};
 const order=await create(data);
 assert.equal(order.status,201);
 const id=order.data.orders[0].id;
 const row=(await req('/api/admin/orders','GET',undefined,cookie)).data.orders.find(o=>o.id===id);
 for(const verified_amount of [undefined,0,58999,59001]){
  assert.equal((await req('/api/admin/status','POST',{id,status:'confirmed',receipt_version:row.receipt_version,verified_amount},cookie)).status,409);
  assert.equal(notices()[0].state,'waiting');
 }
 assert.equal((await decision(req,cookie,id,'confirmed')).status,200);
 assert.equal(notices()[0].state,'queued');
 let sent=0;await drain(env,async()=>{sent++;return 'accepted'});assert.equal(sent,1);
});


// Complete lifecycle with real reservation counts, including terminal immutability.
for (const [classic,collector] of [[2,0],[0,3],[2,3]]) {
 test(`checkout-to-delivery/cancellation lifecycle ${classic} classic ${collector} author`,async()=>{
  for(const cancelAt of ['initial','confirmed',null]){
   const {db,req}=setup(),cookie=await login(req);
   db.exec('UPDATE inventory SET stock=10 WHERE demo=1');
   const items=[['classic',classic],['collector',collector]].filter(([,q])=>q).map(([edition,quantity])=>({edition,quantity,copies:Array(quantity).fill(self)}));
   const expected_total=classic*8500+collector*18500+3500;
   const result=await req('/api/cart-orders','POST',{...person,checkout_key:'b'.repeat(48),expected_total,items});
   assert.equal(result.status,201);const id=result.data.orders.find(o=>o.edition===(collector?'collector':'classic')).id;
   const stock=async()=>{const {products}= (await req('/api/catalog')).data;return [products.classic.stock,products.collector.stock]};
   const rows=async()=> (await req('/api/admin/orders','GET',undefined,cookie)).data.orders;
   assert.deepEqual(await stock(),[10-classic,10-collector]);
   assert.equal((await req('/api/admin/status','POST',{id,status:'cancelled'})).status,401);
   assert.equal((await decision(req,cookie,id,'delivered')).status,400);
   assert.equal((await decision(req,cookie,id,'shipped')).status,400);
   if(cancelAt!=='initial'){
    assert.equal((await decision(req,cookie,id,'confirmed')).status,200);
    assert.ok((await rows()).every(o=>o.status==='confirmed'));
    assert.deepEqual(await stock(),[10-classic,10-collector]);
   }
   if(cancelAt){
    const r=await Promise.all([decision(req,cookie,id,'cancelled'),decision(req,cookie,id,'cancelled')]);
    assert.equal(r.filter(x=>x.status===200).length,1);
    assert.ok((await rows()).every(o=>o.status==='cancelled'));
    assert.deepEqual(await stock(),[10,10]);
    assert.equal(db.prepare('SELECT count(*) n FROM inventory_reservations WHERE released=0').get().n,0);
    assert.equal((await decision(req,cookie,id,'confirmed')).status,400);
    assert.equal((await decision(req,cookie,id,'cancelled')).status,400);
   }else{
    assert.equal((await decision(req,cookie,id,'shipped')).status,200);
    assert.ok((await rows()).every(o=>o.status==='shipped'));
    assert.equal((await decision(req,cookie,id,'cancelled')).status,400);
    assert.equal((await decision(req,cookie,id,'delivered')).status,200);
    assert.ok((await rows()).every(o=>o.status==='delivered'));
    assert.equal((await decision(req,cookie,id,'cancelled')).status,400);
    assert.equal((await decision(req,cookie,id,'shipped')).status,400);
    assert.deepEqual(await stock(),[10-classic,10-collector]);
    const {totals}=(await req('/api/admin/orders','GET',undefined,cookie)).data;
    assert.equal(totals.delivered,1);assert.equal(totals.delivered_total,expected_total);
   }
  }
 });
}


test('recent order window never splits a mixed cart across the 500-row boundary',async()=>{
 const {db,req}=setup(),cookie=await login(req);const group=(await req('/api/cart-orders','POST',mixed())).data;
 const owner=group.orders.find(o=>o.edition==='collector').id;
 assert.equal((await decision(req,cookie,owner,'confirmed')).status,200);
 db.exec("UPDATE orders SET created_at='2000-01-01T00:00:00.000Z'");
 const insert=db.prepare("INSERT INTO orders(id,token_hash,edition,name,phone,city,address,quantity,price,shipping,total,status,created_at,updated_at,demo) VALUES(?,?,'classic','Test','0000000000','Test','Test',1,8500,3500,12000,'new','2020-01-01T00:00:00.000Z','2020-01-01T00:00:00.000Z',1)");
 for(let n=0;n<499;n++)insert.run('SYNTH-'+n,'test');
 const list=(await req('/api/admin/orders','GET',undefined,cookie)).data;
 assert.equal(list.orders.length,501);
 const cart=list.orders.filter(o=>o.cart_id===group.id);
 assert.equal(cart.length,2);assert.ok(cart.every(o=>o.full_transfer===76000));
 assert.equal(cart.find(o=>o.id===owner).reviews[0].decision,'accepted');
});

test('archive is private, terminal, grouped and never changes inventory or erases proof',async()=>{
 const {req,db}=setup(),cookie=await login(req);
 await req('/api/cart-orders','POST',mixed());
 const orders=async()=> (await req('/api/admin/orders','GET',undefined,cookie)).data;
 const rows=(await orders()).orders, id=rows[0].cart_id;
 const archive=(auth,origin)=>req('/api/admin/archive','POST',{id},auth,origin);
 assert.equal((await archive()).status,401);
 assert.equal((await archive(cookie,'https://other.test')).status,403);
 assert.equal((await archive(cookie)).status,409);
 db.exec("UPDATE orders SET status='cancelled' WHERE edition='classic'");
 assert.equal((await archive(cookie)).status,409);
 db.exec("UPDATE orders SET status='cancelled'");
 const snapshot=()=>['inventory','orders','payment_receipts'].map(t=>db.prepare('SELECT * FROM '+t).all());
 const before=snapshot();
 assert.equal((await archive(cookie)).status,200);
 assert.equal((await archive(cookie)).status,409);
 assert.deepEqual(snapshot(),before);
 assert.equal((await orders()).orders.length,0);
 assert.equal((await orders()).totals.count,0);
});

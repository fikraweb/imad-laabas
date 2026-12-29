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
  const r=await worker.fetch(new Request('http://test.local'+path,{method,headers,body:data===undefined?undefined:data instanceof FormData?data:JSON.stringify(data)}),env);
  return {status:r.status,data:await r.json(),cookie:r.headers.get('set-cookie')?.split(';')[0]}
 }
 return {db,req};
}
const person={name:'قارئ تجريبي',phone:'0600000000',city:'فاس',address:'عنوان تجريبي فقط',note:''};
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

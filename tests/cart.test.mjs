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
test('mixed cart charges each edition correctly, one shipping, private individual gift list, legacy child tracking',async()=>{
 const {db,req}=setup(),cookie=await login(req);const data=mixed();
 const result=await req('/api/cart-orders','POST',data);assert.equal(result.status,201);
 const group=result.data;assert.match(group.id,/^IMAD-CART-[A-F0-9]{12}$/);assert.equal(group.total,76000);assert.equal(group.cod,20500);assert.equal(group.transfer,55500);assert.equal(group.shipping,3500);assert.equal(group.orders.length,2);
 const classic=group.orders.find(o=>o.edition==='classic'),collector=group.orders.find(o=>o.edition==='collector');assert.equal(classic.status,'new');assert.equal(collector.status,'awaiting_transfer');
 assert.equal(db.prepare('SELECT COUNT(*) AS n FROM cart_orders').get().n,1);assert.equal(db.prepare('SELECT COUNT(*) AS n FROM orders').get().n,2);
 const track=(await req('/api/orders/track','POST',{id:group.id,token:group.token})).data;assert.deepEqual(track,{id:group.id,shipping:group.shipping,total:group.total,cod:group.cod,transfer:group.transfer,orders:group.orders});
 assert.equal((await req('/api/orders/track','POST',{id:group.id,token:'b'.repeat(48)})).status,404);
 assert.equal(JSON.stringify(track).includes(gift.dedication),false);
 assert.equal((await req('/api/orders/track','POST',{id:collector.id,token:group.token})).data.total,55500);
 const admin=(await req('/api/admin/orders','GET',undefined,cookie)).data;assert.equal(admin.totals.count,1);assert.equal(admin.orders.every(o=>o.cart_id===group.id),true);
 assert.equal(admin.orders.find(o=>o.edition==='classic').copies[1].dedication,gift.dedication);assert.equal(admin.orders.find(o=>o.edition==='collector').copies[1].dedication,null);
 assert.equal((await req('/api/admin/orders')).status,401);
 assert.equal((await req('/api/admin/status','POST',{id:classic.id,status:'confirmed'},cookie)).status,200);
 assert.equal((await req('/api/admin/status','POST',{id:classic.id,status:'shipped'},cookie)).status,409);
 const f=new FormData();f.set('id',collector.id);f.set('token',group.token);f.set('receipt',new Blob([new Uint8Array([137,80,78,71,13,10,26,10])],{type:'image/png'}),'test.png');
 assert.equal((await req('/api/orders/receipt','POST',f)).status,200);
 assert.equal((await req('/api/admin/status','POST',{id:collector.id,status:'confirmed'},cookie)).status,200);
 assert.equal((await req('/api/admin/status','POST',{id:classic.id,status:'shipped'},cookie)).status,200);
});
test('cart repeat key is idempotent and rejects different payload, including after stock exhausted',async()=>{
 const {db,req}=setup();db.exec("UPDATE inventory SET stock=CASE edition WHEN 'classic' THEN 2 ELSE 3 END WHERE demo=1");
 const data=mixed(),first=await req('/api/cart-orders','POST',data);assert.equal(first.status,201);
 const repeat=await req('/api/cart-orders','POST',data);assert.equal(repeat.status,201);assert.equal(repeat.data.id,first.data.id);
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
 for(const o of accepted.orders)assert.equal((await req('/api/admin/status','POST',{id:o.id,status:'cancelled'},cookie)).status,200);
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
 [1,1,12000,18500],[2,3,20500,55500]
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
   assert.equal(row.shipping,row.edition===(classic?'classic':'collector')?3500:0);
   assert.equal(row.total,row.price*row.quantity+row.shipping);
  }
  const admin=await req('/api/admin/orders','GET',undefined,await login(req));
  assert.equal(admin.data.orders.reduce((a,o)=>a+o.shipping,0),3500);
  db.exec('UPDATE settings SET classic_price=9000,collector_price=19500,shipping=0');
  const tracked=(await req('/api/orders/track','POST',{id:group.id,token:group.token})).data;
  assert.deepEqual(tracked.orders,group.orders);
  assert.equal(tracked.total,cod+transfer);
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

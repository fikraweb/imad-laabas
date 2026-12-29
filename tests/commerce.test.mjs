import {single,withProof,png,decision} from './proof-fixture.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import worker from '../src/worker.mjs';
import {createAdapter} from '../src/preview.mjs';
const schema=readFileSync(new URL('../schema.sql',import.meta.url),'utf8');
const migration=readFileSync(new URL('../migrations/001-v3-commerce.sql',import.meta.url),'utf8');
function setup(){const sql=new DatabaseSync(':memory:');sql.exec(schema);const env={DB:createAdapter(sql),PREVIEW_MODE:'true',ADMIN_PASSWORD:'test-only-password-123'};async function req(path,method='GET',data,cookie,origin='http://test.local'){
const headers={origin};if(cookie)headers.cookie=cookie;if(data&&!(data instanceof FormData))headers['content-type']='application/json';const response=await worker.fetch(new Request('http://test.local'+path,{method,headers,body:data instanceof FormData?data:data===undefined?undefined:JSON.stringify(data)}),env);const result={status:response.status,cookie:response.headers.get('set-cookie')?.split(';')[0],headers:response.headers};if(response.headers.get('content-type')?.includes('application/json'))result.data=await response.json();else result.bytes=new Uint8Array(await response.arrayBuffer());return result}
return{sql,req}}
const order=(edition,quantity=1)=>({edition,quantity,name:'قارئ تجريبي',email:'buyer@example.test',phone:'٠٦٠٠٠٠٠٠٠٠',city:'فاس',address:'عنوان تجريبي',note:''});
const settings={classic_price:8500,collector_price:18500,shipping:3500,bank:'Test',holder:'Test',rib:'TEST-ONLY',orders_enabled:false};
async function login(req){const r=await req('/api/admin/login','POST',{password:'test-only-password-123'});assert.equal(r.status,200);return r.cookie}
function receipt(o,bytes=[...png],mime='image/png'){const f=new FormData();f.set('id',o.id);f.set('token',o.token);f.set('reference','DEMO-REFERENCE');f.set('receipt',new Blob([new Uint8Array(bytes)],{type:mime}),'test-receipt');return f}
test('additive migration can run repeatedly without resetting existing stock or orders',()=>{const {sql}=setup();sql.exec("UPDATE inventory SET stock=5 WHERE edition='classic' AND demo=1");sql.exec(migration);sql.exec(migration);assert.equal(sql.prepare("SELECT stock FROM inventory WHERE edition='classic' AND demo=1").get().stock,5)});
test('finite inventory reserves units, rejects overselling and restores a cancellation once',async()=>{const {req}=setup(),cookie=await login(req);assert.equal((await req('/api/admin/settings','POST',{...settings,classic_stock:3,collector_stock:1},cookie)).status,200);const a=await req('/api/orders','POST',order('classic',2));assert.equal(a.status,201);assert.equal((await req('/api/catalog')).data.products.classic.stock,1);assert.equal((await req('/api/orders','POST',order('classic',2))).status,409);const b=await req('/api/orders','POST',order('classic'));assert.equal(b.status,201);assert.equal((await req('/api/catalog')).data.products.classic.stock,0);assert.equal((await req('/api/admin/status','POST',{id:a.data.id,status:'cancelled'},cookie)).status,200);assert.equal((await req('/api/catalog')).data.products.classic.stock,2);assert.equal((await req('/api/admin/status','POST',{id:a.data.id,status:'cancelled'},cookie)).status,400);assert.equal((await req('/api/catalog')).data.products.classic.stock,2)});
test('saving prices without stock fields preserves inventory',async()=>{const {req}=setup(),cookie=await login(req);await req('/api/admin/settings','POST',{...settings,classic_stock:4,collector_stock:2},cookie);await req('/api/orders','POST',order('classic'));await req('/api/admin/settings','POST',{...settings,classic_price:20000},cookie);assert.equal((await req('/api/catalog')).data.products.classic.stock,3)});
test('private receipt upload, retrieval, reference and payment approval flow',async()=>{const {req}=setup(),cookie=await login(req);const o=(await single(req,order('collector'))).data;assert.equal((await decision(req,cookie,o.id,'awaiting_transfer')).status,200);const up=await req('/api/admin/receipt','POST',receipt(o),cookie);assert.equal(up.status,200);assert.equal(up.data.status,'transfer_submitted');assert.equal(up.data.has_receipt,true);assert.equal((await req('/api/orders/track','POST',{id:o.id,token:o.token})).status,410);assert.equal((await req('/api/admin/receipt?id='+o.id)).status,401);const admin=await req('/api/admin/receipt?id='+o.id,'GET',undefined,cookie);assert.equal(admin.status,200);assert.equal(admin.headers.get('content-type'),'image/png');assert.ok(admin.headers.get('content-disposition').includes('attachment'));assert.equal(admin.headers.get('cache-control'),'private, no-store');assert.deepEqual([...admin.bytes],[...png]);assert.equal((await req('/api/admin/orders','GET',undefined,cookie)).data.orders[0].has_receipt,1);assert.equal((await req('/api/admin/status','POST',{id:o.id,status:'shipped'},cookie)).status,400);assert.equal((await decision(req,cookie,o.id,'confirmed')).status,200);assert.equal((await req('/api/admin/receipt','POST',receipt(o),cookie)).status,400)});
test('receipt rejects unauthenticated request, fake format, COD, oversized and cross-site requests',async()=>{const {req}=setup(),cookie=await login(req);const a=(await single(req,order('collector'))).data,b=(await req('/api/orders','POST',order('classic'))).data;await decision(req,cookie,a.id,'awaiting_transfer');assert.equal((await req('/api/admin/receipt','POST',receipt(a))).status,401);assert.equal((await req('/api/admin/receipt','POST',receipt(a,[1,2,3,4],'image/png'),cookie)).status,415);assert.equal((await req('/api/admin/receipt','POST',receipt(b),cookie)).status,400);assert.equal((await req('/api/admin/receipt','POST',receipt(a,new Uint8Array(1000001),'image/png'),cookie)).status,413);assert.equal((await req('/api/admin/receipt','POST',receipt(a),cookie,'https://other.example')).status,403)});
test('concurrent requests cannot sell the same last copy',async()=>{const {req}=setup(),cookie=await login(req);await req('/api/admin/settings','POST',{...settings,classic_stock:1},cookie);const results=await Promise.all([req('/api/orders','POST',order('classic')),req('/api/orders','POST',order('classic'))]);assert.deepEqual(results.map(x=>x.status).sort(),[201,409]);assert.equal((await req('/api/catalog')).data.products.classic.stock,0)});

test('recipient, optional dedication and private admin summary',async()=>{
 const {req}=setup(),cookie=await login(req);
 for(const extra of [{recipient:'other'},{recipient:null},{dedication:'x'.repeat(81)},{dedication:'<b>'},{dedication:42}]){
  assert.equal((await req('/api/orders','POST',{...order('classic'),...extra})).status,400);
 }
 for(const edition of ['classic','collector']){
  const result=await single(req,{...order(edition),recipient:'gift',dedication:'  اسم تجريبي '});
  assert.equal(result.status,201);
  const row=(await req('/api/admin/orders','GET',undefined,cookie)).data.orders.find(o=>o.id===result.data.id);
  assert.equal(row.recipient,'gift');assert.equal(row.dedication,'اسم تجريبي');
  const track=await req('/api/orders/track','POST',{id:result.data.id,token:result.data.token});
  assert.equal(track.data.dedication,undefined);
 }
});
test('self orders do not retain a dedication; gift names are optional',async()=>{
 const {req}=setup(),cookie=await login(req);
 for(const extra of [{recipient:'self',dedication:'اسم افتراضي'},{recipient:'gift'},{}]){
  const result=await req('/api/orders','POST',{...order('classic'),...extra});
  assert.equal(result.status,201);
  const row=(await req('/api/admin/orders','GET',undefined,cookie)).data.orders.find(o=>o.id===result.data.id);
  assert.equal(row.recipient,extra.recipient||'self');assert.equal(row.dedication,null);
 }
});
test('additive migration retains historical order with no recipient data',()=>{
 const sql=new DatabaseSync(':memory:');
 sql.exec('CREATE TABLE orders(id TEXT PRIMARY KEY,total INTEGER);INSERT INTO orders VALUES(1,29900)');
 sql.exec(readFileSync(new URL('../migrations/002-order-recipient.sql',import.meta.url),'utf8'));
 assert.deepEqual({...sql.prepare('SELECT * FROM orders').get()},{id:'1',total:29900,recipient:null,dedication:null});
 sql.close();
});


test('stale dashboard inventory edit cannot undo a reservation or partially save other settings',async()=>{
 const {req}=setup(),cookie=await login(req);
 assert.equal((await req('/api/admin/settings','POST',{...settings,classic_stock:10,collector_stock:5},cookie)).status,200);
 assert.equal((await req('/api/orders','POST',order('classic',2))).status,201);
 const stale=await req('/api/admin/settings','POST',{...settings,classic_price:9900,classic_stock:12,classic_stock_expected:10,collector_stock:7,collector_stock_expected:5},cookie);
 assert.equal(stale.status,409);
 let catalog=(await req('/api/catalog')).data;assert.deepEqual([catalog.products.classic.stock,catalog.products.collector.stock,catalog.products.classic.price],[8,5,8500]);
 assert.equal((await req('/api/admin/settings','POST',{...settings,classic_stock:12,classic_stock_expected:8,collector_stock:7,collector_stock_expected:5},cookie)).status,200);
 catalog=(await req('/api/catalog')).data;assert.deepEqual([catalog.products.classic.stock,catalog.products.collector.stock],[12,7]);
});

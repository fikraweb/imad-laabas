import {documentSettings} from './document-fixture.mjs';
import {single,withProof,png,decision} from './proof-fixture.mjs';
import {test} from 'node:test';import assert from 'node:assert/strict';import {DatabaseSync} from 'node:sqlite';import {readFileSync} from 'node:fs';import worker from '../src/worker.mjs';import {createAdapter} from '../src/preview.mjs';
const schema=readFileSync(new URL('../schema.sql',import.meta.url),'utf8');
function setup(preview=true){const db=new DatabaseSync(':memory:');db.exec(schema);const env={DB:createAdapter(db),PREVIEW_MODE:preview?'true':'false',ADMIN_PASSWORD:'test-only-password-123'};async function req(path,method='GET',data,cookie){const headers={'content-type':'application/json','origin':'http://test.local'};if(cookie)headers.cookie=cookie;if(data instanceof FormData)delete headers['content-type'];const r=await worker.fetch(new Request('http://test.local'+path,{method,headers,body:data instanceof FormData?data:data===undefined?undefined:JSON.stringify(data)}),env);return {status:r.status,data:await r.json(),cookie:r.headers.get('set-cookie')?.split(';')[0]}}return {db,req}}
const purchase=(edition)=>({edition,checkout_key:'7'.repeat(48),name:'قارئ تجريبي',email:'buyer@example.test',phone:'0600000000',city:'فاس',address:'عنوان تجريبي فقط',quantity:2,note:''});
test('production disabled when prices and bank are missing',async()=>{const {req}=setup(false);const catalog=(await req('/api/catalog')).data;assert.equal(catalog.canOrder,false);assert.equal(catalog.products.classic.price,8500);assert.equal(catalog.products.collector.price,18500);assert.equal(catalog.prices_provisional,true);assert.equal((await req('/api/orders','POST',purchase('classic'))).status,503)});
test('classic and collector payment paths and price calculated server side',async()=>{const {req}=setup();const a=await req('/api/orders','POST',{...purchase('classic'),total:1});assert.equal(a.status,201);assert.equal(a.data.total,20500);assert.equal(a.data.status,'new');const b=await single(req,purchase('collector'));assert.equal(b.status,201);assert.equal(b.data.total,40500);assert.equal(b.data.status,'transfer_submitted');assert.equal((await req('/api/orders/transfer','POST',{id:a.data.id,token:a.data.token,reference:'fake'})).status,410);const transfer=await req('/api/orders/transfer','POST',{id:b.data.id,token:b.data.token,reference:'REF-DEMO'});assert.equal(transfer.status,410);assert.equal((await req('/api/orders/track','POST',{id:b.data.id,token:'a'.repeat(48)})).status,410)});
test('admin authentication and collector cannot ship before confirmation',async()=>{const {req}=setup();const o=await single(req,purchase('collector'));assert.equal((await req('/api/admin/orders')).status,401);const bad=await req('/api/admin/login','POST',{password:'wrong'});assert.equal(bad.status,401);const login=await req('/api/admin/login','POST',{password:'test-only-password-123'});assert.equal(login.status,200);assert.ok(login.cookie);assert.equal((await req('/api/admin/status','POST',{id:o.data.id,status:'shipped'},login.cookie)).status,400);assert.equal((await decision(req,login.cookie,o.data.id,'confirmed')).status,200);assert.equal((await req('/api/admin/status','POST',{id:o.data.id,status:'shipped'},login.cookie)).status,200);assert.equal((await req('/api/orders/track','POST',{id:o.data.id,token:o.data.token})).status,410)});
test('settings reject activation without complete values, persist correct settings',async()=>{const {req}=setup(false);const l=await req('/api/admin/login','POST',{password:'test-only-password-123'});let s={classic_price:8500,collector_price:18500,shipping:3500,orders_enabled:true,bank:'',holder:'',rib:''};assert.equal((await req('/api/admin/settings','POST',s,l.cookie)).status,400);s=documentSettings;assert.equal((await req('/api/admin/settings','POST',s,l.cookie)).status,200);const c=await req('/api/catalog');assert.equal(c.data.canOrder,true);assert.equal((await req('/api/orders','POST',purchase('classic'))).data.total,20500)});

test('admin overview totals include all orders and only delivered revenue',async()=>{const {req}=setup();const login=await req('/api/admin/login','POST',{password:'test-only-password-123'});const a=(await req('/api/orders','POST',purchase('classic'))).data;const b=(await single(req,purchase('collector'))).data;for(const status of ['confirmed','shipped','delivered'])assert.equal((await req('/api/admin/status','POST',{id:a.id,status},login.cookie)).status,200);const list=(await req('/api/admin/orders','GET',undefined,login.cookie)).data;assert.equal(list.totals.count,2);assert.equal(list.totals.pending,1);assert.equal(list.totals.delivered_total,20500);assert.equal(list.totals.delivered,1);});


test('checkout rejects a stale reviewed total without creating an order',async()=>{const {req,db}=setup();const rejected=await req('/api/orders','POST',{...purchase('classic'),expected_total:1});assert.equal(rejected.status,409);assert.equal(db.prepare('SELECT COUNT(*) AS count FROM orders').get().count,0);const accepted=await req('/api/orders','POST',{...purchase('classic'),expected_total:20500});assert.equal(accepted.status,201);assert.equal(accepted.data.total,20500);});

test('flat delivery ignores legacy fees and preserves historical snapshots',async()=>{
 const {db,req}=setup()
 const old=(await req('/api/orders','POST',purchase('classic'))).data
 db.prepare('UPDATE orders SET price=15000,shipping=1800,total=31800 WHERE id=?').run(old.id)
 db.exec('UPDATE settings SET shipping=1800')
 const catalog=(await req('/api/catalog')).data
 assert.equal(catalog.shipping,3500)
 for(const [edition,price] of [['classic',8500],['collector',18500]]){
  const result=await single(req,{...purchase(edition),quantity:3,shipping:1800,expected_total:3*price+3500})
  assert.equal(result.status,201)
  assert.equal(result.data.total,3*price+3500)
  assert.equal(db.prepare('SELECT shipping FROM orders WHERE id=?').get(result.data.id).shipping,3500)
 }
 const historical=await req('/api/orders/track','POST',{id:old.id,token:old.token})
 assert.equal(historical.status,410);assert.equal(db.prepare('SELECT total FROM orders WHERE id=?').get(old.id).total,31800)
 const login=await req('/api/admin/login','POST',{password:'test-only-password-123'})
 assert.equal((await req('/api/admin/settings','GET',undefined,login.cookie)).data.settings.shipping,3500)
 assert.equal((await req('/api/admin/settings','POST',{classic_price:8500,collector_price:18500,shipping:1800},login.cookie)).status,400)
})

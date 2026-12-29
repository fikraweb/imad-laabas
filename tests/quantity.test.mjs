import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import worker from '../src/worker.mjs';
import {createAdapter} from '../src/preview.mjs';
import {withProof,decision} from './proof-fixture.mjs';
import {quantityLimit,MAX_COPIES_PER_EDITION} from '../public/quantity.js';
const schema=readFileSync(new URL('../schema.sql',import.meta.url),'utf8');
const migration=readFileSync(new URL('../migrations/008-order-quantity.sql',import.meta.url),'utf8');
function setup(old=false){
 const db=new DatabaseSync(':memory:');
 db.exec(old?schema.replace('quantity BETWEEN 1 AND 100','quantity BETWEEN 1 AND 10').replace('position BETWEEN 0 AND 99','position BETWEEN 0 AND 9'):schema);
 const env={DB:createAdapter(db),PREVIEW_MODE:'true',ADMIN_PASSWORD:'test-only-password-123'};
 async function req(path,method='GET',body,cookie){
  const headers={origin:'https://test.local'};if(cookie)headers.cookie=cookie;
  if(!(body instanceof FormData))headers['content-type']='application/json';
  const r=await worker.fetch(new Request('https://test.local'+path,{method,headers,body:body===undefined?undefined:body instanceof FormData?body:JSON.stringify(body)}),env);
  return {status:r.status,data:await r.json(),cookie:r.headers.get('set-cookie')?.split(';')[0]}
 }
 return {db,req}
}
const buyer={name:'قارئ تجريبي',email:'reader@example.test',phone:'0600000000',city:'فاس',address:'عنوان تجريبي'};
const self={recipient:'self',dedication:''};
function payload(c,d,key='a',copy=self){return {...buyer,checkout_key:key.repeat(48),expected_total:8500*c+18500*d+3500,items:[['classic',c],['collector',d]].filter(([,q])=>q).map(([edition,quantity])=>({edition,quantity,copies:Array(quantity).fill(copy)}))}}
async function login(req){const r=await req('/api/admin/login','POST',{password:'test-only-password-123'});assert.equal(r.status,200);return r.cookie}
function inventory(db){return db.prepare('SELECT edition,stock FROM inventory WHERE demo=1 ORDER BY edition').all().map(o=>o.stock)}
test('stock-aware quantity reaches 20, zero disables, unlimited is bounded',()=>{
 assert.equal(quantityLimit(20),20);assert.equal(quantityLimit(0),0);assert.equal(quantityLimit(null),MAX_COPIES_PER_EDITION);
 assert.equal(quantityLimit(1),1);assert.equal(quantityLimit(200),MAX_COPIES_PER_EDITION);
});
test('mixed order of 20+20 copies is accepted, reserved once and can cancel safely',async()=>{
 const {db,req}=setup(),cookie=await login(req);db.exec('UPDATE inventory SET stock=20 WHERE demo=1');
 const order=payload(20,20);
 const over=await req('/api/cart-orders','POST',withProof(payload(21,20,'b')));assert.equal(over.status,409);assert.deepEqual(inventory(db),[20,20]);
 const [a,b]=await Promise.all([req('/api/cart-orders','POST',withProof(order)),req('/api/cart-orders','POST',withProof(payload(20,20,'c')))]);
 assert.deepEqual([a.status,b.status].sort(),[201,409]);
 const winner=a.status===201?a:b;assert.equal(winner.data.total,543500);assert.equal(winner.data.transfer,543500);assert.equal(winner.data.cod,0);
 assert.deepEqual(inventory(db),[0,0]);const owner=winner.data.orders.find(o=>o.edition==='collector');
 const other=winner.data.orders.find(o=>o.edition==='classic');
 assert.equal((await req('/api/admin/preparation','POST',{id:owner.id,position:19,ready:true},cookie)).status,200);
 assert.equal((await req('/api/admin/preparation','POST',{id:other.id,position:19,ready:true},cookie)).status,200);
 assert.equal((await req('/api/admin/preparation','POST',{id:owner.id,position:20,ready:true},cookie)).status,409);
 assert.equal((await decision(req,cookie,owner.id,'cancelled')).status,200);assert.deepEqual(inventory(db),[20,20]);
 assert.equal((await decision(req,cookie,owner.id,'cancelled')).status,400);assert.deepEqual(inventory(db),[20,20]);
});
test('20 classic copies can ship/deliver without returning sold stock; cancelled order returns stock',async()=>{
 const {db,req}=setup(),cookie=await login(req);db.exec('UPDATE inventory SET stock=40 WHERE demo=1');
 const a=await req('/api/cart-orders','POST',payload(20,0));assert.equal(a.status,201);assert.equal(a.data.total,173500);
 const id=a.data.orders[0].id;assert.equal((await decision(req,cookie,id,'shipped')).status,400);
 for(const status of ['confirmed','shipped','delivered'])assert.equal((await decision(req,cookie,id,status)).status,200);
 assert.deepEqual(inventory(db),[20,40]);assert.equal((await decision(req,cookie,id,'cancelled')).status,400);
 const b=await req('/api/cart-orders','POST',payload(20,0,'c'));assert.equal(b.status,201);
 assert.equal((await decision(req,cookie,b.data.orders[0].id,'cancelled')).status,200);assert.deepEqual(inventory(db),[20,40]);
});
test('large gift order including Arabic names passes request size limit and caps unsafe quantities',async()=>{
 const {db,req}=setup();db.exec('UPDATE inventory SET stock=100 WHERE demo=1');
 const order=payload(100,100,'a',{recipient:'gift',dedication:'أ'.repeat(80)});
 const r=await req('/api/cart-orders','POST',withProof(order));assert.equal(r.status,201);
 assert.equal(db.prepare('SELECT SUM(quantity) n FROM orders').get().n,200);
 assert.equal((await req('/api/cart-orders','POST',withProof(payload(101,0,'c')))).status,400);
});
test('migration preserves populated order, receipts, reservations, gift lines, preparations, reviews, notifications and triggers',async()=>{
 const {db,req}=setup(true),cookie=await login(req);db.exec('UPDATE inventory SET stock=30 WHERE demo=1');
 const a=await req('/api/cart-orders','POST',withProof(payload(2,3)));assert.equal(a.status,201);
 const owner=a.data.orders.find(o=>o.edition==='collector');
 assert.equal((await req('/api/admin/preparation','POST',{id:owner.id,position:2,ready:true},cookie)).status,200);
 assert.equal((await decision(req,cookie,owner.id,'confirmed')).status,200);
 const tables=['orders','inventory_reservations','payment_receipts','cart_order_items','copy_preparation','transfer_reviews','cart_orders','order_notifications','inventory','settings'];
 const snapshot=()=>Object.fromEntries(tables.map(t=>[t,db.prepare('SELECT * FROM '+t+' ORDER BY 1').all()]));
 const before=snapshot();db.exec('BEGIN');db.exec(migration);db.exec('COMMIT');
 assert.deepEqual(snapshot(),before);assert.equal(db.prepare('PRAGMA foreign_key_check').all().length,0);
 assert.equal((await decision(req,cookie,owner.id,'cancelled')).status,200);assert.deepEqual(inventory(db),[30,30]);
 const big=await req('/api/cart-orders','POST',withProof(payload(20,20,'b')));assert.equal(big.status,201);
 assert.deepEqual(inventory(db),[10,10]);
});

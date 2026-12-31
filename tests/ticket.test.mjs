import test from 'node:test';
import assert from 'node:assert/strict';
import {ticketRows} from '../public/admin/ticket.js';
const base={id:'A',cart_id:'TEST',created_at:'2026-01-01',edition:'classic',quantity:1,total:12000,shipping:3500,status:'new',email:'private',reference:'private',receipt:'private',rib:'private'};
const bank={...base,edition:'collector',total:22000,status:'transfer_submitted'};
function ticket(...items){
 const rows=ticketRows(items,{collector:'collector',classic:'classic'},{new:'new',transfer_submitted:'review'},String);
 assert.ok(!JSON.stringify(rows).includes('private'));
 assert.equal(rows.filter(([key])=>key==='التوصيل').length,1);
 return Object.fromEntries(rows);
}
test('COD ticket only collects undelivered orders',()=>{
 assert.equal(ticket(base)['للتحصيل عند التسليم'],'12000');
 for(const status of ['cancelled','delivered'])assert.equal(ticket({...base,status})['للتحصيل عند التسليم'],'0');
});
test('payment review is distinct from verification on author tickets',()=>{
 assert.equal(ticket(bank)['حالة التحويل'],'review');
 assert.equal(ticket({...bank,status:'confirmed'})['حالة التحويل'],'مؤكد');
});
test('mixed full transfer prints one shipment, gifts and zero due in either order',()=>{
 const a={...base,full_transfer:30500,copies:[{recipient:'gift',dedication:'هدية'}]},b={...bank,total:18500,shipping:0,full_transfer:30500};
 for(const t of [ticket(a,b),ticket(b,a)]){
  assert.equal(t['المجموع'],'30500');assert.equal(t['التوصيل'],'3500');
  assert.equal(t['للتحصيل عند التسليم'],'0');assert.equal(t['هدية · 1'],'هدية');
 }
});
test('historical split receipts retain original amounts',()=>{
 const t=ticket({...base,total:14900},{...bank,total:25500,shipping:0});
 assert.equal(t['للتحصيل عند التسليم'],'14900');assert.equal(t['التحويل'],'25500');
});

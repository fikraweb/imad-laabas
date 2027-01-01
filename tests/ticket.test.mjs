import test from 'node:test';
import assert from 'node:assert/strict';
import {ticketRows} from '../public/admin/ticket.js';
const base={id:'A',cart_id:'TEST',city:'فاس',created_at:'2026-01-01',edition:'classic',quantity:1,total:12000,shipping:3500,status:'new',email:'private',reference:'private',receipt:'private',rib:'private'};
const bank={...base,edition:'collector',total:22000,status:'transfer_submitted'};
function ticket(...items){
 const rows=ticketRows(items,{collector:'collector',classic:'classic'},{new:'new',transfer_submitted:'review'},String);
 assert.ok(!JSON.stringify(rows).includes('private'));
 assert.equal(rows.filter(([key])=>key==='التوصيل').length,1);
 return Object.fromEntries(rows);
}
test('COD ticket only collects undelivered orders',()=>{
 assert.equal(ticket(base)['للتحصيل عند التسليم'],'12000');
 assert.equal(ticket({...base,status:'delivered'})['للتحصيل عند التسليم'],'0');
 assert.match(ticket({...base,status:'cancelled'})['للتحصيل عند التسليم'],/ملغى/);
});
test('no shipment before payment verification',()=>{
 assert.match(ticket(bank)['للتحصيل عند التسليم'],/لا تشحن/);
 assert.equal(ticket({...bank,status:'confirmed'})['للتحصيل عند التسليم'],'0');
});
test('express mixed labels contain only delivery details and zero due',()=>{
 const a={...base,full_transfer:30500,status:'confirmed',note:'private'},b={...bank,status:'confirmed',total:18500,shipping:0,full_transfer:30500};
 for(const t of [ticket(a,b),ticket(b,a)]){
  assert.equal(t['للتحصيل عند التسليم'],'0');assert.match(t['المحتوى'],/classic/);assert.match(t['المحتوى'],/collector/);
  assert.ok(!JSON.stringify(t).includes('TEST'));
 }
});
test('historical split collects only unpaid COD',()=>{
 assert.equal(ticket({...base,total:14900},{...bank,status:'confirmed',total:25500,shipping:0})['للتحصيل عند التسليم'],'14900');
});

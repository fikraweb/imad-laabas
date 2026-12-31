// Print an allowlist of saved fields only. Never render payment documents or account data.
export function ticketRows(items,editions,labels,money){
 const first=items[0], rows=[
  ['رقم الطلب',first.cart_id||first.id],
  ['التاريخ',new Intl.DateTimeFormat('ar-MA',{timeZone:'Africa/Casablanca',dateStyle:'short',timeStyle:'short'}).format(new Date(first.created_at))],
  ['الاسم',first.name],['الهاتف',first.phone],['المدينة',first.city],['العنوان',first.address]
 ];
 let shipping=0,total=0,due=0,bank=0;
 for(const o of items){
  total+=o.total;shipping+=o.shipping;
  if(o.edition==='classic'&&!first.full_transfer){
   if(!['delivered','cancelled'].includes(o.status))due+=o.total;
  }else bank+=o.total;
  rows.push([editions[o.edition]+' × '+o.quantity,money(o.total-o.shipping),'line'],['الحالة',labels[o.status]]);
  const copies=o.copies?.length?o.copies:[o];
  copies.forEach((c,i)=>{
   if(c.recipient==='gift'||c.dedication)rows.push([(c.recipient==='gift'?'هدية':'إهداء')+' · '+(i+1),c.dedication||'بدون اسم']);
  });
 }
 rows.push(['التوصيل',money(shipping)],['المجموع',money(total),'grand'],
  ['الدفع',bank?(bank===total?'تحويل بنكي':'تحويل واستلام'):'عند الاستلام']);
 if(bank){
  const o=items.find(x=>x.edition==='collector');
  rows.push(['التحويل',money(bank)],['حالة التحويل',['confirmed','shipped','delivered'].includes(o?.status)?'مؤكد':labels[o?.status]]);
 }
 rows.push(['للتحصيل عند التسليم',money(due),'grand']);
 if(first.note)rows.push(['ملاحظة',first.note]);
 return rows;
}

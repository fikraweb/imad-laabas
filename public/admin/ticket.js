// Print an allowlist of saved fields only. Never render payment documents or account data.
export function ticketRows(items,editions,labels,money){
 const first=items[0];
 const cities=['فاس|Fès','الرباط|Rabat','الدار البيضاء|Casablanca','طنجة|Tanger','مراكش|Marrakech','مكناس|Meknès','أكادير|Agadir','وجدة|Oujda','القنيطرة|Kénitra','تطوان|Tétouan','سلا|Salé','الجديدة|El Jadida','آسفي|Safi'];
 const city=cities.map(c=>c.split('|')).find(pair=>pair.some(c=>c.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase()===first.city.trim().normalize('NFD').replace(/\p{M}/gu,'').toLowerCase()));
 const bank=items.find(o=>o.edition==='collector');
 const pending=bank&&!['confirmed','shipped','delivered'].includes(bank.status);
 const stopped=items.some(o=>o.status==='cancelled');
 const due=items.reduce((sum,o)=>sum+(o.edition==='classic'&&!first.full_transfer&&!['delivered','cancelled'].includes(o.status)?o.total:0),0);
 return [
  ['الوجهة',city?city[0]+' / '+city[1].toUpperCase():first.city,'destination'],
  ['المستلم',first.name,'recipient'],['العنوان',first.address+'، '+first.city,'address'],['الهاتف',first.phone,'phone'],
  ['المحتوى',items.map(o=>editions[o.edition]+' × '+o.quantity).join(' • '),'contents'],
  ['للتحصيل عند التسليم',stopped?'ملغى · لا تشحن':pending?'لا تشحن قبل تأكيد التحويل':money(due),'grand'],
  ['الدفع',stopped?'الطلب ملغى':pending?'التحويل قيد المراجعة':bank?(first.full_transfer||items.length===1?'تحويل بنكي مؤكد':'تحويل واستلام'):'عند الاستلام','payment'],
  ['التوصيل','مشمول في المبلغ الإجمالي','delivery']
 ];
}

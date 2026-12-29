import {configured,gmail} from './gmail.mjs';
import {mailbox} from '../public/mailbox.js';
export const AUTHOR_REPLY_TO='imad.laa.02@gmail.com';
// Set this independent allowlist value only after verifying the sending domain in Resend.
export function enabled(env){
 if(env.PREVIEW_MODE!=='false'||env.ORDER_EMAIL_ENABLED!=='true')return false;
 if(env.ORDER_EMAIL_PROVIDER==='gmail')return configured(env);
 if(env.ORDER_EMAIL_PROVIDER!=='resend')return false;
 const sender=mailbox(env.ORDER_EMAIL_FROM);
 if(!sender||sender!==env.ORDER_EMAIL_FROM)return false;
 const domain=sender.split('@')[1];
 if(domain!==env.ORDER_EMAIL_VERIFIED_DOMAIN||
    /(^|\.)(gmail\.com|googlemail\.com|resend\.dev|workers\.dev|pages\.dev|outlook\.com|hotmail\.com|yahoo\.com|icloud\.com)$/.test(domain))return false;
 return env.PREVIEW_MODE==='false'&&env.ORDER_EMAIL_ENABLED==='true'&&
  typeof env.RESEND_API_KEY==='string'&&/^re_[A-Za-z0-9_-]{12,}$/.test(env.RESEND_API_KEY);
}
const escape=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=v=>String(v/100)+' د.م.';
export function confirmation(_ref,{items,shipping,total,transfer}){
 const brand='الكاتب عماد لعباس';
 const title='تم تأكيد طلبك بنجاح';
 const subject='تأكيد طلبك';
 const thanks='شكرًا لك على ثقتك.';
 const intro=transfer?'تم التحقق من تحويلك البنكي بنجاح، وسيتم تجهيز طلبك للشحن.':'تم تأكيد طلبك، وسنعمل على تجهيزه وإرساله إلى عنوانك.';
 const payment=transfer?'تحويل بنكي مؤكد':'الدفع عند الاستلام';
 const subtotal=total-shipping;
 // New snapshots carry the actual accepted unit prices. Older snapshots may not.
 // Never invent a price for a mixed historical order.
 const exact=items.every(([,n,p])=>Number.isSafeInteger(n)&&n>0&&Number.isSafeInteger(p)&&p>=0)&&
  items.reduce((sum,[,n,p])=>sum+n*p,0)===subtotal;
 const rows=items.map(([edition,n,p])=>[
  (edition==='collector'?'نسخة الكاتب':'النسخة العادية')+' · العدد '+n,
  exact?money(n*p):items.length===1?money(subtotal):''
 ]);
 if(!exact&&items.length>1)rows.push(['مجموع النسخ',money(subtotal)]);
 rows.push(['التوصيل',money(shipping)],['طريقة الدفع',payment]);
 const text=[title,thanks,intro,transfer?'لا يلزمك الدفع عند الاستلام.':'سيتم الدفع عند الاستلام.','','ملخص الطلب',
  ...rows.map(([k,v])=>v?k+': '+v:k),'المجموع: '+money(total),'','نتمنى لك قراءة ممتعة.','','مع خالص التقدير،',brand].join('\r\n');
 const face='font-family:Tahoma,Arial,sans-serif;';
 const cell='padding:10px 0;border-bottom:1px solid #e5e0cf;font-size:15px;line-height:1.6;';
 const html=`<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${subject}</title></head>
<body dir="rtl" style="margin:0;background:#f3f4f0;color:#154d3c;${face}">
<table role="presentation" width="100%" dir="ltr" cellpadding="0" cellspacing="0" bgcolor="#f3f4f0" style="background-color:#f3f4f0;width:100%;direction:ltr"><tr><td align="center" style="text-align:center;padding:18px 8px">
<div dir="ltr" style="max-width:536px;margin:0 auto;direction:ltr">
<table role="presentation" width="100%" dir="rtl" cellpadding="0" cellspacing="0" bgcolor="#fcf9ee" style="width:100%;max-width:536px;margin:0 auto;background-color:#fcf9ee;border:1px solid #e6dfcb;border-radius:18px;${face}">
<tr><td align="center" style="text-align:center;padding:26px 12px 10px">
<table role="presentation" width="42" align="center" cellspacing="0" cellpadding="0" style="width:42px;margin:0 auto"><tr><td align="center" width="42" height="42" bgcolor="#154f3e" style="background-color:#154f3e;text-align:center;width:42px;height:42px;color:#ffffff;font-size:25px;line-height:42px;border-radius:50%;${face}">✓</td></tr></table>
<h1 style="margin:13px 0 0;color:#154f3e;font-size:24px;line-height:1.45;font-weight:bold">${title}</h1>
</td></tr>
<tr><td align="right" style="text-align:right;padding:8px 6% 20px">
<p style="margin:0 0 5px;color:#264b40;font-size:16px;line-height:1.75">${thanks}<br>${intro}</p>
<p style="margin:0 0 15px;color:#154f3e;font-size:15px;font-weight:bold;line-height:1.65">${transfer?'لا يلزمك الدفع عند الاستلام.':'سيتم الدفع عند الاستلام.'}</p>
<table width="100%" dir="rtl" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;table-layout:fixed;${face}">
<tr><th colspan="2" align="right" style="text-align:right;border-bottom:2px solid #d5dccb;padding:0 0 9px;font-size:16px;color:#154f3e">ملخص الطلب</th></tr>
${rows.map(([k,v])=>`<tr><th scope="row" align="right" width="57%" style="text-align:right;${cell}padding-left:8px;font-weight:normal;color:#3b554b">${escape(k)}</th><td align="left" width="43%" style="text-align:left;${cell}padding-right:6px;font-weight:bold;color:#154f3e">${escape(v)}</td></tr>`).join('\n')}
<tr bgcolor="#e4ebdf"><th scope="row" align="right" style="background-color:#e4ebdf;text-align:right;padding:12px 8px;color:#124637;font-size:17px">المجموع</th><td align="left" style="background-color:#e4ebdf;text-align:left;padding:12px 8px;color:#124637;font-size:20px;font-weight:bold">${money(total)}</td></tr>
</table>
<p style="margin:17px 0 0;color:#264b40;font-size:16px;line-height:1.75">نتمنى لك قراءة ممتعة.</p>
<p style="margin:13px 0 0;color:#264b40;font-size:15px;line-height:1.7">مع خالص التقدير،<br><strong style="color:#154f3e">${brand}</strong></p>
</td></tr></table></div></td></tr></table></body></html>`;
 return {subject,text,html};
}
export function enqueue(env,ref,email,items,shipping,total,transfer,legacyKey=null,owner=null){
 const now=Date.now();
 const state=env.PREVIEW_MODE!=='false'?'preview':enabled(env)?(transfer?'waiting':'queued'):'unconfigured';
 const snapshot=JSON.stringify({provider:enabled(env)?env.ORDER_EMAIL_PROVIDER:'none',sender:enabled(env)?env.ORDER_EMAIL_FROM:null,items:items.map(i=>[i.edition,i.quantity,i.price]),shipping,total,transfer:!!transfer});
 return env.DB.prepare('INSERT INTO order_notifications(reference,email,snapshot,legacy_key,payment_owner,kind,state,created,due) VALUES(?,?,?,?,?,?,?,?,?)')
  .bind(ref,email,snapshot,legacyKey,owner,transfer?'verified_transfer':'cod',state,now,now);
}
async function resend(env,row){
 const response=await fetch('https://api.resend.com/emails',{
  method:'POST',redirect:'error',signal:AbortSignal.timeout(9000),
  headers:{Authorization:'Bearer '+env.RESEND_API_KEY,'Content-Type':'application/json','Idempotency-Key':'imad-order/'+row.kind+'/'+row.reference},
  body:JSON.stringify({from:env.ORDER_EMAIL_FROM,reply_to:AUTHOR_REPLY_TO,to:[row.email],...confirmation(row.reference,JSON.parse(row.snapshot))})
 });
 if(response.ok){const id=(await response.json())?.id;return typeof id==='string'&&id.trim()?'accepted':'failed'}
 return response.status===429||response.status>=500?'retry':'failed';
}
async function deliver(env,row){
 if(mailbox(row.email)!==row.email||!/^IMAD-[A-Z0-9-]+$/.test(row.reference))return 'failed';
 if(env.ORDER_EMAIL_PROVIDER==='gmail')return gmail(env,row,AUTHOR_REPLY_TO,confirmation(row.reference,JSON.parse(row.snapshot)));
 return resend(env,row);
}
// A lease handles worker interruption. Stay inside Resend's 24-hour key window.
const windowMs=23*3600000;
// A checkout snapshot is immutable, but its fulfilment eligibility isn't. A
// cancelled COD or cancelled verified transfer must not generate a new email
// when an earlier send was delayed. An in-flight provider request cannot be recalled.
const eligible=`(
 (kind='cod' AND (
  EXISTS(SELECT 1 FROM orders o WHERE o.id=order_notifications.reference AND o.demo=0 AND o.edition='classic' AND o.status!='cancelled')
  OR EXISTS(SELECT 1 FROM cart_order_items i JOIN orders o ON o.id=i.order_id WHERE i.cart_id=order_notifications.reference AND o.demo=0 AND o.edition='classic' AND o.status!='cancelled')
 ))
 OR (kind='verified_transfer' AND EXISTS(SELECT 1 FROM orders o
  WHERE o.id=order_notifications.payment_owner AND o.demo=0 AND o.edition='collector'
  AND o.status IN ('confirmed','shipped','delivered')))
)`;
async function suppressIneligible(env,ref=null){
 // Mark pending notifications as not sent rather than adding a new D1 state.
 const suffix=ref===null?'':' AND reference=?';
 const statement=env.DB.prepare(`UPDATE order_notifications SET state='failed',accepted=NULL
  WHERE state='queued' AND NOT ${eligible}${suffix}`);
 if(ref===null)await statement.run();else await statement.bind(ref).run();
}
export async function dispatch(env,ref,send=deliver,now=Date.now()){
 if(!enabled(env))return;
 await suppressIneligible(env,ref);
 const row=await env.DB.prepare(`UPDATE order_notifications SET state='sending',attempts=attempts+1,due=?
  WHERE reference=? AND (state='queued' OR (state='sending' AND ?='resend'))
  AND ${eligible}
  AND coalesce(json_extract(snapshot,'$.provider'),'resend')=?
  AND coalesce(json_extract(snapshot,'$.sender'),?)=? AND due<=? AND created>? AND attempts<4
  RETURNING reference,kind,email,snapshot,attempts`).bind(now+120000,ref,env.ORDER_EMAIL_PROVIDER,env.ORDER_EMAIL_PROVIDER,env.ORDER_EMAIL_FROM,env.ORDER_EMAIL_FROM,now,now-windowMs).first();
 if(!row)return;
 let result;
 try{result=await send(env,row)}catch{result=env.ORDER_EMAIL_PROVIDER==='gmail'?'failed':'retry'}
 const ok=result==='accepted';
 const state=ok?'accepted':result==='retry'&&row.attempts<4?'queued':'failed';
 await env.DB.prepare("UPDATE order_notifications SET state=?,due=?,accepted=? WHERE reference=? AND state='sending' AND attempts=?")
  .bind(state,now+60000*5**row.attempts,ok?now:null,ref,row.attempts).run();
}
export async function drain(env,send=deliver,now=Date.now()){
 if(env.PREVIEW_MODE!=='false')return;
 await env.DB.prepare("UPDATE order_notifications SET state='failed' WHERE state IN ('queued','sending') AND due<=? AND (created<=? OR attempts>=4 OR (state='sending' AND json_extract(snapshot,'$.provider')='gmail'))")
  .bind(now,now-windowMs).run();
 if(!enabled(env))return;
 await suppressIneligible(env);
 const {results}=await env.DB.prepare("SELECT reference FROM order_notifications WHERE state IN ('queued','sending') AND due<=? AND coalesce(json_extract(snapshot,'$.provider'),'resend')=? AND coalesce(json_extract(snapshot,'$.sender'),?)=? ORDER BY due LIMIT 12").bind(now,env.ORDER_EMAIL_PROVIDER,env.ORDER_EMAIL_FROM,env.ORDER_EMAIL_FROM).all();
 for(const row of results)await dispatch(env,row.reference,send,now);
}
export function afterCommit(env,ctx,ref){
 if(!ctx?.waitUntil||!enabled(env))return;
 try{ctx.waitUntil(dispatch(env,ref).catch(()=>{}))}catch{/* Scheduled retries own recovery. */}
}

export function afterApproval(env,ctx,owner){
 if(!ctx?.waitUntil||!enabled(env))return;
 try{
  ctx.waitUntil(env.DB.prepare("SELECT reference FROM order_notifications WHERE payment_owner=? AND state='queued'").bind(owner).first()
   .then(row=>row&&dispatch(env,row.reference)).catch(()=>{}));
 }catch{/* The queue survives a failed wakeup. */}
}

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
export function confirmation(ref,{items,shipping,total,transfer}){
 const brand='الكاتب عماد لعباس';
 const book='لا تحتاج طعما للاصطياد في هذه البحيرة';
 const title=transfer?'تم التحقق من التحويل البنكي وتأكيد طلبك':'تم تأكيد طلبك';
 const subject=(transfer?'تأكيد التحويل والطلب':'تأكيد طلب الرواية')+' · '+ref;
 const intro=transfer?'استلمنا المبلغ كاملًا. لا يلزمك دفع أي مبلغ عند الاستلام.':'سنجهّز طلبك، ويمكنك دفع المجموع عند استلامه.';
 const rows=[...items.map(([edition,n])=>[edition==='collector'?'نسخة الكاتب':'النسخة العادية','العدد '+n]),
  ['توصيل الطلب',money(shipping)],['طريقة الدفع',transfer?'تحويل بنكي':'الدفع عند الاستلام']];
 const thanks='شكرًا لاختيارك الرواية، وقراءة ممتعة.';
 const support='لأي سؤال عن طلبك، يمكنك الرد على هذه الرسالة.';
 const text=[brand,book,'',title,intro,'رقم الطلب: '+ref,'',...rows.map(([k,v])=>k+': '+v),
  'المجموع: '+money(total),'',thanks,support].join('\r\n');
 const display="font-family:'Arabic Typesetting','Traditional Arabic','Noto Naskh Arabic','Geeza Pro','Times New Roman',serif;";
 const face='font-family:Tahoma,Arial,sans-serif;';
 const cell='padding:10px 0;border-bottom:1px solid #e4dfd1;font-size:15px;line-height:1.6;';
 const html=`<!doctype html>
<html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escape(subject)}</title></head>
<body dir="rtl" style="margin:0;background:#eef3f0;color:#153b37;${face}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" dir="rtl" bgcolor="#eef3f0"><tr><td align="center" style="padding:18px 8px">
<table role="presentation" width="100%" dir="rtl" cellpadding="0" cellspacing="0" bgcolor="#fffdf6" style="max-width:536px;border:1px solid #d8ded3;${face}">
<tr><td align="center" bgcolor="#d9eff6" style="padding:15px 8px 0;border-top:4px solid #a8d4e4">
<div style="color:#244f66;font-size:15px;font-weight:bold;line-height:1.6">${brand}</div>
<table role="presentation" width="46" cellpadding="0" cellspacing="0" align="center"><tr><td height="7" style="font-size:1px;line-height:7px;border-bottom:1px solid #a37d39">&nbsp;</td></tr></table>
</td></tr>
<tr><td align="center" bgcolor="#d9eff6" style="padding:7px 6px 0;color:#235477;${display}font-size:32px;font-weight:bold;line-height:1.28">
لا تحتاج طعما<br>للاصطياد في هذه<br>البحيرة
</td></tr>
<tr><td bgcolor="#d9eff6" style="padding-top:10px">
<table role="presentation" dir="ltr" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;font-size:1px;line-height:1px">
<tr><td width="13%" bgcolor="#9fbbae" height="7">&nbsp;</td><td width="17%" bgcolor="#c1d6cb"></td><td width="40%" bgcolor="#e0eee5"></td><td width="17%" bgcolor="#c1d6cb"></td><td width="13%" bgcolor="#9fbbae"></td></tr>
<tr><td bgcolor="#406457" height="7">&nbsp;</td><td bgcolor="#729485"></td><td bgcolor="#acc7b7"></td><td bgcolor="#729485"></td><td bgcolor="#406457"></td></tr>
<tr><td colspan="5" bgcolor="#478986" height="4">&nbsp;</td></tr>
</table></td></tr>
<tr><td align="center" bgcolor="#183f39" style="padding:10px 4px;color:#f6e3b6;font-size:14px;line-height:1.55;border-bottom:2px solid #bf9952">
رقم الطلب &nbsp; <strong dir="ltr" style="font: bold 14px Arial,sans-serif;color:#fffdf5;white-space:nowrap">${escape(ref)}</strong></td></tr>
<tr><td align="right" style="padding:17px 6% 10px">
<h1 style="margin:0;color:#163f38;${display}font-size:26px;line-height:1.45">${title}</h1>
<p style="margin:4px 0 8px;color:#415e58;font-size:16px;line-height:1.75">${intro}</p>
<table width="100%" dir="rtl" cellpadding="0" cellspacing="0" style="border-collapse:collapse;${face}">
${rows.map(([k,v])=>`<tr><th scope="row" align="right" style="${cell}font-weight:normal;color:#405953">${escape(k)}</th>
<td align="left" style="${cell}color:#163a35;font-weight:bold">${escape(v)}</td></tr>`).join('\n')}
<tr><th scope="row" align="right" style="padding:13px 0;font-size:18px;color:#113c38">المجموع</th>
<td align="left" style="padding:13px 0;font-size:22px;font-weight:bold;color:#113c38">${money(total)}</td></tr></table>
</td></tr>
<tr><td align="center" bgcolor="#e4efeb" style="padding:17px 12px;color:#284941;font-size:15px;line-height:1.8">
<strong>${thanks}</strong><br>${support}</td></tr></table></td></tr></table></body></html>`;
 return {subject,text,html};
}
export function enqueue(env,ref,email,items,shipping,total,transfer,legacyKey=null,owner=null){
 const now=Date.now();
 const state=env.PREVIEW_MODE!=='false'?'preview':enabled(env)?(transfer?'waiting':'queued'):'unconfigured';
 const snapshot=JSON.stringify({provider:enabled(env)?env.ORDER_EMAIL_PROVIDER:'none',sender:enabled(env)?env.ORDER_EMAIL_FROM:null,items:items.map(i=>[i.edition,i.quantity]),shipping,total,transfer:!!transfer});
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
export async function dispatch(env,ref,send=deliver,now=Date.now()){
 if(!enabled(env))return;
 const row=await env.DB.prepare(`UPDATE order_notifications SET state='sending',attempts=attempts+1,due=?
  WHERE reference=? AND (state='queued' OR (state='sending' AND ?='resend'))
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

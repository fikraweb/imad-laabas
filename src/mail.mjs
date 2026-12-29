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
 const title=transfer?'تم التحقق من التحويل البنكي وتأكيد طلبك':'تم تأكيد طلبك';
 const rows=[['رقم الطلب',ref],...items.map(([edition,n])=>[edition==='collector'?'نسخة الكاتب':'النسخة العادية',n]),
  ['التوصيل للطلب كاملًا',money(shipping)],['المجموع',money(total)],['طريقة الدفع',transfer?'تحويل بنكي':'الدفع عند الاستلام']];
 const brand='الكاتب عماد لعباس';
 const subject=(transfer?'تأكيد الطلب بعد التحقق من التحويل':'تأكيد الطلب')+' · '+ref;
 const text=[brand,title,...rows.map(([label,value])=>label+' — '+value)].join('\n');
 const html=`<!doctype html><html dir="rtl" lang="ar"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
 <body style="margin:0;background:#e7eee9;color:#163c39;font:16px/1.75 Arial,sans-serif">
 <div dir="rtl" style="margin:24px auto;max-width:520px;background:#fffdf6;border:1px solid #d3d8ca">
 <div style="background:#143737;color:#f4d392;padding:20px;text-align:center;font-size:19px">${brand}</div>
 <div style="padding:18px"><h1 style="font-size:22px;line-height:1.65;text-align:center;margin:8px 0 22px">${title}</h1>
 <table dir="rtl" width="100%" cellspacing="0" style="font-size:15px;color:#163c39">${rows.map(([k,v],i)=>`<tr><th align="right" style="padding:10px 0;border-top:1px solid #dedbcf;font-weight:400">${escape(k)}</th><td align="left" dir="${i===0?'ltr':'rtl'}" style="padding:10px 0;border-top:1px solid #dedbcf;overflow-wrap:anywhere;font-weight:bold">${escape(v)}</td></tr>`).join('')}</table></div></div></body></html>`;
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

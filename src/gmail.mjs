// Only gmail.send. The operator must bind the dedicated mailbox at consent.
const scope='https://www.googleapis.com/auth/gmail.send';
export function configured(env){
 const from=env.ORDER_EMAIL_FROM;
 return typeof from==='string'&&/^[a-z0-9]+(?:\.[a-z0-9]+)*@gmail\.com$/.test(from)&&
  from.replaceAll('.','')!=='imadlaa02@gmailcom'&&
  [env.GMAIL_CLIENT_ID,env.GMAIL_CLIENT_SECRET,env.GMAIL_REFRESH_TOKEN].every(v=>typeof v==='string'&&/^\S+$/.test(v))&&
  env.GMAIL_CLIENT_ID.endsWith('.apps.googleusercontent.com');
}
const encode=text=>btoa(String.fromCharCode(...new TextEncoder().encode(text)));
export function rawMessage(from,to,reply,ref,{subject,text,html}){
 const boundary='imad_'+ref;
 const part=(kind,value)=>['--'+boundary,'Content-Type: text/'+kind+'; charset=UTF-8',
  'Content-Transfer-Encoding: base64','',...encode(value.replace(/\r?\n/g,'\r\n')).match(/.{1,76}/g)];
 const word=s=>'=?UTF-8?B?'+encode(s)+'?=';
 const words=subject.match(/.{1,18}/gu).map(word).join('\r\n ');
 const date=new Date().toUTCString().replace('GMT','+0000');
 const mime=['From: '+word('الكاتب عماد لعباس')+'\r\n <'+from+'>','To: '+to,
  'Reply-To: '+reply,'Date: '+date,'Subject: '+words,
  'Message-ID: <'+ref+'@gmail.com>','MIME-Version: 1.0',
  'Content-Type: multipart/alternative; boundary="'+boundary+'"','',
  ...part('plain',text),...part('html',html),'--'+boundary+'--',''].join('\r\n');
 return encode(mime).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
}
export async function gmail(env,row,reply,message){
 let token;
 try{
  const r=await fetch('https://oauth2.googleapis.com/token',{
   method:'POST',redirect:'error',signal:AbortSignal.timeout(9000),
   body:new URLSearchParams({grant_type:'refresh_token',client_id:env.GMAIL_CLIENT_ID,
    client_secret:env.GMAIL_CLIENT_SECRET,refresh_token:env.GMAIL_REFRESH_TOKEN})
  });
  if(!r.ok)return r.status===429||r.status>=500?'retry':'failed';
  const data=await r.json();
  if(data.scope!==scope||data.token_type!=='Bearer'||typeof data.access_token!=='string'||!/^\S+$/.test(data.access_token))return 'failed';
  token=data.access_token;
 }catch{return 'retry'}
 // Gmail has no idempotency key. Only an explicit rejection permits retry.
 try{
  const r=await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send',{
   method:'POST',redirect:'error',signal:AbortSignal.timeout(15000),
   headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
   body:JSON.stringify({raw:rawMessage(env.ORDER_EMAIL_FROM,row.email,reply,row.reference,message)})
  });
  if(r.status===429||r.status===401)return 'retry';
  if(!r.ok)return 'failed';
  const {id}=await r.json();
  return typeof id==='string'&&id.trim()?'accepted':'failed';
 }catch{return 'failed'}
}

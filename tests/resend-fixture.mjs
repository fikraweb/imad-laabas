// Offline fixture generator only. Never reads keys, orders or recipient input.
import {AUTHOR_REPLY_TO,confirmation} from '../src/mail.mjs';
export function stagingPayload(kind){
 if(!['cod','verified'].includes(kind))throw new Error('Unknown staging scenario');
 const transfer=kind==='verified';
 return {
  from:'onboarding@resend.dev',reply_to:AUTHOR_REPLY_TO,
  to:['delivered+imad'+kind+'@resend.dev'],
  ...confirmation('TEST-IMAD-'+kind.toUpperCase(),{
   items:transfer?[['collector',1],['classic',1]]:[['classic',1]],
   transfer,total:transfer?30500:12000,shipping:3500
  })
 };
}

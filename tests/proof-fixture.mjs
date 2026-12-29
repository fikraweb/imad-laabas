import {crc32,deflateSync} from 'node:zlib';
import {randomBytes} from 'node:crypto';
const word=n=>{const b=Buffer.alloc(4);b.writeUInt32BE(n);return b};
function chunk(name,bytes){
 const body=Buffer.concat([Buffer.from(name),bytes]);
 return Buffer.concat([word(bytes.length),body,word(crc32(body))]);
}
export const png=Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),
 chunk('IHDR',Buffer.concat([word(8),word(8),Buffer.from([8,6,0,0,0])])),
 chunk('IDAT',deflateSync(Buffer.alloc(8*33))),chunk('IEND',Buffer.alloc(0))]);
export function withProof(data,bytes=png,mime='image/png'){
 const item=data.items.find(i=>i.edition==='collector');
 if(!item)return data;
 const form=new FormData();
 form.set('order',JSON.stringify({expected_transfer:data.expected_total,...data}));
 form.set('receipt',new Blob([bytes],{type:mime}),'test.png');
 return form;
}
export async function single(req,data){
 if(data.edition==='classic')return req('/api/orders','POST',data);
 const {edition,quantity,recipient='self',dedication=''}=data;
 const body={...data,checkout_key:randomBytes(24).toString('hex'),expected_total:data.expected_total??18500*quantity+3500,
 items:[{edition,quantity,copies:Array(quantity).fill({recipient,dedication})}]};
 const r=await req('/api/cart-orders','POST',withProof(body));
 if(r.status===201)r.data={...r.data.orders[0],token:r.data.token};
 return r;
}
export async function decision(req,cookie,id,status){
 const orders=(await req('/api/admin/orders','GET',undefined,cookie)).data.orders;
 return req('/api/admin/status','POST',{id,status,verified_amount:(orders.find(o=>o.id===id)?.full_transfer??orders.find(o=>o.id===id)?.total),receipt_version:orders.find(o=>o.id===id)?.receipt_version},cookie);
}

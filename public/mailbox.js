// A single validated mailbox. No display names, recipient lists or control bytes.
export function mailbox(value){
 if(typeof value!=='string'||value.length>260||/[^ -~]/.test(value))return null;
 const v=value.trim(),[local,domain,...extra]=v.split('@');
 if(!domain||extra.length||v.length>254||local.length>64||
    !/^[A-Za-z0-9_+%-]+(?:\.[A-Za-z0-9_+%-]+)*$/.test(local)||
    !/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i.test(domain))return null;
 return local+'@'+domain.toLowerCase();
}

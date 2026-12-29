// Strip metadata and encode a single non-animated raster for private storage.
export async function prepareProof(file){
 if(!file||!['image/jpeg','image/png'].includes(file.type)||!file.size||file.size>1000000)
  throw Error('اختر صورة JPG أو PNG لا تتجاوز 1 ميغابايت.');
 const bytes=new Uint8Array(await file.slice(0,8).arrayBuffer());
 const jpeg=bytes[0]===255&&bytes[1]===216&&bytes[2]===255;
 if(file.type==='image/jpeg'?!jpeg:![137,80,78,71,13,10,26,10].every((n,i)=>bytes[i]===n))throw Error('ملف الصورة غير صالح.');
 const bitmap=await createImageBitmap(file).catch(()=>{throw Error('تعذّر فتح الصورة.')});
 try{
  const canvas=document.createElement('canvas');
  for(const limit of [1600,1280,1024,800,640]){
   const scale=Math.min(1,limit/Math.max(bitmap.width,bitmap.height));
   canvas.width=Math.max(1,Math.round(bitmap.width*scale));
   canvas.height=Math.max(1,Math.round(bitmap.height*scale));
   const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);
   ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
   const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
   if(blob&&blob.size<=1000000)return new File([blob],'proof.png',{type:'image/png'});
  }
  throw Error('تعذّر ضغط الصورة. جرّب لقطة شاشة أصغر.');
 }finally{bitmap.close()}
}
export async function sampleReceipt(amount){
 const canvas=document.createElement('canvas');canvas.width=600;canvas.height=260;
 const ctx=canvas.getContext('2d');ctx.fillStyle='#f5f0dc';ctx.fillRect(0,0,600,260);
 ctx.fillStyle='#173c36';ctx.textAlign='center';ctx.font='bold 32px sans-serif';
 ctx.fillText('نموذج تجريبي فقط',300,68);ctx.fillText(amount,300,136);
 ctx.font='24px sans-serif';ctx.fillText('لم يتم تحويل أي مبلغ',300,205);
 return new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
}

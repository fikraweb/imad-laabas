// The original stays on this device. Only a static, metadata-free PNG leaves it.
export const MAX_SOURCE_BYTES=10*1024*1024;
const MAX_STORED_BYTES=1000000;
const unreadable='تعذر قراءة الصورة. اختر صورة أخرى أو لقطة شاشة واضحة.';
function raster(bytes){
 const starts=(...seq)=>seq.every((v,i)=>bytes[i]===v);
 const text=String.fromCharCode(...bytes);
 if(starts(255,216,255))return 'image/jpeg';
 if(starts(137,80,78,71,13,10,26,10))return 'image/png';
 if(text.startsWith('RIFF')&&text.slice(8,12)==='WEBP')return 'image/webp';
 if(/^GIF8[79]a/.test(text))return 'image/gif';
 if(text.startsWith('BM'))return 'image/bmp';
 if(text.slice(4,8)==='ftyp'){
  if(/^(avif|avis)/.test(text.slice(8)))return 'image/avif';
  if(/^(heic|heix|hevc|hevx|mif1|msf1)/.test(text.slice(8)))return 'image/heic';
 }
}
export async function prepareProof(file){
 if(!file?.size)throw Error(unreadable);
 if(file.size>MAX_SOURCE_BYTES)throw Error('اختر صورة لا يتجاوز حجمها 10 ميغابايت.');
 let bitmap;
 try{
  const type=raster(new Uint8Array(await file.slice(0,32).arrayBuffer()));
  if(!type||/svg|html/i.test(file.type))throw Error();
  const source=file.slice(0,file.size,type);
  try{bitmap=await createImageBitmap(source)}
  catch{
   const url=URL.createObjectURL(source);
   try{bitmap=new Image();bitmap.src=url;await bitmap.decode()}
   finally{URL.revokeObjectURL(url)}
  }
  const canvas=document.createElement('canvas');
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  const width=bitmap.naturalWidth||bitmap.width,height=bitmap.naturalHeight||bitmap.height;
  if(!width||!height||width*height>64000000)throw Error();
  for(const limit of [1600,1400,1200,1024,860,700,560,480]){
   const scale=Math.min(1,limit/Math.max(width,height));
   canvas.width=Math.max(1,Math.round(width*scale));
   canvas.height=Math.max(1,Math.round(height*scale));
   ctx.imageSmoothingQuality='high';
   ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);
   ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
   if(limit<1600){
    // Reduce photographic noise before sacrificing more text resolution.
    const pixels=ctx.getImageData(0,0,canvas.width,canvas.height);
    const mask=limit>=1200?248:240;
    for(let i=0;i<pixels.data.length;i+=4){
     for(let j=i;j<i+3;j++)pixels.data[j]=(pixels.data[j]&mask)|(pixels.data[j]>127?255-mask:0);
    }
    ctx.putImageData(pixels,0,0);
   }
   const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
   if(blob?.size&&blob.size<=MAX_STORED_BYTES)return new File([blob],'proof.png',{type:'image/png'});
  }
  throw Error();
 }catch{throw Error(unreadable)}
 finally{bitmap?.close?.()}
}
export async function sampleReceipt(amount){
 const canvas=document.createElement('canvas');canvas.width=600;canvas.height=260;
 const ctx=canvas.getContext('2d');ctx.fillStyle='#f5f0dc';ctx.fillRect(0,0,600,260);
 ctx.fillStyle='#173c36';ctx.textAlign='center';ctx.font='bold 32px sans-serif';
 ctx.fillText('نموذج تجريبي فقط',300,68);ctx.fillText(amount,300,136);
 ctx.font='24px sans-serif';ctx.fillText('لم يتم تحويل أي مبلغ',300,205);
 return new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
}

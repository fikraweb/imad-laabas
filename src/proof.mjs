// Only accept bounded, non-interlaced, 8-bit canvas PNGs. Verify the compressed
// raster and every chunk, not the filename or a signature alone.
const crcTable=Uint32Array.from({length:256},(_,n)=>{
 for(let i=0;i<8;i++)n=n&1?0xedb88320^(n>>>1):n>>>1;
 return n;
});
function crc(bytes){
 let n=0xffffffff;
 for(const b of bytes)n=crcTable[(n^b)&255]^(n>>>8);
 return (n^0xffffffff)>>>0;
}
export async function validPNG(buffer){
 const bytes=new Uint8Array(buffer),view=new DataView(buffer);
 if(![137,80,78,71,13,10,26,10].every((v,i)=>bytes[i]===v))return false;
 let stride=0,height=0,end=false;
 const chunks=[];
 for(let p=8;p+12<=bytes.length;){
  const n=view.getUint32(p),q=p+8+n;
  if(q+4>bytes.length||crc(bytes.subarray(p+4,q))!==view.getUint32(q))return false;
  const type=String.fromCharCode(...bytes.subarray(p+4,p+8));
  const block=bytes.subarray(p+8,q);
  if(p===8){
   if(type!=='IHDR'||n!==13||block[8]!==8||![2,6].includes(block[9])||block[10]||block[11]||block[12])return false;
   const w=view.getUint32(p+8);height=view.getUint32(p+12);
   if(!w||!height||w>1600||height>1600)return false;
   stride=1+w*(block[9]===6?4:3);
  }else if(type==='IDAT'&&chunks.length<512)chunks.push(block);
  else if(type==='IEND'){end=n===0&&q+4===bytes.length;break}
  else if(!['sRGB','gAMA','cHRM','pHYs'].includes(type)||n>32)return false;
  p=q+4;
 }
 if(!end||!chunks.length)return false;
 const reader=new Blob(chunks).stream().pipeThrough(new DecompressionStream('deflate')).getReader();
 let size=0;
 try{
  while(true){
   const {done,value}=await reader.read();
   if(done)return size===stride*height;
   if(size+value.length>stride*height)return false;
   for(let i=(stride-size%stride)%stride;i<value.length;i+=stride)if(value[i]>4)return false;
   size+=value.length;
  }
 }catch{return false}finally{await reader.cancel().catch(()=>{})}
}

// The published markup remains the fallback, including the synopsis text.
export const fields={
 author:['اسم الكاتب','.author-copy h3',50],
 bio:['نبذة الكاتب','.author-copy p',950,'p'],
 statement:['العبارة الافتتاحية','.hero-statement',120],
 synopsis:['ملخص الرواية','.synopsis-text p',2200,'p'],
 description:['وصف النسختين','#editions .section-title p',100],
 collector:['عنوان نسخة الكاتب','#collector-title',32],
 collectorBenefits:['مزايا نسخة الكاتب','.collector .edition-benefits li',650,'li'],
 classic:['عنوان النسخة العادية','#classic-title',32],
 classicBenefits:['مزايا النسخة العادية','.classic .edition-benefits li',480,'li'],
 email:['البريد الإلكتروني','#contact a[href^="mailto:"]',120,'email'],
 instagram:['رابط حساب إنستغرام','#contact a[href^="https://www.instagram.com"]',240,'url']
}
export function defaults(doc){
 const data={}
 for(const [key,[,selector,,type]] of Object.entries(fields)){
  const nodes=[...doc.querySelectorAll(selector)]
  data[key]=type==='email'?nodes[0].href.slice(7):type==='url'?nodes[0].href:nodes.map(n=>n.textContent.trim()).join('\n')
 }
 return data
}
const original=location.pathname==='/'||location.pathname==='/index.html'?defaults(document):null
export function applyContent(content,names){
 if(!original)return
 for(const [key,[,selector,,type]] of Object.entries(fields)){
  let value=content[key]??original[key]
  if(key==='synopsis')value=value.replace(/[\u064b-\u0652\u0670]/g,'')
  if(key==='collectorBenefits'&&!value.split('\n').some(line=>line.trim()==='التوصيل إلى عنوانك'))value+='\nالتوصيل إلى عنوانك'
  const nodes=[...document.querySelectorAll(selector)]
  if(key==='classic'||key==='collector')names[key]=value
  if(type==='email'||type==='url'){
   for(const link of nodes)link.href=type==='email'?'mailto:'+value:value
  }else if(type){
   if(key==='synopsis')document.querySelector('#story').classList.toggle('edited',value!==original[key])
   if(nodes.map(n=>n.textContent.trim()).join('\n')===value)continue
   const container=nodes[0].parentElement
   nodes.forEach(n=>n.remove())
   for(const line of value.split('\n')){
    const node=document.createElement(type)
    node.textContent=line
    container.append(node)
   }
  }else nodes[0].textContent=value
 }
 for(const node of document.querySelectorAll('.byline,.nav-kicker,.signature h2'))node.textContent='الكاتب '+(content.author??original.author)
}

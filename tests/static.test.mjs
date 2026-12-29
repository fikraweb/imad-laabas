import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const read=name=>readFile(new URL('../public/'+name,import.meta.url),'utf8');
const base='https://imad-laabas.fikraweb00.workers.dev/';
test('static asset CSP preserves JSON-LD and protects document framing',async()=>{
 const [html,headers,admin]=await Promise.all([read('index.html'),read('_headers'),read('admin/index.html')]);
 const jsonld=html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1];
 const hash=createHash('sha256').update(jsonld).digest('base64');
 assert(headers.includes(`'sha256-${hash}'`));
 assert.match(headers,/script-src 'self' 'sha256-/);
 assert.match(headers,/frame-ancestors 'none'/);
 assert.match(headers,/X-Content-Type-Options: nosniff/);
 assert.match(headers,/\/admin\/\*\r?\n\s+X-Robots-Tag: noindex, nofollow, noarchive\r?\n\s+Cache-Control: no-store/);
 assert.match(admin,/<meta name="robots" content="noindex,nofollow">/);
});
test('canonical and sitemap identify only the public novel page',async()=>{
 const [html,robots,sitemap]=await Promise.all([read('index.html'),read('robots.txt'),read('sitemap.xml')]);
 assert(html.includes(`<link rel="canonical" href="${base}">`));
 assert(robots.includes('Disallow: /admin/'));
 assert(robots.includes('Disallow: /api/'));
 assert(robots.includes(`Sitemap: ${base}sitemap.xml`));
 assert.deepEqual([...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m=>m[1]),[base]);
});

test('edition cards display delivered single-copy prices without changing book unit pricing',async()=>{
 const [html,admin,app]=await Promise.all([read('index.html'),read('admin/index.html'),read('app.js')]);
 const {deliveredEditionPrice}=await import('../public/pricing.js');
 assert.equal(deliveredEditionPrice(8500,3500),12000);
 assert.equal(deliveredEditionPrice(18500,3500),22000);
 assert.equal(deliveredEditionPrice(10000,2000),12000);
 assert.equal(deliveredEditionPrice(8500,0),8500);
 for(const [price,shipping] of [[null,3500],[8500,null],[0,3500],[8500,-1],[8500,'3500'],[NaN,3500]])assert.equal(deliveredEditionPrice(price,shipping),null);
 assert.match(html,/data-price="collector">220 درهم/);
 assert.match(html,/data-price="classic">120 درهم/);
 assert.equal([...html.matchAll(/data-price-included=/g)].length,2);
 assert.match(html,/السعر المعروض لنسخة واحدة/);
 assert.match(html,/رسوم التوصيل تُحتسب مرة واحدة فقط لكل طلب/);
 assert.match(app,/deliveredEditionPrice\(priceFor\(x\.dataset\.price\),cfg\.shipping\)/);
 assert.match(admin,/ثمن النسخة العادية دون التوصيل/);
});

test('order confirmations omit customer lookup and distinguish receipt from settlement',async()=>{
 const [html,app,cart]=await Promise.all(['index.html','app.js','cart.js'].map(read));
 assert.doesNotMatch(html+app+cart,/data-track|track-dialog|track-form|makeTrackURL|openTrack|orders\/track|تتبع الطلب|تتبّع الطلب/);
 assert.match(cart,/تم تأكيد طلبك/);
 assert.match(cart,/تم استلام طلبك وإثبات التحويل، سنراجعه قبل الشحن/);
 assert.doesNotMatch(cart,/result\.token/);
});

test('public checkout collects essential delivery data without optional notes',async()=>{
 const [html,app,cart]=await Promise.all(['index.html','app.js','cart.js'].map(read));
 assert.doesNotMatch(html,/name="note"|id="order-note"|id="review-note-row"/);
 assert.doesNotMatch(app+cart,/form\.elements\.note|orderForm\.elements\.note|\$\('#order-note'\)|\$\('#review-note-row'\)/);
 assert.match(cart,/const contactFields=\['name','phone','city','email','address'\]/);
 for(const field of ['name','phone','city','address'])assert.match(html,new RegExp('name="'+field+'"[^>]*required'));
});

test('proof source ceiling, unreadable files and active formats',async()=>{
 const {prepareProof,MAX_SOURCE_BYTES}=await import('../public/proof.js');
 assert.equal(MAX_SOURCE_BYTES,10485760);
 await assert.rejects(prepareProof({size:10485761}),/10/);
 await assert.rejects(prepareProof({size:10485760,slice(){throw Error('private path')}}),/تعذر قراءة الصورة/);
 for(const type of ['image/svg+xml','text/html','image/jpeg']){
  await assert.rejects(prepareProof(new Blob(['<svg/>'],{type})),/تعذر قراءة الصورة/);
 }
});
test('author contact, seven volumes and unvocalized synopsis',async()=>{
 const html=await read('index.html');
 assert.equal(html.match(/التوصيل إلى عنوانك/g).length,2);
 assert.equal(html.match(/href="mailto:/g).length,1);
 assert.match(html,/href="https:\/\/www.instagram.com\/imadlaabas\/"/);
 const shelf=html.split('<ol class="volumes"')[1].split('</ol>')[0];
 assert.equal(shelf.match(/<li>/g).length,7);
 assert.equal(shelf.match(/<img/g).length,1);
 assert.doesNotMatch(shelf,/<a |<button/);
 assert.doesNotMatch(html.split('class="synopsis-text">')[1].split('</div>')[0],/[\u064b-\u0652\u0670]/);
});

test('single contact group follows the footer help link',async()=>{
 const html=await read('index.html');
 assert.equal(html.match(/id="contact"/g).length,1);
 assert.match(html.split('<footer')[1],/<a href="#contact">تواصل مع الكاتب<\/a>\s*<div class="contact" id="contact"/);
});

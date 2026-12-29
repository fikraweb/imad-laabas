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
 assert.match(cart,/const contactFields=\['name','phone','city','address'\]/);
 for(const field of ['name','phone','city','address'])assert.match(html,new RegExp('name="'+field+'"[^>]*required'));
});

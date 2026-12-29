# The Author Imad Laabas — الكاتب عماد لعباس

واجهة عربية RTL لرواية «لا تحتاج طُعمًا للاصطياد في هذه البحيرة». نسختان من الرواية، العادية بالدفع عند الاستلام والخاصة بالتحويل البنكي قبل الشحن.

## تشغيل المعاينة على الكمبيوتر
يتطلب Node.js 22.13 أو أحدث (Node 24 موصى به). لا توجد حاجة إلى تثبيت حزم لتشغيل المعاينة.

```bash
npm run dev
```

افتح http://127.0.0.1:8787. فضاء الإدارة: http://127.0.0.1:8787/admin/
تظهر كلمة مرور تجريبية مؤقتة في الطرفية، أو عيّن متغير البيئة ADMIN_PASSWORD بكلمة خاصة لا تقل عن 12 حرفًا. لا تستخدم كلمة المرور التجريبية للإنتاج. البيانات في .local/preview.sqlite غير منشورة. المعاينة تستعمل أثمنة افتراضية مميزة بوضوح، ولا ترسل رسائل أو تأخذ مدفوعات.

```bash
npm test
```

## إعداد ونشر Cloudflare
1. GitHub repository: fikraweb/imad-laabas (main). احتفظ بالموقع في وضع المعاينة أولًا.
2. أنشئ قاعدة D1 باسم imad-laabas-orders، ثم أضف ربط DB في wrangler.jsonc بالمعرف الفعلي.
   ```json
   "d1_databases": [{"binding":"DB","database_name":"imad-laabas-orders","database_id":"<ACTUAL_ID>"}]
   ```
3. نفّذ schema.sql على قاعدة D1 بواسطة Wrangler: `npx wrangler d1 execute imad-laabas-orders --remote --file=schema.sql`. راجع إعدادات الربط واسم المشروع قبل التنفيذ.
4. عيّن ADMIN_PASSWORD كـ Secret في Cloudflare (ليس في الكود أو إعدادات GitHub العامة). PREVIEW_MODE=false في الإنتاج.
5. اربط المستودع باستعمال Cloudflare Workers Builds أو نفّذ `npx wrangler deploy` في بيئة مصرح لها. لا يتم النشر تلقائيًا من هذا المستودع حتى يتم ربطه عمدًا.
6. افتح /admin/ وأدخل ثمن النسختين، واسم البنك والمستفيد وRIB. لا تفعل الطلبات الحقيقية قبل تأكيد هذه القيم والحقوق والخصوصية وسياسة التوصيل والاسترجاع.
7. اختبر الطلب العادي، التحويل لنسخة الكاتب، تأكيد الإدارة ثم الشحن. التحقق من التحويل يدوي، وليس تحصيلًا بنكيًا آليًا. لا تستخدم بيانات زبون حقيقية في اختبار.

## التصميم
تستند الهوية إلى الغلاف الذي اختاره المالك: البحيرة المرسومة بالماء، الأخضر المزرق، والختم الذهبي. استعمال Noto Naskh Arabic وNoto Sans Arabic محليًا. تطبيق مبادئ Frontend Design وUI/UX Pro Max، وحركة دخول واحدة من مبادئ Emil Kowalski، مع دعم reduced motion، وتصميم RTL على الهاتف. الأصول المستخدمة مشتقة من صور وملفات الغلاف التي وفرها المالك. لا يتم تضمين مستندات المصدر الأصلية في المستودع.

## V3 — التجربة الأدبية وإدارة المخزون

- الغلاف الأمامي والخلفي هما النسختان الأصليتان المرسلتان في PDF، محولتان إلى WebP. الختم الذهبي المصوّر عنصر بصري خاص بالنسخة الموقعة. لا تُنشر ملفات PDF الأصلية.
- كتاب قابل للقلب والتكبير، ومشهد متدرّج مع التمرير مستوحى من ملخص الرواية، ودعم تقليل الحركة.
- يختار العميل نسخة الكاتب ويرفق صورة لإثبات التحويل بحجم أقصى 10 MiB (10485760 بايت). يجهز المتصفح صورة PNG ثابتة لا تتجاوز 1000000 بايت قبل إرسالها لتوافق حد التخزين الحالي. تقبل واجهة الخادم الصورة المجهزة فقط وتتحقق من بنيتها وحجمها. الإثبات خاص بالإدارة ولا يظهر عبر رابط عام.
- المخزون محدد اختياريًا لكل نسخة. يخصم تلقائيًا عند الطلب، ويرجع إذا أُلغي الطلب قبل الشحن. الكميات القديمة غير المحجوزة لا تُعاد عند الإلغاء.
- لا تغيّر أسعار المتجر والمعلومات البنكية عند التحديث. في الإدارة، اترك المخزون فارغًا إذا لم يتم تحديد الكمية، أو أدخل العدد الفعلي. لا تؤكد التحويل حتى يتحقق الكاتب من المبلغ فعليًا في حسابه.

لقاعدة بيانات قائمة، قبل نشر V3 شغّل **فقط** ملف `migrations/001-v3-commerce.sql` على D1. هذه ترقية إضافية آمنة عند التكرار، ولا تحذف طلبات أو تغيّر الإعدادات الموجودة. للمعاينة المحلية، `npm run dev` يطبق `schema.sql` تلقائيًا.

```bash
npx wrangler d1 execute imad-laabas-orders --remote --file=migrations/001-v3-commerce.sql
npm test
```

## V4 — واجهة الرواية المختصرة

- العنوان في الصفحة الرئيسية هو الأشكال المتجهية للحروف الأصلية في غلاف PDF الذي قدّمه المالك، بلون فاتح يناسب الخلفية. بقيت النسختان الحقيقيتان للغلاف بلا تغيير، دون نشر PDF أو ملفات الخطوط المضمّنة فيه.
- الكتاب يُقلب بالسحب الأفقي أو النقر؛ يمكن استخدام Enter أو مفاتيح الأسهم، وتُحترم إعدادات تقليل الحركة. القائمة على اليمين والعلامة الإنجليزية `the author imad laabas` على اليسار.
- تعرض النسختان 85 و185 درهمًا قبل التوصيل كأثمنة مبدئية في حال لم تُحفظ الأثمنة بعد. يمكن اعتمادها أو تعديلها في الإدارة. لا تتغير بيانات D1 القديمة ولا يُفعّل الطلبات تلقائيًا؛ يجب حفظ الأثمنة ومعلومات التحويل والتحقق من شروط التفعيل.
- لوحة الإدارة تعرض إجمالي الطلبات في قاعدة البيانات، الطلبات التي تحتاج متابعة، التحويلات، قيمة الطلبات المسلّمة والمخزون. تبقى قائمة أحدث 500 طلب قابلة للبحث والتصفية؛ الإثباتات خاصة بالإدارة.
- مراجعة V4: 11 اختبارًا آليًا للخادم؛ اختبار واجهة Chromium بعرض 1440 و390 و320، السحب بالماوس واللمس، لوحة المفاتيح وتقليل الحركة، تغيير النسخة والكمية، طلب تجريبي فقط، تسجيل دخول الإدارة، القوائم وحفظ الإعدادات. أُصلح انقطاع حركة الكتاب عند المقاطعة، وأزيلت الأقسام المتكررة وزري الغلاف. لا تحتاج V4 إلى ترقية قاعدة البيانات الجديدة فوق V3.

رسوم التوصيل 35 درهمًا مرة واحدة لكل طلب. إذا ضم الطلب نسخة الكاتب، يُحوّل المبلغ كاملًا مع التوصيل قبل الشحن. الدفع عند الاستلام للطلبات العادية فقط. تبقى مبالغ الطلبات السابقة كما سُجلت.

V10.1 — Fresh databases use schema.sql. Existing V10 databases require migrations/002-order-recipient.sql exactly once before the updated Worker. Both new fields are nullable for historical orders. Never run this migration during private review.


## V10.9 — سلة مختلطة (mixed cart)

- One delivery form and a single order reference; each chosen edition is represented by one existing order row for per-edition stock reservations and receipt tracking.
- Collector payment: bank transfer before shipment. Classic-only orders use COD. A collector copy makes the full order payable by transfer including 35 MAD shipping once.
- Each copy can be a gift with optional dedication. Only admin can see the per-copy list; no customer status lookup is available. Browser storage keeps quantities only.
- Group creation uses a transactional D1 batch, server-calculated prices, inventory guard triggers, and a cryptographically random client checkout key used for safe retries. No production order activation or banking data changes.
- Before activating real grouped checkout, apply the idempotent **003-mixed-cart.sql** migration to the existing D1 database using an authorized account. Never reset the production database or rerun destructive schema changes. The new cart_ready catalog flag reports schema availability; legacy single-edition API, catalog and administration remain usable before migration, and public demo remains browser-only.
- Migration verification: SELECT name FROM sqlite_master WHERE type IN ('table','index') AND name IN ('cart_orders','cart_order_items','cart_items_group') ORDER BY name; (three rows expected); and GET /api/catalog should return cart_ready: true while keeping canOrder: false until seller approves activation.
- Validate locally with npm test; tests use in-memory SQLite only.

## V10.13 — إدارة المحتوى والتوصيل والإهداء

- The cards show single-copy delivered prices. Checkout charges delivery once per order.
- The authenticated dashboard can edit edition prices, stock, delivery fee and public editorial content/contact/benefits; individual copy preparation is recorded privately. Text is validated server-side and rendered as text, not HTML. Default artwork and printed synopsis remain unchanged unless an administrator explicitly edits the synopsis text.
- Existing production databases require additive, repeatable migrations `003-mixed-cart.sql` (if not already present) and `004-site-dashboard.sql`. Apply them in order in the authorized existing D1 database; never reset the database or rewrite historical orders. The new content and preparation features report unavailable until 004 is applied; public defaults and the previous administrative features remain compatible. The `cart_ready` flag still requires 003. Do not turn on sales until the seller verifies payment configuration and expressly approves activation.
- Per-copy choices are «لي» / «هدية», with the optional name shown only for gifts. Browser Back closes the checkout and restores the original scroll position and focus; internal navigation remains separate. Checkout operates in demo until production is configured.

## V10.14 — public navigation and technical audit

- Eight viewport sizes from 320 × 568 to 1440 × 900 (including tablet and landscape) passed live navigation, menu, book flip, scrolling, edition cards, gift selection, demo order and Back/focus checks. No real orders were submitted.
- Add canonical/OG page URL, a single-page sitemap, robots exclusions for administration/API, and Cloudflare Workers static `_headers` with CSP, clickjacking and MIME protections. The schema.org inline JSON-LD is explicitly allowed by its content hash; edit both when changing that script. The existing authenticated API and no-store responses remain unchanged.

## V10.15 — بطاقات النسختين والسعر الشامل

- The cards advertise the delivered single-copy amounts (120 MAD classic and 220 MAD collector under the existing 85/185 + 35 MAD defaults) based on the live catalog, never by changing a stored unit price. Unknown price/delivery configuration suppresses the inclusive-price note. The note clearly identifies one copy; checkout still charges shipping once per order, with the existing mixed-payment allocation.
- The author's edition receives a champagne-gold surface, foil-style border and matching accessible CTA. The standard edition retains the soft forest-green palette. The two facing cards, actual covers and fulfillment workflow are preserved. The administration still edits book prices excluding delivery.
- No production orders, bank details, historical totals, or database schema were changed.

## V10.16 — مراجعة التحويل
- التجربة العامة تستخدم بيانات وصورة اصطناعيتين فقط ولا تنشئ طلبًا. للاختبار المحلي استعمل قاعدة معزولة ووضع المعاينة وصورة اختبار فقط.
- تؤخذ الرسوم مرة واحدة، مع التحويل الكامل إن وجدت نسخة الكاتب. يطابق الخادم المجموع ومبلغ التحويل وإعدادات البنك قبل الحفظ.
- يرسل متصفح العميل الطلب المحتوي على نسخة الكاتب مع الصورة في طلب واحد إلى /api/cart-orders. تُحوّل الصورة إلى PNG بحد 1,000,000 بايت. تحفظ في payment_receipts ولا تتاح قراءتها إلا للإدارة. عند طلب صورة جديدة، يتواصل المسؤول مع العميل ويرفع الصورة البديلة من لوحة الإدارة.
- اعتماد التحويل يتطلب التحقق من الحساب البنكي يدويًا. الرفض يلغي طلب نسخة الكاتب، وطلب صورة جديدة يبقيه معلقًا. يحتفظ السجل بوقت القرار والمبلغ وإصدار الصورة، ولا يحفظ نسخًا من الصور المستبدلة.
- قبل النشر، تحقق من نقطة استعادة قاعدة imad-laabas-orders ومن الجداول السابقة، ثم طبّق migrations/005-transfer-review.sql مرة واحدة وتحقق من transfer_reviews وrecord_transfer_review في sqlite_master. اختبر بيئة Worker معزولة قبل ترقية الفرع. أبقِ الطلبات معطّلة حتى اعتماد بيانات الحساب والحصول على موافقة صريحة.


## V10.20 — أداء السلة كاملة

لا يتطلب هذا الإصدار ترحيلًا. للطلبات المختلطة الجديدة فقط، يبدأ request_hash بالبادئة full: ويُسجّل مبلغ التحصيل الكامل في orders.total لنسخة الكاتب وصفر للعادية. يُحسب إجمالي كل سطر للعرض من الثمن المحفوظ والكمية والتوصيل المسجّل عليه. لا تجمع full_transfer المكرّر في سطري الإدارة. يعتمد قرار السلة الكامل على إثبات نسخة الكاتب ومطابقة المبلغ المستلم يدويًا. يتغيّر وضع السطرين في عملية واحدة. الطلبات السابقة بدون البادئة تحتفظ بطريقة دفعها الأصلية. لا تُرجع كود الإدارة القديم بعد إنشاء طلبات جديدة دون التأكد من توافقه مع هذه القاعدة.


## V10.21 — إدارة الطلبات

تعرض صفحة التأكيد رقم الطلب والمبلغ فقط مع حالة الاستلام. لا يوجد استعلام عام عن الطلبات. تعيد مسارات التتبع وإعادة إرسال الإثبات العامة استجابة 410 موحّدة حتى للروابط القديمة. تُحذف الشظية القديمة من عنوان الصفحة محليًا، وتبقى سجلات الطلبات والمراجعات في قاعدة البيانات كما هي.

عند طلب إثبات بديل تواصل مع العميل بشكل خاص. افتح التفاصيل في الإدارة وأرفق الصورة عبر POST /api/admin/receipt باستخدام الجلسة الموثقة من نفس الموقع. يجب التحقق من وصول التحويل فعليًا قبل قبول الطلب. لا يحتاج الإصدار إلى ترحيل.

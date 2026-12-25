# تقرير مطابقة التصميم (11 صفحة) — Olivia

الصور المرجعية: `ui_designs/01..11`. لقطات المقارنة (مرجع | التطبيق): `%TEMP%\drugs\shots\ui11\sbs-NN-*.png`.
التصميم الجديد هو الافتراضي؛ "الكلاسيكي" من `#/help/system` يعيد العرض الأصلي بالكامل.

| الصفحة | تمت المطابقة | المتبقي |
|---|---|---|
| 01 المبيعات | بنر + رسم مقتطع، أزرار، 4 بطاقات KPI مع مخطط مصغّر، فلاتر، جدول وحالات وترقيم | أيقونات الإجراءات نصية، زر "التحقق من التحديثات" غير موجود |
| 02 المشتريات | بنر، أزرار، KPI، جدول الفواتير الحالي بنمط موحد | أعمدة الجدول كما في النظام الأصلي وليست مطابقة تماماً لمرجع الصورة |
| 03 المخزن | بنر، أزرار، KPI | أشرطة التقدم للكمية وعمود الفئة غير مضافة؛ الجدول بتنسيق جديد دون إعادة بناء الأعمدة |
| 04 دليل الأدوية | بنر، أزرار، KPI (21k+) | أعمدة (الاسم العلمي/بدائل متوفرة) تبقى كما في الكتالوج الحالي |
| 05 الموردين | بنر، أزرار، KPI حقيقية | أعمدة الجدول (عدد الفواتير/إجمالي التعاملات) غير مطابقة |
| 06 المراجعين | بنر، أزرار، KPI | أعمدة العمر/الأمراض المزمنة غير مطابقة |
| 07 التقارير | بنر، KPI، مخطط مساحي (مبيعات/صافي/مصروفات) بتبويبات أسبوع/شهر/سنة من بيانات حقيقية | قائمة الفئات اليمنى وبطاقات الأدوية الأكثر مبيعاً بالتنسيق الأصلي |
| 08 الخدمات الذكية | بنر، KPI، 6 بطاقات خدمات بمفاتيح تشغيل | المساعد العائم يبقى كنافذة أصلية (أُخفيت لوحة الدردشة الجانبية في التصميم الجديد) |
| 09 الأنشطة والدعم | بنر، أزرار، KPI، تذاكر (بيانات المستخدم، تبدأ فارغة)، أسئلة شائعة، أرقام الدعم | بطاقة الدردشة المباشرة وأفاتار الدعم غير مضافة |
| 10 الموظفين | بنر، أزرار، KPI | الصور الشخصية (أفاتار) وعمود آخر دخول؛ ما زالت بطاقات الإحصاء الأصلية تظهر أسفل التبويبات |
| 11 سجل العمليات | بنر، أزرار، KPI | عمود IP/الجهاز غير مضاف |

## الأصول
`img/ban-*.png`: رسومات البنر مقتصة محلياً من الصور المرجعية (دون اعتماد على الشبكة). مخططات KPI المصغّرة SVG داخلية (مبيعات/مشتريات آخر 7 أيام).

## إخفاء في التصميم الجديد فقط
الشريط الجانبي الكلاسيكي أصبح صفاً من الشرائح (الوصول إلى الصفحات الفرعية محفوظ)، ولوحة الدردشة الجانبية للخدمات الذكية مخفية. لا حذف لأي بيانات أو وظائف.

## Final cleanup (new style only)
- 03 Inventory: stock progress bar hidden.
- 06 Patients: avatars in table hidden; no chronic-diseases column exists in the list (still in patient profile).
- 09 Support: no live-chat card exists in the new style (defensively hidden).
- 10 Employees: table avatars and duplicate classic stat cards in overview hidden.
- 11 Audit log: no IP column exists in the table.
Classic style, data and financial figures unchanged.

## Dashboard top navbar
- New dashboard: green sidebar removed; all 14 nav items now in a horizontal top bar under the header (wraps on wide screens, scrolls horizontally on narrow), active highlight and routes kept. Assistant is a compact header button; logo stays in header. Content is full width. Classic dashboard unchanged.

## Sidebar removed everywhere
- The sidebar component (UI.side markup in js/core.js, .side rules in css/app.css, polish.css, app2.css, skin2.css) and the dashboard sidebar (js/dash2.js) are gone in both styles. The top navbar is the only primary navigation. Each page's sub-sections (previously the sidebar items and footer buttons) now render as a horizontal sub-navigation strip (.subnav) above the full-width content, so no capability is lost. Verified at 1440px and 390px in new and classic styles: no sidebar, no horizontal overflow, 0 JS errors.


## Unified AppShell (shell.css)
- One header + single-row horizontal RTL nav (fixed 62/50px, smooth scroll fallback, fits at >=1280px) on every page incl. dashboard (dashboard's own dn-top/dn-tnav hidden; code kept).
- Theme tokens --sh-* in css/shell.css; unified container width; inventory clipping/skew fixes.
- POS now has mint banner + KPI strip (sales today, invoices, average, main box) above the untouched cashier/barcode/invoices.

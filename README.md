# وردان رايد

تطبيق نقل داخل القرية (PWA) على Firebase Realtime Database — يعمل على خطة **Spark المجانية** بدون بطاقة.

## التشغيل

```bash
npm install          # أدوات التطوير بس (eslint)
npm run check        # lint + tests
npm run build        # ينتج dist/ ويختم رقم إصدار الكاش
npm run serve        # سيرفر محلي على 8080 (للتطوير)
```

النشر (اختياري، من جهاز فيه Firebase CLI):

```bash
firebase deploy --only database   # قواعد الأمان
firebase deploy --only hosting    # الموقع من dist/
```

## بنية المشروع

```
index.html            هيكل الواجهة (مفيش onclick خالص — كله data-action)
css/app.css           التنسيق الأساسي
css/components.css    مكوّنات (كروت، مودالات، ملصقات الخريطة)
css/wallet.css        المحفظة والتسويات
js/app-main.js        نقطة الدخول الوحيدة
js/firebase-config.js تهيئة Firebase + هوية الراكب المجهولة
js/state.js           الحالة (S) + المسارات + جلسات + توست
js/runtime.js         المراجع الحيّة (R): الخريطة، الماركر، المؤقتات، الاشتراكات
js/utils.js           دوال نقية: esc، فلوس، وقت، حالات
js/finance.js         العمولة (نسبة مئوية + حد أدنى/أقصى)
js/money.js           المديونية (دوال نقية قابلة للاختبار)
js/trips.js           العمليات على الرحلات (transactions)
js/firebase-listeners.js  المستمعات — الطلبات المفتوحة بس
js/rider.js js/driver.js js/trip.js js/chat.js js/rating.js js/profile.js js/admin.js js/wallet.js
js/bindings.js        مستمع واحد مركزي لكل الأزرار
database.rules.json   قواعد أمان Firebase
tests/                اختبارات node --test
```

## قرارات مهمة

- **الرصيد محسوب مش مكتوب.** مديونية السائق = رصيد افتتاحي (يكتبه المشرف) + عمولات الرحلات المنتهية بعد آخر تسوية معتمدة. العميل مش بيكتب أي رصيد.
- **العمولة نسبة مئوية** (`commission_enabled`, `commission_rate`, `commission_min`, `commission_max`) ومقفولة افتراضياً. المفتاح القديم `commission_amount` اتشال.
- **السائق الجديد `isApproved:false`** ولازم موافقة المشرف قبل ما يستلم طلبات.
- **الراكب عنده هوية مجهولة** (`signInAnonymously`) — من غيرها كل قراءة بتترفض.
- **القبول بـ transaction** — طلب واحد مايتقبلش مرتين، ومفيش عمولة مزدوجة.
- **المستمعات بتقرأ الطلبات المفتوحة بس** (`pending`/`bidding`)، والمنتهية بتتقري بحد أقصى.

## حدود الخطة المجانية (Spark)

| حاجة | الوضع |
|---|---|
| Cloud Functions (منع السائق المدين من القبول من السيرفر) | ❌ مش متاح — المنع في التطبيق بس |
| إشعارات والسائق قافل التطبيق | ❌ مش متاح — الإشعارات شغالة والتطبيق مفتوح |
| انتهاء صلاحية الطلب من السيرفر | ❌ مش متاح — بيتم من جهاز الراكب |
| 1 جيجا تخزين / 10 جيجا تحميل شهرياً / 100 اتصال متزامن | ✅ كافي للاستخدام الحالي |

عشان كده النصوص في الواجهة بتقول الحقيقة: الإشعارات "والتطبيق مفتوح"، والأرشفة اليدوية من لوحة المشرف بدل الحذف التلقائي.

## الترقية من النسخة القديمة

1. انشر `database.rules.json`.
2. فعّل **Anonymous** في Firebase Console ← Authentication ← Sign-in method.
3. بيانات موجودة؟ الرحلات القديمة اللي فيها `commission_amount` مش هتتحسب — النظام بيحسب من `acceptedPrice` بالنسبة الحالية. سجّل رصيد افتتاحي لكل سائق من لوحة المشرف لو محتاج ترحيل.
4. أي سائق قديم عنده `isApproved:true` هيفضل شغال زي ما هو.

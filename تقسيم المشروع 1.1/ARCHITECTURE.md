# وردان رايد v28 — دليل البنية المعيارية (ES6 Modules)

## 📁 هيكل الملفات

```
project/
├── index.html
├── sw.js
├── icon-192.png
├── icon-96.png
└── js/
    ├── firebase-config.js    (86  سطر)
    ├── state.js              (262 سطر)
    ├── firebase-listeners.js (104 سطر)
    ├── map-service.js        (649 سطر)
    ├── gps-tracker.js        (149 سطر)
    ├── ui-handlers.js        (1725 سطر)
    └── app-main.js           (146 سطر)
```

---

## 🗺️ خريطة الاعتماديات (Dependency Map)

```
firebase-config.js  ◄── لا يستورد من أحد
       │
       ▼
   state.js         ◄── لا يستورد من أحد (SSOT)
       │
       ├──────────────────────────────┐
       ▼                              ▼
 map-service.js              firebase-listeners.js
  (state فقط)               (firebase-config + state)
       │                              │
       ▼                              │ (callback مُسجَّل — بدون import)
  gps-tracker.js                      │
(firebase-config                      │
 + state                              │
 + map-service)                       │
       │                              │
       └──────────────┬───────────────┘
                      ▼
               ui-handlers.js
     (firebase-config + state + map-service
      + gps-tracker + firebase-listeners)
                      │
                      ▼
               app-main.js
              (كل الوحدات)
```

**✅ لا توجد اعتماديات دائرية (Zero Circular Dependencies)**

---

## 📋 مسؤولية كل ملف

| الملف | المسؤولية |
|---|---|
| `firebase-config.js` | إعدادات Firebase، init، re-export لكل دوال SDK |
| `state.js` | كل المتغيرات العامة (كائن `S`)، الثوابت، session helpers، دوال مستقلة (showToast, statusBadge...) |
| `firebase-listeners.js` | 6 مستمعين `onValue` للطلبات، `fetchDoneRequests`، نمط Callback لتجنب الدائرية |
| `map-service.js` | Leaflet، OSRM، Haversine، الأماكن، الخرائط، حساب الأسعار |
| `gps-tracker.js` | GPS watch للسائق والراكب، إرسال المواقع لـ Firebase |
| `ui-handlers.js` | كل منطق الواجهة: راكب، سائق، دردشة، مصادقة، تقييم، إشعارات، لوحة الأدمن |
| `app-main.js` | DOMContentLoaded، ربط الوحدات، تسجيل الـ callbacks |

---

## 🔑 نمط منع الاعتمادية الدائرية

`firebase-listeners.js` يحتاج أن يُشغِّل `renderDriver()` و`updateStats()` من `ui-handlers.js`،
لكن `ui-handlers.js` يستورد من `firebase-listeners.js`.

**الحل:** نمط Callback Registration:

```js
// firebase-listeners.js
const _onChangeCallbacks = [];
export function registerOnChangeCallback(fn) {
  _onChangeCallbacks.push(fn);
}
function _onRequestsChange() {
  S.requests = [..._reqMap.values()].sort(...);
  _onChangeCallbacks.forEach(fn => fn()); // ← يُشغِّل الدوال بدون import
}
```

```js
// app-main.js — يربط الاثنين بدون أي استيراد دائري
import { registerOnChangeCallback } from './firebase-listeners.js';
import { onRequestsChanged }        from './ui-handlers.js';
registerOnChangeCallback(onRequestsChanged);
```

---

## 📝 كيفية تعديل index.html

### قبل (الطريقة القديمة):
```html
<script src="app.js"></script>
```

### بعد (ES6 Module):
```html
<!-- احذف السطر القديم وضع هذا بدلاً منه قبل </body> مباشرة -->
<script type="module" src="js/app-main.js"></script>
```

**ملاحظات مهمة:**
1. `type="module"` إلزامي — بدونه لن تعمل الـ imports
2. الملف المُستورَد الوحيد هو `app-main.js` — يستورد هو الباقي تلقائياً
3. موديولات ES6 تعمل فقط عبر `https://` أو `localhost` (ليس `file://`)
4. احذف `app.js` القديم من HTML بالكامل

### مثال كامل لنهاية index.html:
```html
    <!-- ... باقي محتوى الصفحة ... -->

    <!-- Leaflet JS (global — يجب أن يكون قبل الموديول) -->
    <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>

    <!-- وردان رايد — نقطة الدخول الوحيدة -->
    <script type="module" src="js/app-main.js"></script>
  </body>
</html>
```

---

## ⚠️ ملاحظات مهمة للنشر

### 1. Firebase Rules — أضف الـ Index:
```json
{
  "rules": {
    "requests": {
      ".indexOn": ["status"]
    }
  }
}
```

### 2. Service Worker (`sw.js`) — يجب أن يكون في جذر المشروع:
```
/sw.js          ✅ صحيح
/js/sw.js       ❌ خطأ (نطاق محدود)
```

### 3. CORS مع OSRM:
استعلامات OSRM تعمل من المتصفح مباشرة. لا تحتاج proxy.

### 4. متغير `L` (Leaflet):
Leaflet يُحمَّل كـ `<script>` عادي فيصبح `L` متغيراً عاماً (global).
الموديولات تصل إليه مباشرة دون import — هذا مقصود.

---

## 🔄 كيفية إضافة ميزة جديدة

**مثال: إضافة دالة جديدة تُستدعى من HTML:**

```js
// في ui-handlers.js
window.myNewFunction = function(id) {
  const req = S.requests.find(r => r.id == id);
  // منطقك هنا
  showToast('تم!');
};
```

**مثال: إضافة متغير حالة جديد:**

```js
// في state.js — أضفه لكائن S
export const S = {
  // ... المتغيرات الحالية ...
  myNewVar: null,  // ← أضفه هنا
};
```

**مثال: استدعاء Firebase من وحدة جديدة:**

```js
import { db, ref, update } from './firebase-config.js';
import { S } from './state.js';

export function myFirebaseAction() {
  update(ref(db, 'somePath'), { key: 'value' });
}
```

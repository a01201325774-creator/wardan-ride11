/* ══════════════════════════════════════════════
   map-service.js — وردان رايد
   خدمة الخريطة: Leaflet، OSRM، أماكن وردان، حساب الأسعار
   ══════════════════════════════════════════════ */

import { S, WARDAN, WARDAN_PLACES, HAVERSINE_ROAD_FACTOR, showToast } from './state.js';
import { R } from './runtime.js';
import { escAttr } from './utils.js';

// ══════════════════════════════════════════
// MAP ICONS — أيقونات Leaflet المخصصة (L = global)
// ══════════════════════════════════════════
export const fromIcon = L.divIcon({
  className:'', iconSize:[28,28], iconAnchor:[14,14],
  html:'<div class="pin-from" style="display:flex;align-items:center;justify-content:center">📍</div>'
});
export const toIcon = L.divIcon({
  className:'', iconSize:[28,28], iconAnchor:[14,14],
  html:'<div class="pin-to" style="display:flex;align-items:center;justify-content:center">🏁</div>'
});
export const driverIcon = L.divIcon({
  className:'', iconSize:[40,40], iconAnchor:[20,20],
  html:'<div class="driver-marker">🛺</div>'
});

// ══════════════════════════════════════════
// HAVERSINE — حساب المسافة الهوائية
// ══════════════════════════════════════════
export function haversine(lat1, lng1, lat2, lng2) {
  const R = 6371, dLat=(lat2-lat1)*Math.PI/180, dLng=(lng2-lng1)*Math.PI/180;
  const a = Math.sin(dLat/2)**2+Math.cos(lat1*Math.PI/180)*Math.cos(lat2*Math.PI/180)*Math.sin(dLng/2)**2;
  return R*2*Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
}
window.haversine = haversine;

// ══════════════════════════════════════════
// EASING
// ══════════════════════════════════════════
export function easeInOut(t) {
  return t < 0.5 ? 2*t*t : -1+(4-2*t)*t;
}

// ══════════════════════════════════════════
// SMOOTH MOVE — تحريك ناعم للماركر
// ══════════════════════════════════════════
export function smoothMoveMarker(marker, newLat, newLng) {
  const steps = 30;
  let step = 0;
  const startLL = marker.getLatLng();
  const timer = setInterval(() => {
    step++;
    const t  = step / steps;
    const et = easeInOut(t);
    marker.setLatLng([
      startLL.lat + (newLat - startLL.lat) * et,
      startLL.lng + (newLng - startLL.lng) * et
    ]);
    if (step >= steps) clearInterval(timer);
  }, 33);
}

export function smoothMoveDriverMarker(newLat, newLng) {
  if (!R.map) return;
  if (!R.driverLeafletMarker) {
    R.driverLeafletMarker = L.marker([newLat, newLng], { icon: driverIcon }).addTo(R.map);
    return;
  }
  if (R.interpolTimer) clearInterval(R.interpolTimer);
  const startLL = R.driverLeafletMarker.getLatLng();
  R.driverTargetLL = { lat: newLat, lng: newLng };
  const steps = 30;
  let step = 0;
  R.interpolTimer = setInterval(() => {
    step++;
    const t   = step / steps;
    const et  = easeInOut(t);
    const lat = startLL.lat + (R.driverTargetLL.lat - startLL.lat) * et;
    const lng = startLL.lng + (R.driverTargetLL.lng - startLL.lng) * et;
    R.driverLeafletMarker.setLatLng([lat, lng]);
    if (step >= steps) { clearInterval(R.interpolTimer); R.interpolTimer = null; }
  }, 33);
}

// ══════════════════════════════════════════
// SETTINGS — حفظ إعدادات السعر
// ══════════════════════════════════════════
export function loadSettings() {
  const s = JSON.parse(localStorage.getItem('wrdnSettings') || '{}');
  if (s.rate) document.getElementById('dRate').value = s.rate;
  if (s.base) document.getElementById('dBase').value = s.base;
}
window.saveSettings = function() {
  localStorage.setItem('wrdnSettings', JSON.stringify({
    rate: parseFloat(document.getElementById('dRate').value) || 10,
    base: parseFloat(document.getElementById('dBase').value) || 5,
  }));
  showToast('✅ تم حفظ الإعدادات');
};
export function getRate() {
  return {
    rate: parseFloat(document.getElementById('dRate').value) || 10,
    base: parseFloat(document.getElementById('dBase').value) || 5,
  };
}

// ══════════════════════════════════════════
// PRICE CALC — حساب السعر
// ══════════════════════════════════════════
export function calcDistPrice() {
  const pb  = document.getElementById('priceBreak');
  const db  = document.getElementById('distBadge');
  const inp = document.getElementById('priceInput');
  const sub = document.getElementById('priceSubTxt');
  if (!S.fromLL || !S.toLL) {
    inp.value=''; inp.placeholder='—'; inp.readOnly=true;
    if (pb) pb.style.display='none';
    if (db) db.style.display='none';
    if (sub) sub.textContent='حدد موقعين لحساب السعر';
    return;
  }
  const r = getRate();
  if (S.osrmDist !== null) {
    const dist  = S.osrmDist;
    const total = Math.round(r.base + dist * r.rate);
    inp.value = total; inp.readOnly = false;
    if (sub) sub.textContent = '💡 تقدر تعدّل العرض — السواق هيشوفه ويرد عليك';
    if (pb)  { pb.textContent = `${r.base} جنيه ثابتة + (${dist} كم × ${r.rate} جنيه/كم) (مسار OSRM الحقيقي)`; pb.style.display = 'block'; }
    if (db)  { db.textContent = `📏 المسافة: ${dist} كيلومتر`; db.style.display = 'inline-block'; }
  } else {
    const rawDist = Math.round(haversine(S.fromLL.lat,S.fromLL.lng,S.toLL.lat,S.toLL.lng)*10)/10;
    const adjDist = Math.round(rawDist * HAVERSINE_ROAD_FACTOR * 10) / 10;
    const total   = Math.round(r.base + adjDist * r.rate);
    inp.value = total; inp.readOnly = false;
    if (sub) sub.textContent = '⚠️ تقدير تقريبي (خط هوائي × 1.5) — تقدر تعدّل العرض';
    if (pb)  { pb.textContent = `${r.base} جنيه ثابتة + (${rawDist} كم هوائي × ${HAVERSINE_ROAD_FACTOR} × ${r.rate} جنيه/كم)`; pb.style.display = 'block'; }
    if (db)  { db.textContent = `📏 المسافة المقدّرة: ${adjDist} كيلومتر`; db.style.display = 'inline-block'; }
  }
}
window.calcDistPrice = calcDistPrice;

// ══════════════════════════════════════════
// MAP INIT — تهيئة خريطة Leaflet الرئيسية
// ══════════════════════════════════════════
export function initMap() {
  if (R.map) return;
  R.map = L.map('leafletMap', {
    center: [WARDAN.lat, WARDAN.lng],
    zoom: 14,
    zoomControl: false,
    attributionControl: true,
    tap: true,
    touchZoom: true,
    doubleClickZoom: true
  });
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    maxZoom: 19,
    subdomains: ['a','b','c']
  }).addTo(R.map);
  R.map.on('click', function(e) { placePin(e.latlng.lat, e.latlng.lng); });
  window.map = R.map;
}

// ══════════════════════════════════════════
// MAP MARKERS
// ══════════════════════════════════════════
export function setMarker(type, lat, lng) {
  if (!R.map) return;
  if (type === 'from') {
    if (R.fromMarker) R.map.removeLayer(R.fromMarker);
    R.fromMarker = L.marker([lat, lng], { icon: fromIcon, draggable: true })
      .addTo(R.map)
      .bindTooltip('نقطة البداية', { direction:'top', permanent:false });
    R.fromMarker.on('dragend', e => {
      const p = e.target.getLatLng();
      S.fromLL = { lat: p.lat, lng: p.lng };
      calcDistPrice();
      if (S.fromLL && S.toLL) fetchOSRM(S.fromLL.lat, S.fromLL.lng, S.toLL.lat, S.toLL.lng);
    });
  } else {
    if (R.toMarker) R.map.removeLayer(R.toMarker);
    R.toMarker = L.marker([lat, lng], { icon: toIcon, draggable: true })
      .addTo(R.map)
      .bindTooltip('نقطة الوصول', { direction:'top', permanent:false });
    R.toMarker.on('dragend', e => {
      const p = e.target.getLatLng();
      S.toLL = { lat: p.lat, lng: p.lng };
      calcDistPrice();
      if (S.fromLL && S.toLL) fetchOSRM(S.fromLL.lat, S.fromLL.lng, S.toLL.lat, S.toLL.lng);
    });
  }
}
window.setMarker = setMarker;

export function fitBounds() {
  if (!S.fromLL || !S.toLL || !R.map) return;
  R.map.fitBounds([[S.fromLL.lat, S.fromLL.lng],[S.toLL.lat, S.toLL.lng]], { padding: [40,40] });
}

export function placePin(lat, lng) {
  if (S.mapMode === 'from') {
    S.fromLL = { lat, lng };
    setMarker('from', lat, lng);
    setMapMode('to');
    showToast('📍 تم تحديد البداية — دلوقتي حدد الوصول');
  } else {
    S.toLL = { lat, lng };
    setMarker('to', lat, lng);
    showToast('🏁 تم تحديد الوصول');
    // ★ v30: لو المستخدم حدد الوجهة الأول، مفيش نقطة بداية نحسب منها
    if (S.fromLL) {
      fetchOSRM(S.fromLL.lat, S.fromLL.lng, S.toLL.lat, S.toLL.lng);
    } else {
      S.osrmDist = null; S.osrmDuration = null;
      showToast('📍 حدد نقطة الانطلاق الأول');
      setMapMode('from');
    }
  }
  calcDistPrice();
}

window.setMapMode = function(mode) {
  S.mapMode = mode;
  document.getElementById('btnFrom').className = 'mmb' + (mode==='from'?' af':'');
  document.getElementById('btnTo').className   = 'mmb' + (mode==='to'?' at':'');
  document.getElementById('mapOuter').className = 'map-outer mode-' + mode;
  document.getElementById('mapHint').textContent =
    mode==='from' ? 'اضغط على الخريطة لتحديد نقطة البداية' : 'اضغط على الخريطة لتحديد موقع الوصول';
};
export function setMapMode(mode) { window.setMapMode(mode); }

window.getGPS = function() {
  if (!navigator.geolocation) { showToast('⚠️ جهازك مش بيدعم GPS'); return; }
  showToast('⏳ بنجيب موقعك بدقة عالية...');
  navigator.geolocation.getCurrentPosition(
    pos => {
      const { latitude: lat, longitude: lng, accuracy } = pos.coords;
      if (R.map) R.map.setView([lat, lng], 16);
      placePin(lat, lng);
      if (S.mapMode === 'to') document.getElementById('rFrom').value = 'موقعك الحالي';
      showToast(`✅ تم تحديد موقعك (دقة: ${Math.round(accuracy)}م)`);
    },
    () => showToast('⚠️ تعذر جلب الموقع — تأكد من تفعيل GPS'),
    { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 }
  );
};

export function updateDriverMarkerOnMap(driverData) {
  if (!R.map || !driverData) return;
  const req = S.activeReqId ? S.requests.find(r => r.id === S.activeReqId) : null;
  if (req && req.driverLoc) {
    const { lat, lng } = req.driverLoc;
    smoothMoveDriverMarker(lat, lng);
  }
}

// ══════════════════════════════════════════
// OSRM — حساب المسار الحقيقي
// ══════════════════════════════════════════
export async function fetchOSRM(fromLat, fromLng, toLat, toLng) {
  document.getElementById('osrmLoading').classList.add('show');
  document.getElementById('osrmBar').classList.remove('show');
  try {
    const url  = `https://router.project-osrm.org/route/v1/driving/${fromLng},${fromLat};${toLng},${toLat}?overview=full&geometries=geojson`;
    const res  = await fetch(url);
    const data = await res.json();
    document.getElementById('osrmLoading').classList.remove('show');
    if (!data.routes || !data.routes.length) {
      showToast('⚠️ تعذر حساب المسار — تم استخدام المسافة التقريبية');
      S.osrmDist = null; S.osrmDuration = null;
      calcDistPrice(); return;
    }
    const route  = data.routes[0];
    S.osrmDist     = Math.round(route.distance / 100) / 10;
    S.osrmDuration = Math.round(route.duration / 60);
    if (R.routeLine && R.map) { R.map.removeLayer(R.routeLine); R.routeLine = null; }
    const coords = route.geometry.coordinates.map(c => [c[1], c[0]]);
    R.routeLine = L.polyline(coords, { color:'#1D9E75', weight:4, opacity:0.85 }).addTo(R.map);
    R.map.fitBounds(R.routeLine.getBounds(), { padding:[40,40] });
    document.getElementById('osrmDistTxt').textContent = `📏 ${S.osrmDist} كيلومتر عبر الطريق`;
    document.getElementById('osrmTimeTxt').textContent = `⏱️ الوقت المتوقع: ${S.osrmDuration} دقيقة`;
    document.getElementById('osrmBar').classList.add('show');
    calcDistPrice();
  } catch(err) {
    document.getElementById('osrmLoading').classList.remove('show');
    console.warn('OSRM fetch failed:', err);
    showToast('⚠️ تعذر الاتصال بخدمة المسارات — تم استخدام المسافة التقريبية');
    S.osrmDist = null; S.osrmDuration = null;
    calcDistPrice();
  }
}
window.fetchOSRM = fetchOSRM;

// ══════════════════════════════════════════
// INPUT MODE — التبديل بين الخريطة والإدخال اليدوي
// ══════════════════════════════════════════
window.setInputMode = function(mode) {
  S.inputMode = mode;
  const manualWrap   = document.getElementById('manualInputsWrap');
  const mapWrap      = document.getElementById('mapInputsWrap');
  const mapPriceWrap = document.getElementById('mapPriceBoxWrap');
  const vehiclePicker= document.getElementById('vehiclePickerCommon');
  const imtManual    = document.getElementById('imtManualBtn');
  const imtMap       = document.getElementById('imtMapBtn');
  if (mode === 'manual') {
    manualWrap.classList.add('show');
    mapWrap.style.display      = 'none';
    mapPriceWrap.style.display = 'none';
    vehiclePicker.style.display= 'block';
    imtManual.classList.add('active');
    imtMap.classList.remove('active');
  } else {
    manualWrap.classList.remove('show');
    mapWrap.style.display      = 'block';
    mapPriceWrap.style.display = 'block';
    vehiclePicker.style.display= 'none';
    imtManual.classList.remove('active');
    imtMap.classList.add('active');
    setTimeout(() => { if (R.map) R.map.invalidateSize(); }, 120);
  }
};
window.syncManualPrice = function(val) {
  const inp = document.getElementById('priceInput');
  if (inp) inp.value = val;
};

// ══════════════════════════════════════════
// PLACES PICKER — قائمة الأماكن
// ══════════════════════════════════════════
window.toggleMapSection = function() {
  S.mapSectionOpen = !S.mapSectionOpen;
  const sec = document.getElementById('mapSection');
  const btn = document.getElementById('toggleMapBtn');
  const ico = document.getElementById('toggleMapIcon');
  const txt = document.getElementById('toggleMapTxt');
  if (S.mapSectionOpen) {
    sec.style.display = 'block';
    btn.style.borderStyle = 'solid';
    btn.style.borderColor = 'var(--green)';
    btn.style.color = 'var(--gdark)';
    btn.style.background = 'var(--glight)';
    ico.className = 'ti ti-map-check';
    txt.textContent = 'إخفاء الخريطة';
    setTimeout(() => { if (R.map) R.map.invalidateSize(); }, 120);
  } else {
    sec.style.display = 'none';
    btn.style.borderStyle = 'dashed';
    btn.style.borderColor = 'var(--border)';
    btn.style.color = 'var(--muted)';
    btn.style.background = '#f8fbf9';
    ico.className = 'ti ti-map';
    txt.textContent = 'تحديد دقيق على الخريطة (اختياري)';
  }
};

window.showPlacesSuggest  = function(type) { renderPlacesList(type, ''); };
window.filterPlacesSuggest = function(type, query) {
  if (!query.trim()) { renderPlacesList(type, ''); return; }
  renderPlacesList(type, query);
  if (query.trim().length >= 3) {
    const localCount = WARDAN_PLACES.filter(p =>
      p.name.toLowerCase().includes(query.trim().toLowerCase())
    ).length;
    if (localCount === 0) geocodeInput(type, query);
  }
};

export function renderPlacesList(type, query) {
  const id      = type === 'from' ? 'geoSuggestFrom' : 'geoSuggestTo';
  const box     = document.getElementById(id);
  const q       = query.trim().toLowerCase();
  const filtered = q ? WARDAN_PLACES.filter(p => p.name.toLowerCase().includes(q)) : WARDAN_PLACES;
  if (!filtered.length) { box.classList.remove('show'); return; }
  let gpsItem = '';
  if (type === 'from') {
    gpsItem = `<div class="geo-sug-item" data-action="useGPSForFrom">
      <i class="ti ti-current-location" style="color:var(--blue)"></i>
      <span style="font-weight:800;color:var(--blue)">موقعي الحالي</span>
    </div>`;
  }
  box.innerHTML = gpsItem + filtered.map(p => `
    <div class="geo-sug-item" data-action="selectPlace" data-args='${escAttr(JSON.stringify([type, p.name, p.lat, p.lng]))}'>
      <span style="font-size:16px;flex-shrink:0">${p.icon}</span>
      <span>${p.name}</span>
    </div>`).join('');
  box.classList.add('show');
}

window.selectPlace = function(type, name, lat, lng) {
  name = String(name || '');
  document.getElementById(type === 'from' ? 'rFrom' : 'rTo').value = name;
  if (type === 'from') {
    S.fromLL = { lat, lng };
    if (R.map && S.mapSectionOpen) { setMarker('from', lat, lng); R.map.setView([lat, lng], 15); }
  } else {
    S.toLL = { lat, lng };
    if (R.map && S.mapSectionOpen) setMarker('to', lat, lng);
  }
  const box = document.getElementById(type === 'from' ? 'geoSuggestFrom' : 'geoSuggestTo');
  box.classList.remove('show'); box.innerHTML = '';
  if (S.fromLL && S.toLL) {
    fetchOSRM(S.fromLL.lat, S.fromLL.lng, S.toLL.lat, S.toLL.lng);
    if (R.map && S.mapSectionOpen) {
      setMarker(type, lat, lng);
      R.map.fitBounds([[S.fromLL.lat, S.fromLL.lng],[S.toLL.lat, S.toLL.lng]], { padding:[40,40] });
    }
  }
  calcDistPrice();
};

window.useGPSForFrom = function() {
  if (!navigator.geolocation) { showToast('⚠️ جهازك مش بيدعم GPS'); return; }
  const box = document.getElementById('geoSuggestFrom');
  box.innerHTML = '<div class="geo-loading">⏳ جاري تحديد موقعك...</div>';
  box.classList.add('show');
  navigator.geolocation.getCurrentPosition(
    pos => {
      const { latitude: lat, longitude: lng } = pos.coords;
      S.fromLL = { lat, lng };
      document.getElementById('rFrom').value = 'موقعي الحالي 📍';
      box.classList.remove('show'); box.innerHTML = '';
      if (R.map && S.mapSectionOpen) { setMarker('from', lat, lng); R.map.setView([lat, lng], 15); }
      if (S.fromLL && S.toLL) fetchOSRM(S.fromLL.lat, S.fromLL.lng, S.toLL.lat, S.toLL.lng);
      calcDistPrice();
      showToast('✅ تم تحديد موقعك');
    },
    () => { box.classList.remove('show'); showToast('⚠️ تعذر جلب الموقع'); },
    { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
  );
};

// ══════════════════════════════════════════
// GEOCODING — Nominatim API
// ══════════════════════════════════════════
export function geocodeInput(type, query) {
  const sugDiv = document.getElementById(type === 'from' ? 'geoSuggestFrom' : 'geoSuggestTo');
  clearTimeout(type === 'from' ? R.geoDebounceFrom : R.geoDebounceTo);
  if (!query || query.length < 3) { sugDiv.classList.remove('show'); sugDiv.innerHTML = ''; return; }
  sugDiv.innerHTML = '<div class="geo-loading">⏳ جاري البحث...</div>';
  sugDiv.classList.add('show');
  const t = setTimeout(async () => {
    try {
      const url  = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(query)}&format=json&limit=5&accept-language=ar&countrycodes=eg&viewbox=30.7,30.4,31.0,30.2&bounded=0`;
      const res  = await fetch(url, { headers: { 'Accept-Language': 'ar' } });
      const data = await res.json();
      if (!data.length) { sugDiv.innerHTML = '<div class="geo-loading">لا توجد نتائج — حاول بكلمات مختلفة</div>'; return; }
      sugDiv.innerHTML = data.map(place => `
        <div class="geo-sug-item" data-action="selectGeoSuggestion" data-args='${escAttr(JSON.stringify([type, place.lat, place.lon, place.display_name.substring(0, 60)]))}'>
          <i class="ti ti-map-pin"></i>
          ${place.display_name.substring(0, 60)}...
        </div>`).join('');
    } catch(e) {
      sugDiv.innerHTML = '<div class="geo-loading">⚠️ تعذر البحث — تحقق من الاتصال</div>';
    }
  }, 500);
  if (type === 'from') R.geoDebounceFrom = t; else R.geoDebounceTo = t;
}
window.geocodeInput = geocodeInput;

window.selectGeoSuggestion = function(type, lat, lng, name) {
  const sugDiv = document.getElementById(type === 'from' ? 'geoSuggestFrom' : 'geoSuggestTo');
  const input  = document.getElementById(type === 'from' ? 'rFrom' : 'rTo');
  input.value = name;
  sugDiv.classList.remove('show'); sugDiv.innerHTML = '';
  const latF = parseFloat(lat), lngF = parseFloat(lng);
  if (type === 'from') {
    S.fromLL = { lat: latF, lng: lngF };
    setMarker('from', latF, lngF);
    showToast('📍 تم تحديد نقطة الانطلاق');
    if (R.map) R.map.setView([latF, lngF], 15);
    if (S.toLL) fetchOSRM(S.fromLL.lat, S.fromLL.lng, S.toLL.lat, S.toLL.lng);
    else setMapMode('to');
  } else {
    S.toLL = { lat: latF, lng: lngF };
    setMarker('to', latF, lngF);
    showToast('🏁 تم تحديد الوجهة');
    if (S.fromLL) fetchOSRM(S.fromLL.lat, S.fromLL.lng, S.toLL.lat, S.toLL.lng);
    else if (R.map) R.map.setView([latF, lngF], 15);
  }
  calcDistPrice();
};

// ══════════════════════════════════════════
// LIVE TRACK MAP — تهيئة خريطة التتبع الحي
// ══════════════════════════════════════════
export function initLiveTrackMap(req) {
  if (R.liveTrackMap) { R.liveTrackMap.invalidateSize(); return; }
  R.liveTrackMap = L.map('liveTrackMap', {
    center: [req.fromLat || WARDAN.lat, req.fromLng || WARDAN.lng],
    zoom: 14, zoomControl: false, attributionControl: false, tap: true, touchZoom: true
  });
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19, subdomains: ['a','b','c']
  }).addTo(R.liveTrackMap);
  R.liveTrackFromM = L.marker([req.fromLat, req.fromLng], { icon: fromIcon })
    .addTo(R.liveTrackMap).bindTooltip('موقعك', { direction:'top' });
  R.liveTrackToM   = L.marker([req.toLat, req.toLng], { icon: toIcon })
    .addTo(R.liveTrackMap).bindTooltip('الوجهة', { direction:'top' });
  if (R.liveTrackRoute) { R.liveTrackMap.removeLayer(R.liveTrackRoute); R.liveTrackRoute = null; }
  R.liveTrackRoute = L.polyline(
    [[req.fromLat, req.fromLng],[req.toLat, req.toLng]],
    { color:'#1D9E75', weight:3, dashArray:'8,5', opacity:0.7 }
  ).addTo(R.liveTrackMap);
  R.liveTrackMap.fitBounds(
    [[req.fromLat, req.fromLng],[req.toLat, req.toLng]], { padding:[30,30] }
  );
}

export function updateLiveTrackDriverPos(lat, lng, req) {
  if (!R.liveTrackMap) return;
  if (!R.liveTrackDriverM) {
    R.liveTrackDriverM = L.marker([lat, lng], { icon: driverIcon })
      .addTo(R.liveTrackMap)
      .bindTooltip('السائق', { direction:'top', permanent:false });
  } else {
    smoothMoveMarker(R.liveTrackDriverM, lat, lng);
  }
  if (req && req.fromLat) {
    const distToRider = Math.round(haversine(lat, lng, req.fromLat, req.fromLng) * 10) / 10;
    const ltoStatus = document.getElementById('ltoStatusTxt');
    if (ltoStatus) ltoStatus.textContent = distToRider < 0.1 ? '🛺 السائق وصل!' : `🛺 السائق على بُعد ${distToRider} كم`;
  }
}

// ══════════════════════════════════════════
// ACTIVE TRIP MAP — تهيئة خريطة الرحلة النشطة
// ══════════════════════════════════════════
export function initActiveTripMap(req, role) {
  if (!R.activeTripMap) {
    R.activeTripMap = L.map('activeTripMap', {
      center: [req.fromLat || WARDAN.lat, req.fromLng || WARDAN.lng],
      zoom: 14, zoomControl: false, attributionControl: false, tap: true, touchZoom: true
    });
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19, subdomains: ['a','b','c']
    }).addTo(R.activeTripMap);
  }
  [R.atpFromMarker, R.atpToMarker, R.atpDriverMarker, R.atpRouteLine].forEach(l => {
    if (l && R.activeTripMap) try { R.activeTripMap.removeLayer(l); } catch(e) {}
  });
  R.atpFromMarker = L.marker([req.fromLat, req.fromLng], { icon: fromIcon })
    .addTo(R.activeTripMap).bindTooltip('موقع الراكب', { direction:'top' });
  R.atpToMarker   = L.marker([req.toLat, req.toLng], { icon: toIcon })
    .addTo(R.activeTripMap).bindTooltip('الوجهة', { direction:'top' });
  R.atpRouteLine  = L.polyline(
    [[req.fromLat, req.fromLng],[req.toLat, req.toLng]],
    { color:'#1D9E75', weight:4, dashArray:'8,5', opacity:0.75 }
  ).addTo(R.activeTripMap);
  const initialLoc = req.driverLoc || req.driverCurrentLoc || null;
  const startLat = initialLoc ? initialLoc.lat : req.fromLat;
  const startLng = initialLoc ? initialLoc.lng : req.fromLng;
  const driverTooltip = role === 'driver' ? 'أنت' : 'السائق';
  R.atpDriverMarker = L.marker([startLat, startLng], { icon: driverIcon })
    .addTo(R.activeTripMap)
    .bindTooltip(driverTooltip, { direction:'top', permanent: role === 'driver' });
  const riderInitLoc = req.riderLoc || { lat: req.fromLat, lng: req.fromLng };
  const riderTooltip = role === 'rider' ? 'أنت' : 'الراكب';
  R.atpRiderMarker = L.marker([riderInitLoc.lat, riderInitLoc.lng], {
    icon: L.divIcon({
      html: `<div style="background:#185FA5;width:${role==='rider'?'20':'16'}px;height:${role==='rider'?'20':'16'}px;border-radius:50%;border:3px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,.4)${role==='rider'?';animation:driverPulse 2s ease-in-out infinite':''}"></div>`,
      className: '', iconAnchor: role === 'rider' ? [10,10] : [8,8]
    })
  }).addTo(R.activeTripMap)
    .bindTooltip(riderTooltip, { direction:'top', permanent: role === 'rider' });
  R.activeTripMap.fitBounds([[req.fromLat, req.fromLng],[req.toLat, req.toLng]], { padding:[30,30] });
  R.activeTripMap.invalidateSize();
}

export function _updateRiderMarker(lat, lng) {
  if (!R.activeTripMap) return;
  if (!R.atpRiderMarker) {
    R.atpRiderMarker = L.marker([lat, lng], {
      icon: L.divIcon({
        html: '<div style="background:#185FA5;width:16px;height:16px;border-radius:50%;border:3px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,.4)"></div>',
        className: '', iconAnchor: [8,8]
      })
    }).addTo(R.activeTripMap).bindTooltip('الراكب', { direction:'top' });
  } else {
    smoothMoveMarker(R.atpRiderMarker, lat, lng);
  }
}

export function updateActiveTripDriverPos(lat, lng, req) {
  if (!R.activeTripMap) return;
  if (!R.atpDriverMarker) {
    R.atpDriverMarker = L.marker([lat, lng], { icon: driverIcon })
      .addTo(R.activeTripMap)
      .bindTooltip('السائق', { direction:'top', permanent:false });
  } else {
    smoothMoveMarker(R.atpDriverMarker, lat, lng);
  }
  if (req && req.fromLat) {
    const d2r = Math.round(haversine(lat, lng, req.fromLat, req.fromLng) * 10) / 10;
    const el  = document.getElementById('atpStatusTxt');
    if (el) el.textContent = d2r < 0.05 ? '✅ السائق وصل!' : `🛺 السائق على بُعد ${d2r} كم`;
  }
}

// خريطة الوضع اليدوي (بدون إحداثيات محددة)
export function initManualModeMap(req, role, startGpsFn) {
  if (!R.activeTripMap) {
    R.activeTripMap = L.map('activeTripMap', {
      center: [WARDAN.lat, WARDAN.lng], zoom: 14,
      zoomControl: false, attributionControl: false, tap: true, touchZoom: true
    });
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19, subdomains: ['a','b','c']
    }).addTo(R.activeTripMap);
  }
  const infoDiv = L.control({ position: 'topright' });
  infoDiv.onAdd = () => {
    const d = L.DomUtil.create('div');
    d.className = 'map-info-label';
    d.innerHTML = '📍 تتبع GPS حي فقط<br><small>النقاط اليدوية بدون إحداثيات</small>';
    return d;
  };
  infoDiv.addTo(R.activeTripMap);
  R.activeTripMap.invalidateSize();
  if (typeof startGpsFn === 'function') startGpsFn(role);
  if (req.driverLoc) {
    const { lat, lng } = req.driverLoc;
    if (!R.atpDriverMarker) {
      R.atpDriverMarker = L.marker([lat, lng], { icon: driverIcon })
        .addTo(R.activeTripMap).bindTooltip('السائق', { direction:'top' });
    }
    R.activeTripMap.setView([lat, lng], 15);
  }
  if (req.riderLoc) {
    const { lat, lng } = req.riderLoc;
    _updateRiderMarker(lat, lng);
    R.activeTripMap.setView([lat, lng], 15);
  }
}

// Reset map form
export function resetRiderForm() {
  ['rName','rPhone','rFrom','rTo'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.value = '';
  });
  S.fromLL = S.toLL = null;
  S.osrmDist = null; S.osrmDuration = null;
  if (R.fromMarker && R.map) { R.map.removeLayer(R.fromMarker); R.fromMarker = null; }
  if (R.toMarker   && R.map) { R.map.removeLayer(R.toMarker);   R.toMarker   = null; }
  if (R.routeLine  && R.map) { R.map.removeLayer(R.routeLine);  R.routeLine  = null; }
  document.getElementById('osrmBar').classList.remove('show');
  document.getElementById('osrmLoading').classList.remove('show');
  const inp = document.getElementById('priceInput');
  if (inp) { inp.value=''; inp.readOnly=true; inp.placeholder='—'; }
  const pb = document.getElementById('priceBreak');
  const db = document.getElementById('distBadge');
  const sub = document.getElementById('priceSubTxt');
  if (pb)  pb.style.display='none';
  if (db)  db.style.display='none';
  if (sub) sub.textContent='حدد موقعين لحساب السعر';
  setMapMode('from');
  if (R.map) R.map.setView([WARDAN.lat, WARDAN.lng], 14);
}
window.resetRiderForm = resetRiderForm;

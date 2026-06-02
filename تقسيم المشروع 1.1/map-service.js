/* ══════════════════════════════════════════════
   map-service.js — وردان رايد
   خدمة الخريطة: Leaflet، OSRM، أماكن وردان، حساب الأسعار
   ══════════════════════════════════════════════ */

import { S, WARDAN, WARDAN_PLACES, HAVERSINE_ROAD_FACTOR, showToast } from './state.js';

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
  if (!S.map) return;
  if (!S.driverLeafletMarker) {
    S.driverLeafletMarker = L.marker([newLat, newLng], { icon: driverIcon }).addTo(S.map);
    return;
  }
  if (S.interpolTimer) clearInterval(S.interpolTimer);
  const startLL = S.driverLeafletMarker.getLatLng();
  S.driverTargetLL = { lat: newLat, lng: newLng };
  const steps = 30;
  let step = 0;
  S.interpolTimer = setInterval(() => {
    step++;
    const t   = step / steps;
    const et  = easeInOut(t);
    const lat = startLL.lat + (S.driverTargetLL.lat - startLL.lat) * et;
    const lng = startLL.lng + (S.driverTargetLL.lng - startLL.lng) * et;
    S.driverLeafletMarker.setLatLng([lat, lng]);
    if (step >= steps) { clearInterval(S.interpolTimer); S.interpolTimer = null; }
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
  if (S.map) return;
  S.map = L.map('leafletMap', {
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
  }).addTo(S.map);
  S.map.on('click', function(e) { placePin(e.latlng.lat, e.latlng.lng); });
  window.map = S.map;
}

// ══════════════════════════════════════════
// MAP MARKERS
// ══════════════════════════════════════════
export function setMarker(type, lat, lng) {
  if (type === 'from') {
    if (S.fromMarker) S.map.removeLayer(S.fromMarker);
    S.fromMarker = L.marker([lat, lng], { icon: fromIcon, draggable: true })
      .addTo(S.map)
      .bindTooltip('نقطة البداية', { direction:'top', permanent:false });
    S.fromMarker.on('dragend', e => {
      const p = e.target.getLatLng();
      S.fromLL = { lat: p.lat, lng: p.lng };
      calcDistPrice();
      if (S.fromLL && S.toLL) fetchOSRM(S.fromLL.lat, S.fromLL.lng, S.toLL.lat, S.toLL.lng);
    });
  } else {
    if (S.toMarker) S.map.removeLayer(S.toMarker);
    S.toMarker = L.marker([lat, lng], { icon: toIcon, draggable: true })
      .addTo(S.map)
      .bindTooltip('نقطة الوصول', { direction:'top', permanent:false });
    S.toMarker.on('dragend', e => {
      const p = e.target.getLatLng();
      S.toLL = { lat: p.lat, lng: p.lng };
      calcDistPrice();
      if (S.fromLL && S.toLL) fetchOSRM(S.fromLL.lat, S.fromLL.lng, S.toLL.lat, S.toLL.lng);
    });
  }
}
window.setMarker = setMarker;

export function fitBounds() {
  if (!S.fromLL || !S.toLL || !S.map) return;
  S.map.fitBounds([[S.fromLL.lat, S.fromLL.lng],[S.toLL.lat, S.toLL.lng]], { padding: [40,40] });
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
    fetchOSRM(S.fromLL.lat, S.fromLL.lng, S.toLL.lat, S.toLL.lng);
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
      if (S.map) S.map.setView([lat, lng], 16);
      placePin(lat, lng);
      if (S.mapMode === 'to') document.getElementById('rFrom').value = 'موقعك الحالي';
      showToast(`✅ تم تحديد موقعك (دقة: ${Math.round(accuracy)}م)`);
    },
    () => showToast('⚠️ تعذر جلب الموقع — تأكد من تفعيل GPS'),
    { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 }
  );
};

export function updateDriverMarkerOnMap(driverData) {
  if (!S.map || !driverData) return;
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
    if (S.routeLine && S.map) { S.map.removeLayer(S.routeLine); S.routeLine = null; }
    const coords = route.geometry.coordinates.map(c => [c[1], c[0]]);
    S.routeLine = L.polyline(coords, { color:'#1D9E75', weight:4, opacity:0.85 }).addTo(S.map);
    S.map.fitBounds(S.routeLine.getBounds(), { padding:[40,40] });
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
    setTimeout(() => { if (S.map) S.map.invalidateSize(); }, 120);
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
    setTimeout(() => { if (S.map) S.map.invalidateSize(); }, 120);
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
    gpsItem = `<div class="geo-sug-item" onclick="useGPSForFrom()">
      <i class="ti ti-current-location" style="color:var(--blue)"></i>
      <span style="font-weight:800;color:var(--blue)">موقعي الحالي</span>
    </div>`;
  }
  box.innerHTML = gpsItem + filtered.map(p => `
    <div class="geo-sug-item" onclick="selectPlace('${type}', '${p.name}', ${p.lat}, ${p.lng})">
      <span style="font-size:16px;flex-shrink:0">${p.icon}</span>
      <span>${p.name}</span>
    </div>`).join('');
  box.classList.add('show');
}

window.selectPlace = function(type, name, lat, lng) {
  document.getElementById(type === 'from' ? 'rFrom' : 'rTo').value = name;
  if (type === 'from') {
    S.fromLL = { lat, lng };
    if (S.map && S.mapSectionOpen) { setMarker('from', lat, lng); S.map.setView([lat, lng], 15); }
  } else {
    S.toLL = { lat, lng };
    if (S.map && S.mapSectionOpen) setMarker('to', lat, lng);
  }
  const box = document.getElementById(type === 'from' ? 'geoSuggestFrom' : 'geoSuggestTo');
  box.classList.remove('show'); box.innerHTML = '';
  if (S.fromLL && S.toLL) {
    fetchOSRM(S.fromLL.lat, S.fromLL.lng, S.toLL.lat, S.toLL.lng);
    if (S.map && S.mapSectionOpen) {
      setMarker(type, lat, lng);
      S.map.fitBounds([[S.fromLL.lat, S.fromLL.lng],[S.toLL.lat, S.toLL.lng]], { padding:[40,40] });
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
      if (S.map && S.mapSectionOpen) { setMarker('from', lat, lng); S.map.setView([lat, lng], 15); }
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
  clearTimeout(type === 'from' ? S.geoDebounceFrom : S.geoDebounceeTo);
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
        <div class="geo-sug-item" onclick="selectGeoSuggestion('${type}', ${place.lat}, ${place.lon}, \`${place.display_name.replace(/`/g,"'").substring(0,60)}\`)">
          <i class="ti ti-map-pin"></i>
          ${place.display_name.substring(0, 60)}...
        </div>`).join('');
    } catch(e) {
      sugDiv.innerHTML = '<div class="geo-loading">⚠️ تعذر البحث — تحقق من الاتصال</div>';
    }
  }, 500);
  if (type === 'from') S.geoDebounceFrom = t; else S.geoDebounceeTo = t;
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
    if (S.map) S.map.setView([latF, lngF], 15);
    if (S.toLL) fetchOSRM(S.fromLL.lat, S.fromLL.lng, S.toLL.lat, S.toLL.lng);
    else setMapMode('to');
  } else {
    S.toLL = { lat: latF, lng: lngF };
    setMarker('to', latF, lngF);
    showToast('🏁 تم تحديد الوجهة');
    if (S.fromLL) fetchOSRM(S.fromLL.lat, S.fromLL.lng, S.toLL.lat, S.toLL.lng);
    else if (S.map) S.map.setView([latF, lngF], 15);
  }
  calcDistPrice();
};

// ══════════════════════════════════════════
// LIVE TRACK MAP — تهيئة خريطة التتبع الحي
// ══════════════════════════════════════════
export function initLiveTrackMap(req) {
  if (S.liveTrackMap) { S.liveTrackMap.invalidateSize(); return; }
  S.liveTrackMap = L.map('liveTrackMap', {
    center: [req.fromLat || WARDAN.lat, req.fromLng || WARDAN.lng],
    zoom: 14, zoomControl: false, attributionControl: false, tap: true, touchZoom: true
  });
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19, subdomains: ['a','b','c']
  }).addTo(S.liveTrackMap);
  S.liveTrackFromM = L.marker([req.fromLat, req.fromLng], { icon: fromIcon })
    .addTo(S.liveTrackMap).bindTooltip('موقعك', { direction:'top' });
  S.liveTrackToM   = L.marker([req.toLat, req.toLng], { icon: toIcon })
    .addTo(S.liveTrackMap).bindTooltip('الوجهة', { direction:'top' });
  if (S.liveTrackRoute) { S.liveTrackMap.removeLayer(S.liveTrackRoute); S.liveTrackRoute = null; }
  S.liveTrackRoute = L.polyline(
    [[req.fromLat, req.fromLng],[req.toLat, req.toLng]],
    { color:'#1D9E75', weight:3, dashArray:'8,5', opacity:0.7 }
  ).addTo(S.liveTrackMap);
  S.liveTrackMap.fitBounds(
    [[req.fromLat, req.fromLng],[req.toLat, req.toLng]], { padding:[30,30] }
  );
}

export function updateLiveTrackDriverPos(lat, lng, req) {
  if (!S.liveTrackMap) return;
  if (!S.liveTrackDriverM) {
    S.liveTrackDriverM = L.marker([lat, lng], { icon: driverIcon })
      .addTo(S.liveTrackMap)
      .bindTooltip('السائق', { direction:'top', permanent:false });
  } else {
    smoothMoveMarker(S.liveTrackDriverM, lat, lng);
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
  if (!S.activeTripMap) {
    S.activeTripMap = L.map('activeTripMap', {
      center: [req.fromLat || WARDAN.lat, req.fromLng || WARDAN.lng],
      zoom: 14, zoomControl: false, attributionControl: false, tap: true, touchZoom: true
    });
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19, subdomains: ['a','b','c']
    }).addTo(S.activeTripMap);
  }
  [S.atpFromMarker, S.atpToMarker, S.atpDriverMarker, S.atpRouteLine].forEach(l => {
    if (l && S.activeTripMap) try { S.activeTripMap.removeLayer(l); } catch(e) {}
  });
  S.atpFromMarker = L.marker([req.fromLat, req.fromLng], { icon: fromIcon })
    .addTo(S.activeTripMap).bindTooltip('موقع الراكب', { direction:'top' });
  S.atpToMarker   = L.marker([req.toLat, req.toLng], { icon: toIcon })
    .addTo(S.activeTripMap).bindTooltip('الوجهة', { direction:'top' });
  S.atpRouteLine  = L.polyline(
    [[req.fromLat, req.fromLng],[req.toLat, req.toLng]],
    { color:'#1D9E75', weight:4, dashArray:'8,5', opacity:0.75 }
  ).addTo(S.activeTripMap);
  const initialLoc = req.driverLoc || req.driverCurrentLoc || null;
  const startLat = initialLoc ? initialLoc.lat : req.fromLat;
  const startLng = initialLoc ? initialLoc.lng : req.fromLng;
  const driverTooltip = role === 'driver' ? 'أنت' : 'السائق';
  S.atpDriverMarker = L.marker([startLat, startLng], { icon: driverIcon })
    .addTo(S.activeTripMap)
    .bindTooltip(driverTooltip, { direction:'top', permanent: role === 'driver' });
  const riderInitLoc = req.riderLoc || { lat: req.fromLat, lng: req.fromLng };
  const riderTooltip = role === 'rider' ? 'أنت' : 'الراكب';
  S.atpRiderMarker = L.marker([riderInitLoc.lat, riderInitLoc.lng], {
    icon: L.divIcon({
      html: `<div style="background:#185FA5;width:${role==='rider'?'20':'16'}px;height:${role==='rider'?'20':'16'}px;border-radius:50%;border:3px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,.4)${role==='rider'?';animation:driverPulse 2s ease-in-out infinite':''}"></div>`,
      className: '', iconAnchor: role === 'rider' ? [10,10] : [8,8]
    })
  }).addTo(S.activeTripMap)
    .bindTooltip(riderTooltip, { direction:'top', permanent: role === 'rider' });
  S.activeTripMap.fitBounds([[req.fromLat, req.fromLng],[req.toLat, req.toLng]], { padding:[30,30] });
  S.activeTripMap.invalidateSize();
}

export function _updateRiderMarker(lat, lng) {
  if (!S.activeTripMap) return;
  if (!S.atpRiderMarker) {
    S.atpRiderMarker = L.marker([lat, lng], {
      icon: L.divIcon({
        html: '<div style="background:#185FA5;width:16px;height:16px;border-radius:50%;border:3px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,.4)"></div>',
        className: '', iconAnchor: [8,8]
      })
    }).addTo(S.activeTripMap).bindTooltip('الراكب', { direction:'top' });
  } else {
    smoothMoveMarker(S.atpRiderMarker, lat, lng);
  }
}

export function updateActiveTripDriverPos(lat, lng, req) {
  if (!S.activeTripMap) return;
  if (!S.atpDriverMarker) {
    S.atpDriverMarker = L.marker([lat, lng], { icon: driverIcon })
      .addTo(S.activeTripMap)
      .bindTooltip('السائق', { direction:'top', permanent:false });
  } else {
    smoothMoveMarker(S.atpDriverMarker, lat, lng);
  }
  if (req && req.fromLat) {
    const d2r = Math.round(haversine(lat, lng, req.fromLat, req.fromLng) * 10) / 10;
    const el  = document.getElementById('atpStatusTxt');
    if (el) el.textContent = d2r < 0.05 ? '✅ السائق وصل!' : `🛺 السائق على بُعد ${d2r} كم`;
  }
}

// خريطة الوضع اليدوي (بدون إحداثيات محددة)
export function initManualModeMap(req, role, startGpsFn) {
  if (!S.activeTripMap) {
    S.activeTripMap = L.map('activeTripMap', {
      center: [WARDAN.lat, WARDAN.lng], zoom: 14,
      zoomControl: false, attributionControl: false, tap: true, touchZoom: true
    });
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19, subdomains: ['a','b','c']
    }).addTo(S.activeTripMap);
  }
  const infoDiv = L.control({ position: 'topright' });
  infoDiv.onAdd = () => {
    const d = L.DomUtil.create('div');
    d.style.cssText = 'background:rgba(255,255,255,.9);padding:6px 10px;border-radius:10px;font-size:12px;font-family:Cairo,sans-serif;direction:rtl;color:#555';
    d.innerHTML = '📍 تتبع GPS حي فقط<br><small>النقاط اليدوية بدون إحداثيات</small>';
    return d;
  };
  infoDiv.addTo(S.activeTripMap);
  S.activeTripMap.invalidateSize();
  if (typeof startGpsFn === 'function') startGpsFn(role);
  if (req.driverLoc) {
    const { lat, lng } = req.driverLoc;
    if (!S.atpDriverMarker) {
      S.atpDriverMarker = L.marker([lat, lng], { icon: driverIcon })
        .addTo(S.activeTripMap).bindTooltip('السائق', { direction:'top' });
    }
    S.activeTripMap.setView([lat, lng], 15);
  }
  if (req.riderLoc) {
    const { lat, lng } = req.riderLoc;
    _updateRiderMarker(lat, lng);
    S.activeTripMap.setView([lat, lng], 15);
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
  if (S.fromMarker && S.map) { S.map.removeLayer(S.fromMarker); S.fromMarker = null; }
  if (S.toMarker   && S.map) { S.map.removeLayer(S.toMarker);   S.toMarker   = null; }
  if (S.routeLine  && S.map) { S.map.removeLayer(S.routeLine);  S.routeLine  = null; }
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
  if (S.map) S.map.setView([WARDAN.lat, WARDAN.lng], 14);
}
window.resetRiderForm = resetRiderForm;

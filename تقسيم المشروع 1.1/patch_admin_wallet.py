from pathlib import Path
path = Path(r'c:\Users\a0120\OneDrive\سطح المكتب\مشروع نقل وردان\تقسيم المشروع 1.1\ui-handlers.js')
text = path.read_text(encoding='utf-8')
old = "    const trips = S.requests.filter(r => r.driverUid===d.uid || r.acceptedByUid===d.uid).length;\n    return `"
new = "    const tripsActive = S.requests.filter(r => r.driverUid===d.uid || r.acceptedByUid===d.uid).length;\n    const tripsDone   = doneTrips.filter(r => r.driverUid===d.uid || r.acceptedByUid===d.uid).length;\n    const owedFees    = doneTrips.reduce((sum, r) => {\n      if (r.driverUid !== d.uid && r.acceptedByUid !== d.uid) return sum;\n      return sum + calcCommission(r.driverOffer || r.price || 0);\n    }, 0);\n    return `"
if old not in text:
    raise SystemExit('pattern not found: trips line')
text = text.replace(old, new, 1)
old2 = "  if (!driverArr.length) { list.innerHTML = '<div class=\"empty\"><i class=\"ti ti-user-off\"></i>لا يوجد سائقون مسجلين بعد</div>'; return; }\n  list.innerHTML = driverArr.map(d => {"
new2 = "  if (!driverArr.length) { list.innerHTML = '<div class=\"empty\"><i class=\"ti ti-user-off\"></i>لا يوجد سائقون مسجلين بعد</div>'; return; }\n\n  let doneTrips = [];\n  try { doneTrips = await fetchDoneRequests(); } catch(e) { console.warn('admin drivers: failed to fetch done trips', e); }\n\n  list.innerHTML = driverArr.map(d => {"
if old2 not in text:
    raise SystemExit('pattern not found: doneTrips insertion')
text = text.replace(old2, new2, 1)
path.write_text(text, encoding='utf-8')
print('patched')

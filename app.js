import { googleSchluessel } from './konfig.js';
import { SYMBOLE, BEDIENUNG, svg } from './symbole.js';
import { alsJpeg, zeitAusName, werteAus } from './kamera.js';
import { gemeinsam, LokalerSpeicher, GemeinsamerSpeicher, lokaleDaten, neueId, SAMMLUNGEN } from './daten.js';

/* ================= Helfer ================= */
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const farbe = f => /^#[0-9a-f]{6}$/i.test(f) ? f : '#555555';
const bildOk = b => /^data:image\/(png|webp|jpeg);base64,[A-Za-z0-9+/=]+$/.test(b || '');
const zahl = (n, k = 0) => n.toLocaleString('de-DE', { maximumFractionDigits: k });
const zwei = n => String(n).padStart(2, '0');
const lokalIso = d => `${d.getFullYear()}-${zwei(d.getMonth() + 1)}-${zwei(d.getDate())}T${zwei(d.getHours())}:${zwei(d.getMinutes())}`;
const datumText = z => z ? `${z.slice(8, 10)}.${z.slice(5, 7)}.${z.slice(0, 4)}` : '';
const zeitText = z => z ? z.slice(11, 16) : '';
const merke = (k, v) => { try { localStorage.setItem('revier-' + k, JSON.stringify(v)); } catch { /* nur Komfort */ } };
const hole = (k, ersatz) => { try { return JSON.parse(localStorage.getItem('revier-' + k)) ?? ersatz; } catch { return ersatz; } };
const mz = (n, eins, viele) => `${n} ${n === 1 ? eins : viele}`;
const option = (wert, text, gewaehlt) => `<option value="${esc(wert)}"${wert === gewaehlt ? ' selected' : ''}>${esc(text)}</option>`;
const nachName = (a, b) => a.name.localeCompare(b.name, 'de', { numeric: true });

let meldeUhr;
function melde(text, schlimm) {
  $('meldung').textContent = text;
  $('meldung').className = 'da' + (schlimm ? ' schlimm' : '');
  clearTimeout(meldeUhr);
  meldeUhr = setTimeout(() => { $('meldung').className = ''; }, schlimm ? 7000 : 3000);
}
const fehlerText = f => ({
  'auth/invalid-credential': 'E-Mail oder Passwort stimmt nicht.',
  'auth/email-already-in-use': 'Für diese E-Mail gibt es schon ein Konto. Bitte anmelden.',
  'auth/weak-password': 'Das Passwort braucht mindestens 6 Zeichen.',
  'auth/invalid-email': 'Das ist keine gültige E-Mail-Adresse.',
  'auth/network-request-failed': 'Kein Internet. Bitte mit Empfang noch einmal versuchen.',
  'auth/too-many-requests': 'Zu viele Versuche. Bitte ein paar Minuten warten.',
  'permission-denied': 'Dafür fehlt dir die Berechtigung in diesem Revier.',
  'unavailable': 'Keine Verbindung. Bitte mit Empfang noch einmal versuchen.'
})[f?.code] || (f?.name === 'QuotaExceededError' ? 'Der Speicher auf diesem Gerät ist voll.' : f?.message || 'Das hat nicht geklappt.');

const sp = gemeinsam ? new GemeinsamerSpeicher() : new LokalerSpeicher();
sp.beiFehler = f => melde('Nicht gespeichert: ' + fehlerText(f), true);
const liste = s => [...sp.daten[s].values()];
const darfEintragen = () => sp.ich.rolle !== 'gast';
const istLeiter = () => sp.ich.rolle === 'leiter';
const darfAendern = x => istLeiter() || (darfEintragen() && x.von === sp.ich.uid);
async function speichere(s, x) {
  const sauber = Object.fromEntries(Object.entries(x).filter(([, v]) => v !== undefined && v !== ''));
  try { await sp.setzen(s, sauber); return true; } catch (f) { sp.beiFehler(f); return false; }
}

/* ================= Blatt (Formular von unten) ================= */
const blatt = $('blatt');
function oeffneBlatt(titel, html) {
  delete blatt.dataset.einr;
  blatt.innerHTML = `<div class="bkopf"><h2>${esc(titel)}</h2><button type="button" class="rund" data-zu aria-label="Schließen">${svg(BEDIENUNG.zu)}</button></div><div class="binhalt">${html}</div>`;
  if (!blatt.open) blatt.showModal();
  blatt.querySelector('.binhalt').scrollTop = 0;
  return blatt;
}
const schliesseBlatt = () => blatt.open && blatt.close();
blatt.addEventListener('click', e => { if (e.target.closest('[data-zu]')) schliesseBlatt(); });
/** Knopf, der erst beim zweiten Tippen löscht. */
function zweimal(knopf, tun) {
  if (!knopf) return;
  const text = knopf.textContent;
  let scharf = false;
  knopf.addEventListener('click', () => {
    if (scharf) return tun();
    scharf = true; knopf.textContent = 'Wirklich? Noch einmal tippen';
    setTimeout(() => { scharf = false; knopf.textContent = text; }, 4000);
  });
}

/* ================= Karte ================= */
const karte = L.map('karte', { zoomControl: false, maxZoom: 20 });
L.control.zoom({ position: 'bottomleft', zoomInTitle: 'Vergrößern', zoomOutTitle: 'Verkleinern' }).addTo(karte);
L.control.scale({ imperial: false, position: 'bottomleft' }).addTo(karte);
karte.attributionControl.setPrefix(false);
const kachel = { crossOrigin: true, maxZoom: 20 };
const nrw = 'https://www.wms.nrw.de/geobasis/';
const GRUND = {
  basemap: ['Landkarte (basemap.de)', () => L.tileLayer('https://sgx.geodatenzentrum.de/wmts_basemapde/tile/1.0.0/de_basemapde_web_raster_farbe/default/GLOBAL_WEBMERCATOR/{z}/{y}/{x}.png', { ...kachel, maxNativeZoom: 18, attribution: '© basemap.de / BKG' })],
  luftbild: ['Luftbild NRW (sehr scharf)', () => L.tileLayer.wms(nrw + 'wms_nw_dop', { ...kachel, layers: 'nw_dop_rgb', format: 'image/jpeg', attribution: '© Geobasis NRW' })],
  satellit: ['Satellit (überall)', () => L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { ...kachel, maxNativeZoom: 18, attribution: '© Esri, Maxar, Earthstar Geographics' })],
  topo: ['Höhenlinien (OpenTopoMap)', () => L.tileLayer('https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png', { ...kachel, maxNativeZoom: 17, attribution: '© OpenStreetMap, SRTM, OpenTopoMap (CC-BY-SA)' })],
  osm: ['OpenStreetMap', () => L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { ...kachel, maxNativeZoom: 19, attribution: '© OpenStreetMap-Mitwirkende' })]
};
// Google erlaubt seine Karten nur mit eigenem Schlüssel (konfig.js) und ohne Speichern auf dem Gerät.
function googleKarte(mapType) {
  const schicht = L.tileLayer('', { maxZoom: 20, attribution: 'Google' });
  fetch('https://tile.googleapis.com/v1/createSession?key=' + encodeURIComponent(googleSchluessel), {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ mapType, language: 'de-DE', region: 'DE', ...(mapType === 'satellite' && { layerTypes: ['layerRoadmap'] }) })
  }).then(async r => {
    if (!r.ok) throw new Error();
    const { session } = await r.json();
    schicht.setUrl(`https://tile.googleapis.com/v1/2dtiles/{z}/{x}/{y}?session=${encodeURIComponent(session)}&key=${encodeURIComponent(googleSchluessel)}`);
  }).catch(() => melde('Google Maps lässt sich nicht laden. Bitte eine andere Karte wählen.', true));
  return schicht;
}
if (googleSchluessel) {
  GRUND.google = ['Google Maps Satellit', () => googleKarte('satellite')];
  GRUND.googlekarte = ['Google Maps Karte', () => googleKarte('roadmap')];
}
const ansicht = hole('ansicht', { grund: 'basemap', flur: false, grenzen: true, einrichtungen: true, sichtung: true, strecke: true, namen: true });
if (!GRUND[ansicht.grund]) ansicht.grund = 'basemap';
const flur = L.tileLayer.wms(nrw + 'wms_nw_alkis', { ...kachel, layers: 'adv_alkis_flurstuecke', format: 'image/png', transparent: true, minZoom: 15, zIndex: 5, attribution: 'Flurstücke © Geobasis NRW' });
let grund;
function setzeGrund() {
  grund?.remove();
  grund = GRUND[ansicht.grund][1]().addTo(karte);
  ansicht.flur ? flur.addTo(karte) : flur.remove();
}
setzeGrund();
const lage = hole('lage', null);
karte.setView(lage ? [lage[0], lage[1]] : [51.5, 7.8], lage ? lage[2] : 8);
karte.on('moveend', () => { const c = karte.getCenter(); merke('lage', [c.lat, c.lng, karte.getZoom()]); });
const schichten = { grenzen: L.layerGroup().addTo(karte), einrichtungen: L.layerGroup().addTo(karte), eintraege: L.layerGroup().addTo(karte) };

function zeichenVon(typ) {
  if (!typ) return svg(SYMBOLE.punkt[1]);
  if (bildOk(typ.bild)) return `<img src="${typ.bild}" alt="">`;
  if (typ.text) return `<b>${esc(typ.text)}</b>`;
  return svg((SYMBOLE[typ.symbol] || SYMBOLE.punkt)[1]);
}
const typMarke = t => `<span class="einr${bildOk(t?.bild) ? ' bild' : ''}" style="--f:${farbe(t?.farbe)}">${zeichenVon(t)}</span>`;
const wildMarke = (w, art) => `<span class="wild ${art === 'strecke' ? 'strecke' : 'sichtung'}" style="--f:${farbe(w?.farbe)}">${esc(w?.kuerzel || '?')}</span>`;

function flaeche(punkte) { // Hektar, auf der Kugel gerechnet
  const r = Math.PI / 180;
  let s = 0;
  punkte.forEach((p, i) => {
    const q = punkte[(i + 1) % punkte.length];
    s += (q.lng - p.lng) * r * (2 + Math.sin(p.lat * r) + Math.sin(q.lat * r));
  });
  return Math.abs(s * 6378137 ** 2 / 2) / 1e4;
}
/* Am PC: kleines Fenster mit Wildarten, wenn der Mauszeiger auf einer Einrichtung steht */
const MAUS = matchMedia('(hover: hover) and (pointer: fine)').matches;
const infoZu = () => { $('info').hidden = true; };
function zeigeInfo(e, maus) {
  if (zieht || beschaeftigt()) return;
  const arten = new Map();
  for (const x of gefiltert()) if (x.einrichtung === e.id) {
    const z = arten.get(x.wildart) || { sichtung: 0, strecke: 0 };
    z[x.art] += x.anzahl;
    arten.set(x.wildart, z);
  }
  const zeilen = [...arten].map(([id, z]) => ({ name: sp.daten.wildarten.get(id)?.name || 'unbekannt', ...z })).sort(nachName);
  const summe = a => zeilen.reduce((s, z) => s + z[a], 0), n = v => v ? zahl(v) : '–', f = filterText();
  const info = $('info');
  info.innerHTML = `<b>${esc(e.name)}</b>${zeilen.length ? `<table><thead><tr><th>Wildart</th><th class="r">Gesehen</th><th class="r">Gestreckt</th></tr></thead>
    <tbody>${zeilen.map(z => `<tr><td>${esc(z.name)}</td><td class="r">${n(z.sichtung)}</td><td class="r">${n(z.strecke)}</td></tr>`).join('')}</tbody>
    ${zeilen.length > 1 ? `<tfoot><tr><td>Gesamt</td><td class="r">${n(summe('sichtung'))}</td><td class="r">${n(summe('strecke'))}</td></tr></tfoot>` : ''}</table>` : '<p>Hier ist noch nichts eingetragen.</p>'}${f ? `<p>${esc(f)}</p>` : ''}`;
  info.hidden = false;
  const p = maus.target.closest('.leaflet-marker-icon').getBoundingClientRect(), b = info.getBoundingClientRect();
  info.style.left = Math.max(8, p.right + 10 + b.width > innerWidth - 8 ? p.left - b.width - 10 : p.right + 10) + 'px';
  info.style.top = Math.max(8, Math.min(p.top - 8, innerHeight - b.height - 8)) + 'px';
}
karte.on('movestart zoomstart click', infoZu);

function zeichneKarte() {
  infoZu();
  for (const s of Object.values(schichten)) s.clearLayers();
  if (ansicht.grenzen) for (const g of liste('grenzen')) {
    if (g.id === linie?.id) continue;
    L.polygon(g.punkte, { color: '#fff', weight: 6, opacity: .75, fill: false, interactive: false }).addTo(schichten.grenzen);
    L.polygon(g.punkte, { color: farbe(g.farbe), weight: 3, fillOpacity: .05, interactive: false }).addTo(schichten.grenzen);
  }
  if (ansicht.einrichtungen) for (const e of liste('einrichtungen')) {
    const t = sp.daten.typen.get(e.typ);
    const m = L.marker([e.lat, e.lng], {
      icon: L.divIcon({ className: '', html: typMarke(t) + (e.zustand && e.zustand !== 'gut' ? '<i class="mangel">!</i>' : ''), iconSize: [34, 34] }),
      zIndexOffset: 1000, draggable: !$('palette').hidden && darfEintragen(), title: MAUS ? '' : e.name, alt: `${t?.name || 'Einrichtung'}: ${e.name}`
    }).on('click', () => { if (!beschaeftigt()) zeigeEinrichtung(e.id); });
    if (MAUS) m.on('mouseover', ev => zeigeInfo(e, ev.originalEvent)).on('mouseout remove', infoZu);
    m.on('dragstart', () => { zieht = true; infoZu(); }).on('dragend', async () => {
      zieht = false;
      const { lat, lng } = m.getLatLng();
      if (await speichere('einrichtungen', { ...e, lat, lng })) melde(`${e.name} verschoben`);
      neu();
    });
    if (ansicht.namen) m.bindTooltip(esc(e.name), { permanent: true, direction: 'bottom', offset: [0, 15], className: 'name' });
    m.addTo(schichten.einrichtungen);
    m.getElement().dataset.einr = e.id;
  }
  for (const e of gefiltert()) {
    if (!ansicht[e.art]) continue;
    const w = sp.daten.wildarten.get(e.wildart);
    L.marker([e.lat, e.lng], {
      icon: L.divIcon({ className: '', html: wildMarke(w, e.art) + (e.anzahl > 1 ? `<i class="anzahl">${Number(e.anzahl)}</i>` : ''), iconSize: [30, 30] }),
      title: `${w?.name || '?'} ${datumText(e.zeit)}`, alt: `${e.art === 'strecke' ? 'Strecke' : 'Sichtung'}: ${w?.name || '?'}`
    }).on('click', () => { if (!beschaeftigt()) zeigeEintrag(e.id); }).addTo(schichten.eintraege);
  }
  const t = filterText();
  $('filterzeile').hidden = !t || beschaeftigt();
  $('filterzeile').textContent = t;
  $('karte').classList.toggle('klein', karte.getZoom() < 14);
}
karte.on('zoomend', () => $('karte').classList.toggle('klein', karte.getZoom() < 14));

/* Standort */
let ortPunkt;
function standort() {
  return new Promise((ok, nein) => navigator.geolocation
    ? navigator.geolocation.getCurrentPosition(p => ok({ lat: p.coords.latitude, lng: p.coords.longitude, genau: p.coords.accuracy }),
      f => nein(new Error(f.code === 1 ? 'Der Standort ist für diese App gesperrt. Bitte in den Handy-Einstellungen erlauben.' : 'Standort nicht gefunden. Unter freiem Himmel noch einmal versuchen.')),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 5000 })
    : nein(new Error('Dieses Gerät liefert keinen Standort.')));
}
async function geheZuStandort() {
  melde('Suche Standort …');
  try {
    const p = await standort();
    ortPunkt?.remove();
    ortPunkt = L.layerGroup([
      L.circle(p, { radius: p.genau, color: '#257de0', weight: 1, fillOpacity: .1, interactive: false }),
      L.circleMarker(p, { radius: 8, color: '#fff', weight: 3, fillColor: '#257de0', fillOpacity: 1, interactive: false })
    ]).addTo(karte);
    karte.setView(p, Math.max(karte.getZoom(), 17));
    melde(`Standort auf ${zahl(p.genau)} m genau`);
    return p;
  } catch (f) { melde(f.message, true); }
}

/* Ort wählen: Karte unter das Fadenkreuz schieben */
let waehlt = null, linie = null;
const beschaeftigt = () => !!(waehlt || linie);
function leiste(html) {
  if (html) palette(false);
  $('leiste').innerHTML = html;
  $('leiste').hidden = !html;
  document.body.classList.toggle('arbeitet', !!html);
}
function waehleOrt(text, start) {
  zeigeSeite('karte');
  schliesseBlatt();
  if (start) karte.setView(start, Math.max(karte.getZoom(), 16));
  $('kreuz').hidden = false;
  leiste(`<p>${esc(text)}</p><div class="reihe"><button data-l="ab">Abbrechen</button><button data-l="gps">Mein Standort</button><button class="haupt" data-l="ok">Hier</button></div>`);
  $('filterzeile').hidden = true;
  return new Promise(fertig => {
    waehlt = p => { waehlt = null; $('kreuz').hidden = true; leiste(''); neu(); fertig(p); };
  });
}
$('leiste').addEventListener('click', e => {
  const l = e.target.closest('[data-l]')?.dataset.l;
  if (!l) return;
  if (waehlt) {
    if (l === 'ab') waehlt(null);
    if (l === 'gps') geheZuStandort();
    if (l === 'ok') { const c = karte.getCenter(); waehlt({ lat: c.lat, lng: c.lng }); }
  } else if (linie) linienKnopf(l);
});

/* Symbole aus der Leiste auf die Karte ziehen */
let zieht = false;
function palette(auf) {
  if (auf === !$('palette').hidden) return;
  $('palette').hidden = !auf;
  document.body.classList.toggle('arbeitet', auf);
  if (auf) {
    if (!ansicht.einrichtungen) { ansicht.einrichtungen = true; merke('ansicht', ansicht); }
    $('palette').innerHTML = `<div class="pkopf"><p>Symbol auf die Karte ziehen. Vorhandene kannst du verschieben.</p><button class="haupt" data-p="fertig">Fertig</button></div>
      <div class="pliste">${liste('typen').sort(nachName).map(t => `<button data-typ="${esc(t.id)}">${typMarke(t)}<small>${esc(t.name)}</small></button>`).join('')}</div>`;
  }
  zeichneKarte();
}
async function setzeEinrichtung(typ, o) {
  const e = { id: neueId(), von: sp.ich.uid, typ, zustand: 'gut', lat: o.lat, lng: o.lng, name: freierName(typ) };
  if (await speichere('einrichtungen', e)) melde(`${e.name} gesetzt. Antippen zum Ändern.`);
}
let gezogen = false;
$('palette').addEventListener('pointerdown', e => {
  const knopf = e.target.closest('[data-typ]');
  gezogen = false;
  if (!knopf || e.button) return;
  // Am Handy liegt der Finger auf dem Symbol, deshalb schwebt es dort ein Stück darüber.
  const hoch = e.pointerType === 'mouse' ? 0 : 46, x0 = e.clientX, y0 = e.clientY;
  let bild = null;
  const lauf = ev => {
    if (ev.pointerId !== e.pointerId) return;
    if (!bild) {
      if (Math.hypot(ev.clientX - x0, ev.clientY - y0) < 8) return;
      bild = knopf.querySelector('.einr').cloneNode(true);
      bild.classList.add('schwebt');
      document.body.append(bild);
      gezogen = true;
    }
    bild.style.left = ev.clientX + 'px';
    bild.style.top = ev.clientY - hoch + 'px';
  };
  const ende = ev => {
    if (ev.pointerId !== e.pointerId) return;
    removeEventListener('pointermove', lauf); removeEventListener('pointerup', ende); removeEventListener('pointercancel', ende);
    if (!bild) return;
    bild.remove();
    const x = ev.clientX, y = ev.clientY - hoch, k = $('karte').getBoundingClientRect(), p = $('palette').getBoundingClientRect();
    const aufLeiste = x >= p.left && x <= p.right && y >= p.top && y <= p.bottom;
    if (ev.type === 'pointerup' && !aufLeiste && x >= k.left && x <= k.right && y >= k.top && y <= k.bottom)
      setzeEinrichtung(knopf.dataset.typ, karte.containerPointToLatLng([x - k.left, y - k.top]));
  };
  addEventListener('pointermove', lauf); addEventListener('pointerup', ende); addEventListener('pointercancel', ende);
});
$('palette').addEventListener('click', async e => {
  if (e.target.closest('[data-p=fertig]')) return palette(false);
  const typ = e.target.closest('[data-typ]')?.dataset.typ;
  if (!typ || gezogen) return;
  // Nur angetippt: Ort über das Fadenkreuz wählen.
  const o = await waehleOrt('Schieb die Karte, bis das Kreuz auf der richtigen Stelle liegt.');
  if (o) await setzeEinrichtung(typ, o);
  palette(true);
});

/* Grenze zeichnen und ändern */
const kopie = ps => ps.map(({ lat, lng }) => ({ lat, lng }));
function zeichneGrenze(g) {
  zeigeSeite('karte');
  schliesseBlatt();
  linie = { id: g?.id, g, punkte: g ? kopie(g.punkte) : [], zurueck: [], schicht: L.layerGroup().addTo(karte) };
  if (g) karte.fitBounds(L.polygon(g.punkte).getBounds(), { padding: [40, 40] });
  leiste(`<p id="ltext"></p><div class="reihe"><button data-l="ab">Abbrechen</button><button data-l="zurueck">Rückgängig</button><button data-l="gps">Punkt am Standort</button><button class="haupt" data-l="ok">Fertig</button></div>`);
  zeichneKarte();
  zeichneLinie();
}
function linieAendern(tun) { linie.zurueck.push(kopie(linie.punkte)); tun(linie.punkte); zeichneLinie(); }
function zeichneLinie() {
  const { punkte, schicht } = linie;
  schicht.clearLayers();
  const form = L.polygon(punkte, { color: farbe(linie.g?.farbe || '#e2001a'), weight: 3, fillOpacity: .1, interactive: false }).addTo(schicht);
  const griff = (p, k) => L.marker(p, { draggable: true, icon: L.divIcon({ className: '', html: `<span class="${k}"></span>`, iconSize: [30, 30] }) }).addTo(schicht);
  punkte.forEach((p, i) => {
    let vorher;
    griff(p, 'ecke')
      .on('dragstart', () => { vorher = kopie(punkte); })
      .on('drag', e => { punkte[i] = { lat: e.latlng.lat, lng: e.latlng.lng }; form.setLatLngs(punkte); })
      .on('dragend', () => { linie.zurueck.push(vorher); zeichneLinie(); })
      .on('click', () => linieAendern(ps => ps.splice(i, 1)));
    const q = punkte[(i + 1) % punkte.length];
    if (punkte.length > 2) {
      let ab;
      griff({ lat: (p.lat + q.lat) / 2, lng: (p.lng + q.lng) / 2 }, 'mitte')
        .on('dragstart', e => { ab = kopie(punkte); punkte.splice(i + 1, 0, e.target.getLatLng()); })
        .on('drag', e => { punkte[i + 1] = { lat: e.latlng.lat, lng: e.latlng.lng }; form.setLatLngs(punkte); })
        .on('dragend', () => { linie.zurueck.push(ab); zeichneLinie(); });
    }
  });
  $('ltext').textContent = punkte.length < 3
    ? `Tippe die Grenzpunkte der Reihe nach auf die Karte (${punkte.length} gesetzt).`
    : `${punkte.length} Punkte, ${zahl(flaeche(punkte), 1)} ha. Ziehen verschiebt, Antippen löscht einen Punkt, kleine Punkte fügen einen ein.`;
}
async function linienKnopf(l) {
  if (l === 'ab') return linieZu();
  if (l === 'zurueck' && linie.zurueck.length) { linie.punkte = linie.zurueck.pop(); zeichneLinie(); }
  if (l === 'gps') {
    const p = await geheZuStandort();
    if (p && linie) linieAendern(ps => ps.push({ lat: p.lat, lng: p.lng }));
  }
  if (l === 'ok') {
    if (linie.punkte.length < 3) return melde('Eine Grenze braucht mindestens 3 Punkte.', true);
    const { g } = linie, punkte = kopie(linie.punkte);
    linieZu();
    if (g) { if (await speichere('grenzen', { ...g, punkte })) melde('Grenze gespeichert'); }
    else { // Sofort sichern, damit die Arbeit nicht verloren geht, wenn das Formular geschlossen wird.
      const neueGrenze = { id: neueId(), name: liste('grenzen').length ? 'Weitere Fläche' : 'Reviergrenze', farbe: '#e2001a', punkte };
      if (await speichere('grenzen', neueGrenze)) { melde('Grenze gespeichert'); formGrenze(neueGrenze); }
    }
  }
}
function linieZu() { linie.schicht.remove(); linie = null; leiste(''); neu(); }
karte.on('click', e => {
  if (linie && !linie.g) linieAendern(ps => ps.push({ lat: e.latlng.lat, lng: e.latlng.lng }));
});
karte.on('contextmenu', e => { if (!beschaeftigt() && darfEintragen()) waehleNeu({ lat: e.latlng.lat, lng: e.latlng.lng }); });

function passeAnGrenzen() {
  const g = liste('grenzen');
  if (g.length) karte.fitBounds(L.latLngBounds(g.flatMap(x => x.punkte)), { padding: [20, 20] });
}

$('k-ebenen').innerHTML = svg(BEDIENUNG.ebenen);
$('k-filter').innerHTML = svg(BEDIENUNG.filter);
$('k-symbole').innerHTML = zeichenVon({ symbol: 'kanzel' });
$('k-symbole').onclick = () => palette(true);
$('k-ort').innerHTML = svg(BEDIENUNG.ort);
$('k-neu').innerHTML = svg(BEDIENUNG.plus) + 'Eintragen';
$('k-ort').onclick = geheZuStandort;
$('k-neu').onclick = () => waehleNeu();
$('k-filter').onclick = $('filterzeile').onclick = () => {
  oeffneBlatt('Einträge filtern', `<div class="filter"></div><button class="haupt breit" data-zu>Auf der Karte zeigen</button>`);
  filterFelder(blatt.querySelector('.filter'));
};
$('k-ebenen').onclick = () => {
  const haken = [['flur', 'Flurstücke NRW (nah heranzoomen)'], ['grenzen', 'Reviergrenzen'], ['einrichtungen', 'Einrichtungen'], ['namen', 'Namen der Einrichtungen'], ['sichtung', 'Sichtungen (runde Zeichen)'], ['strecke', 'Strecke (eckige Zeichen)']];
  oeffneBlatt('Karte und Ebenen', `<fieldset><legend>Hintergrund</legend>${Object.entries(GRUND).map(([k, [n]]) => `<label class="wahl"><input type="radio" name="grund" value="${k}"${k === ansicht.grund ? ' checked' : ''}>${n}</label>`).join('')}</fieldset>
    <fieldset><legend>Anzeigen</legend>${haken.map(([k, n]) => `<label class="wahl"><input type="checkbox" name="${k}"${ansicht[k] ? ' checked' : ''}>${n}</label>`).join('')}</fieldset>`);
  blatt.querySelector('.binhalt').onchange = e => {
    e.target.type === 'radio' ? ansicht.grund = e.target.value : ansicht[e.target.name] = e.target.checked;
    merke('ansicht', ansicht);
    setzeGrund();
    zeichneKarte();
  };
};

/* ================= Eintragen ================= */
function waehleNeu(ort) {
  oeffneBlatt('Was möchtest du eintragen?', `<div class="auswahl">
    <button data-n="sichtung"><span class="wild sichtung" style="--f:#257de0">S</span><b>Sichtung</b>Wild gesehen</button>
    <button data-n="strecke"><span class="wild strecke" style="--f:#a3262a">W</span><b>Strecke</b>Wild erlegt</button>
    <button data-n="einrichtung">${typMarke({ symbol: 'kanzel', farbe: '#7a4a1e' })}<b>Einrichtung</b>Kanzel, Kirrung …</button></div>`);
  blatt.querySelector('.auswahl').onclick = async e => {
    const n = e.target.closest('[data-n]')?.dataset.n;
    if (!n) return;
    const o = ort || await waehleOrt('Schieb die Karte, bis das Kreuz auf der richtigen Stelle liegt.');
    if (!o) return;
    n === 'einrichtung' ? formEinrichtung({ ...o }, true) : formEintrag({ art: n, ...o }, true);
  };
}
const ERLEGT = ['Ansitz', 'Pirsch', 'Drückjagd', 'Treibjagd', 'Fallenjagd', 'Baujagd', 'Verkehrsunfall', 'Fallwild'];
function naechste(o, max = 75) {
  let best = null, d = max;
  for (const e of liste('einrichtungen')) { const x = karte.distance(o, e); if (x < d) { d = x; best = e; } }
  return best;
}
const zuletzt = {};
function formEintrag(x, frisch) {
  const arten = liste('wildarten').sort(nachName);
  if (!arten.length) return melde('Leg zuerst unter „Revier“ eine Wildart an.', true);
  // Bewusst nur hier gemerkt: Bei der nächsten Eintragung steht die letzte Wildart schon da.
  const v = { anzahl: 1, zeit: lokalIso(new Date()), wildart: zuletzt.wildart || arten.find(a => a.id === 'reh')?.id || arten[0].id, jaeger: sp.ich.name, ...x };
  if (frisch && v.einrichtung === undefined) v.einrichtung = naechste(v)?.id || '';
  const jaeger = new Set([...sp.mitglieder.values()].map(m => m.name).concat(liste('eintraege').map(e => e.jaeger)).filter(Boolean));
  oeffneBlatt(frisch ? 'Neuer Eintrag' : 'Eintrag ändern', `<form>
    <div class="schalter"><label><input type="radio" name="art" value="sichtung"${v.art === 'sichtung' ? ' checked' : ''}><span>Sichtung</span></label><label><input type="radio" name="art" value="strecke"${v.art === 'strecke' ? ' checked' : ''}><span>Strecke</span></label></div>
    <div class="zwei"><label>Wildart<select name="wildart">${arten.map(a => option(a.id, a.name, v.wildart)).join('')}</select></label>
    <label>Geschlecht / Alter<select name="klasse"></select></label></div>
    <div class="zwei"><label>Anzahl<input name="anzahl" type="number" inputmode="numeric" min="1" max="500" required value="${esc(v.anzahl)}"></label>
    <label>Datum und Uhrzeit<input name="zeit" type="datetime-local" required value="${esc(v.zeit)}"></label></div>
    <div class="zwei"><label><span class="nur-sichtung">Gesehen von</span><span class="nur-strecke">Erlegt von</span><input name="jaeger" list="jaegerliste" maxlength="60" value="${esc(v.jaeger)}"><datalist id="jaegerliste">${[...jaeger].map(j => `<option value="${esc(j)}">`).join('')}</datalist></label>
    <label>Bei Einrichtung<select name="einrichtung">${option('', 'keine', v.einrichtung)}${liste('einrichtungen').sort(nachName).map(e => option(e.id, e.name, v.einrichtung)).join('')}</select></label></div>
    <div class="nur-strecke"><div class="zwei"><label>Wie erlegt<select name="erlegungsart">${option('', 'keine Angabe', v.erlegungsart || '')}${ERLEGT.map(a => option(a, a, v.erlegungsart)).join('')}</select></label>
    <label>Gewicht in kg (gesamt)<input name="gewicht" type="number" inputmode="decimal" step="0.1" min="0" max="5000" value="${esc(v.gewicht)}"></label></div>
    <label>Wildmarke / Ursprungsschein-Nr.<input name="marke" maxlength="40" value="${esc(v.marke)}"></label></div>
    <label>Notiz<textarea name="notiz" rows="2" maxlength="1000">${esc(v.notiz)}</textarea></label>
    <div class="reihe"><button type="button" data-ort>Ort ändern</button><button class="haupt">Speichern</button></div></form>`);
  const f = blatt.querySelector('form');
  const klassen = () => {
    const w = sp.daten.wildarten.get(f.wildart.value), jetzt = f.klasse.value || v.klasse || '';
    const k = String(w?.klassen || '').split(',').map(s => s.trim()).filter(Boolean);
    if (jetzt && f.wildart.value === v.wildart && !k.includes(jetzt)) k.push(jetzt);
    f.klasse.innerHTML = option('', 'keine Angabe', '') + k.map(a => option(a, a, jetzt)).join('');
  };
  const art = () => { f.className = f.elements.art.value; };
  klassen(); art();
  f.wildart.onchange = klassen;
  f.querySelector('.schalter').onchange = art;
  const lese = () => {
    const d = Object.fromEntries(new FormData(f));
    const e = { ...v, ...d, jaeger: d.jaeger.trim(), notiz: d.notiz.trim(), marke: d.marke.trim(), anzahl: Number(d.anzahl) || 1, gewicht: d.gewicht ? Number(d.gewicht) : '' };
    if (e.art === 'sichtung') e.erlegungsart = e.gewicht = e.marke = '';
    return e;
  };
  f.querySelector('[data-ort]').onclick = async () => {
    const e = lese(), o = await waehleOrt('Neuen Ort unter das Kreuz schieben.', e);
    formEintrag(o ? { ...e, ...o } : e, frisch);
  };
  f.onsubmit = async ev => {
    ev.preventDefault();
    const e = lese();
    e.id ??= neueId();
    e.von ??= sp.ich.uid;
    zuletzt.wildart = e.wildart;
    if (await speichere('eintraege', e)) {
      if (!gemeinsam && !sp.ich.name && e.jaeger) sp.meinName(e.jaeger);
      schliesseBlatt();
      melde(!passt(e) ? 'Gespeichert, aber durch den Filter gerade nicht sichtbar' : 'Gespeichert');
    }
  };
}
const zeile = (n, w) => w || w === 0 ? `<dt>${n}</dt><dd>${esc(w)}</dd>` : '';
const route = o => `<a class="knopf" target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=${Number(o.lat)},${Number(o.lng)}">Hinfahren</a>`;
function zeigeEintrag(id) {
  const e = sp.daten.eintraege.get(id);
  if (!e) return;
  const w = sp.daten.wildarten.get(e.wildart);
  oeffneBlatt(`${e.art === 'strecke' ? 'Strecke' : 'Sichtung'}: ${w?.name || 'unbekannt'}`, `<dl>
    ${zeile('Wann', `${datumText(e.zeit)}, ${zeitText(e.zeit)} Uhr`)}${zeile('Anzahl', e.anzahl)}${zeile('Geschlecht / Alter', e.klasse)}
    ${zeile(e.art === 'strecke' ? 'Erlegt von' : 'Gesehen von', e.jaeger)}${zeile('Bei', sp.daten.einrichtungen.get(e.einrichtung)?.name)}
    ${zeile('Wie erlegt', e.erlegungsart)}${zeile('Gewicht', e.gewicht && zahl(e.gewicht, 1) + ' kg')}${zeile('Wildmarke', e.marke)}${zeile('Notiz', e.notiz)}</dl>
    ${e.bild ? '<div class="foto">Bild wird geladen …</div>' : ''}
    <div class="reihe"><button data-a="karte">Auf der Karte</button>${route(e)}${darfAendern(e) ? '<button class="rot" data-a="weg">Löschen</button><button class="haupt" data-a="form">Ändern</button>' : ''}</div>`);
  blatt.querySelector('[data-a=karte]').onclick = () => zeigeAufKarte(e);
  const foto = blatt.querySelector('.foto');
  if (foto) sp.bildHolen(e.bild).catch(() => null).then(d => {
    if (bildOk(d)) foto.innerHTML = `<img src="${d}" alt="Bild der Wildkamera">`;
    else foto.textContent = 'Das Bild ist gerade nicht verfügbar.';
  });
  if (!darfAendern(e)) return;
  blatt.querySelector('[data-a=form]').onclick = () => formEintrag(e);
  zweimal(blatt.querySelector('[data-a=weg]'), () => loesche('eintraege', id));
}
async function loesche(s, id) {
  const bild = s === 'eintraege' && sp.daten.eintraege.get(id)?.bild;
  try {
    await sp.loeschen(s, id);
    if (bild && !liste('eintraege').some(x => x.bild === bild && x.id !== id)) sp.bildLoeschen(bild);
    schliesseBlatt(); melde('Gelöscht'); } catch (f) { sp.beiFehler(f); }
}

/* ================= Wildkamera-Bilder ================= */
const kiSchluessel = () => hole('ki', '');
async function nimmBilder(id, dateien) {
  const e = sp.daten.einrichtungen.get(id), bilder = [...dateien].filter(d => d.type.startsWith('image/')).slice(0, 30);
  if (!e || !darfEintragen()) return;
  if (!bilder.length) return melde('Das war kein Bild. In WhatsApp das Bild kopieren, hier die Einrichtung antippen und Strg+V drücken.', true);
  const arten = liste('wildarten').sort(nachName), ki = kiSchluessel(), jetzt = lokalIso(new Date());
  const auswahl = w => option('', 'nicht eintragen', w) + arten.map(a => option(a.id, a.name, w)).join('');
  const reihe = (t = {}) => `<div class="tier"><select data-f="wildart" aria-label="Wildart">${auswahl(t.wildart || '')}</select><input data-f="anzahl" type="number" inputmode="numeric" min="1" max="500" value="${Number(t.anzahl) || 1}" aria-label="Anzahl">
    <input data-f="klasse" type="hidden" value="${esc(t.klasse)}">${t.klasse || t.hinweis || t.sicher === false ? `<small${t.sicher === false ? ' class="unsicher"' : ''}>${esc([t.sicher === false ? 'unsicher, bitte prüfen' : '', t.klasse, t.hinweis].filter(Boolean).join(' · '))}</small>` : ''}</div>`;
  oeffneBlatt(`Wildkamera: ${e.name}`, `${ki ? '' : '<p>Zum automatischen Auswerten fehlt noch der Claude-Schlüssel (unter „Revier“). Bis dahin wählst du die Wildart selbst.</p>'}
    <form>${bilder.map((b, i) => `<section class="aufnahme" data-i="${i}"><div class="foto"></div><p role="status">${ki ? 'Wird ausgewertet …' : ''}</p><div class="tiere">${ki ? '' : reihe()}</div>
      <button type="button" class="text" data-mehr>Weitere Wildart</button><label>Datum und Uhrzeit<input type="datetime-local" data-f="zeit" required value="${zeitAusName(b.name) || jetzt}"></label></section>`).join('')}
    <button class="haupt breit">Als Sichtung speichern</button></form>`);
  const f = blatt.querySelector('form'), knopf = f.querySelector('button.haupt'), fotos = [];
  f.onclick = ev => { const m = ev.target.closest('[data-mehr]'); if (m) m.previousElementSibling.insertAdjacentHTML('beforeend', reihe()); };
  let offen = bilder.length;
  knopf.disabled = true;
  const eins = async i => {
    const s = f.querySelector(`[data-i="${i}"]`), status = s.querySelector('p');
    try {
      fotos[i] = await alsJpeg(bilder[i], 1100, .75, 600000);
      s.querySelector('.foto').innerHTML = `<img src="${fotos[i]}" alt="Aufnahme ${i + 1}">`;
      if (ki) {
        const a = await werteAus(await alsJpeg(bilder[i], 1600), arten, jetzt.slice(0, 10), ki);
        s.querySelector('.tiere').innerHTML = a.tiere.map(reihe).join('');
        if (a.zeit) s.querySelector('[data-f=zeit]').value = a.zeit;
        if (a.mensch) fotos[i] = null;
        status.textContent = [a.tiere.length ? '' : 'Kein Wild erkannt.', a.zeit ? '' : 'Keine Uhrzeit im Bild gefunden, bitte prüfen.',
          a.mensch ? 'Mensch oder Kennzeichen erkannt: Das Bild selbst wird nicht gespeichert.' : ''].filter(Boolean).join(' ');
      }
    } catch (x) {
      status.textContent = x.name === 'EncodingError' ? 'Das Bild lässt sich nicht öffnen.' : x.message;
      if (!s.querySelector('.tier')) s.querySelector('.tiere').innerHTML = reihe();
    }
    if (!--offen) knopf.disabled = false;
  };
  let naechstes = 0;
  const arbeiter = async () => { while (naechstes < bilder.length && f.isConnected) await eins(naechstes++); };
  for (let n = 0; n < 3; n++) arbeiter();
  f.onsubmit = async ev => {
    ev.preventDefault();
    knopf.disabled = true;
    let n = 0;
    for (const s of f.querySelectorAll('.aufnahme')) {
      const tiere = [...s.querySelectorAll('.tier')].map(t => Object.fromEntries([...t.querySelectorAll('[data-f]')].map(x => [x.dataset.f, x.value]))).filter(t => t.wildart);
      if (!tiere.length) continue;
      const foto = gemeinsam && fotos[s.dataset.i], bild = foto ? neueId() : '';
      if (foto) sp.bildSetzen(bild, foto);
      for (const t of tiere) {
        const klassen = String(sp.daten.wildarten.get(t.wildart)?.klassen || '').split(',').map(k => k.trim());
        if (!await speichere('eintraege', {
          id: neueId(), von: sp.ich.uid, art: 'sichtung', wildart: t.wildart, anzahl: Number(t.anzahl) || 1, klasse: klassen.includes(t.klasse) ? t.klasse : '',
          zeit: s.querySelector('[data-f=zeit]').value, lat: e.lat, lng: e.lng, einrichtung: id, jaeger: 'Wildkamera', bild
        })) { knopf.disabled = false; return; }
        n++;
      }
    }
    if (n) schliesseBlatt(); else knopf.disabled = false;
    melde(n ? `${mz(n, 'Sichtung', 'Sichtungen')} bei ${e.name} gespeichert` : 'Es ist noch keine Wildart ausgewählt.', !n);
  };
}
// Bilder aus WhatsApp oder dem Explorer auf eine Einrichtung ziehen
const vonAussen = e => [...(e.dataTransfer?.types || [])].some(t => t === 'Files' || t === 'text/uri-list');
function einrichtungBei(x, y) {
  if (blatt.open) return blatt.dataset.einr || null;
  let best = null, d = 45;
  for (const m of document.querySelectorAll('#karte [data-einr]')) {
    const r = m.getBoundingClientRect(), a = Math.hypot(r.x + r.width / 2 - x, r.y + r.height / 2 - y);
    if (a < d) { d = a; best = m.dataset.einr; }
  }
  return seite === 'karte' ? best : null;
}
function markiere(id) {
  document.querySelectorAll('#karte .ziel').forEach(m => { if (m.dataset.einr !== id) m.classList.remove('ziel'); });
  if (id) document.querySelector(`#karte [data-einr="${CSS.escape(id)}"]`)?.classList.add('ziel');
}
addEventListener('dragover', e => {
  if (!vonAussen(e)) return;
  e.preventDefault();
  const id = tor.hidden && darfEintragen() ? einrichtungBei(e.clientX, e.clientY) : null;
  e.dataTransfer.dropEffect = id ? 'copy' : 'none';
  markiere(id);
});
addEventListener('dragleave', e => { if (!e.relatedTarget) markiere(null); });
addEventListener('drop', e => {
  if (!vonAussen(e)) return;
  e.preventDefault();
  markiere(null);
  const id = tor.hidden ? einrichtungBei(e.clientX, e.clientY) : null;
  if (id) nimmBilder(id, e.dataTransfer.files);
});
addEventListener('paste', e => {
  const bilder = [...(e.clipboardData?.files || [])].filter(d => d.type.startsWith('image/'));
  if (!bilder.length || !tor.hidden) return;
  e.preventDefault();
  if (blatt.open && blatt.dataset.einr) nimmBilder(blatt.dataset.einr, bilder);
  else melde('Klick zuerst die Einrichtung an, dann noch einmal Strg+V.', true);
});

function zeigeAufKarte(o) { schliesseBlatt(); zeigeSeite('karte'); karte.setView(o, Math.max(karte.getZoom(), 17)); }

const ZUSTAND = { gut: 'in Ordnung', mangel: 'Mangel', gesperrt: 'gesperrt' };
function zeigeEinrichtung(id) {
  const e = sp.daten.einrichtungen.get(id);
  if (!e) return;
  const t = sp.daten.typen.get(e.typ), hier = liste('eintraege').filter(x => x.einrichtung === id);
  const st = a => hier.filter(x => x.art === a).reduce((s, x) => s + x.anzahl, 0);
  oeffneBlatt(e.name, `<dl>${zeile('Art', t?.name)}${zeile('Zustand', ZUSTAND[e.zustand] || ZUSTAND.gut)}${zeile('Zuletzt geprüft', datumText(e.geprueft))}
    ${zeile('Gesehen', st('sichtung') + ' Stück')}${zeile('Strecke', st('strecke') + ' Stück')}${zeile('Notiz', e.notiz)}</dl>
    ${hier.length ? `<button class="breit" data-a="liste">Alle ${hier.length} Einträge von hier</button>` : ''}
    ${darfEintragen() ? `<div class="reihe"><button class="haupt" data-a="sichtung">Sichtung hier</button><button class="haupt" data-a="strecke">Strecke hier</button></div><label class="knopf breit">Wildkamera-Bilder auswerten<input type="file" accept="image/*" multiple hidden></label>` : ''}
    <div class="reihe"><button data-a="karte">Auf der Karte</button>${route(e)}${darfAendern(e) ? '<button class="rot" data-a="weg">Löschen</button>' : ''}${darfEintragen() ? '<button data-a="form">Ändern</button>' : ''}</div>`);
  blatt.querySelector('.binhalt').onclick = ev => {
    const a = ev.target.closest('[data-a]')?.dataset.a;
    if (a === 'sichtung' || a === 'strecke') formEintrag({ art: a, lat: e.lat, lng: e.lng, einrichtung: id }, true);
    if (a === 'liste') {
      Object.assign(filter, { zeitraum: 'alle', wildart: '', jaeger: '', einrichtung: id });
      if (tab.was === 'einrichtungen') tab.was = 'sichtung';
      if (!hier.some(x => x.art === tab.was)) tab.was = tab.was === 'sichtung' ? 'strecke' : 'sichtung';
      schliesseBlatt(); zeigeSeite('tabelle'); neu();
    }
    if (a === 'karte') zeigeAufKarte(e);
    if (a === 'form') formEinrichtung(e);
  };
  blatt.dataset.einr = id;
  const wahl = blatt.querySelector('input[type=file]');
  if (wahl) wahl.onchange = () => nimmBilder(id, wahl.files);
  zweimal(blatt.querySelector('[data-a=weg]'), () => loesche('einrichtungen', id));
}
const freierName = (typ, id) => `${sp.daten.typen.get(typ).name} ${liste('einrichtungen').filter(y => y.typ === typ && y.id !== id).length + 1}`;
function formEinrichtung(x, frisch) {
  const typen = liste('typen').sort(nachName);
  if (!typen.length) return melde('Leg zuerst unter „Revier“ ein Symbol an.', true);
  const v = { typ: zuletzt.typ && sp.daten.typen.has(zuletzt.typ) ? zuletzt.typ : typen[0].id, zustand: 'gut', ...x };
  oeffneBlatt(frisch ? 'Neue Einrichtung' : 'Einrichtung ändern', `<form>
    <fieldset><legend>Art</legend><div class="symbolwahl">${typen.map(t => `<label title="${esc(t.name)}"><input type="radio" name="typ" value="${esc(t.id)}"${t.id === v.typ ? ' checked' : ''}>${typMarke(t)}<small>${esc(t.name)}</small></label>`).join('')}</div></fieldset>
    <label>Name<input name="name" maxlength="60" value="${esc(v.name)}" placeholder="z. B. Kanzel am Eichenschlag"></label>
    <div class="zwei"><label>Zustand<select name="zustand">${Object.entries(ZUSTAND).map(([k, n]) => option(k, n, v.zustand)).join('')}</select></label>
    <label>Zuletzt geprüft<input type="date" name="geprueft" value="${esc(v.geprueft)}"></label></div>
    <label>Notiz<textarea name="notiz" rows="2" maxlength="1000">${esc(v.notiz)}</textarea></label>
    <div class="reihe"><button type="button" data-ort>Ort ändern</button><button class="haupt">Speichern</button></div></form>`);
  const f = blatt.querySelector('form');
  const lese = () => { const d = Object.fromEntries(new FormData(f)); return { ...v, ...d, name: d.name.trim(), notiz: d.notiz.trim() }; };
  f.querySelector('[data-ort]').onclick = async () => {
    const e = lese(), o = await waehleOrt('Neuen Ort unter das Kreuz schieben.', e);
    formEinrichtung(o ? { ...e, ...o } : e, frisch);
  };
  f.onsubmit = async ev => {
    ev.preventDefault();
    const e = lese();
    e.id ??= neueId();
    e.von ??= sp.ich.uid;
    if (!e.name) e.name = freierName(e.typ, e.id);
    zuletzt.typ = e.typ;
    if (await speichere('einrichtungen', e)) { schliesseBlatt(); melde('Gespeichert'); }
  };
}

/* ================= Filter ================= */
const filter = { zeitraum: 'alle', von: '', bis: '', wildart: '', jaeger: '', einrichtung: '' };
const jagdjahr = z => Number(z.slice(0, 4)) - (z.slice(5, 7) < '04' ? 1 : 0);
const jahrName = j => `Jagdjahr ${j}/${zwei((j + 1) % 100)}`;
function grenzenZeit() {
  if (/^\d{4}$/.test(filter.zeitraum)) return [`${filter.zeitraum}-04-01`, `${Number(filter.zeitraum) + 1}-03-31`];
  if (filter.zeitraum === '30') return [lokalIso(new Date(Date.now() - 30 * 864e5)).slice(0, 10), ''];
  if (filter.zeitraum === 'frei') return [filter.von, filter.bis];
  return ['', ''];
}
function passt(e, [von, bis] = grenzenZeit()) {
  const tag = e.zeit.slice(0, 10);
  return (!von || tag >= von) && (!bis || tag <= bis) && (!filter.wildart || e.wildart === filter.wildart)
    && (!filter.jaeger || e.jaeger === filter.jaeger) && (!filter.einrichtung || e.einrichtung === filter.einrichtung);
}
const gefiltert = () => { const g = grenzenZeit(); return liste('eintraege').filter(e => passt(e, g)); };
function filterText() {
  const [von, bis] = grenzenZeit(), t = [];
  if (/^\d{4}$/.test(filter.zeitraum)) t.push(jahrName(Number(filter.zeitraum)));
  else if (filter.zeitraum === '30') t.push('letzte 30 Tage');
  else if (von || bis) t.push(`${datumText(von)} bis ${datumText(bis) || 'heute'}`);
  if (filter.wildart) t.push(sp.daten.wildarten.get(filter.wildart)?.name);
  if (filter.jaeger) t.push(filter.jaeger);
  if (filter.einrichtung) t.push(sp.daten.einrichtungen.get(filter.einrichtung)?.name);
  return t.length ? 'Filter: ' + t.join(', ') : '';
}
function filterFelder(ziel) {
  const jahre = [...new Set([jagdjahr(lokalIso(new Date())), ...liste('eintraege').map(e => jagdjahr(e.zeit))])].sort((a, b) => b - a);
  const jaeger = [...new Set(liste('eintraege').map(e => e.jaeger).filter(Boolean))].sort();
  ziel.innerHTML = `<label>Zeitraum<select name="zeitraum">${option('alle', 'Alles', filter.zeitraum)}${option('30', 'Letzte 30 Tage', filter.zeitraum)}${jahre.map(j => option(String(j), jahrName(j), filter.zeitraum)).join('')}${option('frei', 'Von … bis …', filter.zeitraum)}</select></label>
    ${filter.zeitraum === 'frei' ? `<label>Von<input type="date" name="von" value="${filter.von}"></label><label>Bis<input type="date" name="bis" value="${filter.bis}"></label>` : ''}
    <label>Wildart<select name="wildart">${option('', 'Alle', filter.wildart)}${liste('wildarten').sort(nachName).map(w => option(w.id, w.name, filter.wildart)).join('')}</select></label>
    <label>Jäger<select name="jaeger">${option('', 'Alle', filter.jaeger)}${jaeger.map(j => option(j, j, filter.jaeger)).join('')}</select></label>
    <label>Einrichtung<select name="einrichtung">${option('', 'Alle', filter.einrichtung)}${liste('einrichtungen').sort(nachName).map(e => option(e.id, e.name, filter.einrichtung)).join('')}</select></label>`;
  ziel.onchange = e => {
    filter[e.target.name] = e.target.value;
    if (e.target.name === 'zeitraum') filterFelder(ziel);
    neu();
  };
}

/* ================= Tabellen ================= */
const tab = { was: 'sichtung', sort: { sichtung: ['zeit', -1], strecke: ['zeit', -1], einrichtungen: ['name', 1] } };
const wildName = e => sp.daten.wildarten.get(e.wildart)?.name || 'unbekannt';
const einrName = e => sp.daten.einrichtungen.get(e.einrichtung)?.name || '';
const ort = e => `${e.lat.toFixed(5)}, ${e.lng.toFixed(5)}`;
// Spalte: [Schlüssel, Überschrift, Anzeige, Sortierwert (sonst Anzeige), rechtsbündig]
const GEMEINSAME = [
  ['zeit', 'Datum', e => datumText(e.zeit), e => e.zeit], ['uhr', 'Uhrzeit', e => zeitText(e.zeit)],
  ['wildart', 'Wildart', wildName], ['klasse', 'Geschlecht / Alter', e => e.klasse || ''],
  ['anzahl', 'Anzahl', e => zahl(e.anzahl), e => e.anzahl, 1], ['jaeger', 'Jäger', e => e.jaeger || ''], ['einr', 'Einrichtung', einrName]
];
const ENDE = [['notiz', 'Notiz', e => e.notiz || ''], ['ort', 'Koordinaten', ort]];
const SPALTEN = {
  sichtung: [...GEMEINSAME, ...ENDE],
  strecke: [...GEMEINSAME, ['erlegungsart', 'Wie erlegt', e => e.erlegungsart || ''],
    ['gewicht', 'Gewicht kg', e => e.gewicht ? zahl(e.gewicht, 1) : '', e => e.gewicht || 0, 1], ['marke', 'Wildmarke', e => e.marke || ''], ...ENDE],
  einrichtungen: [['name', 'Name', e => e.name], ['typ', 'Art', e => sp.daten.typen.get(e.typ)?.name || ''],
    ['zustand', 'Zustand', e => ZUSTAND[e.zustand] || ZUSTAND.gut], ['geprueft', 'Geprüft', e => datumText(e.geprueft), e => e.geprueft || ''],
    ['ges', 'Gesehen', e => zahl(e.gesehen), e => e.gesehen, 1], ['str', 'Strecke', e => zahl(e.strecke), e => e.strecke, 1], ...ENDE]
};
function zeilenFuer(was) {
  let z;
  if (was === 'einrichtungen') {
    const n = {};
    for (const e of gefiltert()) if (e.einrichtung) { n[e.einrichtung] ??= { sichtung: 0, strecke: 0 }; n[e.einrichtung][e.art] += e.anzahl; }
    z = liste('einrichtungen').map(e => ({ ...e, gesehen: n[e.id]?.sichtung || 0, strecke: n[e.id]?.strecke || 0 }));
  } else z = gefiltert().filter(e => e.art === was);
  const [k, r] = tab.sort[was], s = SPALTEN[was].find(c => c[0] === k), wert = s[3] || s[2];
  return z.sort((a, b) => {
    const x = wert(a), y = wert(b);
    return r * (typeof x === 'number' ? x - y : x.localeCompare(y, 'de', { numeric: true }));
  });
}
function baueTabelle() {
  $('s-tabelle').innerHTML = `<div class="schalter" id="t-was">${[['sichtung', 'Sichtungen'], ['strecke', 'Strecke'], ['einrichtungen', 'Einrichtungen']].map(([k, n]) => `<label><input type="radio" name="twas" value="${k}"${k === tab.was ? ' checked' : ''}><span>${n}</span></label>`).join('')}</div>
    <div class="filter"></div><div class="reihe oben"><p id="t-summe"></p><button id="t-csv">Als Excel-Tabelle</button></div><div id="t-inhalt" class="scroll"></div>`;
  filterFelder($('s-tabelle').querySelector('.filter'));
  $('t-was').onchange = e => { tab.was = e.target.value; fuelleTabelle(); };
  $('t-csv').onclick = () => {
    const sp2 = SPALTEN[tab.was];
    // Führendes = + - @ würde Excel als Formel ausführen.
    const feld = t => `"${String(t).replace(/^([=+\-@\t\r])/, "'$1").replace(/"/g, '""')}"`;
    const text = [sp2.map(s => feld(s[1])), ...zeilenFuer(tab.was).map(z => sp2.map(s => feld(s[2](z))))].map(r => r.join(';')).join('\r\n');
    lade(`${tab.was}-${lokalIso(new Date()).slice(0, 10)}.csv`, '\ufeff' + text, 'text/csv');
  };
  $('t-inhalt').onclick = e => {
    const k = e.target.closest('[data-s]')?.dataset.s;
    if (k) {
      const s = tab.sort[tab.was];
      tab.sort[tab.was] = [k, s[0] === k ? -s[1] : 1];
      return fuelleTabelle();
    }
    const id = e.target.closest('tr[data-id]')?.dataset.id;
    if (id) tab.was === 'einrichtungen' ? zeigeEinrichtung(id) : zeigeEintrag(id);
  };
  fuelleTabelle();
}
function fuelleTabelle() {
  const z = zeilenFuer(tab.was), s = SPALTEN[tab.was], [k, r] = tab.sort[tab.was];
  const summe = f => z.reduce((a, e) => a + (e[f] || 0), 0);
  $('t-summe').textContent = tab.was === 'einrichtungen' ? `${zahl(z.length)} Einrichtungen`
    : `${mz(z.length, 'Eintrag', 'Einträge')}, ${zahl(summe('anzahl'))} Stück${tab.was === 'strecke' && summe('gewicht') ? `, ${zahl(summe('gewicht'), 1)} kg` : ''}`;
  $('t-csv').hidden = !z.length;
  $('t-inhalt').innerHTML = !z.length ? `<p class="leer">Noch nichts da. Auf der Karte mit „Eintragen“ anlegen${filterText() ? ' oder den Filter weiter fassen' : ''}.</p>`
    : `<table><thead><tr>${s.map(c => `<th${c[4] ? ' class="r"' : ''} aria-sort="${c[0] === k ? (r > 0 ? 'ascending' : 'descending') : 'none'}"><button data-s="${c[0]}">${c[1]}${c[0] === k ? (r > 0 ? ' ▲' : ' ▼') : ''}</button></th>`).join('')}</tr></thead>
      <tbody>${z.map(e => `<tr data-id="${esc(e.id)}">${s.map((c, i) => `<td${c[4] ? ' class="r"' : ''}>${i ? esc(c[2](e)) : `<button>${esc(c[2](e))}</button>`}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
}
function lade(name, inhalt, typ) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([inhalt], { type: typ + ';charset=utf-8' }));
  a.download = name;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}

/* ================= Auswertung ================= */
let mass = 'sichtung';
const MONATE = ['Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez', 'Jan', 'Feb', 'Mär'];
function baueAuswertung() {
  $('s-auswertung').innerHTML = `<div class="schalter" id="a-mass"><label><input type="radio" name="amass" value="sichtung"${mass === 'sichtung' ? ' checked' : ''}><span>Sichtungen</span></label><label><input type="radio" name="amass" value="strecke"${mass === 'strecke' ? ' checked' : ''}><span>Strecke</span></label></div>
    <div class="filter"></div><div id="a-inhalt"></div>`;
  filterFelder($('s-auswertung').querySelector('.filter'));
  $('a-mass').onchange = e => { mass = e.target.value; fuelleAuswertung(); };
  $('a-inhalt').onclick = e => {
    if (!e.target.closest('[data-karte]')) return;
    ansicht.sichtung = mass === 'sichtung';
    ansicht.strecke = mass === 'strecke';
    merke('ansicht', ansicht);
    zeigeSeite('karte');
    zeichneKarte();
    const o = gefiltert().filter(x => x.art === mass);
    karte.fitBounds(L.latLngBounds(o.map(x => [x.lat, x.lng])), { padding: [50, 50], maxZoom: 17 });
  };
  fuelleAuswertung();
}
function gruppen(es, f) {
  const m = new Map();
  for (const e of es) { const k = f(e); m.set(k, (m.get(k) || 0) + e.anzahl); }
  return [...m].sort((a, b) => b[1] - a[1]);
}
const balken = (titel, daten) => {
  const max = Math.max(...daten.map(d => d[1]));
  return `<section class="kasten"><h3>${titel}</h3>${daten.map(([n, w]) => `<div class="balken" data-tipp="${esc(n)}: ${zahl(w)} Stück"><span>${esc(n)}</span><i><b style="width:${w / max * 100}%"></b></i><em>${zahl(w)}</em></div>`).join('')}</section>`;
};
const saeulen = (titel, daten, jede) => {
  const max = Math.max(...daten.map(d => d[1]));
  return `<section class="kasten"><h3>${titel}</h3><div class="saeulen">${daten.map(([n, w, lang], i) => `<div data-tipp="${esc(lang || n)}: ${zahl(w)} Stück"><i><b style="height:${w / max * 100}%">${w === max ? `<em>${zahl(w)}</em>` : ''}</b></i><span>${i % jede ? '' : esc(n)}</span></div>`).join('')}</div></section>`;
};
function fuelleAuswertung() {
  const alle = gefiltert(), es = alle.filter(e => e.art === mass), ziel = $('a-inhalt');
  ziel.className = mass;
  if (!es.length) { ziel.innerHTML = `<p class="leer">Für diese Auswahl gibt es noch keine ${mass === 'strecke' ? 'Strecke' : 'Sichtungen'}.</p>`; return; }
  const stueck = es.reduce((s, e) => s + e.anzahl, 0), kg = es.reduce((s, e) => s + (e.gewicht || 0), 0);
  const std = Array.from({ length: 24 }, (_, h) => [h, 0, `${h} bis ${h + 1} Uhr`]);
  const mon = MONATE.map(m => [m, 0]);
  for (const e of es) { std[Number(e.zeit.slice(11, 13))][1] += e.anzahl; mon[(Number(e.zeit.slice(5, 7)) + 8) % 12][1] += e.anzahl; }
  const orte = gruppen(es, e => einrName(e) || 'ohne Einrichtung');
  const nachWild = gruppen(es, wildName);
  const top = [...std].sort((a, b) => b[1] - a[1])[0];
  const kachelBox = (w, t) => `<div><strong>${esc(w)}</strong><span>${t}</span></div>`;
  // Je Wildart: gesehen, erlegt, häufigste Stunde der Sichtungen, zuletzt gesehen
  const zeilen = gruppen(alle, e => e.wildart).map(([id]) => {
    const w = alle.filter(e => e.wildart === id), s = w.filter(e => e.art === 'sichtung');
    const sum = a => w.filter(e => e.art === a).reduce((x, e) => x + e.anzahl, 0);
    const h = gruppen(s, e => Number(e.zeit.slice(11, 13)))[0];
    const letzte = s.map(e => e.zeit).sort().pop();
    return [sp.daten.wildarten.get(id)?.name || 'unbekannt', zahl(sum('sichtung')), zahl(sum('strecke')), h ? `${h[0]} bis ${h[0] + 1} Uhr` : '', letzte ? datumText(letzte) : ''];
  });
  ziel.innerHTML = `<div class="zahlen">${kachelBox(zahl(stueck), mass === 'strecke' ? 'Stück erlegt' : 'Stück gesehen')}${kachelBox(nachWild[0][0], 'häufigste Wildart')}${kachelBox(`${top[0]} bis ${top[0] + 1} Uhr`, 'stärkste Stunde')}${mass === 'strecke' && kg ? kachelBox(`${zahl(kg, 1)} kg`, 'Gesamtgewicht') : ''}</div>
    <button class="haupt breit" data-karte>Diese Auswahl auf der Karte zeigen</button>
    <div class="raster">${balken('Nach Wildart', nachWild)}${balken('Nach Ort', orte.slice(0, 12))}${saeulen('Nach Uhrzeit', std, 3)}${saeulen('Nach Monat (Jagdjahr)', mon, 1)}</div>
    <section class="kasten"><h3>Übersicht je Wildart</h3><div class="scroll"><table><thead><tr><th>Wildart</th><th class="r">Gesehen</th><th class="r">Strecke</th><th>Beste Zeit</th><th>Zuletzt gesehen</th></tr></thead><tbody>${zeilen.map(z => `<tr>${z.map((t, i) => `<td${i === 1 || i === 2 ? ' class="r"' : ''}>${esc(t)}</td>`).join('')}</tr>`).join('')}</tbody></table></div></section>`;
}
document.addEventListener('pointermove', zeigeTipp);
document.addEventListener('pointerdown', zeigeTipp);
function zeigeTipp(e) {
  const t = e.target.closest?.('[data-tipp]'), k = $('tipp');
  k.hidden = !t;
  if (!t) return;
  k.textContent = t.dataset.tipp;
  k.style.left = Math.min(e.clientX + 12, innerWidth - k.offsetWidth - 8) + 'px';
  k.style.top = Math.max(8, e.clientY - 40) + 'px';
}

/* ================= Revier (Einstellungen) ================= */
const ROLLEN = { leiter: 'Leiter: darf alles', jaeger: 'Jäger: darf eintragen', gast: 'Gast: darf nur ansehen' };
function baueRevier() {
  const l = istLeiter(), z = $('s-revier');
  const punkt = (s, id, bild, name, info) => `<li><button data-o="${s}" data-id="${esc(id)}"${l ? '' : ' disabled'}>${bild}<span>${esc(name)}<small>${esc(info)}</small></span></button></li>`;
  const n = (s, f, id) => liste(s).filter(e => e[f] === id).length;
  z.innerHTML = `<div class="raster">
  <section class="kasten"><h3>Grenzen</h3>
    <ul class="punkte">${liste('grenzen').sort(nachName).map(g => punkt('grenzen', g.id, `<i class="farbe" style="--f:${farbe(g.farbe)}"></i>`, g.name, `${zahl(flaeche(g.punkte), 1)} ha`)).join('') || '<li class="leer">Noch keine Grenze eingezeichnet.</li>'}</ul>
    ${l ? `<div class="reihe"><label class="knopf">Google-Karte einlesen<input type="file" id="r-datei" accept=".gpx,.kml,.kmz,.geojson,.json,application/gpx+xml,application/vnd.google-earth.kml+xml" hidden></label><button class="haupt" data-r="grenze">Grenze zeichnen</button></div><p class="klein">Aus Google My Maps: im Menü der Karte „In KML/KMZ exportieren“, dann hier einlesen. Grenzen und Punkte kommen mit. GPX und GeoJSON gehen auch.</p>` : ''}</section>
  <section class="kasten"><h3>Jagdfreunde</h3>${gemeinsam ? `
    <ul class="punkte">${[...sp.mitglieder.values()].sort(nachName).map(m => `<li><button data-o="mitglied" data-id="${esc(m.id)}"${l && m.id !== sp.ich.uid ? '' : ' disabled'}><span>${esc(m.name)}${m.id === sp.ich.uid ? ' (du)' : ''}<small>${esc(ROLLEN[m.rolle])}</small></span></button></li>`).join('')}</ul>
    ${l ? '<button class="haupt breit" data-r="einladen">Jagdfreund einladen</button>' : ''}` : `<p>Im Moment speichert die App nur auf diesem Gerät. Damit Jagdfreunde mitmachen können, muss die gemeinsame Datenbank verbunden werden.</p><label>Dein Name<input id="r-meinname" maxlength="60" value="${esc(sp.ich.name)}"></label>`}</section>
  <section class="kasten"><h3>Einrichtungen und Symbole</h3><ul class="punkte zweispaltig">${liste('typen').sort(nachName).map(t => punkt('typen', t.id, typMarke(t), t.name, `${n('einrichtungen', 'typ', t.id)} im Revier`)).join('')}</ul>
    ${l ? '<button class="haupt breit" data-r="typ">Neues Symbol</button>' : ''}</section>
  <section class="kasten"><h3>Wildarten</h3><ul class="punkte zweispaltig">${liste('wildarten').sort(nachName).map(w => punkt('wildarten', w.id, wildMarke(w), w.name, mz(n('eintraege', 'wildart', w.id), 'Eintrag', 'Einträge'))).join('')}</ul>
    ${l ? '<button class="haupt breit" data-r="wildart">Neue Wildart</button>' : ''}</section>
  ${darfEintragen() ? `<section class="kasten"><h3>Wildkamera-Bilder</h3><p>Bilder aus WhatsApp am PC auf eine Einrichtung ziehen. Am Handy die Einrichtung antippen und „Wildkamera-Bilder auswerten“ wählen.</p>
    ${kiSchluessel() ? '<p>Automatische Auswertung ist an.</p><button class="breit" data-r="kiweg">Schlüssel von diesem Gerät entfernen</button>'
    : '<form id="r-ki"><label>Claude-Schlüssel<input type="password" name="ki" required autocomplete="off" pattern="\\s*sk-ant-.+" title="Der Schlüssel beginnt mit sk-ant-"></label><button class="breit">Auswertung einschalten</button></form>'}
    <p class="klein">Der Schlüssel bleibt nur auf diesem Gerät. Zum Auswerten gehen die Bilder an Anthropic, den Anbieter von Claude.</p></section>` : ''}
  <section class="kasten"><h3>Ohne Empfang</h3><p>Karten, die du einmal angesehen hast, bleiben auf dem Gerät. Du kannst das ganze Revier auch auf einmal laden, am besten im WLAN.</p><button class="breit" data-r="offline">Karte vom Revier laden</button></section>
  <section class="kasten"><h3>Revier und Daten</h3>${l ? `<form id="r-name"><label>Name des Reviers<input name="name" maxlength="60" required value="${esc(sp.name)}"></label><button class="breit">Namen speichern</button></form>` : ''}
    <button class="breit" data-r="sichern">Sicherung herunterladen</button>
    ${l ? '<label class="knopf breit">Sicherung einspielen<input type="file" id="r-sicherung" accept=".json" hidden></label>' : ''}
    ${gemeinsam ? `<button class="breit" data-r="wechsel">Anderes Revier</button><button class="breit" data-r="ab">Abmelden</button>` : ''}</section></div>`;
  if ($('r-name')) $('r-name').onsubmit = e => {
    e.preventDefault();
    sp.umbenennen(e.target.elements.name.value.trim()).then(() => melde('Name gespeichert'), sp.beiFehler);
  };
  if ($('r-ki')) $('r-ki').onsubmit = e => {
    e.preventDefault();
    merke('ki', e.target.elements.ki.value.trim());
    baueRevier();
    melde('Automatische Auswertung ist an');
  };
  if ($('r-meinname')) $('r-meinname').onchange = e => sp.meinName(e.target.value.trim());
  if ($('r-datei')) $('r-datei').onchange = e => liesGrenze(e.target.files[0]);
  if ($('r-sicherung')) $('r-sicherung').onchange = e => liesSicherung(e.target.files[0]);
}
$('s-revier').addEventListener('click', async e => {
  const o = e.target.closest('[data-o]');
  if (o) {
    const { o: s, id } = o.dataset;
    if (s === 'mitglied') return formMitglied(sp.mitglieder.get(id));
    const x = sp.daten[s].get(id);
    return s === 'grenzen' ? formGrenze(x) : s === 'typen' ? formTyp(x) : formWildart(x);
  }
  switch (e.target.closest('[data-r]')?.dataset.r) {
    case 'grenze': return zeichneGrenze();
    case 'typ': return formTyp();
    case 'wildart': return formWildart();
    case 'einladen': return formEinladung();
    case 'offline': return ladeKarten();
    case 'sichern': return lade(`revier-sicherung-${lokalIso(new Date()).slice(0, 10)}.json`, JSON.stringify(sp.alles()), 'application/json');
    case 'kiweg': merke('ki', ''); return baueRevier();
    case 'wechsel': merke('aktiv', null); sp.schliessen(); return zeigeRevierwahl();
    case 'ab': merke('aktiv', null); return sp.abmelden();
  }
});

function formGrenze(g) {
  
  oeffneBlatt('Grenze', `<form><p>${zahl(flaeche(g.punkte), 1)} ha, ${g.punkte.length} Punkte</p>
    <div class="zwei"><label>Name<input name="name" required maxlength="60" value="${esc(g.name)}"></label><label>Farbe<input type="color" name="farbe" value="${farbe(g.farbe)}"></label></div>
    <div class="reihe"><button type="button" class="rot" data-a="weg">Löschen</button><button type="button" data-a="linie">Verlauf ändern</button><button class="haupt">Speichern</button></div></form>`);
  const f = blatt.querySelector('form');
  f.onsubmit = async e => {
    e.preventDefault();
    if (await speichere('grenzen', { ...g, name: f.elements.name.value.trim(), farbe: f.farbe.value })) { schliesseBlatt(); melde('Grenze gespeichert'); }
  };
  f.querySelector('[data-a=linie]').onclick = () => zeichneGrenze(sp.daten.grenzen.get(g.id));
  zweimal(f.querySelector('[data-a=weg]'), () => loesche('grenzen', g.id));
}
/** Holt die KML-Datei aus einem KMZ (Zip), wie Google Maps es ausgibt. */
async function kmlAusKmz(puffer) {
  const v = new DataView(puffer), text = new TextDecoder();
  let ende = puffer.byteLength - 22;
  while (ende >= 0 && v.getUint32(ende, true) !== 0x06054b50) ende--;
  if (ende < 0) throw new Error();
  let p = v.getUint32(ende + 16, true);
  for (let i = v.getUint16(ende + 10, true); i--;) {
    const art = v.getUint16(p + 10, true), laenge = v.getUint32(p + 20, true), n = v.getUint16(p + 28, true), start = v.getUint32(p + 42, true);
    if (/\.kml$/i.test(text.decode(new Uint8Array(puffer, p + 46, n)))) {
      const roh = new Blob([new Uint8Array(puffer, start + 30 + v.getUint16(start + 26, true) + v.getUint16(start + 28, true), laenge)]);
      return art === 8 ? new Response(roh.stream().pipeThrough(new DecompressionStream('deflate-raw'))).text() : roh.text();
    }
    p += 46 + n + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
  }
  throw new Error();
}
/** Liest GPX, KML und GeoJSON: Flächen und Linien als [{name, punkte}], Punkte als [{name, notiz, gruppe, lat, lng}]. */
function liesGeo(text) {
  const linien = [], punkte = [];
  const paare = ps => ps.map(([lng, lat]) => ({ lat: Number(lat), lng: Number(lng) }));
  const linie = (name, ps) => linien.push({ name, punkte: ps });
  if (/^\s*\{/.test(text)) {
    const lauf = (g, name = '') => {
      if (!g) return;
      if (g.features) g.features.forEach(f => lauf(f));
      else if (g.type === 'Feature') lauf(g.geometry, String(g.properties?.name || ''));
      else if (g.geometries) g.geometries.forEach(x => lauf(x, name));
      else if (g.type === 'Polygon') linie(name, paare(g.coordinates[0]));
      else if (g.type === 'MultiPolygon') g.coordinates.forEach(p => linie(name, paare(p[0])));
      else if (g.type === 'LineString') linie(name, paare(g.coordinates));
      else if (g.type === 'MultiLineString') g.coordinates.forEach(p => linie(name, paare(p)));
      else if (g.type === 'Point') punkte.push({ name, ...paare([g.coordinates])[0] });
    };
    lauf(JSON.parse(text));
    return { linien, punkte };
  }
  const x = new DOMParser().parseFromString(text, 'text/xml');
  if (x.querySelector('parsererror')) throw new Error();
  const alle = (e, t) => [...e.getElementsByTagNameNS('*', t)];
  const kind = (e, t) => [...(e?.children || [])].find(k => k.localName === t)?.textContent.trim() || '';
  const koord = e => paare(e.textContent.trim().split(/\s+/).map(s => s.split(',')));
  for (const pm of alle(x, 'Placemark')) {
    const name = kind(pm, 'name');
    for (const pg of alle(pm, 'Polygon')) { const k = alle(alle(pg, 'outerBoundaryIs')[0] || pg, 'coordinates')[0]; if (k) linie(name, koord(k)); }
    for (const ls of alle(pm, 'LineString')) { const k = alle(ls, 'coordinates')[0]; if (k) linie(name, koord(k)); }
    for (const pt of alle(pm, 'Point')) {
      const k = alle(pt, 'coordinates')[0];
      const notiz = new DOMParser().parseFromString(kind(pm, 'description').replace(/<br\s*\/?>/gi, '\n'), 'text/html').body.textContent.trim();
      if (k) punkte.push({ name, notiz, gruppe: kind(pm.closest('Folder'), 'name'), ...koord(k)[0] });
    }
  }
  const gpx = p => ({ lat: Number(p.getAttribute('lat')), lng: Number(p.getAttribute('lon')) });
  for (const s of [...alle(x, 'trkseg'), ...alle(x, 'rte')]) linie(kind(s.localName === 'rte' ? s : s.parentNode, 'name'), [...alle(s, 'trkpt'), ...alle(s, 'rtept')].map(gpx));
  for (const w of alle(x, 'wpt')) punkte.push({ name: kind(w, 'name'), notiz: kind(w, 'desc'), ...gpx(w) });
  return { linien, punkte };
}
const punktOk = p => Number.isFinite(p.lat) && Number.isFinite(p.lng) && Math.abs(p.lat) <= 90 && Math.abs(p.lng) <= 180;
function alsGrenze(ps) {
  ps = ps.filter(punktOk);
  const a = ps[0], b = ps[ps.length - 1];
  if (ps.length > 3 && a.lat === b.lat && a.lng === b.lng) ps.pop();
  if (ps.length > 300) { // Aufzeichnungen glätten: 3 m Toleranz (in Pixeln der Zoomstufe 18)
    const kurz = L.LineUtil.simplify(ps.map(p => karte.project(p, 18)), 3 / (0.597 * Math.cos(a.lat * Math.PI / 180)));
    ps = kopie(kurz.map(p => karte.unproject(p, 18)));
  }
  return ps;
}
/** Errät die Art aus Name oder Ebene, z. B. „Kanzel Eiche“ oder Ebene „Wildkameras“. */
function rateTyp(p) {
  const t = `${p.name} ${p.gruppe || ''}`.toLowerCase();
  const treffer = liste('typen').filter(x => t.includes(x.name.toLowerCase())).sort((a, b) => b.name.length - a.name.length)[0];
  const auch = [[/hochsitz|sitz\b/, 'kanzel'], [/kamera|cam\b/, 'kamera'], [/bock\b/, 'bock'], [/leiter/, 'leiter'], [/kirr/, 'kirrung'], [/salz/, 'salz'], [/falle/, 'falle'], [/hütte/, 'huette'], [/park/, 'parken'], [/treff/, 'treff'], [/suhle|wasser|teich/, 'wasser']]
    .find(([r, id]) => r.test(t) && sp.daten.typen.has(id));
  return treffer?.id || auch?.[1] || '';
}
async function liesGrenze(datei) {
  if (!datei) return;
  let geo;
  try {
    const puffer = await datei.arrayBuffer(), zip = new Uint8Array(puffer)[0] === 0x50 && new Uint8Array(puffer)[1] === 0x4b;
    geo = liesGeo(zip ? await kmlAusKmz(puffer) : new TextDecoder().decode(puffer));
  } catch { return melde('Diese Datei kann ich nicht lesen.', true); }
  const flaechen = geo.linien.map(l => ({ ...l, punkte: alsGrenze(l.punkte) })).filter(l => l.punkte.length > 2);
  const orte = geo.punkte.filter(punktOk).map(p => ({ ...p, typ: rateTyp(p) }));
  if (!flaechen.length && !orte.length) return melde('In dieser Datei habe ich weder Grenzen noch Punkte gefunden.', true);
  if (flaechen.length > 60 || orte.length > 500) return melde('Die Datei enthält zu viele Flächen oder Punkte. Bitte nur das Revier ausgeben.', true);
  const typen = liste('typen').sort(nachName), offen = orte.filter(o => !o.typ).length;
  oeffneBlatt('Karte einlesen', `<form>
    ${flaechen.length ? `<fieldset><legend>Als Grenze übernehmen</legend>${flaechen.map((f, i) => `<label class="wahl"><input type="checkbox" name="f${i}" checked>${esc(f.name || 'Fläche ' + (i + 1))} (${zahl(flaeche(f.punkte), 1)} ha)</label>`).join('')}</fieldset>` : ''}
    ${orte.length ? `<fieldset><legend>Einrichtungen</legend><label class="wahl"><input type="checkbox" name="orte" checked>${mz(orte.length, 'Punkt', 'Punkte')} übernehmen</label>
      ${offen && typen.length ? `<label>Bei ${mz(offen, 'Punkt', 'Punkten')} ist die Art unklar. Anlegen als<select name="typ">${typen.map(t => option(t.id, t.name, '')).join('')}</select></label>` : ''}</fieldset>` : ''}
    <button class="haupt breit">Übernehmen</button></form>`);
  blatt.querySelector('form').onsubmit = async e => {
    e.preventDefault();
    const f = e.target.elements, g = flaechen.filter((_, i) => f['f' + i].checked), o = f.orte?.checked ? orte : [], ersatz = f.typ?.value || typen[0]?.id;
    e.submitter.disabled = true;
    for (const [i, x] of g.entries()) if (!await speichere('grenzen', { id: neueId(), name: (x.name || `Fläche ${i + 1}`).slice(0, 60), farbe: '#e2001a', punkte: x.punkte })) return;
    for (const { gruppe, ...x } of o) {
      const typ = x.typ || ersatz;
      if (!typ) break;
      if (!await speichere('einrichtungen', { ...x, id: neueId(), von: sp.ich.uid, typ, zustand: 'gut', name: (x.name || sp.daten.typen.get(typ).name).slice(0, 60), notiz: (x.notiz || '').slice(0, 1000) })) return;
    }
    melde(`Übernommen: ${mz(g.length, 'Grenze', 'Grenzen')}, ${mz(o.length, 'Einrichtung', 'Einrichtungen')}`);
    zeigeSeite('karte');
    schliesseBlatt();
    const alles = [...g.flatMap(x => x.punkte), ...o];
    if (alles.length) karte.fitBounds(L.latLngBounds(alles.map(p => [p.lat, p.lng])), { padding: [30, 30], maxZoom: 17 });
  };
}

const machBild = async datei => {
  const url = URL.createObjectURL(datei);
  try {
    const b = new Image(); b.src = url; await b.decode();
    const c = document.createElement('canvas'), k = Math.min(b.width, b.height);
    c.width = c.height = 96;
    c.getContext('2d').drawImage(b, (b.width - k) / 2, (b.height - k) / 2, k, k, 0, 0, 96, 96);
    return c.toDataURL('image/png');
  } finally { URL.revokeObjectURL(url); }
};
function formTyp(t) {
  const v = { id: neueId(), name: '', symbol: 'stern', farbe: '#7a4a1e', ...t };
  let bild = v.bild;
  oeffneBlatt(t ? 'Symbol ändern' : 'Neues Symbol', `<form><div class="vorschau"></div>
    <div class="zwei"><label>Bezeichnung<input name="name" required maxlength="40" value="${esc(v.name)}" placeholder="z. B. Wildkühlung"></label><label>Farbe<input type="color" name="farbe" value="${farbe(v.farbe)}"></label></div>
    <fieldset><legend>Zeichen</legend><div class="symbolwahl eng">${Object.entries(SYMBOLE).map(([k, [n, z]]) => `<label title="${n}"><input type="radio" name="symbol" aria-label="${n}" value="${k}"${k === v.symbol ? ' checked' : ''}><span class="nurzeichen">${svg(z)}</span></label>`).join('')}</div></fieldset>
    <div class="zwei"><label>Oder eigene Buchstaben / Emoji<input name="text" maxlength="4" value="${esc(v.text)}"></label>
    <div class="feld">Oder eigenes Bild<label class="knopf">Bild wählen<input type="file" name="bild" accept="image/*" hidden></label></div></div>
    <div class="reihe">${t ? '<button type="button" class="rot" data-a="weg">Löschen</button>' : ''}<button class="haupt">Speichern</button></div></form>`);
  const f = blatt.querySelector('form');
  const lese = () => ({ ...v, name: f.elements.name.value.trim(), farbe: f.farbe.value, symbol: f.symbol.value, text: f.text.value.trim(), bild });
  const zeige = () => { f.querySelector('.vorschau').innerHTML = typMarke(lese()); };
  zeige();
  f.oninput = async e => {
    if (e.target.name === 'symbol') { f.text.value = ''; bild = undefined; }
    if (e.target.name === 'text') bild = undefined;
    if (e.target.name === 'bild' && e.target.files[0]) {
      try { bild = await machBild(e.target.files[0]); } catch { melde('Dieses Bild lässt sich nicht öffnen.', true); }
      e.target.value = '';
    }
    zeige();
  };
  f.onsubmit = async e => { e.preventDefault(); if (await speichere('typen', lese())) { schliesseBlatt(); melde('Symbol gespeichert'); } };
  zweimal(f.querySelector('[data-a=weg]'), () => {
    const n = liste('einrichtungen').filter(e => e.typ === v.id).length;
    n ? melde(`${n} Einrichtungen nutzen dieses Symbol noch. Bitte erst dort ändern.`, true) : loesche('typen', v.id);
  });
}
function formWildart(w) {
  const v = { id: neueId(), farbe: '#5a5f8a', ...w };
  oeffneBlatt(w ? 'Wildart ändern' : 'Neue Wildart', `<form>
    <label>Name<input name="name" required maxlength="40" value="${esc(v.name)}"></label>
    <div class="zwei"><label>Kürzel auf der Karte<input name="kuerzel" required maxlength="2" value="${esc(v.kuerzel)}"></label><label>Farbe<input type="color" name="farbe" value="${farbe(v.farbe)}"></label></div>
    <label>Geschlecht / Alter, mit Komma getrennt<input name="klassen" maxlength="300" value="${esc(v.klassen)}"></label>
    <div class="reihe">${w ? '<button type="button" class="rot" data-a="weg">Löschen</button>' : ''}<button class="haupt">Speichern</button></div></form>`);
  const f = blatt.querySelector('form');
  f.onsubmit = async e => { e.preventDefault(); if (await speichere('wildarten', { ...v, ...Object.fromEntries(new FormData(f)) })) { schliesseBlatt(); melde('Wildart gespeichert'); } };
  zweimal(f.querySelector('[data-a=weg]'), () => {
    const n = liste('eintraege').filter(e => e.wildart === v.id).length;
    n ? melde(`${n} Einträge nutzen diese Wildart noch.`, true) : loesche('wildarten', v.id);
  });
}
function formEinladung() {
  oeffneBlatt('Jagdfreund einladen', `<form><fieldset><legend>Was darf er oder sie?</legend>
    <label class="wahl"><input type="radio" name="rolle" value="jaeger" checked>Eintragen und Eigenes ändern</label><label class="wahl"><input type="radio" name="rolle" value="gast">Nur ansehen</label></fieldset>
    <button class="haupt breit">Einladungslink erstellen</button></form>`);
  blatt.querySelector('form').onsubmit = async e => {
    e.preventDefault();
    const rolle = e.target.rolle.value;
    try {
      const link = await sp.einladen(rolle);
      oeffneBlatt('Einladungslink', `<p>Der Link gilt 7 Tage und für genau eine Person. Schick ihn zum Beispiel per WhatsApp.</p><input readonly value="${esc(link)}" aria-label="Einladungslink"><div class="reihe"><button data-a="kopie">Kopieren</button>${navigator.share ? '<button class="haupt" data-a="teilen">Teilen</button>' : ''}</div>`);
      blatt.querySelector('[data-a=kopie]').onclick = () => navigator.clipboard.writeText(link).then(() => melde('Link kopiert'), () => blatt.querySelector('input').select());
      const t = blatt.querySelector('[data-a=teilen]');
      if (t) t.onclick = () => navigator.share({ title: sp.name, text: `Einladung ins Revier „${sp.name}“`, url: link }).catch(() => {});
    } catch (f) { melde(fehlerText(f), true); }
  };
}
function formMitglied(m) {
  oeffneBlatt(m.name, `<form><fieldset><legend>Rolle</legend>${Object.entries(ROLLEN).map(([k, n]) => `<label class="wahl"><input type="radio" name="rolle" value="${k}"${k === m.rolle ? ' checked' : ''}>${n}</label>`).join('')}</fieldset>
    <div class="reihe"><button type="button" class="rot" data-a="weg">Entfernen</button><button class="haupt">Speichern</button></div></form>`);
  const fertig = p => p.then(() => { schliesseBlatt(); melde('Geändert'); }, f => melde(fehlerText(f), true));
  blatt.querySelector('form').onsubmit = e => { e.preventDefault(); fertig(sp.rolleSetzen(m.id, e.target.rolle.value)); };
  zweimal(blatt.querySelector('[data-a=weg]'), () => fertig(sp.entfernen(m.id)));
}
async function liesSicherung(datei) {
  if (!datei) return;
  let d;
  try { d = JSON.parse(await datei.text()); if (!Array.isArray(d.eintraege) && !Array.isArray(d.typen)) throw 0; } catch { return melde('Das ist keine Sicherung dieser App.', true); }
  oeffneBlatt('Sicherung einspielen', `<p>${SAMMLUNGEN.map(s => `${(d[s] || []).length} ${({ grenzen: 'Grenzen', typen: 'Symbole', wildarten: 'Wildarten', einrichtungen: 'Einrichtungen', eintraege: 'Sichtungen und Strecke' })[s]}`).join(', ')}.</p><p>Gleiche Einträge werden durch die Fassung aus der Sicherung ersetzt, alle anderen bleiben.</p><button class="haupt breit" data-a="ja">Einspielen</button>`);
  blatt.querySelector('[data-a=ja]').onclick = async () => {
    try {
      if (gemeinsam) await sp.einspielen(d);
      else for (const s of SAMMLUNGEN) for (const x of d[s] || []) await sp.setzen(s, x);
      schliesseBlatt(); melde('Sicherung eingespielt');
    } catch (f) { melde(fehlerText(f), true); }
  };
}
async function ladeKarten() {
  const g = liste('grenzen');
  if (!g.length) return melde('Zeichne zuerst die Reviergrenze ein.', true);
  if (!navigator.serviceWorker?.controller) return melde('Das geht erst in der installierten App.', true);
  if (ansicht.grund !== 'basemap' && ansicht.grund !== 'luftbild') { ansicht.grund = 'basemap'; merke('ansicht', ansicht); setzeGrund(); }
  const b = L.latLngBounds(g.flatMap(x => x.punkte)).pad(.15), urls = [];
  for (let z = 12; z <= 17; z++) {
    const a = karte.project(b.getNorthWest(), z).divideBy(256).floor(), c = karte.project(b.getSouthEast(), z).divideBy(256).floor();
    for (let x = a.x; x <= c.x; x++) for (let y = a.y; y <= c.y; y++) {
      const p = L.point(x, y); p.z = z;
      urls.push(ansicht.grund === 'basemap' ? L.Util.template(grund._url, { x, y, z }) : grund.getTileUrl(p));
    }
  }
  if (urls.length > 3000) return melde('Das Gebiet ist zu groß zum Laden. Bitte die Grenzen prüfen.', true);
  let fertig = 0, fehl = 0;
  const arbeiter = async () => {
    for (let u; (u = urls.pop());) {
      try { if (!(await fetch(u)).ok) fehl++; } catch { fehl++; }
      if (++fertig % 20 === 0) melde(`Lade Karte: ${fertig} von ${fertig + urls.length}`);
    }
  };
  await Promise.all(Array.from({ length: 6 }, arbeiter));
  melde(fehl ? `${fehl} von ${fertig} Kartenteilen fehlen noch. Bitte noch einmal laden.` : 'Karte ist jetzt auch ohne Empfang da', !!fehl);
}

/* ================= Anmeldung und Revierwahl (nur gemeinsam) ================= */
const tor = $('tor');
let einladung = /#einladung=([a-z0-9.]+)/.exec(location.hash)?.[1] || '';
function torBox(html) { tor.innerHTML = `<div class="torbox"><img src="icon-192.png" alt="" width="72" height="72">${html}</div>`; tor.hidden = false; }
async function mitFehler(knopf, tun) {
  knopf.disabled = true;
  try { await tun(); } catch (f) { melde(fehlerText(f), true); }
  knopf.disabled = false;
}
function zeigeAnmeldung(neuKonto = !!einladung) {
  torBox(`<h1>Mein Jagdrevier</h1>${einladung ? '<p>Du bist in ein Revier eingeladen. Leg dir ein Konto an oder melde dich an.</p>' : ''}<form>
    ${neuKonto ? '<label>Dein Name<input name="name" required maxlength="60" autocomplete="name"></label>' : ''}
    <label>E-Mail<input type="email" name="mail" required autocomplete="email"></label>
    <label>Passwort<input type="password" name="pw" required minlength="6" autocomplete="${neuKonto ? 'new-password' : 'current-password'}"></label>
    <button class="haupt breit">${neuKonto ? 'Konto anlegen' : 'Anmelden'}</button></form>
    <button class="text" data-t="wechsel">${neuKonto ? 'Ich habe schon ein Konto' : 'Neues Konto anlegen'}</button>${neuKonto ? '' : '<button class="text" data-t="pw">Passwort vergessen</button>'}`);
  const f = tor.querySelector('form');
  f.onsubmit = e => {
    e.preventDefault();
    const v = n => f.elements[n].value;
    mitFehler(f.querySelector('button'), async () => {
      if (!neuKonto) return sp.anmelden(v('mail').trim(), v('pw'));
      registriert = sp.registrieren(v('name').trim(), v('mail').trim(), v('pw'));
      await registriert;
    });
  };
  tor.querySelector('[data-t=wechsel]').onclick = () => zeigeAnmeldung(!neuKonto);
  const p = tor.querySelector('[data-t=pw]');
  if (p) p.onclick = () => {
    if (!f.mail.reportValidity()) return;
    mitFehler(p, async () => { await sp.passwortVergessen(f.mail.value.trim()); melde('Falls es ein Konto gibt, kommt gleich eine E-Mail.'); });
  };
}
function zeigeRevierwahl() {
  const r = Object.entries(sp.reviere), lokal = lokaleDaten();
  const hatLokal = lokal && ((lokal.eintraege || []).length || (lokal.einrichtungen || []).length || (lokal.grenzen || []).length);
  torBox(`<h1>Dein Revier</h1>${r.map(([id, n]) => `<button class="breit" data-rid="${esc(id)}">${esc(n)}</button>`).join('')}
    <form id="t-bei"><label>Einladungslink<input name="link" required value="${esc(einladung)}"></label><button class="breit${einladung ? ' haupt' : ''}">Revier beitreten</button></form>
    <form id="t-neu"><label>Eigenes Revier anlegen<input name="name" required maxlength="60" placeholder="Name des Reviers" value="${esc(hatLokal ? lokal.name : '')}"></label>
    ${hatLokal ? '<label class="wahl"><input type="checkbox" name="mit" checked>Daten von diesem Gerät übernehmen</label>' : ''}<button class="breit${einladung || r.length ? '' : ' haupt'}">Revier anlegen</button></form>
    <button class="text" data-ab>Abmelden</button>`);
  tor.querySelectorAll('[data-rid]').forEach(b => { b.onclick = () => oeffneRevier(b.dataset.rid); });
  tor.querySelector('[data-ab]').onclick = () => sp.abmelden();
  $('t-bei').onsubmit = e => {
    e.preventDefault();
    mitFehler(e.submitter, async () => {
      const rid = await sp.beitreten(e.target.link.value);
      einladung = '';
      history.replaceState(null, '', location.pathname);
      oeffneRevier(rid);
    });
  };
  $('t-neu').onsubmit = e => {
    e.preventDefault();
    const { name, mit } = e.target.elements;
    mitFehler(e.submitter, async () => oeffneRevier(await sp.revierAnlegen(name.value.trim(), mit?.checked ? lokal : null)));
  };
}
function oeffneRevier(rid) {
  merke('aktiv', rid);
  ersterStand = true;
  sp.oeffnen(rid, neu, async f => {
    sp.schliessen();
    merke('aktiv', null);
    if (f.code === 'permission-denied') { melde('Du hast keinen Zugriff mehr auf dieses Revier.', true); await sp.vergessen(rid).catch(() => {}); }
    else melde(fehlerText(f), true);
    if (sp.auth.currentUser) zeigeRevierwahl();
  });
  tor.hidden = true;
  zeigeSeite('karte');
}
let registriert = null;
async function angemeldet(user) {
  if (!user) { sp.schliessen(); return zeigeAnmeldung(); }
  try {
    await registriert; // Der Name wird erst nach dem Anlegen des Kontos gesetzt.
    await sp.meineReviere();
  } catch (f) { melde(fehlerText(f), true); }
  registriert = null;
  const aktiv = hole('aktiv', null), ids = Object.keys(sp.reviere);
  if (!einladung && aktiv && sp.reviere[aktiv]) return oeffneRevier(aktiv);
  if (!einladung && ids.length === 1) return oeffneRevier(ids[0]);
  zeigeRevierwahl();
}

/* ================= Seiten und Neuzeichnen ================= */
const SEITEN = { karte: 'Karte', tabelle: 'Tabellen', auswertung: 'Auswertung', revier: 'Revier' };
let seite = 'karte', ersterStand = true, uhr;
$('nav').innerHTML = Object.entries(SEITEN).map(([k, n]) => `<button data-seite="${k}">${svg(BEDIENUNG[k])}${n}</button>`).join('');
$('nav').onclick = e => { const k = e.target.closest('[data-seite]')?.dataset.seite; if (k) zeigeSeite(k); };
function zeigeSeite(k) {
  seite = k;
  if (k !== 'karte') palette(false);
  for (const s of Object.keys(SEITEN)) $('s-' + s).hidden = s !== k;
  document.querySelectorAll('[data-seite]').forEach(b => b.setAttribute('aria-current', b.dataset.seite === k ? 'page' : 'false'));
  if (k === 'karte') karte.invalidateSize();
  if (k === 'tabelle') baueTabelle();
  if (k === 'auswertung') baueAuswertung();
  if (k === 'revier') baueRevier();
}
function neu() { // bündelt viele Änderungen zu einem Neuzeichnen
  clearTimeout(uhr);
  uhr = setTimeout(() => {
    if (zieht) return neu();
    if (!darfEintragen()) palette(false);
    $('reviername').textContent = sp.name || 'Mein Jagdrevier';
    $('k-neu').hidden = $('k-symbole').hidden = !darfEintragen();
    zeichneKarte();
    if (seite === 'tabelle') fuelleTabelle();
    if (seite === 'auswertung') fuelleAuswertung();
    if (seite === 'revier' && !$('s-revier').contains(document.activeElement?.closest('input'))) baueRevier();
    if (ersterStand && liste('grenzen').length) { ersterStand = false; if (!lage) passeAnGrenzen(); }
  }, 30);
}
const netz = () => { $('lage').textContent = navigator.onLine ? (gemeinsam ? '' : 'nur auf diesem Gerät') : 'ohne Empfang'; };
addEventListener('online', netz);
addEventListener('offline', netz);

netz();
zeigeSeite('karte');
if (gemeinsam) {
  torBox('<p>Verbinde …</p>');
  sp.verbinden(angemeldet).catch(() => torBox('<p>Zum ersten Start braucht die App Internet. Bitte mit Empfang noch einmal öffnen.</p>'));
} else {
  try { sp.start(neu); } catch { melde('Die gespeicherten Daten lassen sich nicht lesen.', true); }
}
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
navigator.storage?.persist?.();

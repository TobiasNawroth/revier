// Datenspeicher. Zwei Fassungen mit gleicher Bedienung:
//  - lokal: nur auf diesem Gerät (solange konfig.js leer ist)
//  - gemeinsam: Firebase, mit Anmeldung, Rollen und Zwischenspeicher für das Revier ohne Empfang
import { firebaseKonfig } from './konfig.js';
import { START_TYPEN, START_WILDARTEN } from './symbole.js';

export const SAMMLUNGEN = ['grenzen', 'typen', 'wildarten', 'einrichtungen', 'eintraege'];
export const gemeinsam = !!firebaseKonfig;
export const neueId = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), b => (b % 36).toString(36)).join('');
const geheimCode = () => Array.from(crypto.getRandomValues(new Uint8Array(20)), b => b.toString(16).padStart(2, '0')).join('');

const leer = () => Object.fromEntries(SAMMLUNGEN.map(s => [s, new Map()]));

/* ---------- lokal ---------- */
const SCHLUESSEL = 'revier-daten';
export class LokalerSpeicher {
  constructor() {
    this.ich = { uid: 'lokal', name: localStorage.getItem('revier-name') || '', rolle: 'leiter' };
    this.daten = leer(); this.mitglieder = new Map(); this.name = 'Mein Revier';
  }
  start(geaendert) {
    this.geaendert = geaendert;
    const roh = localStorage.getItem(SCHLUESSEL);
    if (roh) {
      const d = JSON.parse(roh);
      this.name = d.name || this.name;
      for (const s of SAMMLUNGEN) for (const x of d[s] || []) this.daten[s].set(x.id, x);
    } else {
      for (const t of START_TYPEN) this.daten.typen.set(t.id, t);
      for (const w of START_WILDARTEN) this.daten.wildarten.set(w.id, w);
    }
    geaendert();
  }
  sichern() {
    // Wirft bei vollem Speicher; der Aufrufer meldet es.
    localStorage.setItem(SCHLUESSEL, JSON.stringify(this.alles()));
  }
  alles() {
    return { name: this.name, ...Object.fromEntries(SAMMLUNGEN.map(s => [s, [...this.daten[s].values()]])) };
  }
  async setzen(s, x) {
    const alt = this.daten[s].get(x.id);
    this.daten[s].set(x.id, x);
    try { this.sichern(); } catch (f) {
      alt ? this.daten[s].set(x.id, alt) : this.daten[s].delete(x.id);
      throw f;
    }
    this.geaendert();
  }
  async loeschen(s, id) { this.daten[s].delete(id); this.sichern(); this.geaendert(); }
  async umbenennen(name) { this.name = name; this.sichern(); this.geaendert(); }
  async meinName(name) { this.ich.name = name; localStorage.setItem('revier-name', name); this.geaendert(); }
}
export function lokaleDaten() {
  try { return JSON.parse(localStorage.getItem(SCHLUESSEL)); } catch { return null; }
}

/* ---------- gemeinsam ---------- */
const FB = 'https://www.gstatic.com/firebasejs/11.10.0/';
export class GemeinsamerSpeicher {
  constructor() { this.daten = leer(); this.mitglieder = new Map(); this.reviere = {}; this.abmelder = []; }

  /** anmeldung(user|null) wird bei jedem Wechsel der Anmeldung gerufen. */
  async verbinden(anmeldung) {
    const [a, au, fs] = await Promise.all(['app', 'auth', 'firestore'].map(m => import(`${FB}firebase-${m}.js`)));
    this.au = au; this.fs = fs;
    const app = a.initializeApp(firebaseKonfig);
    this.auth = au.getAuth(app); this.auth.languageCode = 'de';
    this.db = fs.initializeFirestore(app, {
      localCache: fs.persistentLocalCache({ tabManager: fs.persistentMultipleTabManager() })
    });
    au.onAuthStateChanged(this.auth, anmeldung);
  }
  anmelden(mail, pw) { return this.au.signInWithEmailAndPassword(this.auth, mail, pw); }
  async registrieren(name, mail, pw) {
    const k = await this.au.createUserWithEmailAndPassword(this.auth, mail, pw);
    await this.au.updateProfile(k.user, { displayName: name });
  }
  passwortVergessen(mail) { return this.au.sendPasswordResetEmail(this.auth, mail); }
  abmelden() { this.schliessen(); return this.au.signOut(this.auth); }

  ref(...teile) { return this.fs.doc(this.db, 'reviere', this.rid, ...teile); }

  async meineReviere() {
    const s = await this.fs.getDoc(this.fs.doc(this.db, 'nutzer', this.auth.currentUser.uid));
    return this.reviere = (s.exists() && s.data().reviere) || {};
  }
  merken(rid, name) {
    this.reviere[rid] = name;
    return this.fs.setDoc(this.fs.doc(this.db, 'nutzer', this.auth.currentUser.uid), { reviere: { [rid]: name } }, { merge: true });
  }
  async vergessen(rid) {
    delete this.reviere[rid];
    await this.fs.setDoc(this.fs.doc(this.db, 'nutzer', this.auth.currentUser.uid),
      { reviere: { [rid]: this.fs.deleteField() } }, { merge: true });
  }
  anzeigeName() { const u = this.auth.currentUser; return u.displayName || u.email.split('@')[0]; }

  /** Neues Revier, auf Wunsch gleich mit den Daten von diesem Gerät. */
  async revierAnlegen(name, vorlage) {
    const fs = this.fs, uid = this.auth.currentUser.uid, rid = neueId() + neueId();
    this.rid = rid;
    const b = fs.writeBatch(this.db);
    b.set(this.ref(), { name, besitzer: uid });
    b.set(this.ref('mitglieder', uid), { name: this.anzeigeName(), rolle: 'leiter' });
    await b.commit();
    await this.merken(rid, name);
    const v = vorlage || { typen: START_TYPEN, wildarten: START_WILDARTEN };
    await this.einspielen(v);
    return rid;
  }
  async einspielen(v) {
    const uid = this.auth.currentUser.uid, alle = [];
    for (const s of SAMMLUNGEN) for (const x of v[s] || []) alle.push([s, x]);
    for (let i = 0; i < alle.length; i += 200) {
      const b = this.fs.writeBatch(this.db);
      for (const [s, { id, ...rest }] of alle.slice(i, i + 200)) {
        if (s === 'eintraege' || s === 'einrichtungen') rest.von = uid;
        b.set(this.ref(s, id), rest);
      }
      await b.commit();
    }
  }
  async beitreten(einladung) {
    const m = /([a-z0-9]{10,})\.([a-f0-9]{40})\s*$/.exec(einladung);
    if (!m) throw new Error('Das ist kein gültiger Einladungslink.');
    const [, rid, code] = m, fs = this.fs, uid = this.auth.currentUser.uid;
    if (this.reviere[rid]) return rid;
    this.rid = rid;
    const ein = await fs.getDoc(this.ref('einladungen', code));
    if (!ein.exists() || ein.data().bis.toMillis() < Date.now())
      throw new Error('Die Einladung ist abgelaufen oder wurde schon benutzt. Lass dir eine neue schicken.');
    const b = fs.writeBatch(this.db);
    b.set(this.ref('mitglieder', uid), { name: this.anzeigeName(), rolle: ein.data().rolle, code });
    b.delete(this.ref('einladungen', code));
    await b.commit();
    const r = await fs.getDoc(this.ref());
    await this.merken(rid, r.data().name);
    return rid;
  }
  async einladen(rolle) {
    const code = geheimCode();
    await this.fs.setDoc(this.ref('einladungen', code),
      { rolle, bis: this.fs.Timestamp.fromMillis(Date.now() + 7 * 864e5) });
    return `${location.origin}${location.pathname}#einladung=${this.rid}.${code}`;
  }
  rolleSetzen(uid, rolle) { return this.fs.updateDoc(this.ref('mitglieder', uid), { rolle }); }
  entfernen(uid) { return this.fs.deleteDoc(this.ref('mitglieder', uid)); }

  schliessen() {
    this.abmelder.forEach(f => f()); this.abmelder = [];
    this.daten = leer(); this.mitglieder = new Map(); this.rid = null;
  }
  oeffnen(rid, geaendert, gesperrt) {
    this.schliessen();
    this.rid = rid; this.geaendert = geaendert; this.name = this.reviere[rid] || 'Revier';
    const uid = this.auth.currentUser.uid, fs = this.fs;
    this.ich = { uid, name: this.anzeigeName(), rolle: 'gast' };
    let zu = false;
    const fehler = f => {
      if (zu) return;
      zu = true;
      gesperrt(f);
    };
    this.abmelder.push(fs.onSnapshot(this.ref(), s => { if (s.exists()) { this.name = s.data().name; geaendert(); } }, fehler));
    const sammlung = (s, ziel) => this.abmelder.push(
      fs.onSnapshot(fs.collection(this.db, 'reviere', rid, s), snap => {
        for (const c of snap.docChanges())
          c.type === 'removed' ? ziel().delete(c.doc.id) : ziel().set(c.doc.id, { ...c.doc.data(), id: c.doc.id });
        if (s === 'mitglieder') {
          const m = this.mitglieder.get(uid);
          if (m) { this.ich.rolle = m.rolle; this.ich.name = m.name; }
        }
        geaendert();
      }, fehler));
    sammlung('mitglieder', () => this.mitglieder);
    for (const s of SAMMLUNGEN) sammlung(s, () => this.daten[s]);
  }
  // Ohne Empfang liegt die Änderung sofort im Zwischenspeicher und geht später raus.
  // Deshalb wird hier nicht auf den Server gewartet, Ablehnungen meldet beiFehler.
  setzen(s, { id, ...rest }) {
    this.fs.setDoc(this.ref(s, id), rest).catch(f => this.beiFehler?.(f));
    return Promise.resolve();
  }
  loeschen(s, id) {
    this.fs.deleteDoc(this.ref(s, id)).catch(f => this.beiFehler?.(f));
    return Promise.resolve();
  }
  // Bilder liegen einzeln und werden erst beim Ansehen geladen.
  bildSetzen(id, daten) {
    this.fs.setDoc(this.ref('bilder', id), { von: this.auth.currentUser.uid, daten }).catch(f => this.beiFehler?.(f));
  }
  async bildHolen(id) { const s = await this.fs.getDoc(this.ref('bilder', id)); return s.exists() ? s.data().daten : null; }
  bildLoeschen(id) { this.fs.deleteDoc(this.ref('bilder', id)).catch(() => {}); }
  async umbenennen(name) { await this.fs.updateDoc(this.ref(), { name }); await this.merken(this.rid, name); }
  alles() {
    return { name: this.name, ...Object.fromEntries(SAMMLUNGEN.map(s => [s, [...this.daten[s].values()]])) };
  }
}

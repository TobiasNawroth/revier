// Wildkamera-Bilder: verkleinern, Zeit aus dem Dateinamen, Auswertung durch Claude.
// Der Aufruf geht direkt vom Browser an die Anthropic-API. Der Schlüssel gehört dem Nutzer und liegt nur auf seinem Gerät.
const MODELL = 'claude-opus-5-6';
const zwei = n => String(n).padStart(2, '0');

/** Bild als JPEG mit höchstens `kante` Pixeln, auf Wunsch zusätzlich unter `maxZeichen` als Daten-URL. */
export async function alsJpeg(datei, kante, guete = .85, maxZeichen = Infinity) {
  const url = URL.createObjectURL(datei);
  try {
    const b = new Image(); b.src = url; await b.decode();
    for (;;) {
      const k = Math.min(1, kante / Math.max(b.naturalWidth, b.naturalHeight)), c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(b.naturalWidth * k)); c.height = Math.max(1, Math.round(b.naturalHeight * k));
      c.getContext('2d').drawImage(b, 0, 0, c.width, c.height);
      const d = c.toDataURL('image/jpeg', guete);
      if (d.length <= maxZeichen || kante < 200) return d;
      kante *= .8;
    }
  } finally { URL.revokeObjectURL(url); }
}

/** "WhatsApp Image 2026-12-22 at 14.30.12.jpeg" oder "IMG-20261222-WA0003.jpg": wann das Bild verschickt wurde. */
export function zeitAusName(name) {
  let m = /(20\d\d)-(\d\d)-(\d\d)\D{1,6}(\d{1,2})[.:_-](\d\d)(?:[.:_-]\d\d)?\s*([AP]M)?/i.exec(name);
  if (m) {
    let h = Number(m[4]);
    if (m[6]) h = h % 12 + (/p/i.test(m[6]) ? 12 : 0);
    return h < 24 ? `${m[1]}-${m[2]}-${m[3]}T${zwei(h)}:${m[5]}` : '';
  }
  m = /(20\d\d)(\d\d)(\d\d)[_-](\d\d)(\d\d)\d\d/.exec(name);
  return m ? `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}` : '';
}

const oderNull = s => ({ anyOf: [s, { type: 'null' }] });
const schema = arten => ({
  type: 'object', additionalProperties: false, required: ['zeit', 'mensch', 'tiere'],
  properties: {
    zeit: oderNull({ type: 'string', description: 'Aufnahmezeit aus der Einblendung als JJJJ-MM-TTThh:mm' }),
    mensch: { type: 'boolean', description: 'Ein Mensch oder ein lesbares Kennzeichen ist zu sehen' },
    tiere: {
      type: 'array', items: {
        type: 'object', additionalProperties: false, required: ['wildart', 'anzahl', 'klasse', 'sicher', 'hinweis'],
        properties: {
          wildart: { type: 'string', enum: [...arten.map(a => a.id), 'andere'] },
          anzahl: { type: 'integer' },
          klasse: oderNull({ type: 'string' }),
          sicher: { type: 'boolean' },
          hinweis: oderNull({ type: 'string', description: 'Bei "andere" die Tierart, sonst kurz, was unsicher ist' })
        }
      }
    }
  }
});

export class KameraFehler extends Error {}

/** Liefert { zeit, mensch, tiere: [{ wildart, anzahl, klasse, sicher, hinweis }] }. */
export async function werteAus(datenUrl, arten, heute, schluessel) {
  const text = `Das ist ein Bild einer Wildkamera aus einem deutschen Jagdrevier, oft nachts mit Infrarot aufgenommen.
Bestimme jede sichtbare Wildart und zähle die Tiere, auch angeschnittene und solche im Hintergrund. Je Wildart ein Eintrag, bei erkennbar verschiedenen Klassen je Klasse einer.
Wildarten (id: Name, mögliche Klassen):
${arten.map(a => `${a.id}: ${a.name}${a.klassen ? ` (${a.klassen})` : ''}`).join('\n')}
Nimm "andere" für Tiere, die nicht in der Liste stehen. "klasse" nur aus den genannten Klassen und nur, wenn sie wirklich erkennbar ist, sonst null.
"sicher" ist nur dann true, wenn du die Wildart klar erkennst. Ist kein Tier zu sehen, bleibt "tiere" leer.
"zeit" liest du aus der Einblendung im Bild (meist am Rand), ohne Einblendung null. Heute ist ${heute}. Ist die Reihenfolge von Tag und Monat nicht eindeutig, nimm das Datum, das näher vor heute liegt.`;
  const anfrage = {
    method: 'POST',
    headers: {
      'content-type': 'application/json', 'x-api-key': schluessel, 'anthropic-version': '2023-06-01',
      'anthropic-dangerous-direct-browser-access': 'true'
    },
    body: JSON.stringify({
      model: MODELL, max_tokens: 8000,
      output_config: { effort: 'low', format: { type: 'json_schema', schema: schema(arten) } },
      messages: [{ role: 'user', content: [
        { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: datenUrl.split(',')[1] } }, { type: 'text', text }] }]
    })
  };
  let r;
  for (let versuch = 0; ; versuch++) {
    try { r = await fetch('https://api.anthropic.com/v1/messages', anfrage); } catch { throw new KameraFehler('Keine Verbindung zur Auswertung.'); }
    if (r.status !== 429 && r.status < 500 || versuch === 2) break;
    await new Promise(ok => setTimeout(ok, Math.min(20, Number(r.headers.get('retry-after')) || 2 ** (versuch + 1)) * 1000));
  }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    const grund = j.error?.message || '';
    throw new KameraFehler(r.status === 401 ? 'Der Claude-Schlüssel stimmt nicht. Bitte unter „Revier“ prüfen.'
      : /credit|billing/i.test(grund) ? 'Das Guthaben für die Auswertung ist leer.'
      : r.status === 429 || r.status >= 500 ? 'Die Auswertung ist gerade überlastet. Bitte später noch einmal.'
      : `Auswertung abgelehnt: ${grund || r.status}`);
  }
  try {
    if (j.stop_reason !== 'end_turn') throw 0;
    const e = JSON.parse(j.content.filter(b => b.type === 'text').at(-1).text), ids = new Set(arten.map(a => a.id));
    return {
      zeit: /^20\d\d-\d\d-\d\dT\d\d:\d\d/.test(e.zeit || '') && !isNaN(new Date(e.zeit)) ? e.zeit.slice(0, 16) : '',
      mensch: !!e.mensch,
      tiere: e.tiere.map(t => ({ ...t, wildart: ids.has(t.wildart) ? t.wildart : '', anzahl: Math.min(500, Math.max(1, Math.round(t.anzahl) || 1)) }))
    };
  } catch { throw new KameraFehler('Das Bild ließ sich nicht auswerten.'); }
}

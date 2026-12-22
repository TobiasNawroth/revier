// Symbole (24 x 24, Strichzeichnung) und die Startausstattung eines neuen Reviers.
export const SYMBOLE = {
  kanzel: ['Kanzel', '<path d="M6 10h12v-5l-6-3-6 3zM8 10l-3 12M16 10l3 12M7 16h10M9 7h6"/>'],
  leiter: ['Leiter', '<path d="M8 2v20M16 2v20M8 6h8M8 11h8M8 16h8"/>'],
  bock: ['Drückjagdbock', '<path d="M5 8h14M5 4v4M19 4v4M7 8l-3 14M17 8l3 14M6 15h12"/>'],
  schirm: ['Erdsitz / Schirm', '<path d="M3 20V10M8 20V7M13 20V10M18 20V7M21 20V11M2 15h20"/>'],
  hochsitz: ['Offener Sitz', '<path d="M6 3v8h11M6 11l-2 11M17 11l2 11M17 7v4M5 17h13"/>'],
  kirrung: ['Kirrung', '<path d="M12 21V9M12 9c0-4 2-6 0-7-2 1 0 3 0 7M12 13c3 0 5-2 5-5-3 0-5 2-5 5M12 13c-3 0-5-2-5-5 3 0 5 2 5 5M12 18c3 0 5-2 5-5-3 0-5 2-5 5M12 18c-3 0-5-2-5-5 3 0 5 2 5 5"/>'],
  salz: ['Salzlecke', '<path d="M12 22V11M7 4h10v7H7zM10 7h.01M14 8h.01"/>'],
  fuetterung: ['Fütterung', '<path d="M3 9l9-6 9 6M6 9v12M18 9v12M6 13l12 5M18 13L6 18"/>'],
  kamera: ['Wildkamera', '<path d="M6 3h12v18H6zM9 17h6M10 6h.01M14 6h.01"/><circle cx="12" cy="11" r="2.5"/>'],
  falle: ['Falle', '<path d="M3 8h18v10H3zM7 8v10M12 8v10M17 8v10M3 8l4-4"/>'],
  acker: ['Wildacker', '<path d="M3 20c3-6 3-10 2-16M9 20c1-6 1-10 1-16M15 20c-1-6-1-10-1-16M21 20c-3-6-3-10-2-16"/>'],
  wasser: ['Suhle / Wasser', '<path d="M2 9c3-3 5 3 10 0s7 3 10 0M2 15c3-3 5 3 10 0s7 3 10 0"/>'],
  luder: ['Luderplatz', '<path d="M7 7l10 10M5 9a2 2 0 1 1 2-4 2 2 0 1 1 2 2M19 15a2 2 0 1 1-2 4 2 2 0 1 1-2-2"/>'],
  huette: ['Jagdhütte', '<path d="M3 11l9-8 9 8M5 10v11h14V10M10 21v-6h4v6"/>'],
  parken: ['Parkplatz', '<path d="M8 21V4h5a4.5 4.5 0 0 1 0 9H8"/>'],
  treff: ['Treffpunkt', '<path d="M6 22V3M6 4h12l-3 4 3 4H6"/>'],
  schranke: ['Schranke', '<path d="M4 21V8M2 21h5M4 11h18M9 11l2-3M14 11l2-3M19 11l2-3"/>'],
  bau: ['Kunstbau / Bau', '<path d="M2 19h20M4 19a8 8 0 0 1 16 0M9 19a3 3 0 0 1 6 0"/>'],
  baum: ['Baum', '<path d="M12 22v-5M12 2L6 10h3l-4 7h14l-4-7h3z"/>'],
  achtung: ['Gefahr', '<path d="M12 3L2 20h20zM12 10v4M12 17h.01"/>'],
  stern: ['Stern', '<path d="M12 3l2.7 6 6.3.6-4.800 4.200 1.500 6.200-5.700-3.300L6.300 20l1.500-6.200L3 9.600 9.300 9z"/>'],
  punkt: ['Punkt', '<circle cx="12" cy="12" r="5"/>']
};
export const svg = (inhalt, klasse = '') =>
  `<svg class="${klasse}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inhalt}</svg>`;

export const BEDIENUNG = {
  karte: '<path d="M9 4L3 6v14l6-2 6 2 6-2V4l-6 2zM9 4v14M15 6v14"/>',
  tabelle: '<path d="M3 5h18v14H3zM3 10h18M3 15h18M9 5v14"/>',
  auswertung: '<path d="M4 21V11M10 21V4M16 21v-7M22 21H2"/>',
  revier: '<circle cx="12" cy="12" r="3"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4M5 5l2.500 2.500M16.500 16.500L19 19M19 5l-2.500 2.500M7.500 16.500L5 19"/>',
  plus: '<path d="M12 4v16M4 12h16"/>',
  zu: '<path d="M5 5l14 14M19 5L5 19"/>',
  ort: '<circle cx="12" cy="12" r="6"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/>',
  ebenen: '<path d="M12 3l9 5-9 5-9-5zM3 12l9 5 9-5M3 16l9 5 9-5"/>',
  filter: '<path d="M3 5h18l-7 8v6l-4 2v-8z"/>'
};

export const START_TYPEN = [
  ['kanzel', 'Kanzel', 'kanzel', '#7a4a1e'], ['leiter', 'Leiter', 'leiter', '#7a4a1e'],
  ['bock', 'Drückjagdbock', 'bock', '#b3420b'], ['schirm', 'Erdsitz', 'schirm', '#5d6b2f'],
  ['kirrung', 'Kirrung', 'kirrung', '#9a6a00'], ['salz', 'Salzlecke', 'salz', '#4a6785'],
  ['fuetterung', 'Fütterung', 'fuetterung', '#2f6b3a'], ['kamera', 'Wildkamera', 'kamera', '#4b3f8f'],
  ['falle', 'Falle', 'falle', '#a3262a'], ['acker', 'Wildacker', 'acker', '#2f6b3a'],
  ['wasser', 'Suhle', 'wasser', '#1f6f8b'], ['luder', 'Luderplatz', 'luder', '#7d2f55'],
  ['bau', 'Kunstbau', 'bau', '#7a4a1e'], ['huette', 'Jagdhütte', 'huette', '#a3262a'],
  ['parken', 'Parkplatz', 'parken', '#1d5fae'], ['treff', 'Treffpunkt', 'treff', '#b3420b']
].map(([id, name, symbol, farbe]) => ({ id, name, symbol, farbe }));

export const START_WILDARTEN = [
  ['reh', 'Rehwild', 'Re', '#a85a16', 'Bock, Schmalreh, Ricke, Bockkitz, Rickenkitz'],
  ['sau', 'Schwarzwild', 'Sw', '#3d3d45', 'Keiler, Bache, Überläufer, Frischling'],
  ['rot', 'Rotwild', 'Ro', '#8c2a1c', 'Hirsch, Schmalspießer, Alttier, Schmaltier, Kalb'],
  ['dam', 'Damwild', 'Da', '#b07d2b', 'Hirsch, Schmalspießer, Alttier, Schmaltier, Kalb'],
  ['muffel', 'Muffelwild', 'Mu', '#6b5344', 'Widder, Schaf, Lamm'],
  ['fuchs', 'Fuchs', 'Fu', '#c8500a', 'Rüde, Fähe, Jungfuchs'],
  ['dachs', 'Dachs', 'Dx', '#55606b', ''],
  ['wasch', 'Waschbär', 'Wa', '#5a5f8a', ''],
  ['marderh', 'Marderhund', 'Mh', '#6f5a3a', ''],
  ['marder', 'Steinmarder', 'Ma', '#7d6047', ''],
  ['hase', 'Feldhase', 'Ha', '#8a7440', ''],
  ['kanin', 'Wildkaninchen', 'Ka', '#7c7c6a', ''],
  ['fasan', 'Fasan', 'Fa', '#a3262a', 'Hahn, Henne'],
  ['taube', 'Ringeltaube', 'Ta', '#4a6785', ''],
  ['ente', 'Stockente', 'En', '#1f7a5c', 'Erpel, Ente'],
  ['gans', 'Graugans', 'Ga', '#6b7785', ''],
  ['nilgans', 'Nilgans', 'Ng', '#94603d', ''],
  ['kraehe', 'Rabenkrähe', 'Kr', '#22252b', ''],
  ['nutria', 'Nutria', 'Nu', '#5c4a33', ''],
  ['wolf', 'Wolf', 'Wo', '#4b4b8f', '']
].map(([id, name, kuerzel, farbe, klassen]) => ({ id, name, kuerzel, farbe, klassen }));

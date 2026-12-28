'use strict';
/* Reine Bingo-Logik ohne Bildschirm: Karten, Muster, Gewinnprüfung, Geld. Wird von PC und Handy genutzt. */
const REGELN = (() => {
  const BUCHSTABEN = 'BINGO';
  const buchstabe = n => BUCHSTABEN[Math.floor((n - 1) / 15)];
  const spalte = n => Math.floor((n - 1) / 15);

  function zufall(n) { // gleichverteilt 0..n-1
    const c = globalThis.crypto, a = new Uint32Array(1), grenze = Math.floor(2 ** 32 / n) * n;
    do c.getRandomValues(a); while (a[0] >= grenze);
    return a[0] % n;
  }
  function mische(l) { l = l.slice(); for (let i = l.length - 1; i > 0; i--) { const j = zufall(i + 1); [l[i], l[j]] = [l[j], l[i]]; } return l; }
  const reihe = (von, bis) => Array.from({ length: bis - von + 1 }, (_, i) => von + i);

  // Karte: 25 Zahlen zeilenweise, Mitte ist 0 (Freifeld)
  function karte() {
    const z = Array(25).fill(0);
    for (let s = 0; s < 5; s++) mische(reihe(s * 15 + 1, s * 15 + 15)).slice(0, 5).forEach((n, r) => { z[r * 5 + s] = n; });
    z[12] = 0;
    return z;
  }

  const LINIEN = [];
  for (let i = 0; i < 5; i++) { LINIEN.push(reihe(0, 4).map(s => i * 5 + s)); LINIEN.push(reihe(0, 4).map(r => r * 5 + i)); }
  LINIEN.push([0, 6, 12, 18, 24], [4, 8, 12, 16, 20]);
  const PAARE = [];
  LINIEN.forEach((a, i) => LINIEN.slice(i + 1).forEach(b => PAARE.push([...new Set([...a, ...b])])));
  const bild = s => [...s.replace(/\s/g, '')].flatMap((c, i) => (c === 'X' ? [i] : []));

  const M = (name, wege, zeige, text) => ({ name, wege, zeige: zeige || wege[0], text });
  const MUSTER = {
    linie1: M('Eine Linie', LINIEN, LINIEN[4], 'Reihe, Spalte oder Diagonale'),
    linie2: M('Zwei Linien', PAARE, bild('..X.. ..X.. XXXXX ..X.. ..X..'), 'Zwei beliebige Linien'),
    voll: M('Volle Karte', [reihe(0, 24)], null, 'Alle Felder'),
    ecken: M('Vier Ecken', [[0, 4, 20, 24]]),
    x: M('X', [bild('X...X .X.X. ..X.. .X.X. X...X')]),
    plus: M('Plus', [bild('..X.. ..X.. XXXXX ..X.. ..X..')]),
    rahmen: M('Außenrahmen', [bild('XXXXX X...X X...X X...X XXXXX')]),
    innen: M('Kleines Quadrat', [bild('..... .XXX. .XXX. .XXX. .....')]),
    diamant: M('Diamant', [bild('..X.. .X.X. X...X .X.X. ..X..')]),
    schach: M('Schachbrett', [bild('X.X.X .X.X. X.X.X .X.X. X.X.X')]),
    sanduhr: M('Sanduhr', [bild('XXXXX .X.X. ..X.. .X.X. XXXXX')]),
    herz: M('Herz', [bild('.X.X. XXXXX XXXXX .XXX. ..X..')]),
    treppe: M('Treppe', [bild('....X ...XX ..XXX .XXXX XXXXX')]),
    t: M('Buchstabe T', [bild('XXXXX ..X.. ..X.. ..X.. ..X..')]),
    l: M('Buchstabe L', [bild('X.... X.... X.... X.... XXXXX')]),
    h: M('Buchstabe H', [bild('X...X X...X XXXXX X...X X...X')]),
    z: M('Buchstabe Z', [bild('XXXXX ...X. ..X.. .X... XXXXX')]),
  };
  for (const m of Object.values(MUSTER)) if (!m.text) m.text = 'Genau diese Felder';

  // Wie viele Zahlen fehlen noch, und über welche Felder geht es am schnellsten?
  function pruefe(zahlen, id, gezogen) {
    const da = gezogen instanceof Set ? gezogen : new Set(gezogen);
    let best = { fehlt: 99, felder: [] };
    for (const w of MUSTER[id].wege) {
      let f = 0; for (const i of w) if (zahlen[i] && !da.has(zahlen[i])) f++;
      if (f < best.fehlt) best = { fehlt: f, felder: w };
      if (!f) break;
    }
    return best;
  }

  const ANTEILE = { 1: [100], 2: [40, 60], 3: [20, 30, 50] };
  // Topf in ganzen Einheiten (Chips oder Cent) aufteilen; der Rest geht an die letzte Stufe
  function preise(topf, stufen) {
    const a = ANTEILE[stufen].map(p => Math.floor(topf * p / 100));
    a[stufen - 1] += topf - a.reduce((x, y) => x + y, 0);
    return a;
  }
  function teile(betrag, n) { const g = Math.floor(betrag / n), r = betrag - g * n; return Array.from({ length: n }, (_, i) => g + (i < r ? 1 : 0)); }
  function ausgleich(konten) { // [{name, konto}] -> wer gibt wem wie viel
    const minus = konten.filter(k => k.konto < 0).map(k => ({ n: k.name, b: -k.konto })).sort((a, b) => b.b - a.b);
    const plus = konten.filter(k => k.konto > 0).map(k => ({ n: k.name, b: k.konto })).sort((a, b) => b.b - a.b);
    const l = [];
    while (minus.length && plus.length) {
      const b = Math.min(minus[0].b, plus[0].b);
      l.push({ von: minus[0].n, an: plus[0].n, betrag: b });
      if (!(minus[0].b -= b)) minus.shift();
      if (!(plus[0].b -= b)) plus.shift();
    }
    return l;
  }
  function geld(n, art) {
    if (art === 'euro') return (n / 100).toLocaleString('de-DE', { style: 'currency', currency: 'EUR' });
    return n.toLocaleString('de-DE') + (Math.abs(n) === 1 ? ' Chip' : ' Chips');
  }
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const musterBild = id => `<span class="mb" aria-hidden="true">${reihe(0, 24).map(i => `<i${MUSTER[id].zeige.includes(i) ? ' class="an"' : ''}></i>`).join('')}</span>`;
  // Kugel mit Buchstabe und Zahl
  const kugel = (n, kl = '') => `<span class="kugel s${spalte(n)} ${kl}" data-key="${n}"><span><b>${buchstabe(n)}</b>${n}</span></span>`;
  // Nur Unterschiede ins Dokument übernehmen, damit ein Tipp nicht verloren geht, wenn gerade eine Kugel kommt
  function abgleich(alt, neu) {
    if (alt.nodeType !== neu.nodeType || alt.nodeName !== neu.nodeName || (alt.dataset && (alt.dataset.key !== neu.dataset.key || alt.dataset.karte !== neu.dataset.karte || alt.dataset.k !== neu.dataset.k))) return alt.replaceWith(neu);
    if (alt.nodeType !== 1) { if (alt.nodeValue !== neu.nodeValue) alt.nodeValue = neu.nodeValue; return; }
    for (const a of [...alt.attributes]) if (!neu.hasAttribute(a.name) && !(alt.nodeName === 'DETAILS' && a.name === 'open')) alt.removeAttribute(a.name);
    for (const a of neu.attributes) if (alt.getAttribute(a.name) !== a.value) alt.setAttribute(a.name, a.value);
    kinder(alt, neu);
    if (alt.nodeName === 'SELECT') { const o = alt.querySelector('option[selected]'); if (o && alt.value !== o.value) alt.value = o.value; }
    if (alt.type === 'checkbox') alt.checked = alt.hasAttribute('checked');
  }
  function kinder(alt, neu) {
    const a = [...alt.childNodes], n = [...neu.childNodes];
    n.forEach((x, i) => { if (a[i]) abgleich(a[i], x); else alt.append(x); });
    a.slice(n.length).forEach(x => x.remove());
  }
  function setze(el, html) { if (el.alt === html) return; el.alt = html; const t = document.createElement('template'); t.innerHTML = html; kinder(el, t.content); }
  return { setze, buchstabe, spalte, mische, reihe, karte, MUSTER, pruefe, preise, teile, ausgleich, geld, esc, musterBild, kugel };
})();
if (typeof module !== 'undefined') module.exports = REGELN;

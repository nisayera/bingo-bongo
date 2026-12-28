'use strict';
/* Hauptgerät: zieht die Kugeln, ruft aus, verkauft Karten, prüft Bingos und zahlt aus. */
const SPIEL = (() => {
  const { setze, MUSTER, pruefe, preise, teile, geld, esc, musterBild, kugel, buchstabe } = REGELN;
  const LS = 'bingo-stand-v1', MAX_LEUTE = 30, ANGEBOT = 6, FENSTER = 6000, SPERRE = 2, STARTCHIPS = 100;
  const PREISE = { chips: [0, 1, 2, 5, 10, 20], euro: [0, 10, 20, 50, 100, 200] };
  const NR = ['Erstes', 'Zweites', 'Drittes'];
  const SPRUECHE = { 1: 'Aller Anfang ist klein.', 7: 'Die Glückszahl.', 11: 'Schnapszahl!', 12: 'Ein Dutzend.', 13: 'Nichts für Abergläubische.', 18: 'Endlich volljährig.', 22: 'Schnapszahl!', 24: 'Heiligabend.', 31: 'Silvester.', 33: 'Schnapszahl!', 42: 'Die Antwort auf alles.', 44: 'Schnapszahl!', 50: 'Ein halbes Hundert.', 55: 'Schnapszahl!', 60: 'Eine volle Minute.', 66: 'Schnapszahl!', 75: 'Höher geht es nicht.' };
  const $ = s => document.querySelector(s);
  const neu = () => ({
    phase: 'lobby', runde: 1, stufe: 0, sack: [], gezogen: [], topf: 0, gewinne: [], halt: null, spieler: [],
    einst: { art: 'chips', preis: 5, max: 4, stufen: ['linie1', 'linie2', 'voll'], selbst: true, tempo: 7, stimme: true, sprueche: true },
  });
  let S = neu(), auto = false, zugUhr = 0, haltUhr = 0, resetFrage = false;
  try { const alt = JSON.parse(localStorage.getItem(LS)); if (alt && alt.spieler && alt.einst) S = alt; } catch { /* neuer Stand */ }

  const da = () => S.spieler.filter(p => !p.raus);
  const finde = id => S.spieler.find(p => p.id === id && !p.raus);
  const aktiv = () => da().filter(p => p.karten.length);
  const g = n => geld(n, S.einst.art);
  const ziele = () => S.einst.stufen.filter(Boolean);
  const kostet = () => S.einst.preis > 0;
  const verbunden = id => !!HANDY && HANDY.da(id);
  const topfJetzt = () => (S.phase === 'lobby' ? da().reduce((n, p) => n + p.karten.length, 0) * S.einst.preis : S.topf);

  function speichern() { try { localStorage.setItem(LS, JSON.stringify(S)); } catch { /* egal */ } }
  function fertig() { speichern(); zeichne(); if (HANDY) HANDY.sende(); }
  let mt = 0;
  function meldung(t) { const m = $('#meldung'); m.textContent = t; m.classList.add('an'); clearTimeout(mt); mt = setTimeout(() => m.classList.remove('an'), 4000); }
  const sag = t => { if (S.einst.stimme) TON.sag(t); };

  /* ---------- Spieler und Karten ---------- */
  let kid = Date.now();
  const frischeKarte = () => ({ id: 'k' + (kid++).toString(36), z: REGELN.karte(), m: [] });
  const auffuellen = p => { while (p.angebot.length < ANGEBOT) p.angebot.push(frischeKarte()); };
  function mitspieler(name) {
    const alt = S.spieler.find(p => p.raus && p.name.toLowerCase() === name.toLowerCase());
    if (alt) { alt.raus = false; auffuellen(alt); return alt.id; }
    if (da().length >= MAX_LEUTE) return null;
    let n = name, i = 2;
    while (da().some(p => p.name.toLowerCase() === n.toLowerCase())) n = name.slice(0, 12) + ' ' + i++;
    const p = { id: 'p' + (kid++).toString(36), name: n, konto: S.einst.art === 'chips' ? STARTCHIPS : 0, farbe: S.spieler.length % 6, karten: [], angebot: [], letzte: [], sperre: 0 };
    auffuellen(p); S.spieler.push(p); fertig();
    return p.id;
  }
  const gekauft = (p, id) => p.karten.some(k => k.id === id);
  function kaufe(p, k) {
    if (p.karten.length >= S.einst.max) return `Mehr als ${S.einst.max} Karten gehen nicht.`;
    if (S.einst.art === 'chips' && p.konto < S.einst.preis) return 'Dafür reichen deine Chips nicht mehr.';
    p.konto -= S.einst.preis; p.karten.push({ id: k.id, z: k.z, m: [] });
    return '';
  }
  function alleZurueck(p) { p.konto += p.karten.length * S.einst.preis; p.karten = []; }

  // Eingaben vom Handy; der Rückgabetext erscheint als Hinweis auf dem Handy
  function eingabe(id, d) {
    const p = finde(id); if (!p) return '';
    let antwort = '';
    if (S.phase === 'lobby') {
      if (d.t === 'waehle') {
        const k = p.angebot.find(x => x.id === d.k); if (!k) return '';
        if (gekauft(p, k.id)) { p.karten = p.karten.filter(x => x.id !== k.id); p.konto += S.einst.preis; } else antwort = kaufe(p, k);
      } else if (d.t === 'mischen') { p.angebot = p.angebot.filter(k => gekauft(p, k.id)); auffuellen(p); }
      else if (d.t === 'nochmal') for (const k of p.angebot) if (!antwort && p.letzte.includes(k.id) && !gekauft(p, k.id)) antwort = kaufe(p, k);
    } else if (S.phase === 'spiel') {
      if (d.t === 'mark') {
        const k = p.karten.find(x => x.id === d.k), i = Number(d.i); if (!k || !k.z[i] || !S.gezogen.includes(k.z[i])) return '';
        k.m = k.m.includes(i) ? k.m.filter(x => x !== i) : [...k.m, i];
      } else if (d.t === 'bingo') antwort = bingo(p);
    }
    fertig();
    return antwort;
  }

  /* ---------- Runde ---------- */
  function losgehts() {
    if (S.phase !== 'lobby') return;
    if (!aktiv().length) return meldung('Es hat noch niemand eine Karte gewählt.');
    S.topf = topfJetzt(); S.sack = REGELN.mische(REGELN.reihe(1, 75)); S.gezogen = []; S.stufe = 0; S.gewinne = []; S.halt = null;
    S.spieler.forEach(p => { p.sperre = 0; p.karten.forEach(k => { k.m = []; }); });
    S.phase = 'spiel';
    sag(`Runde ${S.runde}. Das erste Ziel: ${MUSTER[ziele()[0]].name}. Viel Glück!`);
    if (auto) planen(5000);
    fertig();
  }
  function ziehe() {
    if (S.phase !== 'spiel' || S.halt || !S.sack.length) return;
    const n = S.sack.pop(); S.gezogen.push(n);
    TON.kugel();
    sag(`${buchstabe(n)}, ${n}. ${S.einst.sprueche && SPRUECHE[n] ? SPRUECHE[n] : ''}`);
    if (!S.sack.length) meldung('Alle 75 Kugeln sind gezogen. Schaut auf eure Karten!');
    if (auto) planen();
    fertig();
  }
  function planen(ms) { clearTimeout(zugUhr); if (auto && S.phase === 'spiel' && !S.halt && S.sack.length) zugUhr = setTimeout(ziehe, ms || S.einst.tempo * 1000); }
  function setAuto(an) { auto = an; clearTimeout(zugUhr); if (an) planen(S.gezogen.length ? 0 : 800); zeichne(); }

  const besteKarte = p => {
    const da75 = new Set(S.gezogen); let b = null;
    for (const k of p.karten) { const e = pruefe(k.z, ziele()[S.stufe], da75); if (!b || e.fehlt < b.fehlt) b = { ...e, k }; }
    return b;
  };
  function bingo(p) {
    if (!p.karten.length) return '';
    if (S.halt && S.halt.art !== 'ruf') return 'Gleich geht es weiter.';
    if (S.halt && S.halt.ids.includes(p.id)) return '';
    if (p.sperre > S.gezogen.length) return 'Nach dem Fehlalarm musst du kurz warten.';
    const b = besteKarte(p);
    if (b.fehlt) {
      p.sperre = S.gezogen.length + SPERRE; if (!S.sack.length) p.sperre = 0;
      TON.falsch(); meldung(`Fehlalarm bei ${p.name}!`);
      return `Fehlalarm, da ${b.fehlt === 1 ? 'fehlt noch 1 Zahl' : `fehlen noch ${b.fehlt} Zahlen`}.`;
    }
    const treffer = { id: p.id, z: b.k.z, felder: b.felder };
    if (S.halt) { S.halt.ids.push(p.id); S.halt.karten.push(treffer); TON.ruf(); return ''; }
    clearTimeout(zugUhr);
    S.halt = { art: 'ruf', ids: [p.id], karten: [treffer], bis: Date.now() + FENSTER };
    TON.ruf(); sag(`Bingo von ${p.name}! Hat noch jemand Bingo?`);
    haltUhr = setTimeout(auszahlen, FENSTER);
    return '';
  }
  function auszahlen() {
    clearTimeout(haltUhr);
    if (!S.halt || S.halt.art !== 'ruf') return;
    const { ids, karten } = S.halt, summe = preise(S.topf, ziele().length)[S.stufe], anteil = teile(summe, ids.length);
    ids.forEach((id, i) => { S.spieler.find(p => p.id === id).konto += anteil[i]; });
    const namen = ids.map(id => S.spieler.find(p => p.id === id).name);
    S.gewinne.push({ stufe: S.stufe, ids, namen, anteil, kugel: S.gezogen.length });
    S.halt = { art: 'gewinn', ids, karten, namen, anteil, stufe: S.stufe };
    TON.jubel();
    sag(`${NR[S.stufe]} Bingo für ${namen.join(' und ')}! ${kostet() ? (ids.length > 1 ? `Der Gewinn von ${sprich(summe)} wird geteilt.` : `Das bringt ${sprich(summe)}.`) : ''}`);
    if (auto) haltUhr = setTimeout(weiter, 9000);
    fertig();
  }
  const sprich = n => (S.einst.art === 'euro' ? `${Math.floor(n / 100) ? `${Math.floor(n / 100)} Euro` : ''} ${n % 100 ? `${n % 100}${n < 100 ? ' Cent' : ''}` : ''}`.trim() : g(n));
  function weiter() {
    clearTimeout(haltUhr);
    if (!S.halt) return;
    if (S.halt.art === 'ruf') return auszahlen();
    S.halt = null; S.stufe++;
    if (S.stufe >= ziele().length) { S.phase = 'ende'; sag('Die Runde ist vorbei.'); }
    else { sag(`Weiter geht's. Jetzt zählt: ${MUSTER[ziele()[S.stufe]].name}.`); planen(4000); }
    fertig();
  }
  function abbrechen() { // offener Rest geht gleichmäßig je Karte zurück
    if (S.phase !== 'spiel' || S.halt) return;
    clearTimeout(zugUhr);
    const rest = preise(S.topf, ziele().length).slice(S.stufe).reduce((a, b) => a + b, 0);
    const je = aktiv().flatMap(p => p.karten.map(() => p)); teile(rest, je.length).forEach((b, i) => { je[i].konto += b; });
    S.abgebrochen = true; S.phase = 'ende'; fertig();
  }
  function naechste() {
    S.spieler.forEach(p => { p.letzte = p.karten.map(k => k.id); p.angebot = p.karten.map(k => ({ id: k.id, z: k.z, m: [] })); p.karten = []; auffuellen(p); });
    S.phase = 'lobby'; S.runde++; S.gezogen = []; S.gewinne = []; S.topf = 0; S.stufe = 0; S.abgebrochen = false; resetFrage = false; fertig();
  }
  function allesNeu() { const e = S.einst; const alt = da().map(p => ({ ...p, konto: e.art === 'chips' ? STARTCHIPS : 0, karten: [], letzte: [], angebot: [] })); alt.forEach(auffuellen); S = { ...neu(), einst: e, spieler: alt }; resetFrage = false; fertig(); }

  function einstellen(k, v) {
    const e = S.einst;
    if (k.startsWith('stufe')) {
      const l = e.stufen.slice(); l[+k[5]] = v || null;
      if (!l.filter(Boolean).length) { meldung('Ein Ziel muss es geben.'); $('#einst').alt = ''; return zeichne(); }
      e.stufen = l;
    } else if (k === 'preis') { S.spieler.forEach(alleZurueck); e.preis = +v; }
    else if (k === 'art') { S.spieler.forEach(p => { p.karten = []; p.konto = v === 'chips' ? STARTCHIPS : 0; }); e.art = v; e.preis = v === 'chips' ? 5 : 50; }
    else if (k === 'max') { e.max = +v; S.spieler.forEach(p => { while (p.karten.length > e.max) { p.karten.pop(); p.konto += e.preis; } }); }
    else if (k === 'tempo') e.tempo = +v;
    else if (k === 'selbst') e.selbst = v === '1';
    else if (k === 'stimmwahl') { TON.waehle(v); TON.sag('So klinge ich. B, 7.'); }
    else e[k] = v;
    fertig();
  }

  /* ---------- Was jedes Handy sehen darf ---------- */
  function sicht(id) {
    const p = id && finde(id), e = S.einst;
    const s = { t: 'state', phase: S.phase, runde: S.runde, art: e.art, preis: e.preis, max: e.max, selbst: e.selbst, ziele: ziele(), stufe: S.stufe, topf: topfJetzt(), gezogen: S.gezogen,
      halt: S.halt && { art: S.halt.art, ids: S.halt.ids, namen: S.halt.ids.map(x => S.spieler.find(q => q.id === x).name), anteil: S.halt.anteil },
      gewinne: S.gewinne.map(w => ({ stufe: w.stufe, namen: w.namen, meins: p ? w.ids.reduce((n, x, i) => n + (x === p.id ? w.anteil[i] : 0), 0) : 0, dabei: !!p && w.ids.includes(p.id) })),
      frei: p ? [] : da().filter(q => !verbunden(q.id)).map(q => ({ id: q.id, name: q.name })) };
    if (p) s.ich = { id: p.id, name: p.name, konto: p.konto, farbe: p.farbe, karten: p.karten, angebot: S.phase === 'lobby' ? p.angebot : [], letzte: p.letzte, sperre: Math.max(0, p.sperre - S.gezogen.length) };
    return s;
  }

  /* ---------- Zeichnen: jeder Bereich nur, wenn sich sein Inhalt ändert ---------- */
  const wahl = (k, liste, wert, name) => `<select data-e="${k}" aria-label="${esc(name)}">${liste.map(([v, t]) => `<option value="${esc(v)}"${String(v) === String(wert) ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select>`;
  const feld = (name, inhalt) => `<div class="feld"><span>${name}</span>${inhalt}</div>`;
  const schalter = (k, name) => `<label class="haken"><input type="checkbox" data-h="${k}"${S.einst[k] ? ' checked' : ''}>${name}</label>`;
  const punkt = p => `<i class="netz${verbunden(p.id) ? ' an' : ''}" title="${verbunden(p.id) ? 'Handy verbunden' : 'Handy nicht verbunden'}"></i>`;

  function zeichne() {
    for (const id of ['lobby', 'spiel', 'ende']) $('#' + id).hidden = S.phase !== id;
    document.body.dataset.phase = S.phase;
    setze($('#kopf'), `<h1>Bingo-Abend</h1><p>Runde ${S.runde}</p><div>${kostet() && S.phase !== 'ende' ? `<span class="topf">Im Topf: <b>${g(topfJetzt())}</b></span>` : ''}<button class="kn leise" data-tu="ton" aria-pressed="${S.einst.stimme}">Ansage ${S.einst.stimme ? 'an' : 'aus'}</button><button class="kn leise" data-tu="voll">Vollbild</button></div>`);
    if (S.phase === 'lobby') lobby(); else if (S.phase === 'spiel') spiel(); else ende();
    jubel();
  }
  function lobby() {
    const e = S.einst, st = HANDY ? HANDY.status : 'fehler', lokal = location.protocol === 'file:';
    setze($('#qr'), lokal
      ? '<h2>Handys brauchen eine Internetadresse</h2><p>Du hast die Datei direkt vom PC geöffnet. Lade den Ordner auf GitHub Pages hoch und öffne das Spiel über den Link, dann erscheint hier der QR-Code.</p>'
      : `<div class="code">${HANDY ? HANDY.qr() : ''}</div><div><h2>Handy raus, Code scannen</h2><p>${st === 'bereit' ? 'Name eintippen, Karten aussuchen, fertig.' : st === 'fehler' ? 'Keine Verbindung ins Internet. Ein neuer Versuch läuft.' : 'Die Verbindung wird aufgebaut.'}</p><p class="raum">Raum <b>${HANDY ? HANDY.raum : ''}</b></p><a href="${esc(HANDY ? HANDY.adresse() : '')}" target="_blank" rel="noopener">Hier am PC mitspielen</a></div>`);
    const l = da(), karten = l.reduce((n, p) => n + p.karten.length, 0);
    setze($('#leute'), `<h2>${l.length ? `${l.length} ${l.length === 1 ? 'Spieler' : 'Spieler'}, ${karten} ${karten === 1 ? 'Karte' : 'Karten'}` : 'Noch niemand da'}</h2>
      <ul>${l.map(p => `<li class="${p.karten.length ? 'hat' : ''}">${punkt(p)}<b>${esc(p.name)}</b><span class="stapel">${p.karten.map((_, i) => `<i class="papier${i % 4}"></i>`).join('') || 'wählt noch'}</span>${kostet() ? `<span class="konto">${g(p.konto)}</span>` : ''}${kostet() && e.art === 'chips' && p.konto + p.karten.length * e.preis < e.preis ? `<button class="mini" data-tu="chips" data-id="${p.id}">Chips nachlegen</button>` : ''}<button class="mini" data-tu="raus" data-id="${p.id}" aria-label="${esc(p.name)} entfernen">×</button></li>`).join('')}</ul>
      <button class="kn gross" data-tu="los"${karten ? '' : ' disabled'}>Runde starten</button>`);
    const alle = Object.entries(MUSTER).map(([k, m]) => [k, m.name]), v = TON.stimmen;
    setze($('#einst'), `<h2>Einstellungen</h2>
      <div class="stufen">${[0, 1, 2].map(i => `<div>${e.stufen[i] ? musterBild(e.stufen[i]) : '<span class="mb leer"></span>'}<span>${NR[i]} Bingo</span>${wahl('stufe' + i, [...alle, ['', 'Gibt es nicht']], e.stufen[i] || '', NR[i] + ' Bingo')}</div>`).join('')}</div>
      <div class="felder">
      ${feld('Eine Karte kostet', wahl('preis', PREISE[e.art].map(n => [n, n ? g(n) : 'nichts']), e.preis, 'Preis pro Karte'))}
      ${feld('Gespielt wird um', S.runde > 1 ? `<b>${e.art === 'chips' ? 'Chips' : 'Euro'}</b>` : wahl('art', [['chips', 'Chips (100 zum Start)'], ['euro', 'Euro (Strichliste)']], e.art, 'Währung'))}
      ${feld('Karten pro Person', wahl('max', [1, 2, 3, 4, 6].map(n => [n, n === 1 ? '1' : `bis zu ${n}`]), e.max, 'Karten pro Person'))}
      ${feld('Zahlen markieren', wahl('selbst', [['1', 'jeder selbst'], ['0', 'automatisch']], e.selbst ? '1' : '0', 'Zahlen markieren'))}
      ${feld('Tempo bei Automatik', wahl('tempo', [4, 5, 7, 10, 15].map(n => [n, `alle ${n} Sekunden`]), e.tempo, 'Tempo'))}
      ${feld('Stimme', v.length ? wahl('stimmwahl', v.map(x => [x.voiceURI, x.name]), TON.stimme.voiceURI, 'Stimme') : '<b>keine deutsche gefunden</b>')}
      </div>${schalter('sprueche', 'Sprüche zu besonderen Zahlen')}
      ${S.runde > 1 ? (resetFrage ? `<p class="frage">Alle Konten auf Anfang? <button class="mini" data-tu="reset">Ja, zurücksetzen</button> <button class="mini" data-tu="resetnein">Nein</button></p>` : '<button class="link" data-tu="resetfrage">Alle Konten zurücksetzen</button>') : ''}`);
  }
  const zielListe = () => { const pr = preise(S.topf, ziele().length); return ziele().map((z, i) => { const w = S.gewinne.find(x => x.stufe === i); return `<li class="${w ? 'weg' : i === S.stufe ? 'jetzt' : ''}">${musterBild(z)}<div><span>${NR[i]} Bingo${kostet() ? `: ${g(pr[i])}` : ''}</span><b>${w ? esc(w.namen.join(', ')) : MUSTER[z].name}</b></div></li>`; }).join(''); };
  function spiel() {
    const n = S.gezogen[S.gezogen.length - 1], z = new Set(S.gezogen);
    setze($('#jetzt'), `${n ? kugel(n, 'riese rollt') : '<p class="warte">Drück die Leertaste für die erste Kugel.</p>'}`);
    setze($('#tafel'), [0, 1, 2, 3, 4].map(r => `<div class="s${r}"><b>${'BINGO'[r]}</b>${REGELN.reihe(r * 15 + 1, r * 15 + 15).map(x => `<span class="${z.has(x) ? 'da' : ''}${x === n ? ' neu' : ''}">${x}</span>`).join('')}</div>`).join(''));
    setze($('#ziele'), `<ol>${zielListe()}</ol>`);
    setze($('#runde'), `<div class="letzte">${S.gezogen.slice(-6, -1).reverse().map(x => kugel(x)).join('')}<span>${S.gezogen.length} von 75</span></div>
      <div class="tasten"><button class="kn gross" data-tu="zieh"${S.sack.length ? '' : ' disabled'}>Nächste Kugel</button><button class="kn" data-tu="auto" aria-pressed="${auto}">${auto ? 'Automatik stoppen' : 'Automatik starten'}</button><button class="kn leise" data-tu="nochmal"${n ? '' : ' disabled'}>Wiederholen</button></div>
      <ul class="spieler">${aktiv().map(p => `<li${besteKarte(p).fehlt <= 1 ? ' class="heiss"' : ''}>${punkt(p)}<b>${esc(p.name)}</b>${besteKarte(p).fehlt <= 1 ? ' fehlt nur 1 Zahl' : ''}</li>`).join('')}</ul>
      <button class="link" data-tu="abbruch">Runde abbrechen${kostet() ? ' und offene Gewinne zurückgeben' : ''}</button>`);
  }
  function ende() {
    const l = [...S.spieler].filter(p => !p.raus || p.konto !== (S.einst.art === 'chips' ? p.konto : 0)).sort((a, b) => b.konto - a.konto);
    const aus = S.einst.art === 'euro' ? REGELN.ausgleich(S.spieler) : [];
    setze($('#ende'), `<section><h2>${S.abgebrochen ? 'Runde abgebrochen' : `Runde ${S.runde} ist vorbei`}</h2><ol class="sieger">${zielListe().replaceAll('class="jetzt"', '')}</ol><button class="kn gross" data-tu="naechste">Nächste Runde</button></section>
      <section><h2>${S.einst.art === 'euro' ? 'Strichliste' : 'Chipstand'}</h2><ul class="konten">${l.map(p => `<li><b>${esc(p.name)}</b><span class="${p.konto < 0 ? 'minus' : ''}">${S.einst.art === 'euro' && p.konto > 0 ? '+' : ''}${g(p.konto)}</span></li>`).join('')}</ul>
      ${aus.length ? `<h3>So seid ihr quitt</h3><ul class="quitt">${aus.map(a => `<li>${esc(a.von)} gibt ${esc(a.an)} <b>${g(a.betrag)}</b></li>`).join('')}</ul>` : ''}</section>`);
  }
  function jubel() {
    const el = $('#jubel'), h = S.halt; el.hidden = !h; if (!h) { setze(el, ''); return; }
    const z = new Set(S.gezogen);
    const karten = h.karten.slice(0, 3).map(t => { const p = S.spieler.find(q => q.id === t.id); return `<figure class="karte tinte${p.farbe}"><div class="feldkopf">${[...'BINGO'].map(b => `<b>${b}</b>`).join('')}</div><div class="zahlen">${t.z.map((n, i) => `<span class="${!n || z.has(n) ? 'st' : ''}${t.felder.includes(i) ? ' win' : ''}">${n || 'frei'}</span>`).join('')}</div><figcaption>${esc(p.name)}</figcaption></figure>`; }).join('');
    const namen = h.ids.map(id => S.spieler.find(p => p.id === id).name);
    setze(el, `<div class="blatt"><h2>${h.art === 'ruf' ? 'Bingo!' : `${NR[h.stufe]} Bingo`}</h2><p class="wer">${esc(namen.join(' und '))}${h.art === 'gewinn' && kostet() ? ` ${namen.length > 1 ? 'bekommen je' : 'bekommt'} ${g(h.anteil[0])}` : ''}</p><div class="karten">${karten}</div>${h.art === 'ruf' ? '<div class="frist"><i></i></div><p>Hat noch jemand Bingo? Jetzt drücken, dann wird geteilt.</p>' : `<button class="kn gross" data-tu="weiter">${S.stufe + 1 >= ziele().length ? 'Zum Ergebnis' : 'Weiterspielen'}</button>`}</div>`);
  }

  /* ---------- Bedienung ---------- */
  const TU = {
    los: losgehts, zieh: () => { ziehe(); }, auto: () => setAuto(!auto), weiter, naechste, abbruch: abbrechen, reset: allesNeu,
    nochmal: () => { const n = S.gezogen[S.gezogen.length - 1]; if (n) TON.sag(`${buchstabe(n)}, ${n}`); },
    ton: () => { S.einst.stimme = !S.einst.stimme; if (!S.einst.stimme) TON.stumm(); fertig(); },
    voll: () => { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen().catch(() => {}); },
    raus: id => { const p = finde(id); if (!p || S.phase !== 'lobby') return; alleZurueck(p); p.raus = true; if (HANDY) HANDY.raus(id); fertig(); },
    chips: id => { const p = finde(id); if (p) { p.konto += STARTCHIPS; fertig(); } },
    resetfrage: () => { resetFrage = true; zeichne(); }, resetnein: () => { resetFrage = false; zeichne(); },
  };
  document.addEventListener('click', ev => { TON.an(); wach(); const b = ev.target.closest('[data-tu]'); if (b && !b.disabled) { TU[b.dataset.tu](b.dataset.id); if (!['resetfrage'].includes(b.dataset.tu)) b.blur(); } });
  document.addEventListener('change', ev => { const t = ev.target; if (t.dataset.e) einstellen(t.dataset.e, t.value); if (t.dataset.h) { S.einst[t.dataset.h] = t.checked; fertig(); } });
  document.addEventListener('keydown', ev => {
    if (ev.target.closest('select,input,button,a') || ev.ctrlKey || ev.metaKey || ev.altKey || ev.repeat) return;
    TON.an();
    if (ev.code === 'Space') { ev.preventDefault(); if (S.halt) { if (S.halt.art === 'gewinn') weiter(); } else if (S.phase === 'spiel') ziehe(); }
    else if (S.phase === 'spiel' && ev.key.toLowerCase() === 'a') setAuto(!auto);
    else if (S.phase === 'spiel' && ev.key.toLowerCase() === 'w') TU.nochmal();
  });
  let lock = null;
  async function wach() { try { if ('wakeLock' in navigator && !lock) { lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => { lock = null; }); } } catch { /* egal */ } }

  return { start() { if (S.halt && S.halt.art === 'ruf') haltUhr = setTimeout(auszahlen, FENSTER); zeichne(); }, zeichne, sicht, eingabe, mitspieler, gibtEs: id => !!finde(id), get stand() { return S; } };
})();

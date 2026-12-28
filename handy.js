'use strict';
/* Handy-Seite: Karten aussuchen, markieren, Bingo rufen. */
(() => {
  const { setze, MUSTER, geld, esc, musterBild, kugel, preise } = REGELN;
  const PREFIX = 'nisa-bingo-v1-', NR = ['Erstes', 'Zweites', 'Drittes'];
  const raum = (location.hash.slice(1) || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const ls = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch { /* egal */ } return null; };
  let token = ls('bingo_tok_' + raum);
  if (!token) { token = Math.random().toString(36).slice(2) + Date.now().toString(36); if (raum) ls('bingo_tok_' + raum, token); }
  let peer = null, conn = null, uhr = 0, puls = 0, st = null, lock = null, warHalt = '';
  let status = raum ? 'suche' : 'code'; // code | suche | online | weg | netz
  const $ = s => document.querySelector(s);

  /* ---------- Verbindung ---------- */
  function peerOpts() {
    const q = new URLSearchParams(location.search).get('peer');
    if (!q) return { debug: 0 };
    const [host, port] = q.split(':');
    return { host, port: Number(port) || 443, path: '/', secure: location.protocol === 'https:' && host !== 'localhost', debug: 0 };
  }
  function boot() {
    if (!raum) return zeichne();
    if (typeof Peer === 'undefined') { status = 'netz'; return zeichne(); }
    const p = peer = new Peer(undefined, peerOpts());
    p.on('open', () => { if (p === peer && !(conn && conn.open)) verbinde(); });
    p.on('disconnected', () => setTimeout(() => { try { if (!p.destroyed) p.reconnect(); } catch { /* egal */ } }, 1000));
    p.on('error', e => {
      if (p !== peer) return;
      if (e.type === 'peer-unavailable') { status = 'weg'; zeichne(); spaeter(3000); }
      else if (['network', 'server-error', 'socket-error', 'socket-closed'].includes(e.type)) { if (!(conn && conn.open)) { status = 'netz'; zeichne(); } spaeter(4000); }
    });
  }
  function spaeter(ms) {
    clearTimeout(uhr);
    uhr = setTimeout(() => {
      if (!peer || peer.destroyed) { peer = null; return boot(); }
      if (peer.disconnected) { try { peer.reconnect(); } catch { /* egal */ } return spaeter(2000); }
      if (!(conn && conn.open)) verbinde();
    }, ms);
  }
  function verbinde() {
    const alt = conn; conn = null;
    if (alt) { try { alt.removeAllListeners(); alt.close(); } catch { /* egal */ } }
    const c = peer.connect(PREFIX + raum, { reliable: true });
    if (!c) return spaeter(2000);
    conn = c; puls = Date.now();
    c.on('open', () => { if (c !== conn) return; status = 'online'; puls = Date.now(); sende({ t: 'hello', token }); zeichne(); });
    c.on('data', d => { if (c === conn) { puls = Date.now(); empfang(d); } });
    const weg = () => { if (c === conn) { status = 'weg'; zeichne(); spaeter(1500); } };
    c.on('close', weg); c.on('error', weg);
  }
  function sende(m) { try { if (conn && conn.open) conn.send(m); } catch { /* egal */ } }
  setInterval(() => {
    if (!raum || !conn) return;
    if (Date.now() - puls > 14000) { status = 'weg'; zeichne(); puls = Date.now(); try { conn.close(); } catch { /* egal */ } if (peer && !peer.destroyed && !peer.disconnected) verbinde(); else spaeter(500); }
    else sende({ t: 'puls' });
  }, 4000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { wach(); if (status !== 'online') spaeter(200); else sende({ t: 'puls' }); } });

  function empfang(d) {
    if (!d || d.t === 'puls') return;
    if (d.t === 'info') return meldung(d.msg);
    if (d.t !== 'state') return;
    st = d;
    const h = d.halt ? d.halt.art : '';
    if (d.ich && d.halt && h === 'gewinn' && warHalt !== 'gewinn') brumm(d.halt.ids.includes(d.ich.id) ? [200, 80, 200, 80, 500] : 80);
    warHalt = h;
    zeichne();
  }
  const brumm = m => { try { navigator.vibrate && navigator.vibrate(m); } catch { /* egal */ } };
  async function wach() { try { if ('wakeLock' in navigator && !lock) { lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => { lock = null; }); } } catch { /* egal */ } }
  let mt = 0;
  function meldung(t) { const m = $('#meldung'); m.textContent = t; m.classList.add('an'); clearTimeout(mt); mt = setTimeout(() => m.classList.remove('an'), 3500); }

  /* ---------- Zeichnen ---------- */
  const kopf = '<div class="feldkopf"><b>B</b><b>I</b><b>N</b><b>G</b><b>O</b></div>';
  const blatt = (t, p, rest = '') => `<div class="blatt"><h1>${t}</h1><p>${p}</p>${rest}</div>`;
  const g = n => geld(n, st.art);

  function zeichne() {
    let oben = '', mitte = '', unten = '';
    const ich = st && st.ich;
    if (status === 'code') mitte = blatt('Bingo-Abend', 'Gib den Raumcode ein, der am PC steht.', '<form data-f="code"><input id="code" aria-label="Raumcode" maxlength="6" autocomplete="off" autocapitalize="characters" spellcheck="false"><button class="kn gross">Beitreten</button></form>');
    else if (!st || (status !== 'online' && !ich)) mitte = status === 'netz' ? blatt('Kein Internet', 'Prüf WLAN oder mobile Daten. Es wird automatisch weiter versucht.') : status === 'weg' ? blatt('Der PC antwortet nicht', `Ist das Spiel dort offen, und steht da der Raum ${esc(raum)}? Es wird automatisch weiter versucht.`) : blatt('Einen Moment', `Verbindung zum Raum ${esc(raum)} wird aufgebaut.`);
    else if (!ich) mitte = blatt('Wer spielt mit?', 'Tipp deinen Namen ein, dann suchst du dir Karten aus.', `<form data-f="name"><input id="name" aria-label="Dein Name" maxlength="14" autocomplete="off" autocapitalize="words" spellcheck="false" value="${esc(ls('bingo_name') || '')}"><button class="kn gross">Mitspielen</button></form>${st.frei.length ? `<p>Du warst schon dabei?</p><div class="frei">${st.frei.map(p => `<button class="kn" data-nimm="${esc(p.id)}">${esc(p.name)}</button>`).join('')}</div>` : ''}`);
    else {
      const kosten = st.preis > 0;
      const leiste = `<div class="leiste"><b>${esc(ich.name)}</b>${kosten ? `<span>${g(ich.konto)}</span>` : ''}</div>${status !== 'online' ? '<p class="funk">Verbindung unterbrochen, wird neu aufgebaut.</p>' : ''}`;
      if (st.phase === 'lobby') {
        const hat = new Set(ich.karten.map(k => k.id)), alt = ich.letzte.filter(id => ich.angebot.some(k => k.id === id));
        oben = leiste;
        mitte = `<h1>Such dir ${st.max === 1 ? 'eine Karte' : `bis zu ${st.max} Karten`} aus</h1><p>${kosten ? `Jede Karte kostet ${g(st.preis)}. ` : ''}Nochmal antippen gibt sie zurück.</p>${alt.length && !hat.size ? `<button class="kn" data-s="nochmal">Karten der letzten Runde nehmen</button>` : ''}
          <div class="auswahl">${ich.angebot.map((k, i) => `<button class="karte klein papier${i % 4}${hat.has(k.id) ? ' meins' : ''}" data-k="${k.id}" aria-pressed="${hat.has(k.id)}" aria-label="Karte ${i + 1}">${kopf}<div class="zahlen">${k.z.map(n => `<span>${n || '★'}</span>`).join('')}</div></button>`).join('')}</div>
          <button class="link" data-s="mischen">Andere Karten zeigen</button>`;
        unten = `<p class="stand">${hat.size ? `Du hast ${hat.size === 1 ? '1 Karte' : `${hat.size} Karten`}${kosten ? ` für ${g(hat.size * st.preis)}` : ''}. Gleich geht es los.` : 'Noch keine Karte gewählt.'}</p>`;
      } else if (st.phase === 'spiel') {
        const n = st.gezogen.at(-1), z = new Set(st.gezogen), ziel = st.ziele[st.stufe], h = st.halt, dabei = h && h.ids.includes(ich.id);
        oben = `${leiste}<div class="ball">${n ? kugel(n, 'mittel rollt') + st.gezogen.slice(-5, -1).reverse().map(x => kugel(x)).join('') : '<p>Gleich kommt die erste Kugel.</p>'}</div>
          <div class="ziel">${musterBild(ziel)}<div><span>${NR[st.stufe]} Bingo${kosten ? `: ${g(preise(st.topf, st.ziele.length)[st.stufe])}` : ''}</span><b>${MUSTER[ziel].name}</b></div></div>`;
        if (!ich.karten.length) mitte = blatt('Du schaust diese Runde zu', 'In der nächsten Runde kannst du wieder Karten nehmen.');
        else {
          mitte = ich.karten.map((k, i) => `<div class="karte papier${i % 4} tinte${ich.farbe}">${kopf}<div class="zahlen">${k.z.map((x, f) => { const an = !x || (st.selbst ? k.m.includes(f) : z.has(x)); return `<button class="${an ? 'st' : ''}" data-f="${f}" data-karte="${k.id}"${x && st.selbst ? '' : ' disabled'} aria-pressed="${an}">${x || 'frei'}</button>`; }).join('')}</div></div>`).join('') + `<details><summary>Alle gezogenen Zahlen (${st.gezogen.length})</summary><p>${[...st.gezogen].sort((a, b) => a - b).join(', ') || 'Noch keine.'}</p></details>`;
          unten = h ? `<p class="stand">${dabei ? (h.art === 'ruf' ? 'Dein Bingo stimmt!' : `Dein Bingo!${kosten ? ` Du bekommst ${g(h.anteil[h.ids.indexOf(ich.id)])}.` : ''}`) : `Bingo von ${esc(h.namen.join(' und '))}`}</p>${h.art === 'ruf' && !dabei ? '<button class="kn bingo" data-s="bingo">Ich auch!</button>' : ''}`
            : `<button class="kn bingo" data-s="bingo"${ich.sperre || !n ? ' disabled' : ''}>${ich.sperre ? `Fehlalarm: noch ${ich.sperre} ${ich.sperre === 1 ? 'Kugel' : 'Kugeln'} warten` : 'Bingo!'}</button>`;
        }
      } else {
        const summe = st.gewinne.reduce((n, w) => n + w.meins, 0), oft = st.gewinne.filter(w => w.dabei).length;
        oben = leiste;
        mitte = blatt(oft ? 'Gewonnen!' : 'Runde vorbei', oft ? `Du hattest ${oft === 1 ? 'ein Bingo' : `${oft} Bingos`}${kosten ? ` und bekommst ${g(summe)}` : ''}.` : ich.karten.length ? 'Diesmal war es knapp daneben.' : 'In der nächsten Runde bist du dabei.', `<ul>${st.gewinne.map(w => `<li>${NR[w.stufe]} Bingo: <b>${esc(w.namen.join(', '))}</b></li>`).join('')}</ul>`);
      }
    }
    setze($('#oben'), oben);
    setze($('#mitte'), mitte); setze($('#unten'), unten);
    document.body.dataset.phase = ich ? st.phase : 'tuer';
  }

  /* ---------- Bedienung ---------- */
  document.addEventListener('click', ev => {
    wach();
    const b = ev.target.closest('button'); if (!b || b.disabled || !b.dataset) return;
    if (b.dataset.karte) {
      const f = +b.dataset.f, k = st.ich.karten.find(x => x.id === b.dataset.karte);
      if (status !== 'online') return meldung('Gerade keine Verbindung.');
      if (!st.gezogen.includes(k.z[f])) return meldung(`Die ${k.z[f]} wurde noch nicht gezogen.`);
      k.m = k.m.includes(f) ? k.m.filter(x => x !== f) : [...k.m, f]; brumm(20); zeichne();
      sende({ t: 'mark', k: k.id, i: f });
    } else if (b.dataset.k) sende({ t: 'waehle', k: b.dataset.k });
    else if (b.dataset.s) sende({ t: b.dataset.s });
    else if (b.dataset.nimm) sende({ t: 'nimm', id: b.dataset.nimm, token });
  });
  document.addEventListener('submit', ev => {
    ev.preventDefault(); wach();
    if (ev.target.dataset.f === 'code') { const c = $('#code').value.toUpperCase().replace(/[^A-Z0-9]/g, ''); if (c.length !== 6) return meldung('Der Code hat 6 Zeichen.'); location.hash = c; location.reload(); }
    else { const n = $('#name').value.trim(); if (!n) return meldung('Bitte einen Namen eintippen.'); ls('bingo_name', n); sende({ t: 'neu', name: n, token }); }
  });
  window.addEventListener('hashchange', () => location.reload());
  zeichne(); boot();
})();

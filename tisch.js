'use strict';
/* Handy-Verbindung am PC. Die Handys verbinden sich per WebRTC (PeerJS) direkt mit dieser Seite.
   Übernommen aus „Rosis letzte Runde“ und „duellumdiegeld“, ergänzt um einen Herzschlag. */
var HANDY = typeof Peer === 'undefined' ? null : (() => {
  const PREFIX = 'nisa-bingo-v1-', ORT = 'bingo-raum', Z = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const lies = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) || d; } catch { return d; } };
  const merk = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* egal */ } };
  let raum = lies(ORT, null);
  if (!raum) { raum = REGELN.mische([...Z]).slice(0, 6).join(''); merk(ORT, raum); }
  const marken = lies(ORT + '-handys', {}); // Token des Handys -> Spieler, damit es nach einem Abriss seinen Platz wiederfindet
  let peer = null, status = 'verbinde', warOffen = false, wieder = 0, takt = 0;
  const conns = new Map();

  function peerOpts() {
    const q = new URLSearchParams(location.search).get('peer');
    if (!q) return { debug: 0 };
    const [host, port] = q.split(':');
    return { host, port: Number(port) || 443, path: '/', secure: location.protocol === 'https:' && host !== 'localhost', debug: 0 };
  }
  function neuVerbinden() {
    clearTimeout(wieder);
    wieder = setTimeout(() => { if (!peer || peer.destroyed || !peer.disconnected) return; try { peer.reconnect(); } catch { /* egal */ } neuVerbinden(); }, 3000);
  }
  function setze(s) { if (s !== status) { status = s; SPIEL.zeichne(); } }
  function start() {
    if (peer || location.protocol === 'file:') return;
    peer = new Peer(PREFIX + raum, peerOpts()); warOffen = false;
    peer.on('open', () => { warOffen = true; setze('bereit'); });
    peer.on('connection', c => {
      const e = { conn: c, pid: null, token: '', zuletzt: '', puls: Date.now() };
      conns.set(c.connectionId, e);
      c.on('open', sende);
      c.on('data', d => { e.puls = Date.now(); try { empfang(e, d); } catch (x) { console.error(x); } });
      const weg = () => { if (conns.delete(c.connectionId)) { SPIEL.zeichne(); sende(); } };
      c.on('close', weg); c.on('error', weg);
    });
    peer.on('disconnected', () => { setze('verbinde'); neuVerbinden(); });
    peer.on('error', e => {
      if (e.type === 'unavailable-id') { setze('verbinde'); nochmal(4000); } // nach Neuladen ist der Raum kurz noch belegt
      else if (['network', 'server-error', 'socket-error', 'socket-closed'].includes(e.type)) {
        if (warOffen && peer && !peer.destroyed) { setze('verbinde'); neuVerbinden(); } else { setze('fehler'); nochmal(5000); }
      }
    });
  }
  function nochmal(ms) { try { peer.destroy(); } catch { /* egal */ } peer = null; conns.clear(); setTimeout(start, ms); }
  setInterval(() => { for (const e of [...conns.values()]) if (Date.now() - e.puls > 25000) { conns.delete(e.conn.connectionId); try { e.conn.close(); } catch { /* egal */ } SPIEL.zeichne(); sende(); } }, 5000);

  const da = id => { for (const e of conns.values()) if (e.pid === id && e.conn.open) return true; return false; };
  const schick = (e, m) => { try { if (e.conn.open) e.conn.send(m); } catch { /* egal */ } };
  function jetzt() {
    takt = 0;
    for (const e of conns.values()) {
      if (!e.conn.open) continue;
      const s = SPIEL.sicht(e.pid), j = JSON.stringify(s);
      if (j !== e.zuletzt) { e.zuletzt = j; schick(e, s); }
    }
  }
  function sende() { if (!takt) takt = setTimeout(jetzt, 40); }
  function platz(e, id) {
    for (const o of conns.values()) if (o !== e && o.pid === id) {
      if (o.conn.open && o.token !== e.token) return schick(e, { t: 'info', msg: 'Der Platz ist schon mit einem anderen Handy verbunden.' });
      o.pid = null;
    }
    e.pid = id;
    if (e.token) { for (const t in marken) if (marken[t] === id) delete marken[t]; marken[e.token] = id; merk(ORT + '-handys', marken); }
    SPIEL.zeichne();
  }
  function empfang(e, d) {
    if (!d || typeof d !== 'object') return;
    if (d.t === 'puls') return schick(e, { t: 'puls' });
    if (d.token) e.token = String(d.token).slice(0, 60);
    e.zuletzt = '';
    if (d.t === 'hello') { const id = Object.hasOwn(marken, e.token) && marken[e.token]; if (id && SPIEL.gibtEs(id)) platz(e, id); }
    else if (d.t === 'neu') {
      const n = String(d.name || '').replace(/\s+/g, ' ').trim().slice(0, 14);
      if (!n) schick(e, { t: 'info', msg: 'Bitte einen Namen eintippen.' });
      else if (!e.pid) { const id = SPIEL.mitspieler(n); if (id) platz(e, id); else schick(e, { t: 'info', msg: 'Mehr als 30 Leute passen nicht rein.' }); }
    } else if (d.t === 'nimm') { if (SPIEL.gibtEs(d.id)) platz(e, d.id); }
    else if (e.pid) { const msg = SPIEL.eingabe(e.pid, d); if (msg) schick(e, { t: 'info', msg }); }
    sende();
  }
  function raus(id) { for (const e of conns.values()) if (e.pid === id) e.pid = null; for (const t in marken) if (marken[t] === id) delete marken[t]; merk(ORT + '-handys', marken); }
  function adresse() { const u = new URL('handy.html', location.href); u.search = location.search; u.hash = raum; return u.toString(); }
  function qr() { const q = qrcode(0, 'M'); q.addData(adresse()); q.make(); return q.createSvgTag({ cellSize: 8, margin: 16, scalable: true }); }
  return { start, da, sende, raus, adresse, qr, get raum() { return raum; }, get status() { return status; } };
})();

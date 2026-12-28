'use strict';
/* Ansage per Browser-Stimme und kleine Klänge. */
const TON = (() => {
  let ac = null, stimmen = [];
  const synth = window.speechSynthesis;
  const LS = 'bingo-stimme';
  let wunsch = ''; try { wunsch = localStorage.getItem(LS) || ''; } catch { /* egal */ }
  const note = v => (/natural|neural|premium|enhanced|erweitert/i.test(v.name) ? 40 : 0) + (/google|siri|online/i.test(v.name) ? 20 : 0) + (/anna|katja|petra|markus|conrad/i.test(v.name) ? 8 : 0) + (/^de.DE/i.test(v.lang) ? 5 : 0) - (/eddy|flo|grandma|grandpa|oma|opa|reed|rocko|sandy|shelley/i.test(v.name) ? 30 : 0);
  function lade() { if (synth) stimmen = synth.getVoices().filter(v => /^de/i.test(v.lang || '')).sort((a, b) => note(b) - note(a)); }
  lade(); if (synth && synth.addEventListener) synth.addEventListener('voiceschanged', () => { lade(); if (typeof SPIEL !== 'undefined') SPIEL.zeichne(); });
  const aktuelle = () => stimmen.find(v => v.voiceURI === wunsch) || stimmen[0] || null;
  function sag(text) {
    if (!synth) return;
    synth.cancel();
    const u = new SpeechSynthesisUtterance(text), v = aktuelle();
    u.lang = 'de-DE'; if (v) u.voice = v; u.rate = .95;
    setTimeout(() => synth.speak(u), 60); // direkt nach cancel() verschluckt Chrome sonst den Text
  }
  function an() { try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume(); } catch { /* egal */ } }
  function toene(l, art = 'triangle', laut = .2) {
    if (!ac || ac.state !== 'running') return;
    l.forEach(([f, start, dauer]) => {
      const t = ac.currentTime + start, o = ac.createOscillator(), g = ac.createGain();
      o.type = art; o.frequency.value = f; o.connect(g); g.connect(ac.destination);
      g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(laut, t + .01); g.gain.exponentialRampToValueAtTime(.0001, t + dauer);
      o.start(t); o.stop(t + dauer + .02);
    });
  }
  return {
    an, sag, stumm: () => synth && synth.cancel(),
    kugel: () => toene([[190, 0, .07], [240, .08, .07], [170, .15, .07], [320, .24, .16]]),
    ruf: () => toene([[523, 0, .15], [659, .1, .15], [784, .2, .3]]),
    jubel: () => toene([[523, 0, .2], [659, .13, .2], [784, .26, .2], [1047, .39, .7], [784, .39, .7], [659, .39, .7]]),
    falsch: () => toene([[200, 0, .25], [150, .22, .4]], 'sawtooth', .1),
    get stimmen() { return stimmen; }, get stimme() { return aktuelle(); },
    waehle(uri) { wunsch = uri; try { localStorage.setItem(LS, uri); } catch { /* egal */ } },
  };
})();

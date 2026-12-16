/* Postcard from Italy - City Defense: shared game engine.
   Used by every city page (game.html = Rome, napoli.html = Naples, ...).
   The city page loads this file first, then defines its own data in a second script
   (STAGES, TOWERS, SPR, SPRT, BOSS_*, CARD_*, map painters and the city switches below),
   then calls pfiStart().
   City switches (set by each city): CITY_NO (save prefix), STAGE_NEEDS (unlock rules),
   TUTORIAL, VIEW_TOP, STORN_BALL, SUPPLI_PIZZA, SP_BURST, SP_CONF, SPVEH, optional drawCityFx(g).
   Only the Rome/Naples conversation edits this file. */
var CELL = 48, SC = 3, OUT = '#5b4a3a', TAU = 6.2832;
var pendingFund = 0, EXT = 150, WV, HV, carryNote = '', COLS, ROWS, W, H, stage, stageIdx = 0, MAXW, R;
var pts, segs, total, pathCells, blocked, bg, PS;

var canvas = document.getElementById('game');
var ctx = canvas.getContext('2d');
var $ = function (id) { return document.getElementById(id); };
var hMoney = $('hMoney'), hLives = $('hLives'), hWave = $('hWave'), msgEl = $('msg');
var waveBtn = $('waveBtn'), speedBtn = $('speedBtn'), sndBtn = $('sndBtn'), musBtn = $('musBtn'), shopEl = $('shop'), wheelEl = $('wheel'), wheelCell = null, wheelTower = null, stagesEl = $('stages'), stageSub = $('stageSub');
var ICON_SND = '<svg viewBox="0 0 16 16"><path d="M2 6h2.6L8 3v10L4.6 10H2z" fill="currentColor"/>', ICON_MUS = '<svg viewBox="0 0 16 16"><path d="M6 11.5V3.5l7-1.5v8" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round"/><ellipse cx="4.6" cy="11.8" rx="2.2" ry="1.7" fill="currentColor"/><ellipse cx="11.6" cy="10.3" rx="2.2" ry="1.7" fill="currentColor"/>';
function setBtn(b, w, n, v) {
  var on = v === 'on', snd = b.id === 'sndBtn';
  b.className = 'ic' + (on ? '' : ' off'); b.setAttribute('aria-label', snd ? 'Sound effects' : 'Music'); b.title = snd ? 'Sound effects' : 'Music';
  if (snd) { var pts = [], q; for (q = 0; q < 16; q++) { var rr2 = q % 2 ? 3.4 : 7.2, aa = q / 16 * 6.2832 - 1.5708; pts.push((8 + Math.cos(aa) * rr2).toFixed(1) + ',' + (8 + Math.sin(aa) * rr2).toFixed(1)); } b.innerHTML = '<svg viewBox="0 0 16 16"><polygon points="' + pts.join(' ') + '" fill="currentColor" stroke="currentColor" stroke-width="0.6" stroke-linejoin="round"/>' + (on ? '' : '<path d="M2 14L14 2" stroke="#b3261e" stroke-width="1.8" stroke-linecap="round"/>') + '</svg>'; return; }
  b.innerHTML = (snd ? ICON_SND + (on ? '<path d="M10.2 5.6q1.8 2.4 0 4.8M12 3.8q3.2 4.2 0 8.4" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/>' : '<path d="M10 5.5l4 5M14 5.5l-4 5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>') : ICON_MUS + (on ? '' : '<path d="M2 14L14 2" stroke="#d6403a" stroke-width="1.8" stroke-linecap="round"/>')) + '</svg>';
}
var playBtn = $('playBtn'), pauseBtn = $('pauseBtn'), pauseTag = $('pauseTag'), paused = false;
function updSpeed() { speedBtn.classList.toggle('on', gameSpeed === 2); playBtn.classList.toggle('on', !paused); pauseBtn.classList.toggle('on', paused); pauseTag.hidden = !paused; }
var musWasOn = false;
function setPaused(v) {
  v = !!v; if (v === paused) return;
  paused = v; updSpeed();
  if (paused) { musWasOn = SND.musicIsOn(); if (musWasOn) SND.musicStop(); sfx('pausa', 0); }
  else if (musWasOn) { musWasOn = false; if (musPref) SND.musicResume(); }
}
setBtn(sndBtn,'Sound: ','Sfx ','on'); setBtn(musBtn,'Music: ','Mus ','off');
var infoText = $('infoText'), upBtn = $('upBtn'), sellBtn = $('sellBtn');
var ovStars = $('ovStars'), overlay = $('overlay'), ovTitle = $('ovTitle'), ovText = $('ovText'), ovBtn = $('ovBtn');
var pcCaption = $('pcCaption'), pcNum = $('pcNum');


function buildPath(list) {
  var sg = [], tot = 0;
  for (var k = 0; k < list.length - 1; k++) {
    var len = Math.hypot(list[k + 1].x - list[k].x, list[k + 1].y - list[k].y);
    sg.push({ a: list[k], b: list[k + 1], len: len, start: tot });
    tot += len;
  }
  return { pts: list, segs: sg, total: tot };
}
function posAt(d, pi) {
  var sg = PS[pi || 0].segs;
  for (var i = 0; i < sg.length; i++) {
    var s = sg[i];
    if (d <= s.start + s.len || i === sg.length - 1) {
      var t = Math.min(1, Math.max(0, (d - s.start) / s.len));
      return { x: s.a.x + (s.b.x - s.a.x) * t, y: s.a.y + (s.b.y - s.a.y) * t };
    }
  }
}
function distToPath(px, py) {
  var best = 1e9;
  for (var q = 0; q < PS.length; q++) {
    var sg = PS[q].segs;
    for (var i = 0; i < sg.length; i++) {
      var s = sg[i], dx = s.b.x - s.a.x, dy = s.b.y - s.a.y;
      var t = Math.max(0, Math.min(1, ((px - s.a.x) * dx + (py - s.a.y) * dy) / (s.len * s.len)));
      var d = Math.hypot(px - (s.a.x + dx * t), py - (s.a.y + dy * t));
      if (d < best) best = d;
    }
  }
  return best;
}
var voxCache = {};
function voxLoad(k) {
var a = voxCache[k]; if (a === false) return null;
if (!a) { a = voxCache[k] = new Audio('audio/boss/' + k + '.mp3'); a.preload = 'auto'; a.addEventListener('error', function () { voxCache[k] = false; }); }
return a;
}
function voxPlay(list) {
var k = list[Math.floor(Math.random() * list.length)], a = voxLoad(k);
if (!a) return;
if (window.__sndOn === false) return;
try { a.volume = window.__sfxV == null ? 1 : window.__sfxV; a.currentTime = 0; var pr = a.play(); if (pr && pr.catch) pr.catch(function () {}); } catch (e) {}
}

var SND = (function () {
var AC = null, master = null, mbus = null, sfxV = 1, musV = 1, vol = 0.7, custom = {}, musicTimer = null, musicNext = 0, musicStep = 0, musicOn = false;

/* ---------- primitive di sintesi ---------- */
function tone(c, out, t, o) {
  var osc = c.createOscillator(), g = c.createGain(), dur = o.dur, pk = o.gain == null ? 0.3 : o.gain, a = o.att || 0.005;
  osc.type = o.type || 'sine';
  osc.frequency.setValueAtTime(o.f0, t);
  if (o.f1) osc.frequency.exponentialRampToValueAtTime(o.f1, t + dur);
  if (o.vib) {
    var lfo = c.createOscillator(), lg = c.createGain();
    lfo.frequency.value = o.vibf || 6; lg.gain.value = o.vib; lfo.connect(lg); lg.connect(osc.frequency); lfo.start(t); lfo.stop(t + dur + 0.05);
  }
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(pk, t + a);
  if (o.hold) g.gain.setValueAtTime(pk, t + o.hold);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g); g.connect(out); osc.start(t); osc.stop(t + dur + 0.03);
}
function noise(c, out, t, o) {
  var n = Math.max(1, Math.floor(c.sampleRate * o.dur)), buf = c.createBuffer(1, n, c.sampleRate), d = buf.getChannelData(0), i;
  for (i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
  var src = c.createBufferSource(); src.buffer = buf;
  var f = c.createBiquadFilter(); f.type = o.type || 'bandpass'; f.Q.value = o.q || 1;
  f.frequency.setValueAtTime(o.f0 || 1000, t); if (o.f1) f.frequency.exponentialRampToValueAtTime(o.f1, t + o.dur);
  var g = c.createGain(), pk = o.gain == null ? 0.3 : o.gain, a = o.att || 0.004;
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(pk, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
  src.connect(f); f.connect(g); g.connect(out); src.start(t); src.stop(t + o.dur + 0.03);
}
function mtof(m) { return 440 * Math.pow(2, (m - 69) / 12); }
function notes(c, out, t, list, o) {
  list.forEach(function (m, i) { tone(c, out, t + i * o.step, { type: o.type || 'triangle', f0: mtof(m), dur: o.dur || o.step * 1.6, gain: o.gain || 0.22, att: 0.008 }); });
}

/* ---------- definizioni: id, nome, gruppo, quando suona, funzione ---------- */
var DEFS = [
  // Torri
  { id: 'suppli_lancio', g: 'Torri', n: 'Lancio del supplì', w: 'Il cucchiaio o il cannone del Lanciasupplì spara.', fn: function (c, o, t) {
    tone(c, o, t, { type: 'triangle', f0: 620, f1: 170, dur: 0.14, gain: 0.3 }); noise(c, o, t, { dur: 0.12, type: 'bandpass', f0: 2500, f1: 700, q: 0.8, gain: 0.18 }); } },
  { id: 'suppli_colpo', g: 'Torri', n: 'Supplì che colpisce', w: 'Il supplì arriva sul nemico: splat.', fn: function (c, o, t) {
    noise(c, o, t, { dur: 0.13, type: 'lowpass', f0: 1800, f1: 300, gain: 0.35 }); tone(c, o, t, { type: 'sine', f0: 190, f1: 60, dur: 0.14, gain: 0.35 }); } },
  { id: 'gladiatore_colpo', g: 'Torri', n: 'Spada del gladiatore', w: 'Il gladiatore affonda la spada.', fn: function (c, o, t) {
    noise(c, o, t, { dur: 0.16, type: 'highpass', f0: 700, f1: 5000, q: 0.7, gain: 0.25 });
    [1180, 1770, 2650].forEach(function (f, i) { tone(c, o, t + 0.12, { type: 'sine', f0: f, dur: 0.28 - i * 0.05, gain: 0.14 }); }); } },
  { id: 'trevi_spruzzo', g: 'Torri', n: 'Getto della Trevi', w: 'La fontana spruzza e rallenta un nemico.', fn: function (c, o, t) {
    noise(c, o, t, { dur: 0.4, att: 0.12, type: 'bandpass', f0: 1400, f1: 3200, q: 0.9, gain: 0.22 });
    for (var i = 0; i < 6; i++) tone(c, o, t + 0.04 + i * 0.05 + Math.random() * 0.03, { type: 'sine', f0: 700 + Math.random() * 900, f1: 1500 + Math.random() * 800, dur: 0.07, gain: 0.08 }); } },
  { id: 'stornello_nota', g: 'Torri', n: 'Nota dello stornellatore', w: 'Lo stornellatore canta una nota.', fn: function (c, o, t) {
    var f = [392, 440, 494, 587, 659, 523][Math.floor(Math.random() * 6)];
    tone(c, o, t, { type: 'triangle', f0: f, f1: f * 1.01, dur: 0.5, gain: 0.16, att: 0.04, vib: 5, vibf: 6 });
    tone(c, o, t, { type: 'sine', f0: f * 2, dur: 0.4, gain: 0.05, att: 0.04, vib: 6, vibf: 6 }); } },
  { id: 'do_di_petto', g: 'Torri', n: 'Do di petto', w: 'Il tenore urla l\'acuto.', fn: function (c, o, t) {
    tone(c, o, t, { type: 'triangle', f0: 1046, f1: 1060, dur: 1.1, gain: 0.2, att: 0.05, vib: 14, vibf: 6.5, hold: 0.8 });
    tone(c, o, t, { type: 'sine', f0: 2093, dur: 0.9, gain: 0.06, att: 0.05, vib: 20, vibf: 6.5 });
    noise(c, o, t + 0.7, { dur: 0.35, att: 0.02, type: 'highpass', f0: 6000, gain: 0.06 }); } },
  { id: 'spugna_pulisce', g: 'Torri', n: 'Spugna che lava', w: 'Il netturbino strofina e lava.', fn: function (c, o, t) {
    noise(c, o, t, { dur: 0.3, att: 0.06, type: 'bandpass', f0: 900, f1: 2400, q: 1.1, gain: 0.16 });
    noise(c, o, t + 0.17, { dur: 0.26, att: 0.05, type: 'bandpass', f0: 2300, f1: 800, q: 1.1, gain: 0.14 });
    for (var i = 0; i < 3; i++) tone(c, o, t + 0.05 + i * 0.1 + Math.random() * 0.03, { type: 'sine', f0: 500 + Math.random() * 300, f1: 1100 + Math.random() * 500, dur: 0.06, gain: 0.07 }); } },
  { id: 'vigile_fischio', g: 'Torri', n: 'Fischietto del vigile', w: 'Il vigile spara un colpo ad area.', fn: function (c, o, t) {
    tone(c, o, t, { type: 'sine', f0: 2500, f1: 2800, dur: 0.32, gain: 0.2, vib: 90, vibf: 28, hold: 0.2 });
    tone(c, o, t, { type: 'sine', f0: 3100, dur: 0.3, gain: 0.05, vib: 60, vibf: 31 }); } },
  { id: 'vigile_alt', g: 'Torri', n: 'Alt! del Comandante', w: 'Livello 3: ferma tutti i nemici nel raggio.', fn: function (c, o, t) {
    tone(c, o, t, { type: 'sine', f0: 2300, f1: 2600, dur: 0.22, gain: 0.2, vib: 90, vibf: 26 });
    tone(c, o, t + 0.26, { type: 'sine', f0: 2300, f1: 2600, dur: 0.4, gain: 0.2, vib: 90, vibf: 26 });
    tone(c, o, t + 0.1, { type: 'square', f0: 150, f1: 110, dur: 0.35, gain: 0.08 }); } },
  // Nemici
  { id: 'nemico_colpito', g: 'Nemici', n: 'Nemico colpito', w: 'Un colpo che non basta a sconfiggerlo.', fn: function (c, o, t) {
    tone(c, o, t, { type: 'square', f0: 340, f1: 180, dur: 0.07, gain: 0.12 }); noise(c, o, t, { dur: 0.05, type: 'highpass', f0: 2500, gain: 0.1 }); } },
  { id: 'nemico_sconfitto', g: 'Nemici', n: 'Nemico sconfitto', w: 'Il nemico sparisce con una nuvoletta.', fn: function (c, o, t) {
    tone(c, o, t, { type: 'sine', f0: 420, f1: 980, dur: 0.14, gain: 0.28 }); noise(c, o, t, { dur: 0.1, type: 'bandpass', f0: 3000, q: 1.5, gain: 0.12 }); } },
  { id: 'turista_selfie', g: 'Nemici', n: 'Selfie del turista', w: 'Il turista si ferma a fotografare un monumento.', fn: function (c, o, t) {
    noise(c, o, t, { dur: 0.03, type: 'highpass', f0: 3500, gain: 0.35 }); tone(c, o, t + 0.04, { type: 'square', f0: 1500, dur: 0.03, gain: 0.12 });
    noise(c, o, t + 0.1, { dur: 0.05, type: 'highpass', f0: 2500, gain: 0.25 }); tone(c, o, t + 0.2, { type: 'sine', f0: 2200, f1: 2600, dur: 0.1, gain: 0.08 }); } },
  { id: 'clacson', g: 'Nemici', n: 'Clacson', w: 'Berlina e SUV suonano e fanno correre i vicini.', fn: function (c, o, t) {
    tone(c, o, t, { type: 'square', f0: 392, dur: 0.3, gain: 0.12, hold: 0.22 }); tone(c, o, t, { type: 'square', f0: 494, dur: 0.3, gain: 0.12, hold: 0.22 });
    tone(c, o, t + 0.34, { type: 'square', f0: 392, dur: 0.2, gain: 0.1, hold: 0.14 }); tone(c, o, t + 0.34, { type: 'square', f0: 494, dur: 0.2, gain: 0.1, hold: 0.14 }); } },
  { id: 'piccione_tubare', g: 'Nemici', n: 'Piccione che tuba', w: 'Entra un piccione.', fn: function (c, o, t) {
    [0, 0.16, 0.3].forEach(function (d, i) { tone(c, o, t + d, { type: 'sine', f0: 360 + i * 20, f1: 280, dur: 0.14, gain: 0.2, vib: 30, vibf: 22 }); }); } },
  { id: 'gabbiano_verso', g: 'Nemici', n: 'Gabbiano', w: 'Entra un gabbiano (o il Re dei piccioni).', fn: function (c, o, t) {
    tone(c, o, t, { type: 'sawtooth', f0: 900, f1: 1500, dur: 0.18, gain: 0.1, vib: 60, vibf: 18 }); tone(c, o, t + 0.18, { type: 'sawtooth', f0: 1500, f1: 800, dur: 0.3, gain: 0.1, vib: 60, vibf: 14 }); } },
  { id: 'centurione_cura', g: 'Nemici', n: 'Centurione che cura', w: 'Il supporto cura i nemici vicini (suono leggero).', fn: function (c, o, t) {
    notes(c, o, t, [79, 83, 86, 91], { step: 0.07, type: 'sine', gain: 0.1, dur: 0.18 }); } },
  { id: 'boss_arrivo', g: 'Nemici', n: 'Arriva un boss', w: 'Pullman, Re dei piccioni o Cesare in arrivo.', fn: function (c, o, t) {
    [0, 0.28, 0.56].forEach(function (d, i) { tone(c, o, t + d, { type: 'sine', f0: 110 - i * 12, f1: 45, dur: 0.3, gain: 0.5 }); noise(c, o, t + d, { dur: 0.1, type: 'lowpass', f0: 500, gain: 0.2 }); });
    notes(c, o, t + 0.84, [43, 43], { step: 0.2, type: 'sawtooth', gain: 0.14, dur: 0.5 }); } },
  // Monumenti e punti
  { id: 'monumento_colpito', g: 'Monumenti e punti', n: 'Monumento colpito', w: 'Una torre colpisce un monumento da demolire.', fn: function (c, o, t) {
    noise(c, o, t, { dur: 0.06, type: 'bandpass', f0: 900, q: 2, gain: 0.3 }); tone(c, o, t, { type: 'square', f0: 200, f1: 100, dur: 0.06, gain: 0.12 }); } },
  { id: 'monumento_demolito', g: 'Monumenti e punti', n: 'Monumento demolito', w: 'Il monumento crolla.', fn: function (c, o, t) {
    noise(c, o, t, { dur: 0.9, att: 0.01, type: 'lowpass', f0: 1400, f1: 90, q: 0.8, gain: 0.55 }); tone(c, o, t, { type: 'sine', f0: 95, f1: 28, dur: 0.8, gain: 0.55 });
    for (var i = 0; i < 9; i++) noise(c, o, t + 0.15 + Math.random() * 0.7, { dur: 0.04, type: 'bandpass', f0: 800 + Math.random() * 2500, q: 3, gain: 0.12 }); } },
  { id: 'moneta', g: 'Monumenti e punti', n: 'Moneta', w: 'Guadagni monete.', fn: function (c, o, t) {
    tone(c, o, t, { type: 'square', f0: 988, dur: 0.07, gain: 0.12 }); tone(c, o, t + 0.07, { type: 'square', f0: 1319, dur: 0.28, gain: 0.12, hold: 0.1 }); } },
  { id: 'allarme', g: 'Monumenti e punti', n: 'Allarme sporcizia', w: 'Un monumento sporco sta per costarti decoro.', fn: function (c, o, t) {
    tone(c, o, t, { type: 'square', f0: 880, f1: 880, dur: 0.09, gain: 0.1 }); tone(c, o, t + 0.12, { type: 'square', f0: 660, f1: 660, dur: 0.09, gain: 0.1 }); } },
  { id: 'decoro_perso', g: 'Monumenti e punti', n: 'Decoro perso', w: 'Un nemico arriva in fondo.', fn: function (c, o, t) {
    tone(c, o, t, { type: 'sawtooth', f0: 330, f1: 190, dur: 0.42, gain: 0.2, vib: 8, vibf: 7 }); tone(c, o, t + 0.05, { type: 'square', f0: 165, f1: 95, dur: 0.4, gain: 0.08 }); } },
  // Costruzione
  { id: 'costruisci', g: 'Costruzione', n: 'Costruzione torre', w: 'Piazzi una torre.', fn: function (c, o, t) {
    [0, 0.09].forEach(function (d) { noise(c, o, t + d, { dur: 0.05, type: 'bandpass', f0: 1200, q: 3, gain: 0.3 }); tone(c, o, t + d, { type: 'triangle', f0: 240, f1: 150, dur: 0.07, gain: 0.25 }); });
    notes(c, o, t + 0.2, [72, 76], { step: 0.08, type: 'triangle', gain: 0.14 }); } },
  { id: 'potenzia', g: 'Costruzione', n: 'Potenziamento', w: 'La torre sale di livello.', fn: function (c, o, t) {
    notes(c, o, t, [67, 71, 74, 79, 83], { step: 0.07, type: 'square', gain: 0.1, dur: 0.14 }); tone(c, o, t + 0.36, { type: 'triangle', f0: mtof(86), dur: 0.35, gain: 0.18 }); } },
  { id: 'vendi', g: 'Costruzione', n: 'Vendita', w: 'Vendi una torre e ricevi monete.', fn: function (c, o, t) {
    for (var i = 0; i < 5; i++) tone(c, o, t + i * 0.055, { type: 'square', f0: 1319 + (i % 2) * 330, dur: 0.1, gain: 0.08 }); noise(c, o, t, { dur: 0.04, type: 'highpass', f0: 3000, gain: 0.15 }); } },
  { id: 'errore', g: 'Costruzione', n: 'Non si può', w: 'Casella occupata o monete insufficienti.', fn: function (c, o, t) {
    tone(c, o, t, { type: 'square', f0: 200, dur: 0.09, gain: 0.12 }); tone(c, o, t + 0.11, { type: 'square', f0: 150, dur: 0.14, gain: 0.12 }); } },
  // Partita
  { id: 'ondata_inizio', g: 'Partita', n: 'Inizio ondata', w: 'Parte una nuova ondata.', fn: function (c, o, t) {
    notes(c, o, t, [60, 64, 67], { step: 0.13, type: 'sawtooth', gain: 0.12, dur: 0.2 }); notes(c, o, t + 0.42, [72], { step: 0.1, type: 'sawtooth', gain: 0.14, dur: 0.5 }); } },
  { id: 'ondata_finita', g: 'Partita', n: 'Ondata respinta', w: 'Hai respinto tutti i nemici dell\'ondata.', fn: function (c, o, t) {
    notes(c, o, t, [72, 76, 79, 84], { step: 0.09, type: 'triangle', gain: 0.18, dur: 0.18 }); } },
  { id: 'vittoria', g: 'Partita', n: 'Quadro difeso', w: 'Vittoria.', fn: function (c, o, t) {
    notes(c, o, t, [67, 72, 76, 79, 76, 79, 84], { step: 0.13, type: 'square', gain: 0.1, dur: 0.22 }); notes(c, o, t + 0.9, [84, 88, 91], { step: 0.14, type: 'triangle', gain: 0.2, dur: 0.7 });
    notes(c, o, t, [48, 55, 60, 64], { step: 0.26, type: 'triangle', gain: 0.18, dur: 0.4 }); } },
  { id: 'sconfitta', g: 'Partita', n: 'Roma è caduta', w: 'Sconfitta.', fn: function (c, o, t) {
    notes(c, o, t, [67, 66, 65, 62], { step: 0.28, type: 'sawtooth', gain: 0.14, dur: 0.5 }); tone(c, o, t + 1.1, { type: 'sine', f0: 100, f1: 40, dur: 0.8, gain: 0.35 }); } },
  { id: 'click', g: 'Partita', n: 'Pulsante', w: 'Tocchi un pulsante o selezioni una torre.', fn: function (c, o, t) {
    tone(c, o, t, { type: 'square', f0: 700, f1: 520, dur: 0.04, gain: 0.1 }); } },
  { id: 'pausa', g: 'Partita', n: 'Pausa', w: 'Jingle brevissimo quando il gioco va in pausa.', fn: function (c, o, t) {
    tone(c, o, t, { type: 'square', f0: 784, dur: 0.07, gain: 0.09, att: 0.004 });
    tone(c, o, t + 0.08, { type: 'square', f0: 587, dur: 0.07, gain: 0.09, att: 0.004 });
    tone(c, o, t + 0.16, { type: 'triangle', f0: 392, dur: 0.16, gain: 0.16, att: 0.004 }); } }
];
var BYID = {}; DEFS.forEach(function (d) { BYID[d.id] = d; });

/* ---------- motore ---------- */
function ctx() {
  if (!AC) {
    var C = window.AudioContext || window.webkitAudioContext; AC = new C();
    master = AC.createGain(); master.gain.value = vol * sfxV; master.connect(AC.destination); mbus = AC.createGain(); mbus.gain.value = vol * musV; mbus.connect(AC.destination);
  }
  if (AC.state === 'suspended') AC.resume();
  return AC;
}
/* iOS: the Web Audio context only starts inside a real tap (touchend/click), and the side silent switch
   mutes it unless the page declares a 'playback' audio session or plays a real <audio> element. */
var silentEl = null, unlocked = false;
function unlock() {
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {}
  var c = ctx();
  try { var b = c.createBuffer(1, 1, 22050), sr = c.createBufferSource(); sr.buffer = b; sr.connect(c.destination); sr.start(0); } catch (e) {}
  if (!silentEl) {
    try {
      silentEl = document.createElement('audio');
      silentEl.src = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=';
      silentEl.loop = true; silentEl.setAttribute('playsinline', ''); silentEl.preload = 'auto'; silentEl.volume = 0.01;
      document.body.appendChild(silentEl);
    } catch (e) { silentEl = null; }
  }
  if (silentEl) { try { var pr = silentEl.play(); if (pr && pr.catch) pr.catch(function () {}); } catch (e) {} }
  if (c.state === 'suspended') { try { c.resume(); } catch (e) {} }
  unlocked = c.state === 'running' || unlocked;
}
['touchend', 'pointerup', 'click', 'keydown'].forEach(function (ev) {
  document.addEventListener(ev, function () { if (!unlocked || (AC && AC.state !== 'running')) unlock(); }, true);
});
document.addEventListener('visibilitychange', function () { if (!document.hidden && AC && AC.state !== 'running') { try { AC.resume(); } catch (e) {} } });
function play(id) {
  var c = ctx(), d = BYID[id]; if (!d) return;
  if (custom[id]) {
    var s = c.createBufferSource(); s.buffer = custom[id]; s.connect(master); s.start(); return;
  }
  d.fn(c, master, c.currentTime + 0.01);
}
function setVolume(v) { vol = v; if (master) master.gain.value = v * sfxV; if (mbus) mbus.gain.value = v * musV; }
function setSfxVol(v) { sfxV = Math.max(0, Math.min(1, v)); if (master) master.gain.value = vol * sfxV; }
function setMusVol(v) { musV = Math.max(0, Math.min(1, v)); if (mbus) mbus.gain.value = vol * musV; }
function setCustom(id, file, done) {
  var r = new FileReader();
  r.onload = function () {
    ctx().decodeAudioData(r.result, function (b) { custom[id] = b; done(true); }, function () { done(false); });
  };
  r.onerror = function () { done(false); };
  r.readAsArrayBuffer(file);
}
function clearCustom(id) { delete custom[id]; }
function hasCustom(id) { return !!custom[id]; }

/* ---------- musica di sottofondo: una traccia per città ----------
   Roma: saltarello in la minore (forma di danza popolare romana, tempo 6/8), composto in stile tradizionale */
function bars(list, pick) { var out = [], i, j; for (i = 0; i < list.length; i++) for (j = 0; j < 6; j++) out.push(list[i][j] || 0); return out; }
function bassBars(pairs) { var out = [], i; for (i = 0; i < pairs.length; i++) out.push(pairs[i][0], 0, 0, pairs[i][1], 0, 0); return out; }
var TRACKS_ROMA_CANTA = {
  E: 0.4161, n: 192,
  mel: [67, 0, 0, 0, 74, 76, 0, 0, 69, 0, 0, 74, 0, 0, 67, 71, 76, 0, 0, 67, 74, 0, 0, 0, 67, 0, 74, 0, 0, 0, 74, 67, 0, 0, 0, 67, 0, 0, 0, 67, 0, 71, 0, 69, 72, 74, 0, 0, 69, 0, 0, 71, 72, 67, 0, 71, 0, 67, 0, 0, 0, 67, 0, 72, 71, 69, 0, 0, 67, 0, 0, 71, 0, 69, 74, 72, 71, 74, 0, 67, 0, 78, 76, 0, 74, 0, 0, 0, 71, 72, 0, 78, 67, 0, 0, 71, 0, 69, 72, 71, 69, 67, 0, 0, 0, 67, 74, 0, 0, 72, 0, 0, 78, 74, 0, 0, 69, 67, 0, 0, 0, 67, 0, 0, 0, 69, 0, 0, 0, 69, 0, 74, 72, 0, 67, 0, 0, 0, 67, 0, 71, 72, 0, 0, 0, 74, 69, 67, 0, 0, 0, 71, 0, 69, 0, 74, 72, 67, 0, 0, 0, 69, 0, 76, 0, 67, 0, 0, 0, 67, 0, 71, 72, 74, 67, 71, 0, 69, 0, 72, 0, 69, 67, 71, 0, 76, 0, 0, 78, 74, 71, 0],
  len: [4, 0, 0, 0, 1, 3, 0, 0, 3, 0, 0, 3, 0, 0, 1, 1, 3, 0, 0, 1, 4, 0, 0, 0, 2, 0, 4, 0, 0, 0, 1, 4, 0, 0, 0, 4, 0, 0, 0, 2, 0, 2, 0, 1, 1, 3, 0, 0, 3, 0, 0, 1, 1, 2, 0, 2, 0, 4, 0, 0, 0, 2, 0, 1, 1, 2, 0, 0, 3, 0, 0, 1, 0, 1, 1, 1, 1, 2, 0, 2, 0, 1, 2, 0, 4, 0, 0, 0, 1, 1, 0, 1, 3, 0, 0, 2, 0, 1, 1, 1, 1, 4, 0, 0, 0, 1, 3, 0, 0, 3, 0, 0, 1, 3, 0, 0, 1, 4, 0, 0, 0, 4, 0, 0, 0, 4, 0, 0, 0, 2, 0, 1, 2, 0, 4, 0, 0, 0, 2, 0, 1, 4, 0, 0, 0, 1, 1, 4, 0, 0, 0, 1, 0, 1, 0, 1, 1, 4, 0, 0, 0, 1, 0, 1, 0, 4, 0, 0, 0, 1, 0, 1, 1, 1, 1, 2, 0, 2, 0, 1, 0, 1, 1, 2, 0, 3, 0, 0, 1, 1, 2, 0],
  bas: [40, 0, 0, 0, 47, 0, 0, 0, 50, 0, 0, 0, 45, 0, 0, 0, 43, 0, 0, 0, 50, 0, 0, 0, 43, 0, 0, 0, 50, 0, 0, 0, 43, 0, 0, 0, 50, 0, 0, 0, 43, 0, 0, 0, 50, 0, 0, 0, 43, 0, 0, 0, 50, 0, 0, 0, 43, 0, 0, 0, 50, 0, 0, 0, 43, 0, 0, 0, 50, 0, 0, 0, 43, 0, 0, 0, 50, 0, 0, 0, 50, 0, 0, 0, 45, 0, 0, 0, 43, 0, 0, 0, 50, 0, 0, 0, 43, 0, 0, 0, 50, 0, 0, 0, 43, 0, 0, 0, 50, 0, 0, 0, 43, 0, 0, 0, 50, 0, 0, 0, 43, 0, 0, 0, 50, 0, 0, 0, 45, 0, 0, 0, 52, 0, 0, 0, 48, 0, 0, 0, 43, 0, 0, 0, 43, 0, 0, 0, 50, 0, 0, 0, 43, 0, 0, 0, 50, 0, 0, 0, 43, 0, 0, 0, 50, 0, 0, 0, 43, 0, 0, 0, 50, 0, 0, 0, 45, 0, 0, 0, 52, 0, 0, 0, 40, 0, 0, 0, 47, 0, 0, 0]
};
var TRACKS_STORNELLO = {
  E: 0.140, n: 192,
  mel: [74, 71, 67, 71, 74, 79, 78, 0, 0, 76, 74, 72, 71, 0, 0, 69, 67, 69, 67, 0, 0, 0, 0, 0, 74, 71, 67, 71, 74, 79, 78, 0, 0, 76, 74, 76, 78, 0, 76, 0, 74, 0, 74, 0, 0, 0, 0, 0, 79, 0, 0, 79, 78, 79, 81, 0, 0, 79, 78, 76, 74, 0, 0, 72, 71, 72, 74, 0, 0, 0, 0, 0, 79, 0, 0, 79, 78, 79, 81, 0, 0, 79, 78, 76, 74, 0, 71, 0, 69, 0, 67, 0, 0, 0, 0, 0, 74, 71, 67, 71, 74, 79, 78, 78, 78, 76, 74, 72, 71, 71, 71, 69, 67, 69, 67, 67, 67, 67, 0, 0, 74, 71, 67, 71, 74, 79, 78, 78, 78, 76, 74, 76, 78, 78, 76, 76, 74, 74, 74, 74, 74, 74, 74, 74, 79, 79, 79, 79, 78, 79, 81, 81, 81, 79, 78, 76, 74, 74, 74, 72, 71, 72, 74, 74, 74, 0, 0, 0, 79, 79, 79, 79, 78, 79, 81, 81, 81, 79, 78, 76, 74, 74, 71, 71, 69, 69, 67, 0, 0, 0, 0, 0],
  len: [1, 1, 1, 1, 1, 1, 3, 0, 0, 1, 1, 1, 3, 0, 0, 1, 1, 1, 4, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 3, 0, 0, 1, 1, 1, 2, 0, 2, 0, 2, 0, 6, 0, 0, 0, 0, 0, 3, 0, 0, 1, 1, 1, 3, 0, 0, 1, 1, 1, 3, 0, 0, 1, 1, 1, 3, 0, 0, 0, 0, 0, 3, 0, 0, 1, 1, 1, 3, 0, 0, 1, 1, 1, 2, 0, 2, 0, 2, 0, 6, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 6, 0, 0, 0, 0, 0],
  bas: [43, 0, 0, 50, 0, 0, 50, 0, 0, 57, 0, 0, 43, 0, 0, 50, 0, 0, 43, 0, 0, 50, 0, 0, 43, 0, 0, 50, 0, 0, 50, 0, 0, 57, 0, 0, 43, 0, 0, 50, 0, 0, 50, 0, 0, 57, 0, 0, 43, 0, 0, 50, 0, 0, 50, 0, 0, 57, 0, 0, 48, 0, 0, 55, 0, 0, 50, 0, 0, 57, 0, 0, 43, 0, 0, 50, 0, 0, 50, 0, 0, 57, 0, 0, 50, 0, 0, 57, 0, 0, 43, 0, 0, 50, 0, 0, 43, 0, 0, 50, 0, 0, 50, 0, 0, 57, 0, 0, 43, 0, 0, 50, 0, 0, 43, 0, 0, 50, 0, 0, 43, 0, 0, 50, 0, 0, 50, 0, 0, 57, 0, 0, 43, 0, 0, 50, 0, 0, 50, 0, 0, 57, 0, 0, 43, 0, 0, 50, 0, 0, 50, 0, 0, 57, 0, 0, 48, 0, 0, 55, 0, 0, 50, 0, 0, 57, 0, 0, 43, 0, 0, 50, 0, 0, 50, 0, 0, 57, 0, 0, 50, 0, 0, 57, 0, 0, 43, 0, 0, 50, 0, 0],
  chd: [0, 0, 59, 0, 0, 62, 0, 0, 54, 0, 0, 57, 0, 0, 59, 0, 0, 62, 0, 0, 59, 0, 0, 62, 0, 0, 59, 0, 0, 62, 0, 0, 54, 0, 0, 57, 0, 0, 59, 0, 0, 62, 0, 0, 54, 0, 0, 57, 0, 0, 59, 0, 0, 62, 0, 0, 54, 0, 0, 57, 0, 0, 52, 0, 0, 55, 0, 0, 54, 0, 0, 57, 0, 0, 59, 0, 0, 62, 0, 0, 54, 0, 0, 57, 0, 0, 54, 0, 0, 57, 0, 0, 59, 0, 0, 62, 0, 0, 59, 0, 0, 62, 0, 0, 54, 0, 0, 57, 0, 0, 59, 0, 0, 62, 0, 0, 59, 0, 0, 62, 0, 0, 59, 0, 0, 62, 0, 0, 54, 0, 0, 57, 0, 0, 59, 0, 0, 62, 0, 0, 54, 0, 0, 57, 0, 0, 59, 0, 0, 62, 0, 0, 54, 0, 0, 57, 0, 0, 52, 0, 0, 55, 0, 0, 54, 0, 0, 57, 0, 0, 59, 0, 0, 62, 0, 0, 54, 0, 0, 57, 0, 0, 54, 0, 0, 57, 0, 0, 59, 0, 0, 62]
};
var TRACKS = {
  roma: {
    E: 0.14,
    mel: bars([
      [81, 0, 84, 83, 81, 0], [80, 0, 83, 81, 80, 0], [81, 84, 88, 86, 84, 83], [81, 0, 0, 76, 0, 0],
      [77, 0, 81, 80, 77, 0], [76, 0, 80, 77, 76, 0], [77, 81, 84, 83, 80, 76], [81, 0, 0, 0, 76, 77],
      [84, 0, 88, 86, 84, 0], [83, 0, 86, 84, 83, 0], [84, 88, 91, 89, 88, 86], [84, 0, 0, 79, 0, 0],
      [81, 0, 84, 83, 81, 0], [80, 0, 83, 81, 80, 0], [81, 84, 83, 80, 76, 80], [81, 0, 0, 0, 0, 0]
    ]),
    bas: bassBars([
      [45, 52], [40, 47], [45, 52], [45, 52], [50, 57], [40, 47], [50, 40], [45, 52],
      [48, 55], [43, 50], [48, 55], [48, 55], [45, 52], [40, 47], [45, 40], [45, 52]
    ])
  }
};
var TRK_TARANTELLA = {"E":0.12,"n":384,"mel":[69,67,65,67,69,74,76,0,73,69,73,76,74,72,69,72,74,77,76,0,0,73,69,0,74,70,67,70,74,79,77,0,0,76,74,72,73,76,73,69,73,76,74,0,0,0,0,0,81,79,77,76,74,76,76,73,76,81,79,76,77,76,74,72,69,72,73,0,76,0,79,0,79,77,74,79,77,74,76,74,72,74,76,77,76,73,69,73,76,73,74,0,0,0,0,0,69,67,65,67,69,74,76,76,73,69,73,76,74,72,69,72,74,77,76,76,76,73,69,69,74,70,67,70,74,79,77,77,77,76,74,72,73,76,73,69,73,76,74,74,74,74,74,74,81,79,77,76,74,76,76,73,76,81,79,76,77,76,74,72,69,72,73,73,76,76,79,79,79,77,74,79,77,74,76,74,72,74,76,77,76,73,69,73,76,73,74,74,74,74,74,0,69,67,65,67,69,74,76,0,73,69,73,76,74,72,69,72,74,77,76,0,0,73,69,0,74,70,67,70,74,79,77,0,0,76,74,72,73,76,73,69,73,76,74,0,0,0,0,0,81,79,77,76,74,76,76,73,76,81,79,76,77,76,74,72,69,72,73,0,76,0,79,0,79,77,74,79,77,74,76,74,72,74,76,77,76,73,69,73,76,73,74,0,0,0,0,0,69,67,65,67,69,74,76,76,73,69,73,76,74,72,69,72,74,77,76,76,76,73,69,69,74,70,67,70,74,79,77,77,77,76,74,72,73,76,73,69,73,76,74,74,74,74,74,74,81,79,77,76,74,76,76,73,76,81,79,76,77,76,74,72,69,72,73,73,76,76,79,79,79,77,74,79,77,74,76,74,72,74,76,77,76,73,69,73,76,73,74,74,74,74,74,0],"len":[1,1,1,1,1,1,2,0,1,1,1,1,1,1,1,1,1,1,3,0,0,1,2,0,1,1,1,1,1,1,3,0,0,1,1,1,1,1,1,1,1,1,6,0,0,0,0,0,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,2,0,2,0,2,0,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,5,0,0,0,0,0,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,0,1,1,1,1,1,1,2,0,1,1,1,1,1,1,1,1,1,1,3,0,0,1,2,0,1,1,1,1,1,1,3,0,0,1,1,1,1,1,1,1,1,1,6,0,0,0,0,0,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,2,0,2,0,2,0,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,5,0,0,0,0,0,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,0],"bas":[38,0,0,38,0,0,45,0,0,45,0,0,38,0,0,38,0,0,45,0,0,45,0,0,43,0,0,43,0,0,38,0,0,38,0,0,45,0,0,45,0,0,38,0,0,38,0,0,38,0,0,38,0,0,45,0,0,45,0,0,38,0,0,38,0,0,45,0,0,45,0,0,43,0,0,43,0,0,38,0,0,38,0,0,45,0,0,45,0,0,38,0,0,38,0,0,38,0,0,38,0,0,45,0,0,45,0,0,38,0,0,38,0,0,45,0,0,45,0,0,43,0,0,43,0,0,38,0,0,38,0,0,45,0,0,45,0,0,38,0,0,38,0,0,38,0,0,38,0,0,45,0,0,45,0,0,38,0,0,38,0,0,45,0,0,45,0,0,43,0,0,43,0,0,38,0,0,38,0,0,45,0,0,45,0,0,38,0,0,38,0,0,38,0,0,38,0,0,45,0,0,45,0,0,38,0,0,38,0,0,45,0,0,45,0,0,43,0,0,43,0,0,38,0,0,38,0,0,45,0,0,45,0,0,38,0,0,38,0,0,38,0,0,38,0,0,45,0,0,45,0,0,38,0,0,38,0,0,45,0,0,45,0,0,43,0,0,43,0,0,38,0,0,38,0,0,45,0,0,45,0,0,38,0,0,38,0,0,38,0,0,38,0,0,45,0,0,45,0,0,38,0,0,38,0,0,45,0,0,45,0,0,43,0,0,43,0,0,38,0,0,38,0,0,45,0,0,45,0,0,38,0,0,38,0,0,38,0,0,38,0,0,45,0,0,45,0,0,38,0,0,38,0,0,45,0,0,45,0,0,43,0,0,43,0,0,38,0,0,38,0,0,45,0,0,45,0,0,38,0,0,38,0,0],"chd":[0,0,57,0,0,57,0,0,64,0,0,64,0,0,57,0,0,57,0,0,64,0,0,64,0,0,62,0,0,62,0,0,57,0,0,57,0,0,64,0,0,64,0,0,57,0,0,57,0,0,57,0,0,57,0,0,64,0,0,64,0,0,57,0,0,57,0,0,64,0,0,64,0,0,62,0,0,62,0,0,57,0,0,57,0,0,64,0,0,64,0,0,57,0,0,57,0,0,57,0,0,57,0,0,64,0,0,64,0,0,57,0,0,57,0,0,64,0,0,64,0,0,62,0,0,62,0,0,57,0,0,57,0,0,64,0,0,64,0,0,57,0,0,57,0,0,57,0,0,57,0,0,64,0,0,64,0,0,57,0,0,57,0,0,64,0,0,64,0,0,62,0,0,62,0,0,57,0,0,57,0,0,64,0,0,64,0,0,57,0,0,57,0,0,57,0,0,57,0,0,64,0,0,64,0,0,57,0,0,57,0,0,64,0,0,64,0,0,62,0,0,62,0,0,57,0,0,57,0,0,64,0,0,64,0,0,57,0,0,57,0,0,57,0,0,57,0,0,64,0,0,64,0,0,57,0,0,57,0,0,64,0,0,64,0,0,62,0,0,62,0,0,57,0,0,57,0,0,64,0,0,64,0,0,57,0,0,57,0,0,57,0,0,57,0,0,64,0,0,64,0,0,57,0,0,57,0,0,64,0,0,64,0,0,62,0,0,62,0,0,57,0,0,57,0,0,64,0,0,64,0,0,57,0,0,57,0,0,57,0,0,57,0,0,64,0,0,64,0,0,57,0,0,57,0,0,64,0,0,64,0,0,62,0,0,62,0,0,57,0,0,57,0,0,64,0,0,64,0,0,57,0,0,57],"prc":[2,1,1,1,1,1,2,1,1,1,1,1,2,1,1,1,1,1,2,1,1,1,1,1,2,1,1,1,1,1,2,1,1,1,1,1,2,1,1,1,1,1,2,1,1,1,1,1,2,1,1,1,1,1,2,1,1,1,1,1,2,1,1,1,1,1,2,1,1,1,1,1,2,1,1,1,1,1,2,1,1,1,1,1,2,1,1,1,1,1,2,1,1,1,1,1,2,1,1,1,1,1,2,1,1,1,1,1,2,1,1,1,1,1,2,1,1,1,1,1,2,1,1,1,1,1,2,1,1,1,1,1,2,1,1,1,1,1,2,1,1,1,1,1,2,1,1,1,1,1,2,1,1,1,1,1,2,1,1,1,1,1,2,1,1,1,1,1,2,1,1,1,1,1,2,1,1,1,1,1,2,1,1,1,1,1,2,1,1,1,1,1,2,1,1,1,1,1,2,1,1,1,1,1,2,1,1,1,1,1,2,1,1,1,1,1,2,1,1,1,1,1,2,1,1,1,1,1,2,1,1,1,1,1,2,1,1,1,1,1,2,1,1,1,1,1,2,1,1,1,1,1,2,1,1,1,1,1,2,1,1,1,1,1,2,1,1,1,1,1,2,1,1,1,1,1,2,1,1,1,1,1,2,1,1,1,1,1,2,1,1,1,1,1,2,1,1,1,1,1,2,1,1,1,1,1,2,1,1,1,1,1,2,1,1,1,1,1,2,1,1,1,1,1,2,1,1,1,1,1,2,1,1,1,1,1,2,1,1,1,1,1,2,1,1,1,1,1,2,1,1,1,1,1,2,1,1,1,1,1,2,1,1,1,1,1,2,1,1,1,1,1,2,1,1,1,1,1,2,1,1,1,1,1],"ld":"square"};
var TRK_VALZER = {"E":0.17,"n":192,"mel":[67,0,64,67,0,72,71,0,69,67,0,0,69,0,65,69,0,72,74,0,71,67,0,0,67,0,64,67,0,72,76,0,72,69,0,0,74,0,72,71,0,0,72,0,0,0,0,0,79,0,76,79,0,84,83,0,81,79,0,0,81,0,77,81,0,84,86,0,83,79,0,0,79,0,76,79,0,84,88,0,84,81,0,0,86,0,84,83,0,0,84,0,0,0,0,0,67,0,64,67,0,72,71,0,69,67,0,0,69,0,65,69,0,72,74,0,71,67,0,0,67,0,64,67,0,72,76,0,72,69,0,0,74,0,72,71,0,0,72,0,0,0,0,0,79,0,76,79,0,84,83,0,81,79,0,0,81,0,77,81,0,84,86,0,83,79,0,0,79,0,76,79,0,84,88,0,84,81,0,0,86,0,84,83,0,0,84,0,0,0,0,0],"len":[2,0,1,2,0,1,2,0,1,3,0,0,2,0,1,2,0,1,2,0,1,3,0,0,2,0,1,2,0,1,2,0,1,3,0,0,2,0,1,3,0,0,4,0,0,0,0,0,2,0,1,2,0,1,2,0,1,3,0,0,2,0,1,2,0,1,2,0,1,3,0,0,2,0,1,2,0,1,2,0,1,3,0,0,2,0,1,3,0,0,4,0,0,0,0,0,2,0,1,2,0,1,2,0,1,3,0,0,2,0,1,2,0,1,2,0,1,3,0,0,2,0,1,2,0,1,2,0,1,3,0,0,2,0,1,3,0,0,4,0,0,0,0,0,2,0,1,2,0,1,2,0,1,3,0,0,2,0,1,2,0,1,2,0,1,3,0,0,2,0,1,2,0,1,2,0,1,3,0,0,2,0,1,3,0,0,4,0,0,0,0,0],"bas":[36,0,0,0,0,0,36,0,0,0,0,0,41,0,0,0,0,0,43,0,0,0,0,0,36,0,0,0,0,0,45,0,0,0,0,0,43,0,0,0,0,0,36,0,0,0,0,0,36,0,0,0,0,0,36,0,0,0,0,0,41,0,0,0,0,0,43,0,0,0,0,0,36,0,0,0,0,0,45,0,0,0,0,0,43,0,0,0,0,0,36,0,0,0,0,0,36,0,0,0,0,0,36,0,0,0,0,0,41,0,0,0,0,0,43,0,0,0,0,0,36,0,0,0,0,0,45,0,0,0,0,0,43,0,0,0,0,0,36,0,0,0,0,0,36,0,0,0,0,0,36,0,0,0,0,0,41,0,0,0,0,0,43,0,0,0,0,0,36,0,0,0,0,0,45,0,0,0,0,0,43,0,0,0,0,0,36,0,0,0,0,0],"chd":[0,0,52,0,55,0,0,0,52,0,55,0,0,0,57,0,60,0,0,0,59,0,62,0,0,0,52,0,55,0,0,0,60,0,64,0,0,0,59,0,62,0,0,0,52,0,55,0,0,0,52,0,55,0,0,0,52,0,55,0,0,0,57,0,60,0,0,0,59,0,62,0,0,0,52,0,55,0,0,0,60,0,64,0,0,0,59,0,62,0,0,0,52,0,55,0,0,0,52,0,55,0,0,0,52,0,55,0,0,0,57,0,60,0,0,0,59,0,62,0,0,0,52,0,55,0,0,0,60,0,64,0,0,0,59,0,62,0,0,0,52,0,55,0,0,0,52,0,55,0,0,0,52,0,55,0,0,0,57,0,60,0,0,0,59,0,62,0,0,0,52,0,55,0,0,0,60,0,64,0,0,0,59,0,62,0,0,0,52,0,55,0],"prc":[2,0,1,0,1,0,2,0,1,0,1,0,2,0,1,0,1,0,2,0,1,0,1,0,2,0,1,0,1,0,2,0,1,0,1,0,2,0,1,0,1,0,2,0,1,0,1,0,2,0,1,0,1,0,2,0,1,0,1,0,2,0,1,0,1,0,2,0,1,0,1,0,2,0,1,0,1,0,2,0,1,0,1,0,2,0,1,0,1,0,2,0,1,0,1,0,2,0,1,0,1,0,2,0,1,0,1,0,2,0,1,0,1,0,2,0,1,0,1,0,2,0,1,0,1,0,2,0,1,0,1,0,2,0,1,0,1,0,2,0,1,0,1,0,2,0,1,0,1,0,2,0,1,0,1,0,2,0,1,0,1,0,2,0,1,0,1,0,2,0,1,0,1,0,2,0,1,0,1,0,2,0,1,0,1,0,2,0,1,0,1,0],"ld":"square"};
var TRK_MARCETTA = {"E":0.14,"n":128,"mel":[65,69,72,77,77,0,74,72,70,74,77,82,79,0,76,72,65,69,72,77,82,0,77,74,79,76,79,72,77,0,0,0,65,69,72,77,77,77,74,72,70,74,77,82,79,79,76,72,65,69,72,77,82,82,77,74,79,76,79,72,77,77,77,0,65,69,72,77,77,0,74,72,70,74,77,82,79,0,76,72,65,69,72,77,82,0,77,74,79,76,79,72,77,0,0,0,65,69,72,77,77,77,74,72,70,74,77,82,79,79,76,72,65,69,72,77,82,82,77,74,79,76,79,72,77,77,77,0],"len":[1,1,1,1,2,0,1,1,1,1,1,1,2,0,1,1,1,1,1,1,2,0,1,1,1,1,1,1,3,0,0,0,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,0,1,1,1,1,2,0,1,1,1,1,1,1,2,0,1,1,1,1,1,1,2,0,1,1,1,1,1,1,3,0,0,0,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,0],"bas":[41,0,48,0,41,0,48,0,46,0,41,0,36,0,43,0,41,0,48,0,46,0,41,0,36,0,43,0,41,0,48,0,41,0,48,0,41,0,48,0,46,0,41,0,36,0,43,0,41,0,48,0,46,0,41,0,36,0,43,0,41,0,48,0,41,0,48,0,41,0,48,0,46,0,41,0,36,0,43,0,41,0,48,0,46,0,41,0,36,0,43,0,41,0,48,0,41,0,48,0,41,0,48,0,46,0,41,0,36,0,43,0,41,0,48,0,46,0,41,0,36,0,43,0,41,0,48,0],"chd":[0,57,0,60,0,57,0,60,0,62,0,65,0,52,0,55,0,57,0,60,0,62,0,65,0,52,0,55,0,57,0,60,0,57,0,60,0,57,0,60,0,62,0,65,0,52,0,55,0,57,0,60,0,62,0,65,0,52,0,55,0,57,0,60,0,57,0,60,0,57,0,60,0,62,0,65,0,52,0,55,0,57,0,60,0,62,0,65,0,52,0,55,0,57,0,60,0,57,0,60,0,57,0,60,0,62,0,65,0,52,0,55,0,57,0,60,0,62,0,65,0,52,0,55,0,57,0,60],"prc":[2,1,1,1,2,1,1,1,2,1,1,1,2,1,1,1,2,1,1,1,2,1,1,1,2,1,1,1,2,1,1,1,2,1,1,1,2,1,1,1,2,1,1,1,2,1,1,1,2,1,1,1,2,1,1,1,2,1,1,1,2,1,1,1,2,1,1,1,2,1,1,1,2,1,1,1,2,1,1,1,2,1,1,1,2,1,1,1,2,1,1,1,2,1,1,1,2,1,1,1,2,1,1,1,2,1,1,1,2,1,1,1,2,1,1,1,2,1,1,1,2,1,1,1,2,1,1,1],"ld":"square"};
var TRK_SERENATA = {"E":0.2,"n":192,"mel":[76,0,0,72,69,0,72,0,76,0,81,0,81,0,0,77,74,0,83,0,0,80,76,0,81,0,0,79,76,0,84,0,0,81,77,0,83,0,80,0,76,0,81,0,0,0,0,0,88,0,0,84,81,0,84,0,88,0,93,0,93,0,0,89,86,0,95,0,0,92,88,0,93,0,0,91,88,0,96,0,0,93,89,0,95,0,92,0,88,0,93,0,0,0,0,0,76,0,0,72,69,0,72,0,76,0,81,0,81,0,0,77,74,0,83,0,0,80,76,0,81,0,0,79,76,0,84,0,0,81,77,0,83,0,80,0,76,0,81,0,0,0,0,0,88,0,0,84,81,0,84,0,88,0,93,0,93,0,0,89,86,0,95,0,0,92,88,0,93,0,0,91,88,0,96,0,0,93,89,0,95,0,92,0,88,0,93,0,0,0,0,0],"len":[3,0,0,1,2,0,2,0,2,0,2,0,3,0,0,1,2,0,3,0,0,1,2,0,3,0,0,1,2,0,3,0,0,1,2,0,2,0,2,0,2,0,6,0,0,0,0,0,3,0,0,1,2,0,2,0,2,0,2,0,3,0,0,1,2,0,3,0,0,1,2,0,3,0,0,1,2,0,3,0,0,1,2,0,2,0,2,0,2,0,6,0,0,0,0,0,3,0,0,1,2,0,2,0,2,0,2,0,3,0,0,1,2,0,3,0,0,1,2,0,3,0,0,1,2,0,3,0,0,1,2,0,2,0,2,0,2,0,6,0,0,0,0,0,3,0,0,1,2,0,2,0,2,0,2,0,3,0,0,1,2,0,3,0,0,1,2,0,3,0,0,1,2,0,3,0,0,1,2,0,2,0,2,0,2,0,6,0,0,0,0,0],"bas":[45,0,0,0,0,0,45,0,0,0,0,0,38,0,0,0,0,0,40,0,0,0,0,0,45,0,0,0,0,0,41,0,0,0,0,0,40,0,0,0,0,0,45,0,0,0,0,0,45,0,0,0,0,0,45,0,0,0,0,0,38,0,0,0,0,0,40,0,0,0,0,0,45,0,0,0,0,0,41,0,0,0,0,0,40,0,0,0,0,0,45,0,0,0,0,0,45,0,0,0,0,0,45,0,0,0,0,0,38,0,0,0,0,0,40,0,0,0,0,0,45,0,0,0,0,0,41,0,0,0,0,0,40,0,0,0,0,0,45,0,0,0,0,0,45,0,0,0,0,0,45,0,0,0,0,0,38,0,0,0,0,0,40,0,0,0,0,0,45,0,0,0,0,0,41,0,0,0,0,0,40,0,0,0,0,0,45,0,0,0,0,0],"chd":[0,60,64,72,64,60,0,60,64,72,64,60,0,53,57,65,57,53,0,56,59,68,59,56,0,60,64,72,64,60,0,57,60,69,60,57,0,56,59,68,59,56,0,60,64,72,64,60,0,60,64,72,64,60,0,60,64,72,64,60,0,53,57,65,57,53,0,56,59,68,59,56,0,60,64,72,64,60,0,57,60,69,60,57,0,56,59,68,59,56,0,60,64,72,64,60,0,60,64,72,64,60,0,60,64,72,64,60,0,53,57,65,57,53,0,56,59,68,59,56,0,60,64,72,64,60,0,57,60,69,60,57,0,56,59,68,59,56,0,60,64,72,64,60,0,60,64,72,64,60,0,60,64,72,64,60,0,53,57,65,57,53,0,56,59,68,59,56,0,60,64,72,64,60,0,57,60,69,60,57,0,56,59,68,59,56,0,60,64,72,64,60],"prc":[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],"ld":"triangle"};
var TRK_SWING = {"E":0.16,"n":256,"mel":[67,0,71,74,76,0,74,0,71,0,74,71,67,0,0,0,72,0,76,79,76,0,72,0,74,0,71,70,67,0,0,0,72,0,76,79,81,0,79,0,78,0,76,74,71,0,0,0,81,0,78,74,78,0,81,0,79,0,0,0,0,0,0,0,79,0,83,86,88,0,86,0,83,0,86,83,79,0,0,0,84,0,88,91,88,0,84,0,86,0,83,82,79,0,0,0,84,0,88,91,93,0,91,0,90,0,88,86,83,0,0,0,93,0,90,86,90,0,93,0,91,0,0,0,0,0,0,0,67,0,71,74,76,0,74,0,71,0,74,71,67,0,0,0,72,0,76,79,76,0,72,0,74,0,71,70,67,0,0,0,72,0,76,79,81,0,79,0,78,0,76,74,71,0,0,0,81,0,78,74,78,0,81,0,79,0,0,0,0,0,0,0,79,0,83,86,88,0,86,0,83,0,86,83,79,0,0,0,84,0,88,91,88,0,84,0,86,0,83,82,79,0,0,0,84,0,88,91,93,0,91,0,90,0,88,86,83,0,0,0,93,0,90,86,90,0,93,0,91,0,0,0,0,0,0,0],"len":[2,0,1,1,2,0,2,0,2,0,1,1,4,0,0,0,2,0,1,1,2,0,2,0,2,0,1,1,4,0,0,0,2,0,1,1,2,0,2,0,2,0,1,1,4,0,0,0,2,0,1,1,2,0,2,0,6,0,0,0,0,0,0,0,2,0,1,1,2,0,2,0,2,0,1,1,4,0,0,0,2,0,1,1,2,0,2,0,2,0,1,1,4,0,0,0,2,0,1,1,2,0,2,0,2,0,1,1,4,0,0,0,2,0,1,1,2,0,2,0,6,0,0,0,0,0,0,0,2,0,1,1,2,0,2,0,2,0,1,1,4,0,0,0,2,0,1,1,2,0,2,0,2,0,1,1,4,0,0,0,2,0,1,1,2,0,2,0,2,0,1,1,4,0,0,0,2,0,1,1,2,0,2,0,6,0,0,0,0,0,0,0,2,0,1,1,2,0,2,0,2,0,1,1,4,0,0,0,2,0,1,1,2,0,2,0,2,0,1,1,4,0,0,0,2,0,1,1,2,0,2,0,2,0,1,1,4,0,0,0,2,0,1,1,2,0,2,0,6,0,0,0,0,0,0,0],"bas":[43,0,50,0,43,0,50,0,43,0,50,0,43,0,50,0,36,0,43,0,36,0,43,0,43,0,50,0,43,0,50,0,36,0,43,0,36,0,43,0,43,0,50,0,43,0,50,0,38,0,45,0,38,0,45,0,43,0,50,0,43,0,50,0,43,0,50,0,43,0,50,0,43,0,50,0,43,0,50,0,36,0,43,0,36,0,43,0,43,0,50,0,43,0,50,0,36,0,43,0,36,0,43,0,43,0,50,0,43,0,50,0,38,0,45,0,38,0,45,0,43,0,50,0,43,0,50,0,43,0,50,0,43,0,50,0,43,0,50,0,43,0,50,0,36,0,43,0,36,0,43,0,43,0,50,0,43,0,50,0,36,0,43,0,36,0,43,0,43,0,50,0,43,0,50,0,38,0,45,0,38,0,45,0,43,0,50,0,43,0,50,0,43,0,50,0,43,0,50,0,43,0,50,0,43,0,50,0,36,0,43,0,36,0,43,0,43,0,50,0,43,0,50,0,36,0,43,0,36,0,43,0,43,0,50,0,43,0,50,0,38,0,45,0,38,0,45,0,43,0,50,0,43,0,50,0],"chd":[0,0,0,59,0,0,0,62,0,0,0,59,0,0,0,62,0,0,0,52,0,0,0,55,0,0,0,59,0,0,0,62,0,0,0,52,0,0,0,55,0,0,0,59,0,0,0,62,0,0,0,54,0,0,0,57,0,0,0,59,0,0,0,62,0,0,0,59,0,0,0,62,0,0,0,59,0,0,0,62,0,0,0,52,0,0,0,55,0,0,0,59,0,0,0,62,0,0,0,52,0,0,0,55,0,0,0,59,0,0,0,62,0,0,0,54,0,0,0,57,0,0,0,59,0,0,0,62,0,0,0,59,0,0,0,62,0,0,0,59,0,0,0,62,0,0,0,52,0,0,0,55,0,0,0,59,0,0,0,62,0,0,0,52,0,0,0,55,0,0,0,59,0,0,0,62,0,0,0,54,0,0,0,57,0,0,0,59,0,0,0,62,0,0,0,59,0,0,0,62,0,0,0,59,0,0,0,62,0,0,0,52,0,0,0,55,0,0,0,59,0,0,0,62,0,0,0,52,0,0,0,55,0,0,0,59,0,0,0,62,0,0,0,54,0,0,0,57,0,0,0,59,0,0,0,62],"prc":[2,0,1,0,2,0,1,0,2,0,1,0,2,0,1,0,2,0,1,0,2,0,1,0,2,0,1,0,2,0,1,0,2,0,1,0,2,0,1,0,2,0,1,0,2,0,1,0,2,0,1,0,2,0,1,0,2,0,1,0,2,0,1,0,2,0,1,0,2,0,1,0,2,0,1,0,2,0,1,0,2,0,1,0,2,0,1,0,2,0,1,0,2,0,1,0,2,0,1,0,2,0,1,0,2,0,1,0,2,0,1,0,2,0,1,0,2,0,1,0,2,0,1,0,2,0,1,0,2,0,1,0,2,0,1,0,2,0,1,0,2,0,1,0,2,0,1,0,2,0,1,0,2,0,1,0,2,0,1,0,2,0,1,0,2,0,1,0,2,0,1,0,2,0,1,0,2,0,1,0,2,0,1,0,2,0,1,0,2,0,1,0,2,0,1,0,2,0,1,0,2,0,1,0,2,0,1,0,2,0,1,0,2,0,1,0,2,0,1,0,2,0,1,0,2,0,1,0,2,0,1,0,2,0,1,0,2,0,1,0,2,0,1,0,2,0,1,0,2,0,1,0,2,0,1,0],"ld":"square"};
var TRK_PIZZICA = {"E":0.12,"n":192,"mel":[76,76,74,72,74,72,71,69,71,72,0,0,76,76,74,72,74,72,71,72,71,69,0,0,79,0,83,81,79,0,81,0,79,76,0,0,79,81,83,81,79,76,76,0,72,69,0,0,76,76,74,72,74,72,71,69,71,72,72,72,76,76,74,72,74,72,71,72,71,69,69,69,79,79,83,81,79,79,81,81,79,76,76,76,79,81,83,81,79,76,76,76,72,69,69,69,76,76,74,72,74,72,71,69,71,72,0,0,76,76,74,72,74,72,71,72,71,69,0,0,79,0,83,81,79,0,81,0,79,76,0,0,79,81,83,81,79,76,76,0,72,69,0,0,76,76,74,72,74,72,71,69,71,72,72,72,76,76,74,72,74,72,71,72,71,69,69,69,79,79,83,81,79,79,81,81,79,76,76,76,79,81,83,81,79,76,76,76,72,69,69,69],"len":[1,1,1,1,1,1,1,1,1,3,0,0,1,1,1,1,1,1,1,1,1,3,0,0,2,0,1,1,2,0,2,0,1,3,0,0,1,1,1,1,1,1,2,0,1,3,0,0,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,3,0,0,1,1,1,1,1,1,1,1,1,3,0,0,2,0,1,1,2,0,2,0,1,3,0,0,1,1,1,1,1,1,2,0,1,3,0,0,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1],"bas":[45,0,0,45,0,0,45,0,0,45,0,0,45,0,0,45,0,0,45,0,0,45,0,0,43,0,0,43,0,0,45,0,0,45,0,0,43,0,0,43,0,0,45,0,0,45,0,0,45,0,0,45,0,0,45,0,0,45,0,0,45,0,0,45,0,0,45,0,0,45,0,0,43,0,0,43,0,0,45,0,0,45,0,0,43,0,0,43,0,0,45,0,0,45,0,0,45,0,0,45,0,0,45,0,0,45,0,0,45,0,0,45,0,0,45,0,0,45,0,0,43,0,0,43,0,0,45,0,0,45,0,0,43,0,0,43,0,0,45,0,0,45,0,0,45,0,0,45,0,0,45,0,0,45,0,0,45,0,0,45,0,0,45,0,0,45,0,0,43,0,0,43,0,0,45,0,0,45,0,0,43,0,0,43,0,0,45,0,0,45,0,0],"chd":[0,0,64,0,0,64,0,0,64,0,0,64,0,0,64,0,0,64,0,0,64,0,0,64,0,0,62,0,0,62,0,0,64,0,0,64,0,0,62,0,0,62,0,0,64,0,0,64,0,0,64,0,0,64,0,0,64,0,0,64,0,0,64,0,0,64,0,0,64,0,0,64,0,0,62,0,0,62,0,0,64,0,0,64,0,0,62,0,0,62,0,0,64,0,0,64,0,0,64,0,0,64,0,0,64,0,0,64,0,0,64,0,0,64,0,0,64,0,0,64,0,0,62,0,0,62,0,0,64,0,0,64,0,0,62,0,0,62,0,0,64,0,0,64,0,0,64,0,0,64,0,0,64,0,0,64,0,0,64,0,0,64,0,0,64,0,0,64,0,0,62,0,0,62,0,0,64,0,0,64,0,0,62,0,0,62,0,0,64,0,0,64],"prc":[2,1,1,1,1,1,2,1,1,1,1,1,2,1,1,1,1,1,2,1,1,1,1,1,2,1,1,1,1,1,2,1,1,1,1,1,2,1,1,1,1,1,2,1,1,1,1,1,2,1,1,1,1,1,2,1,1,1,1,1,2,1,1,1,1,1,2,1,1,1,1,1,2,1,1,1,1,1,2,1,1,1,1,1,2,1,1,1,1,1,2,1,1,1,1,1,2,1,1,1,1,1,2,1,1,1,1,1,2,1,1,1,1,1,2,1,1,1,1,1,2,1,1,1,1,1,2,1,1,1,1,1,2,1,1,1,1,1,2,1,1,1,1,1,2,1,1,1,1,1,2,1,1,1,1,1,2,1,1,1,1,1,2,1,1,1,1,1,2,1,1,1,1,1,2,1,1,1,1,1,2,1,1,1,1,1,2,1,1,1,1,1],"ld":"sawtooth"};
var TRK_FORI = {"E":0.2,"n":256,"mel":[69,0,71,73,74,0,0,0,76,0,74,73,69,0,0,0,71,0,74,78,76,0,0,0,79,0,78,76,74,0,0,0,74,0,76,78,81,0,0,0,78,0,76,73,76,0,0,0,74,0,73,71,73,0,0,0,74,0,0,0,0,0,0,0,81,0,83,85,86,0,0,0,88,0,86,85,81,0,0,0,83,0,86,90,88,0,0,0,91,0,90,88,86,0,0,0,86,0,88,90,93,0,0,0,90,0,88,85,88,0,0,0,86,0,85,83,85,0,0,0,86,0,0,0,0,0,0,0,69,0,71,73,74,0,0,0,76,0,74,73,69,0,0,0,71,0,74,78,76,0,0,0,79,0,78,76,74,0,0,0,74,0,76,78,81,0,0,0,78,0,76,73,76,0,0,0,74,0,73,71,73,0,0,0,74,0,0,0,0,0,0,0,81,0,83,85,86,0,0,0,88,0,86,85,81,0,0,0,83,0,86,90,88,0,0,0,91,0,90,88,86,0,0,0,86,0,88,90,93,0,0,0,90,0,88,85,88,0,0,0,86,0,85,83,85,0,0,0,86,0,0,0,0,0,0,0],"len":[2,0,1,1,4,0,0,0,2,0,1,1,4,0,0,0,2,0,1,1,4,0,0,0,2,0,1,1,4,0,0,0,2,0,1,1,4,0,0,0,2,0,1,1,4,0,0,0,2,0,1,1,4,0,0,0,6,0,0,0,0,0,0,0,2,0,1,1,4,0,0,0,2,0,1,1,4,0,0,0,2,0,1,1,4,0,0,0,2,0,1,1,4,0,0,0,2,0,1,1,4,0,0,0,2,0,1,1,4,0,0,0,2,0,1,1,4,0,0,0,6,0,0,0,0,0,0,0,2,0,1,1,4,0,0,0,2,0,1,1,4,0,0,0,2,0,1,1,4,0,0,0,2,0,1,1,4,0,0,0,2,0,1,1,4,0,0,0,2,0,1,1,4,0,0,0,2,0,1,1,4,0,0,0,6,0,0,0,0,0,0,0,2,0,1,1,4,0,0,0,2,0,1,1,4,0,0,0,2,0,1,1,4,0,0,0,2,0,1,1,4,0,0,0,2,0,1,1,4,0,0,0,2,0,1,1,4,0,0,0,2,0,1,1,4,0,0,0,6,0,0,0,0,0,0,0],"bas":[38,0,0,0,45,0,0,0,45,0,0,0,52,0,0,0,47,0,0,0,42,0,0,0,43,0,0,0,50,0,0,0,38,0,0,0,45,0,0,0,45,0,0,0,52,0,0,0,43,0,0,0,50,0,0,0,38,0,0,0,45,0,0,0,38,0,0,0,45,0,0,0,45,0,0,0,52,0,0,0,47,0,0,0,42,0,0,0,43,0,0,0,50,0,0,0,38,0,0,0,45,0,0,0,45,0,0,0,52,0,0,0,43,0,0,0,50,0,0,0,38,0,0,0,45,0,0,0,38,0,0,0,45,0,0,0,45,0,0,0,52,0,0,0,47,0,0,0,42,0,0,0,43,0,0,0,50,0,0,0,38,0,0,0,45,0,0,0,45,0,0,0,52,0,0,0,43,0,0,0,50,0,0,0,38,0,0,0,45,0,0,0,38,0,0,0,45,0,0,0,45,0,0,0,52,0,0,0,47,0,0,0,42,0,0,0,43,0,0,0,50,0,0,0,38,0,0,0,45,0,0,0,45,0,0,0,52,0,0,0,43,0,0,0,50,0,0,0,38,0,0,0,45,0,0,0],"chd":[0,54,57,66,0,54,57,66,0,61,64,73,0,61,64,73,0,62,66,74,0,62,66,74,0,59,62,71,0,59,62,71,0,54,57,66,0,54,57,66,0,61,64,73,0,61,64,73,0,59,62,71,0,59,62,71,0,54,57,66,0,54,57,66,0,54,57,66,0,54,57,66,0,61,64,73,0,61,64,73,0,62,66,74,0,62,66,74,0,59,62,71,0,59,62,71,0,54,57,66,0,54,57,66,0,61,64,73,0,61,64,73,0,59,62,71,0,59,62,71,0,54,57,66,0,54,57,66,0,54,57,66,0,54,57,66,0,61,64,73,0,61,64,73,0,62,66,74,0,62,66,74,0,59,62,71,0,59,62,71,0,54,57,66,0,54,57,66,0,61,64,73,0,61,64,73,0,59,62,71,0,59,62,71,0,54,57,66,0,54,57,66,0,54,57,66,0,54,57,66,0,61,64,73,0,61,64,73,0,62,66,74,0,62,66,74,0,59,62,71,0,59,62,71,0,54,57,66,0,54,57,66,0,61,64,73,0,61,64,73,0,59,62,71,0,59,62,71,0,54,57,66,0,54,57,66],"prc":[2,0,0,0,1,0,0,0,2,0,0,0,1,0,0,0,2,0,0,0,1,0,0,0,2,0,0,0,1,0,0,0,2,0,0,0,1,0,0,0,2,0,0,0,1,0,0,0,2,0,0,0,1,0,0,0,2,0,0,0,1,0,0,0,2,0,0,0,1,0,0,0,2,0,0,0,1,0,0,0,2,0,0,0,1,0,0,0,2,0,0,0,1,0,0,0,2,0,0,0,1,0,0,0,2,0,0,0,1,0,0,0,2,0,0,0,1,0,0,0,2,0,0,0,1,0,0,0,2,0,0,0,1,0,0,0,2,0,0,0,1,0,0,0,2,0,0,0,1,0,0,0,2,0,0,0,1,0,0,0,2,0,0,0,1,0,0,0,2,0,0,0,1,0,0,0,2,0,0,0,1,0,0,0,2,0,0,0,1,0,0,0,2,0,0,0,1,0,0,0,2,0,0,0,1,0,0,0,2,0,0,0,1,0,0,0,2,0,0,0,1,0,0,0,2,0,0,0,1,0,0,0,2,0,0,0,1,0,0,0,2,0,0,0,1,0,0,0,2,0,0,0,1,0,0,0],"ld":"triangle"};
var TRK_FESTA = {"E":0.12,"n":128,"mel":[64,67,72,67,71,74,71,67,64,67,72,76,74,0,71,67,65,69,72,69,64,67,72,67,71,74,77,74,72,0,0,0,76,79,84,79,83,86,83,79,76,79,84,88,86,0,83,79,77,81,84,81,76,79,84,79,83,86,89,86,84,0,0,0,64,67,72,67,71,74,71,67,64,67,72,76,74,0,71,67,65,69,72,69,64,67,72,67,71,74,77,74,72,0,0,0,76,79,84,79,83,86,83,79,76,79,84,88,86,0,83,79,77,81,84,81,76,79,84,79,83,86,89,86,84,0,0,0],"len":[1,1,1,1,1,1,1,1,1,1,1,1,2,0,1,1,1,1,1,1,1,1,1,1,1,1,1,1,3,0,0,0,1,1,1,1,1,1,1,1,1,1,1,1,2,0,1,1,1,1,1,1,1,1,1,1,1,1,1,1,3,0,0,0,1,1,1,1,1,1,1,1,1,1,1,1,2,0,1,1,1,1,1,1,1,1,1,1,1,1,1,1,3,0,0,0,1,1,1,1,1,1,1,1,1,1,1,1,2,0,1,1,1,1,1,1,1,1,1,1,1,1,1,1,3,0,0,0],"bas":[36,0,43,0,43,0,50,0,36,0,43,0,43,0,50,0,41,0,48,0,36,0,43,0,43,0,50,0,36,0,43,0,36,0,43,0,43,0,50,0,36,0,43,0,43,0,50,0,41,0,48,0,36,0,43,0,43,0,50,0,36,0,43,0,36,0,43,0,43,0,50,0,36,0,43,0,43,0,50,0,41,0,48,0,36,0,43,0,43,0,50,0,36,0,43,0,36,0,43,0,43,0,50,0,36,0,43,0,43,0,50,0,41,0,48,0,36,0,43,0,43,0,50,0,36,0,43,0],"chd":[0,52,0,55,0,59,0,62,0,52,0,55,0,59,0,62,0,57,0,60,0,52,0,55,0,59,0,62,0,52,0,55,0,52,0,55,0,59,0,62,0,52,0,55,0,59,0,62,0,57,0,60,0,52,0,55,0,59,0,62,0,52,0,55,0,52,0,55,0,59,0,62,0,52,0,55,0,59,0,62,0,57,0,60,0,52,0,55,0,59,0,62,0,52,0,55,0,52,0,55,0,59,0,62,0,52,0,55,0,59,0,62,0,57,0,60,0,52,0,55,0,59,0,62,0,52,0,55],"prc":[2,1,1,1,2,1,1,1,2,1,1,1,2,1,1,1,2,1,1,1,2,1,1,1,2,1,1,1,2,1,1,1,2,1,1,1,2,1,1,1,2,1,1,1,2,1,1,1,2,1,1,1,2,1,1,1,2,1,1,1,2,1,1,1,2,1,1,1,2,1,1,1,2,1,1,1,2,1,1,1,2,1,1,1,2,1,1,1,2,1,1,1,2,1,1,1,2,1,1,1,2,1,1,1,2,1,1,1,2,1,1,1,2,1,1,1,2,1,1,1,2,1,1,1,2,1,1,1],"ld":"sawtooth"};
TRACKS.tarantella = TRK_TARANTELLA; TRACKS.valzer = TRK_VALZER; TRACKS.marcetta = TRK_MARCETTA; TRACKS.serenata = TRK_SERENATA; TRACKS.swing = TRK_SWING; TRACKS.pizzica = TRK_PIZZICA; TRACKS.fori = TRK_FORI; TRACKS.festa = TRK_FESTA;
TRACKS.saltarello = TRACKS.roma; TRACKS.stornello = TRACKS_STORNELLO; TRACKS.canta = TRACKS_ROMA_CANTA; TRACKS.roma = TRACKS_STORNELLO;
TRACKS.centro = { file: 'audio/centro_storico.mp3', E: 0.14, mel: [], bas: [], len: [] };
TRACKS.spaghi = { file: 'audio/circo_massimo.mp3', E: 0.14, mel: [], bas: [], len: [] };
TRACKS.borgata = { file: 'audio/colosseo.mp3', E: 0.14, mel: [], bas: [], len: [] };
TRACKS.marcetta_t = { file: 'audio/fori_imperiali.mp3', E: 0.14, mel: [], bas: [], len: [] };
var track = TRACKS.roma;
var songBuf = {}, songSrc = null, songGain = null, songT0 = 0, songFile = null, songPos = {};
try { var sp0 = JSON.parse(localStorage.getItem('pfi-songpos') || 'null'); if (sp0 && sp0.f) songPos[sp0.f] = sp0.p || 0; } catch (e) {}
function songSave() {
  if (!songSrc || !songFile || !songBuf[songFile] || !AC) return;
  var d = songBuf[songFile].duration, ps = ((AC.currentTime - songT0) % d + d) % d; songPos[songFile] = ps;
  try { localStorage.setItem('pfi-songpos', JSON.stringify({ f: songFile, p: ps })); } catch (e) {}
}
function songStop() { songSave(); if (songSrc) { try { songSrc.stop(); } catch (e) {} try { songSrc.disconnect(); } catch (e) {} songSrc = null; } }
window.addEventListener('pagehide', songSave); document.addEventListener('visibilitychange', function () { if (document.hidden) songSave(); });
function songPlay() {
  var f = track.file; if (!f || !musicOn) return; var c = ctx();
  if (songBuf[f]) { songStop(); songGain = songGain || c.createGain(); songGain.gain.value = 0.55; songGain.connect(mbus); songSrc = c.createBufferSource(); songSrc.buffer = songBuf[f]; songSrc.loop = true; songSrc.connect(songGain); var off0 = (songPos[f] || 0) % songBuf[f].duration; songFile = f; songT0 = c.currentTime - off0; songSrc.start(0, off0); return; }
  if (songBuf[f] === 0) return; songBuf[f] = 0;
  fetch(f).then(function (r) { return r.arrayBuffer(); }).then(function (b) { c.decodeAudioData(b, function (buf) { songBuf[f] = buf; if (musicOn && track.file === f) songPlay(); }, function () { songBuf[f] = 0; }); }).catch(function () { songBuf[f] = undefined; });
}
function setTrack(name) { if (TRACKS[name]) { track = TRACKS[name]; musicStep = 0; } }
function musicSchedule() {
  var c = AC, E = track.E, MEL = track.mel, BAS = track.bas;
  while (musicNext < c.currentTime + 0.25) {
    var i = musicStep % MEL.length, t = musicNext, k = i % 6;
    var LN = track.len;
    if (LN) {
      if (MEL[i]) { var dd = E * LN[i] * 0.97; tone(c, mbus, t, { type: track.ld || 'square', f0: mtof(MEL[i]), dur: dd, hold: dd * 0.8, gain: track.ld === 'sawtooth' ? 0.035 : track.ld === 'triangle' ? 0.12 : 0.05, att: 0.01, vib: 3, vibf: 5.5 }); }
      if (BAS[i]) tone(c, mbus, t, { type: 'triangle', f0: mtof(BAS[i]), dur: E * 3.8, hold: E * 3, gain: 0.16, att: 0.01 });
      if (track.chd && track.chd[i]) tone(c, mbus, t, { type: 'square', f0: mtof(track.chd[i]), dur: E * 0.8, hold: E * 0.35, gain: 0.03, att: 0.005 });
      if (track.prc) { if (track.prc[i]) noise(c, mbus, t, { dur: 0.03, type: 'highpass', f0: 6500, gain: track.prc[i] === 2 ? 0.07 : 0.03 }); }
      else if (track.chd) { if (k === 0 || k === 2 || k === 3 || k === 5) noise(c, mbus, t, { dur: 0.03, type: 'highpass', f0: 6500, gain: k === 0 ? 0.07 : 0.035 }); }
      else if (i % 2 === 0) noise(c, mbus, t, { dur: 0.03, type: 'highpass', f0: 6500, gain: i % 8 === 0 ? 0.07 : 0.03 });
    } else {
    if (MEL[i]) tone(c, mbus, t, { type: 'square', f0: mtof(MEL[i]), dur: E * 1.8, gain: 0.05, att: 0.01 });
    if (BAS[i]) tone(c, mbus, t, { type: 'triangle', f0: mtof(BAS[i]), dur: E * 2.8, gain: 0.16, att: 0.01 });
    if (k === 0 || k === 3) tone(c, mbus, t, { type: 'square', f0: mtof(BAS[i] ? BAS[i] + 24 : 93), dur: E * 0.5, gain: 0.015, att: 0.005 });
    if (k === 0 || k === 2 || k === 4) noise(c, mbus, t, { dur: 0.04, type: 'highpass', f0: 6500, gain: k === 0 ? 0.07 : 0.04 });
    }
    musicNext += E; musicStep++;
  }
}
function musicStart() { if (musicOn) return; var c = ctx(); musicOn = true; musicStep = 0; if (track.file) { songPlay(); return; } musicNext = c.currentTime + 0.05; musicSchedule(); musicTimer = setInterval(musicSchedule, 60); }
function musicStop() { musicOn = false; clearInterval(musicTimer); songStop(); }
function musicResume() { if (musicOn) return; var c = ctx(); musicOn = true; if (track.file) { songPlay(); return; } musicNext = c.currentTime + 0.05; musicSchedule(); musicTimer = setInterval(musicSchedule, 60); }
function musicIsOn() { return musicOn; }
/* ---------- stadium crowd: murmur, roars, whistles and a clapping chant (only on stages with crowd:true) ---------- */
var crowdOn = false, crowdTimer = null, crowdNext = 0, crowdBeat = 0, crowdRoarAt = 0, crowdWhAt = 0, crowdChantAt = 0, crowdChant = -1;
var CHANT = ['k', '', 'k', 'c', '', 'k', 'c', '', 'k', '', 'k', 'c', 'k', 'k', 'c', 'c'];
function crowdSchedule() {
  var c = ctx(); if (!c || !crowdOn) return; var now = c.currentTime; if (crowdNext < now) crowdNext = now + 0.05;
  while (crowdNext < now + 0.4) {
    var t = crowdNext;
    if (crowdBeat % 4 === 0) noise(c, master, t, { dur: 1.1, type: 'bandpass', f0: 650 + Math.random() * 350, q: 0.5, gain: 0.05, att: 0.5 });
    if (t >= crowdRoarAt) { noise(c, master, t, { dur: 2.8, type: 'bandpass', f0: 800, f1: 1400, q: 0.6, gain: 0.11, att: 1.2 }); crowdRoarAt = t + 5 + Math.random() * 8; }
    if (t >= crowdWhAt) {
      var f = 2600 + Math.random() * 600; tone(c, master, t, { type: 'sine', f0: f, f1: f * 1.08, dur: 0.5, gain: 0.07, att: 0.03, vib: 70, vibf: 26 });
      if (Math.random() < 0.4) tone(c, master, t + 0.6, { type: 'sine', f0: f * 0.95, f1: f * 1.05, dur: 0.4, gain: 0.06, att: 0.03, vib: 70, vibf: 26 });
      crowdWhAt = t + 6 + Math.random() * 9;
    }
    if (crowdChant < 0 && t >= crowdChantAt) crowdChant = 0;
    if (crowdChant >= 0 && crowdBeat % 2 === 0) {
      var st = CHANT[crowdChant];
      if (st === 'k') { tone(c, master, t, { type: 'sine', f0: 130, f1: 55, dur: 0.2, gain: 0.2, att: 0.004 }); noise(c, master, t, { dur: 0.14, type: 'bandpass', f0: 760, q: 3, gain: 0.07 }); }
      else if (st === 'c') { noise(c, master, t, { dur: 0.07, type: 'bandpass', f0: 1900, q: 1.2, gain: 0.16 }); noise(c, master, t, { dur: 0.16, type: 'bandpass', f0: 950, q: 3, gain: 0.07 }); }
      crowdChant++; if (crowdChant >= CHANT.length) { crowdChant = -1; crowdChantAt = t + 9 + Math.random() * 12; }
    }
    crowdNext += 0.15; crowdBeat++;
  }
}
function crowd(on) {
  on = !!on; if (on === crowdOn) return;
  crowdOn = on;
  if (on) { ctx(); crowdNext = 0; crowdChant = -1; crowdChantAt = 0; crowdTimer = setInterval(crowdSchedule, 80); crowdSchedule(); }
  else { clearInterval(crowdTimer); crowdTimer = null; }
}

/* ---------- test offline: renderizza un effetto e ne misura il picco ---------- */
function render(id, cb) {
  var sr = 22050, oc = new OfflineAudioContext(1, sr * 3, sr), m = oc.createGain(); m.connect(oc.destination);
  BYID[id].fn(oc, m, 0.01);
  oc.startRendering().then(function (b) {
    var d = b.getChannelData(0), pk = 0, last = 0, bad = 0;
    for (var i = 0; i < d.length; i++) { var v = Math.abs(d[i]); if (v !== v) bad++; if (v > pk) pk = v; if (v > 0.004) last = i; }
    cb({ id: id, peak: pk, secs: last / sr, bad: bad });
  });
}
return { defs: DEFS, play: play, setVolume: setVolume, setCustom: setCustom, clearCustom: clearCustom, hasCustom: hasCustom, setSfxVol: setSfxVol, setMusVol: setMusVol, musicStart: musicStart, musicStop: musicStop, musicResume: musicResume, musicIsOn: musicIsOn, setTrack: setTrack, crowd: crowd, crowdIsOn: function () { return crowdOn; }, render: render, unlock: unlock };
})();

var SETV = menuRead(), sndOn = SETV.snd !== false, sndLast = {}, musIdx = 0, sfxVol = SETV.sfxV == null ? 1 : Math.max(0, Math.min(1, SETV.sfxV / 100)), musVol = SETV.musV == null ? 1 : Math.max(0, Math.min(1, SETV.musV / 100));
SND.setSfxVol(sfxVol); SND.setMusVol(musVol); window.__sndOn = sndOn; window.__sfxV = sfxVol;
var MUSICHE = [['stornello', 'Roman Stornello'], ['tarantella', 'Tarantella'], ['valzer', 'Tavern Waltz'], ['marcetta', 'Piazza March'], ['saltarello', 'Saltarello'], ['serenata', 'Trastevere Serenade'], ['swing', 'Trastevere Swing'], ['centro', 'Serenata der lungo Tevere'], ['spaghi', 'Se famo du spaghi'], ['marcetta_t', 'Marcetta de Trastevere'], ['borgata', 'Semo gente de borgata'], ['pizzica', 'Pizzica'], ['fori', 'Stroll Through the Forums'], ['festa', 'Square Festival']];
SND.setVolume(0.6);
function sfx(id, gap) {
  if (!sndOn) return;
  var now = performance.now();
  if (sndLast[id] && now - sndLast[id] < (gap || 60)) return;
  sndLast[id] = now;
  try { SND.play(id); } catch (err) {}
}
function sfxFire(type, onObj) {
  if (type === 'suppli') sfx('suppli_lancio', 70); else if (type === 'gladiatore') sfx('gladiatore_colpo', 90);
  else if (type === 'netturbino') { if (onObj) sfx('spugna_pulisce', 350); else sfx('suppli_lancio', 90); } else sfx('vigile_fischio', 160);
}
var ORDER = ['suppli', 'gladiatore', 'vigile', 'netturbino', 'stornellatore'];
var SLOWMUL = [0.75, 0.65, 0.55];
/* Traffic Warden: pure slowdown (never a full stop). Speed multiplier = level base minus 3% per menu upgrade level, floor 35%. */
function vigSlow(level) { return Math.max(0.35, SLOWMUL[level - 1] - 0.03 * upLv('vigile')); }
var ENEMIES; /* = SPR.def, set in pfiStart() once the city data is loaded */
var ECOL = { superboss: '#f4f1e6', writer: '#6c4fc2', cinghiale: '#8a6a4f', turista: '#f0a3bd', auto: '#d6403a', piccione: '#9aa4b0', centurione: '#c9964a' };
var gclock = 0;

/* ---------- Stato ---------- */
var money, lives, wave, waveActive, spawnQueue, spawnTimer, spawnGap, hpScale, nextWaveT = null;
var towers, enemies, shots, fx, over, gameSpeed = 1, monuments, rubble, photoInc = 0;
var build = null, selected = null, selMon = null, hover = null, msgTimer = 0, lastHud = '', nextStage = false, spawnCount = 0;

/* Stages 1 and 2 are always open; 3 and 4 open once both of them have been cleared. */
function winsNow() { try { return JSON.parse(localStorage.getItem('pfi-wins') || '{}') || {}; } catch (e) { return {}; } }
function testOn() { try { return localStorage.getItem('pfi-test') === '1'; } catch (e) { return false; } }
var OPEN_ALL = true; /* TEMPORARY: every stage open for testers. Set to false to restore the unlock rules. */
function stageOpen(i) { var w = winsNow(); var nd = STAGE_NEEDS[i]; return OPEN_ALL || testOn() || i < 2 || !!(nd && nd.every(function (k) { return w[CITY_NO + '-' + k]; })); }
function loadStage(i) {
  stageIdx = i; stage = STAGES[i]; R = stage.rules; MAXW = R.waves;
  COLS = stage.cols; ROWS = stage.rows; W = COLS * CELL; H = ROWS * CELL;
  WV = W + 2 * EXT; HV = H + 2 * EXT; canvas.width = WV * SC; canvas.height = HV * SC;
  PS = (stage.paths ? stage.paths() : [stage.path()]).map(buildPath);
  pts = PS[0].pts; segs = PS[0].segs; total = PS[0].total;
  pathCells = {}; blocked = {};
  for (var c = 0; c < COLS; c++)
    for (var r = 0; r < ROWS; r++)
      if (distToPath((c + 0.5) * CELL, (r + 0.5) * CELL) <= CELL * 0.62) pathCells[c + ',' + r] = true;
  (stage.deco || []).forEach(function (p) { blocked[p[0] + ',' + p[1]] = true; });
  (stage.blocks || []).forEach(function (b) { for (var a = 0; a < b.w; a++) for (var d = 0; d < b.h; d++) blocked[(b.c + a) + ',' + (b.r + d)] = true; });
  (stage.goals || []).concat(stage.starts || []).forEach(function (b) { for (var a = 0; a < b.w; a++) for (var d = 0; d < b.h; d++) blocked[(b.c + a) + ',' + (b.r + d)] = true; });
  var monCells = {};
  stage.monuments.forEach(function (m) { for (var a = 0; a < m.w; a++) for (var b = 0; b < m.h; b++) monCells[(m.c + a) + ',' + (m.r + b)] = true; });
  if (stage.spina) for (var sc = stage.spina.c0; sc <= stage.spina.c1; sc++) if (!monCells[sc + ',' + stage.spina.r]) blocked[sc + ',' + stage.spina.r] = true;
  if (!stage._dead) {
    stage._dead = true;
    var maxR = 0, tk, tx0 = {}, extraT = [];
    for (tk in TOWERS) maxR = Math.max(maxR, TOWERS[tk].range * 1.16);
    stage.trees.forEach(function (tr) { tx0[tr[0] + ',' + tr[1]] = true; });
    for (var dc = 0; dc < COLS; dc++) for (var dr2 = 0; dr2 < ROWS; dr2++) {
      var dk = dc + ',' + dr2;
      if (tx0[dk] || blocked[dk] || monCells[dk] || pathCells[dk]) continue;
      if (distToPath((dc + 0.5) * CELL, (dr2 + 0.5) * CELL) > maxR) extraT.push([dc, dr2]);
    }
    if (extraT.length) stage.trees = stage.trees.concat(extraT);
  }
  buildGates();
  if (stageIdx === STAGES.length - 1) Object.keys(BOSS_VOX).forEach(function (g2) { BOSS_VOX[g2].forEach(voxLoad); });
  if (window.__musApply) window.__musApply(false);
  var pa = document.createElement('canvas'); pa.width = W * SC; pa.height = H * SC;
  var g = pa.getContext('2d'); g.scale(SC, SC); stage.paint(g);
  bg = document.createElement('canvas'); bg.width = WV * SC; bg.height = HV * SC;
  var lo = document.createElement('canvas'), K = 6, lw = Math.ceil(WV / K), lh = Math.ceil(HV / K), lg = lo.getContext('2d'), e0 = EXT / K, sw = 4 * SC;
  lo.width = lw; lo.height = lh; lg.imageSmoothingEnabled = true;
  var ins = 12 * SC, st = 40 * SC;
  function sm(sx, sy, sw2, sh2, tw, th, dx, dy, dw, dh) {
    var t1 = document.createElement('canvas'), t2 = document.createElement('canvas'), c1, c2;
    t1.width = Math.max(1, Math.round(sw2 / 16)); t1.height = Math.max(1, Math.round(sh2 / 16)); c1 = t1.getContext('2d'); c1.imageSmoothingQuality = 'high'; c1.drawImage(pa, sx, sy, sw2, sh2, 0, 0, t1.width, t1.height);
    t2.width = tw; t2.height = th; c2 = t2.getContext('2d'); c2.imageSmoothingQuality = 'high'; c2.drawImage(t1, 0, 0, tw, th);
    lg.drawImage(t2, 0, 0, tw, th, dx, dy, dw, dh);
  }
  sm(ins, 0, st, pa.height, 1, 8, 0, e0, e0, H / K);
  sm(pa.width - ins - st, 0, st, pa.height, 1, 8, e0 + W / K, e0, e0, H / K);
  sm(0, ins, pa.width, st, 12, 1, e0, 0, W / K, e0);
  sm(0, pa.height - ins - st, pa.width, st, 12, 1, e0, e0 + H / K, W / K, e0);
  sm(ins, ins, st, st, 1, 1, 0, 0, e0, e0);
  sm(pa.width - ins - st, ins, st, st, 1, 1, e0 + W / K, 0, e0, e0);
  sm(ins, pa.height - ins - st, st, st, 1, 1, 0, e0 + H / K, e0, e0);
  sm(pa.width - ins - st, pa.height - ins - st, st, st, 1, 1, e0 + W / K, e0 + H / K, e0, e0);
  lg.drawImage(pa, 0, 0, pa.width, pa.height, e0, e0, W / K, H / K);
  var bgc = bg.getContext('2d'); bgc.imageSmoothingEnabled = true; bgc.imageSmoothingQuality = 'high';
  bgc.drawImage(lo, 0, 0, bg.width, bg.height);
  bgc.fillStyle = 'rgba(40,30,15,0.16)'; bgc.fillRect(0, 0, bg.width, bg.height);
  var ex = EXT * SC, ey = EXT * SC, sh = 14 * SC, gr;
  bgc.drawImage(pa, ex, ey);
  gr = bgc.createLinearGradient(0, ey - sh, 0, ey); gr.addColorStop(0, 'rgba(40,30,15,0)'); gr.addColorStop(1, 'rgba(40,30,15,0.28)'); bgc.fillStyle = gr; bgc.fillRect(ex - sh, ey - sh, pa.width + 2 * sh, sh);
  gr = bgc.createLinearGradient(0, ey + pa.height, 0, ey + pa.height + sh); gr.addColorStop(0, 'rgba(40,30,15,0.28)'); gr.addColorStop(1, 'rgba(40,30,15,0)'); bgc.fillStyle = gr; bgc.fillRect(ex - sh, ey + pa.height, pa.width + 2 * sh, sh);
  gr = bgc.createLinearGradient(ex - sh, 0, ex, 0); gr.addColorStop(0, 'rgba(40,30,15,0)'); gr.addColorStop(1, 'rgba(40,30,15,0.28)'); bgc.fillStyle = gr; bgc.fillRect(ex - sh, ey, sh, pa.height);
  gr = bgc.createLinearGradient(ex + pa.width, 0, ex + pa.width + sh, 0); gr.addColorStop(0, 'rgba(40,30,15,0.28)'); gr.addColorStop(1, 'rgba(40,30,15,0)'); bgc.fillStyle = gr; bgc.fillRect(ex + pa.width, ey, sh, pa.height);
  hover = null; gameSpeed = 1; paused = false; updSpeed();
  renderStages();
  pcCaption.textContent = stage.name + ' \u00B7 ' + stage.diff; pcNum.textContent = String(stageIdx + 1);
  stageSub.textContent = CARD_NAME + ' · Stage ' + (stageIdx + 1) + ' of ' + STAGES.length + ' · ' + stage.name + ' · ' + stage.diff + ' · ' + MAXW + ' waves';
  reset();
}
/* ---------- Tutorial (first game, Rome stage 1) ---------- */
var tut = { on: false, step: 0, t0: 0, spot: null, txt: '', paused: false, shown: true };
var tutEl = $('tut'), tutK = $('tutK'), tutT = $('tutT'), tutNext = $('tutNext');
var TUT_N = 7;
var TUT = [
  { t: 'Welcome to Rome! Tourists are arriving along the road. Guide them safely to the exit: every tourist who gets there pays you coins.', b: 'Next' },
  { t: 'Careful: pigeons, wild boars, reckless drivers and street "centurions" attack tourists. Vandals also spray monuments. Your towers must stop them all.', b: 'Next' },
  { t: 'Tap the glowing spot next to the road to build your first tower.' },
  { t: 'Nice! Now start the first wave.' },
  { t: 'Tourists are friends: protect them! Your towers shoot enemies on their own. You can build more towers any time.' },
  { t: 'Wave done! Tourists who arrived paid you coins. Tap a tower to upgrade or sell it, and spend coins on more towers before the next wave.', b: 'Next' },
  { t: 'x2 speeds the game up, the pause button stops it. Monuments are photo spots: towers clean graffiti automatically. Good luck defending Rome!', b: 'Let\'s go!' }
];
function tutSeen() { if (!TUTORIAL) return true; try { return localStorage.getItem('pfi-tut') === '1'; } catch (e) { return false; } }
function tutMark() { try { localStorage.setItem('pfi-tut', '1'); } catch (e) {} }
function tutSpot() {
  var P = PS[0], best = null, bs = -1e9, v = vp(), d, sg, off, a, b, nx, ny, l, x, y, cov, e, q, sc, sp, vis;
  for (var pass = 0; pass < 2 && !best; pass++) {
    for (d = P.total * 0.45; d < P.total * 0.85; d += P.total / 90) {
      a = posAt(d, 0); b = posAt(d + 8, 0); nx = -(b.y - a.y); ny = b.x - a.x; l = Math.hypot(nx, ny) || 1; nx /= l; ny /= l;
      for (sg = -1; sg <= 1; sg += 2) for (off = 46; off <= 62; off += 16) {
        x = Math.round(a.x + nx * off * sg); y = Math.round(a.y + ny * off * sg);
        if (placeCheck(x, y)) continue;
        sp = stagePt(x, y); vis = sp.x > 30 && sp.x < v.w - 30 && sp.y > 90 && sp.y < v.h - 90;
        if (pass === 0 && !vis) continue;
        cov = 0; for (e = 0; e < P.total; e += 10) { q = posAt(e, 0); if (Math.hypot(q.x - x, q.y - y) < 120) cov++; }
        sc = cov * 3 + e0(d, P.total);
        if (sc > bs) { bs = sc; best = { x: x, y: y }; }
      }
    }
  }
  return best;
}
function e0(d, tot) { return d / tot * 8; }
function tutText(t) { if (t !== tut.txt) { tut.txt = t; tutT.textContent = t; } }
var insetProbe = null;
function insets() {
  if (window.__fakeInsets) return window.__fakeInsets;
  if (!insetProbe) { insetProbe = document.createElement('div'); insetProbe.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px)'; document.body.appendChild(insetProbe); }
  var cs = getComputedStyle(insetProbe);
  return { t: parseFloat(cs.paddingTop) || 0, r: parseFloat(cs.paddingRight) || 0, b: parseFloat(cs.paddingBottom) || 0, l: parseFloat(cs.paddingLeft) || 0 };
}
/* The tutorial box picks the screen spot that hides the least: never the notch/safe area, the HUD,
   the wave button, the enemy entrances, the road, or the spot we ask the player to tap. */
function tutSide() {
  var v = vp(), sr = stageEl.getBoundingClientRect(), I = insets(), m = 10;
  var L = Math.max(m, I.l - sr.left + m), R = Math.max(m, I.r + sr.right - window.innerWidth + m), T = 54 + Math.max(0, I.t - sr.top), B = Math.max(m, I.b + sr.bottom - window.innerHeight + m) + 4;
  /* what must stay visible: the road (above all where characters first appear and walk), the spawn points,
     the exit, the glowing spot and the buttons */
  var demo = tut.step <= 2, pts = [], pi, d, q, hard = [], tot;
  for (pi = 0; pi < PS.length; pi++) {
    tot = PS[pi].total;
    for (d = 0; d < tot; d += 12) { q = posAt(d, pi); var z = stagePt(q.x, q.y); z.wt = (d < tot * 0.2 || (demo && d < tot * 0.6)) ? 40 : 8; pts.push(z); }
    q = stagePt(PS[pi].pts[0].x, PS[pi].pts[0].y); hard.push({ x: q.x, y: q.y, r: 120 });
    q = PS[pi].pts[PS[pi].pts.length - 1]; q = stagePt(q.x, q.y); hard.push({ x: q.x, y: q.y, r: 50 });
  }
  if (tut.step === 2 && tut.spot) { q = stagePt(tut.spot.x, tut.spot.y); hard.push({ x: q.x, y: q.y, r: 95 }); }
  var obs = [];
  [waveBtn, $('fitBtn')].forEach(function (el) { if (el && el.offsetWidth) { var b = el.getBoundingClientRect(); obs.push({ x: b.left - sr.left - 6, y: b.top - sr.top - 6, w: b.width + 12, h: b.height + 12 }); } });
  var best = null, bs = 1e9, bw = 0, wi, widths = [260, 340, 440, 540];
  for (wi = 0; wi < widths.length; wi++) {
    var w = Math.min(widths[wi], v.w - L - R); tutEl.style.width = w + 'px';
    var h = tutEl.offsetHeight || 110, xMax = v.w - R - w, yMax = v.h - B - h, cands = [], gx, gy;
    if (xMax < L || yMax < T) continue;
    for (gx = L; gx <= xMax + 0.5; gx += 20) for (gy = T; gy <= yMax + 0.5; gy += 20) cands.push({ x: gx, y: gy });
    cands.push({ x: xMax, y: T }, { x: L, y: T }, { x: xMax, y: yMax }, { x: L, y: yMax });
    cands.forEach(function (c) {
      var sc = w * h * 0.0008 + Math.abs(c.y - (T + yMax) / 2) * 0.004 + Math.min(c.x - L, xMax - c.x) * 0.004;
      pts.forEach(function (p) { if (p.x > c.x - 16 && p.x < c.x + w + 16 && p.y > c.y - 16 && p.y < c.y + h + 16) sc += p.wt; });
      if (tut.step === 2 && tut.spot) { var spp = stagePt(tut.spot.x, tut.spot.y); sc += Math.max(0, (spp.x < v.w / 2 ? c.x - xMax : xMax - c.x)) * 0.02; }
      hard.forEach(function (o) { var cx = Math.max(c.x, Math.min(o.x, c.x + w)), cy = Math.max(c.y, Math.min(o.y, c.y + h)); if (Math.hypot(o.x - cx, o.y - cy) < o.r) sc += 600; });
      obs.forEach(function (o) { if (c.x < o.x + o.w && c.x + w > o.x && c.y < o.y + o.h && c.y + h > o.y) sc += 600; });
      if (sc < bs) { bs = sc; best = c; bw = w; }
    });
  }
  if (!best) { bw = Math.min(260, v.w - L - R); best = { x: v.w - R - bw, y: T }; }
  tutEl.style.width = bw + 'px'; tutEl.style.left = Math.round(best.x) + 'px'; tutEl.style.top = Math.round(best.y) + 'px'; tutEl.className = '';
}
function tutGo(n) {
  tut.step = n; tut.t0 = performance.now(); tut.shown = true; tut.txt = '';
  var d = TUT[n]; tutK.textContent = 'Tutorial · ' + (n + 1) + '/' + TUT_N; tutText(d.t);
  tutNext.hidden = !d.b; if (d.b) tutNext.textContent = d.b;
  if (n === 2) { tut.spot = tutSpot(); }
  tutSide(); tutEl.hidden = false;
  waveBtn.classList.toggle('tutpulse', n === 3);
  if ((n === 5 || n === 6) && !over) { tut.paused = true; setPaused(true); }
}
function tutEnd(mark) {
  tut.on = false; tutEl.hidden = true; waveBtn.classList.remove('tutpulse');
  if (tut.paused) { tut.paused = false; if (!over) setPaused(false); }
  if (mark) tutMark();
}
function tutStart() {
  var force = TUTORIAL && /[?&]tut=1/.test(location.search);
  if (stageIdx !== 0 || (tutSeen() && !force)) { tutEnd(false); return; }
  tut.on = true; tut.paused = false; clearTimeout(msgTimer); say(''); tutGo(0);
}
function tutTick() {
  if (!tut.on) return;
  var s = tut.step;
  if (waveActive && s < 4) { tutGo(4); return; }
  if (s === 2) {
    if (towers.length >= 1) { tutGo(3); return; }
    tutText(wheelCell && !wheelTower ? 'Choose a tower from the wheel. The Suppli Launcher is a great first pick.' : TUT[2].t);
  } else if (s === 3) {
    if (towers.length === 0) tutGo(2);
  } else if (s === 4) {
    if (!waveActive) { tutGo(5); return; }
    if (tut.shown && performance.now() - tut.t0 > 9000) { tut.shown = false; tutEl.hidden = true; }
  }
}
/* a few harmless walkers parade along the first part of the road while the player reads the first steps */
var demoW = [], demoT = 0.4, demoN = 0;
function demoReset() { demoW = []; demoT = 0.4; }
function demoStep(dt) {
  if (!tut.on || tut.step > 2 || waveActive) { if (demoW.length) demoW = []; return; }
  demoT -= dt;
  if (demoT <= 0) {
    var pi = 0, kinds = demoN % 2 ? ['piccione', 'cinghiale'] : ['turista', 'turista'];
    kinds.forEach(function (k, i) {
      var dd = ENEMIES[k][0];
      demoW.push({ kind: k, tier: 1, def: dd, friend: !!dd.friend, r: dd.r, hp: 1, max: 1, slowT: 0, stopT: 0, ph: Math.random() * 9, face: 1, demo: true, d: 0, pi: pi, lane: i ? 1 : -1, speed: dd.speed * 0.9, x: -99, y: -99 });
    });
    demoN++; demoT = 3.2;
  }
  demoW.forEach(function (e) {
    e.d += e.speed * dt; var q = posAt(e.d, e.pi), q2 = posAt(Math.min(PS[e.pi].total, e.d + 6), e.pi), lx = -(q2.y - q.y), ly = q2.x - q.x, ll = Math.hypot(lx, ly) || 1;
    var nx = q.x + lx / ll * e.lane * LANE, ny = q.y + ly / ll * e.lane * LANE; if (nx - e.x > 0.05) e.face = 1; else if (nx - e.x < -0.05) e.face = -1; e.x = nx; e.y = ny;
  });
  demoW = demoW.filter(function (e) { return e.d < PS[0].total * 0.5; });
}
function demoDraw(g) { demoW.slice().sort(function (a, b) { return a.y - b.y; }).forEach(function (e) { if (e.x > -60) { g.save(); g.globalAlpha = Math.min(1, e.d / 40, (PS[0].total * 0.5 - e.d) / 60); drawEnemy(g, e); g.restore(); } }); }
function tutDraw() {
  if (!tut.on || tut.step !== 2 || !tut.spot || wheelCell) return;
  var g = ctx, t = performance.now() / 1000, p = (t % 1.2) / 1.2, x = tut.spot.x, y = tut.spot.y, by = y - 36 + Math.sin(t * 5) * 4;
  g.setTransform(SC, 0, 0, SC, EXT * SC, EXT * SC); g.save();
  g.lineWidth = 3; g.strokeStyle = 'rgba(255,210,63,' + (1 - p * 0.6) + ')'; g.setLineDash([6, 5]);
  g.beginPath(); g.arc(x, y, 20 + p * 10, 0, 6.283); g.stroke(); g.setLineDash([]);
  g.fillStyle = '#ffd23f'; g.strokeStyle = '#6b3d00'; g.lineWidth = 2; g.lineJoin = 'round';
  g.beginPath(); g.moveTo(x, by + 12); g.lineTo(x - 10, by); g.lineTo(x - 4, by); g.lineTo(x - 4, by - 12); g.lineTo(x + 4, by - 12); g.lineTo(x + 4, by); g.lineTo(x + 10, by); g.closePath(); g.fill(); g.stroke();
  g.restore();
}
tutNext.addEventListener('click', function () {
  if (tut.step === 0) tutGo(1);
  else if (tut.step === 1) tutGo(2);
  else if (tut.step === 5) tutGo(6);
  else if (tut.step === 6) tutEnd(true);
});
$('tutSkip').addEventListener('click', function () { tutEnd(true); });
window.addEventListener('resize', function () { if (tut.on) setTimeout(tutSide, 120); });
window.__tut = tut; tut.spotFn = tutSpot;

function reset() {
  closeWheel();
  loadMenuUp();
  money = R.money; lives = R.lives; carryNote = '';
  if (pendingFund > 0) { money += pendingFund; carryNote = 'Salvadanaio: +' + pendingFund + ' coins at the start.'; pendingFund = 0; }
  /* Each stage starts with its own coins (no carry-over from the previous stage). */
  wave = 0; waveActive = false; nextWaveT = null; spawnQueue = []; spawnTimer = 0; spawnGap = 1; hpScale = 1;
  towers = []; enemies = []; shots = []; fx = []; echoes = []; balls = []; later = []; spfx = []; over = false; build = null; selected = null; selMon = null; rubble = [];
  monuments = stage.monuments.map(function (d) {
    return {
      isMon: true, key: d.key, name: d.name, c: d.c, r: d.r, w: d.w, h: d.h,
      x: (d.c + d.w / 2) * CELL, y: (d.r + d.h / 2) * CELL,
      hp: d.hp, max: d.hp, reward: d.reward, penalty: d.penalty,
      prot: !OBSDEF[d.key], trash: !!(OBSDEF[d.key] && OBSDEF[d.key].trash), dirt: 0, alarm: null, lost: 0, beep: 0, tagged: false, marked: false, dead: false, hitR: Math.min(d.w, d.h) * CELL * 0.35, seed: d.c * 7 + d.r * 13 + 1
    };
  });
  overlay.hidden = true; ovStars.hidden = true; ovStars.innerHTML = ''; lastHud = ''; nextStage = false; ovBtn.textContent = 'Play again';
  say(stage.hint || 'Tap a free tile on the map to choose a tower.'); clearTimeout(msgTimer); msgTimer = setTimeout(function () { if (!over) say(''); }, 6000);
  if (carryNote) setTimeout(function () { if (!over && wave === 0) flash(carryNote); }, stageIdx === 2 ? 7000 : 2200);
  renderShop(); refreshInfo(); tutStart();
  if (stageIdx === 2) setTimeout(function () { if (!over && wave === 0) flash('New tower unlocked: Traffic Warden!'); }, 1500);
  if (stageIdx === 2) setTimeout(function () { if (!over && wave === 0) flash('New tower unlocked: ' + TOWERS.stornellatore.name + '!'); }, 4000);
}
function renderStages() {
  stagesEl.innerHTML = '';
  STAGES.forEach(function (s, i) {
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'chip' + (i === stageIdx ? ' on' : '');
    b.disabled = !!s.locked || !stageOpen(i);
    b.innerHTML = '<span class="k">Stage ' + (i + 1) + '</span><span class="n">' + s.name + (s.sub ? ' (' + s.sub + ')' : '') + '</span><span class="d">' + (s.locked ? 'Coming soon · ' : '') + s.diff + '</span>';
    b.addEventListener('click', function () { if (!s.locked) loadStage(i); });
    stagesEl.appendChild(b);
  });
}

function say(t) { msgEl.textContent = t; }
function flash(t) { say(t); clearTimeout(msgTimer); msgTimer = setTimeout(function () { if (!over) say(build ? 'Tap a free tile to build.' : ''); }, 2200); }

/* ---------- Ondate ---------- */
var INTRO = ['piccione', 'cinghiale', 'auto', 'centurione'];
var ATK = { superboss: 14, piccione: 4, auto: 9, centurione: 6, cinghiale: 11 }, ATKT = [1, 1.5, 2.2];
var tourTotal = 0, tourSaved = 0, tourLost = 0, tourPaid = 0;
function introCounts() { return stageIdx === 0 ? [2, 2, 2, 1] : STAGES[stageIdx].id === 'fori' ? [2, 1, 1, 1] : [1, 1, 1, 1]; }
function mixStart() { return introCounts().reduce(function (a, c) { return a + c; }, 0) + 1; }
function pureKind(n) {
  var ic = introCounts(), acc = 0, k;
  for (k = 0; k < 4; k++) { acc += ic[k]; if (n <= acc) return INTRO[k]; }
  return null;
}
function mergeWave(H, T) {
  var out = H.slice(), lim = Math.max(1, Math.floor(out.length * 0.5));
  T.forEach(function (q, i) { out.splice(i === 0 ? Math.min(3, out.length) : Math.floor(Math.random() * lim), 0, q); });
  return out;
}
function buildWave(n) {
  if (stageIdx === STAGES.length - 1 && n === MAXW) return [{ k: 'superboss', t: 3 }];
  var H = [], T = [], k, roll, pure = pureKind(n), ms = mixStart();
  var L = n + Math.min(stageIdx, 3) * 2.5;
  var p2 = Math.max(0, Math.min(0.6, (L - 6) / 9)), p3 = Math.max(0, Math.min(0.3, (L - 11) / 12));
  var cap3 = Math.max(0, Math.floor((L - 9) / 2.5)), n3 = 0;
  if (pure) {
    var base = pure === 'piccione' ? 24 + n : pure === 'cinghiale' ? 10 + n * 1.5 : pure === 'auto' ? 8 + n : 6 + n;
    var cnt0 = Math.round(base * (pure === 'piccione' ? Math.min(1, R.countMul) * (stageIdx >= 2 ? 0.8 : 1) * (STAGES[stageIdx].id === 'colosseo' ? 1.6 : 1) : R.countMul));
    if (pure === 'piccione' && STAGES[stageIdx].id === 'fori' && n === 2) { for (k = 0; k < cnt0; k++) H.push({ k: pure, t: k % 3 === 0 ? 2 : 1 }); cnt0 = 0; }
    for (k = 0; k < cnt0; k++) H.push({ k: pure, t: 1 });
  } else {
    var cnt = Math.round((10 + n * 2.2) * R.countMul);
    for (k = 0; k < cnt; k++) {
      var kind = 'cinghiale'; roll = Math.random();
      if (roll < 0.40) kind = 'piccione'; else if (roll < 0.52) kind = 'auto'; else if (roll < 0.60) kind = 'centurione';
      var tier = 1, r2 = Math.random();
      if (kind === 'piccione' || kind === 'cinghiale') { if (r2 < p2 * 0.4) tier = 2; } else if (r2 < p3 && n3 < cap3) { tier = 3; n3++; } else if (r2 < p3 + p2) tier = 2;
      H.push({ k: kind, t: tier });
    }
  }
  if (monuments.some(function (m) { return m.prot && !m.dead; }) && n >= 3) {
    var nW = Math.min(4, 1 + Math.floor((n - 3) / 2));
    for (k = 0; k < nW; k++) H.push({ k: 'writer', t: L > 9 && Math.random() < 0.5 ? 2 : 1 });
  }
  var nT = Math.max(1, Math.round((1.6 + n * 0.5) * R.countMul * (R.tourMul != null ? R.tourMul : 0.67)));
  for (k = 0; k < nT; k++) T.push({ k: 'turista', t: Math.random() < p2 * 0.7 ? 2 : 1 });
  if (n === ms + 1 || n === ms + 5 || n === ms + 9) for (k = 0; k < (stageIdx >= 2 ? 2 : 1); k++) T.push({ k: 'turista', t: 3 });
  return mergeWave(H, T);
}
function startWave() {
  if (over || waveActive || wave >= MAXW) return;
  if (paused) setPaused(false);
  wave++; waveActive = true; nextWaveT = null; photoInc = 0; monuments.forEach(function (m) { m.lost = 0; }); tourTotal = 0; tourSaved = 0; tourLost = 0; tourPaid = 0;
  spawnQueue = buildWave(wave); spawnTimer = 0.2;
  spawnGap = Math.max(0.35, (0.9 - wave * 0.03) * R.gapMul);
  if (pureKind(wave) === 'piccione') spawnGap = Math.max(0.3, spawnGap * 0.55); else if (pureKind(wave) === 'cinghiale') spawnGap = Math.max(0.35, spawnGap * 0.8);
  hpScale = 1 + (wave - 1) * R.hpGrowth;
  spawnQueue.forEach(function (q) { if (q.k === 'turista') tourTotal++; });
  enemies.forEach(function (e) { if (e.friend && !e.dead) tourTotal++; });
  var boss = spawnQueue.some(function (q) { return q.t === 3 && q.k !== 'turista'; }), pure = pureKind(wave);
  var head = pure ? ('Incoming: ' + INTRO_NAME[pure]) : 'Everyone together';
  if (stageIdx === STAGES.length - 1 && wave === MAXW) { flash('FINAL WAVE: ' + BOSS_NAME + ' is coming!'); voxPlay(BOSS_VOX.enter); }
  else flash('Wave ' + wave + ': ' + head + '. Protect the ' + tourTotal + ' tourists!' + (boss ? ' Watch out: a boss is coming!' : ''));
  sfx('ondata_inizio', 500);
  if (boss || (stageIdx === STAGES.length - 1 && wave === MAXW)) setTimeout(function () { sfx('boss_arrivo', 500); }, 700);
}
var spawnLane = 1, LANE = 8, GATE = 0.28, gates = [], SAFE_D = 96;
/* tourists come out of a monument along the road (about a third of the way) */
function buildGates() {
  var mons = stage.monuments.filter(function (m) { return !OBSDEF[m.key]; });
  gates = PS.map(function (P, pi) {
    var best = null, bs = 1e9;
    mons.forEach(function (m) {
      var cx = (m.c + m.w / 2) * CELL, cy = (m.r + m.h / 2) * CELL, bd = 1e9, bdd = 0, d, q;
      for (d = 0; d <= P.total; d += 6) { q = posAt(d, pi); var di = Math.hypot(q.x - cx, q.y - cy); if (di < bd) { bd = di; bdd = d; } }
      var f = bdd / P.total; if (f < 0.15 || f > 0.55) return;
      var sc = bd + Math.abs(f - 0.3) * 150; if (sc < bs) { bs = sc; best = { d: bdd, cx: cx, cy: cy }; }
    });
    var d0 = best ? best.d : P.total * 0.28, q0 = posAt(d0, pi);
    return { d: d0, x: q0.x, y: q0.y, cx: best ? best.cx : q0.x, cy: best ? best.cy : q0.y, pi: pi };
  });
}
function drawGates() {}
function spawn(en, dOff, piForce, laneForce, quiet) {
  var d = ENEMIES[en.k][en.t - 1], pi = piForce != null ? piForce : spawnCount++ % PS.length;
  var start = dOff != null ? dOff : (d.friend && gates[pi] ? gates[pi].d : 0);
  if (d.friend && dOff == null && gates[pi]) fx.push({ k: 'pop', x: gates[pi].x, y: gates[pi].y, t: 0, life: 0.4, color: '#ffffff' });
  var lane = laneForce != null ? laneForce : (en.t === 3 && !d.friend ? 0 : (spawnLane = -spawnLane));
  if (dOff == null && !quiet && en.k === 'piccione') sfx(en.t === 1 ? 'piccione_tubare' : 'gabbiano_verso', 900);
  var sc = d.friend ? 1 : en.t === 1 ? hpScale : 1 + (hpScale - 1) * 0.5, hp = Math.round(d.hp * sc * (d.friend ? 1 : (R.hpMul || 1) * 1.12));
  enemies.push({
    kind: en.k, tier: en.t, def: d, friend: !!d.friend, pay: d.pay || 0, atk: (ATK[en.k] || 0) * ATKT[en.t - 1], hp: hp, max: hp, speed: d.speed * (d.friend ? 1 : R.speedMul * Math.min(1, 0.72 + wave * 0.04)), reward: Math.max(1, Math.round(d.reward * (en.k === 'piccione' && en.t === 1 ? 1 : 1.4) * 0.75 * ECON)), r: d.r, hitR: d.r * 0.5,
    color: ECOL[en.k], d: start, pi: pi, x: PS[pi].pts[0].x, y: PS[pi].pts[0].y, slowT: 0, stopT: 0, boostT: 0, boostMul: 1, safe: !d.friend,
    honkT: d.honk ? d.honk.every * 0.5 : 0, seen: {}, ph: Math.random() * 10, face: 1, dead: false, lane: lane, big: en.t === 3
  });
  if (d.court) for (var q = 0; q < d.court; q++) spawn({ k: 'piccione', t: 1 }, -16 * (q + 1), pi, lane);
  return enemies[enemies.length - 1];
}

/* ---------- Torri ---------- */
function stats(t) {
  var b = TOWERS[t.type], l = t.level - 1;
  return { dmg: b.dmg * (t.weak ? 0.7 : 1) * (1 + 0.5 * l) * (1 + UPG[t.type][1] * upLv(t.type)), range: b.range * (1 + 0.08 * l), rate: b.rate * (1 + 0.15 * l) };
}
/* Permanent upgrades bought with credits in the menu (localStorage 'cd-menu'.up): level 0-5 per tower,
   bonus per level as in the menu: damage % (Vigile: +0.2 s stop time instead). Same for every stage and city. */
var menuUp = {};
function loadMenuUp() { menuUp = {}; try { var m = JSON.parse(localStorage.getItem('cd-menu') || 'null'); if (m && m.up && !Array.isArray(m.up)) menuUp = m.up; } catch (e) {} }
function upLv(type) { var u = menuUp[UPG[type][0]] | 0; return u < 0 ? 0 : u > 5 ? 5 : u; }

/* ---------- Tower health (Milan only; off in the other cities) ---------- */
var TOWER_HP = false, TOWER_HIT = {};
function twMax(t) { return 100 * (1 + 0.25 * (t.level - 1)); }
function twStep(t, dt) {
  if (t.hp === undefined) { t.maxHp = twMax(t); t.hp = t.maxHp; t.faint = 0; t.weak = 0; }
  if (t.faint > 0) { t.faint -= dt; if (t.faint <= 0) { t.faint = 0; t.hp = t.maxHp * 0.35; t.weak = 1; fx.push({ k: 'pop', x: t.x, y: t.y - 10, t: 0, life: 0.45, color: '#ffe27a' }); } return; }
  if (t.hp <= 0) { t.hp = 0; t.faint = 5; sfx('errore', 200); fx.push({ k: 'pop', x: t.x, y: t.y - 10, t: 0, life: 0.45, color: '#c9c9d4' }); return; }
  if (t.weak && t.hp > t.maxHp * 0.6) t.weak = 0;
}
function twHits(dt) {
  var i, j, e, t, d, hit;
  for (i = 0; i < enemies.length; i++) {
    e = enemies[i]; hit = TOWER_HIT[e.kind]; if (!hit || e.dead || e.friend || e.safe || e.x < 0) continue;
    for (j = 0; j < towers.length; j++) { t = towers[j]; if (t.hp === undefined || t.faint > 0) continue; if (Math.hypot(e.x - t.x, e.y - t.y) <= 56) { t.hp = Math.max(0, t.hp - hit[e.tier - 1] * dt); t.hurtT = gclock; } }
  }
}
function drawTowerHp(g) {
  towers.forEach(function (t) {
    if (t.hp === undefined) return;
    if (t.faint > 0) {
      g.fillStyle = 'rgba(40,40,60,0.38)'; g.beginPath(); g.ellipse(t.x, t.y + 4, 20, 22, 0, 0, TAU); g.fill();
      for (var k = 0; k < 3; k++) { var a = gclock * 4 + k * 2.09; spStar(g, t.x + Math.cos(a) * 12, t.y - 24 + Math.sin(a) * 3.5, 4.4, a); g.fillStyle = '#ffd23a'; g.fill(); g.lineWidth = 1; g.strokeStyle = '#7a4f10'; g.stroke(); }
    }
    if (t.hp >= t.maxHp - 0.5 && !(t.faint > 0)) return;
    var f = Math.max(0, Math.min(1, t.hp / t.maxHp)), bx = t.x - 15, by = t.y + 22;
    g.fillStyle = 'rgba(25,25,35,0.85)'; g.fillRect(bx - 1.5, by - 1.5, 33, 8);
    g.fillStyle = f > 0.6 ? '#4fc36a' : f > 0.3 ? '#f2b231' : '#e0443a'; g.fillRect(bx, by, 30 * f, 5);
    g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 1; g.strokeRect(bx - 1.5, by - 1.5, 33, 8);
  });
}
var SP_BASE = 60, SP_STEP = 3, later = [], spfx = [], spHinted = false;
function spCd(t) { return Math.max(38, SP_BASE - SP_STEP * upLv(t.type)); }
function spReady(t) { return t.type !== 'netturbino' && (t.sp || 0) >= spCd(t); }
function spStarPos(t) { return { x: t.x, y: Math.max(t.y - 38, 15) }; }
function spBoss(e) { return e.kind === 'superboss'; }
var ECON = 0.7; /* all income -30% */
function spHit(e, dmg, type, lv, stun) {
  if (e.dead || e.friend) return;
  var bs = spBoss(e); if (SPVEH[e.kind] && type !== 'stornellatore' && type !== 'gladiatore') dmg *= 0.5; /* confetti, rice and pizza do not dent bodywork */
  hit(e, bs ? dmg * 0.5 : dmg, type, lv);
  /* special moves never freeze the hordes: no stop */
}
function spEnemies(x, y, r, air) {
  return enemies.filter(function (e) { return !e.dead && !e.friend && e.x >= 0 && !e.safe && (air || !e.def.flying) && Math.hypot(e.x - x, e.y - y) <= r + e.r * 0.4; });
}
function spRing(x, y, r0, r1, color, life, w) { spfx.push({ k: 'sring', x: x, y: y, r0: r0, r1: r1, t: 0, life: life || 0.5, color: color, w: w || 5 }); }
/* SPSTORN-BEGIN */
function spStorn(t, mul, lv, s) {
  if (STORN_BALL) return spStornBall(t, mul, lv, s);
  var R = s.range * 1.35, cand = spEnemies(t.x, t.y, R, true);
  if (!cand.length) { flash('No enemies in range.'); return false; }
  var k, i, N = 9, waves = 3;
  spfx.push({ k: 'sonic', x: t.x, y: t.y, t: 0, life: 1.7, R: R, waves: waves });
  for (k = 0; k < waves; k++) (function (kk) {
    for (i = 0; i < N; i++) (function (ii) {
      later.push({ at: gclock + kk * 0.3 + (ii + 1) / N * 0.85, fn: function () {
        var r1 = (ii + 1) / N * R, r0 = ii / N * R;
        spEnemies(t.x, t.y, r1, true).forEach(function (e) { var dd = Math.hypot(e.x - t.x, e.y - t.y); if (dd > r0 - e.r * 0.4) spHit(e, 30 * mul, 'stornellatore', lv, 0); });
      } });
    })(i);
  })(k);
  sfx('do_di_petto', 0); return true;
}
/* Naples variant: a ball that bounces along the road (STORN_BALL) */
function spStornBall(t, mul, lv, s) {
  var cand = spEnemies(t.x, t.y, s.range + 30, false);
  if (!cand.length) { flash('No enemies in range.'); return false; }
  var first = cand[0], bn = -1, bpts, prv, q, k, got, pi, d, p;
  cand.forEach(function (c) { var n = spEnemies(c.x, c.y, 66, false).length; if (n > bn || (n === bn && c.d > first.d)) { bn = n; first = c; } });
  prv = { x: first.x, y: first.y }; bpts = [{ x: t.x, y: t.y }, prv];
  for (q = 0; q < 4; q++) {
    got = null;
    for (k = 0; k < 50 && !got; k++) {
      pi = Math.floor(Math.random() * PS.length); d = Math.random() * PS[pi].total; p = posAt(d, pi);
      if (p.x < 0 || p.y < 0 || p.x > W || p.y > H) continue;
      if (Math.hypot(p.x - t.x, p.y - t.y) > s.range * 1.15) continue;
      if (Math.hypot(p.x - prv.x, p.y - prv.y) > 130) continue;
      got = { x: p.x, y: p.y };
    }
    if (!got) got = { x: prv.x, y: prv.y };
    bpts.push(got); prv = got;
  }
  balls.push({ pts: bpts, seg: 0, u: 0, dur: 0.5, dmg: s.dmg * 3 * mul, rad: 66, big: true, lvl: lv });
  spRing(t.x, t.y, 10, 60, '#3a9ad9', 0.5, 6); sfx('do_di_petto', 0); return true;
}
/* SPSTORN-END */
function pauseLock() { if (paused && waveActive && !over && !tut.paused) { flash('Paused: no building during a wave.'); sfx('errore', 150); return true; } return false; }
function useSpecial(t) {
  if (over || !spReady(t)) return false;
  if (pauseLock()) return false;
  var lv = t.level, mul = 1 + 0.4 * (lv - 1), s = stats(t), ty = t.type, cand, j, ok = false;
  if (ty === 'suppli') {
    cand = spEnemies(t.x, t.y, s.range + 40, true);
    if (!cand.length) { flash('No enemies in range.'); return false; }
    var tg = cand[0], bn = -1;
    cand.forEach(function (c) { var n = spEnemies(c.x, c.y, 85, true).length; if (n > bn || (n === bn && c.d > tg.d)) { bn = n; tg = c; } });
    if (typeof SP_BURST !== 'undefined' && !SP_BURST) {
    var tx = tg.x, tyy = tg.y, dmg = 80 * mul;
    spfx.push({ k: 'gball', x0: t.x, y0: t.y - 12, x1: tx, y1: tyy, t: 0, life: 0.65 });
    later.push({ at: gclock + 0.65, fn: function () {
      spEnemies(tx, tyy, 85, true).forEach(function (en) { spHit(en, dmg, 'suppli', lv, 0.8); });
      spRing(tx, tyy, 20, 95, '#d6403a', 0.5, 7); spfx.push({ k: 'splat', x: tx, y: tyy, t: 0, life: 1.2 }); sfx('suppli_colpo', 0);
    } });
    } else {
    var spR = s.range + 40, pcs = [], pi2, nP = 34, dmgP = 15 * mul;
    for (pi2 = 0; pi2 < nP; pi2++) {
      var px2, py2;
      if (pi2 % 2 === 0) { var te = cand[Math.floor(Math.random() * cand.length)]; px2 = te.x + (Math.random() - 0.5) * 22; py2 = te.y + (Math.random() - 0.5) * 16; }
      else { var ang = Math.random() * TAU, rad = Math.sqrt(Math.random()) * spR; px2 = t.x + Math.cos(ang) * rad; py2 = t.y + Math.sin(ang) * rad * 0.85; }
      pcs.push({ x: px2, y: py2, d: Math.random() * 0.35, dur: 0.45 + Math.random() * 0.3, h: 30 + Math.random() * 40, r: Math.random() * 6, tom: pi2 % 3 === 0 });
    }
    spfx.push({ k: 'sprinkle', x: t.x, y: t.y - 14, pcs: pcs, t: 0, life: 1.7 });
    pcs.forEach(function (pc) { later.push({ at: gclock + pc.d + pc.dur, fn: function () { spEnemies(pc.x, pc.y, 26, true).forEach(function (en) { spHit(en, dmgP, 'suppli', lv, 0); }); } }); });
    spRing(t.x, t.y, 14, spR, '#e6b45a', 0.5, 4);
    }
    sfx('suppli_lancio', 0); ok = true;
  } else if (ty === 'gladiatore') {
    cand = spEnemies(t.x, t.y, 150, false);
    if (!cand.length) { flash('No enemies in range.'); return false; }
    if (SP_CONF) {
      var cr = 150, rib = [], cpc = [], ci;
      var CCOL = ['#e8453c', '#f5c542', '#3aa0e8', '#58c26a', '#c45be0', '#ff8a3d'];
      for (ci = 0; ci < 18; ci++) rib.push({ a: ci / 18 * TAU + Math.random() * 0.2, col: CCOL[ci % 6], ph: Math.random() * 6, ln: 0.75 + Math.random() * 0.25 });
      for (ci = 0; ci < 70; ci++) cpc.push({ a: Math.random() * TAU, r: Math.sqrt(Math.random()) * cr, col: CCOL[ci % 6], d: 0.25 + Math.random() * 0.6, h: 30 + Math.random() * 40, rot: Math.random() * 6 });
      spfx.push({ k: 'confetti', x: t.x, y: t.y - 10, R: cr, rib: rib, pcs: cpc, t: 0, life: 2 });
      [[0.2, 70], [0.45, 110], [0.7, 150], [1.0, 150]].forEach(function (pu) { later.push({ at: gclock + pu[0], fn: function () { spEnemies(t.x, t.y, pu[1], false).forEach(function (en) { spHit(en, 22 * mul, 'gladiatore', lv, 0); }); } }); });
      spRing(t.x, t.y, 15, 150, '#f5c542', 0.7, 5);
      sfx('gladiatore_colpo', 0); ok = true;
    } else {
    var nk = 12 + 2 * (lv - 1), kq;
    for (kq = 0; kq < nk; kq++) (function (q) {
      later.push({ at: gclock + q * 0.12, fn: function () {
        var cc = spEnemies(t.x, t.y, 150, false); if (!cc.length) return;
        var tg2 = cc[Math.floor(Math.random() * cc.length)], kx = tg2.x + (Math.random() - 0.5) * 16, ky = tg2.y + (Math.random() - 0.5) * 8;
        spfx.push({ k: 'knife', x: kx, y: ky, t: 0, life: 0.95, a: (Math.random() - 0.5) * 0.4 });
        later.push({ at: gclock + 0.42, fn: function () { spEnemies(kx, ky, 24, false).forEach(function (en) { spHit(en, 20 * mul, 'gladiatore', lv, 0); }); spRing(kx, ky, 3, 24, '#ffffff', 0.3, 3); spfx.push({ k: 'nick', x: kx, y: ky, t: 0, life: 0.3 }); sfx('gladiatore_colpo', 110); } });
      } });
    })(kq);
    spRing(t.x, t.y, 15, 150, '#8a90b8', 0.5, 5);
    sfx('gladiatore_colpo', 0); ok = true;
    }
  } else if (ty === 'vigile') {
    var vr = 95 + 35 * (lv - 1);
    cand = spEnemies(t.x, t.y, vr, false);
    if (!cand.length) { flash('No enemies in range.'); return false; }
    cand.forEach(function (e) { e.slowMul = spBoss(e) ? 0.6 : 0.25; e.slowT = Math.max(e.slowT, spBoss(e) ? 2 : 3.2 + 0.4 * (lv - 1)); spRing(e.x, e.y, 6, 26, '#3a5ca8', 0.45, 3); });
    spRing(t.x, t.y, 20, vr, '#3a5ca8', 0.7, 9); sfx('vigile_alt', 0); ok = true;
  } else if (ty === 'stornellatore') {
    ok = spStorn(t, mul, lv, s);
  }
  if (!ok) return false;
  t.sp = 0; t.fireT = gclock; lastHud = ''; hud();
  return true;
}
function spStar(g, x, y, r, rot) {
  g.beginPath(); for (var i = 0; i < 10; i++) { var a = rot - Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r; g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } g.closePath();
}
function drawSpecials(g) {
  var i, t, f, p, j;
  for (i = 0; i < towers.length; i++) {
    t = towers[i]; var cd = spCd(t), q = Math.max(0, Math.min(1, (t.sp || 0) / cd)), rd = q >= 1, bx = t.x - 12, by = t.y + 22;
    if (!rd && t.type !== 'netturbino') {
      var pp = spStarPos(t), px = pp.x, py = pp.y, pr = 6.4;
      g.fillStyle = 'rgba(20,24,36,0.55)'; g.beginPath(); g.arc(px, py, pr + 2, 0, TAU); g.fill();
      if (q > 0.005) { g.fillStyle = '#ffd23a'; g.beginPath(); g.moveTo(px, py); g.arc(px, py, pr, -Math.PI / 2, -Math.PI / 2 + TAU * q); g.closePath(); g.fill(); }
      g.lineWidth = 1.6; g.strokeStyle = 'rgba(255,255,255,0.85)'; g.beginPath(); g.arc(px, py, pr + 2, 0, TAU); g.stroke();
    }
    if (rd) {
      var sp1 = spStarPos(t), sx = sp1.x, sy = sp1.y + Math.sin(gclock * 4) * 1.5, gl = 15 + 2.5 * Math.sin(gclock * 6);
      g.fillStyle = 'rgba(255,210,60,0.28)'; g.beginPath(); g.arc(sx, sy, gl, 0, TAU); g.fill();
      spStar(g, sx, sy, 11.5, gclock * 0.8); g.fillStyle = '#ffd23a'; g.fill(); g.lineWidth = 2; g.strokeStyle = '#7a4f10'; g.lineJoin = 'round'; g.stroke();
      g.fillStyle = 'rgba(255,255,255,0.75)'; g.beginPath(); g.arc(sx - 2.5, sy - 2.5, 1.8, 0, TAU); g.fill();
    }
  }
  for (i = 0; i < spfx.length; i++) {
    f = spfx[i]; p = Math.min(1, f.t / f.life);
    if (f.k === 'sring') {
      g.globalAlpha = 1 - p; g.strokeStyle = f.color; g.lineWidth = f.w * (1 - p * 0.6); g.beginPath(); g.arc(f.x, f.y, f.r0 + (f.r1 - f.r0) * p, 0, TAU); g.stroke(); g.globalAlpha = 1;
    } else if (f.k === 'spin') {
      g.globalAlpha = 1 - p * 0.8; g.strokeStyle = 'rgba(255,255,255,0.95)'; g.lineWidth = 6; g.lineCap = 'round';
      for (j = 0; j < 3; j++) { var a0 = p * 9 + j * 2.09; g.beginPath(); g.arc(f.x, f.y, f.r * (0.55 + 0.45 * p), a0, a0 + 1.2); g.stroke(); } g.globalAlpha = 1;
    } else if (f.k === 'splat') {
      g.globalAlpha = Math.min(1, (1 - p) * 1.6); g.fillStyle = 'rgba(205,45,35,0.55)';
      for (var j2 = 0; j2 < 9; j2++) { var aa = j2 * 0.7 + 0.3, rr = 14 + (j2 % 3) * 20; g.beginPath(); g.ellipse(f.x + Math.cos(aa) * rr, f.y + Math.sin(aa) * rr * 0.7, 9 - (j2 % 3) * 2, 5, aa, 0, TAU); g.fill(); }
      g.beginPath(); g.ellipse(f.x, f.y, 28, 18, 0, 0, TAU); g.fill(); g.globalAlpha = 1;
    } else if (f.k === 'burst') {
      f.pcs.forEach(function (pc) { var q = Math.min(1, p * 1.6), hx = f.x + (pc.x - f.x) * q, hy = f.y + (pc.y - f.y) * q - Math.sin(q * Math.PI) * 26; g.globalAlpha = p < 0.9 ? 1 : 0.5; FE(g, hx, hy, pc.sz * 1.5, pc.sz, pc.c % 2 ? '#f6ecd0' : '#e6b45a', 0); });
      g.globalAlpha = Math.max(0, 1 - p * 2.2); FE(g, f.x, f.y, 24, 16, '#e6b45a', 2); g.globalAlpha = 1;
    } else if (f.k === 'grain') {
      g.globalAlpha = 1 - p; FE(g, f.x, f.y, 11 + 10 * p, 7 + 6 * p, 'rgba(246,236,208,0.7)', 0); g.globalAlpha = 1;
    } else if (f.k === 'sonic') {
      for (j = 0; j < f.waves; j++) {
        var q = (f.t - j * 0.3) / 0.85; if (q <= 0 || q > 1.15) continue; var rq = f.R * Math.min(1, q), al = Math.max(0, 1 - Math.max(0, q - 0.75) * 2.5) * 0.85, n2 = 64, a2;
        g.lineWidth = 5 - j; g.strokeStyle = 'rgba(' + (j % 2 ? '201,160,232' : '138,63,176') + ',' + al.toFixed(2) + ')'; g.beginPath();
        for (var m2 = 0; m2 <= n2; m2++) { a2 = m2 / n2 * TAU; var rw = rq * (1 + 0.04 * Math.sin(a2 * 9 + f.t * 22 + j) * Math.min(1, q * 2)); g.lineTo(f.x + Math.cos(a2) * rw, f.y + Math.sin(a2) * rw); }
        g.stroke();
        g.lineWidth = 2; g.strokeStyle = 'rgba(255,255,255,' + (al * 0.6).toFixed(2) + ')'; g.beginPath(); g.arc(f.x, f.y, rq * 0.92, 0, TAU); g.stroke();
        g.fillStyle = 'rgba(70,30,100,' + al.toFixed(2) + ')'; g.font = '700 14px sans-serif'; g.textAlign = 'center';
        for (var m3 = 0; m3 < 5; m3++) { var an = m3 * 1.256 + j * 0.7 + f.t * 0.6; g.fillText(m3 % 2 ? '\u266B' : '\u266A', f.x + Math.cos(an) * rq, f.y + Math.sin(an) * rq + 4); }
      }
    } else if (f.k === 'confetti') {
      var qq = Math.min(1, f.t / 0.7), fa = Math.max(0, Math.min(1, (f.life - f.t) / 0.5)), ri, pi3;
      g.lineCap = 'round';
      for (ri = 0; ri < f.rib.length; ri++) {
        var rb = f.rib[ri], dx = Math.cos(rb.a), dy = Math.sin(rb.a) * 0.85, nx = -dy, ny = dx, last = null;
        g.strokeStyle = rb.col; g.lineWidth = 3.2; g.globalAlpha = 0.9 * fa; g.beginPath();
        for (pi3 = 0; pi3 <= 16; pi3++) { var u = pi3 / 16 * qq * rb.ln, off = Math.sin(u * 9 + f.t * 12 + rb.ph) * 9 * u, px3 = f.x + (dx * u * f.R) + nx * off, py3 = f.y + (dy * u * f.R) + ny * off; if (pi3 === 0) g.moveTo(px3, py3); else g.lineTo(px3, py3); }
        g.stroke();
      }
      for (pi3 = 0; pi3 < f.pcs.length; pi3++) {
        var cp = f.pcs[pi3], cq = (f.t - cp.d) / 1.0; if (cq <= 0 || cq > 1) continue;
        var cx2 = f.x + Math.cos(cp.a) * cp.r, cy2 = f.y + Math.sin(cp.a) * cp.r * 0.85 + 6 + cq * 18 - Math.sin(Math.min(1, cq * 1.6) * Math.PI) * cp.h;
        g.save(); g.translate(cx2, cy2); g.rotate(cp.rot + cq * 8); g.globalAlpha = Math.min(1, (1 - cq) * 2.2); g.fillStyle = cp.col; g.fillRect(-3, -1.8, 6, 3.6); g.restore();
      }
      g.globalAlpha = 1;
    } else if (f.k === 'sprinkle') {
      f.pcs.forEach(function (pc) {
        var q = (f.t - pc.d) / pc.dur; if (q < 0) return;
        if (q < 1) {
          var hx = f.x + (pc.x - f.x) * q, hy = f.y + (pc.y - f.y) * q - Math.sin(q * Math.PI) * pc.h;
          g.fillStyle = 'rgba(0,0,0,0.16)'; g.beginPath(); g.ellipse(f.x + (pc.x - f.x) * q, f.y + (pc.y - f.y) * q, 3, 1.4, 0, 0, TAU); g.fill();
          g.save(); g.translate(hx, hy); g.rotate(q * 9 + pc.r);
          if (pc.tom) { FR(g, -3.6, -3.2, 7.2, 6.4, '#d6403a', 1.2); FR(g, -1.6, -1.8, 3, 2, '#f08a7a', 0); } else { FE(g, 0, 0, 4.4, 2, '#fbf6e6', 1.1); }
          g.restore();
        } else {
          var ql = Math.min(1, (q - 1) * 2.2); g.globalAlpha = Math.max(0, 1 - ql);
          if (pc.tom) { FE(g, pc.x, pc.y, 7 + 3 * ql, 4 + 2 * ql, 'rgba(200,40,30,0.7)', 0); FC(g, pc.x + 2, pc.y - 1, 1.6, '#f4a090', 0); } else { FE(g, pc.x, pc.y, 5, 2.4, '#fbf6e6', 0); FC(g, pc.x + 4, pc.y + 1, 1.2, '#fbf6e6', 0); FC(g, pc.x - 4, pc.y - 1, 1.2, '#fbf6e6', 0); }
          g.globalAlpha = 1;
        }
      });
    } else if (f.k === 'knife') {
      var tf = Math.min(1, f.t / 0.42), ky = f.y - 190 * (1 - tf * tf) + (f.t > 0.42 ? 0 : 0), stuck = f.t >= 0.42;
      if (!stuck) { g.globalAlpha = 0.35 + 0.4 * tf; g.strokeStyle = '#e0302f'; g.lineWidth = 2.2; g.beginPath(); g.ellipse(f.x, f.y + 4, 22 - 10 * tf, 9 - 4 * tf, 0, 0, TAU); g.stroke(); g.fillStyle = 'rgba(224,48,47,0.18)'; g.fill(); g.globalAlpha = 1; g.fillStyle = 'rgba(0,0,0,0.18)'; g.beginPath(); g.ellipse(f.x, f.y + 4, 4 + 4 * tf, 2 + 2 * tf, 0, 0, TAU); g.fill(); g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(f.x, ky + 18); g.lineTo(f.x, ky + 60); g.stroke(); }
      else { var fl = Math.max(0, 1 - (f.t - 0.42) / 0.1); if (fl > 0) { g.globalAlpha = fl; g.fillStyle = '#ffffff'; g.beginPath(); g.arc(f.x, f.y, 6 + 14 * (1 - fl), 0, TAU); g.fill(); g.globalAlpha = 1; } g.globalAlpha = Math.min(1, (f.life - f.t) * 3); }
      g.save(); g.translate(f.x, stuck ? f.y - 2 : ky); g.rotate(Math.PI + f.a); g.scale(1.9, 1.9); g.fillStyle = '#eef1f8'; g.strokeStyle = '#5b6070'; g.lineWidth = 0.8; g.beginPath(); g.moveTo(0, -12); g.lineTo(3, 2); g.lineTo(-3, 2); g.closePath(); g.fill(); g.stroke(); g.fillStyle = '#6a3f22'; g.fillRect(-2, 2, 4, 7); g.fillStyle = '#e8b84a'; g.fillRect(-3.4, 1.4, 6.8, 1.6); g.restore(); g.globalAlpha = 1;
    } else if (f.k === 'knife_old') {
      var ky = f.y - 90 * (1 - p); g.save(); g.translate(f.x, ky); g.rotate(Math.PI + f.a); g.fillStyle = '#dfe4ee'; g.beginPath(); g.moveTo(0, -12); g.lineTo(3, 2); g.lineTo(-3, 2); g.closePath(); g.fill(); g.fillStyle = '#6a3f22'; g.fillRect(-2, 2, 4, 7); g.restore();
    } else if (f.k === 'nick') {
      g.globalAlpha = 1 - p; g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.moveTo(f.x - 8, f.y - 8); g.lineTo(f.x + 8, f.y + 8); g.moveTo(f.x + 8, f.y - 8); g.lineTo(f.x - 8, f.y + 8); g.stroke(); g.globalAlpha = 1;
    } else if (f.k === 'gball') {
      var gx = f.x0 + (f.x1 - f.x0) * p, gy = f.y0 + (f.y1 - f.y0) * p - Math.sin(p * Math.PI) * 90, sc = 0.7 + Math.sin(p * Math.PI) * 0.6;
      g.fillStyle = 'rgba(0,0,0,0.22)'; g.beginPath(); g.ellipse(f.x0 + (f.x1 - f.x0) * p, f.y0 + (f.y1 - f.y0) * p, 16 * sc, 6 * sc, 0, 0, TAU); g.fill();
      g.save(); g.translate(gx, gy); g.rotate(p * 9); g.scale(sc, sc);
      /* GB-BEGIN */
      if (SUPPLI_PIZZA) {
      FC(g, 0, 0, 19, '#e9b660', 2); FC(g, 0, 0, 15, '#d6403a', 0); [[-6, -5], [5, -7], [7, 4], [-4, 7], [0, 0]].forEach(function (c) { FC(g, c[0], c[1], 4.4, '#fff4c8', 0); });
      [[-9, 3], [3, -2], [8, -10]].forEach(function (c) { FC(g, c[0], c[1], 3, '#a5232b', 0); }); FC(g, -2, -11, 2, '#3f9a52', 0);
      } else {
      FE(g, 0, 0, 20, 14, '#e6b45a', 2); FE(g, 0, 0, 14, 9, '#f2cf86', 0); FC(g, 5, -2, 3.4, '#d6403a', 0); FC(g, -6, 3, 2.6, '#d6403a', 0);
      }
      /* GB-END */
      g.restore();
    }
  }
}
function upCost(t) { return Math.round(TOWERS[t.type].cost * (t.level === 1 ? 1.0 : 1.4)); }
function sellValue(t) { return Math.round(t.invested * 0.7); }
function towerAt(c, r) { for (var i = 0; i < towers.length; i++) if (towers[i].c === c && towers[i].r === r) return towers[i]; return null; }
var MIND = 30, ROAD = 30, TOWR = 13;
function placeCheck(x, y) {
  if (x < TOWR || y < TOWR || x > W - TOWR || y > H - TOWR) return 'Too close to the edge of the map.';
  if (distToPath(x, y) < ROAD) return 'Too close to the road.';
  var k, rc, bx, by, dx, dy, i, m;
  for (k in blocked) {
    rc = k.split(','); bx = +rc[0] * CELL; by = +rc[1] * CELL;
    dx = Math.max(bx - x, 0, x - (bx + CELL)); dy = Math.max(by - y, 0, y - (by + CELL));
    if (Math.hypot(dx, dy) < TOWR - 2) return 'Something is in the way here.';
  }
  for (i = 0; i < stage.trees.length; i++) if (Math.hypot((stage.trees[i][0] + 0.5) * CELL - x, (stage.trees[i][1] + 0.5) * CELL + 2 - y) < TOWR + 1) return 'Something is in the way here.';
  for (i = 0; i < monuments.length; i++) {
    m = monuments[i]; if (m.dead) continue;
    if (distToRect(x, y, m) < TOWR) return m.prot ? 'Too close to a monument.' : 'An obstacle is in the way: clear it first.';
  }
  for (i = 0; i < towers.length; i++) if (Math.hypot(towers[i].x - x, towers[i].y - y) < MIND) return 'Too close to another tower.';
  return '';
}
function towerNear(x, y) {
  var best = null, bd = 20;
  for (var i = 0; i < towers.length; i++) { var d = Math.hypot(towers[i].x - x, towers[i].y - y); if (d < bd) { bd = d; best = towers[i]; } }
  return best;
}
function buildable(c, r) { return c >= 0 && r >= 0 && c < COLS && r < ROWS && !placeCheck((c + 0.5) * CELL, (r + 0.5) * CELL); }

/* ---------- Combattimento ---------- */
var echoes = [], balls = [];
function lineHit(x, y, ang, len, wid, dmg, tt, lvl, stun) {
  var ca = Math.cos(ang), sa = Math.sin(ang), j, e, dx, dy, al, pe;
  for (j = 0; j < enemies.length; j++) {
    e = enemies[j]; if (e.dead || e.friend || e.x < 0 || e.safe) continue;
    dx = e.x - x; dy = e.y - y; al = dx * ca + dy * sa; pe = Math.abs(-dx * sa + dy * ca);
    if (al >= 0 && al <= len && pe <= wid / 2 + e.r * 0.6) { hit(e, dmg, tt, lvl); if (stun && !e.dead && e.tier < 3) e.stopT = Math.max(e.stopT, 1); }
  }
}
function hit(e, dmg, tt, lvl) {
  if (e.dead || e.safe) return;
  if (e.isMon) {
    if (e.trash && tt !== 'netturbino') return;
    if (e.trash && tt === 'netturbino') dmg *= 2; else if (!e.prot && tt === 'netturbino' && lvl >= 3) dmg *= 2;
    e.hp -= dmg;
    if (e.hp <= 0) { e.hp = 0; destroyMon(e); }
    return;
  }
  if (e.friend) return;
  var ar = e.def.armor && tt && e.def.armor[tt];
  if (ar) dmg *= ar;
  if (tt === 'gladiatore' && lvl >= 3 && e.tier < 3 && e.hp - dmg < e.max * 0.2) { dmg = e.hp; fx.push({ k: 'pop', x: e.x, y: e.y, t: 0, life: 0.35, color: '#e8b84a' }); }
  e.hp -= dmg;
  if (e.hp <= 0) kill(e);
}
function kill(e) {
  e.dead = true;
  var rw = e.reward, i, o;
  for (i = 0; i < enemies.length; i++) {
    o = enemies[i];
    if (o !== e && !o.dead && o.def.steal && Math.hypot(o.x - e.x, o.y - e.y) <= o.def.steal) { rw = Math.round(rw / 2); break; }
  }
  for (i = 0; i < towers.length; i++) {
    o = towers[i];
  }
  money += rw; sfx('nemico_sconfitto', 45); sfx('moneta', 110);
  if (e.kind === 'superboss') { voxPlay(BOSS_VOX.die); flash(BOSS_NAME + ' is down! ' + CARD_NAME + ' is saved!'); }
  fx.push({ k: 'pop', x: e.x, y: e.y, t: 0, life: 0.3, color: e.color });
}
function friendDie(f) {
  if (f.dead) return;
  f.dead = true; tourLost++; sfx('decoro_perso', 200);
  var lossC = Math.min(money, Math.round((f.pay || 0) / 2)); money = Math.max(0, money - lossC); lastHud = '';
  fx.push({ k: 'pop', x: f.x, y: f.y, t: 0, life: 0.4, color: '#e0566b' });
  fx.push({ k: 'gain', x: f.x, y: f.y - 20, t: 0, life: 1, txt: lossC > 0 ? 'Lost! -' + lossC : 'Lost!', col: '#ff7b7b' });
}
function monumentAt(c, r) {
  for (var i = 0; i < monuments.length; i++) {
    var m = monuments[i];
    if (!m.dead && c >= m.c && c < m.c + m.w && r >= m.r && r < m.r + m.h) return m;
  }
  return null;
}
function distToRect(px, py, m) {
  var x0 = m.c * CELL, y0 = m.r * CELL;
  var dx = Math.max(x0 - px, 0, px - (x0 + m.w * CELL)), dy = Math.max(y0 - py, 0, py - (y0 + m.h * CELL));
  return Math.hypot(dx, dy);
}
function destroyMon(m) {
  m.dead = true; sfx('monumento_demolito', 300);
  var mrw = Math.round(m.reward * ECON); money += mrw; lives -= m.penalty;
  for (var cc = m.c; cc < m.c + m.w; cc++)
    for (var rr = m.r; rr < m.r + m.h; rr++)
      for (var q = 0; q < 7; q++)
        rubble.push({ x: cc * CELL + 4 + Math.random() * (CELL - 12), y: rr * CELL + 4 + Math.random() * (CELL - 12), s: 3 + Math.random() * 5, col: Math.random() > 0.5 ? '#c9bfa6' : '#9a9382' });
  fx.push({ k: 'boom', x: m.x, y: m.y, t: 0, life: 0.6, rad: Math.max(m.w, m.h) * CELL * 0.6 });
  if (selMon === m) selMon = null;
  lastHud = '';
  flash(m.name + ' cleared: +' + mrw + ' coins. You can build here now.');
}
function update(dt) {
  var i, j, e, t, p, m;
  demoStep(dt);
  if (nextWaveT !== null && !waveActive && !over) { nextWaveT -= dt; if (nextWaveT <= 0) startWave(); }
  if (spawnQueue.length) {
    spawnTimer -= dt;
    if (spawnTimer <= 0) {
      var a = spawn(spawnQueue.shift()), nx = spawnQueue[0];
      /* walk in files of two: the next one leaves side by side with this one */
      if (a && a.lane !== 0 && nx && nx.t !== 3 && !(ENEMIES[nx.k][nx.t - 1].court) && !!ENEMIES[nx.k][nx.t - 1].friend === a.friend) { spawn(spawnQueue.shift(), null, a.pi, -a.lane, true); spawnTimer = spawnGap * 1.7; }
      else spawnTimer = spawnGap;
    }
  }
  for (i = 0; i < enemies.length; i++) enemies[i].atkN = 0;
  for (i = 0; i < enemies.length; i++) {
    e = enemies[i];
    if (e.dead) continue;
    var d0 = e.def, spd = 1, o;
    if (e.stopImm > 0) e.stopImm -= dt;
    if (e.slowT > 0) { e.slowT -= dt; spd *= e.slowMul || 0.5; }
    if (e.boostT > 0) { e.boostT -= dt; spd *= e.boostMul; }
    if (e.stopT > 0) { e.stopT -= dt; spd = 0; }
    else if (e.x >= 0 && (d0.selfie || d0.panorama)) {
      for (j = 0; j < monuments.length; j++) {
        m = monuments[j]; if (m.dead || !m.prot) continue;
        var dm = distToRect(e.x, e.y, m);
        if (d0.selfie && !e.seen[m.seed] && dm < CELL * 1.1 && (m.dirt || 0) < 1) { e.seen[m.seed] = 1; if (Math.random() < 0.7) { e.stopT = d0.selfie; spd = 0; fx.push({ k: 'cam', x: e.x, y: e.y - 26, t: 0, life: 0.45 }); var gain = Math.max(1, Math.round(d0.selfie * ECON)); money += gain; photoInc += gain; fx.push({ k: 'gain', x: e.x, y: e.y - 34, t: 0, life: 0.9, txt: '+' + gain }); sfx('turista_selfie', 350); sfx('moneta', 200); break; } }
        if (d0.panorama && dm < CELL * 1.9) spd *= d0.panorama;
      }
    }
    if (e.kind === 'superboss' && e.x >= 0) {
      e.tauntT = (e.tauntT == null ? 2.5 : e.tauntT) - dt;
      if (e.tauntT <= 0) { e.tauntT = 5 + Math.random() * 3; e.bub = gclock; e.bubTxt = ['#@%*!', '$&%#!!', '!?#@', '*%&!!'][Math.floor(Math.random() * 4)]; voxPlay(BOSS_VOX.taunt); }
    }
    if (d0.spray) {
      if (e.sprayM) {
        var sm0 = e.sprayM;
        if (e.stopT > 0 && !sm0.dead) {
          sm0.dirt = Math.min(1, (sm0.dirt || 0) + dt / d0.spray);
          if (sm0.dirt >= 1 && !sm0.tagged) { sm0.tagged = true; sm0.alarm = ALARM; sm0.beep = 0; sfx('allarme', 200); flash(sm0.name + ' has been tagged! Clean it within ' + ALARM + ' s or you lose Decorum.'); lastHud = ''; }
        } else e.sprayM = null;
      } else if (e.x >= 0 && e.stopT <= 0) {
        for (j = 0; j < monuments.length; j++) {
          m = monuments[j]; if (m.dead || !m.prot || e.seen[m.seed] || (m.dirt || 0) >= 1) continue;
          if (distToRect(e.x, e.y, m) < CELL * 1.1) { e.seen[m.seed] = 1; e.stopT = d0.spray; e.sprayM = m; spd = 0; break; }
        }
      }
    }
    if (d0.honk) {
      e.honkT -= dt;
      if (e.honkT <= 0 && e.x >= 0) {
        e.honkT = d0.honk.every;
        for (j = 0; j < enemies.length; j++) { o = enemies[j]; if (o !== e && !o.dead && !o.friend && Math.hypot(o.x - e.x, o.y - e.y) <= d0.honk.radius) { o.boostMul = Math.max(o.boostT > 0 ? o.boostMul : 1, d0.honk.boost); o.boostT = 1.5; } }
        fx.push({ k: 'ring', x: e.x, y: e.y, t: 0, life: 0.5, rad: d0.honk.radius, color: '#d6403a' }); sfx('clacson', 700);
      }
    }
    if (d0.heal) {
      for (j = 0; j < enemies.length; j++) { o = enemies[j]; if (o !== e && !o.dead && !o.friend && o.hp < o.max && Math.hypot(o.x - e.x, o.y - e.y) <= d0.heal.radius) { o.hp = Math.min(o.max, o.hp + d0.heal.hps * dt); sfx('centurione_cura', 2500); } }
    }
    if (!e.friend && !d0.spray && e.x >= 0 && e.stopT <= 0) {
      var tg = null, bd = 1e9;
      for (j = 0; j < enemies.length; j++) {
        o = enemies[j]; if (!o.friend || o.dead || o.x < 0 || (o.atkN >= 2 && e.eng !== o)) continue;
        var dq = Math.hypot(o.x - e.x, o.y - e.y); if (dq < bd) { bd = dq; tg = o; }
      }
      if (tg) {
        if (bd < 22 + tg.r * 0.6 + e.r * 0.4) { spd = Math.min(spd, Math.max(0.05, tg.speed * 0.5 / e.speed)); e.eng = tg; tg.atkN = (tg.atkN || 0) + 1; e.atkAt = gclock; tg.attacked = gclock; tg.slowMul = 0.5; tg.slowT = Math.max(tg.slowT || 0, 0.3); tg.hp -= e.atk * dt; if (tg.hp <= 0) friendDie(tg); }
        else if (bd < 100 && d0.charge) spd *= d0.charge;
      }
    }
    e.d += e.speed * spd * dt; e.safe = !e.friend && e.d < SAFE_D;
    if (e.d >= PS[e.pi].total) {
      if (e.friend) {
        e.dead = true; var pay = Math.round(e.pay * ECON); money += pay; tourPaid += pay; tourSaved++;
        fx.push({ k: 'gain', x: Math.max(34, Math.min(e.x, W - 34)), y: e.y - 10, t: 0, life: 1, txt: '+' + pay, col: '#8fe3a5' }); sfx('moneta', 120);
        continue;
      }
      e.dead = true; lives -= d0.loss; sfx('decoro_perso', 200);
      fx.push({ k: 'leak', x: Math.max(34, Math.min(e.x, W - 10)), y: e.y, t: 0, life: 0.5 });
      continue;
    }
    p = posAt(e.d, e.pi);
    if (e.lane) { var p2 = posAt(Math.min(PS[e.pi].total, e.d + 6), e.pi), lx = -(p2.y - p.y), ly = p2.x - p.x, ll = Math.hypot(lx, ly) || 1; p = { x: p.x + lx / ll * e.lane * LANE, y: p.y + ly / ll * e.lane * LANE }; }
    if (p.x - e.x > 0.05) e.face = 1; else if (p.x - e.x < -0.05) e.face = -1;
    e.x = p.x; e.y = p.y;
  }
  if (TOWER_HP) twHits(dt);
  for (i = 0; i < towers.length; i++) {
    t = towers[i];
    t.cd -= dt;
    if (TOWER_HP) { twStep(t, dt); if (t.faint > 0) continue; }
    if (t.sp === undefined) t.sp = spCd(t) * 0.25; else if (t.type !== 'netturbino' && t.sp < spCd(t) && waveActive && !paused) { t.sp = Math.min(spCd(t), t.sp + dt); if (t.sp >= spCd(t) && !spHinted) { spHinted = true; flash('Special move ready! Tap the star above the tower.'); sfx('potenzia', 0); } }
    var s = stats(t), best = null;
    if (t.type === 'vigile' && t.level >= 3) {
      t.alt = (t.alt === undefined ? 3 : t.alt) - dt;
      if (t.alt <= 0) {
        var any = false;
        for (j = 0; j < enemies.length; j++) { e = enemies[j]; if (!e.dead && !e.friend && e.x >= 0 && !e.safe && Math.hypot(e.x - t.x, e.y - t.y) <= s.range) { e.stopT = Math.max(e.stopT, 1); any = true; } }
        if (any) { t.alt = 6; t.fireT = gclock; sfx('vigile_alt', 400); fx.push({ k: 'ring', x: t.x, y: t.y, t: 0, life: 0.5, rad: s.range, color: '#d6403a' }); }
      }
    }
    for (j = 0; j < enemies.length; j++) {
      e = enemies[j];
      if (e.dead || e.friend || e.x < 0 || e.safe) continue;
      if (TOWERS[t.type].ground && e.def.flying) continue;
      if (Math.hypot(e.x - t.x, e.y - t.y) <= s.range + e.r * 0.5 && (!best || (e.d - PS[e.pi].total) > (best.d - PS[best.pi].total))) best = e;
    }
    if (t.type === 'vigile') {
      if (best) { t.angle = Math.atan2(best.y - t.y, best.x - t.x); t.flip = Math.cos(t.angle) < 0 ? -1 : 1; }
      if (best && t.cd <= 0) {
        t.cd = 1 / s.rate; t.fireT = gclock; sfx('vigile_fischio', 160);
        var smv = vigSlow(t.level);
        for (j = 0; j < enemies.length; j++) {
          e = enemies[j];
          if (e.dead || e.friend || e.x < 0 || e.safe || e.def.flying || Math.hypot(e.x - t.x, e.y - t.y) > s.range + e.r * 0.5) continue;
          e.slowMul = e.slowT > 0 ? Math.min(e.slowMul || 1, smv) : smv; e.slowT = 1.3; if (e.kind === 'superboss') e.slowMul = Math.max(e.slowMul, 0.85);
         
        }
        fx.push({ k: 'ring', x: t.x, y: t.y, t: 0, life: 0.45, rad: s.range, color: '#3a5ca8' });
      }
      continue;
    }
    if (s.dmg > 0) {
      var bestDist = 1e9, bm = null;
      for (j = 0; j < monuments.length; j++) {
        m = monuments[j];
        if (!m.marked || m.dead) continue;
        if (!m.prot && !(s.dmg > 0)) continue;
        if (m.trash && !TOWERS[t.type].trash) continue;
        if (m.prot && t.type !== 'netturbino') continue;
        var dd = distToRect(t.x, t.y, m);
        if (dd <= s.range && dd < bestDist) { bestDist = dd; bm = m; }
      }
      if (bm) {
        t.onMon = gclock; t.monT = bm;
        if (bm.prot) {
          best = null; t.angle = Math.atan2(bm.y - t.y, bm.x - t.x); t.flip = Math.cos(t.angle) < 0 ? -1 : 1;
          if (t.type === 'netturbino') sfx('spugna_pulisce', 420);
          if (t.type === 'netturbino' && (t.scrubT === undefined || gclock - t.scrubT >= 0.5)) { t.scrubT = gclock; t.fireT = gclock; sfx('spugna_pulisce', 300); }
          bm.dirt = Math.max(0, (bm.dirt || 0) - 0.1 * (1 + 0.4 * (t.level - 1)) * (t.type === 'netturbino' ? 1.8 : 1) * dt);
        } else best = bm;
      }
    }
    if (best) {
      t.angle = Math.atan2(best.y - t.y, best.x - t.x); t.flip = Math.cos(t.angle) < 0 ? -1 : 1;
      if (t.cd <= 0) {
        t.cd = 1 / s.rate; t.n = (t.n || 0) + 1; t.fireT = gclock;
        if (t.type === 'stornellatore' && !best.isMon) {
          if (STORN_BALL) {
          var big = t.level >= 3 && t.n % 5 === 0, nb = t.level >= 3 ? 4 : t.level === 2 ? 3 : 2, bpts = [{ x: t.x, y: t.y }], bq, bk, bp, bpi, bd, prv = null;
          for (bq = 0; bq < nb; bq++) {
            var got = null;
            for (bk = 0; bk < 40 && !got; bk++) {
              bpi = Math.floor(Math.random() * PS.length); bd = Math.random() * PS[bpi].total; bp = posAt(bd, bpi);
              if (bp.x < 0 || bp.y < 0 || bp.x > W || bp.y > H) continue;
              if (Math.hypot(bp.x - t.x, bp.y - t.y) > s.range * 1.05) continue;
              if (prv && Math.hypot(bp.x - prv.x, bp.y - prv.y) > 120) continue;
              got = { x: bp.x + (Math.random() - 0.5) * 14, y: bp.y + (Math.random() - 0.5) * 14 };
            }
            if (!got) got = prv ? { x: prv.x, y: prv.y } : { x: best.x, y: best.y };
            bpts.push(got); prv = got;
          }
          sfx(big ? 'do_di_petto' : 'stornello_nota', 120);
          balls.push({ pts: bpts, seg: 0, u: 0, dur: 0.46, dmg: s.dmg * 1.8 * (big ? 2 : 1), rad: big ? 54 : 40, big: big, lvl: t.level });
          } else {
          var big = t.level >= 3 && t.n % 5 === 0, ln0 = s.range * 1.15, wd = [22, 28, 34][t.level - 1], dm = s.dmg * (big ? 3 : 1);
          sfx(big ? 'do_di_petto' : 'stornello_nota', 120);
          lineHit(t.x, t.y, t.angle, ln0, wd, dm, 'stornellatore', t.level, big);
          fx.push({ k: 'wave', x: t.x, y: t.y, ang: t.angle, len: ln0, wid: wd, t: 0, life: big ? 0.75 : 0.5, big: big, seed: Math.random() * 9 });
          if (t.level >= 2) echoes.push({ at: gclock + 0.32, x: t.x, y: t.y, ang: t.angle, len: ln0, wid: wd, dmg: dm * 0.6, lvl: t.level });
          }
        } else if (t.type === 'gladiatore' && !best.isMon) {
          sfxFire(t.type, false);
          for (j = 0; j < enemies.length; j++) {
            e = enemies[j];
            if (e.dead || e.friend || e.x < 0 || e.safe || e.def.flying) continue;
            if (Math.hypot(e.x - t.x, e.y - t.y) <= s.range + e.r * 0.5) hit(e, s.dmg, 'gladiatore', t.level);
          }
          fx.push({ k: 'slash', x: t.x, y: t.y, t: 0, life: 0.28, rad: s.range, ang: t.angle });
        } else {
          sfxFire(t.type, best.isMon);
          shots.push({ x: t.x, y: t.y, x0: t.x, y0: t.y, target: best, type: t.type, lvl: t.level, dmg: s.dmg, speed: TOWERS[t.type].speed || 380 });
          if (t.type === 'suppli' && t.level >= 3 && t.n % 3 === 0) shots.push({ x: t.x + 6, y: t.y - 6, x0: t.x, y0: t.y, target: best, type: t.type, lvl: t.level, dmg: s.dmg, speed: TOWERS[t.type].speed });
        }
      }
    }
  }
  for (i = 0; i < echoes.length; i++) if (gclock >= echoes[i].at) {
    var ec = echoes[i]; ec.done = true; lineHit(ec.x, ec.y, ec.ang, ec.len, ec.wid, ec.dmg, 'stornellatore', ec.lvl, false);
    fx.push({ k: 'wave', x: ec.x, y: ec.y, ang: ec.ang, len: ec.len, wid: ec.wid, t: 0, life: 0.4, big: false, echo: true, seed: Math.random() * 9 });
  }
  echoes = echoes.filter(function (q) { return !q.done; });
  for (i = 0; i < balls.length; i++) {
    var bl = balls[i]; bl.u += dt / bl.dur;
    if (bl.u >= 1) {
      var lp = bl.pts[bl.seg + 1];
      for (j = 0; j < enemies.length; j++) {
        e = enemies[j];
        if (e.dead || e.friend || e.x < 0 || e.safe || e.def.flying) continue;
        if (Math.hypot(e.x - lp.x, e.y - lp.y) <= bl.rad + e.r * 0.5) { hit(e, bl.dmg, 'stornellatore', bl.lvl); if (bl.big && !e.dead && e.tier < 3) e.stopT = Math.max(e.stopT, 1); }
      }
      fx.push({ k: 'ring', x: lp.x, y: lp.y, t: 0, life: 0.38, rad: bl.rad, color: '#3a9ad9' }); fx.push({ k: 'pop', x: lp.x, y: lp.y, t: 0, life: 0.25, color: '#ffffff' });
      bl.seg++; bl.u = 0; if (bl.seg >= bl.pts.length - 1) bl.done = true;
    }
  }
  balls = balls.filter(function (q) { return !q.done; });
  for (i = 0; i < shots.length; i++) {
    var sh = shots[i];
    if (sh.target.dead) { sh.done = true; continue; }
    var dx = sh.target.x - sh.x, dy = sh.target.y - sh.y, dist = Math.hypot(dx, dy), step = sh.speed * dt;
    if (dist <= step + sh.target.hitR) {
      var td = TOWERS[sh.type];
      if (sh.target.isMon) sfx('monumento_colpito', 100); else if (sh.type === 'suppli') sfx('suppli_colpo', 70);
      if (td.splash) {
        if (sh.target.isMon) hit(sh.target, sh.dmg, sh.type, sh.lvl);
        for (j = 0; j < enemies.length; j++) {
          e = enemies[j];
          if (!e.dead && Math.hypot(e.x - sh.target.x, e.y - sh.target.y) <= td.splash) hit(e, sh.dmg, sh.type, sh.lvl);
        }
        fx.push({ k: 'ring', x: sh.target.x, y: sh.target.y, t: 0, life: 0.35, rad: td.splash, color: td.color });
      } else {
        hit(sh.target, sh.dmg, sh.type, sh.lvl);
        if (SUPPLI_PIZZA && sh.type === 'suppli' && !sh.target.isMon) {
          var sa0 = Math.atan2(sh.target.y - sh.y0, sh.target.x - sh.x0), sk, sn = sh.lvl >= 3 ? 3 : 2, drops = [];
          for (sk = 0; sk < sn; sk++) {
            var sd = 24 + Math.random() * 46, so = (Math.random() - 0.5) * 1.5, slx = sh.target.x + Math.cos(sa0 + so) * sd, sly = sh.target.y + Math.sin(sa0 + so) * sd;
            drops.push({ x: slx, y: sly, h: 12 + Math.random() * 16 });
            for (j = 0; j < enemies.length; j++) { e = enemies[j]; if (!e.dead && !e.friend && e !== sh.target && e.x >= 0 && Math.hypot(e.x - slx, e.y - sly) <= 20 + e.r * 0.5) hit(e, sh.dmg * (sh.lvl >= 3 ? 0.6 : 0.5), 'suppli', sh.lvl); }
          }
          fx.push({ k: 'sauce', x: sh.target.x, y: sh.target.y, t: 0, life: 0.5, drops: drops });
        }
        if (td.slow && !sh.target.isMon && !sh.target.def.flying) { var sm = SLOWMUL[(sh.lvl || 1) - 1]; sh.target.slowMul = sh.target.slowT > 0 ? Math.min(sh.target.slowMul || 1, sm) : sm; sh.target.slowT = 1.5; }
        fx.push({ k: 'pop', x: sh.target.x, y: sh.target.y, t: 0, life: 0.2, color: td.color });
      }
      sh.done = true;
    } else { sh.x += dx / dist * step; sh.y += dy / dist * step; }
  }
  for (i = 0; i < later.length; i++) if (gclock >= later[i].at) { later[i].done = true; later[i].fn(); }
  later = later.filter(function (q) { return !q.done; });
  for (i = 0; i < spfx.length; i++) spfx[i].t += dt;
  spfx = spfx.filter(function (q) { return q.t < q.life; });
  for (i = 0; i < fx.length; i++) fx[i].t += dt;
  enemies = enemies.filter(function (e) { return !e.dead; });
  shots = shots.filter(function (s) { return !s.done; });
  fx = fx.filter(function (f) { return f.t < f.life; });
  monuments = monuments.filter(function (m) { return !m.dead; });
  monuments.forEach(function (m) {
    if (m.prot) {
      if ((m.dirt || 0) >= 1) {
        if (m.alarm == null) { m.alarm = ALARM; m.beep = 0; }
        else if (m.lost < 2) {
          m.alarm -= dt; var sec = Math.ceil(m.alarm);
          if (sec <= 5 && sec > 0 && sec !== m.beep) { m.beep = sec; sfx('allarme', 150); }
          if (m.alarm <= 0) {
            lives -= 1; m.lost++; m.alarm = ALARM; m.beep = 0; sfx('decoro_perso', 200); lastHud = '';
            flash(m.name + ' neglected: -1 Decorum.'); fx.push({ k: 'ring', x: m.x, y: m.y, t: 0, life: 0.7, rad: 46, color: '#e0302f' });
          }
        }
      } else { m.alarm = null; m.beep = 0; }
    }
    if (m.prot && m.marked && (m.dirt || 0) <= 0) {
      m.marked = false; m.dirt = 0; m.tagged = false; sfx('potenzia', 200); flash(m.name + ' is clean again!'); lastHud = '';
      fx.push({ k: 'ring', x: m.x, y: m.y, t: 0, life: 0.6, rad: 40, color: '#3b9ad9' });
    } else if (m.prot && (m.dirt || 0) <= 0) m.tagged = false;
  });

  if (lives <= 0) { lives = 0; endGame(false); return; }
  var hostiles = 0; for (i = 0; i < enemies.length; i++) if (!enemies[i].friend && !enemies[i].dead) hostiles++;
  if (waveActive && !spawnQueue.length && (wave >= MAXW ? !enemies.length : !hostiles)) {
    waveActive = false;
    if (TOWER_HP) towers.forEach(function (t2) { if (t2.hp !== undefined && !(t2.faint > 0)) t2.hp = Math.min(t2.maxHp, t2.hp + t2.maxHp * 0.25); });
    if (wave >= MAXW) { endGame(true); return; }
    nextWaveT = enemies.length ? 2 : 6;
    var wm = 'Wave ' + wave + ' repelled. ' + tourSaved + '/' + tourTotal + ' tourists arrived: +' + tourPaid + ' coins' + (tourLost ? ' (' + tourLost + ' lost)' : '');
    if (tourTotal && !tourLost) { var bn = Math.round(tourPaid * 0.18); money += bn; wm += ', +' + bn + ' escort bonus'; }
    flash(wm + '.'); sfx('ondata_finita', 500);
  }
}
/* Shared with the menu page: localStorage 'cd-menu' = { credits, up, fund:{f100,f250}, ... } */
function menuRead() { var d = { credits: 150, up: {}, snd: true, mus: true, vib: true }; try { var m = JSON.parse(localStorage.getItem('cd-menu') || 'null'); if (m && typeof m === 'object') d = Object.assign(d, m); } catch (e) {} if (!d.fund || typeof d.fund !== 'object') d.fund = {}; return d; }
function menuWrite(d) { try { localStorage.setItem('cd-menu', JSON.stringify(d)); } catch (e) {} }
var FUND_CAP = 250;  /* a purchased starting bonus never exceeds this */
function fundBest() { var f = menuRead().fund; return (f.f250 | 0) > 0 ? ['f250', 250, f.f250 | 0] : (f.f100 | 0) > 0 ? ['f100', 100, f.f100 | 0] : null; }
function endGame(win) {
  over = true; overlay.hidden = false; sfx(win ? 'vittoria' : 'sconfitta', 1000); if (tut.on) tutEnd(true);
  ovTitle.textContent = win ? stage.name + ' defended!' : CARD_NAME + ' has fallen';
  ovStars.hidden = !win; ovStars.innerHTML = '';
  if (win) {
    var sf = lives / R.lives, sn = sf >= 0.9 ? 3 : sf >= 0.5 ? 2 : 1, sr = document.createElement('div'), sc2 = document.createElement('div'), si;
    sr.className = 'row'; for (si = 1; si <= 3; si++) { var se = document.createElement('span'); se.className = 'st' + (si <= sn ? ' on' : ''); se.textContent = '\u2605'; sr.appendChild(se); }
    sc2.className = 'cap'; sc2.textContent = 'Decorum kept: ' + lives + ' of ' + R.lives;
    ovStars.appendChild(sr); ovStars.appendChild(sc2);
  }
  if (win) { try {
    var wins = JSON.parse(localStorage.getItem('pfi-wins') || '{}'), fr = lives / R.lives, stv = fr >= 0.9 ? 3 : fr >= 0.5 ? 2 : 1;
    var prevSt = wins[CITY_NO + '-' + stageIdx] | 0, gain = stv > prevSt ? 25 * (stv - prevSt) : 5 * stv;
    if (!wins[CITY_NO + '-' + stageIdx] || wins[CITY_NO + '-' + stageIdx] < stv) wins[CITY_NO + '-' + stageIdx] = stv;
    var md = menuRead(); md.credits = (md.credits | 0) + gain; menuWrite(md);
    var cl = document.createElement('div'); cl.className = 'cap'; cl.textContent = 'Stamps earned: +' + gain; ovStars.appendChild(cl);
    localStorage.setItem('pfi-wins', JSON.stringify(wins));
    var cr = JSON.parse(localStorage.getItem('pfi-carry') || '{}') || {}; cr[CITY_NO + '-' + stageIdx] = { money: money, lives: lives }; localStorage.setItem('pfi-carry', JSON.stringify(cr)); } catch (e) {} }
  if (win) { cardRecordUsed(); if (stageIdx === STAGES.length - 1) setTimeout(showCard, 900); }
  nextStage = win && stageIdx < STAGES.length - 1 && stageOpen(stageIdx + 1);
  ovBtn.textContent = nextStage ? 'Next stage' : 'Play again';
  var ovFund = $('ovFund'), ovFH = $('ovFundHint'), fb = !win ? fundBest() : null;
  ovFund.hidden = !fb; ovFH.hidden = win || !!fb;
  if (fb) ovFund.textContent = 'Retry with Salvadanaio +' + fb[1] + ' (' + fb[2] + ' left)';
  else ovFH.textContent = 'Need a hand? Salvadanaio gives extra coins at the start. Find it in the Store.';
  ovText.textContent = win ? 'You repelled all ' + MAXW + ' waves.' + (nextStage ? ' The next stage awaits.' : (stageIdx < STAGES.length - 1 ? ' Clear stages 1 and 2 to unlock the next ones.' : ' ' + CARD_NAME + ' is saved!')) : 'You reached wave ' + wave + '. Try again with a different tower layout.';
}

function cardTr(s) { try { return window.PFI_LANG ? window.PFI_LANG.tr(s) : s; } catch (e) { return s; } }
function cardRnd(i) { var v = Math.sin(i * 12.9898) * 43758.5453; return v - Math.floor(v); }
function cardWave(g, x, y, k, dir, ph) {
  var a = Math.sin(ph) * 0.35;
  g.save(); g.translate(x, y); g.scale(dir, 1); g.rotate(a);
  g.fillStyle = '#f2c9a0'; g.strokeStyle = '#3b2d1d'; g.lineWidth = 2.4; g.lineCap = 'round'; g.lineJoin = 'round';
  g.beginPath(); g.ellipse(0, 0, 8 * k, 9 * k, 0, 0, TAU); g.fill(); g.stroke();
  for (var f = 0; f < 4; f++) { g.beginPath(); g.moveTo((-6 + f * 4) * k, -6 * k); g.lineTo((-8 + f * 5) * k, -15 * k); g.lineWidth = 4 * k; g.strokeStyle = '#3b2d1d'; g.stroke(); g.lineWidth = 2 * k; g.strokeStyle = '#f2c9a0'; g.stroke(); }
  g.restore();
  g.strokeStyle = '#3b2d1d'; g.lineWidth = 2.4; g.beginPath(); g.arc(x + dir * 16 * k, y - 4 * k, 9 * k, -1, 1); g.stroke();
  g.beginPath(); g.arc(x + dir * 16 * k, y - 4 * k, 15 * k, -0.8, 0.8); g.stroke();
}
function cardBubble(g, x, y, txt) {
  g.font = '400 30px Bangers, Impact, sans-serif'; var w = g.measureText(txt).width + 26;
  g.fillStyle = '#fff'; g.strokeStyle = '#3b2d1d'; g.lineWidth = 3.4; g.lineJoin = 'round';
  g.beginPath(); g.ellipse(x, y, w / 2, 24, 0, 0, TAU); g.fill(); g.stroke();
  g.beginPath(); g.moveTo(x - 8, y + 20); g.lineTo(x - 18, y + 38); g.lineTo(x + 6, y + 22); g.fill(); g.stroke();
  g.fillStyle = '#fff'; g.beginPath(); g.ellipse(x, y, w / 2 - 2, 22, 0, 0, TAU); g.fill();
  g.fillStyle = '#d6403a'; g.textAlign = 'center'; g.fillText(txt, x, y + 10);
}
function cardCloud(g, x, y, s, col) { g.fillStyle = col || 'rgba(255,255,255,0.92)'; [[0, 0, 34], [32, -10, 40], [70, 0, 34], [34, 10, 36]].forEach(function (c) { g.beginPath(); g.arc(x + c[0] * s, y + c[1] * s, c[2] * s, 0, TAU); g.fill(); }); }
function cardPine(g, x, y, s) {
  g.fillStyle = '#6a4a2f'; g.strokeStyle = '#2a2019'; g.lineWidth = 4;
  g.beginPath(); g.moveTo(x - 7 * s, y); g.quadraticCurveTo(x - 4 * s, y - 70 * s, x - 14 * s, y - 120 * s); g.lineTo(x + 8 * s, y - 120 * s); g.quadraticCurveTo(x + 6 * s, y - 70 * s, x + 8 * s, y); g.closePath(); g.fill(); g.stroke();
  [[0, -135, 70, 26, '#3f8a4e'], [-34, -122, 46, 18, '#34763f'], [36, -124, 46, 18, '#34763f'], [0, -150, 48, 18, '#4a9a58']].forEach(function (c) { FE(g, x + c[0] * s, y + c[1] * s, c[2] * s, c[3] * s, c[4], 4); });
}
function cardPalm(g, x, y, s) {
  g.strokeStyle = '#2a2019'; g.lineWidth = 16 * s; g.lineCap = 'round'; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 14 * s, y - 80 * s, x + 4 * s, y - 150 * s); g.stroke();
  g.strokeStyle = '#a07848'; g.lineWidth = 10 * s; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 14 * s, y - 80 * s, x + 4 * s, y - 150 * s); g.stroke();
  for (var i = 0; i < 7; i++) { var a = -Math.PI + i * (Math.PI / 6) + 0.1; g.strokeStyle = '#2a2019'; g.lineWidth = 12 * s; g.beginPath(); g.moveTo(x + 4 * s, y - 150 * s); g.quadraticCurveTo(x + 4 * s + Math.cos(a) * 40 * s, y - 150 * s + Math.sin(a) * 30 * s - 10 * s, x + 4 * s + Math.cos(a) * 70 * s, y - 150 * s + Math.sin(a) * 20 * s + 30 * s); g.stroke(); g.strokeStyle = '#4aa35a'; g.lineWidth = 7 * s; g.stroke(); }
}
function cardColosseo(g, cx, by) {
  var X0 = cx - 330, X1 = cx + 330, N = 16, aw = (X1 - X0) / N, t, i, y;
  g.fillStyle = 'rgba(0,0,0,0.18)'; g.beginPath(); g.ellipse(cx, by + 6, 350, 16, 0, 0, TAU); g.fill();
  /* body: tall left part, broken lower right part */
  var pts = [[X0, by], [X0, by - 270], [X0 + 430, by - 270], [X0 + 470, by - 240], [X0 + 500, by - 262], [X0 + 530, by - 205], [X0 + 580, by - 190], [X0 + 620, by - 150], [X1, by - 165], [X1, by]];
  FP(g, pts, '#ead8a6', 5);
  for (t = 0; t < 3; t++) {
    var ty = by - 90 * (t + 1), n = 0;
    for (i = 0; i < N; i++) {
      var ax = X0 + i * aw + aw * 0.5, ytop = ty + 12, ok = true;
      if (t === 2 && i > 9) ok = false; if (t === 1 && i > 13) ok = false;
      if (!ok) continue;
      g.fillStyle = '#6a4a2f'; g.beginPath(); g.moveTo(ax - aw * 0.3, ty + 90 - 6); g.lineTo(ax - aw * 0.3, ytop + aw * 0.3); g.arc(ax, ytop + aw * 0.3, aw * 0.3, Math.PI, 0); g.lineTo(ax + aw * 0.3, ty + 90 - 6); g.closePath(); g.fill();
      g.fillStyle = '#3a2a1c'; g.beginPath(); g.moveTo(ax - aw * 0.22, ty + 84); g.lineTo(ax - aw * 0.22, ytop + aw * 0.35); g.arc(ax, ytop + aw * 0.35, aw * 0.22, Math.PI, 0); g.lineTo(ax + aw * 0.22, ty + 84); g.closePath(); g.fill();
    }
    g.fillStyle = 'rgba(140,100,50,0.35)'; g.fillRect(X0, ty - 2, t === 2 ? 430 : X1 - X0, 5);
  }
  /* attic with small windows */
  FR(g, X0, by - 305, 430, 36, '#e2cd96', 5); for (i = 0; i < 14; i++) FR(g, X0 + 18 + i * 30, by - 296, 14, 18, '#4a3622', 0);
  /* curve shading */
  var gr = g.createLinearGradient(X0, 0, X1, 0); gr.addColorStop(0, 'rgba(255,255,255,0.10)'); gr.addColorStop(0.6, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(70,40,10,0.30)');
  g.fillStyle = gr; g.beginPath(); pts.forEach(function (p, k) { k ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]); }); g.closePath(); g.fill();
  g.strokeStyle = '#2a2019'; g.lineWidth = 5; g.lineJoin = 'round'; g.beginPath(); pts.forEach(function (p, k) { k ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]); }); g.closePath(); g.stroke();
}
function cardVesuvio(g, cx, by, T) {
  T = T == null ? 1.3 : T;
  var smoke = [];
  for (var sj = 0; sj < 4; sj++) { var ph = (T * 0.22 + sj / 4) % 1; smoke.push([ph * 70 + sj, -300 - ph * 210, 22 + ph * 40, 1 - ph * 0.85]); }
  /* mountain */
  var pts = [[30, by], [150, by - 90], [250, by - 215], [300, by - 250], [350, by - 232], [395, by - 262], [430, by - 305], [470, by - 292], [520, by - 318], [575, by - 268], [650, by - 150], [770, by]];
  var px = pts.map(function (p) { return [p[0] + (cx - 400), p[1]]; });
  FP(g, px, '#8a6a4f', 5);
  g.fillStyle = '#6f533c'; g.beginPath(); g.moveTo(cx + 120, by - 305); g.lineTo(cx + 250, by - 150); g.lineTo(cx + 370, by); g.lineTo(cx + 190, by); g.closePath(); g.fill();
  g.fillStyle = '#5a4331'; g.beginPath(); g.moveTo(cx + 40, by - 232); g.lineTo(cx + 20, by - 80); g.lineTo(cx - 40, by); g.lineTo(cx - 100, by); g.closePath(); g.fill();
  g.fillStyle = '#5a9a55'; g.beginPath(); g.moveTo(cx - 370, by); g.lineTo(cx - 250, by - 90); g.lineTo(cx - 120, by - 70); g.lineTo(cx + 60, by - 40); g.lineTo(cx + 180, by - 60); g.lineTo(cx + 370, by); g.closePath(); g.fill();
  g.fillStyle = '#437f45'; g.beginPath(); g.moveTo(cx - 370, by); g.lineTo(cx - 300, by - 50); g.lineTo(cx - 180, by - 40); g.lineTo(cx - 110, by); g.closePath(); g.fill();
  g.strokeStyle = '#2a2019'; g.lineWidth = 5; g.lineJoin = 'round'; g.beginPath(); px.forEach(function (p, k) { k ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]); }); g.stroke();
  smoke.forEach(function (s0, i) { g.globalAlpha = Math.max(0, s0[3]); g.fillStyle = i % 2 ? '#eee9e4' : '#d9d3cd'; g.strokeStyle = '#3b2d1d'; g.lineWidth = 4; g.beginPath(); g.arc(cx + 125 + s0[0], by + s0[1], s0[2], 0, TAU); g.fill(); g.stroke(); g.globalAlpha = 1; });
  var pu = 1 + Math.sin(T * 5) * 0.12; FE(g, cx + 120, by - 300, 32 * pu, 10 * pu, '#e8602c', 4); FE(g, cx + 120, by - 301, 18 * pu, 5 * pu, '#ffb347', 0);
  g.strokeStyle = '#e8602c'; g.lineWidth = 7; g.lineCap = 'round'; g.beginPath(); g.moveTo(cx + 135, by - 295); g.quadraticCurveTo(cx + 160, by - 220, cx + 130, by - 150); g.stroke();
  g.strokeStyle = '#ffb347'; g.lineWidth = 3; g.beginPath(); g.moveTo(cx + 135, by - 295); g.quadraticCurveTo(cx + 160, by - 220, cx + 130, by - 150); g.stroke();
}
function cardColosseo2(g, cx, by) {
  var X0 = cx - 340, XB = X0 + 350, X1 = cx + 340, i, t, aw;
  function arch(x, y, w, h, col) { g.fillStyle = col; g.beginPath(); g.moveTo(x - w / 2, y + h); g.lineTo(x - w / 2, y + w / 2); g.arc(x, y + w / 2, w / 2, Math.PI, 0); g.lineTo(x + w / 2, y + h); g.closePath(); g.fill(); }
  g.fillStyle = 'rgba(0,0,0,0.18)'; g.beginPath(); g.ellipse(cx, by + 8, 360, 16, 0, 0, TAU); g.fill();
  /* inner brick wall (right), lower and ruined */
  var brick = [[XB - 10, by - 205], [XB + 70, by - 215], [XB + 200, by - 205], [X1 - 70, by - 160], [X1, by - 115], [X1, by], [XB - 10, by]];
  FP(g, brick, '#b8704f', 5);
  for (i = 0; i < 9; i++) { FR(g, XB + 30 + i * 32, by - 190 + Math.max(0, (i - 5) * 11), 11, 19, '#4a2c1e', 0); }
  for (i = 0; i < 8; i++) { FR(g, XB + 22 + i * 36, by - 140 + Math.max(0, (i - 5) * 10), 14, 22, '#4a2c1e', 0); }
  /* lower travertine tier of the right part */
  FR(g, XB - 10, by - 100, X1 - XB + 10, 100, '#e3cf9c', 5);
  for (i = 0; i < 10; i++) { var ax = XB + 18 + i * 31; arch(ax, by - 86, 22, 82, '#5a3d27'); FR(g, ax + 13, by - 95, 5, 95, 'rgba(255,255,255,0.35)', 0); }
  /* tall outer wall (left) in perspective: arches get narrower towards the left edge */
  var outer = [[X0, by], [X0, by - 255], [X0 + 36, by - 308], [X0 + 190, by - 322], [X0 + 300, by - 312], [XB - 40, by - 255], [XB + 4, by - 205], [XB + 4, by]];
  FP(g, outer, '#e6d2a0', 5);
  var N = 11;
  for (t = 0; t < 3; t++) {
    var ty = by - 84 * (t + 1) + 6;
    for (i = 0; i < N; i++) {
      var u0 = i / N, u1 = (i + 1) / N, xa = X0 + (XB - X0) * (1 - Math.cos(u0 * Math.PI / 2)), xb = X0 + (XB - X0) * (1 - Math.cos(u1 * Math.PI / 2)), xm = (xa + xb) / 2, wd = (xb - xa) * 0.58;
      if (t === 2 && xm > XB - 60) continue;
      arch(xm, ty + 6, wd, 72, '#6a4a2f'); arch(xm, ty + 14, wd * 0.62, 64, '#3a281a');
      FR(g, xb - 3, ty + 4, 4, 76, 'rgba(255,248,220,0.45)', 0);
    }
    g.fillStyle = 'rgba(150,110,60,0.45)'; g.fillRect(X0, ty + 78, XB - X0, 5);
  }
  FR(g, X0 + 8, by - 328 + 14, 270, 6, '#cdb581', 0);
  for (i = 0; i < 9; i++) FR(g, X0 + 22 + i * 28 + i * i * 0.6, by - 312 + 8 + Math.abs(i - 4) * 0.5 * 0, 11, 20, '#4a3622', 0);
  var gr = g.createLinearGradient(X0, 0, XB, 0); gr.addColorStop(0, 'rgba(60,40,10,0.22)'); gr.addColorStop(0.35, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(255,230,160,0.12)');
  g.fillStyle = gr; g.beginPath(); outer.forEach(function (p, k) { k ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]); }); g.closePath(); g.fill();
  g.strokeStyle = '#2a2019'; g.lineWidth = 5; g.lineJoin = 'round'; g.beginPath(); outer.forEach(function (p, k) { k ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]); }); g.closePath(); g.stroke();
}
function cardColumn(g, x, y0, y1, w) {
  var gr = g.createLinearGradient(x, 0, x + w, 0); gr.addColorStop(0, '#d6c9ae'); gr.addColorStop(0.55, '#b6a688'); gr.addColorStop(1, '#85775f');
  g.fillStyle = gr; g.strokeStyle = '#2a2019'; g.lineWidth = 4; g.fillRect(x, y0, w, y1 - y0); g.strokeRect(x, y0, w, y1 - y0);
  g.strokeStyle = 'rgba(70,55,35,0.35)'; g.lineWidth = 2; for (var i = 1; i < 5; i++) { g.beginPath(); g.moveTo(x + w * i / 5, y0); g.lineTo(x + w * i / 5, y1); g.stroke(); }
  FR(g, x - 8, y1 - 16, w + 16, 16, '#cdbf9f', 3); FR(g, x - 8, y0 - 14, w + 16, 16, '#d9ccb0', 3);
}
function cardPlebiscito(g, cx, by, T) {
  var i, u, x;
  g.fillStyle = 'rgba(0,0,0,0.16)'; g.beginPath(); g.ellipse(cx, by + 10, 370, 14, 0, 0, TAU); g.fill();
  /* yellow buildings behind the right wing */
  for (i = 0; i < 4; i++) { var bx = cx + 150 + i * 58; FR(g, bx, by - 175 + (i % 2) * 10, 58, 90, i % 2 ? '#efc84f' : '#e3b23c', 3.5); for (var wy = 0; wy < 3; wy++) for (var wx = 0; wx < 2; wx++) FR(g, bx + 9 + wx * 26, by - 160 + (i % 2) * 10 + wy * 26, 12, 16, '#6a4a2a', 0); FP(g, [[bx - 3, by - 175 + (i % 2) * 10], [bx + 61, by - 175 + (i % 2) * 10], [bx + 54, by - 188 + (i % 2) * 10], [bx + 4, by - 188 + (i % 2) * 10]], '#c9603a', 3); }
  /* the church: drum, domes, portico */
  FR(g, cx - 62, by - 205, 124, 90, '#e9e0c6', 4);
  g.fillStyle = '#9db4a4'; g.strokeStyle = '#2a2019'; g.lineWidth = 4; g.beginPath(); g.ellipse(cx, by - 205, 70, 62, 0, Math.PI, 0); g.closePath(); g.fill(); g.stroke();
  g.strokeStyle = 'rgba(40,70,60,0.5)'; g.lineWidth = 2.5; for (i = -3; i <= 3; i++) { g.beginPath(); g.moveTo(cx + i * 20, by - 205); g.quadraticCurveTo(cx + i * 14, by - 255, cx + i * 3, by - 266); g.stroke(); }
  FR(g, cx - 7, by - 280, 14, 16, '#e9e0c6', 3); g.strokeStyle = '#2a2019'; g.lineWidth = 4; g.beginPath(); g.moveTo(cx, by - 282); g.lineTo(cx, by - 304); g.moveTo(cx - 6, by - 295); g.lineTo(cx + 6, by - 295); g.stroke();
  [-1, 1].forEach(function (sd) { var sx = cx + sd * 108; FR(g, sx - 26, by - 160, 52, 46, '#e9e0c6', 3.5); g.fillStyle = '#9db4a4'; g.strokeStyle = '#2a2019'; g.lineWidth = 3.5; g.beginPath(); g.ellipse(sx, by - 160, 26, 26, 0, Math.PI, 0); g.closePath(); g.fill(); g.stroke(); });
  FR(g, cx - 82, by - 122, 164, 122, '#f2ead2', 5);
  FP(g, [[cx - 92, by - 122], [cx + 92, by - 122], [cx, by - 176]], '#f6efda', 5); FP(g, [[cx - 62, by - 126], [cx + 62, by - 126], [cx, by - 164]], '#e3d8b8', 2.5);
  for (i = 0; i < 6; i++) { FR(g, cx - 74 + i * 29, by - 116, 13, 116, '#fffaf0', 3); }
  FR(g, cx - 14, by - 80, 28, 80, '#5a4630', 2);
  /* curved colonnades: columns rise and descend towards the viewer */
  [-1, 1].forEach(function (sd) {
    for (i = 0; i < 17; i++) {
      u = (i + 1) / 17; x = cx + sd * (95 + u * 265); var hh = 96 + 40 * u * u, yb = by + 20 * u * u;
      FR(g, x - 6, yb - hh, 12, hh, i % 2 ? '#f3ead0' : '#e9dcbc', 2.5);
    }
    FR(g, cx + sd * 95 + (sd < 0 ? -265 : 0), by - 100 - 4, 265, 10, '#efe3c3', 3);
  });
}
function cardBird(g, x, y, sz, ph, col) {
  var f = Math.sin(ph) * 0.65; g.strokeStyle = col; g.lineWidth = Math.max(3, sz * 0.22); g.lineCap = 'round';
  g.beginPath(); g.moveTo(x - sz, y - sz * 0.15 - sz * 0.6 * f); g.quadraticCurveTo(x - sz * 0.45, y - sz * 0.55 * (0.4 + f), x, y); g.quadraticCurveTo(x + sz * 0.45, y - sz * 0.55 * (0.4 + f), x + sz, y - sz * 0.15 - sz * 0.6 * f); g.stroke();
}
function cardSky(g, P, city, LD, T) {
  var x = P.x, y = P.y, w = P.w, i, span = w + 240, col = city === 'roma' ? '#2f3a4a' : '#2a1d33';
  /* small drifting clouds */
  var cc = city === 'roma' ? 'rgba(255,255,255,0.9)' : 'rgba(255,170,140,0.8)';
  [[0.1, 0.30, 0.34, 9], [0.55, 0.50, 0.28, 6], [0.85, 0.24, 0.4, 12]].forEach(function (c, k) {
    var cxp = x - 120 + ((c[0] * span + T * c[3]) % span), cyp = y + (LD ? 60 + c[1] * 260 : 230 + c[1] * 420);
    cardCloud(g, cxp, cyp, c[2], cc);
  });
  /* birds crossing the sky */
  var by0 = y + (LD ? 150 : 330), spread = LD ? 90 : 120;
  for (i = 0; i < 7; i++) {
    var sp = 46 + (i % 3) * 7, bx = x - 100 + ((i * 70 + T * sp + 40) % span), byy = by0 + (i % 4) * 22 + Math.sin(T * 0.9 + i) * 8 - (i > 4 ? 60 : 0) + (i * 37) % spread * 0.4;
    cardBird(g, bx, byy, 22 - (i % 3) * 3, T * 8 + i * 1.7, col);
  }
  cardBird(g, x - 150 + ((T * 30 + 380) % span), y + (LD ? 110 : 280), 26, T * 7 + 2, col);
}
function cardBackdrop(g, P, city, LD, T) {
  T = T == null ? 1.3 : T; var TR = T; T = 1.3; /* only clouds, birds and the Vesuvio smoke move */
  var x = P.x, y = P.y, w = P.w, h = P.h, hz = y + (LD ? 360 : 600), i, mcx = x + w * (LD ? 0.68 : 0.5), msc = LD ? (city === 'roma' ? 0.82 : 0.8) : 1, sy = LD ? -140 : 0;
  var sk = g.createLinearGradient(0, y, 0, hz);
  if (city === 'roma') { sk.addColorStop(0, '#74c4ee'); sk.addColorStop(1, '#fdeec4'); } else { sk.addColorStop(0, '#36408f'); sk.addColorStop(0.45, '#c8627a'); sk.addColorStop(0.8, '#ff9a62'); sk.addColorStop(1, '#ffd58f'); }
  g.fillStyle = sk; g.fillRect(x, y, w, hz - y);
  if (city === 'roma') {
  g.fillStyle = 'rgba(255,240,170,0.9)'; g.beginPath(); g.arc(x + 120, y + 330 + sy, 52, 0, TAU); g.fill();
  g.strokeStyle = 'rgba(255,240,170,0.45)'; g.lineWidth = 8; for (i = 0; i < 12; i++) { var a = i * TAU / 12 + T * 0.25; g.beginPath(); g.moveTo(x + 120 + Math.cos(a) * 68, y + 330 + sy + Math.sin(a) * 68); g.lineTo(x + 120 + Math.cos(a) * 92, y + 330 + sy + Math.sin(a) * 92); g.stroke(); }
  }
  var cc0 = city === 'roma' ? null : 'rgba(255,150,120,0.85)';
  cardCloud(g, x + (LD ? 640 : 470) + Math.sin(TR * 0.35) * 26, y + 300 + sy, 1.0, cc0); cardCloud(g, x + 60 + Math.sin(TR * 0.3 + 2) * 22, y + 190 + (LD ? -60 : 0), 0.8, cc0); cardCloud(g, x + (LD ? 1000 : 580) + Math.sin(TR * 0.4 + 4) * 20, y + 440 + sy, 0.7, cc0);
  if (city === 'roma') {
    var gr = g.createLinearGradient(0, hz - 20, 0, h + y); gr.addColorStop(0, '#d4c4a2'); gr.addColorStop(1, '#b8a684');
    g.fillStyle = '#7fb85a'; g.fillRect(x, hz - 24, w, 34);
    g.fillStyle = gr; g.fillRect(x, hz, w, y + h - hz);
    g.save(); g.translate(mcx, hz + 8); g.scale(msc, msc); g.translate(-mcx, -(hz + 8)); cardColosseo2(g, mcx, hz + 8); g.restore();
    cardPine(g, x + 52, hz + 40, 1.5); cardPine(g, x + w - 52, hz + 30, 1.35);
  } else {
    /* faint Vesuvio far away on the horizon, behind the colonnade */
    g.save(); g.globalAlpha = 0.62; g.translate(mcx - 235 * msc, hz - 62); g.scale(0.4 * msc, 0.4 * msc); cardVesuvio(g, 0, 0, TR); g.restore();
    g.save(); g.translate(mcx, hz + 6); g.scale(msc, msc); g.translate(-mcx, -(hz + 6)); cardPlebiscito(g, mcx, hz + 6, T); g.restore();
    var gr2 = g.createLinearGradient(0, hz - 20, 0, h + y); gr2.addColorStop(0, '#b9b0a4'); gr2.addColorStop(1, '#988f84');
    g.fillStyle = gr2; g.fillRect(x, hz + 6, w, y + h - hz - 6);
    g.strokeStyle = 'rgba(70,62,52,0.25)'; g.lineWidth = 3; for (i = 1; i < 12; i++) { var ry2 = hz + 6 + i * i * 3.2 + i * 6; g.beginPath(); g.moveTo(x, ry2); g.lineTo(x + w, ry2); g.stroke(); }
    g.strokeStyle = 'rgba(250,236,196,0.9)'; g.lineWidth = 9; g.beginPath(); g.ellipse(mcx, hz + 150, w * 0.62, 70, 0, Math.PI * 1.02, Math.PI * 1.98); g.stroke(); g.lineWidth = 6; g.beginPath(); g.ellipse(mcx, hz + 210, w * 0.8, 96, 0, Math.PI * 1.04, Math.PI * 1.96); g.stroke();
    cardColumn(g, x - 6, y + (LD ? 120 : 330), hz + 60, 64); cardColumn(g, x + 90, y + (LD ? 190 : 400), hz + 40, 44);
  }
  cardSky(g, P, city, LD, TR);
  if (city === 'roma') { g.strokeStyle = 'rgba(120,100,70,0.35)'; g.lineWidth = 3; for (i = 1; i < 12; i++) { var ry = hz + i * i * 3.2 + i * 6; g.beginPath(); g.moveTo(x, ry); g.lineTo(x + w, ry); g.stroke(); for (var cc = 0; cc < 14; cc++) { g.beginPath(); g.moveTo(x + cc * 60 + (i % 2) * 30, ry); g.lineTo(x + cc * 60 + (i % 2) * 30 - 10, ry + 10 + i * 3); g.stroke(); } } }
}
function cardStamp(g, x, y) {
  g.save(); g.translate(x, y); g.rotate(0.07);
  g.fillStyle = '#fff'; g.shadowColor = 'rgba(0,0,0,0.3)'; g.shadowBlur = 6; g.fillRect(-46, -56, 92, 112); g.shadowBlur = 0;
  g.fillStyle = '#e8e2d2'; for (var i = 0; i < 12; i++) { g.beginPath(); g.arc(-46 + i * 8.4, -56, 3.2, 0, TAU); g.arc(-46 + i * 8.4, 56, 3.2, 0, TAU); g.fill(); }
  for (i = 0; i < 14; i++) { g.beginPath(); g.arc(-46, -56 + i * 8.4, 3.2, 0, TAU); g.arc(46, -56 + i * 8.4, 3.2, 0, TAU); g.fill(); }
  g.fillStyle = CARD_CITY === 'roma' ? '#d6403a' : '#2d86b8'; g.fillRect(-36, -46, 72, 92);
  g.fillStyle = '#fff'; g.font = '400 18px Bangers, Impact, sans-serif'; g.textAlign = 'center'; g.fillText('ITALIA', 0, -22);
  g.beginPath(); g.moveTo(-22, 22); g.lineTo(-4, -4); g.lineTo(6, 10); g.lineTo(14, 0); g.lineTo(26, 22); g.closePath(); g.fill();
  g.font = '400 24px Bangers, Impact, sans-serif'; g.fillText('1,00', 0, 40);
  g.restore();
}
function cardPostmark(g, x, y, txt) {
  g.save(); g.translate(x, y); g.rotate(-0.12); g.strokeStyle = 'rgba(40,40,70,0.65)'; g.fillStyle = 'rgba(40,40,70,0.7)'; g.lineWidth = 3.5;
  g.beginPath(); g.arc(0, 0, 52, 0, TAU); g.stroke(); g.beginPath(); g.arc(0, 0, 40, 0, TAU); g.stroke();
  g.font = '400 17px Bangers, Impact, sans-serif'; g.textAlign = 'center'; g.fillText(CARD_NAME.toUpperCase(), 0, -4); g.font = '400 13px Bangers, Impact, sans-serif'; g.fillText(txt, 0, 14);
  for (var i = 0; i < 5; i++) { g.beginPath(); g.moveTo(-100 + 0, -14 + i * 7); g.bezierCurveTo(-85, -20 + i * 7, -70, -8 + i * 7, -56, -14 + i * 7); g.stroke(); }
  g.restore();
}
function cardUsed() { try { var u = JSON.parse(localStorage.getItem('pfi-used') || '{}') || {}; return u[CARD_CITY] || {}; } catch (e) { return {}; } }
function cardRecordUsed() {
  try { var u = JSON.parse(localStorage.getItem('pfi-used') || '{}') || {}, c = u[CARD_CITY] || {}; towers.forEach(function (t) { c[t.type] = Math.max(c[t.type] | 0, t.level); }); u[CARD_CITY] = c; localStorage.setItem('pfi-used', JSON.stringify(u)); } catch (e) {}
}
function cardStars() { try { var w = JSON.parse(localStorage.getItem('pfi-wins') || '{}') || {}, n = 0, k, pre = (CARD_CITY === 'roma' ? '0-' : '1-'); for (k in w) if (k.indexOf(pre) === 0) n += w[k]; return n; } catch (e) { return 0; } }
function renderCard(info) {
  var LD = !!info.land, CW = LD ? 1200 : 800, CH = LD ? 800 : 1200, GX = LD ? 360 : 400, tcx = LD ? 300 : 400, tmax = LD ? 440 : 600;
  var cv = info.cv || document.createElement('canvas'); if (cv.width !== CW || cv.height !== CH) { cv.width = CW; cv.height = CH; } var g = cv.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, CW, CH);
  g.lineJoin = 'round'; g.lineCap = 'round';
  var P = LD ? { x: 30, y: 30, w: 1140, h: 690 } : { x: 30, y: 30, w: 740, h: 1050 }, used = cardUsed(), i, t0 = 1.3, tr = info.t == null ? 1.3 : info.t;
  /* paper with scalloped edge */
  g.fillStyle = '#fbf6e9'; g.fillRect(0, 0, CW, CH);
  g.globalCompositeOperation = 'destination-out'; for (i = 0; i <= CW / 20; i++) { var ex = i * 20; [0, CH].forEach(function (ey) { g.beginPath(); g.arc(ex, ey, 7, 0, TAU); g.fill(); }); }
  for (i = 0; i <= CH / 20; i++) { var ey2 = i * 20; [0, CW].forEach(function (ex2) { g.beginPath(); g.arc(ex2, ey2, 7, 0, TAU); g.fill(); }); }
  g.globalCompositeOperation = 'source-over';
  g.save(); g.beginPath(); g.rect(P.x, P.y, P.w, P.h); g.clip();
  cardBackdrop(g, P, CARD_CITY, LD, tr);
  var hz = P.y + (LD ? 360 : 600);
  /* title: same lettering as the home screen (yellow, dark outline, extruded shadow, slanted) */
  var big = cardTr(CARD_NAME).toUpperCase(), sm = cardTr('Greetings from').toUpperCase();
  function homeTitle(txt, x, y, size, rot) {
    g.save(); g.translate(x, y); g.rotate(rot); g.transform(1, 0, -0.17, 1, 0, 0); g.textAlign = 'center'; g.lineJoin = 'round'; g.font = '400 ' + size + 'px Bangers, Impact, sans-serif';
    g.fillStyle = '#2b211c'; g.strokeStyle = '#2b211c'; g.lineWidth = size * 0.17;
    for (var d = Math.round(size * 0.07); d >= 1; d--) { g.strokeText(txt, d, d); g.fillText(txt, d, d); }
    g.strokeText(txt, 0, 0); g.fillStyle = '#ffd23f'; g.fillText(txt, 0, 0); g.restore();
  }
  var fs = LD ? 128 : 150; g.font = '400 ' + fs + 'px Bangers, Impact, sans-serif'; while (g.measureText(big).width > tmax * 0.92 && fs > 70) { fs -= 6; g.font = '400 ' + fs + 'px Bangers, Impact, sans-serif'; }
  var smS = Math.min(58, fs * 0.38), ty0 = 120, tx0 = tcx - (LD ? 0 : 26);
  homeTitle(sm, tx0, ty0, smS, -0.04);
  homeTitle(big, tx0, ty0 + fs * 0.8, fs, -0.04);
  /* "City Defense" ribbon, as on the home screen */
  var ry = ty0 + fs * 0.8 + 46, rw = Math.min(330, tmax * 0.7), rx = tx0 - rw / 2 - 20;
  g.save(); g.translate(0, 0); g.fillStyle = '#f7efdc'; g.strokeStyle = '#6a5a46'; g.lineWidth = 3;
  g.beginPath(); g.moveTo(rx, ry - 22); g.lineTo(rx + rw, ry - 22); g.lineTo(rx + rw - 16, ry + 2); g.lineTo(rx + rw, ry + 26); g.lineTo(rx, ry + 26); g.lineTo(rx + 16, ry + 2); g.closePath(); g.fill(); g.stroke();
  g.fillStyle = '#4a3d2e'; g.font = 'italic 700 30px Georgia, "Times New Roman", serif'; g.textAlign = 'center'; g.fillText('City Defense', rx + rw / 2, ry + 12); g.restore();
  g.textAlign = 'center';
  /* characters, back to front */
  function actor(draw, x, fy, k, gsh, name, dir, i2, saying) {
    g.fillStyle = 'rgba(0,0,0,0.22)'; g.beginPath(); g.ellipse(x, fy + 2, 30 * k, 8 * k, 0, 0, TAU); g.fill();
    draw(); cardWave(g, x + dir * 26 * k, fy - gsh * 0.78, k * 0.55, dir, t0 * 7 + i2);
  }
  var rowT = hz + (LD ? 150 : 165), rowE = hz + (LD ? 285 : 305), rowF = hz + (LD ? 170 : 432), kk;
  var tk = ORDER.slice(), bd0 = ENEMIES.superboss[0], kb = 2.1 * bd0.gs * (LD ? 0.8 : 1), boy = LD ? 66 : 100;
  /* the boss stands behind, the towers hug each other in front */
  g.fillStyle = 'rgba(0,0,0,0.22)'; g.beginPath(); g.ellipse(GX, rowT - boy + 2, 62 * (LD ? 0.8 : 1), 14, 0, 0, TAU); g.fill();
  g.save(); g.translate(GX, rowT - boy); g.scale(kb, kb); SPR.draw.superboss[0](g, t0 + 0.4); g.restore();
  cardWave(g, GX + 62, rowT - boy - EH.superboss[0] * kb * 0.88 * 0.78, 1.0, 1, t0 * 7);
  var gx = [-2, -1, 0, 1, 2], gy = [8, -4, -10, -4, 8], fl = [1, 1, 1, -1, -1], sh = [], ts0;
  var gorder = [0, 4, 1, 3, 2];
  gorder.forEach(function (ix) {
    var key = tk[ix] || tk[0], lv = Math.max(1, Math.min(3, used[key] | 0 || 1)), x = GX + gx[ix] * 90, fy = rowT + 6 + gy[ix] + 0, ts = key === 'stornellatore' ? 1.4 : 1.15, k = 2.3 * ts;
    g.save(); g.translate(x, fy); g.scale(k * fl[ix], k); g.beginPath(); g.rect(-120, -320, 240, 322); g.clip(); SPRT.draw[ORDER.indexOf(key)](g, lv, -1, t0 + ix); g.restore();
    sh.push([x, fy - 46]);
  });
  /* low wall in front: the group leans on it */
  var wy = rowT + 20, wl = GX - 300, ww = 600;
  g.fillStyle = 'rgba(0,0,0,0.2)'; g.fillRect(wl + 6, wy + 56, ww, 8);
  FR(g, wl, wy + 10, ww, 48, CARD_CITY === 'roma' ? '#e6d3a2' : '#f1e3bd', 4);
  if (CARD_CITY === 'roma') { for (i = 0; i < 12; i++) FR(g, wl + 16 + i * 50, wy + 20, 14, 30, '#d4bd84', 2.5); } else { for (i = 0; i < 12; i++) { g.fillStyle = i % 2 ? '#3b8fc4' : '#f2b231'; g.fillRect(wl + 14 + i * 50, wy + 22, 28, 26); g.strokeStyle = '#2b211c'; g.lineWidth = 2.5; g.strokeRect(wl + 14 + i * 50, wy + 22, 28, 26); } }
  FR(g, wl - 8, wy - 4, ww + 16, 18, CARD_CITY === 'roma' ? '#f2e3b8' : '#fbf1d4', 4);
  sh.sort(function (a2, b2) { return a2[0] - b2[0]; });
  for (i = 0; i < sh.length - 1; i++) {
    g.lineCap = 'round'; g.strokeStyle = '#3b2d1d'; g.lineWidth = 16; g.beginPath(); g.moveTo(sh[i][0] + 18, sh[i][1] + 2); g.lineTo(sh[i + 1][0] - 18, sh[i + 1][1] + 2); g.stroke();
    g.strokeStyle = '#f2c9a0'; g.lineWidth = 10; g.stroke();
  }
  [[GX - 80, rowT - boy - 70, 14, 0], [GX + 80, rowT - boy - 60, 11, 0.5]].forEach(function (h) { var hp = 0; h = [h[0] + Math.sin(hp * 9) * 6, h[1] - hp * 50, h[2]]; g.globalAlpha = 1 - hp * 0.9; g.fillStyle = '#e8453b'; g.strokeStyle = '#3b2d1d'; g.lineWidth = 3; g.beginPath(); g.moveTo(h[0], h[1] + h[2] * 0.9); g.bezierCurveTo(h[0] - h[2] * 1.6, h[1] - h[2] * 0.2, h[0] - h[2] * 0.4, h[1] - h[2] * 1.3, h[0], h[1] - h[2] * 0.4); g.bezierCurveTo(h[0] + h[2] * 0.4, h[1] - h[2] * 1.3, h[0] + h[2] * 1.6, h[1] - h[2] * 0.2, h[0], h[1] + h[2] * 0.9); g.fill(); g.stroke(); g.globalAlpha = 1; });
  var kinds = ['writer', 'cinghiale', 'auto', 'piccione', 'centurione'].filter(function (k) { return SPR.draw[k]; }), tiers = [1, 1, 1, 0, 1];
  kinds.forEach(function (k, j) {
    var tier = Math.min(2, j % 2 ? 1 : 0) , d0 = ENEMIES[k][tier], sc = 2.5 * d0.gs, hh = EH[k][tier] * sc * 0.8, x = P.x + 95 + j * (P.w - 200) / Math.max(1, kinds.length - 1);
    actor(function () { g.save(); g.translate(x, rowE - (d0.flying ? 8 : 0)); g.scale(sc * (j < 2 ? 1 : -1), sc); SPR.draw[k][tier](g, t0 + j); g.restore(); }, x, rowE, 1.2, hh, '', j < 2 ? 1 : -1, j * 1.7, j === 4 ? 'Ehi!' : '');
  });
  [0, 1, 2].forEach(function (j) {
    var d0 = ENEMIES.turista[j], sc = 2.6 * d0.gs, hh = EH.turista[j] * sc * 0.8, x = LD ? 770 + j * 170 : P.x + 140 + j * 230;
    actor(function () { g.save(); g.translate(x, rowF); g.scale(sc, sc); SPR.draw.turista[j](g, t0 + j * 2); g.restore(); }, x, rowF, 1.4, hh, '', j === 1 ? 1 : -1, j * 2.1, j === 0 ? 'Grazie!' : '');
  });
  g.restore();
  g.strokeStyle = '#2b211c'; g.lineWidth = 5; g.strokeRect(P.x, P.y, P.w, P.h);
  cardPostmark(g, LD ? 1090 : 700, LD ? 762 : 1128, info.date); cardStamp(g, LD ? 1112 : 712, 100);
  /* bottom band */
  g.fillStyle = '#4a3d2e'; g.textAlign = 'center'; g.font = '400 ' + (LD ? 28 : 32) + 'px Bangers, Impact, sans-serif';
  g.fillText('★ ' + info.stars + ' / ' + info.maxStars + '   •   ' + cardTr('Decorum kept') + ': ' + info.lives + ' / ' + info.maxLives, LD ? 560 : 340, LD ? 758 : 1126);
  g.font = '400 22px Bangers, Impact, sans-serif'; g.fillStyle = '#8a7a62'; g.fillText('POSTCARD FROM ITALY  •  ' + info.date, LD ? 560 : 340, LD ? 790 : 1166);
  return cv;
}
var cardOvEl = null, cardPV = null, cardLV = null, cardLandNow = false;
var cardInfo = null, cardRaf = 0, cardLast = 0;
function cardShow(land) { cardLandNow = land; cardOvEl.classList.toggle('land', land); $('cdFmt').textContent = cardTr(land ? 'Vertical version' : 'Horizontal version'); }
function cardTick(ts) {
  cardRaf = 0; if (!cardOvEl || cardOvEl.hidden || !cardInfo) return;
  if (ts - cardLast >= 33) { cardLast = ts; cardInfo.land = cardLandNow; cardInfo.t = ts / 1000; cardInfo.cv = $('cardCv'); try { renderCard(cardInfo); } catch (e) {} }
  cardRaf = requestAnimationFrame(cardTick);
}
function showCard() {
  try { document.fonts.load('400 60px Bangers').then(showCard2, showCard2); } catch (e) { showCard2(); }
}
function showCard2() {
  var info = { stars: cardStars(), maxStars: STAGES.length * 3, lives: lives, maxLives: R.lives, date: (new Date()).toLocaleDateString(window.PFI_LANG ? window.PFI_LANG.get() : 'en', { day: 'numeric', month: 'short', year: 'numeric' }) };
  var cv, cvL; try { cv = renderCard(info); info.land = true; cvL = renderCard(info); info.land = false; } catch (e) { return; }
  info.cv = null; info.t = null;
  try { var cards = JSON.parse(localStorage.getItem('pfi-cards') || '{}') || {}; function pack(c, w, h) { var q = document.createElement('canvas'); q.width = w; q.height = h; var qg = q.getContext('2d'); qg.fillStyle = '#f6efdc'; qg.fillRect(0, 0, w, h); qg.drawImage(c, 0, 0, w, h); return q.toDataURL('image/jpeg', 0.88); }
    cards[CARD_CITY] = { img: pack(cv, 600, 900), imgL: pack(cvL, 900, 600), date: info.date, stars: info.stars, maxStars: info.maxStars, lives: info.lives, maxLives: info.maxLives }; localStorage.setItem('pfi-cards', JSON.stringify(cards)); } catch (e) {}
  if (!cardOvEl) {
    cardOvEl = document.createElement('div'); cardOvEl.id = 'cardOv'; cardOvEl.hidden = true;
    cardOvEl.innerHTML = '<div class="cdv"><canvas id="cardCv"></canvas></div><div class="cdc"><h3 id="cdT"></h3><p id="cdP"></p><button class="primary" id="cdSave" type="button"></button><button class="ovhome" id="cdFmt" type="button"></button><button class="ovhome" id="cdGo" type="button"></button></div>';
    overlay.parentNode.appendChild(cardOvEl);
    $('cdSave').addEventListener('click', function () {
      var c = $('cardCv'), a = document.createElement('a'); a.download = 'postcard-' + CARD_CITY + (cardLandNow ? '-horizontal' : '-vertical') + '.png'; a.href = c.toDataURL('image/png');
      try { if (navigator.canShare) { c.toBlob(function (b) { var f = new File([b], a.download, { type: 'image/png' }); if (navigator.canShare({ files: [f] })) navigator.share({ files: [f] }).catch(function () {}); else { a.click(); } }); return; } } catch (e) {}
      a.click();
    });
    $('cdGo').addEventListener('click', function () { cardOvEl.hidden = true; });
    $('cdFmt').addEventListener('click', function () { cardShow(!cardLandNow); });
  }
  $('cdT').textContent = cardTr('Postcard unlocked!'); $('cdP').textContent = cardTr('Your collection is in the main menu: Collection.');
  $('cdSave').textContent = cardTr('Save postcard'); $('cdGo').textContent = cardTr('Continue');
  cardInfo = info; cardShow(window.innerWidth >= window.innerHeight);
  cardOvEl.hidden = false; if (!cardRaf) cardRaf = requestAnimationFrame(cardTick);
}
window.__showCard = showCard;

/* ---------- Interfaccia ---------- */
function renderShop() {
  shopEl.innerHTML = '';
  ORDER.forEach(function (key, idx) {
    var d = TOWERS[key], b = document.createElement('button');
    b.type = 'button'; b.dataset.key = key;
    b.title = d.name + ' (' + d.cost + ' coins): ' + d.desc; b.setAttribute('aria-label', d.name + ', ' + d.cost + ' coins');
    var cv = document.createElement('canvas'); cv.width = 104; cv.height = 104;
    var cg = cv.getContext('2d'); cg.scale(2, 2); cg.lineJoin = 'round'; cg.lineCap = 'round';
    try { drawTower(cg, key, 26, 31, 1, 0, 1, null); } catch (err) {}
    b.appendChild(cv);
    var kk = document.createElement('span'); kk.className = 'k'; kk.textContent = String(idx + 1); b.appendChild(kk);
    var cc = document.createElement('span'); cc.className = 'c'; cc.textContent = d.cost; b.appendChild(cc);
    b.addEventListener('click', function () { chooseBuild(key); });
    shopEl.appendChild(b);
  });
}
var UNLOCK_AT = { vigile: 2, stornellatore: 2 };
function towerLocked(key) { return !testOn() && UNLOCK_AT[key] !== undefined && stageIdx < UNLOCK_AT[key]; }
function chooseBuild(key) {
  if (pauseLock()) return;
  if (over) return;
  if (towerLocked(key)) { flash('Unlocks at stage ' + (UNLOCK_AT[key] + 1) + '.'); sfx('errore', 150); return; }
  build = build === key ? null : key; selected = null; selMon = null;
  say(build ? TOWERS[build].name + ' (' + TOWERS[build].cost + ' coins): ' + TOWERS[build].desc.replace(/\.$/, '') + '. Tap a free tile to build.' : '');
  refreshInfo();
}
function refreshInfo() {
  var wc = wheelEl.children; for (var wi = 0; wi < wc.length; wi++) if (wc[wi]._r) wc[wi]._r(wc[wi]);
  var b = shopEl.children;
  for (var i = 0; i < b.length; i++) {
    var key = b[i].dataset.key;
    b[i].classList.toggle('sel', build === key);
    b[i].classList.toggle('poor', money < TOWERS[key].cost);
  }
  if (selected) {
    var s = stats(selected), d = TOWERS[selected.type];
    infoText.innerHTML = '<b>' + d.name + '</b> &middot; level ' + selected.level + '/3 &middot; ' + d.lv[selected.level - 1] + '<br>' + (s.dmg > 0 ? 'Damage ' + Math.round(s.dmg) : 'Slows to ' + Math.round((selected.type === 'vigile' ? vigSlow(selected.level) : SLOWMUL[selected.level - 1]) * 100) + '% speed') + ' &middot; Range ' + Math.round(s.range) + ' &middot; ' + s.rate.toFixed(1) + ' shots/s' + (selected.level >= 3 ? '<br><b>' + d.special + '</b>' : '');
    upBtn.hidden = true; sellBtn.hidden = true;
  } else if (selMon) {
    if (selMon.prot) {
      var dirty = (selMon.dirt || 0) > 0;
      infoText.innerHTML = '<b>' + selMon.name + '</b> &middot; protected monument<br>' + (dirty ? 'Vandalized: ' + Math.round(selMon.dirt * 100) + '% covered. ' + (selMon.marked ? 'Garbage Collectors in range are cleaning it; tap again to release them.' : 'Only Garbage Collectors can clean it: they stop shooting meanwhile.') : 'Tourists love to photograph it: every photo pays you coins. Towers never shoot at it.');
      sellBtn.hidden = true; upBtn.hidden = !dirty;
      if (dirty) { upBtn.disabled = false; upBtn.textContent = selMon.marked ? 'Release towers' : 'Clean it'; }
    } else {
      infoText.innerHTML = '<b>' + selMon.name + '</b> &middot; covers ' + selMon.w + '&times;' + selMon.h + (selMon.w * selMon.h === 1 ? ' tile' : ' tiles') + '<br>Integrity ' + Math.ceil(selMon.hp) + '/' + selMon.max + '.<br>' +
        (selMon.trash ? (selMon.marked ? 'Garbage Collectors in range are clearing it. Tap again to release them.' : 'Trash: only a Garbage Collector can clear it. Clear it to get ' + selMon.reward + ' coins and free the space.') : (selMon.marked ? 'Focused fire: towers in range hit only this obstacle. Tap again to release them.' : 'Tap it and towers in range focus their fire on it: clear it to get ' + selMon.reward + ' coins and free the space.'));
      upBtn.hidden = false; upBtn.disabled = false; sellBtn.hidden = true;
      upBtn.textContent = selMon.marked ? 'Release towers' : 'Clear it';
    }
  } else if (build) {
    var bd = TOWERS[build];
    infoText.innerHTML = '<b>' + bd.name + '</b> &middot; ' + bd.cost + ' coins<br>' + (bd.dmg > 0 ? 'Damage ' + bd.dmg : 'Slows to 55% speed') + ' &middot; Range ' + bd.range + ' &middot; ' + bd.rate + ' shots/s. ' + bd.desc + '.';
    upBtn.hidden = true; sellBtn.hidden = true;
  } else {
    infoText.innerHTML = '<b>How to play</b><br>Enemies follow the dotted path to the end. Every enemy that gets through costs you decorum. Highlight a tower to see a green arrow to upgrade it (if you have the coins) and banknotes to sell it. Tap an obstacle (overflowing bin, roadworks, stall, wall, scooter) to make nearby towers clear it. Monuments are protected: tourists pay you for photos of them.';
    upBtn.hidden = true; sellBtn.hidden = true;
  }
}
function hud() {
  var k = money + '|' + lives + '|' + wave + '|' + waveActive + '|' + (selected ? selected.level : 0) + '|' + (spawnQueue.length > 0) + '|' + (selMon ? Math.ceil(selMon.hp) + (selMon.marked ? 'm' : '') + Math.round((selMon.dirt || 0) * 20) : '-') + '|' + monuments.length + '|' + (nextWaveT === null ? '-' : Math.ceil(nextWaveT));
  if (k === lastHud) return;
  lastHud = k;
  hMoney.textContent = money; hLives.textContent = lives; hWave.textContent = wave + '/' + MAXW;
  waveBtn.disabled = over || waveActive || wave >= MAXW; waveBtn.hidden = over || waveActive || wave >= MAXW; waveBtn.classList.toggle('small', nextWaveT !== null);
  waveBtn.textContent = waveActive ? 'Wave ' + wave + ' in progress' : nextWaveT !== null ? 'Call wave ' + (wave + 1) + ' early (' + Math.ceil(nextWaveT) + ' s)' : 'Start wave ' + (wave + 1);
  refreshInfo();
}

function cellFromEvent(ev) {
  var r = canvas.getBoundingClientRect();
  var x = (ev.clientX - r.left) * WV / r.width - EXT, y = (ev.clientY - r.top) * HV / r.height - EXT;
  return { c: Math.floor(x / CELL), r: Math.floor(y / CELL) };
}
canvas.addEventListener('pointermove', function (ev) { hover = cellFromEvent(ev); mouseOn = ev.pointerType === 'mouse'; hoverP = mouseOn ? posFromEvent(ev) : null; });
canvas.addEventListener('pointerleave', function () { hover = null; hoverP = null; });
function posFromEvent(ev) {
  var r = canvas.getBoundingClientRect();
  return { x: (ev.clientX - r.left) * WV / r.width - EXT, y: (ev.clientY - r.top) * HV / r.height - EXT };
}
var hoverP = null, mouseOn = false;
function badgeUp(t) { return { x: t.x, y: t.y - 25 }; }
function badgeDown(t) { return { x: t.x, y: t.y + 22 }; }
function focusT(t) {
  return false;
  if (selected === t) return true;
  return mouseOn && hoverP && hoverP.x >= t.x - 26 && hoverP.x <= t.x + 26 && hoverP.y >= t.y - 36 && hoverP.y <= t.y + 34;
}
var sellArm = null;
function upgradeTower(t) {
  if (pauseLock()) return;
  selected = t; selMon = null; build = null;
  if (t.level >= 3) { lastHud = ''; refreshInfo(); return; }
  var c = upCost(t);
  if (money < c) { flash('You need ' + c + ' coins to upgrade.'); sfx('errore', 150); lastHud = ''; refreshInfo(); return; }
  money -= c; t.invested += c; t.level++;
  if (TOWER_HP) { t.maxHp = twMax(t); t.hp = t.maxHp; t.faint = 0; t.weak = 0; }
  fx.push({ k: 'pop', x: t.x, y: t.y - 10, t: 0, life: 0.45, color: '#5fbf85' });
  sfx('potenzia', 200); flash(TOWERS[t.type].name + ': ' + TOWERS[t.type].lv[t.level - 1] + '!');
  lastHud = ''; hud();
}
function sellTower(t) {
  if (pauseLock()) return;
  var val = sellValue(t); money += val;
  fx.push({ k: 'sell', x: t.x, y: t.y, t: 0, life: 0.9, v: val });
  towers = towers.filter(function (q) { return q !== t; });
  if (selected === t) selected = null;
  sellArm = null; sfx('vendi', 150); lastHud = ''; hud();
}
function sellTapped(t) {
  if (sellArm && sellArm.t === t && gclock - sellArm.at < 2.5) { sellTower(t); return; }
  sellArm = { t: t, at: gclock }; selected = t; selMon = null; build = null;
  flash('Tap the banknotes again to sell: +' + sellValue(t) + ' coins.'); sfx('click', 80); lastHud = ''; refreshInfo();
}
function toggleMon(mo) {
  if (mo.prot) {
    var wasP = mo.marked; monuments.forEach(function (q) { q.marked = false; }); selMon = mo; selected = null; build = null;
    if ((mo.dirt || 0) > 0) {
      mo.marked = !wasP;
      if (mo.marked) {
        var nc = towers.filter(function (t) { return (t.type === 'netturbino') && distToRect(t.x, t.y, mo) <= stats(t).range; }).length;
        flash(nc ? 'Cleaning ' + mo.name + ' (' + nc + (nc === 1 ? ' tower' : ' towers') + ' in range). They won\'t shoot meanwhile.' : 'Only a Garbage Collector can clean it: build one near ' + mo.name + '.');
      } else flash('Towers released from ' + mo.name + '.');
    } else flash(mo.name + ': protected monument. Tourists pay for photos of it.');
    sfx('click', 80); lastHud = ''; refreshInfo(); return;
  }
  var wasM = mo.marked; monuments.forEach(function (q) { q.marked = false; }); mo.marked = !wasM; selMon = mo; selected = null; build = null;
  if (mo.marked) {
    var n = towers.filter(function (t) { return TOWERS[t.type].dmg > 0 && (!mo.trash || TOWERS[t.type].trash) && distToRect(t.x, t.y, mo) <= stats(t).range; }).length;
    flash(n ? 'Focused fire on ' + mo.name + ' (' + n + (n === 1 ? ' tower' : ' towers') + ' in range). Tap again to release them.' : (mo.trash ? 'Only a Garbage Collector can clear trash: build one near ' + mo.name + '.' : 'No tower in range: build one near ' + mo.name + '.'));
  } else flash('Towers released from ' + mo.name + '.');
  sfx('click', 80); lastHud = ''; refreshInfo();
}

/* ---- wheel menu ---- */
function stagePt(x, y) { return { x: view.tx + (x + EXT) * view.s, y: view.ty + (y + EXT) * view.s }; }
function closeWheel() { if (!wheelCell) return; wheelCell = null; wheelTower = null; wheelEl.hidden = true; wheelEl.innerHTML = ''; }
function showWheel(x, y, items) {
  if (pauseLock()) return;
  closeWheel(); wheelCell = { x: x, y: y }; wheelEl.hidden = false;
  var p = stagePt(x, y), v = vp(), x0 = 0, x1 = 0, y0 = 0, y1 = 0;
  items.forEach(function (it) { x0 = Math.min(x0, it.dx - it.w / 2); x1 = Math.max(x1, it.dx + it.w / 2); y0 = Math.min(y0, it.dy - it.h / 2); y1 = Math.max(y1, it.dy + it.h / 2); });
  var cx = Math.min(Math.max(p.x, 8 - x0), v.w - 8 - x1), cy = Math.min(Math.max(p.y, 8 - y0), v.h - 8 - y1);
  items.forEach(function (it, i) {
    var b = document.createElement('button'); b.type = 'button'; b.className = 'wh-btn' + (it.cls ? ' ' + it.cls : '');
    b.style.left = (cx + it.dx - it.w / 2) + 'px'; b.style.top = (cy + it.dy - it.h / 2) + 'px'; b.style.width = it.w + 'px'; b.style.height = it.h + 'px'; b.style.animationDelay = (i * 0.03) + 's';
    b._r = it.refresh; b.addEventListener('click', function (e) { e.stopPropagation(); it.fn(b); });
    wheelEl.appendChild(b); it.refresh(b);
  });
}
function wheelBuild(key) {
  if (pauseLock()) return;
  if (!wheelCell) return;
  var wx = wheelCell.x, wy = wheelCell.y, d = TOWERS[key];
  if (placeCheck(wx, wy)) { closeWheel(); return; }
  if (towerLocked(key)) { flash('Unlocks at stage ' + (UNLOCK_AT[key] + 1) + '.'); sfx('errore', 150); return; }
  if (money < d.cost) { flash('Not enough coins: you need ' + d.cost + '.'); sfx('errore', 150); return; }
  money -= d.cost; sfx('costruisci', 100);
  towers.push({ type: key, c: Math.floor(wx / CELL), r: Math.floor(wy / CELL), x: wx, y: wy, level: 1, cd: 0, angle: 0, n: 0, invested: d.cost });
  closeWheel(); lastHud = ''; hud();
}
function openBuildWheel(bx0, by0) {
  var n = ORDER.length, R0 = 80, D = 58;
  selected = null; selMon = null; build = null;
  showWheel(bx0, by0, ORDER.map(function (key, i) {
    var d = TOWERS[key], a = -Math.PI / 2 + i * 2 * Math.PI / n, lk = towerLocked(key);
    return { dx: Math.round(Math.cos(a) * R0), dy: Math.round(Math.sin(a) * R0), w: D, h: D, cls: 'rnd' + (lk ? ' lock' : ''),
      refresh: function (b) {
        if (!b.firstChild) {
          var cv = document.createElement('canvas'); cv.width = 156; cv.height = 156;
          var cg = cv.getContext('2d'); cg.scale(3, 3); cg.lineJoin = 'round'; cg.lineCap = 'round'; cg.translate(26, 24); cg.scale(1.32, 1.32); cg.translate(-26, -24);
          try { drawTower(cg, key, 26, 29, 1, 0, 1, null); } catch (err) {}
          b.appendChild(cv);
          var cc = document.createElement('span'); cc.className = 'c'; cc.textContent = lk ? '\uD83D\uDD12 ' + (UNLOCK_AT[key] + 1) : d.cost; b.appendChild(cc);
          b.title = d.name + ' (' + d.cost + ' coins): ' + d.desc;
        }
        b.style.setProperty('--tc', d.color); b.classList.toggle('poor', !lk && money < d.cost);
      },
      fn: function () { wheelBuild(key); } };
  }));
}
function openTowerWheel(t) {
  selected = t; selMon = null; build = null; sellArm = null;
  showWheel(t.x, t.y, [
    { dx: 50, dy: 0, w: 66, h: 66, cls: 'go rnd',
      refresh: function (b) {
        if (t.level >= 3) { b.innerHTML = '<span class="nm">Max level</span>'; b.disabled = true; b.classList.remove('poor'); }
        else { var u = upCost(t); b.innerHTML = '<span class="nm">Upgrade</span><span class="c">' + u + '</span>'; b.classList.toggle('poor', money < u); }
      },
      fn: function () { if (t.level < 3) { upgradeTower(t); } } },
    { dx: -50, dy: 0, w: 66, h: 66, cls: 'sell rnd',
      refresh: function (b) { var armed = sellArm && sellArm.t === t && gclock - sellArm.at < 2.5; b.innerHTML = '<span class="nm">' + (armed ? 'Tap to confirm' : 'Sell') + '</span><span class="c">+' + sellValue(t) + '</span>'; },
      fn: function () {
        if (sellArm && sellArm.t === t && gclock - sellArm.at < 2.5) { closeWheel(); sellTower(t); return; }
        sellArm = { t: t, at: gclock }; sfx('click', 80); refreshInfo();
      } }
  ]);
}
function onTap(ev) {
  if (over) return;
  if (wheelCell) { closeWheel(); selected = null; selMon = null; build = null; lastHud = ''; refreshInfo(); return; }
  var P = posFromEvent(ev), h = cellFromEvent(ev), i, t; hover = h; if (ev.pointerType !== 'mouse') { mouseOn = false; hoverP = null; }
  for (i = towers.length - 1; i >= 0; i--) {
    t = towers[i];
    var sp0 = spStarPos(t); if (spReady(t) && Math.hypot(P.x - sp0.x, P.y - sp0.y) <= 18) { useSpecial(t); return; }
  }
  for (i = towers.length - 1; i >= 0; i--) {
    t = towers[i];
    if (!focusT(t)) continue;
    if (t.level < 3) { var u = badgeUp(t); if (Math.hypot(P.x - u.x, P.y - u.y) <= 12) { upgradeTower(t); return; } }
    var dn = badgeDown(t); if (Math.hypot(P.x - dn.x, P.y - dn.y) <= 13) { sellTapped(t); return; }
  }
  t = towerNear(P.x, P.y);
  if (t) { openTowerWheel(t); sfx('click', 80); lastHud = ''; refreshInfo(); return; }
  var mo = monumentAt(h.c, h.r);
  if (mo) { toggleMon(mo); return; }
  if (build) {
    var d = TOWERS[build];
    var why0 = placeCheck(P.x, P.y);
    if (why0) { flash(why0); sfx('errore', 150); return; }
    if (money < d.cost) { flash('Not enough coins: you need ' + d.cost + '.'); sfx('errore', 150); return; }
    money -= d.cost; sfx('costruisci', 100);
    towers.push({ type: build, c: Math.floor(P.x / CELL), r: Math.floor(P.y / CELL), x: P.x, y: P.y, level: 1, cd: 0, angle: 0, n: 0, invested: d.cost });
    lastHud = ''; hud();
  } else {
    var why = placeCheck(P.x, P.y);
    selected = null; selMon = null;
    if (!why) { openBuildWheel(P.x, P.y); sfx('click', 80); }
    else { flash(why); fx.push({ k: 'pop', x: P.x, y: P.y, t: 0, life: 0.35, color: '#ee7a70' }); }
    lastHud = ''; refreshInfo();
  }
}

/* ---- pan / pinch map view (phone in landscape) ---- */
var mq = window.matchMedia('(orientation: landscape) and (max-height: 520px), (orientation: portrait) and (max-width: 600px)'), panMode = false, view = { s: 1, tx: 0, ty: 0 }, ptrs = {}, gest = null, stageEl = canvas.parentNode, fitBtn = $('fitBtn');
function vp() { return { w: stageEl.clientWidth, h: stageEl.clientHeight }; }
function sFit() { var v = vp(); return Math.min(v.w / W, v.h / H); }
function sMin() { var v = vp(); return Math.max(v.w / W, v.h / H); }
function sCov() { return sMin(); }
function sMax() { return Math.max(1.4, sMin() * 2.2); }
var atCover = true;
function clampView() {
  var v = vp(), mw = W * view.s, mh = H * view.s, ox = EXT * view.s, oy = EXT * view.s;
  view.tx = mw <= v.w ? (v.w - mw) / 2 - ox : Math.min(-ox, Math.max(v.w - mw - ox, view.tx));
  view.ty = mh <= v.h ? (v.h - mh) / 2 - oy : Math.min(-oy, Math.max(v.h - mh - oy, view.ty));
}
function applyView() {
  closeWheel(); clampView(); canvas.style.width = (WV * view.s) + 'px'; canvas.style.transform = 'translate(' + view.tx + 'px,' + view.ty + 'px)';
}
function setScaleAt(s, mx, my) {
  s = Math.max(sMin(), Math.min(sMax(), s)); atCover = false; var cx = (mx - view.tx) / view.s, cy = (my - view.ty) / view.s;
  view.s = s; view.tx = mx - cx * s; view.ty = my - cy * s; applyView();
}
function initView() { var v = vp(); view.s = sCov(); view.tx = (v.w - W * view.s) / 2 - EXT * view.s; view.ty = VIEW_TOP ? -EXT * view.s : (v.h - H * view.s) / 2 - EXT * view.s; clampView(); applyView(); atCover = true; }
function updateMode() { panMode = true; ptrs = {}; gest = null; requestAnimationFrame(initView); }
if (mq.addEventListener) mq.addEventListener('change', updateMode); else mq.addListener(updateMode);
window.addEventListener('resize', function () { if (atCover) initView(); else { view.s = Math.max(sMin(), view.s); applyView(); } });
stageEl.addEventListener('wheel', function (e) { e.preventDefault(); var r = stageEl.getBoundingClientRect(); setScaleAt(view.s * (e.deltaY < 0 ? 1.12 : 1 / 1.12), e.clientX - r.left, e.clientY - r.top); }, { passive: false });
fitBtn.addEventListener('click', function () { var v = vp(); if (view.s > sCov() * 1.08) { setScaleAt(sCov(), v.w / 2, v.h / 2); atCover = true; } else setScaleAt(sCov() * 1.7, v.w / 2, v.h / 2); });
canvas.addEventListener('pointerdown', function (ev) {
  if (!panMode) { onTap(ev); return; }
  ptrs[ev.pointerId] = { x: ev.clientX, y: ev.clientY }; try { canvas.setPointerCapture(ev.pointerId); } catch (e) {}
  var ids = Object.keys(ptrs);
  if (ids.length === 1) gest = { moved: false, sx: ev.clientX, sy: ev.clientY, tx: view.tx, ty: view.ty, ev: { clientX: ev.clientX, clientY: ev.clientY, pointerType: ev.pointerType } };
  else if (gest) { gest.moved = true; var a = ptrs[ids[0]], b = ptrs[ids[1]]; gest.pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, s: view.s, tx: view.tx, ty: view.ty }; }
});
canvas.addEventListener('pointermove', function (ev) {
  if (!panMode || !ptrs[ev.pointerId] || !gest) return;
  ptrs[ev.pointerId] = { x: ev.clientX, y: ev.clientY }; var ids = Object.keys(ptrs), r = stageEl.getBoundingClientRect();
  if (ids.length >= 2 && gest.pinch) {
    var a = ptrs[ids[0]], b = ptrs[ids[1]], d = Math.hypot(a.x - b.x, a.y - b.y), mx = (a.x + b.x) / 2 - r.left, my = (a.y + b.y) / 2 - r.top, g = gest.pinch;
    var cx = (mx - g.tx) / g.s, cy = (my - g.ty) / g.s, s = Math.max(sMin(), Math.min(sMax(), g.s * d / g.d));
    atCover = false; view.s = s; view.tx = mx - cx * s; view.ty = my - cy * s; applyView();
  } else if (ids.length === 1) {
    var dx = ev.clientX - gest.sx, dy = ev.clientY - gest.sy;
    if (!gest.moved && Math.hypot(dx, dy) > 12) gest.moved = true;
    if (gest.moved) { view.tx = gest.tx + dx; view.ty = gest.ty + dy; applyView(); }
  }
});
function endPtr(ev) {
  if (!panMode || !ptrs[ev.pointerId]) return;
  delete ptrs[ev.pointerId];
  if (!Object.keys(ptrs).length) { if (gest && !gest.moved && ev.type === 'pointerup') onTap(gest.ev); gest = null; }
  else if (gest) { gest.moved = true; gest.pinch = null; var k = Object.keys(ptrs)[0]; gest.sx = ptrs[k].x; gest.sy = ptrs[k].y; gest.tx = view.tx; gest.ty = view.ty; }
}
canvas.addEventListener('pointerup', endPtr); canvas.addEventListener('pointercancel', endPtr);
/* updateMode() is called in pfiStart(), after the city data exists */
upBtn.addEventListener('click', function () {
  if (selMon) { toggleMon(selMon); return; }
  if (selected) upgradeTower(selected);
});
sellBtn.addEventListener('click', function () { if (selected) sellTower(selected); });
function saveSet() { var d = menuRead(); d.snd = sndOn; d.mus = musPref; d.sfxV = Math.round(sfxVol * 100); d.musV = Math.round(musVol * 100); menuWrite(d); }
function toggleSfx() { sndOn = !sndOn; window.__sndOn = sndOn; setBtn(sndBtn, '', '', sndOn ? 'on' : 'off'); saveSet(); if (sndOn) sfx('click', 0); else if (typeof spSync === 'function') spSync(); }
sndBtn.addEventListener('click', toggleSfx);
/* one song per stage: Circo Massimo = stornello, Centro = swing, Fori = the only romantic one, Colosseo = tarantella */
var musPref = SETV.mus !== false, musGesture = false;
function stageSong() { return STAGE_SONG[stageIdx] || 'stornello'; }
function songName(k) { for (var i = 0; i < MUSICHE.length; i++) if (MUSICHE[i][0] === k) return MUSICHE[i][1]; return k; }
function musApply(announce) {
  if (!musPref) { SND.musicStop(); musIdx = 0; setBtn(musBtn,'Music: ','Mus ','off'); return; }
  SND.setTrack(stageSong()); musIdx = 1;
  if (musGesture && !paused) { if (SND.musicIsOn()) SND.musicStop(); SND.musicStart(); }
  setBtn(musBtn,'Music: ','Mus ','on'); saveSet(); if (announce) flash('Music: ' + songName(stageSong()));
}
window.__musApply = musApply;
document.addEventListener('pointerdown', function () { if (!musGesture) { musGesture = true; if (musPref && !SND.musicIsOn() && !paused) { SND.setTrack(stageSong()); SND.musicStart(); } } }, true);
musBtn.addEventListener('click', function () {
  musPref = !musPref; musGesture = true; musApply(true); if (!musPref) { flash('Music off.'); saveSet(); }
});
var setBtnEl = $('setBtn'), setPanel = $('setPanel'), spSnd = $('spSnd'), spMus = $('spMus'), spSndV = $('spSndV'), spMusV = $('spMusV'), spWasPaused = false;
function spSync() { spSnd.setAttribute('aria-pressed', sndOn ? 'true' : 'false'); spMus.setAttribute('aria-pressed', musPref ? 'true' : 'false'); spSndV.value = Math.round(sfxVol * 100); spMusV.value = Math.round(musVol * 100); }
function spOpen() {
  if (!setPanel.hidden || over) return;
  spWasPaused = paused; if (!paused) setPaused(true);
  if (musWasOn && musPref && musGesture) SND.musicResume();
  spSync(); setPanel.hidden = false;
}
function spClose() {
  setPanel.hidden = true;
  if (spWasPaused) { if (SND.musicIsOn()) SND.musicStop(); } else setPaused(false);
}
setBtnEl.addEventListener('click', spOpen); $('spClose').addEventListener('click', spClose);
setPanel.addEventListener('click', function (e) { if (e.target === setPanel) spClose(); });
spSnd.addEventListener('click', function () { toggleSfx(); spSync(); });
spMus.addEventListener('click', function () {
  musPref = !musPref; musGesture = true; musApply(false); saveSet();
  if (musPref && paused) { SND.setTrack(stageSong()); if (!SND.musicIsOn()) SND.musicStart(); musWasOn = true; }
  spSync();
});
spSndV.addEventListener('input', function () { sfxVol = spSndV.value / 100; SND.setSfxVol(sfxVol); window.__sfxV = sfxVol; });
spSndV.addEventListener('change', function () { saveSet(); if (sndOn) sfx('click', 0); });
spMusV.addEventListener('input', function () { musVol = spMusV.value / 100; SND.setMusVol(musVol); });
spMusV.addEventListener('change', saveSet);
setBtn(sndBtn, '', '', sndOn ? 'on' : 'off');
waveBtn.addEventListener('click', startWave);
var fsBtn = $('fsBtn');
function setImm(on) { document.body.classList.toggle('imm', on); fsBtn.textContent = on ? 'Exit full screen' : 'Full screen'; if (on) window.scrollTo(0, 1); }
fsBtn.addEventListener('click', function () {
  var on = !document.body.classList.contains('imm'), de = document.documentElement;
  setImm(on);
  try { if (on && de.requestFullscreen) de.requestFullscreen().catch(function () {}); else if (!on && document.fullscreenElement) document.exitFullscreen(); } catch (e) {}
});
document.addEventListener('fullscreenchange', function () { if (!document.fullscreenElement && document.body.classList.contains('imm')) setImm(false); });
speedBtn.addEventListener('click', function () { gameSpeed = gameSpeed === 1 ? 2 : 1; updSpeed(); });
playBtn.addEventListener('click', function () { setPaused(false); });
pauseBtn.addEventListener('click', function () { setPaused(true); });
document.addEventListener('visibilitychange', function () { if (document.hidden && !over) setPaused(true); });
function goHome() { location.href = 'index.html'; }
$('homeBtn').addEventListener('click', function () { if (over || confirm_home()) goHome(); });
var homeArm = 0;
function confirm_home() { var n = Date.now(); if (n - homeArm < 2500) return true; homeArm = n; flash('Tap Home again to leave this stage.'); return false; }
$('ovHome').addEventListener('click', goHome);
$('ovFund').addEventListener('click', function () { var fb = fundBest(); if (!fb) return; var d = menuRead(); d.fund[fb[0]] = Math.max(0, (d.fund[fb[0]] | 0) - 1); menuWrite(d); pendingFund = Math.min(FUND_CAP, fb[1]); reset(); hud(); });
ovBtn.addEventListener('click', function () { if (nextStage) { loadStage(stageIdx + 1); hud(); return; } reset(); hud(); });
document.addEventListener('keydown', function (ev) {
  if (ev.key >= '1' && ev.key <= '5') { if (wheelCell && !wheelTower) wheelBuild(ORDER[+ev.key - 1]); else chooseBuild(ORDER[+ev.key - 1]); }
  else if (ev.key === ' ') { ev.preventDefault(); startWave(); }
  else if (ev.key === 'p' || ev.key === 'P') setPaused(!paused);
  else if ((ev.key === 'v' || ev.key === 'V' || ev.key === 'Delete') && selected) sellBtn.click();
  else if (ev.key === 'Escape') { closeWheel(); build = null; selected = null; selMon = null; say(''); lastHud = ''; refreshInfo(); }
});

/* ---------- Stile fumetto: aiuti di disegno ---------- */
function ol(g, w) { g.strokeStyle = OUT; g.lineWidth = (w == null ? 2.5 : w) * 0.7; g.lineJoin = 'round'; g.lineCap = 'round'; }
function FR(g, x, y, w, h, fill, lw) { g.fillStyle = fill; g.fillRect(x, y, w, h); if (lw !== 0) { ol(g, lw); g.strokeRect(x, y, w, h); } }
function FC(g, x, y, r, fill, lw) { g.fillStyle = fill; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); if (lw !== 0) { ol(g, lw); g.stroke(); } }
function FE(g, x, y, rx, ry, fill, lw) { g.fillStyle = fill; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, TAU); g.fill(); if (lw !== 0) { ol(g, lw); g.stroke(); } }
function FP(g, p, fill, lw) {
  g.beginPath(); g.moveTo(p[0][0], p[0][1]);
  for (var i = 1; i < p.length; i++) g.lineTo(p[i][0], p[i][1]);
  g.closePath(); g.fillStyle = fill; g.fill(); if (lw !== 0) { ol(g, lw); g.stroke(); }
}
function RR(g, x, y, w, h, r, fill, lw) {
  g.beginPath(); g.moveTo(x + r, y); g.lineTo(x + w - r, y); g.quadraticCurveTo(x + w, y, x + w, y + r);
  g.lineTo(x + w, y + h - r); g.quadraticCurveTo(x + w, y + h, x + w - r, y + h); g.lineTo(x + r, y + h);
  g.quadraticCurveTo(x, y + h, x, y + h - r); g.lineTo(x, y + r); g.quadraticCurveTo(x, y, x + r, y); g.closePath();
  g.fillStyle = fill; g.fill(); if (lw !== 0) { ol(g, lw); g.stroke(); }
}
function arch(g, x, yBase, w, hStraight, fill, lw) {
  g.beginPath(); g.moveTo(x, yBase); g.lineTo(x, yBase - hStraight); g.arc(x + w / 2, yBase - hStraight, w / 2, Math.PI, 0); g.lineTo(x + w, yBase); g.closePath();
  g.fillStyle = fill; g.fill(); if (lw !== 0) { ol(g, lw); g.stroke(); }
}
function strokePath(g, w, color) {
  g.beginPath(); g.moveTo(pts[0].x, pts[0].y);
  for (var i = 1; i < pts.length; i++) g.lineTo(pts[i].x, pts[i].y);
  g.strokeStyle = color; g.lineWidth = w; g.lineJoin = 'round'; g.lineCap = 'butt'; g.stroke();
}


/* ---------- Percorsi a segmenti e pittura comune dei quadri ---------- */
function polyPath(cells) {
  return function () { return cells.map(function (c) { return { x: (c[0] + 0.5) * CELL, y: (c[1] + 0.5) * CELL }; }); };
}
var HC = ['#e8b88a', '#ecd09e', '#dc9a78', '#f0dcae'];
function house(g, b) {
  var x = b.c * CELL + 3, y = b.r * CELL + 3, w = b.w * CELL - 6, h = b.h * CELL - 6, i, j;
  g.fillStyle = 'rgba(60,40,20,0.14)'; g.fillRect(x + 3, y + 4, w, h);
  FR(g, x, y, w, h, HC[(b.i || 0) % HC.length], 1.6);
  var rh = h > 50 ? 15 : 11;
  FR(g, x, y, w, rh, '#d9795a', 1.6);
  g.strokeStyle = 'rgba(120,50,30,0.45)'; g.lineWidth = 1;
  for (i = x + 7; i < x + w - 2; i += 9) { g.beginPath(); g.moveTo(i, y + 1); g.lineTo(i, y + rh - 1); g.stroke(); }
  for (j = y + rh + 8; j < y + h - 8; j += 17) {
    for (i = x + 9; i < x + w - 12; i += 17) { FR(g, i, j, 7, 10, '#5a4636', 0.8); FR(g, i - 2, j, 2, 10, '#6aa07a', 0); FR(g, i + 7, j, 2, 10, '#6aa07a', 0); }
  }
}
function ruinBlock(g, b) {
  var x = b.c * CELL + 3, y = b.r * CELL + 3, w = b.w * CELL - 6, h = b.h * CELL - 6, i;
  RR(g, x, y, w, h, 6, '#e8dec4', 1.4);
  for (i = 0; x + 8 + i * 16 < x + w - 12; i++) {
    var hh = 8 + ((i * 7 + b.c * 3) % 14);
    FR(g, x + 8 + i * 16, y + h - 6 - hh, 7, hh, '#d6c9a6', 1.2);
  }
  if (h >= 40) FE(g, x + w / 2, y + 12, 14, 4, '#d6c9a6', 1.2);
}
function strokePts(g, list, w, color) {
  g.beginPath(); g.moveTo(list[0].x, list[0].y);
  for (var i = 1; i < list.length; i++) g.lineTo(list[i].x, list[i].y);
  g.strokeStyle = color; g.lineWidth = w; g.lineJoin = 'round'; g.lineCap = 'butt'; g.stroke();
}
function drawStructures(g) {
  (stage.starts || []).concat(stage.goals || []).forEach(function (o) {
    var x0 = o.c * CELL, y0 = o.r * CELL, w = o.w * CELL, h = o.h * CELL, cx = x0 + w / 2, cy = y0 + h / 2;
    g.fillStyle = 'rgba(0,0,0,0.2)'; g.beginPath(); g.ellipse(cx + 2, y0 + h - 4, w / 2 - 4, 6, 0, 0, TAU); g.fill();
    MONDRAW[o.key](g, x0, y0, w, h, cx, cy);
    g.font = '700 10px "DM Sans", sans-serif'; g.textAlign = 'center'; g.lineWidth = 3; g.lineJoin = 'round';
    var ly = y0 > 18 ? y0 - 5 : y0 + h + 12;
    var tw2 = g.measureText(o.name.toUpperCase()).width / 2 + 8, lx = Math.max(tw2, Math.min(W - tw2, cx + (o.lx || 0)));
    g.strokeStyle = 'rgba(255,255,255,0.92)'; g.strokeText(o.name.toUpperCase(), lx, ly);
    g.fillStyle = '#4a3d2e'; g.fillText(o.name.toUpperCase(), lx, ly);
  });
  if (!stage.goals) return;
  PS.forEach(function (P) {
    var n = P.pts.length, last = P.pts[n - 1], prev = P.pts[n - 2], ang = Math.atan2(last.y - prev.y, last.x - prev.x), q;
    for (q = 0; q < 3; q++) {
      var dd = P.total - (8 + q * 13), sg = P.segs[P.segs.length - 1], z;
      for (z = 0; z < P.segs.length; z++) if (dd <= P.segs[z].start + P.segs[z].len) { sg = P.segs[z]; break; }
      var tt = Math.max(0, Math.min(1, (dd - sg.start) / sg.len)), a3 = Math.atan2(sg.b.y - sg.a.y, sg.b.x - sg.a.x);
      g.save(); g.translate(sg.a.x + (sg.b.x - sg.a.x) * tt, sg.a.y + (sg.b.y - sg.a.y) * tt); g.rotate(a3);
      FP(g, [[-5, -8], [5, 0], [-5, 8]], '#d6403a', 1.6); g.restore();
    }
  });
}
function paintCommon(g, o) {
  var BR = '#6b5a45', seed = 17, i, k, t, x, y;
  function rnd() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
  g.fillStyle = o.ground; g.fillRect(0, 0, W, H);
  g.fillStyle = 'rgba(120,100,60,0.13)';
  for (i = 0; i < 240; i++) { g.beginPath(); g.arc(rnd() * W, rnd() * H, 0.8 + rnd() * 1.2, 0, TAU); g.fill(); }
  if (o.tuft) {
    for (i = 0; i < 16; i++) { g.fillStyle = 'rgba(130,170,90,0.26)'; g.beginPath(); g.ellipse(rnd() * W, rnd() * H, 14 + rnd() * 18, 7 + rnd() * 9, 0, 0, TAU); g.fill(); }
    g.lineCap = 'round'; g.lineWidth = 1.2; g.strokeStyle = 'rgba(90,140,70,0.45)';
    for (i = 0; i < 50; i++) { x = rnd() * W; y = rnd() * H; g.beginPath(); g.moveTo(x - 2, y); g.lineTo(x - 1, y - 4); g.moveTo(x, y); g.lineTo(x, y - 5); g.moveTo(x + 2, y); g.lineTo(x + 1, y - 4); g.stroke(); }
  }
  if (o.before) o.before(g);
  // strade: prima tutti i bordi, poi tutti i riempimenti, cosi gli incroci restano puliti
  PS.forEach(function (P) { strokePts(g, P.pts, CELL - 2, BR); });
  PS.forEach(function (P) { strokePts(g, P.pts, CELL - 6, o.road.fill); });
  PS.forEach(function (P) {
    P.segs.forEach(function (s) {
      var m = Math.floor(s.len / 6), ux = -(s.b.y - s.a.y) / s.len, uy = (s.b.x - s.a.x) / s.len;
      for (var q = 0; q < m; q++) {
        t = rnd(); var off = (rnd() - 0.5) * (CELL - 14);
        g.fillStyle = o.road.specks[q % 2];
        g.beginPath(); g.ellipse(s.a.x + (s.b.x - s.a.x) * t + ux * off, s.a.y + (s.b.y - s.a.y) * t + uy * off, 2.6, 1.7, 0, 0, TAU); g.fill();
      }
    });
  });
  // percorsi a puntini
  PS.forEach(function (P, pi) {
    var upto = o.joins && o.joins[pi] != null ? o.joins[pi] + 1 : P.pts.length;
    g.beginPath(); g.moveTo(P.pts[0].x, P.pts[0].y);
    for (var q = 1; q < upto; q++) g.lineTo(P.pts[q].x, P.pts[q].y);
    g.strokeStyle = '#d6403a'; g.lineWidth = 3.2; g.lineCap = 'round'; g.lineJoin = 'round';
    g.setLineDash([0.1, 9]); g.stroke(); g.setLineDash([]);
  });
  // frecce di ingresso (una per percorso) e di uscita
  function chev(cx, cy, dir) { FP(g, dir > 0 ? [[cx - 5, cy - 8], [cx + 5, cy], [cx - 5, cy + 8]] : [[cx + 5, cy - 8], [cx - 5, cy], [cx + 5, cy + 8]], '#d6403a', 1.6); }
  if (!stage.starts) PS.forEach(function (P) { for (var q = 0; q < 3; q++) chev(12 + q * 13, P.pts[0].y, 1); });
  if (!o.noExit && !stage.goals) {
    var last = pts[pts.length - 1], prev = pts[pts.length - 2], dirEnd = last.x > prev.x ? 1 : -1;
    for (i = 0; i < 3; i++) chev((dirEnd > 0 ? W - 12 : 12) - dirEnd * i * 13, last.y, dirEnd);
  }
  drawStructures(g);
  if (o.after) o.after(g);
  stage.trees.forEach(function (p) { pine(g, (p[0] + 0.5) * CELL, (p[1] + 0.5) * CELL + 2); });
  // segnaposto sul percorso
  (o.pins || [{ pi: 0, f: 0.13, l: '1' }, { pi: 0, f: 0.5, l: '2' }, { pi: 0, f: 0.9, l: '3' }]).forEach(function (q) {
    var p = posAt(PS[q.pi].total * q.f, q.pi);
    g.fillStyle = '#d6403a'; g.beginPath(); g.moveTo(p.x, p.y + 1); g.lineTo(p.x - 6, p.y - 12); g.lineTo(p.x + 6, p.y - 12); g.closePath(); g.fill();
    g.beginPath(); g.arc(p.x, p.y - 19, 10, 0, TAU); g.fill(); g.strokeStyle = '#ffffff'; g.lineWidth = 2; g.stroke();
    g.fillStyle = '#ffffff'; g.font = '700 12px "DM Sans", sans-serif'; g.textAlign = 'center'; g.fillText(q.l, p.x, p.y - 14.8);
  });
  // bussola
  var dc = stage.deco[0], bx = (dc[0] + 0.5) * CELL, by = (dc[1] + 0.5) * CELL + 2;
  FC(g, bx, by, 17, '#f7f0dc', 2); FC(g, bx, by, 13, '#f7f0dc', 1);
  FP(g, [[bx, by - 14], [bx + 4.5, by], [bx - 4.5, by]], '#d6403a', 1.2);
  FP(g, [[bx, by + 14], [bx + 4.5, by], [bx - 4.5, by]], '#9a8f7a', 1.2);
  g.fillStyle = '#4a3d2e'; g.font = '700 9px "DM Sans", sans-serif'; g.textAlign = 'center'; g.fillText('N', bx, by - 20);
  // segni delle caselle libere
  g.strokeStyle = 'rgba(107,90,69,0.32)'; g.lineWidth = 1.5; g.lineCap = 'round';
  for (var c = 0; c < COLS; c++) {
    for (var r = 0; r < ROWS; r++) {
      continue; /* grid marks removed: free placement */
      var x0 = c * CELL, y0 = r * CELL, a = 4, l = 6;
      g.beginPath();
      g.moveTo(x0 + a, y0 + a + l); g.lineTo(x0 + a, y0 + a); g.lineTo(x0 + a + l, y0 + a);
      g.moveTo(x0 + CELL - a - l, y0 + a); g.lineTo(x0 + CELL - a, y0 + a); g.lineTo(x0 + CELL - a, y0 + a + l);
      g.moveTo(x0 + a, y0 + CELL - a - l); g.lineTo(x0 + a, y0 + CELL - a); g.lineTo(x0 + a + l, y0 + CELL - a);
      g.moveTo(x0 + CELL - a - l, y0 + CELL - a); g.lineTo(x0 + CELL - a, y0 + CELL - a); g.lineTo(x0 + CELL - a, y0 + CELL - a - l);
      g.stroke();
    }
  }
  g.strokeStyle = BR; g.lineWidth = 3; g.strokeRect(3, 3, W - 6, H - 6);
  g.lineWidth = 1; g.strokeRect(8, 8, W - 16, H - 16);
}

/* ---------- Disegno dei monumenti dei nuovi quadri ---------- */
var MD = { W1: '#f4ecd6', W2: '#dccfae', DK: '#5a4636', B1: '#e0906c', B2: '#c97a58', GOLD: '#e8b84a', WATER: '#a5d4ee' };
var MONDRAW = {
  pantheon: function (g, x0, y0, w, h, cx) {
    g.beginPath(); g.arc(cx, y0 + 40, 30, Math.PI, 0); g.closePath(); g.fillStyle = '#b3bfae'; g.fill(); ol(g, 2.4); g.stroke();
    FC(g, cx, y0 + 18, 3.5, MD.DK, 1);
    FP(g, [[x0 + 4, y0 + 52], [cx, y0 + 38], [x0 + w - 4, y0 + 52]], MD.W2, 2);
    FR(g, x0 + 8, y0 + 52, w - 16, 32, MD.W1, 2);
    for (var i = 0; i < 6; i++) FR(g, x0 + 12 + i * 14, y0 + 54, 5, 28, MD.W2, 1.2);
    FR(g, x0 + 4, y0 + 84, w - 8, 6, MD.W2, 1.8);
  },
  navona: function (g, x0, y0, w, h, cx, cy) {
    FE(g, cx, cy + 2, 42, 38, '#e9dcc0', 2); FE(g, cx, cy + 2, 34, 30, MD.WATER, 1.4);
    g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = 1.4; g.lineCap = 'round';
    g.beginPath(); g.arc(cx, cy + 4, 24, 0.3, 1.2); g.stroke(); g.beginPath(); g.arc(cx, cy + 4, 24, 3.4, 4.3); g.stroke();
    FE(g, cx, cy + 4, 9, 6, '#d9ccb0', 1.4);
    FP(g, [[cx - 3, cy + 2], [cx - 2, cy - 16], [cx, cy - 22], [cx + 2, cy - 16], [cx + 3, cy + 2]], '#e8957c', 1.4);
    [[-17, -9], [17, -9], [-17, 13], [17, 13]].forEach(function (d) { FC(g, cx + d[0], cy + d[1], 3.4, MD.W1, 1.2); });
  },
  colonna: function (g, x0, y0, w, h, cx) {
    FR(g, cx - 12, y0 + 80, 24, 10, MD.W2, 1.5); FR(g, cx - 8, y0 + 22, 16, 58, MD.W1, 1.8);
    g.strokeStyle = 'rgba(107,90,69,0.6)'; g.lineWidth = 1.3; g.lineCap = 'round';
    for (var i = 0; i < 6; i++) { g.beginPath(); g.moveTo(cx - 8, y0 + 28 + i * 9); g.lineTo(cx + 8, y0 + 24 + i * 9); g.stroke(); }
    FR(g, cx - 11, y0 + 14, 22, 8, MD.W2, 1.5); FC(g, cx, y0 + 8, 6, '#a8803f', 1.4);
  },
  altare: function (g, x0, y0, w, h, cx) {
    FR(g, x0 + 4, y0 + 30, w - 8, 60, '#f6f3ea', 2); FR(g, x0 + 10, y0 + 16, w - 20, 16, '#faf8f1', 2);
    for (var i = 0; i < 13; i++) FR(g, x0 + 12 + i * 9.6, y0 + 34, 4, 38, '#dcd5c2', 1);
    for (i = 0; i < 4; i++) FR(g, cx - 30 + i * 4, y0 + 74 + i * 4, 60 - i * 8, 4, '#e1dac8', 1.2);
    FR(g, x0 + 14, y0 + 6, 14, 11, MD.GOLD, 1.4); FR(g, x0 + w - 28, y0 + 6, 14, 11, MD.GOLD, 1.4); FR(g, cx - 7, y0 + 3, 14, 15, MD.GOLD, 1.4);
  },
  castel: function (g, x0, y0, w, h, cx) {
    FR(g, x0 + 10, y0 + 58, w - 20, 30, '#d9b48a', 2);
    g.fillStyle = MD.DK; for (var i = 0; i < 6; i++) g.fillRect(x0 + 14 + i * 12, y0 + 56, 6, 4);
    FC(g, cx, y0 + 44, 28, '#e6c9a2', 2.2); FC(g, cx, y0 + 44, 19, '#d9b48a', 1.4); FC(g, cx, y0 + 44, 9, '#c99a6e', 1.4);
    FR(g, cx - 1.5, y0 + 8, 3, 14, MD.DK, 0);
    FP(g, [[cx - 9, y0 + 14], [cx, y0 + 19], [cx + 9, y0 + 14], [cx, y0 + 7]], MD.GOLD, 1.2);
  },
  spagna: function (g, x0, y0, w, h, cx) {
    FP(g, [[x0 + 10, y0 + 88], [x0 + w - 10, y0 + 88], [x0 + w - 26, y0 + 34], [x0 + 26, y0 + 34]], '#f0e6cc', 2);
    g.strokeStyle = 'rgba(107,90,69,0.5)'; g.lineWidth = 1.1;
    for (var i = 0; i < 7; i++) {
      var t = i / 7, yy = y0 + 40 + i * 7, inset = 26 - 16 * (yy - y0 - 34) / 54;
      g.beginPath(); g.moveTo(x0 + inset, yy); g.lineTo(x0 + w - inset, yy); g.stroke();
    }
    FR(g, cx - 20, y0 + 14, 40, 22, '#e9c9a0', 2); FR(g, cx - 24, y0 + 8, 10, 28, '#e9c9a0', 1.8); FR(g, cx + 14, y0 + 8, 10, 28, '#e9c9a0', 1.8);
    FP(g, [[cx - 22, y0 + 8], [cx - 19, y0 + 2], [cx - 16, y0 + 8]], '#d9795a', 1.2); FP(g, [[cx + 16, y0 + 8], [cx + 19, y0 + 2], [cx + 22, y0 + 8]], '#d9795a', 1.2);
  },
  massenzio: function (g, x0, y0, w, h, cx) {
    FR(g, x0 + 6, y0 + 20, w - 12, 68, MD.B1, 2.2); FR(g, x0 + 6, y0 + 14, w - 12, 8, MD.B2, 2.2);
    for (var i = 0; i < 3; i++) arch(g, x0 + 14 + i * 44, y0 + 88, 36, 30, MD.DK, 2);
    FP(g, [[x0 + 6, y0 + 14], [x0 + 20, y0 + 8], [x0 + 28, y0 + 14]], MD.B2, 1.4);
  },
  mercati: function (g, x0, y0, w, h, cx) {
    g.beginPath(); g.moveTo(x0 + 8, y0 + 90); g.arc(cx, y0 + 90, 60, Math.PI, 0); g.closePath(); g.fillStyle = MD.B1; g.fill(); ol(g, 2.4); g.stroke();
    g.beginPath(); g.moveTo(x0 + 30, y0 + 90); g.arc(cx, y0 + 90, 38, Math.PI, 0); g.closePath(); g.fillStyle = MD.B2; g.fill(); ol(g, 1.6); g.stroke();
    [-2.6, -2.15, -1.57, -1.0, -0.55].forEach(function (a) { FR(g, cx + Math.cos(a) * 49 - 3.5, y0 + 90 + Math.sin(a) * 49 - 4, 7, 9, MD.DK, 1); });
    [-2.5, -2.05, -1.57, -1.1, -0.65].forEach(function (a) { FR(g, cx + Math.cos(a) * 27 - 3, y0 + 90 + Math.sin(a) * 27 - 3, 6, 7, MD.DK, 0.8); });
  },
  tempio: function (g, x0, y0, w, h, cx) {
    FR(g, x0 + 8, y0 + 22, w - 16, 20, MD.W1, 2);
    FP(g, [[x0 + 4, y0 + 24], [cx, y0 + 8], [x0 + w - 4, y0 + 24]], '#e9dfc4', 2);
    var n = Math.round((w - 16) / 14);
    for (var i = 0; i < n; i++) FR(g, x0 + 11 + i * ((w - 26) / Math.max(1, n - 1)), y0 + 24, 5, 18, MD.W2, 1.2);
    FR(g, x0 + 4, y0 + 42, w - 8, 4, MD.W2, 1.5);
  },
  meta: function (g, x0, y0, w, h, cx) {
    FP(g, [[cx - 12, y0 + 40], [cx - 6, y0 + 14], [cx, y0 + 6], [cx + 6, y0 + 14], [cx + 12, y0 + 40]], MD.B1, 2);
    FE(g, cx, y0 + 40, 16, 6, MD.WATER, 1.5);
  },
  rovine: function (g, x0, y0, w, h, cx) {
    FP(g, [[x0 + 8, y0 + 88], [x0 + 8, y0 + 40], [x0 + 24, y0 + 34], [x0 + 34, y0 + 46], [x0 + 54, y0 + 32], [x0 + 70, y0 + 44], [x0 + w - 8, y0 + 38], [x0 + w - 8, y0 + 88]], MD.B1, 2);
    for (var i = 0; i < 3; i++) arch(g, x0 + 16 + i * 24, y0 + 88, 16, 16, MD.DK, 1.8);
    g.fillStyle = '#d6c9a6'; g.fillRect(x0 + 12, y0 + 90, 8, 3); g.fillRect(x0 + 60, y0 + 91, 12, 3);
  },
  tribuna: function (g, x0, y0, w, h, cx) {
    var crowd = ['#e8a0a0', '#9cc0e0', '#f1d78a', '#ffffff', '#b2d8a0', '#d7b0e0'], i, j;
    FR(g, x0 + 5, y0 + 26, w - 10, h - 34, '#e9dcc0', 2);
    for (i = 0; i < 4; i++) {
      FR(g, x0 + 9, y0 + 44 + i * 21, w - 18, 15, i % 2 ? '#f4ecd6' : '#dccfae', 1.3);
      for (j = 0; j < 5; j++) FC(g, x0 + 18 + j * ((w - 36) / 4), y0 + 49 + i * 21, 2.6, crowd[(i * 2 + j) % crowd.length], 0.8);
    }
    FP(g, [[x0 + 1, y0 + 30], [x0 + w - 1, y0 + 30], [x0 + w - 7, y0 + 8], [x0 + 7, y0 + 8]], '#d6403a', 2);
    for (i = 1; i < 4; i++) { g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = 3; g.beginPath(); g.moveTo(x0 + 7 + (w - 14) * i / 4 - (i * 1.5), y0 + 9); g.lineTo(x0 + 1 + (w - 2) * i / 4, y0 + 29); g.stroke(); }
    FR(g, x0 + 3, y0 + 3, w - 6, 7, MD.GOLD, 1.6);
    FR(g, x0 + 5, y0 + 30, 4, h - 38, MD.W2, 1.2); FR(g, x0 + w - 9, y0 + 30, 4, h - 38, MD.W2, 1.2);
    FR(g, cx - 1.5, y0 - 12, 3, 16, MD.DK, 0.8); FP(g, [[cx + 1.5, y0 - 12], [cx + 15, y0 - 8], [cx + 1.5, y0 - 4]], '#d6403a', 1.2);
  },
  colosseo: function (g, x0, y0, w, h, cx, cy) {
    FE(g, cx, cy + 2, w / 2 - 6, h / 2 - 6, '#efe3c6', 2.4);
    FE(g, cx, cy + 2, w / 2 - 26, h / 2 - 24, MD.W2, 1.6);
    FE(g, cx, cy + 2, w / 2 - 46, h / 2 - 42, '#e8c27a', 1.6);
    g.fillStyle = MD.DK;
    for (var i = 0; i < 26; i++) {
      var a = i / 26 * TAU, ex = cx + Math.cos(a) * (w / 2 - 15), ey = cy + 2 + Math.sin(a) * (h / 2 - 15);
      g.beginPath(); g.ellipse(ex, ey, 2.6, 3.4, a, 0, TAU); g.fill();
    }
    g.strokeStyle = 'rgba(107,90,69,0.55)'; g.lineWidth = 1;
    for (i = -2; i <= 2; i++) { g.beginPath(); g.moveTo(cx + i * 10, cy - 14); g.lineTo(cx + i * 10, cy + 18); g.stroke(); }
  }
};

/* ---------- Disegno dinamico ---------- */
function rnd01(seed, k) { var v = Math.sin(seed * 12.9898 + k * 78.233) * 43758.5453; return v - Math.floor(v); }
MONDRAW.bidone = function (g, x0, y0, w, h, cx, cy) {
  /* overflowing wheelie bin: bags spilling out, a banana peel on the ground, flies */
  FE(g, cx, y0 + 43, 17, 4, 'rgba(0,0,0,0.18)', 0);
  FE(g, x0 + 8, y0 + 41, 6, 3.6, '#2f3a33', 1.3); FE(g, x0 + 40, y0 + 40, 5, 3.2, '#e9e4d3', 1.3); FE(g, x0 + 33, y0 + 45, 4.5, 1.8, '#f2c14e', 1.1);
  FP(g, [[x0 + 9, y0 + 20], [x0 + 39, y0 + 20], [x0 + 43, y0 + 10], [x0 + 13, y0 + 9]], '#2f6f45', 1.8);
  FC(g, cx - 8, y0 + 15, 6.5, '#2f3a33', 1.6); FC(g, cx + 3, y0 + 12, 8, '#e9e4d3', 1.6); FC(g, cx + 11, y0 + 17, 5.5, '#55684f', 1.4);
  FP(g, [[x0 + 11, y0 + 19], [x0 + 37, y0 + 19], [x0 + 35, y0 + 41], [x0 + 13, y0 + 41]], '#3f8a57', 2);
  FR(g, x0 + 15, y0 + 25, 18, 2.2, 'rgba(0,0,0,0.2)', 0); FR(g, x0 + 16, y0 + 31, 16, 2.2, 'rgba(0,0,0,0.2)', 0);
  FC(g, x0 + 14, y0 + 42, 2.4, OUT, 0); FC(g, x0 + 34, y0 + 42, 2.4, OUT, 0);
  var fl = (typeof gclock === 'number' ? gclock : 0) * 6;
  [[0, 0], [2.1, 1.3], [4.2, 2.6]].forEach(function (f) { FC(g, cx + 14 + Math.cos(fl + f[0]) * 5, y0 + 4 + Math.sin(fl * 1.3 + f[1]) * 3, 1.1, OUT, 0); });
};
MONDRAW.cantiere = function (g, x0, y0, w, h, cx, cy) {
  FR(g, x0 + 9, y0 + 29, 3, 12, OUT, 0); FR(g, x0 + 30, y0 + 29, 3, 12, OUT, 0);
  FR(g, x0 + 6, y0 + 20, 36, 10, '#f4f1e6', 2);
  for (var i = 0; i < 4; i++) FP(g, [[x0 + 8 + i * 9, y0 + 30], [x0 + 13 + i * 9, y0 + 21], [x0 + 17 + i * 9, y0 + 21], [x0 + 12 + i * 9, y0 + 30]], '#f08a24', 0);
  FR(g, x0 + 6, y0 + 20, 36, 10, 'rgba(0,0,0,0)', 2);
  FP(g, [[cx - 7, y0 + 18], [cx, y0 + 6], [cx + 7, y0 + 18]], '#f2c14e', 1.8);
  g.fillStyle = OUT; g.font = '700 9px "DM Sans", sans-serif'; g.textAlign = 'center'; g.fillText('!', cx, y0 + 16);
  FP(g, [[x0 + 31, y0 + 42], [x0 + 36, y0 + 30], [x0 + 41, y0 + 42]], '#f08a24', 1.8); FR(g, x0 + 29, y0 + 42, 14, 3, '#f4f1e6', 1.5);
};
MONDRAW.bancarella = function (g, x0, y0, w, h, cx, cy) {
  FR(g, x0 + 7, y0 + 17, 3, 24, OUT, 0); FR(g, x0 + 38, y0 + 17, 3, 24, OUT, 0);
  FR(g, x0 + 8, y0 + 31, 32, 10, '#c9945a', 2);
  FR(g, x0 + 12, y0 + 25, 6, 6, '#8cc9e8', 1); FR(g, x0 + 21, y0 + 24, 5, 7, '#f2c14e', 1); FR(g, x0 + 29, y0 + 26, 6, 5, '#e8957c', 1);
  for (var i = 0; i < 6; i++) FR(g, x0 + 6 + i * 6, y0 + 8, 6, 10, i % 2 ? '#f4f1e6' : '#d6403a', 0);
  ol(g, 2); g.strokeRect(x0 + 6, y0 + 8, 36, 10);
};
MONDRAW.muretto = function (g, x0, y0, w, h, cx, cy) {
  FR(g, x0 + 4, y0 + 18, w - 8, 20, '#d8c9a5', 2.2); FR(g, x0 + 2, y0 + 14, w - 4, 6, '#c9b894', 2);
  g.strokeStyle = 'rgba(107,90,69,0.5)'; g.lineWidth = 1;
  g.beginPath(); g.moveTo(x0 + 5, y0 + 28); g.lineTo(x0 + w - 5, y0 + 28); g.stroke();
  for (var i = 0; i < 7; i++) { g.beginPath(); g.moveTo(x0 + 12 + i * 12, y0 + 20); g.lineTo(x0 + 12 + i * 12, y0 + 28); g.stroke(); g.beginPath(); g.moveTo(x0 + 18 + i * 12, y0 + 28); g.lineTo(x0 + 18 + i * 12, y0 + 37); g.stroke(); }
  FE(g, x0 + 24, y0 + 20, 8, 4, '#3f9a58', 0); FE(g, x0 + 66, y0 + 21, 6, 3.5, '#4fae65', 0);
};
MONDRAW.motorino = function (g, x0, y0, w, h, cx, cy) {
  FC(g, cx - 13, cy + 12, 6.5, '#3b2d1d', 1.5); FC(g, cx + 13, cy + 12, 6.5, '#3b2d1d', 1.5); FC(g, cx - 13, cy + 12, 2.4, '#cdbf9c', 0); FC(g, cx + 13, cy + 12, 2.4, '#cdbf9c', 0);
  FP(g, [[cx - 13, cy + 11], [cx - 10, cy - 1], [cx + 3, cy - 1], [cx + 8, cy + 6], [cx + 14, cy + 11]], '#7fb9d6', 2);
  FR(g, cx - 9, cy - 5, 12, 4, '#3b2d1d', 1.2);
  FR(g, cx + 8, cy - 11, 2.5, 14, OUT, 0); FR(g, cx + 4, cy - 12, 9, 2.4, OUT, 0); FC(g, cx + 13, cy - 8, 2.5, '#f2c14e', 1);
};

MONDRAW.materasso = function (g, x0, y0, w, h, cx, cy) {
  FE(g, cx, y0 + 40, w * 0.42, 5, 'rgba(0,0,0,0.18)', 0);
  FP(g, [[x0 + 10, y0 + 36], [x0 + 5, y0 + 24], [x0 + w - 12, y0 + 12], [x0 + w - 6, y0 + 22], [x0 + w - 12, y0 + 34]], '#e7dfc9', 2.2);
  FP(g, [[x0 + 5, y0 + 24], [x0 + w - 12, y0 + 12], [x0 + w - 6, y0 + 22], [x0 + 10, y0 + 36]], '#f1ead6', 1.6);
  g.strokeStyle = 'rgba(107,90,69,0.55)'; g.lineWidth = 1;
  for (var i = 0; i < 4; i++) { var q = 0.2 + i * 0.2; g.beginPath(); g.moveTo(x0 + 8 + q * (w - 22), y0 + 28 - q * 12); g.lineTo(x0 + 12 + q * (w - 22), y0 + 30 - q * 12); g.stroke(); }
  FE(g, x0 + w * 0.42, y0 + 25, 9, 4, 'rgba(150,110,60,0.45)', 0); FE(g, x0 + w * 0.65, y0 + 21, 5, 2.5, 'rgba(120,90,50,0.4)', 0);
  FR(g, x0 + w - 24, y0 + 32, 5, 5, '#8a5a36', 1); FC(g, x0 + 9, y0 + 40, 2, '#6b5a45', 0);
};
MONDRAW.sacchi = function (g, x0, y0, w, h, cx, cy) {
  FE(g, cx, cy + 15, 20, 5, 'rgba(0,0,0,0.2)', 0);
  FE(g, cx - 9, cy + 6, 11, 10, '#2a2d33', 2); FE(g, cx + 9, cy + 7, 10, 9, '#33373e', 2); FE(g, cx, cy - 3, 11, 11, '#25282b', 2);
  FP(g, [[cx - 4, cy - 14], [cx, cy - 20], [cx + 4, cy - 14]], '#25282b', 1.6);
  FP(g, [[cx - 14, cy - 3], [cx - 9, cy - 8], [cx - 6, cy - 2]], '#3d424a', 0);
  FC(g, cx + 4, cy - 2, 1.6, '#8cc9e8', 0); FR(g, cx - 14, cy + 8, 5, 3, '#d6403a', 0.8); FC(g, cx + 14, cy + 3, 1.6, '#f2c14e', 0);
};

/* ---------- Cartelli dei monumenti ---------- */
var SIGNF = '700 9.5px "Bricolage Grotesque", "DM Sans", sans-serif';
function signPos(g, m) {
  g.font = SIGNF;
  var sw = Math.ceil(g.measureText(m.name).width + 14), sh = 16, ph = 8, tot = sh + ph;
  if (m.sign && Math.abs(m.sign.sw - sw) < 1) return m.sign;
  var x0 = m.c * CELL, y0 = m.r * CELL, x1 = x0 + m.w * CELL, y1 = y0 + m.h * CELL, hw = sw / 2;
  var cands = [[x1 + hw + 3, y1 - 2], [x0 - hw - 3, y1 - 2], [(x0 + x1) / 2, y1 + tot + 1], [x1 + hw + 3, y0 + tot + 2], [x0 - hw - 3, y0 + tot + 2], [(x0 + x1) / 2, y0 - 2]];
  var best = null, bs = -1;
  cands.forEach(function (c) {
    var bx0 = c[0] - hw, bx1 = c[0] + hw, by0 = c[1] - tot, by1 = c[1];
    if (bx0 < 2 || bx1 > W - 2 || by0 < 38 || by1 > H - 2) return;
    var ok = true, i, o;
    for (i = 0; i < monuments.length; i++) {
      o = monuments[i]; if (o === m || o.dead) continue;
      if (bx1 > o.c * CELL - 2 && bx0 < (o.c + o.w) * CELL + 2 && by1 > o.r * CELL - 2 && by0 < (o.r + o.h) * CELL + 2) { ok = false; break; }
      if (o.sign && bx1 > o.sign.px - o.sign.sw / 2 - 3 && bx0 < o.sign.px + o.sign.sw / 2 + 3 && by1 > o.sign.py - o.sign.sh - o.sign.ph - 3 && by0 < o.sign.py + 3) { ok = false; break; }
    }
    if (!ok) return;
    var md = 99, bad = 0, pts = [[bx0, by0], [bx1, by0], [bx0, by1], [bx1, by1], [c[0], by0], [c[0], by1], [bx0, (by0 + by1) / 2], [bx1, (by0 + by1) / 2], [c[0], (by0 + by1) / 2]];
    pts.forEach(function (q) { md = Math.min(md, distToPath(q[0], q[1])); if (blocked[Math.floor(q[0] / CELL) + ',' + Math.floor(q[1] / CELL)]) bad++; });
    var sc = Math.min(md, 34) - bad * 12; if (sc > bs + 0.01) { bs = sc; best = c; }
  });
  if (!best) best = cands[2];
  m.sign = { px: best[0], py: best[1], sw: sw, sh: sh, ph: ph };
  return m.sign;
}
function drawSign(g, m) {
  var sg = signPos(g, m), px = sg.px, py = sg.py, sw = sg.sw, sh = sg.sh, ph = sg.ph, tot = sh + ph;
  g.save();
  g.fillStyle = 'rgba(0,0,0,0.2)'; g.beginPath(); g.ellipse(px, py + 1, sw * 0.34, 2.6, 0, 0, TAU); g.fill();
  FR(g, px - sw * 0.28 - 1.5, py - ph - 1, 3, ph + 1, '#8a5a36', 1.3);
  FR(g, px + sw * 0.28 - 1.5, py - ph - 1, 3, ph + 1, '#8a5a36', 1.3);
  var gr = g.createLinearGradient(0, py - tot, 0, py - ph); gr.addColorStop(0, '#fbf4e0'); gr.addColorStop(1, '#e6d6ae');
  RR(g, px - sw / 2, py - tot, sw, sh, 3.5, gr, 1.8);
  g.strokeStyle = 'rgba(122,92,50,0.55)'; g.lineWidth = 0.8; g.strokeRect(px - sw / 2 + 2.2, py - tot + 2.2, sw - 4.4, sh - 4.4);
  [[px - sw / 2 + 3, py - tot + 3], [px + sw / 2 - 3, py - tot + 3]].forEach(function (n) { FC(g, n[0], n[1], 0.8, '#8a7a62', 0); });
  g.font = SIGNF; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#3b2d1d';
  g.fillText(m.name, px, py - tot + sh / 2 + 0.6);
  g.restore();
}
var ALARM = 25;
var TAGCOL = ['#e83f8f', '#27c4e8', '#f2d21b', '#6be04a', '#ff7a1a'];
function drawGraffiti(g, m) {
  var x0 = m.c * CELL, y0 = m.r * CELL, w = m.w * CELL, h = m.h * CELL, n = Math.max(1, Math.ceil(m.dirt * 10)), sd = m.seed * 9301 + 49297, k, q;
  function rnd() { sd = (sd * 9301 + 49297) % 233280; return sd / 233280; }
  g.save(); g.lineCap = 'round'; g.lineJoin = 'round';
  for (k = 0; k < n; k++) {
    var px = x0 + 6 + rnd() * (w - 12), py = y0 + 8 + rnd() * (h - 16);
    g.beginPath(); g.moveTo(px, py);
    for (q = 0; q < 4; q++) { px += (rnd() - 0.5) * 22; py += (rnd() - 0.5) * 16; g.lineTo(Math.max(x0 + 3, Math.min(x0 + w - 3, px)), Math.max(y0 + 3, Math.min(y0 + h - 3, py))); }
    g.strokeStyle = 'rgba(40,20,50,0.55)'; g.lineWidth = 4.4; g.stroke();
    g.strokeStyle = TAGCOL[k % TAGCOL.length]; g.lineWidth = 2.6; g.stroke();
  }
  if (m.dirt >= 1) {
    var run = m.alarm != null && m.lost < 2, fr = run ? 3 + (1 - m.alarm / ALARM) * 7 : 2, bl2 = 0.5 + 0.5 * Math.sin(gclock * fr * 2);
    g.fillStyle = 'rgba(224,48,47,' + (0.1 + 0.28 * bl2).toFixed(2) + ')'; g.fillRect(x0, y0, w, h);
    g.strokeStyle = 'rgba(224,48,47,' + (0.4 + 0.6 * bl2).toFixed(2) + ')'; g.lineWidth = 3; g.strokeRect(x0 + 1.5, y0 + 1.5, w - 3, h - 3);
    var pl = 1 + 0.12 * Math.sin(gclock * 6), cd = run ? Math.ceil(m.alarm) : 0;
    g.translate(x0 + w - 8, y0 + 8); g.scale(pl, pl);
    g.fillStyle = '#e0302f'; g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.arc(0, 0, 11, 0, TAU); g.fill(); g.stroke();
    g.fillStyle = '#fff'; g.font = '700 ' + (cd ? 13 : 12) + 'px "DM Sans", sans-serif'; g.textAlign = 'center'; g.fillText(cd ? String(cd) : '!', 0, 4.5);
  }
  g.restore();
}
function drawMonument(g, m) {
  var x0 = m.c * CELL, y0 = m.r * CELL, w = m.w * CELL, h = m.h * CELL, cx = x0 + w / 2, cy = y0 + h / 2, i, k;
  g.save();
  g.fillStyle = 'rgba(0,0,0,0.2)'; g.beginPath(); g.ellipse(cx + 2, y0 + h - 4, w / 2 - 4, 6, 0, 0, TAU); g.fill();
  if (m.key === 'obelisco') {
    FR(g, cx - 13, y0 + 38, 26, 6, '#d6ccb0', 2);
    FP(g, [[cx - 7, y0 + 38], [cx - 4, y0 + 8], [cx, y0 + 2], [cx + 4, y0 + 8], [cx + 7, y0 + 38]], '#e8957c', 2.5);
    g.strokeStyle = '#a85a43'; g.lineWidth = 1.5; g.lineCap = 'round';
    for (i = 0; i < 4; i++) { g.beginPath(); g.moveTo(cx - 2, y0 + 15 + i * 6); g.lineTo(cx + 2, y0 + 15 + i * 6); g.stroke(); }
    FP(g, [[cx - 4, y0 + 8], [cx, y0 + 2], [cx + 4, y0 + 8]], '#f2c230', 2);
  } else if (m.key === 'bocca') {
    FC(g, cx, cy + 1, 19, '#c7c1b3', 3);
    FC(g, cx, cy + 1, 14, '#dbd6c9', 1.5);
    FE(g, cx - 6, cy - 6, 3.4, 4.4, '#ffffff', 1.5); FE(g, cx + 6, cy - 6, 3.4, 4.4, '#ffffff', 1.5);
    FC(g, cx - 6, cy - 5, 1.5, OUT, 0); FC(g, cx + 6, cy - 5, 1.5, OUT, 0);
    ol(g, 2); g.beginPath(); g.moveTo(cx, cy - 4); g.lineTo(cx - 2.5, cy + 3); g.lineTo(cx + 2.5, cy + 3); g.stroke();
    FE(g, cx, cy + 10, 7, 4.2, '#2b1b16', 1.5);
  } else if (m.key === 'arco') {
    FR(g, x0 + 6, y0 + 8, w - 12, 36, '#efe3c6', 2.5);
    FR(g, x0 + 4, y0 + 4, w - 8, 8, '#d8c9a5', 2.5);
    g.strokeStyle = '#a89870'; g.lineWidth = 1.5; g.lineCap = 'round';
    for (i = 0; i < 5; i++) { g.beginPath(); g.moveTo(x0 + 18 + i * 14, y0 + 8); g.lineTo(x0 + 24 + i * 14, y0 + 8); g.stroke(); }
    FR(g, x0 + 12, y0 + 16, 6, 28, '#d8c9a5', 1.5); FR(g, x0 + w - 18, y0 + 16, 6, 28, '#d8c9a5', 1.5);
    arch(g, cx - 13, y0 + 44, 26, 16, '#3a2c24', 2.5);
  } else if (m.key === 'terme') {
    FE(g, cx, y0 + 36, 34, 26, '#c46c49', 3);
    FR(g, x0 + 6, y0 + 34, w - 12, 54, '#d6805a', 3);
    FR(g, x0 + 6, y0 + 26, w - 12, 10, '#bb6544', 3);
    g.strokeStyle = 'rgba(80,30,10,0.25)'; g.lineWidth = 1.2;
    for (i = 0; i < 2; i++) { g.beginPath(); g.moveTo(x0 + 8, y0 + 46 + i * 10); g.lineTo(x0 + w - 8, y0 + 46 + i * 10); g.stroke(); }
    for (i = 0; i < 5; i++) arch(g, x0 + 17 + i * 23, y0 + 86, 14, 16, '#3a2c24', 2);
    FR(g, cx - 1, y0 + 4, 2, 14, OUT, 0); FP(g, [[cx + 1, y0 + 4], [cx + 13, y0 + 8], [cx + 1, y0 + 12]], '#e0443a', 1.5);
  } else if (m.key === 'palatino') {
    FE(g, cx, y0 + 68, 45, 26, '#9ccf5e', 3);
    FR(g, x0 + 22, y0 + 38, 52, 26, '#efe3c6', 3);
    FP(g, [[x0 + 16, y0 + 40], [cx, y0 + 18], [x0 + 80, y0 + 40]], '#cc5c40', 3);
    for (i = 0; i < 4; i++) FR(g, x0 + 27 + i * 12, y0 + 44, 6, 20, '#d8c9a5', 1.5);
    FR(g, x0 + 14, y0 + 58, 5, 12, '#8a5a36', 1.5); FC(g, x0 + 16, y0 + 54, 8, '#2f8f4a', 2);
  } else if (MONDRAW[m.key]) { MONDRAW[m.key](g, x0, y0, w, h, cx, cy); }
  var dmg = 1 - m.hp / m.max;
  if (dmg > 0.15) {
    g.strokeStyle = 'rgba(30,25,20,0.75)'; g.lineWidth = 1.5; g.lineCap = 'round';
    var nc = Math.ceil(dmg * 8);
    for (i = 0; i < nc; i++) {
      var px = x0 + 6 + rnd01(m.seed, i * 3) * (w - 12), py = y0 + 8 + rnd01(m.seed, i * 3 + 1) * (h - 16);
      g.beginPath(); g.moveTo(px, py);
      for (k = 1; k < 4; k++) { px += (rnd01(m.seed, i * 11 + k) - 0.5) * 12; py += 4 + rnd01(m.seed, i * 13 + k) * 5; g.lineTo(px, py); }
      g.stroke();
    }
  }
  var hv = hover && hover.c >= m.c && hover.c < m.c + m.w && hover.r >= m.r && hover.r < m.r + m.h;
  if (m.marked) {
    var bl = 0.5 + 0.5 * Math.sin(gclock * 9), rr0 = Math.min(w, h) * 0.3;
    g.strokeStyle = (m.prot ? '#3b9ad9' : '#e0443a'); g.lineWidth = 2.5; g.setLineDash([7, 4]); g.lineDashOffset = -performance.now() / 60;
    g.strokeRect(x0 + 2, y0 + 2, w - 4, h - 4); g.setLineDash([]);
    g.strokeStyle = 'rgba(' + (m.prot ? '59,154,217' : '224,68,58') + ',' + (0.35 + 0.65 * bl).toFixed(2) + ')'; g.lineWidth = 3.2;
    g.beginPath(); g.arc(cx, cy, rr0 + bl * 4, 0, TAU); g.stroke();
    g.lineWidth = 2.2; g.beginPath(); g.moveTo(cx - rr0 - 8, cy); g.lineTo(cx - rr0 + 6, cy); g.moveTo(cx + rr0 - 6, cy); g.lineTo(cx + rr0 + 8, cy);
    g.moveTo(cx, cy - rr0 - 8); g.lineTo(cx, cy - rr0 + 6); g.moveTo(cx, cy + rr0 - 6); g.lineTo(cx, cy + rr0 + 8); g.stroke();
    g.fillStyle = 'rgba(' + (m.prot ? '59,154,217' : '224,68,58') + ',' + (0.3 + 0.7 * bl).toFixed(2) + ')'; g.beginPath(); g.arc(cx, cy, 3.2, 0, TAU); g.fill();
  }
  if (selMon === m) { g.strokeStyle = '#fff'; g.lineWidth = 2; g.strokeRect(x0 + 5, y0 + 5, w - 10, h - 10); }
  if (m.prot && m.dirt > 0) {
    var cw = Math.max(20, w - 12);
    g.fillStyle = 'rgba(0,0,0,0.65)'; g.fillRect(cx - cw / 2, y0 + 1, cw, 5);
    g.fillStyle = '#3b9ad9'; g.fillRect(cx - cw / 2, y0 + 1, cw * (1 - m.dirt), 5);
  }
  if (!m.prot && (m.hp < m.max || m.marked)) {
    var bw = Math.max(20, w - 12);
    g.fillStyle = 'rgba(0,0,0,0.65)'; g.fillRect(cx - bw / 2, y0 + 1, bw, 5);
    g.fillStyle = m.hp / m.max > 0.4 ? '#5fbf85' : '#e0566b'; g.fillRect(cx - bw / 2, y0 + 1, bw * m.hp / m.max, 5);
  }
  if (!m.prot && (hv || selMon === m)) {
    g.font = '700 10px "DM Sans", sans-serif'; g.textAlign = 'center'; g.lineWidth = 3; g.strokeStyle = 'rgba(0,0,0,0.7)';
    g.strokeText(m.name.toUpperCase(), cx, y0 + h - 3); g.fillStyle = '#fff'; g.fillText(m.name.toUpperCase(), cx, y0 + h - 3);
  }
  g.restore();
}
function drawTower(g, t, x, y, level, angle, alpha, tw) {
  var p = -1, fl = 1;
  if (tw) { fl = tw.flip || 1; if (tw.fireT !== undefined) { var q = (gclock - tw.fireT) / 0.5; if (q >= 0 && q <= 1) p = q; }
    if (t === 'netturbino' && tw.onMon !== undefined && gclock - tw.onMon < 0.25 && tw.monT && (tw.monT.prot || tw.monT.trash)) p = (gclock * 1.7) % 1; }
  g.save(); g.globalAlpha = alpha == null ? 1 : alpha; g.translate(x, y + 10);
  var kk = g.getTransform ? g.getTransform().a : 1;
  g.fillStyle = 'rgba(90,70,40,0.16)'; g.beginPath(); g.ellipse(2, 9, 14, 4.6, 0, 0, TAU); g.fill();
  FE(g, 0, 5.4, 10.8, 4.2, '#d2c5a2', 1.1);
  g.shadowColor = 'rgba(90,70,40,0.26)'; g.shadowBlur = 2.2 * kk; g.shadowOffsetX = 0.7 * kk; g.shadowOffsetY = 1.3 * kk;
  var ts = tw === null ? (t === 'stornellatore' ? 1.25 : 1) : (t === 'stornellatore' ? 1.4 : 1.15);  /* towers drawn a bit larger; the Stornellatore sprite is small by design */
  g.scale(0.5 * fl * ts, 0.5 * ts);
  SPRT.draw[ORDER.indexOf(t)](g, Math.max(1, level), p, gclock);
  g.shadowColor = 'transparent'; g.shadowBlur = 0; g.shadowOffsetX = 0; g.shadowOffsetY = 0;
  g.strokeStyle = 'rgba(255,255,255,0.8)'; g.lineWidth = 2.4; g.lineCap = 'round'; g.beginPath(); g.ellipse(0, 2, 17.5, 6.6, 0, Math.PI * 0.95, Math.PI * 1.55); g.stroke();
  g.restore();
}
function ring(g, x, y, r, color, fill) {
  g.beginPath(); g.arc(x, y, r, 0, TAU);
  g.fillStyle = fill; g.fill(); g.strokeStyle = color; g.lineWidth = 1.5; g.stroke();
}
function arrowPath(g, dir) {
  g.beginPath(); g.moveTo(0, -5 * dir); g.lineTo(5.2, 0); g.lineTo(2.1, 0); g.lineTo(2.1, 5 * dir); g.lineTo(-2.1, 5 * dir); g.lineTo(-2.1, 0); g.lineTo(-5.2, 0); g.closePath();
  g.fillStyle = '#ffffff'; g.fill();
}
function drawNote(g, x, y, armed) {
  g.save(); g.translate(x, y); g.lineJoin = 'round'; g.strokeStyle = '#2b211c'; g.lineWidth = 1.5;
  g.fillStyle = '#8fd19a'; g.beginPath(); g.rect(-6, -7, 18, 10); g.fill(); g.stroke();
  g.fillStyle = armed ? '#e8604c' : '#4fbf6a'; g.beginPath(); g.rect(-9, -4, 18, 10); g.fill(); g.stroke();
  g.fillStyle = armed ? '#ffd9d2' : '#d9f7df'; g.lineWidth = 1; g.beginPath(); g.arc(0, 1, 3, 0, TAU); g.fill(); g.stroke();
  g.fillStyle = '#2b211c'; g.fillRect(-7.2, -2.2, 2, 1.4); g.fillRect(5.2, 3.2, 2, 1.4);
  g.restore();
}
function drawBadges(g) {
  towers.forEach(function (t) {
    if (!focusT(t)) return;
    var armed = sellArm && sellArm.t === t && gclock - sellArm.at < 2.5;
    g.font = '700 9px "DM Sans", sans-serif'; g.textAlign = 'left'; g.lineJoin = 'round';
    if (t.level < 3) {
      var u = badgeUp(t), cost = upCost(t), can = money >= cost, pl = can ? 1 + 0.07 * Math.sin(gclock * 5) : 1;
      g.save(); g.translate(u.x, u.y); g.scale(pl, pl);
      FC(g, 0, 0, 8.5, can ? '#3fae5a' : '#a7ada3', 2); arrowPath(g, 1);
      g.restore();
      g.lineWidth = 3; g.strokeStyle = 'rgba(0,0,0,0.7)'; g.strokeText(String(cost), u.x + 11, u.y + 3); g.fillStyle = can ? '#b9f2c6' : '#e6e6e6'; g.fillText(String(cost), u.x + 11, u.y + 3);
    }
    var d = badgeDown(t);
    drawNote(g, d.x, d.y, armed);
    var sv = '+' + sellValue(t); g.lineWidth = 3; g.strokeStyle = 'rgba(0,0,0,0.7)'; g.strokeText(sv, d.x + 12, d.y + 3); g.fillStyle = '#ffe9a8'; g.fillText(sv, d.x + 12, d.y + 3);
  });
}
/* bad smell (wavy green fumes) and buzzing flies over the trash */
function drawStink(g, m) {
  var w = m.w * CELL, top = m.y - m.h * CELL / 2 + 8, k, ph, a, x, y, j, fx, fy, fl;
  g.save(); g.lineCap = 'round';
  for (k = 0; k < 3; k++) {
    ph = (gclock * 0.55 + k / 3 + m.seed * 0.13) % 1; a = Math.sin(ph * Math.PI) * 0.6;
    x = m.x + (k - 1) * Math.min(12, w * 0.22) + Math.sin(ph * 5 + k) * 2.5; y = top - ph * 22;
    g.strokeStyle = 'rgba(120,160,50,' + a.toFixed(2) + ')'; g.lineWidth = 1.7;
    g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x - 4, y - 3, x + 4, y - 6, x, y - 10); g.stroke();
  }
  for (j = 0; j < 3; j++) {
    fl = gclock * (5 + j * 1.7) + m.seed + j * 2.1;
    fx = m.x + Math.cos(fl) * (9 + j * 3) + Math.sin(fl * 2.3) * 3; fy = top - 6 + Math.sin(fl * 1.3) * 7 + Math.cos(fl * 3.1) * 2;
    g.fillStyle = 'rgba(255,255,255,0.8)'; g.beginPath(); g.ellipse(fx - 1.2, fy - 1.3, 1.6, 0.9, -0.5, 0, TAU); g.ellipse(fx + 1.2, fy - 1.3, 1.6, 0.9, 0.5, 0, TAU); g.fill();
    g.fillStyle = '#1c1612'; g.beginPath(); g.arc(fx, fy, 1.25, 0, TAU); g.fill();
  }
  g.restore();
}
/* protected entrance: tinted road segment + striped barrier tape (hordes can't be hit until they cross it) */
function drawSafeZone(g) {
  var pi, k, q, q2, nx, ny, L, col = stage.gate || '#e8b84a', pl = 0.5 + 0.5 * Math.sin(gclock * 3), x1, y1, x2, y2, sg, hw = ROAD * 0.62;
  g.save(); g.lineCap = 'butt'; g.lineJoin = 'round';
  for (pi = 0; pi < PS.length; pi++) {
    g.strokeStyle = col; g.globalAlpha = 0.14 + 0.06 * pl; g.lineWidth = hw * 2; g.beginPath();
    for (k = 0; k <= SAFE_D; k += 8) { q = posAt(k, pi); if (k === 0) g.moveTo(q.x, q.y); else g.lineTo(q.x, q.y); }
    g.stroke(); g.globalAlpha = 1;
    q = posAt(SAFE_D, pi); q2 = posAt(SAFE_D + 6, pi); nx = -(q2.y - q.y); ny = q2.x - q.x; L = Math.hypot(nx, ny) || 1; nx /= L; ny /= L;
    x1 = q.x - nx * hw; y1 = q.y - ny * hw; x2 = q.x + nx * hw; y2 = q.y + ny * hw;
    g.strokeStyle = '#3b2c1c'; g.lineWidth = 7.5; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
    g.strokeStyle = '#ffffff'; g.lineWidth = 5; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
    g.strokeStyle = col; g.lineWidth = 5; g.setLineDash([5, 5]); g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); g.setLineDash([]);
    g.fillStyle = '#3b2c1c'; g.beginPath(); g.arc(x1, y1, 3.4, 0, TAU); g.fill(); g.beginPath(); g.arc(x2, y2, 3.4, 0, TAU); g.fill();
    g.fillStyle = col; g.beginPath(); g.arc(x1, y1, 1.9, 0, TAU); g.fill(); g.beginPath(); g.arc(x2, y2, 1.9, 0, TAU); g.fill();
  }
  g.restore();
}
function drawEnemy(g, e) {
  var d = e.def, SH = e.demo || !e.big ? 0.78 : 0.88, hh = EH[e.kind][e.tier - 1] * d.gs * SH;
  if (e.friend) {
    g.fillStyle = 'rgba(80,205,120,0.5)'; g.strokeStyle = 'rgba(255,255,255,0.8)'; g.lineWidth = 1.2;
    g.beginPath(); g.ellipse(e.x, e.y + hh * 0.45 + 1, e.r * SH + 3, 4.5, 0, 0, TAU); g.fill(); g.stroke();
  }
  g.save(); g.translate(e.x, e.y + hh * 0.45); g.scale(d.gs * SH * e.face, d.gs * SH); if (e.safe && !e.demo) g.globalAlpha = 0.5;
  SPR.draw[e.kind][e.tier - 1](g, gclock + e.ph);
  g.restore();
  if (e.slowT > 0 && !e.safe) { g.strokeStyle = '#3b9ad9'; g.lineWidth = 2; g.beginPath(); g.arc(e.x, e.y, e.r + 4, 0, TAU); g.stroke(); }
  if (e.stopT > 0.05 && e.tier < 3 && d.selfie) { g.fillStyle = 'rgba(255,255,255,0.9)'; g.font = '400 13px Bangers, Impact, sans-serif'; g.textAlign = 'center'; g.fillText('CLICK!', e.x, e.y - hh * 0.55 - 8); }
  if (e.sprayM && e.stopT > 0.05) { var sp = ['#e83f8f', '#27c4e8', '#f2d21b'][Math.floor(gclock * 8) % 3]; g.fillStyle = sp; g.globalAlpha = 0.65; for (var si = 0; si < 3; si++) { g.beginPath(); g.arc(e.x + e.face * (13 + si * 5), e.y - hh * 0.2 + (si - 1) * 3, 2.6 + si, 0, TAU); g.fill(); } g.globalAlpha = 1; }
  if (e.friend && gclock - (e.attacked || -9) < 0.6) { g.fillStyle = '#e0302f'; g.strokeStyle = '#fff'; g.lineWidth = 2.5; g.font = '700 16px "DM Sans", sans-serif'; g.textAlign = 'center'; g.strokeText('!', e.x + e.r, e.y - hh * 0.55 - 12); g.fillText('!', e.x + e.r, e.y - hh * 0.55 - 12); }
  if (e.kind === 'superboss') {
    var by2 = e.y - hh * 0.55 - 11;
    g.fillStyle = 'rgba(0,0,0,0.75)'; g.fillRect(e.x - 36, by2 - 1, 72, 10); g.fillStyle = e.hp / e.max > 0.4 ? '#e8b84a' : '#e0566b'; g.fillRect(e.x - 35, by2, 70 * Math.max(0, e.hp) / e.max, 8);
    g.fillStyle = '#fff'; g.strokeStyle = '#3b2d1d'; g.lineWidth = 3; g.font = '400 14px Bangers, Impact, sans-serif'; g.textAlign = 'center'; g.strokeText(BOSS_NAME.toUpperCase(), e.x, by2 - 4); g.fillText(BOSS_NAME.toUpperCase(), e.x, by2 - 4);
    if (e.bub != null && gclock - e.bub < 1.5) {
      var bx = e.x - 34, bY = by2 - 34, bw = 56;
      g.fillStyle = '#ffffff'; g.strokeStyle = '#3b2d1d'; g.lineWidth = 2; g.beginPath(); g.ellipse(bx, bY, bw / 2, 13, 0, 0, TAU); g.fill(); g.stroke();
      g.beginPath(); g.moveTo(bx + 14, bY + 9); g.lineTo(bx + 24, bY + 22); g.lineTo(bx + 20, bY + 7); g.fill(); g.stroke();
      g.fillStyle = '#d6403a'; g.font = '400 17px Bangers, Impact, sans-serif'; g.fillText(e.bubTxt, bx, bY + 6);
    }
  } else if (e.hp < e.max) {
    var big = e.max >= 250 ? 2 : e.max >= 100 ? 1 : 0, w = Math.max(18, e.r * 2) * (1 + 0.15 * big), bh = 5 + big, by = e.y - hh * 0.55 - 5 - big;
    g.fillStyle = 'rgba(0,0,0,0.7)'; g.fillRect(e.x - w / 2 - 1, by - 1, w + 2, bh + 2);
    g.fillStyle = e.hp / e.max > 0.4 ? '#5fbf85' : '#e0566b'; g.fillRect(e.x - w / 2, by, w * e.hp / e.max, bh);
  }
}
function draw() {
  var g = ctx;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.drawImage(bg, 0, 0);
  g.setTransform(SC, 0, 0, SC, EXT * SC, EXT * SC);
  var i;
  for (i = 0; i < rubble.length; i++) { g.fillStyle = rubble[i].col; g.fillRect(rubble[i].x, rubble[i].y, rubble[i].s, rubble[i].s * 0.7); }
  for (i = 0; i < monuments.length; i++) { drawMonument(g, monuments[i]); if (monuments[i].prot && monuments[i].dirt > 0) drawGraffiti(g, monuments[i]); }
  for (i = 0; i < monuments.length; i++) if (monuments[i].trash && !monuments[i].dead) drawStink(g, monuments[i]);
  for (i = 0; i < monuments.length; i++) if (monuments[i].prot) drawSign(g, monuments[i]);
  drawGates(g);
  if (selected) ring(g, selected.x, selected.y, stats(selected).range, '#fff', 'rgba(255,255,255,0.14)');
  towers.forEach(function (t) {
    if (t.onMon !== undefined && gclock - t.onMon < 0.25 && t.monT && !t.monT.dead) {
      g.strokeStyle = t.monT.prot ? 'rgba(59,154,217,0.85)' : 'rgba(224,68,58,0.7)'; g.lineWidth = 1.8; g.setLineDash([5, 5]); g.lineDashOffset = -gclock * 40;
      g.beginPath(); g.moveTo(t.x, t.y); g.lineTo(t.monT.x, t.monT.y); g.stroke(); g.setLineDash([]);
    }
  });
  for (i = 0; i < towers.length; i++) drawTower(g, towers[i].type, towers[i].x, towers[i].y, towers[i].level, towers[i].angle, 1, towers[i]);
  if (TOWER_HP) drawTowerHp(g);
  towers.forEach(function (t) {
    if (t.onMon !== undefined && gclock - t.onMon < 0.25) {
      var bl = 0.5 + 0.5 * Math.sin(gclock * 10);
      g.strokeStyle = 'rgba(224,68,58,' + (0.45 + 0.55 * bl).toFixed(2) + ')'; g.lineWidth = 2.6;
      g.beginPath(); g.ellipse(t.x, t.y + 12, 19 + bl * 2, 8 + bl, 0, 0, TAU); g.stroke();
    }
  });
  if (hoverP && mouseOn && !wheelCell) {
    var hx = hoverP.x, hy = hoverP.y, hok = !placeCheck(hx, hy);
    if (build) {
      var ok = hok && money >= TOWERS[build].cost;
      ring(g, hx, hy, TOWERS[build].range, ok ? '#fff' : '#ee7a70', ok ? 'rgba(255,255,255,0.16)' : 'rgba(238,122,112,0.2)');
      drawTower(g, build, hx, hy, 0, 0, ok ? 0.85 : 0.4);
    } else if (hok) {
      g.strokeStyle = 'rgba(255,255,255,0.7)'; g.lineWidth = 2; g.beginPath(); g.arc(hx, hy, TOWR, 0, TAU); g.stroke();
    }
  }
  if (wheelCell) { var pl = 0.6 + 0.4 * Math.sin(gclock * 6); g.strokeStyle = 'rgba(255,255,255,' + pl.toFixed(2) + ')'; g.lineWidth = 3; g.beginPath(); g.arc(wheelCell.x, wheelCell.y, TOWR + 3, 0, TAU); g.stroke(); g.fillStyle = 'rgba(255,255,255,0.35)'; g.beginPath(); g.arc(wheelCell.x, wheelCell.y, 3, 0, TAU); g.fill(); }
  drawSafeZone(g);
  enemies.slice().sort(function (a, b) { return a.y - b.y; }).forEach(function (en) { if (en.x > -60) drawEnemy(g, en); });
  demoDraw(g);
  if (typeof drawCityFx === 'function') drawCityFx(g); /* city-specific animated layers (e.g. Vesuvius, sea) */
  drawBadges(g);
  drawSpecials(g);
  for (i = 0; i < shots.length; i++) {
    var s = shots[i];
    if (SUPPLI_PIZZA && s.type === 'suppli') { FC(g, s.x, s.y, 5, '#e6b45a', 1.5); FC(g, s.x, s.y, 3.4, '#d6403a', 0); FC(g, s.x - 1, s.y - 1, 1.4, '#fff2c2', 0); } else { FC(g, s.x, s.y, 4.5, '#fff', 1.5); FC(g, s.x, s.y, 2.4, TOWERS[s.type].color, 0); }
  }
  for (i = 0; i < balls.length; i++) {
    var bl = balls[i], ba = bl.pts[bl.seg], bb = bl.pts[bl.seg + 1], bu = bl.u, bx = ba.x + (bb.x - ba.x) * bu, by = ba.y + (bb.y - ba.y) * bu, bh = (bl.seg === 0 ? 54 : 34 - bl.seg * 6) * 4 * bu * (1 - bu);
    g.strokeStyle = 'rgba(58,154,217,' + (0.35 + 0.25 * Math.sin(gclock * 14)).toFixed(2) + ')'; g.lineWidth = 2; g.beginPath(); g.arc(bb.x, bb.y, bl.rad * 0.55, 0, TAU); g.stroke();
    g.fillStyle = 'rgba(0,0,0,0.22)'; g.beginPath(); g.ellipse(bx, by, 5, 2.4, 0, 0, TAU); g.fill();
    FC(g, bx, by - bh - 4, bl.big ? 6.2 : 4.8, '#ffffff', 1.5); FC(g, bx + Math.cos(gclock * 18) * 1.6, by - bh - 4 + Math.sin(gclock * 18) * 1.6, bl.big ? 2.4 : 1.8, '#26303a', 0);
  }
  for (i = 0; i < fx.length; i++) {
    var f = fx[i], p = f.t / f.life;
    g.globalAlpha = 1 - p;
    if (f.k === 'sauce') {
      f.drops.forEach(function (dr) {
        var u2 = Math.min(1, p * 1.6), dx2 = f.x + (dr.x - f.x) * u2, dy2 = f.y + (dr.y - f.y) * u2 - 4 * dr.h * u2 * (1 - u2);
        if (p < 0.62) { FC(g, dx2, dy2, 2.4, '#d6403a', 0); FC(g, dx2 - 0.6, dy2 - 0.6, 0.9, '#ff9a8a', 0); }
        else { FE(g, dr.x, dr.y, 5, 3, 'rgba(200,40,30,0.8)', 0); FC(g, dr.x + 3, dr.y - 2, 1.3, '#d6403a', 0); }
      });
    } else if (f.k === 'ring') { g.strokeStyle = f.color; g.lineWidth = 3; g.beginPath(); g.arc(f.x, f.y, f.rad * (0.3 + 0.7 * p), 0, TAU); g.stroke(); }
    else if (f.k === 'slash') { g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 5; g.lineCap = 'round'; var a0 = f.ang - 1.5; g.beginPath(); g.arc(f.x, f.y, f.rad * 0.82, a0, a0 + 3.0 * Math.min(1, p * 1.7)); g.stroke(); g.strokeStyle = 'rgba(210,63,54,0.8)'; g.lineWidth = 2; g.beginPath(); g.arc(f.x, f.y, f.rad * 0.68, a0 + 0.2, a0 + 0.2 + 2.6 * Math.min(1, p * 1.7)); g.stroke(); }
    else if (f.k === 'wave') {
      var ca2 = Math.cos(f.ang), sa2 = Math.sin(f.ang), nn = Math.max(4, Math.floor(f.len / 20)), q2, al2, of2, nx2, ny2;
      g.fillStyle = STORN_BALL ? (f.big ? 'rgba(80,170,230,0.26)' : 'rgba(80,170,230,0.14)') : (f.big ? 'rgba(200,120,255,0.22)' : 'rgba(150,90,200,0.13)'); g.save(); g.translate(f.x, f.y); g.rotate(f.ang); g.fillRect(8, -f.wid / 2, f.len - 8, f.wid); g.restore();
      for (q2 = 0; q2 < nn; q2++) {
        al2 = ((q2 + p * 2.2) / nn) * f.len; if (al2 < 10 || al2 > f.len) continue;
        of2 = Math.sin(al2 * 0.11 + q2 * 1.7 + f.seed) * f.wid * 0.3; nx2 = f.x + ca2 * al2 - sa2 * of2; ny2 = f.y + sa2 * al2 + ca2 * of2;
        if (STORN_BALL) {
        var sz = f.big ? 1.5 : 1; g.fillStyle = '#ffffff'; g.strokeStyle = '#5b4a3a'; g.lineWidth = 1.2; g.beginPath(); g.arc(nx2, ny2, 3.8 * sz, 0, TAU); g.fill(); g.stroke(); g.fillStyle = f.big ? '#3a9ad9' : '#5b4a3a'; g.beginPath(); g.arc(nx2, ny2, 1.4 * sz, 0, TAU); g.fill();
        } else {
        var nc = f.big ? '#7a2bb8' : (f.echo ? '#9a7cc0' : '#5b2b8a'), sz = f.big ? 1.5 : 1;
        g.fillStyle = nc; g.strokeStyle = nc; g.lineWidth = 1.6 * sz; g.beginPath(); g.ellipse(nx2, ny2, 3.4 * sz, 2.4 * sz, -0.4, 0, TAU); g.fill(); g.beginPath(); g.moveTo(nx2 + 3 * sz, ny2 - 0.5); g.lineTo(nx2 + 3 * sz, ny2 - 10 * sz); g.stroke();
        if (q2 % 2) { g.beginPath(); g.moveTo(nx2 + 3 * sz, ny2 - 10 * sz); g.quadraticCurveTo(nx2 + 8 * sz, ny2 - 8 * sz, nx2 + 6 * sz, ny2 - 4 * sz); g.stroke(); }
        }
      }
    }
    else if (f.k === 'boom') {
      g.fillStyle = 'rgba(200,190,170,0.9)';
      for (var bq = 0; bq < 6; bq++) { var ba = bq * 1.047 + p; g.beginPath(); g.arc(f.x + Math.cos(ba) * f.rad * p, f.y + Math.sin(ba) * f.rad * p, 10 + p * 14, 0, TAU); g.fill(); }
    }
    else if (f.k === 'sell') { g.font = '400 20px Bangers, Impact, sans-serif'; g.textAlign = 'center'; g.lineWidth = 3.5; g.lineJoin = 'round'; g.strokeStyle = '#5b4a3a'; g.strokeText('+' + f.v, f.x, f.y - 10 - p * 26); g.fillStyle = '#f2c230'; g.fillText('+' + f.v, f.x, f.y - 10 - p * 26); }
    else if (f.k === 'gain') { g.font = '700 15px "DM Sans", sans-serif'; g.textAlign = 'center'; g.lineWidth = 3; g.strokeStyle = 'rgba(60,40,10,0.85)'; var gy = f.y - p * 22; g.strokeText(f.txt, f.x, gy); g.fillStyle = f.col || '#ffd23f'; g.fillText(f.txt, f.x, gy); }
    else if (f.k === 'cam') { g.fillStyle = 'rgba(255,255,255,0.95)'; g.beginPath(); g.arc(f.x, f.y, 3 + p * 9, 0, TAU); g.fill(); }
    else if (f.k === 'pop') { g.fillStyle = f.color; g.beginPath(); g.arc(f.x, f.y, 4 + p * 10, 0, TAU); g.fill(); }
    else { g.fillStyle = '#e0443a'; g.font = '400 18px Bangers, Impact, sans-serif'; g.textAlign = 'center'; g.fillText('-decorum', f.x + 16, f.y - p * 18); }
    g.globalAlpha = 1;
  }
}

/* ---------- Obstacles that can be cleared (monuments are protected) ---------- */
var OBSDEF = {
  bidone:     { name: 'Overflowing bin',      w: 1, h: 1, hp: 60,  reward: 12, trash: true },
  materasso:  { name: 'Abandoned mattress',   w: 2, h: 1, hp: 90,  reward: 16, trash: true },
  sacchi:     { name: 'Pile of black bags',   w: 1, h: 1, hp: 70,  reward: 14, trash: true },
  cantiere:   { name: 'Roadworks',      w: 1, h: 1, hp: 140, reward: 25 },
  muretto:    { name: 'Low wall',       w: 2, h: 1, hp: 90,  reward: 15 },
  motorino:   { name: 'Parked scooter', w: 1, h: 1, hp: 80,  reward: 20 }
};
function ob(key, c, r) { var d = OBSDEF[key]; return { key: key, name: d.name, c: c, r: r, w: d.w, h: d.h, hp: d.hp, reward: d.reward, penalty: 0 }; }

/* ---------- Ciclo ---------- */
var last = performance.now(), mqPortrait = window.matchMedia('(orientation: portrait) and (max-width: 700px) and (hover: none) and (pointer: coarse)');
var arrowBox = null, arrowEls = [];
function edgeArrows() {
  if (!arrowBox) { arrowBox = document.createElement('div'); arrowBox.style.cssText = 'position:absolute;inset:0;pointer-events:none;z-index:5;overflow:hidden'; stageEl.appendChild(arrowBox); }
  var v = vp(), list = [], i, m, p, el, cx, cy, dx, dy, k, ang;
  for (i = 0; i < monuments.length; i++) { m = monuments[i]; if (m.prot && m.dirt >= 1 && !m.dead) list.push(m); }
  while (arrowEls.length < list.length) { el = document.createElement('div'); el.style.cssText = 'position:absolute;width:34px;height:34px;margin:-17px 0 0 -17px;border-radius:50%;background:#e0302f;border:2px solid #fff;color:#fff;font:700 13px "DM Sans",sans-serif;display:flex;align-items:center;justify-content:center;box-shadow:0 2px 6px rgba(0,0,0,.4)'; el.innerHTML = '<span></span>'; arrowBox.appendChild(el); arrowEls.push(el); }
  for (i = 0; i < arrowEls.length; i++) {
    el = arrowEls[i];
    if (i >= list.length) { el.style.display = 'none'; continue; }
    m = list[i]; p = stagePt(m.x, m.y);
    if (p.x > 14 && p.x < v.w - 14 && p.y > 62 && p.y < v.h - 14) { el.style.display = 'none'; continue; }
    cx = v.w / 2; cy = v.h / 2; dx = p.x - cx; dy = p.y - cy;
    k = Math.min((v.w / 2 - 24) / Math.abs(dx || 1e-6), (v.h / 2 - 42) / Math.abs(dy || 1e-6)); ang = Math.atan2(dy, dx);
    el.style.display = 'flex'; el.style.left = (cx + dx * k) + 'px'; el.style.top = (cy + dy * k + 10) + 'px';
    el.firstChild.textContent = (m.alarm != null && m.lost < 2 ? Math.ceil(m.alarm) : '!');
    el.style.transform = 'scale(' + (1 + 0.1 * Math.sin(gclock * 8)) + ')';
  }
}
/* ---- red flashing entrance marker on the screen edge (hidden entrance during a wave) ---- */
var spawnBox = null, spawnEls = [];
function goSpawn(i) { var v = vp(), q = PS[i] && PS[i].pts[0]; if (!q) return; atCover = false; view.tx = v.w / 2 - (q.x + EXT) * view.s; view.ty = v.h / 2 - (q.y + EXT) * view.s; applyView(); }
function spawnWarn() {
  if (!spawnBox) { spawnBox = document.createElement('div'); spawnBox.style.cssText = 'position:absolute;inset:0;pointer-events:none;z-index:6;overflow:hidden'; stageEl.appendChild(spawnBox); }
  var on = waveActive && spawnQueue.length > 0 && !over, v = vp(), i, el, p, cx, cy, dx, dy, k;
  while (spawnEls.length < PS.length) {
    i = spawnEls.length; el = document.createElement('div');
    el.style.cssText = 'position:absolute;width:42px;height:42px;margin:-21px 0 0 -21px;border-radius:12px;background:#e0302f;border:3px solid #fff;box-shadow:0 0 16px 6px rgba(224,48,47,0.8);color:#fff;font:900 22px/36px system-ui,sans-serif;text-align:center;pointer-events:auto;cursor:pointer;display:none;touch-action:manipulation';
    el.textContent = '➤'; el.setAttribute('aria-label', 'Enemies enter from here: tap to go there');
    (function (idx) { el.addEventListener('pointerdown', function (ev) { ev.stopPropagation(); ev.preventDefault(); goSpawn(idx); }); })(i);
    spawnBox.appendChild(el); spawnEls.push(el);
  }
  for (i = 0; i < spawnEls.length; i++) {
    el = spawnEls[i];
    if (!on || i >= PS.length) { el.style.display = 'none'; continue; }
    p = stagePt(PS[i].pts[0].x, PS[i].pts[0].y);
    if (p.x > 6 && p.x < v.w - 6 && p.y > 6 && p.y < v.h - 6) { el.style.display = 'none'; continue; }
    cx = v.w / 2; cy = v.h / 2; dx = p.x - cx; dy = p.y - cy;
    k = Math.min((v.w / 2 - 26) / Math.abs(dx || 1e-6), (v.h / 2 - 48) / Math.abs(dy || 1e-6));
    el.style.display = 'block'; el.style.left = (cx + dx * k) + 'px'; el.style.top = (cy + dy * k + 10) + 'px';
    el.style.opacity = (0.6 + 0.4 * Math.sin(gclock * 10)).toFixed(2);
    el.style.transform = 'rotate(' + Math.atan2(dy, dx) + 'rad)';
  }
}
function frame(now) {
  var dt = Math.min(0.05, (now - last) / 1000); last = now; if (!paused) gclock += dt;
  if (!over && !paused && !mqPortrait.matches) {
    for (var k = 0; k < gameSpeed && !over; k++) update(dt);
  }
  SND.crowd(sndOn && musGesture && !paused && !over && !!stage.crowd && !mqPortrait.matches);
  draw(); tutDraw(); hud(); tutTick(); edgeArrows(); spawnWarn();
  requestAnimationFrame(frame);
}
/* Called by the city page after its data (STAGES, TOWERS, SPR, ...) has been defined. */
function pfiStart() {
  ENEMIES = SPR.def;
  updateMode();
  var qs = /[?&]stage=(\d+)/.exec(location.search), st0 = qs ? +qs[1] : 0;
  if (!(st0 >= 0 && st0 < STAGES.length) || STAGES[st0].locked || !stageOpen(st0)) st0 = 0;
  loadStage(st0); hud();
  requestAnimationFrame(frame);
}

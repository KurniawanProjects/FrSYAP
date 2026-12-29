/* FrameSAP.id — Filter wajah 3D di halaman foto (bareng frame).
   Filter dipilih di panel Pengaturan; hasilnya ikut tersimpan di foto yang masuk ke frame. */
(function(FS){
'use strict';
const S = FS.S, B = FS.fxBooth = { id: null };
let cv, raf = 0, lastT = -1, faces = [], mats = [], n = 0;
const $ = s => document.querySelector(s);
const getX = () => FS._fx && FS._fx.X;
const tracker = () => { const x = getX(); return x && x.lm && x.lmState === 'ready' ? x : null; };
const mirrorNow = () => !!(FS.prefs.mirror && S.facing === 'user');
const setState = m => { const e = $('#fxFotoState'); if (e) e.textContent = m || ''; };

B.active = () => !!B.id && !!cv && !cv.hidden;

B.compose = function(c, src, sw, sh, W, H, mirror, t, live, d){
  c.save(); if (mirror) { c.translate(W, 0); c.scale(-1, 1); } c.drawImage(src, 0, 0, W, H); c.restore();
  if (!B.id) return;
  const f = { dx: 0, dy: 0, dw: W, dh: H, map: (nx, ny) => [mirror ? W - nx * W : nx * W, ny * H] };
  const d3 = d || { faces, mats, w: sw, h: sh, mirror };
  if (d3.mats && d3.mats.length && FS.F3D && FS.F3D[B.id] && FS.draw3D(c, B.id, d3, f, W, H, t, live)) return;
  const fx = FS._fx, fl = fx && fx.FILTERS.find(q => q.id === B.id); if (!fl) return;   // cadangan 2D
  (d3.faces || []).forEach(lm => fx.paintFilter(c, fl, fx.geometry(lm, W, H, f.map), t));
};

function detect(v){
  const x = tracker(); if (!x || v.currentTime === lastT) return; lastT = v.currentTime;
  try {
    if (x.lmMode !== 'VIDEO') { x.lm.setOptions({ runningMode: 'VIDEO' }); x.lmMode = 'VIDEO'; }
    const r = x.lm.detectForVideo(v, performance.now()); faces = r.faceLandmarks || []; mats = r.facialTransformationMatrixes || [];
  } catch (e) { faces = []; mats = []; }
}
function show(on){ if (cv) cv.hidden = !on; const v = $('#video'); if (v) v.style.visibility = on ? 'hidden' : 'visible'; }

function frame(){
  raf = 0;
  if (FS.route !== 'foto' || !B.id) { show(false); return; }
  raf = requestAnimationFrame(frame);
  const v = $('#video');
  if (!S.stream || v.readyState < 2 || !v.videoWidth) { show(false); return; }
  const vw = v.videoWidth, vh = v.videoHeight, k = Math.min(1, 960 / Math.max(vw, vh)), W = Math.round(vw * k), H = Math.round(vh * k);
  if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
  detect(v);
  B.compose(cv.getContext('2d'), v, vw, vh, W, H, mirrorNow(), performance.now() / 1000, true);
  cv.style.filter = v.style.filter; show(true);
  if (++n % 10 === 0) { const x = getX(); setState(tracker() ? (faces.length ? '✅ wajah terdeteksi' : '🙂 arahkan wajahmu ke kamera') : (x && x.lmState === 'fail' ? '⚠️ pelacak wajah gagal dimuat' : '⏳ memuat pelacak wajah…')); }
}
function sync(){ if (B.id && FS.route === 'foto') { if (!tracker() && FS.ensureFaceTracker) FS.ensureFaceTracker(); if (!raf) raf = requestAnimationFrame(frame); } else show(false); }

function select(id){
  B.id = id || null; faces = []; mats = []; lastT = -1;
  document.querySelectorAll('#fxFotoStrip button').forEach(b => b.classList.toggle('on', (b.dataset.id || '') === (id || '')));
  const f = id && FS.FACE_FILTERS.find(q => q.id === id); setState(f ? '⏳ memuat pelacak wajah…' : '');
  if (!id) show(false);
  sync();
  if (id && !S.stream) FS.toast('Nyalakan kamera atau upload foto, filter ikut terpasang ✨');
}

/* untuk foto upload / kamera HP: pasang filter ke foto statis */
B.stillCanvas = async function(src){
  if (!B.id) return src;
  if (!tracker() && FS.ensureFaceTracker) { FS.toast('Memuat pelacak wajah…'); FS.ensureFaceTracker(); for (let i = 0; i < 75 && !tracker() && (getX().lmState !== 'fail'); i++) await FS.sleep(200); }
  const x = tracker(); if (!x) { FS.toast('Pelacak wajah belum siap, foto dimasukkan tanpa filter'); return src; }
  try {
    if (x.lmMode !== 'IMAGE') { await x.lm.setOptions({ runningMode: 'IMAGE' }); x.lmMode = 'IMAGE'; }
    const r = x.lm.detect(src), d = { faces: r.faceLandmarks || [], mats: r.facialTransformationMatrixes || [], w: src.width, h: src.height, mirror: false };
    if (!d.faces.length) { FS.toast('Wajah tidak terdeteksi di foto ini'); return src; }
    const out = FS.canvas(src.width, src.height); B.compose(out.getContext('2d'), src, src.width, src.height, out.width, out.height, false, 1.2, false, d); return out;
  } catch (e) { return src; }
};

FS.initFxBooth = () => {
  cv = $('#fxFotoCv'); const st = $('#fxFotoStrip'); if (!cv || !st) return;
  const mk = (id, label) => { const b = document.createElement('button'); b.type = 'button'; b.dataset.id = id || ''; b.textContent = label; b.onclick = () => select(id); if (!id) b.classList.add('on'); st.appendChild(b); };
  mk('', '🚫 Tanpa'); FS.FACE_FILTERS.forEach(f => mk(f.id, `${f.ico} ${f.name}`));
  const p = FS.pages.foto, en = p.enter, lv = p.leave;
  p.enter = function(){ const r = en && en.apply(this, arguments); sync(); return r; };
  p.leave = function(){ const r = lv && lv.apply(this, arguments); show(false); return r; };
  const camBtn = $('#camBtn'); if (camBtn) camBtn.addEventListener('click', () => setTimeout(sync, 800));
};
})(window.FS);

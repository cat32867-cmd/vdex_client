// ===================== VDEX ROULETTE · THE ROOM v2 =====================
// Подключение: <script src="vx-roulette.js" defer></script> после остальных модулей.
// Арт-направление:.dimная комната, лампа над столом, дерево/сукно/латунь/охра. Без неона.
(function () {
    const LS_SND = 'vx_rr_snd';
    const SEATS = 8;
    let G = null, panel = null, rot = 0, seenSpin = -1, spun = true;
    let spinTO = null, ratchetIV = null, tickIV = null, lastResultT = 0, lastWinKey = null;
    let achCache = {};
    const me = () => VXState.user || {};
    const chan = () => VXState.ui.activeChannelId || 'global';
    const avatars = () => (VXState.ui && VXState.ui.avatars) || {};
    const myRec = () => achCache[me().uid] || { stats: { games: 0, wins: 0, clicks: 0, deaths: 0 }, unlocked: [] };
    const ACH_NAMES = { first: 'Первый курок', lucky: 'Везунчик', nerves: 'Стальные нервы', winner: 'Последний герой', champ: 'Чемпион арены', marked: 'Метка смерти', talisman: 'Ходячий талисман', duelist: 'Один на один', night: 'Ночной игрок', serial: 'Серийный игрок', host: 'Барабанщик', collector: 'Коллекционер' };

    // ---------- звук: дерево, металл, порох ----------
    const Snd = {
        ctx: null, on: localStorage.getItem(LS_SND) !== '0', amb: null,
        unlock() {
            if (!this.ctx) { try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; } }
            if (this.ctx.state === 'suspended') this.ctx.resume();
        },
        noise(dur) { const c = this.ctx, b = c.createBuffer(1, Math.max(1, c.sampleRate * dur | 0), c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; const s = c.createBufferSource(); s.buffer = b; return s; },
        env(g, t, a, d, p) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(p, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); },
        tick() { if (!this.on || !this.ctx) return; const c = this.ctx, t = c.currentTime, s = this.noise(0.03), f = c.createBiquadFilter(), g = c.createGain(); f.type = 'bandpass'; f.frequency.value = 2600; f.Q.value = 2; s.connect(f); f.connect(g); g.connect(c.destination); this.env(g, t, 0.002, 0.03, 0.22); s.start(t); },
        join() { if (!this.on || !this.ctx) return; const c = this.ctx, t = c.currentTime, o = c.createOscillator(), g = c.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(55, t + 0.16); o.connect(g); g.connect(c.destination); this.env(g, t, 0.004, 0.18, 0.5); o.start(t); o.stop(t + 0.2); const s = this.noise(0.08), f = c.createBiquadFilter(), g2 = c.createGain(); f.type = 'lowpass'; f.frequency.value = 900; s.connect(f); f.connect(g2); g2.connect(c.destination); this.env(g2, t, 0.003, 0.08, 0.25); s.start(t); },
        click() { if (!this.on || !this.ctx) return; const c = this.ctx, t = c.currentTime, s = this.noise(0.05), f = c.createBiquadFilter(), g = c.createGain(); f.type = 'highpass'; f.frequency.value = 3200; s.connect(f); f.connect(g); g.connect(c.destination); this.env(g, t, 0.002, 0.05, 0.5); s.start(t); const o = c.createOscillator(), g2 = c.createGain(); o.type = 'triangle'; o.frequency.value = 1750; o.connect(g2); g2.connect(c.destination); this.env(g2, t, 0.002, 0.07, 0.2); o.start(t); o.stop(t + 0.09); },
        bang() { if (!this.on || !this.ctx) return; const c = this.ctx, t = c.currentTime, s = this.noise(0.6), f = c.createBiquadFilter(), g = c.createGain(); f.type = 'lowpass'; f.frequency.setValueAtTime(4200, t); f.frequency.exponentialRampToValueAtTime(110, t + 0.5); s.connect(f); f.connect(g); g.connect(c.destination); this.env(g, t, 0.004, 0.55, 0.95); s.start(t); const o = c.createOscillator(), g2 = c.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(34, t + 0.4); o.connect(g2); g2.connect(c.destination); this.env(g2, t, 0.004, 0.42, 0.85); o.start(t); o.stop(t + 0.45); },
        win() { if (!this.on || !this.ctx) return; const c = this.ctx, t = c.currentTime; [392, 494, 587, 784].forEach((fr, i) => { const o = c.createOscillator(), g = c.createGain(); o.type = 'triangle'; o.frequency.value = fr; o.connect(g); g.connect(c.destination); this.env(g, t + i * 0.13, 0.01, 0.3, 0.22); o.start(t + i * 0.13); o.stop(t + i * 0.13 + 0.34); }); },
        startAmb() {
            if (!this.on || !this.ctx || this.amb) return;
            const c = this.ctx, s = this.noise(2.5), f = c.createBiquadFilter(), g = c.createGain();
            s.loop = true; f.type = 'lowpass'; f.frequency.value = 240; g.gain.value = 0.028;
            s.connect(f); f.connect(g); g.connect(c.destination); s.start();
            this.amb = { s: s, g: g };
        },
        stopAmb() { if (this.amb) { try { this.amb.s.stop(); } catch (e) {} this.amb = null; } },
        setOn(v) { this.on = v; localStorage.setItem(LS_SND, v ? '1' : '0'); if (!v) this.stopAmb(); else if (panel) this.startAmb(); }
    };

    // ---------- визуальный язык комнаты ----------
    const style = document.createElement('style');
    style.textContent = `
#vrr-scrim{--wood:#3b2416;--wood-d:#241608;--felt:#4a2020;--felt-d:#331414;--amber:#e8a33d;--amber-hi:#ffcf7a;--brass:#c9a227;--bone:#e8d9b5;--smoke:#9a8f7d;--ox:#b3261e;--ok:#6f8f5a;--info:#5a7d9a;--bg:#120d08;--surf:#1c140c;--over:#241a10;
position:fixed;inset:0;z-index:9995;background:radial-gradient(ellipse at 50% 20%,rgba(232,163,61,.10),transparent 55%),rgba(8,5,3,.92);display:flex;align-items:center;justify-content:center;font-family:var(--font-mono,monospace);}
#vrr-room{width:min(720px,96vw);height:min(92vh,860px);display:flex;flex-direction:column;background:linear-gradient(180deg,var(--over),var(--bg));border:1px solid #5a3a1e;border-radius:14px;box-shadow:0 30px 80px rgba(0,0,0,.8),inset 0 0 120px rgba(0,0,0,.6);overflow:hidden;position:relative;}
#vrr-room.shake{animation:vrrShake .5s;}
@keyframes vrrShake{0%,100%{transform:none;}15%{transform:translate(-7px,4px) rotate(-.5deg);}35%{transform:translate(6px,-5px) rotate(.4deg);}55%{transform:translate(-5px,3px);}75%{transform:translate(4px,-2px);}}
.vrr-head{display:flex;align-items:center;gap:10px;padding:12px 16px;border-bottom:1px solid #4a2f18;background:linear-gradient(180deg,#2a1a10,#1c140c);}
.vrr-head h1{flex:1;margin:0;font-family:Georgia,'Times New Roman',serif;font-size:17px;letter-spacing:3px;color:var(--bone);font-weight:700;text-shadow:0 2px 6px rgba(0,0,0,.8);}
.vrr-head h1 small{display:block;font-family:var(--font-mono,monospace);font-size:9px;letter-spacing:2px;color:var(--smoke);font-weight:400;margin-top:2px;}
.vrr-hbtn{background:#241a10;border:1px solid #5a3a1e;color:var(--amber);border-radius:8px;padding:6px 11px;cursor:pointer;font-size:14px;}
.vrr-hbtn:hover{border-color:var(--brass);color:var(--amber-hi);}
.vrr-scene{position:relative;flex:1;overflow:hidden;background:
 repeating-linear-gradient(90deg,rgba(0,0,0,.22) 0 2px,transparent 2px 68px),
 repeating-linear-gradient(0deg,rgba(255,255,255,.02) 0 1px,transparent 1px 9px),
 linear-gradient(180deg,#1a1108,#241608 55%,#160e06);}
.vrr-scene::after{content:"";position:absolute;inset:0;pointer-events:none;background:radial-gradient(ellipse at 50% 42%,transparent 30%,rgba(0,0,0,.72) 88%);}
.vrr-grain{position:absolute;inset:0;pointer-events:none;opacity:.07;mix-blend-mode:overlay;background-image:url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='140' height='140'><filter id='g'><feTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='2'/></filter><rect width='140' height='140' filter='url(%23g)'/></svg>");}
.vrr-lamp{position:absolute;top:-6%;left:50%;transform:translateX(-50%);width:76%;height:64%;clip-path:polygon(50% 0,100% 100%,0 100%);background:linear-gradient(180deg,rgba(255,207,122,.30),rgba(232,163,61,.10) 55%,transparent 92%);filter:blur(7px);animation:vrrFlicker 4.2s infinite;pointer-events:none;}
@keyframes vrrFlicker{0%,100%{opacity:.92;}12%{opacity:.78;}14%{opacity:.95;}46%{opacity:.84;}48%{opacity:1;}72%{opacity:.88;}}
.vrr-lampcord{position:absolute;top:0;left:50%;width:2px;height:7%;background:#0a0704;transform:translateX(-50%);}
.vrr-lampbulb{position:absolute;top:6%;left:50%;transform:translateX(-50%);width:26px;height:16px;border-radius:0 0 14px 14px;background:linear-gradient(180deg,#6b4a1e,#3a2810);box-shadow:0 6px 22px 6px rgba(255,207,122,.5);}
.vrr-dust span{position:absolute;width:2px;height:2px;border-radius:50%;background:var(--amber-hi);opacity:.35;animation:vrrDust linear infinite;pointer-events:none;}
@keyframes vrrDust{0%{transform:translate(0,0);opacity:0;}12%{opacity:.4;}88%{opacity:.3;}100%{transform:translate(var(--dx),var(--dy));opacity:0;}}
.vrr-smoke i{position:absolute;width:180px;height:120px;border-radius:50%;background:radial-gradient(circle,rgba(200,190,170,.10),transparent 70%);filter:blur(16px);animation:vrrSmoke 17s ease-in-out infinite alternate;pointer-events:none;}
@keyframes vrrSmoke{0%{transform:translate(0,0) scale(1);}50%{transform:translate(40px,-26px) scale(1.25);}100%{transform:translate(-30px,-48px) scale(.9);}}
.vrr-table{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:min(56%,320px);aspect-ratio:1;border-radius:50%;background:radial-gradient(circle at 50% 38%,var(--felt),var(--felt-d) 74%);border:12px solid var(--wood);box-shadow:0 0 0 3px #1a0f06,0 18px 44px rgba(0,0,0,.75),inset 0 0 60px rgba(0,0,0,.65),inset 0 0 0 2px rgba(201,162,39,.25);}
.vrr-table::before{content:"";position:absolute;inset:8%;border-radius:50%;border:1px dashed rgba(232,217,181,.14);}
.vrr-prop{position:absolute;opacity:.85;pointer-events:none;}
.vrr-gun{position:absolute;left:50%;top:50%;width:52%;aspect-ratio:1;transform:translate(-50%,-50%);pointer-events:none;}
.vrr-gun svg{width:100%;height:100%;overflow:visible;filter:drop-shadow(0 6px 10px rgba(0,0,0,.7));}
.vrr-gunrot{transition:transform 2.4s cubic-bezier(.16,.84,.28,1);transform-origin:50% 50%;}
.vrr-flash{position:absolute;width:120px;height:120px;margin:-60px 0 0 -60px;border-radius:50%;background:radial-gradient(circle,rgba(255,244,214,.98),rgba(255,176,64,.85) 34%,rgba(179,38,30,.4) 62%,transparent 76%);opacity:0;pointer-events:none;transition:opacity .45s;}
.vrr-flash.on{opacity:1;transition:opacity .02s;}
.vrr-puff{position:absolute;width:70px;height:70px;margin:-35px 0 0 -35px;border-radius:50%;background:radial-gradient(circle,rgba(210,200,180,.5),transparent 70%);filter:blur(6px);pointer-events:none;animation:vrrPuff 1.1s ease-out forwards;}
@keyframes vrrPuff{to{transform:translate(var(--px),var(--py)) scale(2.1);opacity:0;}}
.vrr-seat{position:absolute;width:76px;margin:-38px 0 0 -38px;text-align:center;transition:opacity .4s,filter .4s;animation:vrrSit .5s cubic-bezier(.2,1.3,.4,1);}
@keyframes vrrSit{from{transform:scale(.4);opacity:0;}to{transform:scale(1);opacity:1;}}
.vrr-ava{width:56px;height:56px;margin:0 auto;border-radius:50%;border:3px solid #5a3a1e;background:linear-gradient(160deg,#3a2810,#241608);color:var(--bone);font-family:Georgia,serif;font-size:22px;display:flex;align-items:center;justify-content:center;overflow:hidden;box-shadow:0 6px 16px rgba(0,0,0,.7);position:relative;}
.vrr-ava img{width:100%;height:100%;object-fit:cover;}
.vrr-seat .nm{margin-top:4px;font-size:9px;letter-spacing:1px;color:var(--bone);background:rgba(18,13,8,.82);border:1px solid #4a2f18;border-radius:6px;padding:2px 4px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
.vrr-seat.me .vrr-ava{border-color:var(--brass);}
.vrr-seat.host .nm::after{content:" ★";color:var(--brass);}
.vrr-seat.target .vrr-ava{border-color:var(--amber);box-shadow:0 0 0 4px rgba(232,163,61,.25),0 0 26px rgba(232,163,61,.65);animation:vrrTarget 1.1s infinite;}
@keyframes vrrTarget{0%,100%{box-shadow:0 0 0 4px rgba(232,163,61,.22),0 0 20px rgba(232,163,61,.5);}50%{box-shadow:0 0 0 6px rgba(232,163,61,.34),0 0 34px rgba(255,207,122,.85);}}
.vrr-seat.dead{filter:grayscale(1) brightness(.6);opacity:.55;}
.vrr-seat.dead .vrr-ava{transform:rotate(8deg);}
.vrr-seat.dead .vrr-ava::after{content:"✕";position:absolute;inset:0;display:flex;align-items:center;justify-content:center;color:var(--ox);font-size:30px;font-weight:900;text-shadow:0 0 8px #000;}
.vrr-seat.empty .vrr-ava{border-style:dashed;border-color:#4a2f18;background:transparent;color:#5a4a30;font-size:16px;box-shadow:none;}
.vrr-seat.empty .nm{color:#5a4a30;border-color:#33220f;}
.vrr-seat.winner .vrr-ava{border-color:var(--brass);box-shadow:0 0 0 5px rgba(201,162,39,.3),0 0 34px rgba(255,207,122,.8);}
.vrr-crown{position:absolute;top:-16px;left:50%;transform:translateX(-50%);font-size:20px;filter:drop-shadow(0 0 8px rgba(255,207,122,.9));}
.vrr-banner{position:absolute;top:10px;left:50%;transform:translateX(-50%);text-align:center;pointer-events:none;width:92%;}
.vrr-banner .b1{font-family:Georgia,serif;font-size:15px;letter-spacing:2px;color:var(--bone);text-shadow:0 2px 8px #000;}
.vrr-banner .b2{font-size:10px;letter-spacing:2px;color:var(--amber);margin-top:3px;}
.vrr-banner .count{font-family:Georgia,serif;font-size:40px;color:var(--amber-hi);text-shadow:0 0 22px rgba(232,163,61,.7);}
.vrr-log{position:absolute;bottom:8px;left:50%;transform:translateX(-50%);width:92%;display:flex;flex-direction:column;gap:2px;pointer-events:none;}
.vrr-log div{font-size:9px;letter-spacing:.5px;color:var(--smoke);background:rgba(12,8,4,.66);border-left:2px solid #4a2f18;padding:2px 6px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
.vrr-log .bang{color:#e06a5a;border-color:var(--ox);}
.vrr-log .click{color:#9db87e;border-color:var(--ok);}
.vrr-log .win{color:var(--amber-hi);border-color:var(--brass);}
.vrr-log .join{color:var(--bone);border-color:var(--brass);}
.vrr-log .spin{color:var(--amber);border-color:var(--amber);}
.vrr-foot{border-top:1px solid #4a2f18;background:linear-gradient(180deg,#1c140c,#160e06);padding:12px 14px;max-height:38%;overflow-y:auto;scrollbar-width:thin;scrollbar-color:#5a3a1e #160e06;}
.vrr-foot::-webkit-scrollbar{width:8px;}
.vrr-foot::-webkit-scrollbar-track{background:#160e06;}
.vrr-foot::-webkit-scrollbar-thumb{background:linear-gradient(#6b4a1e,#3a2810);border-radius:4px;}
.vrr-foot::-webkit-scrollbar-thumb:hover{background:var(--brass);}
.vrr-cfg{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:8px;margin-bottom:10px;}
.vrr-cfg label{display:flex;flex-direction:column;gap:4px;font-size:9px;letter-spacing:1.5px;color:var(--smoke);}
.vrr-cfg select{background:#241a10;color:var(--bone);border:1px solid #5a3a1e;border-radius:8px;padding:8px;font-family:inherit;font-size:12px;}
.vrr-cfg select:focus{outline:none;border-color:var(--brass);}
.vrr-row{display:flex;gap:8px;flex-wrap:wrap;}
.vrr-btn{flex:1;min-width:120px;padding:12px;border-radius:10px;cursor:pointer;font-family:Georgia,serif;font-size:13px;letter-spacing:2px;border:1px solid #5a3a1e;background:linear-gradient(180deg,#3a2810,#241608);color:var(--bone);}
.vrr-btn:hover{border-color:var(--brass);color:var(--amber-hi);}
.vrr-btn.gold{border-color:var(--brass);background:linear-gradient(180deg,#6b4a1e,#3a2810);color:var(--amber-hi);font-weight:700;}
.vrr-btn.danger{border-color:#6b2018;background:linear-gradient(180deg,#4a1810,#2a0e08);color:#e06a5a;}
.vrr-btn:disabled{opacity:.45;cursor:not-allowed;}
.vrr-trigger{width:100%;padding:16px;border-radius:12px;cursor:pointer;font-family:Georgia,serif;font-size:17px;font-weight:900;letter-spacing:4px;color:var(--bone);background:linear-gradient(180deg,#7a2418,#4a140c);border:2px solid var(--brass);box-shadow:0 6px 20px rgba(0,0,0,.6),inset 0 1px 0 rgba(255,207,122,.35);text-shadow:0 2px 4px #000;}
.vrr-trigger:not(:disabled):hover{filter:brightness(1.2);}
.vrr-trigger:not(:disabled):active{transform:translateY(2px);}
.vrr-trigger:disabled{background:linear-gradient(180deg,#2a1a10,#1c140c);border-color:#4a2f18;color:#6b5a40;cursor:not-allowed;box-shadow:none;}
.vrr-stats{display:flex;gap:8px;margin-bottom:10px;}
.vrr-stat{flex:1;text-align:center;border:1px solid #4a2f18;border-radius:10px;padding:8px;background:#241a10;}
.vrr-stat b{display:block;font-family:Georgia,serif;font-size:18px;color:var(--amber-hi);}
.vrr-stat span{font-size:8px;letter-spacing:1.5px;color:var(--smoke);}
.vrr-note{font-size:9px;line-height:1.6;color:#7a6a50;margin-top:8px;}
.vrr-turnline{text-align:center;font-size:11px;letter-spacing:2px;color:var(--amber);margin-bottom:8px;}
.vrr-ember{position:absolute;width:5px;height:5px;border-radius:50%;pointer-events:none;animation:vrrEmber 1.4s ease-out forwards;}
@keyframes vrrEmber{to{transform:translate(var(--dx),var(--dy)) scale(0);opacity:0;}}
#vrr-launch{position:fixed;right:14px;bottom:86px;z-index:9990;padding:11px 16px;border-radius:12px;border:1px solid var(--brass,#c9a227);background:linear-gradient(160deg,#3a2810,#1c140c);color:#e8d9b5;font-family:Georgia,serif;font-size:13px;letter-spacing:2px;cursor:pointer;box-shadow:0 8px 24px rgba(0,0,0,.6);}
#vrr-launch:hover{color:#ffcf7a;border-color:#ffcf7a;}
#vrr-launch.live{animation:vrrLive 1.4s infinite;}
@keyframes vrrLive{0%,100%{box-shadow:0 8px 24px rgba(0,0,0,.6);}50%{box-shadow:0 8px 30px rgba(232,163,61,.55);}}
.vrr-toast{position:fixed;top:18px;left:50%;transform:translateX(-50%);z-index:10002;background:linear-gradient(90deg,#3a2810,#1c140c);border:1px solid #c9a227;border-radius:12px;padding:10px 18px;color:#ffcf7a;font-family:Georgia,serif;font-size:13px;letter-spacing:1px;box-shadow:0 10px 30px rgba(0,0,0,.7);animation:vrrTin .4s;}
@keyframes vrrTin{from{transform:translate(-50%,-26px);opacity:0;}to{transform:translate(-50%,0);opacity:1;}}
`;
    document.head.appendChild(style);

    // ---------- револьвер (вид сверху) ----------
    const GUN_SVG = '<svg viewBox="0 0 200 200"><g class="vrr-gunrot" id="vrr-gunrot">' +
        '<defs><linearGradient id="vrrSteel" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#8a8f96"/><stop offset=".5" stop-color="#565b63"/><stop offset="1" stop-color="#33373d"/></linearGradient>' +
        '<linearGradient id="vrrWood" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6b4a1e"/><stop offset="1" stop-color="#3a2810"/></linearGradient></defs>' +
        '<rect x="92" y="6" width="16" height="72" rx="4" fill="url(#vrrSteel)" stroke="#22262b" stroke-width="2"/>' +
        '<rect x="88" y="4" width="24" height="10" rx="3" fill="#33373d" stroke="#c9a227" stroke-width="1.5"/>' +
        '<rect x="96" y="14" width="8" height="60" fill="#22262b" opacity=".55"/>' +
        '<circle cx="100" cy="100" r="34" fill="url(#vrrSteel)" stroke="#22262b" stroke-width="3"/>' +
        '<circle cx="100" cy="100" r="26" fill="none" stroke="#c9a227" stroke-width="1.5" opacity=".8"/>' +
        [0, 1, 2, 3, 4, 5].map(i => { const a = (i * 60 - 90) * Math.PI / 180; return '<circle cx="' + (100 + 18 * Math.cos(a)).toFixed(1) + '" cy="' + (100 + 18 * Math.sin(a)).toFixed(1) + '" r="6.5" fill="#1c1f24" stroke="#8a8f96" stroke-width="1.5"/>'; }).join('') +
        '<circle cx="100" cy="100" r="6" fill="#c9a227" stroke="#22262b" stroke-width="2"/>' +
        '<path d="M84 128 Q78 168 92 186 L116 186 Q126 164 118 128 Z" fill="url(#vrrWood)" stroke="#22262b" stroke-width="2.5"/>' +
        '<path d="M92 140 Q100 150 110 140" fill="none" stroke="#c9a227" stroke-width="1.5" opacity=".7"/>' +
        '<rect x="94" y="126" width="12" height="14" rx="3" fill="#33373d"/>' +
        '<path d="M100 132 Q112 140 108 152" fill="none" stroke="#565b63" stroke-width="4"/>' +
        '</g></svg>';

    // ---------- сцена ----------
    function seatPos(i) {
        const a = (i * (360 / SEATS) - 90) * Math.PI / 180;
        return { left: 50 + 40 * Math.cos(a), top: 50 + 39 * Math.sin(a), deg: i * (360 / SEATS) };
    }
    function seatHtml(g) {
        let h = '';
        for (let i = 0; i < SEATS; i++) {
            const pos = seatPos(i);
            const p = g && g.players[i];
            if (!p) {
                if (g && g.state !== 'lobby') continue;
                h += '<div class="vrr-seat empty" style="left:' + pos.left + '%;top:' + pos.top + '%"><div class="vrr-ava">+</div><div class="nm">место ' + (i + 1) + '</div></div>';
                continue;
            }
            const av = avatars()[p.uid];
            const cls = ['vrr-seat'];
            if (p.uid === me().uid) cls.push('me');
            if (p.uid === g.host) cls.push('host');
            if (!p.alive) cls.push('dead');
            if (g.state === 'play' && g.target === p.uid) cls.push('target');
            if (g.state === 'done' && g.winner === p.uid) cls.push('winner');
            h += '<div class="' + cls.join(' ') + '" style="left:' + pos.left + '%;top:' + pos.top + '%">' +
                (g.state === 'done' && g.winner === p.uid ? '<span class="vrr-crown">👑</span>' : '') +
                '<div class="vrr-ava">' + (av ? '<img src="' + av + '" alt="">' : (p.nick || '?').charAt(0).toUpperCase()) + '</div>' +
                '<div class="nm">' + p.nick + '</div></div>';
        }
        return h;
    }
    function bannerHtml(g) {
        if (!g) return '<div class="b1">КОМНАТА ПУСТА</div><div class="b2">ЗАПУСТИ ИВЕНТ — СЯДЕШЬ ЗА СТОЛ ПЕРВЫМ</div>';
        if (g.state === 'lobby') return '<div class="count" id="vrr-count">--</div><div class="b2">ПРИЁМ ЗА СТОЛ · МЕСТ: ' + g.players.length + '/' + SEATS + '</div>';
        if (g.state === 'play') {
            const tp = g.players.find(p => p.uid === g.target);
            if (!spun) return '<div class="b1">РЕВОЛЬВЕР КРУТИТСЯ…</div><div class="b2">СУДЬБА ВЫБИРАЕТ ЖЕРТВУ</div>';
            return '<div class="b1">' + (g.target === me().uid ? 'ОН СМОТРИТ НА ТЕБЯ' : 'ОН СМОТРИТ НА ' + (tp ? tp.nick.toUpperCase() : '?')) + '</div>' +
                '<div class="b2">' + (g.target === me().uid ? 'ЖМИ КУРОК, ПОКА ОН НЕ ОСТЫЛ' : 'ЖДЁМ ВЫСТРЕЛА ИЛИ ЩЕЛЧКА') + (g.turnEnds ? ' · <span id="vrr-turn">--</span>' : '') + '</div>';
        }
        if (g.winner) { const w = g.players.find(p => p.uid === g.winner); return '<div class="b1">' + (w ? w.nick.toUpperCase() : '?') + ' — ПОСЛЕДНИЙ ЗА СТОЛОМ</div><div class="b2">СТАВКИ ЗАБРАНЫ · КОМНАТА ЗАКРЫТА</div>'; }
        return '<div class="b1">ИГРА ОСТАНОВЛЕНА</div><div class="b2">РЕВОЛЬВЕР УБРАН СО СТОЛА</div>';
    }
    function footHtml(g) {
        const s = myRec().stats;
        if (!g || g.state === 'done') {
            let h = '<div class="vrr-stats">' +
                '<div class="vrr-stat"><b>' + s.games + '</b><span>ИГР</span></div>' +
                '<div class="vrr-stat"><b>' + s.wins + '</b><span>ПОБЕД</span></div>' +
                '<div class="vrr-stat"><b>' + s.clicks + '</b><span>ЩЕЛЧКОВ</span></div>' +
                '<div class="vrr-stat"><b>' + s.deaths + '</b><span>ВЫБЫЛ</span></div></div>' +
                '<div class="vrr-cfg">' +
                '<label>ПАТРОНОВ В БАРАБАНЕ<select id="vrr-c-b"><option value="1">один</option><option value="2">два</option></select></label>' +
                '<label>ПРИЁМ ЗА СТОЛ<select id="vrr-c-j"><option value="10">10 сек</option><option value="20" selected>20 сек</option><option value="30">30 сек</option></select></label>' +
                '<label>ТАЙМАУТ КУРКА<select id="vrr-c-t"><option value="15">15 сек</option><option value="20" selected>20 сек</option><option value="30">30 сек</option><option value="0">без таймаута</option></select></label>' +
                '<label>ТЕМП ВРАЩЕНИЯ<select id="vrr-c-s"><option value="3.2">медленно</option><option value="2.4" selected>обычно</option><option value="1.6">быстро</option></select></label></div>' +
                '<div class="vrr-row"><button class="vrr-btn gold" data-act="start">ЗАПУСТИТЬ ИВЕНТ</button>' +
                '<button class="vrr-btn" data-act="ach">ДОСТИЖЕНИЯ</button>' +
                (g && g.state === 'done' && g.host === me().uid ? '<button class="vrr-btn gold" data-act="rematch">РЕВАНШ</button>' : '') + '</div>' +
                '<div class="vrr-note">Виртуальная игра на выбывание: «БАХ» — это вылет из-за стола и mute в ивенте, не более. Револьвер сам выбирает, на кого смотреть; нажать курок может только избранный. Ставки — очки и достижения.</div>';
            return h;
        }
        if (g.state === 'lobby') {
            const mine = g.players.some(p => p.uid === me().uid);
            return '<div class="vrr-row">' +
                (mine ? '<button class="vrr-btn danger" data-act="leave">ВСТАТЬ ИЗ-ЗА СТОЛА</button>' : '<button class="vrr-btn gold" data-act="join">СЕСТЬ ЗА СТОЛ</button>') +
                (g.host === me().uid ? '<button class="vrr-btn gold" data-act="force"' + (g.players.length < 2 ? ' disabled' : '') + '>НАЧАТЬ СЕЙЧАС</button><button class="vrr-btn danger" data-act="abort">ОТМЕНА</button>' : '') +
                '</div><div class="vrr-note">Каждый севший занимает своё место у стола. Револьвер ждёт на сукне.</div>';
        }
        const myP = g.players.find(p => p.uid === me().uid);
        const myTurn = g.target === me().uid && spun && myP && myP.alive;
        return '<div class="vrr-turnline">' + (myTurn ? 'ТВОЙ КУРОК' : spun ? 'КУРОК У ' + ((g.players.find(p => p.uid === g.target) || {}).nick || '?').toUpperCase() : 'БАРАБАН КРУТИТСЯ…') + '</div>' +
            '<button class="vrr-trigger" data-act="pull"' + (myTurn ? '' : ' disabled') + '>' + (myP && !myP.alive ? 'ТЫ ВЫБЫЛ — СМОТРИ' : myTurn ? 'СПУСТИТЬ КУРОК' : spun ? 'ЖДЁМ…' : '…') + '</button>' +
            '<div class="vrr-row" style="margin-top:8px;">' +
            (myP && myP.alive ? '<button class="vrr-btn danger" data-act="leave">УЙТИ (ЗАСЧИТАЕТСЯ ВЫЛЕТ)</button>' : '') +
            (g.host === me().uid ? '<button class="vrr-btn danger" data-act="abort">ОСТАНОВИТЬ</button>' : '') + '</div>';
    }
    function render() {
        if (!panel) return;
        const g = G && (G.channelId === chan() || G.players.some(p => p.uid === me().uid)) ? G : null;
        panel.querySelector('#vrr-banner').innerHTML = bannerHtml(g);
        panel.querySelector('#vrr-seats').innerHTML = seatHtml(g);
        panel.querySelector('#vrr-foot').innerHTML = footHtml(g);
        panel.querySelector('#vrr-log').innerHTML = g ? g.log.slice(-3).map(l => '<div class="' + l.kind + '">' + l.text + '</div>').join('') : '';
        panel.querySelector('#vrr-snd').textContent = Snd.on ? '🔊' : '🔇';
        const lb = document.getElementById('vrr-launch');
        if (lb) lb.classList.toggle('live', !!(G && G.state !== 'done' && (G.channelId === chan() || G.players.some(p => p.uid === me().uid))));
    }

    // ---------- вращение и выстрел ----------
    function gunEl() { return panel ? panel.querySelector('#vrr-gunrot') : null; }
    function doSpin(g) {
        const el = gunEl();
        if (!el) return;
        spun = false;
        clearTimeout(spinTO); clearInterval(ratchetIV);
        const idx = g.players.findIndex(p => p.uid === g.target);
        const want = idx >= 0 ? seatPos(idx).deg : 0;
        const cur = ((rot % 360) + 360) % 360;
        const delta = ((want - cur) + 360) % 360;
        rot += 720 + delta;
        el.style.transitionDuration = g.cfg.spin + 's';
        el.style.transform = 'rotate(' + rot + 'deg)';
        let n = 0;
        ratchetIV = setInterval(() => { Snd.tick(); if (++n > 40) clearInterval(ratchetIV); }, Math.max(50, g.cfg.spin * 1000 / 34));
        spinTO = setTimeout(() => { clearInterval(ratchetIV); spun = true; render(); }, g.cfg.spin * 1000 + 80);
        render();
    }
    function tipXY() {
        const scene = panel.querySelector('.vrr-scene');
        const r = scene.getBoundingClientRect();
        const table = Math.min(r.width * 0.56, 320);
        const rad = (rot - 90) * Math.PI / 180;
        const dist = table * 0.30;
        return { x: r.width / 2 + dist * Math.cos(rad), y: r.height / 2 + dist * Math.sin(rad) };
    }
    function resultFX(hit) {
        const scene = panel.querySelector('.vrr-scene');
        const t = tipXY();
        if (hit) {
            Snd.bang();
            const f = panel.querySelector('#vrr-flash');
            f.style.left = t.x + 'px'; f.style.top = t.y + 'px';
            f.classList.add('on');
            panel.querySelector('#vrr-room').classList.add('shake');
            setTimeout(() => { f.classList.remove('on'); panel.querySelector('#vrr-room').classList.remove('shake'); }, 460);
        } else {
            Snd.click();
        }
        const p = document.createElement('div');
        p.className = 'vrr-puff';
        p.style.left = t.x + 'px'; p.style.top = t.y + 'px';
        p.style.setProperty('--px', (Math.random() * 60 - 30) + 'px');
        p.style.setProperty('--py', (-40 - Math.random() * 40) + 'px');
        scene.appendChild(p);
        setTimeout(() => p.remove(), 1200);
    }
    function winFX() {
        Snd.win();
        const scene = panel.querySelector('.vrr-scene');
        const colors = ['#e8a33d', '#ffcf7a', '#c9a227', '#b3261e', '#e8d9b5', '#6f8f5a'];
        for (let i = 0; i < 40; i++) {
            const s = document.createElement('span');
            s.className = 'vrr-ember';
            s.style.left = '50%'; s.style.top = '50%';
            s.style.background = colors[i % colors.length];
            s.style.setProperty('--dx', (Math.random() * 520 - 260) + 'px');
            s.style.setProperty('--dy', (Math.random() * 460 - 230) + 'px');
            scene.appendChild(s);
            setTimeout(() => s.remove(), 1500);
        }
    }
    function grantToast(ids) {
        if (window.VXAch) return;
        (ids || []).forEach((id, i) => setTimeout(() => {
            const t = document.createElement('div');
            t.className = 'vrr-toast';
            t.textContent = '🏅 ' + (ACH_NAMES[id] || id);
            document.body.appendChild(t);
            setTimeout(() => t.remove(), 3400);
        }, i * 650));
    }

    // ---------- панель ----------
    function buildDust() {
        let h = '';
        for (let i = 0; i < 16; i++) {
            h += '<span style="left:' + (30 + Math.random() * 40) + '%;top:' + (12 + Math.random() * 40) + '%;--dx:' + (Math.random() * 80 - 40) + 'px;--dy:' + (60 + Math.random() * 90) + 'px;animation-duration:' + (7 + Math.random() * 8) + 's;animation-delay:-' + (Math.random() * 8) + 's"></span>';
        }
        return h;
    }
    function openPanel() {
        Snd.unlock();
        if (panel) { closePanel(); return; }
        panel = document.createElement('div');
        panel.id = 'vrr-scrim';
        panel.innerHTML = '<div id="vrr-room">' +
            '<div class="vrr-head"><h1>КОМНАТА №' + (chan() || '—').toString().slice(-4).toUpperCase() + '<small>РУССКАЯ РУЛЕТКА · СТАВКИ: ОЧКИ И ДОСТИЖЕНИЯ</small></h1>' +
            '<button class="vrr-hbtn" id="vrr-snd" title="звук комнаты">🔊</button>' +
            '<button class="vrr-hbtn" data-act="close" title="выйти из комнаты">✕</button></div>' +
            '<div class="vrr-scene">' +
            '<div class="vrr-lampcord"></div><div class="vrr-lamp"></div><div class="vrr-lampbulb"></div>' +
            '<div class="vrr-smoke"><i style="left:16%;top:30%;"></i><i style="left:58%;top:22%;animation-delay:-6s;"></i><i style="left:38%;top:52%;animation-delay:-11s;"></i></div>' +
            '<div class="vrr-dust">' + buildDust() + '</div>' +
            '<div class="vrr-table">' +
            '<svg class="vrr-prop" style="left:12%;top:16%;width:34px;" viewBox="0 0 40 56"><rect x="2" y="2" width="26" height="38" rx="3" fill="#e8d9b5" stroke="#3a2810" transform="rotate(-8 15 20)"/><rect x="12" y="14" width="26" height="38" rx="3" fill="#d9c9a5" stroke="#3a2810" transform="rotate(6 25 33)"/><text x="18" y="34" font-size="14" fill="#7a2418" transform="rotate(6 25 33)">A</text></svg>' +
            '<svg class="vrr-prop" style="right:12%;bottom:14%;width:26px;" viewBox="0 0 30 40"><path d="M4 4 L26 4 L22 36 L8 36 Z" fill="rgba(232,163,61,.35)" stroke="#c9a227" stroke-width="1.5"/><rect x="8" y="20" width="14" height="14" fill="rgba(179,38,30,.5)"/></svg>' +
            '<div class="vrr-gun">' + GUN_SVG + '</div>' +
            '</div>' +
            '<div id="vrr-seats" style="position:absolute;inset:0;"></div>' +
            '<div class="vrr-flash" id="vrr-flash"></div>' +
            '<div class="vrr-banner" id="vrr-banner"></div>' +
            '<div class="vrr-log" id="vrr-log"></div>' +
            '<div class="vrr-grain"></div>' +
            '</div>' +
            '<div class="vrr-foot" id="vrr-foot"></div></div>';
        document.body.appendChild(panel);
        seenSpin = -1; spun = true; rot = 0;
        render();
        Snd.startAmb();
        VXApp.Network.transmit({ type: 'rr_req', channelId: chan() });
        VXApp.Network.transmit({ type: 'ach_req' });
        panel.addEventListener('click', e => {
            if (e.target === panel) { closePanel(); return; }
            const el = e.target.closest('[data-act]');
            if (!el) return;
            Snd.unlock();
            const act = el.dataset.act;
            if (act === 'close') { closePanel(); return; }
            if (act === 'start' || act === 'rematch') {
                const cfg = act === 'rematch' && G ? G.cfg : {
                    bullets: parseInt(panel.querySelector('#vrr-c-b').value, 10),
                    join: parseInt(panel.querySelector('#vrr-c-j').value, 10),
                    turn: parseInt(panel.querySelector('#vrr-c-t').value, 10),
                    spin: parseFloat(panel.querySelector('#vrr-c-s').value)
                };
                VXApp.Network.transmit({ type: 'rr_start', channelId: chan(), cfg: cfg });
            }
            else if (act === 'join') { Snd.join(); VXApp.Network.transmit({ type: 'rr_join', channelId: chan() }); }
            else if (act === 'leave') VXApp.Network.transmit({ type: 'rr_leave', channelId: chan() });
            else if (act === 'pull') VXApp.Network.transmit({ type: 'rr_pull', channelId: chan() });
            else if (act === 'force') VXApp.Network.transmit({ type: 'rr_force', channelId: chan() });
            else if (act === 'abort') VXApp.Network.transmit({ type: 'rr_abort', channelId: chan() });
            else if (act === 'ach') { if (window.VXAch) window.VXAch.open(); else VXApp.UI.showToast('Достижения: ' + (myRec().unlocked.map(id => ACH_NAMES[id] || id).join(', ') || 'пока пусто'), 'info'); }
        });
        panel.querySelector('#vrr-snd').onclick = () => { Snd.setOn(!Snd.on); render(); };
        clearInterval(tickIV);
        tickIV = setInterval(() => {
            if (!panel || !G) return;
            const c = panel.querySelector('#vrr-count');
            if (c && G.state === 'lobby') c.textContent = Math.max(0, Math.ceil((G.joinEnds - Date.now()) / 1000)) + 'с';
            const t = panel.querySelector('#vrr-turn');
            if (t && G.state === 'play' && G.turnEnds) {
                const left = Math.max(0, Math.ceil((G.turnEnds - Date.now()) / 1000));
                t.textContent = left + 'с';
                if (left <= 3 && left > 0 && G.target === me().uid) Snd.tick();
            }
        }, 220);
    }
    function closePanel() {
        if (!panel) return;
        panel.remove(); panel = null;
        clearInterval(tickIV); tickIV = null;
        clearTimeout(spinTO); clearInterval(ratchetIV);
        Snd.stopAmb();
    }

    // ---------- сеть ----------
    function onWs(ev) {
        let d; try { d = JSON.parse(ev.data); } catch (e) { return; }
        if (!d) return;
        if (d.type === 'ach_list' && d.uid === me().uid) { achCache[d.uid] = d.record; if (panel) render(); return; }
        if (d.type === 'ach_grant' && d.uid === me().uid) { achCache[d.uid] = d.record; grantToast(d.ids); if (panel) render(); return; }
        if (d.type !== 'rr_state' || !d.game) return;
        const prev = G;
        G = d.game;
        const involved = G.channelId === chan() || G.players.some(p => p.uid === me().uid);
        if (!involved) { if (panel) render(); return; }
        if (G.state === 'play' && G.spinSeq !== seenSpin) { seenSpin = G.spinSeq; if (panel) doSpin(G); }
        if (G.last && G.last.t !== lastResultT) {
            lastResultT = G.last.t;
            if (panel) resultFX(G.last.hit);
            if (G.last.hit && G.last.uid === me().uid) {
                try { window.VXVoice && window.VXVoice.setMuted && window.VXVoice.setMuted(true); } catch (e) {}
                VXApp.UI.showToast('💥 БАХ! Ты выбыл из-за стола. Микрофон ивента заглушен.', 'error');
            }
        }
        if (G.state === 'done') {
            try { window.VXVoice && window.VXVoice.setMuted && window.VXVoice.setMuted(false); } catch (e) {}
            const key = G.channelId + ':' + (G.winner || 'none') + ':' + G.token;
            if (G.winner && key !== lastWinKey) {
                lastWinKey = key;
                if (panel) winFX();
                if (G.winner === me().uid) VXApp.UI.showToast('👑 ПОБЕДА! Ты последний за столом.', 'info');
            }
            spun = true;
        }
        if (prev && prev.state === 'lobby' && G.state === 'play' && panel) Snd.join();
        if (panel) render();
    }
    const origConnect = VXNetwork.prototype.connect;
    VXNetwork.prototype.connect = function (url) {
        const r = origConnect.call(this, url);
        const s = VXState.network.socket;
        if (s) {
            s.addEventListener('message', onWs);
            s.addEventListener('open', () => setTimeout(() => {
                VXApp.Network.transmit({ type: 'rr_req', channelId: chan() });
                VXApp.Network.transmit({ type: 'ach_req' });
            }, 2600));
        }
        return r;
    };

    // ---------- вход ----------
    function inject() {
        if (document.getElementById('vrr-launch')) return;
        const b = document.createElement('button');
        b.id = 'vrr-launch';
        b.textContent = '🎲 РУЛЕТКА';
        b.onclick = openPanel;
        document.body.appendChild(b);
    }
    setTimeout(inject, 1500);
    setInterval(inject, 6000);
    window.VXRoulette = { open: openPanel, state: () => G };
})();

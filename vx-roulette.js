// ===================== VDEX ROULETTE EVENT v1 =====================
// Ивент «Русская рулетка» для голосового/текстового канала + интеграция достижений.
// Виртуальная игра на выбывание: «БАХ» = вылет из раунда, никаких реальных действий.
(function () {
    const LS_SND = 'vx_rr_snd';
    let G = null, panel = null, tickTimer = null, lastBang = 0;
    const me = () => VXState.user || {};
    const chan = () => VXState.ui.activeChannelId || 'global';

    // ---------- звук (WebAudio, синтез, без файлов) ----------
    const Snd = {
        ctx: null,
        on: localStorage.getItem(LS_SND) !== '0',
        unlock() { if (!this.ctx) { try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {} } if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume(); },
        env(g, t0, a, d, peak) { g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(peak, t0 + a); g.gain.exponentialRampToValueAtTime(0.0001, t0 + a + d); },
        noise(dur) { const c = this.ctx, b = c.createBuffer(1, c.sampleRate * dur, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; const s = c.createBufferSource(); s.buffer = b; return s; },
        click() { if (!this.on || !this.ctx) return; const c = this.ctx, t = c.currentTime, s = this.noise(0.06), f = c.createBiquadFilter(), g = c.createGain(); f.type = 'highpass'; f.frequency.value = 2500; s.connect(f); f.connect(g); g.connect(c.destination); this.env(g, t, 0.005, 0.06, 0.5); s.start(t); },
        bang() { if (!this.on || !this.ctx) return; const c = this.ctx, t = c.currentTime, s = this.noise(0.5), f = c.createBiquadFilter(), g = c.createGain(); f.type = 'lowpass'; f.frequency.setValueAtTime(3000, t); f.frequency.exponentialRampToValueAtTime(120, t + 0.4); s.connect(f); f.connect(g); g.connect(c.destination); this.env(g, t, 0.005, 0.45, 0.9); s.start(t); const o = c.createOscillator(), g2 = c.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.35); o.connect(g2); g2.connect(c.destination); this.env(g2, t, 0.005, 0.35, 0.8); o.start(t); o.stop(t + 0.4); },
        win() { if (!this.on || !this.ctx) return; const c = this.ctx, t = c.currentTime; [523, 659, 784, 1046].forEach((fr, i) => { const o = c.createOscillator(), g = c.createGain(); o.type = 'square'; o.frequency.value = fr; o.connect(g); g.connect(c.destination); this.env(g, t + i * 0.11, 0.01, 0.22, 0.18); o.start(t + i * 0.11); o.stop(t + i * 0.11 + 0.25); }); },
        tick() { if (!this.on || !this.ctx) return; const c = this.ctx, t = c.currentTime, o = c.createOscillator(), g = c.createGain(); o.type = 'sine'; o.frequency.value = 1200; o.connect(g); g.connect(c.destination); this.env(g, t, 0.002, 0.04, 0.12); o.start(t); o.stop(t + 0.05); }
    };

    const style = document.createElement('style');
    style.textContent = `
#vrr-scrim{position:fixed;inset:0;background:radial-gradient(ellipse at 50% 30%,rgba(255,0,90,.14),transparent 60%),rgba(2,2,6,.86);backdrop-filter:blur(3px);z-index:9995;display:flex;align-items:center;justify-content:center;}
#vrr-arena{width:min(560px,94vw);max-height:88vh;display:flex;flex-direction:column;background:linear-gradient(180deg,#0b0b12,#07070c);border:1px solid rgba(255,45,120,.45);border-radius:16px;box-shadow:0 0 40px rgba(255,45,120,.22),inset 0 0 60px rgba(0,229,255,.05);overflow:hidden;position:relative;font-family:var(--font-mono,monospace);}
#vrr-arena::before{content:"";position:absolute;inset:0;pointer-events:none;background:repeating-linear-gradient(0deg,rgba(255,255,255,.025) 0 1px,transparent 1px 3px);mix-blend-mode:overlay;}
#vrr-arena.shake{animation:vrrShake .45s;}
@keyframes vrrShake{0%,100%{transform:none;}20%{transform:translate(-6px,3px) rotate(-.6deg);}40%{transform:translate(5px,-4px) rotate(.5deg);}60%{transform:translate(-4px,2px);}80%{transform:translate(3px,-2px);}}
#vrr-flash{position:absolute;inset:0;background:radial-gradient(circle at 50% 45%,rgba(255,220,120,.95),rgba(255,45,120,.6) 40%,transparent 75%);opacity:0;pointer-events:none;transition:opacity .5s;}
#vrr-flash.on{opacity:1;transition:opacity .02s;}
.vrr-head{display:flex;align-items:center;gap:10px;padding:12px 14px;border-bottom:1px solid rgba(255,45,120,.3);background:rgba(255,45,120,.06);}
.vrr-title{flex:1;color:#ff2d78;letter-spacing:3px;font-weight:800;font-size:14px;text-shadow:0 0 12px rgba(255,45,120,.7);}
.vrr-hbtn{background:#101018;border:1px solid #2a2a3a;color:#9adfff;border-radius:8px;padding:5px 10px;cursor:pointer;font-size:13px;}
.vrr-hbtn:hover{border-color:#00e5ff;color:#00e5ff;}
.vrr-body{padding:14px;overflow-y:auto;flex:1;scrollbar-width:thin;scrollbar-color:#ff2d78 #101018;}
.vrr-body::-webkit-scrollbar{width:8px;}
.vrr-body::-webkit-scrollbar-track{background:#101018;}
.vrr-body::-webkit-scrollbar-thumb{background:linear-gradient(#ff2d78,#7a1030);border-radius:4px;}
.vrr-body::-webkit-scrollbar-thumb:hover{background:#ff2d78;}
.vrr-cyl{display:block;margin:6px auto 10px;filter:drop-shadow(0 0 14px rgba(0,229,255,.35));}
.vrr-cyl .rot{transition:transform .5s cubic-bezier(.2,1.4,.4,1);transform-origin:110px 110px;}
.vrr-ch{fill:#0d0d16;stroke:#00e5ff;stroke-width:2;}
.vrr-ch.hot{fill:#ff2d78;stroke:#ffd75e;filter:drop-shadow(0 0 8px #ff2d78);}
.vrr-ch.spent{fill:#1a1a24;stroke:#3a3a4a;}
.vrr-turnline{text-align:center;color:#ffd75e;font-size:13px;letter-spacing:1px;margin:4px 0 10px;text-shadow:0 0 10px rgba(255,215,94,.6);}
.vrr-pull{display:block;width:100%;padding:14px;font-size:16px;font-weight:900;letter-spacing:3px;color:#0b0b12;background:linear-gradient(90deg,#ff2d78,#ff7a3c);border:none;border-radius:10px;cursor:pointer;box-shadow:0 0 22px rgba(255,45,120,.5);}
.vrr-pull:disabled{background:#1a1a24;color:#555;box-shadow:none;cursor:not-allowed;}
.vrr-pull:not(:disabled):hover{filter:brightness(1.15);}
.vrr-players{display:flex;flex-wrap:wrap;gap:6px;margin:10px 0;}
.vrr-p{padding:5px 10px;border-radius:14px;border:1px solid #2a2a3a;background:#101018;color:#c8c8d8;font-size:11px;}
.vrr-p.turn{border-color:#ffd75e;color:#ffd75e;box-shadow:0 0 10px rgba(255,215,94,.4);}
.vrr-p.dead{opacity:.4;text-decoration:line-through;border-color:#552222;}
.vrr-p.me{border-color:#00e5ff;}
.vrr-log{border:1px solid #1c1c26;border-radius:10px;background:#0a0a10;padding:8px;max-height:130px;overflow-y:auto;font-size:11px;line-height:1.6;scrollbar-width:thin;scrollbar-color:#ff2d78 #0a0a10;}
.vrr-log::-webkit-scrollbar{width:6px;}
.vrr-log::-webkit-scrollbar-thumb{background:#7a1030;border-radius:3px;}
.vrr-log .bang{color:#ff2d78;font-weight:700;}
.vrr-log .click{color:#7ec850;}
.vrr-log .win{color:#ffd75e;font-weight:700;}
.vrr-log .sys{color:#8888a0;}
.vrr-log .join{color:#00e5ff;}
.vrr-cfg{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:10px 0;}
.vrr-cfg label{display:flex;flex-direction:column;gap:4px;color:#8888a0;font-size:10px;letter-spacing:1px;}
.vrr-cfg select{background:#0d0d16;color:#c8c8d8;border:1px solid #2a2a3a;border-radius:8px;padding:7px;font-family:inherit;}
.vrr-row{display:flex;gap:8px;margin-top:10px;}
.vrr-btn{flex:1;padding:11px;border-radius:10px;cursor:pointer;font-family:inherit;font-weight:700;letter-spacing:1px;border:1px solid #00e5ff66;background:#06161a;color:#00e5ff;}
.vrr-btn.warn{border-color:#ffd75e66;background:#16140a;color:#ffd75e;}
.vrr-btn.danger{border-color:#ff2d7866;background:#160a10;color:#ff2d78;}
.vrr-btn:disabled{opacity:.4;cursor:not-allowed;}
.vrr-stats{display:flex;gap:8px;margin:8px 0;}
.vrr-stat{flex:1;text-align:center;border:1px solid #1c1c26;border-radius:10px;padding:8px;background:#0a0a10;}
.vrr-stat b{display:block;color:#00e5ff;font-size:16px;}
.vrr-stat span{color:#666680;font-size:9px;letter-spacing:1px;}
.vrr-count{font-size:34px;font-weight:900;color:#ff2d78;text-align:center;text-shadow:0 0 18px rgba(255,45,120,.8);}
.vrr-win{text-align:center;padding:10px 0;}
.vrr-win .crown{font-size:44px;filter:drop-shadow(0 0 16px #ffd75e);}
.vrr-win h3{color:#ffd75e;letter-spacing:2px;margin:6px 0;}
.vrr-spark{position:absolute;width:6px;height:6px;border-radius:50%;pointer-events:none;animation:vrrFly 1.1s ease-out forwards;}
@keyframes vrrFly{to{transform:translate(var(--dx),var(--dy)) scale(0);opacity:0;}}
.vrr-note{color:#666680;font-size:10px;line-height:1.5;margin-top:8px;}
#vrr-launch{position:fixed;right:14px;bottom:86px;z-index:9990;padding:10px 14px;border-radius:12px;border:1px solid #ff2d7888;background:linear-gradient(135deg,#160a10,#0b0b12);color:#ff2d78;font-weight:800;letter-spacing:2px;cursor:pointer;box-shadow:0 0 18px rgba(255,45,120,.35);font-family:var(--font-mono,monospace);}
#vrr-launch:hover{filter:brightness(1.25);}
#vrr-launch.live{animation:vrrPulse 1.2s infinite;}
@keyframes vrrPulse{0%,100%{box-shadow:0 0 12px rgba(255,45,120,.35);}50%{box-shadow:0 0 26px rgba(255,45,120,.8);}}
`;
    document.head.appendChild(style);

    // ---------- цилиндр ----------
    function cylHtml(g) {
        const rot = g ? (g.chamber * 60) : 0;
        let chambers = '';
        for (let i = 0; i < 6; i++) {
            const a = (i * 60 - 90) * Math.PI / 180;
            const x = 110 + 62 * Math.cos(a), y = 110 + 62 * Math.sin(a);
            let cls = 'vrr-ch';
            if (g && g.last && g.last.chamber === i) cls += g.last.hit ? ' hot' : ' spent';
            chambers += '<circle class="' + cls + '" cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="20"/>';
        }
        return '<svg class="vrr-cyl" width="220" height="220" viewBox="0 0 220 220">' +
            '<circle cx="110" cy="110" r="100" fill="#0d0d16" stroke="#ff2d78" stroke-width="3"/>' +
            '<circle cx="110" cy="110" r="86" fill="none" stroke="#2a2a3a" stroke-width="1"/>' +
            '<g class="rot" style="transform:rotate(' + rot + 'deg)">' + chambers + '</g>' +
            '<circle cx="110" cy="110" r="16" fill="#101018" stroke="#00e5ff" stroke-width="2"/>' +
            '<path d="M110 4 L118 22 L102 22 Z" fill="#ffd75e"/></svg>';
    }
    function sparks(arena) {
        const colors = ['#ff2d78', '#00e5ff', '#ffd75e', '#7ec850', '#ff7a3c', '#c86bff'];
        for (let i = 0; i < 42; i++) {
            const s = document.createElement('span');
            s.className = 'vrr-spark';
            s.style.left = '50%'; s.style.top = '40%';
            s.style.background = colors[i % colors.length];
            s.style.setProperty('--dx', (Math.random() * 480 - 240) + 'px');
            s.style.setProperty('--dy', (Math.random() * 420 - 210) + 'px');
            arena.appendChild(s);
            setTimeout(() => s.remove(), 1200);
        }
    }

    // ---------- рендер ----------
    function playersHtml(g) {
        const turnUid = g.state === 'play' ? g.order[g.turn] : null;
        return '<div class="vrr-players">' + g.players.map(p =>
            '<span class="vrr-p' + (p.uid === turnUid ? ' turn' : '') + (p.alive ? '' : ' dead') + (p.uid === me().uid ? ' me' : '') + '">' +
            (p.alive ? '● ' : '✕ ') + p.nick + '</span>').join('') + '</div>';
    }
    function logHtml(g) {
        return '<div class="vrr-log" id="vrr-log">' + g.log.map(l => '<div class="' + l.kind + '">' + l.text + '</div>').join('') + '</div>';
    }
    function bodyHtml() {
        const g = G && G.channelId === chan() ? G : null;
        if (!g || g.state === 'done') {
            const s = (window.VXAch && window.VXAch.myStats()) || { games: 0, wins: 0, clicks: 0 };
            let h = '<div class="vrr-stats">' +
                '<div class="vrr-stat"><b>' + s.games + '</b><span>МАТЧЕЙ</span></div>' +
                '<div class="vrr-stat"><b>' + s.wins + '</b><span>ПОБЕД</span></div>' +
                '<div class="vrr-stat"><b>' + s.clicks + '</b><span>ЩЕЛЧКОВ</span></div></div>';
            if (g && g.state === 'done' && g.winner) {
                const w = g.players.find(p => p.uid === g.winner);
                h += '<div class="vrr-win"><div class="crown">👑</div><h3>' + (w ? w.nick : '?') + ' — ПОСЛЕДНИЙ ГЕРОЙ</h3></div>' + logHtml(g);
            }
            h += '<div class="vrr-cfg">' +
                '<label>ПУЛЬ В БАРАБАНЕ<select id="vrr-c-b"><option value="1">1</option><option value="2">2</option></select></label>' +
                '<label>РЕЖИМ<select id="vrr-c-m"><option value="seq">каморы по кругу</option><option value="spin">крутить каждый ход</option></select></label>' +
                '<label>ПРИЁМ УЗЛОВ<select id="vrr-c-j"><option value="10">10 сек</option><option value="20" selected>20 сек</option><option value="30">30 сек</option></select></label>' +
                '<label>ТАЙМАУТ ХОДА<select id="vrr-c-t"><option value="15">15 сек</option><option value="20" selected>20 сек</option><option value="30">30 сек</option><option value="0">без таймаута</option></select></label></div>' +
                '<div class="vrr-row"><button class="vrr-btn" data-act="start">🎲 ЗАПУСТИТЬ ИВЕНТ</button>' +
                '<button class="vrr-btn warn" data-act="ach">🏅 ДОСТИЖЕНИЯ</button></div>' +
                (g && g.state === 'done' && g.host === me().uid ? '<div class="vrr-row"><button class="vrr-btn" data-act="rematch">РЕВАНШ</button></div>' : '') +
                '<div class="vrr-note">Виртуальная игра на выбывание: «БАХ» означает вылет из раунда и mute-статус в ивенте. Ставки — только очки и достижения. Ивент видят все узлы текущего канала; ведущий — ты.</div>';
            return h;
        }
        if (g.state === 'lobby') {
            return '<div class="vrr-count" id="vrr-count">--</div>' +
                '<div class="vrr-turnline">ПРИЁМ УЗЛОВ НА АРЕНУ · канал ' + g.channelId + '</div>' +
                playersHtml(g) + logHtml(g) +
                '<div class="vrr-row">' +
                (rr_player_me(g) ? '<button class="vrr-btn danger" data-act="leave">ПОКИНУТЬ</button>' : '<button class="vrr-btn" data-act="join">ВОЙТИ НА АРЕНУ</button>') +
                (g.host === me().uid ? '<button class="vrr-btn warn" data-act="force">СТАРТ СЕЙЧАС</button><button class="vrr-btn danger" data-act="abort">ОТМЕНА</button>' : '') +
                '</div>';
        }
        const myTurn = g.order[g.turn] === me().uid;
        const myP = rr_player_me(g);
        const tension = g.cfg.mode === 'seq' ? Math.round((g.chamber / 6) * 100) : 17 * g.cfg.bullets;
        return cylHtml(g) +
            '<div class="vrr-turnline">' + (myTurn ? '⚠ ТВОЙ ХОД — ЖМИ КУРОК' : 'ХОД: ' + (g.players.find(p => p.uid === g.order[g.turn]) || {}).nick) +
            (g.turnEnds ? ' · <span id="vrr-turnleft">--</span>' : '') + '</div>' +
            '<div class="vrr-note" style="text-align:center;margin:0 0 8px;">НАПРЯЖЕНИЕ БАРАБАНА: ' + tension + '%</div>' +
            playersHtml(g) +
            '<button class="vrr-pull" data-act="pull"' + (myTurn && myP && myP.alive ? '' : ' disabled') + '>' + (myP && !myP.alive ? 'ТЫ ВЫБЫЛ — НАБЛЮДАЙ' : myTurn ? '🔫 СПУСТИТЬ КУРОК' : 'ЖДЁМ ХОДА…') + '</button>' +
            '<div class="vrr-row">' + (myP && myP.alive ? '<button class="vrr-btn danger" data-act="leave">СБЕЖАТЬ (засчитается вылет)</button>' : '') +
            (g.host === me().uid ? '<button class="vrr-btn danger" data-act="abort">ОСТАНОВИТЬ ИВЕНТ</button>' : '') + '</div>' +
            logHtml(g);
    }
    function rr_player_me(g) { return g.players.find(p => p.uid === me().uid); }
    function render() {
        if (!panel) return;
        panel.querySelector('#vrr-body').innerHTML = bodyHtml();
        const lg = panel.querySelector('#vrr-log');
        if (lg) lg.scrollTop = lg.scrollHeight;
        const sndBtn = panel.querySelector('#vrr-snd');
        sndBtn.textContent = Snd.on ? '🔊' : '🔇';
        const launch = document.getElementById('vrr-launch');
        if (launch) launch.classList.toggle('live', !!(G && G.channelId === chan() && G.state !== 'done'));
    }
    function openPanel() {
        Snd.unlock();
        if (panel) { panel.remove(); panel = null; stopTick(); return; }
        panel = document.createElement('div');
        panel.id = 'vrr-scrim';
        panel.innerHTML = '<div id="vrr-arena"><div id="vrr-flash"></div>' +
            '<div class="vrr-head"><span class="vrr-title">🎲 РУССКАЯ РУЛЕТКА · ИВЕНТ</span>' +
            '<button class="vrr-hbtn" id="vrr-snd" title="звук">🔊</button>' +
            '<button class="vrr-hbtn" data-act="close">✕</button></div>' +
            '<div class="vrr-body" id="vrr-body"></div></div>';
        document.body.appendChild(panel);
        render();
        startTick();
        VXApp.Network.transmit({ type: 'rr_req', channelId: chan() });
        panel.addEventListener('click', e => {
            const el = e.target.closest('[data-act]');
            if (!el) return;
            const act = el.dataset.act;
            Snd.unlock();
            if (act === 'close') { panel.remove(); panel = null; stopTick(); return; }
            if (act === 'start' || act === 'rematch') {
                const cfg = act === 'rematch' && G ? G.cfg : {
                    bullets: parseInt(panel.querySelector('#vrr-c-b').value, 10),
                    mode: panel.querySelector('#vrr-c-m').value,
                    join: parseInt(panel.querySelector('#vrr-c-j').value, 10),
                    turn: parseInt(panel.querySelector('#vrr-c-t').value, 10)
                };
                VXApp.Network.transmit({ type: 'rr_start', channelId: chan(), cfg: cfg });
            }
            else if (act === 'join') VXApp.Network.transmit({ type: 'rr_join', channelId: chan() });
            else if (act === 'leave') VXApp.Network.transmit({ type: 'rr_leave', channelId: chan() });
            else if (act === 'pull') VXApp.Network.transmit({ type: 'rr_pull', channelId: chan() });
            else if (act === 'abort') VXApp.Network.transmit({ type: 'rr_abort', channelId: chan() });
            else if (act === 'force') { VXApp.Network.transmit({ type: 'rr_leave', channelId: chan() }); VXApp.Network.transmit({ type: 'rr_join', channelId: chan() }); VXApp.Network.transmit({ type: 'rr_start', channelId: chan(), cfg: G ? G.cfg : {} }); }
            else if (act === 'ach') { if (window.VXAch) window.VXAch.open(); }
        });
        panel.querySelector('#vrr-snd').onclick = () => {
            Snd.on = !Snd.on;
            localStorage.setItem(LS_SND, Snd.on ? '1' : '0');
            render();
        };
        panel.addEventListener('click', e => { if (e.target === panel) { panel.remove(); panel = null; stopTick(); } });
    }

    // ---------- таймеры обратного отсчёта ----------
    function startTick() {
        stopTick();
        tickTimer = setInterval(() => {
            if (!panel || !G) return;
            const c = panel.querySelector('#vrr-count');
            if (c && G.state === 'lobby') {
                const left = Math.max(0, Math.ceil((G.joinEnds - Date.now()) / 1000));
                c.textContent = left + 'с';
                if (left <= 3 && left > 0) Snd.tick();
            }
            const t = panel.querySelector('#vrr-turnleft');
            if (t && G.state === 'play' && G.turnEnds) {
                const left = Math.max(0, Math.ceil((G.turnEnds - Date.now()) / 1000));
                t.textContent = left + 'с';
                if (left <= 3 && left > 0 && G.order[G.turn] === me().uid) Snd.tick();
            }
        }, 250);
    }
    function stopTick() { if (tickTimer) { clearInterval(tickTimer); tickTimer = null; } }

    // ---------- сеть ----------
    function onWs(ev) {
        let d; try { d = JSON.parse(ev.data); } catch (e) { return; }
        if (!d) return;
        if (d.type === 'rr_state' && d.game) {
            const prev = G;
            G = d.game;
            if (G.channelId !== chan() && !(rr_player_me(G))) { render(); return; }
            if (G.last && (!prev || !prev.last || prev.last.t !== G.last.t)) {
                if (G.last.hit) {
                    Snd.bang();
                    lastBang = Date.now();
                    if (panel) {
                        const arena = panel.querySelector('#vrr-arena'), fl = panel.querySelector('#vrr-flash');
                        arena.classList.add('shake'); fl.classList.add('on');
                        setTimeout(() => { arena.classList.remove('shake'); fl.classList.remove('on'); }, 480);
                    }
                    if (G.last.uid === me().uid) {
                        try { window.VXVoice && window.VXVoice.setMuted && window.VXVoice.setMuted(true); } catch (e) {}
                        VXApp.UI.showToast('💥 БАХ! Ты выбыл из раунда. Микрофон ивента заглушен.', 'error');
                    }
                } else {
                    Snd.click();
                }
            }
            if (G.state === 'done' && prev && prev.state === 'play' && G.winner) {
                Snd.win();
                if (panel) sparks(panel.querySelector('#vrr-arena'));
                if (G.winner === me().uid) {
                    try { window.VXVoice && window.VXVoice.setMuted && window.VXVoice.setMuted(false); } catch (e) {}
                    VXApp.UI.showToast('👑 ПОБЕДА! Ты последний герой арены.', 'info');
                }
            }
            if (G.state === 'done') {
                try { window.VXVoice && window.VXVoice.setMuted && window.VXVoice.setMuted(false); } catch (e) {}
            }
            render();
        }
    }
    const origConnect = VXNetwork.prototype.connect;
    VXNetwork.prototype.connect = function (url) {
        const r = origConnect.call(this, url);
        const s = VXState.network.socket;
        if (s) {
            s.addEventListener('message', onWs);
            s.addEventListener('open', () => setTimeout(() => VXApp.Network.transmit({ type: 'rr_req', channelId: chan() }), 2600));
        }
        return r;
    };

    // ---------- кнопка запуска ----------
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

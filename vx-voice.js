// ===================== VDEX VOICE · SUBCHANNELS v2 =====================
// Тот же движок (vc_join/vc_offer/vc_answer/vc_ice/vc_state), но вход — через
// голосовой подканал под каждым каналом слева. Кнопки-наушников в панели больше нет.
// <script src="vx-voice.js" defer></script> (после vx-commands.js, если он подключён)
(function () {
    const ICE = {
        iceServers: [
            { urls: 'stun:stun.l.google.com:19302' },
            { urls: 'stun:stun1.l.google.com:19302' },
            { urls: 'stun:stun2.l.google.com:19302' },
            { urls: 'turn:openrelay.metered.ca:80', username: 'openrelayproject', credential: 'openrelayproject' },
            { urls: 'turn:openrelay.metered.ca:443', username: 'openrelayproject', credential: 'openrelayproject' },
            { urls: 'turn:openrelay.metered.ca:443?transport=tcp', username: 'openrelayproject', credential: 'openrelayproject' }
        ],
        iceCandidatePoolSize: 8
    };
    const DEFAULT_ROOMS = ['VOICE_LOUNGE', 'DEV_TALK'];
    const LS_VOL = 'vx_vc_vol', LS_DEAF = 'vx_vc_deaf';
    const VC = {
        room: null, pcs: {}, senders: {}, remote: {}, roster: {},
        local: null, camStream: null, screenStream: null,
        micOn: true, camOn: false, screenOn: false,
        vol: parseFloat(localStorage.getItem(LS_VOL) || '1'),
        deafened: localStorage.getItem(LS_DEAF) === '1'
    };
    const PRES = {};                 // room -> uid -> {nick, mic, last}
    const openSet = new Set();       // раскрытые каналы слева
    let pingIV = null, pruneIV = null, decoT = null;

    const style = document.createElement('style');
    style.textContent = `
.vc-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:8px;padding:4px 0 10px;}
.vc-tile{position:relative;aspect-ratio:4/3;background:#111;border:1px solid #222;border-radius:10px;overflow:hidden;}
.vc-tile video{width:100%;height:100%;object-fit:cover;}
.vc-nick{position:absolute;bottom:4px;left:6px;font-size:10px;font-family:var(--font-mono);color:#fff;text-shadow:0 0 4px #000;}
.vc-badges{position:absolute;top:4px;right:6px;display:flex;gap:4px;}
.vc-flag{font-size:8px;font-family:var(--font-mono);padding:2px 5px;border-radius:6px;background:rgba(0,0,0,.6);color:var(--vx-danger);border:1px solid var(--vx-danger);}
.vc-flag.ok{color:var(--vx-primary);border-color:var(--vx-primary);}
.vc-controls{display:flex;gap:10px;justify-content:center;align-items:center;padding:10px 0 4px;flex-wrap:wrap;border-top:1px solid #1a2418;margin-top:6px;}
.vc-btn{width:46px;height:46px;border-radius:50%;border:1px solid #333;background:#161616;color:#ccc;cursor:pointer;display:flex;align-items:center;justify-content:center;transition:border-color .15s,color .15s,box-shadow .15s;}
.vc-btn:hover{border-color:#6f8f5a;color:#d6e8c0;}
.vc-btn.on{color:#9db87e;border-color:#6f8f5a;box-shadow:0 0 10px rgba(111,143,90,.35);}
.vc-btn.danger{color:var(--vx-danger);border-color:var(--vx-danger);}
.vc-btn.off{color:#e06a5a;border-color:#6b2018;background:#1a0e0c;}
.vc-btn .icon{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round;}
.vc-volwrap{display:flex;align-items:center;gap:6px;padding:0 4px;}
.vc-volwrap span{font-family:var(--font-mono);font-size:9px;color:#6f8f5a;min-width:30px;text-align:right;}
#vc-vol{-webkit-appearance:none;appearance:none;width:90px;height:4px;border-radius:2px;background:linear-gradient(90deg,#6f8f5a,#2a4a34);outline:none;cursor:pointer;}
#vc-vol::-webkit-slider-thumb{-webkit-appearance:none;appearance:none;width:14px;height:14px;border-radius:50%;background:#9db87e;border:2px solid #101a12;box-shadow:0 0 8px rgba(111,143,90,.6);cursor:pointer;}
#vc-vol::-moz-range-thumb{width:14px;height:14px;border-radius:50%;background:#9db87e;border:2px solid #101a12;cursor:pointer;}
.vc-room{display:flex;align-items:center;gap:10px;border:1px solid #222;border-radius:10px;padding:10px 12px;background:#0d0d0d;margin-bottom:8px;}
.vc-room .vc-rname{flex:1;font-family:var(--font-mono);font-size:12px;color:#ccc;}
.vc-room .vc-rcount{font-family:var(--font-mono);font-size:9px;color:#9db87e;border:1px solid #2a4a34;border-radius:8px;padding:2px 7px;}
#vc-body{scrollbar-width:thin;scrollbar-color:#2a4a34 #0b0f0b;}
#vc-body::-webkit-scrollbar{width:8px;}
#vc-body::-webkit-scrollbar-track{background:#0b0f0b;}
#vc-body::-webkit-scrollbar-thumb{background:linear-gradient(#6f8f5a,#2a4a34);border-radius:4px;}
#vc-body::-webkit-scrollbar-thumb:hover{background:#9db87e;}
/* ---- голосовой подканал под каналом слева ---- */
.vcv-caret{margin-left:6px;font-size:9px;color:#556;display:inline-block;transition:transform .18s,color .18s;}
.channel-wrapper.vcv-open .vcv-caret{transform:rotate(90deg);color:#9db87e;}
.vcv-sub{display:none;margin:2px 0 6px 26px;padding:6px 8px;border:1px solid #1f3a2a;border-left:3px solid #6f8f5a;border-radius:8px;background:linear-gradient(90deg,rgba(111,143,90,.12),rgba(13,13,13,.4));align-items:center;gap:8px;cursor:pointer;}
.channel-wrapper.vcv-open .vcv-sub{display:flex;}
.vcv-sub:hover{border-color:#6f8f5a;background:linear-gradient(90deg,rgba(111,143,90,.22),rgba(13,13,13,.5));}
.vcv-sub .ic{font-size:13px;}
.vcv-sub .lb{flex:1;font-family:var(--font-mono);font-size:10px;letter-spacing:1px;color:#9db87e;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
.vcv-sub .avs{display:flex;}
.vcv-sub .avs img,.vcv-sub .avs i{width:16px;height:16px;border-radius:50%;border:1px solid #0d0d0d;margin-left:-5px;object-fit:cover;background:#241608;font-style:normal;font-size:8px;color:#e8d9b5;display:flex;align-items:center;justify-content:center;}
.vcv-sub .avs .mut{filter:grayscale(1) brightness(.7);}
.vcv-sub .ct{font-family:var(--font-mono);font-size:9px;color:#6f8f5a;border:1px solid #2a4a34;border-radius:8px;padding:1px 6px;}
.vcv-sub .jn{font-family:var(--font-mono);font-size:9px;letter-spacing:1px;padding:3px 8px;border-radius:6px;border:1px solid #6f8f5a;background:rgba(111,143,90,.15);color:#9db87e;cursor:pointer;}
.vcv-sub .jn:hover{background:rgba(111,143,90,.35);color:#d6e8c0;}
.vcv-sub .jn.in{border-color:#b3261e;background:rgba(179,38,30,.15);color:#e06a5a;}
.vcv-sub.live{border-color:#6f8f5a;box-shadow:0 0 12px rgba(111,143,90,.25);}
.vcv-sub.live .lb{color:#d6e8c0;}
/* ---- док: голос живёт, пока листаешь чаты ---- */
#vcv-dock{position:fixed;left:14px;bottom:14px;z-index:9992;display:flex;align-items:center;gap:10px;padding:8px 12px;border:1px solid #2a4a34;border-radius:12px;background:linear-gradient(160deg,#101a12,#0b0f0b);box-shadow:0 10px 30px rgba(0,0,0,.6);font-family:var(--font-mono);}
#vcv-dock .st{display:flex;flex-direction:column;gap:2px;max-width:150px;}
#vcv-dock .st b{font-size:10px;letter-spacing:1px;color:#9db87e;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
#vcv-dock .st span{font-size:9px;color:#5a6a50;}
#vcv-dock .avs{display:flex;}
#vcv-dock .avs .a{width:26px;height:26px;border-radius:50%;border:2px solid #241608;margin-left:-7px;object-fit:cover;background:#241608;color:#e8d9b5;font-size:11px;display:flex;align-items:center;justify-content:center;position:relative;overflow:hidden;}
#vcv-dock .avs .a img{width:100%;height:100%;object-fit:cover;}
#vcv-dock .avs .a.mut::after{content:"🔇";position:absolute;right:-2px;bottom:-2px;font-size:9px;}
#vcv-dock button{width:32px;height:32px;border-radius:9px;border:1px solid #2a4a34;background:#101a12;color:#9db87e;cursor:pointer;font-size:14px;display:flex;align-items:center;justify-content:center;}
#vcv-dock button:hover{border-color:#6f8f5a;color:#d6e8c0;}
#vcv-dock button.off{border-color:#6b2018;background:#1a0e0c;color:#e06a5a;}
#vcv-dock button.leave{border-color:#6b2018;background:linear-gradient(180deg,#4a1810,#2a0e08);color:#e06a5a;}
`;
    document.head.appendChild(style);

    const myUid = () => VXState.user.uid;
    const avatars = () => (VXState.ui && VXState.ui.avatars) || {};
    const chan = () => VXState.ui.activeChannelId || 'global';
    const bc = (obj) => { obj.vc = VC.room; obj.from = myUid(); VXApp.Network.transmit(obj); };
    const roomCount = r => Object.keys(PRES[r] || {}).length;

    // ---------- соединения (движок без изменений) ----------
    function currentVideoTrack() {
        if (VC.screenOn && VC.screenStream) return VC.screenStream.getVideoTracks()[0];
        if (VC.camOn && VC.camStream) return VC.camStream.getVideoTracks()[0];
        return null;
    }
    function pushVideoTrack() {
        const tr = currentVideoTrack();
        Object.values(VC.senders).forEach(s => { try { s.replaceTrack(tr); } catch (e) {} });
    }
    function applyAudioPrefs() {
        document.querySelectorAll('audio[id^="vc-audio-"]').forEach(a => { a.volume = VC.vol; a.muted = VC.deafened; });
    }
    function createPC(uid) {
        const pc = new RTCPeerConnection(ICE);
        VC.pcs[uid] = pc;
        if (VC.local) VC.local.getTracks().forEach(t => pc.addTrack(t, VC.local));
        VC.senders[uid] = pc.addTransceiver('video', { direction: 'sendrecv' }).sender;
        pc.onicecandidate = ev => { if (ev.candidate) bc({ type: 'vc_ice', to: uid, candidate: ev.candidate }); };
        pc.ontrack = ev => {
            if (!VC.remote[uid]) {
                VC.remote[uid] = new MediaStream();
                const a = document.createElement('audio');
                a.autoplay = true; a.id = 'vc-audio-' + uid; a.srcObject = VC.remote[uid];
                a.volume = VC.vol; a.muted = VC.deafened;
                document.body.appendChild(a);
            }
            VC.remote[uid].addTrack(ev.track);
            renderTiles();
        };
        pc.oniceconnectionstatechange = () => {
            const s = pc.iceConnectionState;
            if (VC.roster[uid]) {
                VC.roster[uid].conn = (s === 'connected' || s === 'completed') ? 'ok' : (s === 'failed' ? 'fail' : 'wait');
                if (s === 'failed' && !(VC.restarts = VC.restarts || {})[uid]) {
                    VC.restarts[uid] = true;
                    try { pc.restartIce(); } catch (e) {}
                    setTimeout(() => { VC.restarts[uid] = false; }, 5000);
                }
            }
            renderTiles();
        };
        return pc;
    }
    function removePeer(uid) {
        if (VC.pcs[uid]) { VC.pcs[uid].close(); delete VC.pcs[uid]; delete VC.senders[uid]; }
        if (VC.remote[uid]) { delete VC.remote[uid]; const a = document.getElementById('vc-audio-' + uid); if (a) a.remove(); }
        delete VC.roster[uid];
        if (VC.room && PRES[VC.room]) delete PRES[VC.room][uid];
        renderTiles();
    }
    function join(room, openStage) {
        if (VC.room === room) { if (openStage) openVC(); return; }
        if (VC.room) leave(true);
        navigator.mediaDevices.getUserMedia({ audio: true, video: false }).then(stream => {
            VC.local = stream; VC.room = room;
            VC.micOn = true; VC.camOn = false; VC.screenOn = false;
            VC.roster = {}; VC.roster[myUid()] = { nick: VXState.user.nickname, mic: true, cam: false, screen: false };
            if (!PRES[room]) PRES[room] = {};
            PRES[room][myUid()] = { nick: VXState.user.nickname, mic: true, last: Date.now() };
            openSet.add(room);
            renderStageOrList();
            bc({ type: 'vc_join', nick: VXState.user.nickname });
            bc({ type: 'vc_roster_req', nick: VXState.user.nickname });
            bc({ type: 'vc_ping', nick: VXState.user.nickname, mic: true });
            startPing();
            renderDock(); decorate();
            if (openStage) openVC();
            VXApp.UI.showToast('🔊 Голосовой подканал: ' + room, 'info');
        }).catch(e => VXApp.UI.showToast('Нет доступа к микрофону: ' + e.message, 'error'));
    }
    function leave(silent) {
        if (!VC.room) return;
        const room = VC.room;
        if (!silent) { bc({ type: 'vc_leave' }); bc({ type: 'vc_bye' }); }
        Object.keys(VC.pcs).forEach(uid => removePeer(uid));
        if (VC.local) VC.local.getTracks().forEach(t => t.stop());
        if (VC.camStream) VC.camStream.getTracks().forEach(t => t.stop());
        if (VC.screenStream) VC.screenStream.getTracks().forEach(t => t.stop());
        VC.local = VC.camStream = VC.screenStream = null;
        if (PRES[room]) delete PRES[room][myUid()];
        VC.room = null; VC.roster = {};
        stopPing();
        renderStageOrList(); renderDock(); decorate();
    }
    function startPing() {
        stopPing();
        pingIV = setInterval(() => { if (VC.room) bc({ type: 'vc_ping', nick: VXState.user.nickname, mic: VC.micOn }); }, 10000);
    }
    function stopPing() { clearInterval(pingIV); pingIV = null; }

    // ---------- сигнализация ----------
    async function onJoin(d) {
        VC.roster[d.from] = { nick: d.nick, mic: true, cam: false, screen: false };
        if (!PRES[d.vc]) PRES[d.vc] = {};
        PRES[d.vc][d.from] = { nick: d.nick, mic: true, last: Date.now() };
        renderTiles(); decorate(); renderDock();
        const pc = createPC(d.from);
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        bc({ type: 'vc_offer', to: d.from, sdp: offer });
    }
    async function onOffer(d) {
        if (d.to !== myUid()) return;
        let pc = VC.pcs[d.from];
        if (!pc) pc = createPC(d.from);
        if (pc.signalingState !== 'stable') { try { await pc.setLocalDescription({ type: 'rollback' }); } catch (e) {} }
        await pc.setRemoteDescription(new RTCSessionDescription(d.sdp));
        const ans = await pc.createAnswer();
        await pc.setLocalDescription(ans);
        bc({ type: 'vc_answer', to: d.from, sdp: ans });
    }
    async function onAnswer(d) {
        if (d.to !== myUid()) return;
        const pc = VC.pcs[d.from];
        if (!pc || pc.signalingState === 'stable') return;
        await pc.setRemoteDescription(new RTCSessionDescription(d.sdp));
    }
    async function onIce(d) {
        if (d.to !== myUid() || !VC.pcs[d.from]) return;
        try { await VC.pcs[d.from].addIceCandidate(new RTCIceCandidate(d.candidate)); } catch (e) {}
    }
    function onState(d) {
        if (!VC.roster[d.from]) VC.roster[d.from] = { nick: d.nick || d.from, mic: true, cam: false, screen: false };
        VC.roster[d.from].mic = d.mic; VC.roster[d.from].cam = d.cam; VC.roster[d.from].screen = d.screen;
        if (d.nick) VC.roster[d.from].nick = d.nick;
        if (PRES[d.vc] && PRES[d.vc][d.from]) { PRES[d.vc][d.from].mic = d.mic; PRES[d.vc][d.from].last = Date.now(); }
        renderTiles(); decorate(); renderDock();
    }
    function onWs(e) {
        let d; try { d = JSON.parse(e.data); } catch (err) { return; }
        if (!d || !d.type || d.type.indexOf('vc_') !== 0) return;
        if (d.from === myUid()) return;
        if (d.type === 'vc_ping' && d.vc) {
            if (!PRES[d.vc]) PRES[d.vc] = {};
            PRES[d.vc][d.from] = { nick: d.nick || d.from, mic: d.mic !== false, last: Date.now() };
            decorate(); renderDock();
            if (modal && modal.classList.contains('active') && !VC.room) renderStageOrList();
            return;
        }
        if (d.type === 'vc_bye' && d.vc) {
            if (PRES[d.vc]) delete PRES[d.vc][d.from];
            decorate(); renderDock();
            if (modal && modal.classList.contains('active') && !VC.room) renderStageOrList();
            return;
        }
        if (!VC.room || d.vc !== VC.room) return;
        if (d.type === 'vc_join') onJoin(d);
        else if (d.type === 'vc_offer') onOffer(d);
        else if (d.type === 'vc_answer') onAnswer(d);
        else if (d.type === 'vc_ice') onIce(d);
        else if (d.type === 'vc_leave') { removePeer(d.from); decorate(); renderDock(); }
        else if (d.type === 'vc_state') onState(d);
        else if (d.type === 'vc_roster_req') bc({ type: 'vc_state', nick: VXState.user.nickname, mic: VC.micOn, cam: VC.camOn, screen: VC.screenOn });
    }
    const origConnect = VXNetwork.prototype.connect;
    VXNetwork.prototype.connect = function (url) {
        const r = origConnect.call(this, url);
        const s = VXState.network.socket;
        if (s && !s.dataset.vcHook2) {
            s.dataset.vcHook2 = '1';
            s.addEventListener('message', onWs);
            s.addEventListener('open', () => { if (VC.room) setTimeout(() => { bc({ type: 'vc_join', nick: VXState.user.nickname }); bc({ type: 'vc_ping', nick: VXState.user.nickname, mic: VC.micOn }); }, 2200); });
        }
        return r;
    };
    window.addEventListener('beforeunload', () => { if (VC.room) bc({ type: 'vc_bye' }); });

    // ---------- управление ----------
    function setMic(on) {
        VC.micOn = on;
        if (VC.local) VC.local.getAudioTracks().forEach(t => t.enabled = on);
        if (VC.room) {
            bc({ type: 'vc_state', nick: VXState.user.nickname, mic: on, cam: VC.camOn, screen: VC.screenOn });
            if (PRES[VC.room] && PRES[VC.room][myUid()]) PRES[VC.room][myUid()].mic = on;
        }
        renderTiles(); syncControls(); renderDock(); decorate();
    }
    async function setCam(on) {
        if (on && !VC.camStream) {
            try { VC.camStream = await navigator.mediaDevices.getUserMedia({ video: true }); } catch (e) { VXApp.UI.showToast('Нет доступа к камере', 'error'); return; }
        }
        if (VC.camStream) VC.camStream.getVideoTracks().forEach(t => t.enabled = on);
        VC.camOn = on;
        pushVideoTrack();
        bc({ type: 'vc_state', nick: VXState.user.nickname, mic: VC.micOn, cam: on, screen: VC.screenOn });
        renderTiles(); syncControls();
    }
    async function setScreen(on) {
        if (on) {
            try {
                VC.screenStream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
                VC.screenStream.getVideoTracks()[0].onended = () => setScreen(false);
            } catch (e) { return; }
            VC.screenOn = true;
        } else {
            if (VC.screenStream) VC.screenStream.getTracks().forEach(t => t.stop());
            VC.screenStream = null; VC.screenOn = false;
        }
        pushVideoTrack();
        bc({ type: 'vc_state', nick: VXState.user.nickname, mic: VC.micOn, cam: VC.camOn, screen: VC.screenOn });
        renderTiles(); syncControls();
    }
    function setDeafened(v) {
        VC.deafened = v;
        localStorage.setItem(LS_DEAF, v ? '1' : '0');
        applyAudioPrefs(); syncControls(); renderDock();
    }
    function setVol(v) {
        VC.vol = Math.max(0, Math.min(1, v));
        localStorage.setItem(LS_VOL, String(VC.vol));
        applyAudioPrefs(); syncControls();
    }

    // ---------- подканалы слева ----------
    function decorate() {
        const chans = VXState.ui.channels || [];
        const byName = {};
        chans.forEach(c => { byName[c.name] = c; });
        document.querySelectorAll('.channel-wrapper').forEach(w => {
            const nm = w.querySelector('.ch-name');
            if (!nm) return;
            const ch = byName[nm.textContent];
            if (!ch || ch.isPrivate || String(ch.id).indexOf('private_') === 0) return;
            if (!nm.querySelector('.vcv-caret')) {
                const c = document.createElement('span');
                c.className = 'vcv-caret'; c.textContent = '▸';
                nm.appendChild(c);
            }
            let sub = w.querySelector('.vcv-sub');
            if (!sub) {
                sub = document.createElement('div');
                sub.className = 'vcv-sub';
                sub.innerHTML = '<span class="ic">🔊</span><span class="lb">голосовой</span><span class="avs"></span><span class="ct">0</span><button class="jn">войти</button>';
                sub.addEventListener('click', e => {
                    e.stopPropagation(); e.preventDefault();
                    if (VC.room === ch.id) { if (e.target.classList.contains('jn')) leave(false); else openVC(); return; }
                    join(ch.id, true);
                });
                w.appendChild(sub);
            }
            const room = PRES[ch.id] || {};
            const uids = Object.keys(room);
            const n = uids.length;
            sub.classList.toggle('live', n > 0);
            sub.querySelector('.ct').textContent = n;
            sub.querySelector('.avs').innerHTML = uids.slice(0, 5).map(uid => {
                const av = avatars()[uid];
                const mut = room[uid].mic === false ? ' mut' : '';
                return av ? '<img class="' + mut.trim() + '" src="' + av + '" title="' + (room[uid].nick || '') + '">' : '<i class="' + mut.trim() + '">' + (room[uid].nick || '?').charAt(0).toUpperCase() + '</i>';
            }).join('');
            const btn = sub.querySelector('.jn');
            const inHere = VC.room === ch.id;
            btn.textContent = inHere ? 'выйти' : 'войти';
            btn.classList.toggle('in', inHere);
            w.classList.toggle('vcv-open', openSet.has(ch.id));
        });
    }
    function scheduleDecorate() { clearTimeout(decoT); decoT = setTimeout(decorate, 40); }
    if (VXInterface && VXInterface.prototype && VXInterface.prototype.renderChannels) {
        const origRender = VXInterface.prototype.renderChannels;
        VXInterface.prototype.renderChannels = function () { const r = origRender.call(this); scheduleDecorate(); return r; };
    }
    document.addEventListener('click', e => {
        const item = e.target.closest('.channel-item');
        if (!item) return;
        const w = item.closest('.channel-wrapper');
        const nm = w && w.querySelector('.ch-name');
        if (!nm) return;
        const ch = (VXState.ui.channels || []).find(c => c.name === nm.textContent);
        if (!ch || ch.isPrivate) return;
        if (openSet.has(ch.id)) openSet.delete(ch.id); else openSet.add(ch.id);
        scheduleDecorate();
    }, true);
    const mo = new MutationObserver(scheduleDecorate);
    const watch = () => {
        const c = document.getElementById('channel-list-container');
        if (c) { mo.observe(c, { childList: true, subtree: true }); return true; }
        return false;
    };
    if (!watch()) setTimeout(watch, 1000);
    setInterval(decorate, 5000);
    pruneIV = setInterval(() => {
        let changed = false;
        Object.keys(PRES).forEach(r => {
            Object.keys(PRES[r]).forEach(uid => {
                if (uid !== myUid() && Date.now() - PRES[r][uid].last > 30000) { delete PRES[r][uid]; changed = true; }
            });
        });
        if (changed) { decorate(); renderDock(); if (modal && modal.classList.contains('active') && !VC.room) renderStageOrList(); }
    }, 8000);

    // ---------- док ----------
    function renderDock() {
        let d = document.getElementById('vcv-dock');
        if (!VC.room) { if (d) d.remove(); return; }
        if (!d) { d = document.createElement('div'); d.id = 'vcv-dock'; document.body.appendChild(d); }
        const room = PRES[VC.room] || {};
        const uids = Object.keys(room);
        d.innerHTML = '<div class="st"><b>🔊 ' + VC.room + '</b><span>' + uids.length + ' в голосе · ' + (VC.micOn ? 'микрофон вкл' : 'микрофон выкл') + '</span></div>' +
            '<div class="avs">' + uids.map(uid => {
                const av = avatars()[uid];
                return '<span class="a' + (room[uid].mic === false ? ' mut' : '') + '" title="' + (room[uid].nick || '') + '">' + (av ? '<img src="' + av + '">' : (room[uid].nick || '?').charAt(0).toUpperCase()) + '</span>';
            }).join('') + '</div>' +
            '<button id="vcv-d-mic" class="' + (VC.micOn ? '' : 'off') + '" title="микрофон">' + (VC.micOn ? '🎙' : '🔇') + '</button>' +
            '<button id="vcv-d-deaf" class="' + (VC.deafened ? 'off' : '') + '" title="звук">' + (VC.deafened ? '🔕' : '🔊') + '</button>' +
            '<button id="vcv-d-stage" title="открыть сцену">🖥</button>' +
            '<button id="vcv-d-leave" class="leave" title="выйти">⏻</button>';
        d.querySelector('#vcv-d-mic').onclick = () => setMic(!VC.micOn);
        d.querySelector('#vcv-d-deaf').onclick = () => setDeafened(!VC.deafened);
        d.querySelector('#vcv-d-stage').onclick = openVC;
        d.querySelector('#vcv-d-leave').onclick = () => leave(false);
    }

    // ---------- сцена / список комнат ----------
    let modal = null;
    function build() {
        modal = document.createElement('div');
        modal.className = 'overlay'; modal.id = 'vc-modal';
        modal.innerHTML = '<div class="modal" style="max-width:520px;height:80vh;">' +
            '<header class="modal-header"><h2 class="modal-title" id="vc-title">ГОЛОСОВЫЕ КАНАЛЫ</h2><button class="btn-close" id="vc-close">✕</button></header>' +
            '<div class="modal-body" id="vc-body"></div></div>';
        document.body.appendChild(modal);
        document.getElementById('vc-close').onclick = () => modal.classList.remove('active');
    }
    function renderStageOrList() {
        if (!modal) return;
        const body = document.getElementById('vc-body');
        const title = document.getElementById('vc-title');
        if (!VC.room) {
            title.innerText = 'ГОЛОСОВЫЕ КАНАЛЫ';
            body.innerHTML = '<div class="vxt-empty" style="font-size:11px;color:#7a8a70;padding:6px 2px 10px;">Голос живёт подканалами: раскрой канал слева (▸) и войди в «🔊 голосовой». Здесь — живые комнаты сети и запасные лаунжи.</div>';
            const rooms = {};
            DEFAULT_ROOMS.forEach(r => { rooms[r] = true; });
            Object.keys(PRES).forEach(r => { if (roomCount(r) > 0) rooms[r] = true; });
            Object.keys(rooms).forEach(r => {
                const row = document.createElement('div');
                row.className = 'vc-room';
                row.innerHTML = '<div class="vc-rname">🔊 ' + r + '</div><span class="vc-rcount">' + roomCount(r) + ' в голосе</span>';
                const b = document.createElement('button');
                b.className = 'btn-modal btn-submit'; b.innerText = 'Войти';
                b.onclick = () => join(r, true);
                row.appendChild(b);
                body.appendChild(row);
            });
            return;
        }
        title.innerText = 'ГОЛОС: ' + VC.room;
        body.innerHTML = '<div class="vc-grid" id="vc-grid"></div>' +
            '<div class="vc-controls">' +
            '<button class="vc-btn on" id="vc-mic" title="Микрофон"><svg class="icon" viewBox="0 0 24 24"><path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="23"/></svg></button>' +
            '<button class="vc-btn" id="vc-cam" title="Камера (по умолчанию выкл)"><svg class="icon" viewBox="0 0 24 24"><polygon points="23 7 16 12 23 17 23 7"/><rect x="1" y="5" width="15" height="14" rx="2"/></svg></button>' +
            '<button class="vc-btn" id="vc-screen" title="Демонстрация экрана"><svg class="icon" viewBox="0 0 24 24"><rect x="2" y="3" width="20" height="14" rx="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/></svg></button>' +
            '<button class="vc-btn" id="vc-deaf" title="Заглушить всех (звук)"><svg class="icon" viewBox="0 0 24 24"><path d="M11 5L6 9H2v6h4l5 4V5z"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg></button>' +
            '<div class="vc-volwrap"><input type="range" id="vc-vol" min="0" max="1" step="0.05" title="Громкость собеседников"><span id="vc-volv">100%</span></div>' +
            '<button class="vc-btn" id="vc-min" title="Свернуть в док (голос остаётся)"><svg class="icon" viewBox="0 0 24 24"><polyline points="6 9 12 15 18 9"/></svg></button>' +
            '<button class="vc-btn danger" id="vc-leave" title="Выйти из голоса"><svg class="icon" viewBox="0 0 24 24"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg></button>' +
            '</div>';
        document.getElementById('vc-mic').onclick = () => setMic(!VC.micOn);
        document.getElementById('vc-cam').onclick = () => setCam(!VC.camOn);
        document.getElementById('vc-screen').onclick = () => setScreen(!VC.screenOn);
        document.getElementById('vc-deaf').onclick = () => setDeafened(!VC.deafened);
        document.getElementById('vc-vol').oninput = e => setVol(parseFloat(e.target.value));
        document.getElementById('vc-min').onclick = () => modal.classList.remove('active');
        document.getElementById('vc-leave').onclick = () => leave(false);
        renderTiles(); syncControls();
    }
    function syncControls() {
        const m = document.getElementById('vc-mic'), c = document.getElementById('vc-cam'), s = document.getElementById('vc-screen'), d = document.getElementById('vc-deaf'), v = document.getElementById('vc-vol'), vv = document.getElementById('vc-volv');
        if (!m) return;
        m.classList.toggle('on', VC.micOn);
        m.classList.toggle('off', !VC.micOn);
        c.classList.toggle('on', VC.camOn);
        s.classList.toggle('on', VC.screenOn);
        d.classList.toggle('off', VC.deafened);
        d.classList.toggle('on', !VC.deafened);
        if (v) v.value = VC.vol;
        if (vv) vv.textContent = Math.round(VC.vol * 100) + '%';
    }
    function renderTiles() {
        const grid = document.getElementById('vc-grid');
        if (!grid) return;
        grid.innerHTML = '';
        Object.keys(VC.roster).forEach(uid => {
            const r = VC.roster[uid];
            const tile = document.createElement('div');
            tile.className = 'vc-tile';
            const showVideo = uid === myUid() ? (VC.camOn || VC.screenOn) : (r.cam || r.screen);
            if (showVideo) {
                let vid = document.getElementById('vc-vid-' + uid);
                if (!vid) { vid = document.createElement('video'); vid.id = 'vc-vid-' + uid; vid.autoplay = true; vid.playsInline = true; vid.muted = (uid === myUid()); }
                if (uid === myUid()) vid.srcObject = (VC.screenOn && VC.screenStream) ? VC.screenStream : VC.camStream;
                else if (VC.remote[uid]) vid.srcObject = VC.remote[uid];
                tile.appendChild(vid);
            } else {
                const ph = document.createElement('div');
                ph.style.cssText = 'width:100%;height:100%;display:flex;align-items:center;justify-content:center;font-family:var(--font-mono);font-size:26px;color:#555;';
                ph.textContent = (r.nick || '?').charAt(0).toUpperCase();
                tile.appendChild(ph);
            }
            const badges = document.createElement('div'); badges.className = 'vc-badges';
            if (!r.mic) badges.innerHTML += '<span class="vc-flag">MIC OFF</span>';
            if (r.screen) badges.innerHTML += '<span class="vc-flag ok">SCREEN</span>';
            if (uid !== myUid() && r.conn === 'wait') badges.innerHTML += '<span class="vc-flag">LINK...</span>';
            if (uid !== myUid() && r.conn === 'fail') badges.innerHTML += '<span class="vc-flag">NO LINK</span>';
            const nick = document.createElement('div'); nick.className = 'vc-nick';
            nick.textContent = r.nick + (uid === myUid() ? ' (ты)' : '');
            tile.appendChild(badges); tile.appendChild(nick);
            grid.appendChild(tile);
        });
    }
    function openVC() {
        if (!modal) build();
        modal.classList.add('active');
        renderStageOrList();
    }

    // ---------- значка наушников в левой панели больше нет ----------
    const legacy = document.getElementById('btn-voice-channels');
    if (legacy) legacy.remove();

    setTimeout(decorate, 1200);
    window.VXVoice = {
        join: r => join(r || chan(), true),
        leave: () => leave(false),
        open: openVC,
        setMuted: v => setMic(!v),
        setDeafened: setDeafened,
        state: () => VC.room
    };
    (window.VXCmd ? window.VXCmd.register : (window.__vxPendingCmds = window.__vxPendingCmds || []).push.bind(window.__vxPendingCmds))({
        name: 'voice', args: '[join|leave|mute]', group: 'ГОЛОС', desc: 'Войти/выйти из голосового подканала текущего канала или переключить микрофон',
        run: a => {
            const q = (a || '').trim().toLowerCase();
            if (q === 'leave') leave(false);
            else if (q === 'mute') setMic(!VC.micOn);
            else join(chan(), true);
        }
    });
})();

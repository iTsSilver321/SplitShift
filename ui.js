// —— ui.js ————————————————————————————————————————————————
// Phase 6 — UI / Game State Machine
// HTML overlay management: menu, countdown, HUD, post-race.
// ———————————————————————————————————————————————————————————

import * as THREE from 'three';
import { BINDINGS } from './input.js';
import { TRACK_LAYOUTS } from './track.js';
import { CAR_PROFILES } from './vehicle.js';

const GameState = {
    MENU:      'MENU',
    SETTINGS:  'SETTINGS',
    COUNTDOWN: 'COUNTDOWN',
    RACING:    'RACING',
    POST_RACE: 'POST_RACE',
    PAUSED:    'PAUSED',
};

let _currentState   = GameState.MENU;
let _onStartRace    = null;   // callback set by main.js
let _onPlayAgain    = null;

// —— Cache DOM refs ———————————————————————————————————————
let $menu, $settings, $countdown, $hud1, $hud2, $postRace, $pauseMenu;
let $minimapContainer, $minimapCanvas, minimapCtx;
let $feedbackP1, $feedbackP2;

function initUI(onStartRace, onPlayAgain) {
    _onStartRace = onStartRace;
    _onPlayAgain = onPlayAgain;

    $menu      = document.getElementById('menu');
    $settings  = document.getElementById('settings');
    $countdown = document.getElementById('countdown');
    $hud1      = document.getElementById('hud-p1');
    $hud2      = document.getElementById('hud-p2');
    $postRace  = document.getElementById('post-race');
    $pauseMenu = document.getElementById('pause-menu');
    
    $minimapContainer = document.getElementById('minimap-container');
    $minimapCanvas    = document.getElementById('minimap-canvas');
    minimapCtx        = $minimapCanvas.getContext('2d');
    
    $feedbackP1       = document.getElementById('feedback-p1');
    $feedbackP2       = document.getElementById('feedback-p2');

    document.getElementById('btn-start').addEventListener('click', () => {
        if (_onStartRace) _onStartRace();
    });
    document.getElementById('btn-again').addEventListener('click', () => {
        if (_onPlayAgain) _onPlayAgain();
    });
    document.getElementById('btn-settings').addEventListener('click', () => {
        setState(GameState.SETTINGS);
    });
    
    // New Pause and Menu flow buttons
    if (document.getElementById('btn-resume')) {
        document.getElementById('btn-resume').addEventListener('click', () => setState(GameState.RACING));
    }
    if (document.getElementById('btn-restart-pause')) {
        document.getElementById('btn-restart-pause').addEventListener('click', () => { if (_onPlayAgain) _onPlayAgain(); });
    }
    if (document.getElementById('btn-main-menu-pause')) {
        document.getElementById('btn-main-menu-pause').addEventListener('click', () => {
            setState(GameState.MENU);
            if (window.onReturnToMenu) window.onReturnToMenu(); 
        });
    }
    if (document.getElementById('btn-main-menu-post')) {
        document.getElementById('btn-main-menu-post').addEventListener('click', () => {
            setState(GameState.MENU);
            if (window.onReturnToMenu) window.onReturnToMenu();
        });
    }
    document.getElementById('btn-settings-close').addEventListener('click', () => {
        setState(GameState.MENU);
    });

    // Handle UI card selections
    document.querySelectorAll('.selection-card').forEach(card => {
        card.addEventListener('click', () => {
            const targetId = card.getAttribute('data-target');
            const value = card.getAttribute('data-value');
            if (targetId && value) {
                // Remove active class from all sibling cards in the same grid
                const parent = card.closest('.selection-grid');
                if (parent) {
                    parent.querySelectorAll('.selection-card').forEach(c => c.classList.remove('active'));
                }
                
                // Set this card to active
                card.classList.add('active');
                
                // Update the hidden input that main.js reads from
                const input = document.getElementById(targetId);
                if (input) input.value = value;
                
                if (targetId === 'select-track') drawTrackPreview(value);
                if (targetId === 'select-p1-car') drawVehiclePreview('p1', value);
                if (targetId === 'select-p2-car') drawVehiclePreview('p2', value);
            }
        });
    });

    // Particles Init
    const particleCanvas = document.getElementById('menu-particles');
    let pCtx = null, particles = [];
    if (particleCanvas) {
        pCtx = particleCanvas.getContext('2d');
        const resizeParticles = () => {
            particleCanvas.width = window.innerWidth;
            particleCanvas.height = window.innerHeight;
        };
        window.addEventListener('resize', resizeParticles);
        resizeParticles();

        for (let i = 0; i < 60; i++) {
            particles.push({
                x: Math.random() * particleCanvas.width,
                y: Math.random() * particleCanvas.height,
                vx: (Math.random() - 0.5) * 0.4,
                vy: (Math.random() - 1.0) * 0.4,
                size: Math.random() * 2 + 0.5,
                alpha: Math.random() * 0.5 + 0.1
            });
        }

        const animateParticles = () => {
            requestAnimationFrame(animateParticles);
            if (_currentState !== GameState.MENU) return; 
            
            pCtx.clearRect(0, 0, particleCanvas.width, particleCanvas.height);
            pCtx.fillStyle = 'rgba(200, 220, 255, 0.8)';
            particles.forEach(p => {
                p.x += p.vx; p.y += p.vy;
                if (p.x < 0) p.x = particleCanvas.width;
                if (p.x > particleCanvas.width) p.x = 0;
                if (p.y < 0) p.y = particleCanvas.height;
                if (p.y > particleCanvas.height) p.y = 0;
                
                pCtx.globalAlpha = p.alpha;
                pCtx.beginPath();
                pCtx.arc(p.x, p.y, p.size, 0, Math.PI*2);
                pCtx.fill();
            });
            pCtx.globalAlpha = 1.0;
        };
        animateParticles();
    }

    // Track Preview Logic
    function drawTrackPreview(trackId) {
        const c = document.getElementById('track-preview-canvas');
        if (!c) return;
        const ctx = c.getContext('2d');
        const w = c.width; const h = c.height;
        ctx.clearRect(0, 0, w, h);

        const layout = TRACK_LAYOUTS[trackId] || TRACK_LAYOUTS['oval'];
        const spline = new THREE.CatmullRomCurve3(layout.points, true, 'catmullrom', 0.5);

        let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
        for (let i = 0; i <= 100; i++) {
            const p = spline.getPointAt(i / 100);
            if (p.x < minX) minX = p.x; if (p.x > maxX) maxX = p.x;
            if (p.z < minZ) minZ = p.z; if (p.z > maxZ) maxZ = p.z;
        }

        const scale = Math.min((w - 60) / (maxX - minX), (h - 60) / (maxZ - minZ));
        const ox = -(minX + maxX) / 2;
        const oy = -(minZ + maxZ) / 2;

        ctx.beginPath();
        for (let i = 0; i <= 100; i++) {
            const p = spline.getPointAt(i / 100);
            const px = (p.x + ox) * scale + w / 2;
            const py = (p.z + oy) * scale + h / 2;
            if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.strokeStyle = 'rgba(0, 200, 255, 0.8)';
        ctx.lineWidth = 8;
        ctx.lineJoin = 'round'; ctx.lineCap = 'round';
        ctx.shadowColor = 'rgba(0, 200, 255, 0.6)';
        ctx.shadowBlur = 15;
        ctx.stroke();

        const start = spline.getPointAt(0);
        ctx.beginPath();
        ctx.arc((start.x + ox) * scale + w / 2, (start.z + oy) * scale + h / 2, 6, 0, Math.PI * 2);
        ctx.fillStyle = '#fff';
        ctx.shadowBlur = 0;
        ctx.fill();
    }

    // Vehicle Preview Logic
    function drawVehiclePreview(player, carId) {
        const c = document.getElementById(player + '-preview-canvas');
        if (!c) return;
        const ctx = c.getContext('2d');
        const w = c.width; const h = c.height;
        ctx.clearRect(0, 0, w, h);

        const v = CAR_PROFILES[carId] || CAR_PROFILES['balanced'];
        const color = player === 'p1' ? '#0066ff' : '#e60000';

        ctx.save();
        ctx.translate(w/2, h/2 - 60);
        
        ctx.shadowColor = color;
        ctx.shadowBlur = 20;

        // Draw Car Blueprint
        ctx.fillStyle = 'rgba(20,20,20,0.8)';
        ctx.strokeStyle = color;
        ctx.lineWidth = 3;

        // Wheels
        ctx.fillStyle = '#111';
        ctx.shadowBlur = 0;
        ctx.fillRect(-35, -50, 15, 25);
        ctx.fillRect( 20, -50, 15, 25);
        ctx.fillRect(-35,  40, 15, 25);
        ctx.fillRect( 20,  40, 15, 25);

        // Chassis
        ctx.fillStyle = 'rgba(20,20,20,0.8)';
        ctx.shadowBlur = 15;
        
        ctx.beginPath();
        ctx.moveTo(-15, -70);
        ctx.lineTo( 15, -70);
        ctx.lineTo( 25, -30);
        ctx.lineTo( 25,  50);
        ctx.lineTo(-25,  50);
        ctx.lineTo(-25, -30);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Cockpit
        ctx.beginPath();
        ctx.moveTo(-12, -15);
        ctx.lineTo( 12, -15);
        ctx.lineTo( 15,  20);
        ctx.lineTo(-15,  20);
        ctx.closePath();
        ctx.fillStyle = '#000';
        ctx.fill();
        ctx.stroke();

        // Spoiler
        ctx.fillRect(-30, 55, 60, 8);
        ctx.strokeRect(-30, 55, 60, 8);

        ctx.restore();

        // Draw Stats
        ctx.fillStyle = '#fff';
        ctx.font = 'italic 800 12px Orbitron';
        ctx.textAlign = 'left';
        ctx.shadowBlur = 0;
        
        function drawBar(y, pct) {
            ctx.fillStyle = 'rgba(255,255,255,0.1)';
            ctx.fillRect(30, y, 160, 6);
            ctx.fillStyle = color;
            ctx.shadowBlur = 10;
            ctx.shadowColor = color;
            ctx.fillRect(30, y, 160 * Math.min(1, Math.max(0, pct)), 6);
            ctx.shadowBlur = 0;
            ctx.fillStyle = '#fff';
        }

        const yBase = h - 100;
        ctx.fillText("ENGINE POWER", 30, yBase);
        drawBar(yBase + 10, v.maxForce / 1600);
        
        ctx.fillText("BOOST POTENTIAL", 30, yBase + 40);
        drawBar(yBase + 50, (v.boostMultiplier - 1.0) / 0.6);
        
        ctx.fillText("HANDLING", 30, yBase + 80);
        drawBar(yBase + 90, v.suspensionStiffness / 45.0);
    }

    // Initial draw
    setTimeout(() => {
        drawTrackPreview('oval');
        drawVehiclePreview('p1', 'balanced');
        drawVehiclePreview('p2', 'balanced');
    }, 100);

    // Menu Flow Logic
    const screenTitle = document.getElementById('screen-title');
    const screenTrack = document.getElementById('screen-track');
    const screenVehicles = document.getElementById('screen-vehicles');

    function showMenuScreen(screen) {
        screenTitle.classList.add('hidden');
        screenTrack.classList.add('hidden');
        screenVehicles.classList.add('hidden');
        screen.classList.remove('hidden');
    }

    document.getElementById('btn-play').addEventListener('click', () => showMenuScreen(screenTrack));
    document.getElementById('btn-track-back').addEventListener('click', () => showMenuScreen(screenTitle));
    document.getElementById('btn-track-next').addEventListener('click', () => showMenuScreen(screenVehicles));
    document.getElementById('btn-vehicles-back').addEventListener('click', () => showMenuScreen(screenTrack));

    // Settings Tabs Logic
    document.querySelectorAll('.tab-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
            document.querySelectorAll('.tab-content').forEach(c => c.classList.add('hidden'));
            btn.classList.add('active');
            document.getElementById(btn.dataset.tab).classList.remove('hidden');
        });
    });

    // Loading Bindings
    const savedBinds = localStorage.getItem('splitshift_bindings');
    if (savedBinds) {
        try {
            const parsed = JSON.parse(savedBinds);
            Object.assign(BINDINGS[0], parsed[0]);
            Object.assign(BINDINGS[1], parsed[1]);
        } catch(e) {}
    }

    let listeningKey = null; // { player, action, btn }
    window.uiIsListeningForKey = false;

    function renderKeybinds() {
        document.querySelectorAll('.bind-btn').forEach(btn => {
            const p = btn.dataset.player;
            const a = btn.dataset.action;
            let text = BINDINGS[p][a].replace('Key', '').replace('Arrow', '');
            btn.textContent = text;
        });
    }

    document.querySelectorAll('.bind-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            if (listeningKey) {
                listeningKey.btn.classList.remove('listening');
                renderKeybinds();
            }
            listeningKey = {
                player: btn.dataset.player,
                action: btn.dataset.action,
                btn: btn
            };
            window.uiIsListeningForKey = true;
            btn.textContent = '???';
            btn.classList.add('listening');
        });
    });

    window.addEventListener('keydown', (e) => {
        if (listeningKey) {
            e.preventDefault();
            e.stopPropagation();
            if (e.code !== 'Escape') {
                BINDINGS[listeningKey.player][listeningKey.action] = e.code;
                localStorage.setItem('splitshift_bindings', JSON.stringify(BINDINGS));
            }
            listeningKey.btn.classList.remove('listening');
            listeningKey = null;
            setTimeout(() => { window.uiIsListeningForKey = false; }, 50);
            renderKeybinds();
        }
    });

    renderKeybinds();

    setState(GameState.MENU);
}

function setState(newState) {
    _currentState = newState;

    $menu.classList.toggle('hidden',      newState !== GameState.MENU);
    $settings.classList.toggle('hidden',  newState !== GameState.SETTINGS);
    $countdown.classList.toggle('hidden',  newState !== GameState.COUNTDOWN);
    $hud1.classList.toggle('hidden',       (newState !== GameState.RACING && newState !== GameState.PAUSED));
    $hud2.classList.toggle('hidden',       (newState !== GameState.RACING && newState !== GameState.PAUSED));
    $minimapContainer.classList.toggle('hidden', (newState !== GameState.RACING && newState !== GameState.PAUSED));
    $postRace.classList.toggle('hidden',   newState !== GameState.POST_RACE);
    $pauseMenu.classList.toggle('hidden',  newState !== GameState.PAUSED);

    if (newState === GameState.MENU) {
        document.getElementById('screen-title').classList.remove('hidden');
        document.getElementById('screen-track').classList.add('hidden');
        document.getElementById('screen-vehicles').classList.add('hidden');
    }
}

function getState() {
    return _currentState;
}

// —— Countdown sequence ————————————————————————————————————
async function runCountdown() {
    setState(GameState.COUNTDOWN);

    const el = document.getElementById('countdown-text');

    for (const text of ['3', '2', '1', 'GO!']) {
        el.textContent = text;
        el.classList.remove('countdown-pop');     // reset animation
        void el.offsetWidth;                      // trigger reflow
        el.classList.add('countdown-pop');
        await _sleep(text === 'GO!' ? 600 : 1000);
    }

    setState(GameState.RACING);
}

function _sleep(ms) {
    return new Promise(r => setTimeout(r, ms));
}

// —— HUD updates (call every frame during RACING) ——————————
function updateHUD(playerIndex, data) {
    const el = playerIndex === 0 ? $hud1 : $hud2;
    el.querySelector('.hud-speed').textContent = `${Math.round(data.speed)} km/h`;
    el.querySelector('.hud-lap').textContent   = `Lap ${Math.min(data.lap + 1, data.totalLaps)}/${data.totalLaps}`;
    el.querySelector('.hud-time').textContent   = formatTime(data.elapsed);
    if (data.boost !== undefined) {
        el.querySelector('.hud-boost-bar').style.width = `${data.boost}%`;
        el.querySelector('.hud-boost-bar').style.backgroundColor = data.boost < 20 ? '#ff3333' : '#00ff88';
    }
    if (data.wrongWay !== undefined) {
        const wwEl = el.querySelector('.hud-wrong-way');
        if (wwEl) {
            if (data.wrongWay) wwEl.classList.remove('hidden');
            else wwEl.classList.add('hidden');
        }
    }
}

function showPostRace(winnerIndex, players) {
    setState(GameState.POST_RACE);
    const el = document.getElementById('post-race');
    el.querySelector('.winner-text').textContent = `🏆 Player ${winnerIndex + 1} Wins!`;

    const details = el.querySelector('.race-details');
    details.innerHTML = '';

    for (let i = 0; i < 2; i++) {
        const p = players[i];
        const div = document.createElement('div');
        div.className = 'player-result';
        div.innerHTML = `
            <h3>Player ${i + 1}</h3>
            <p>Total: ${formatTime(p.raceTime || p.lapTimes.reduce((a, b) => a + b, 0))}</p>
            ${p.lapTimes.map((t, li) => `<p>Lap ${li + 1}: ${formatTime(t)}</p>`).join('')}
        `;
        details.appendChild(div);
    }
}

function formatTime(seconds) {
    const m = Math.floor(seconds / 60);
    const s = (seconds % 60).toFixed(2);
    return `${m}:${s.padStart(5, '0')}`;
}

// —— POWERUPS —————————————————————————————————————————————
function triggerPowerUpFeedback(playerIndex, type) {
    const el = playerIndex === 0 ? $feedbackP1 : $feedbackP2;
    const animClass = playerIndex === 0 ? 'feedback-anim' : 'feedback-anim-p2';
    
    if (type === 'boost') {
        el.textContent = 'BOOST!';
        el.style.color = '#00ff88';
        el.style.textShadow = '4px 4px 0px rgba(0,255,136,0.3)';
    } else {
        el.textContent = 'OUCH!';
        el.style.color = '#ff4400';
        el.style.textShadow = '4px 4px 0px rgba(255,68,0,0.3)';
    }
    
    el.classList.remove(animClass);
    void el.offsetWidth; // trigger reflow
    el.classList.add(animClass);
}

// —— MINIMAP ——————————————————————————————————————————————
let minimapSpline = null;
let minimapScale = 1;
let minimapOffset = { x: 0, y: 0 };

function initMinimap(spline) {
    minimapSpline = spline;
    
    // Find bounds of the track to center and scale it
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (let i = 0; i <= 100; i++) {
        const p = spline.getPointAt(i / 100);
        if (p.x < minX) minX = p.x;
        if (p.x > maxX) maxX = p.x;
        if (p.z < minZ) minZ = p.z;
        if (p.z > maxZ) maxZ = p.z;
    }
    
    const trackWidth = maxX - minX;
    const trackHeight = maxZ - minZ;
    
    // Fit within 120x120 pixels with 10px padding
    minimapScale = Math.min(120 / trackWidth, 120 / trackHeight);
    minimapOffset.x = -(minX + maxX) / 2;
    minimapOffset.y = -(minZ + maxZ) / 2;
}

function updateMinimap(vehicles) {
    if (!minimapSpline || !minimapCtx) return;
    
    const w = $minimapCanvas.width;
    const h = $minimapCanvas.height;
    
    minimapCtx.clearRect(0, 0, w, h);
    
    // Helper to map 3D world pos to 2D canvas pos
    const mapPos = (x, z) => {
        return {
            x: (x + minimapOffset.x) * minimapScale + w / 2,
            y: (z + minimapOffset.y) * minimapScale + h / 2
        };
    };

    // Draw track line
    minimapCtx.beginPath();
    for (let i = 0; i <= 60; i++) {
        const p = minimapSpline.getPointAt(i / 60);
        const mapped = mapPos(p.x, p.z);
        if (i === 0) minimapCtx.moveTo(mapped.x, mapped.y);
        else minimapCtx.lineTo(mapped.x, mapped.y);
    }
    minimapCtx.strokeStyle = 'rgba(255, 255, 255, 0.4)';
    minimapCtx.lineWidth = 6;
    minimapCtx.lineJoin = 'round';
    minimapCtx.lineCap = 'round';
    minimapCtx.stroke();
    
    // Draw vehicles
    const colors = ['#0066ff', '#e60000'];
    for (let i = 0; i < vehicles.length; i++) {
        const pos = vehicles[i].chassisBody.position;
        const mapped = mapPos(pos.x, pos.z);
        
        minimapCtx.beginPath();
        minimapCtx.arc(mapped.x, mapped.y, 5, 0, Math.PI * 2);
        minimapCtx.fillStyle = colors[i];
        minimapCtx.fill();
        minimapCtx.lineWidth = 2;
        minimapCtx.strokeStyle = '#fff';
        minimapCtx.stroke();
    }
}

export { initUI, setState, getState, runCountdown, updateHUD, showPostRace, GameState, initMinimap, updateMinimap, triggerPowerUpFeedback };

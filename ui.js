import * as THREE from 'three';
import { BINDINGS } from './input.js';
import { TRACK_LAYOUTS } from './track.js';
import { CAR_PROFILES } from './vehicle.js';
import { MODE_DEFS, MODE_ORDER, getModeDefinition } from './modes.js';
import { CAREER_LEAGUES, getCareerOverview, getCareerEventList, getAvailableGarageCars, getLeagueDefinition, canBuyCar } from './career.js';
import { primeAudio, playUiBlip, playCountdownCue } from './audio.js';

const GameState = { MENU: 'MENU', SETTINGS: 'SETTINGS', COUNTDOWN: 'COUNTDOWN', RACING: 'RACING', POST_RACE: 'POST_RACE', PAUSED: 'PAUSED' };

let _state = GameState.MENU;
let _callbacks = {};
let _careerState = null;
let _selectedLeague = 'rookie';
let _selectedGarageCar = 'starter';
let $menu, $settings, $countdown, $hud1, $hud2, $postRace, $pauseMenu, $minimapContainer, $minimapCanvas, minimapCtx, $feedbackP1, $feedbackP2;
let minimapSpline = null, minimapScale = 1, minimapOffset = { x: 0, y: 0 };

function initUI(callbacks = {}) {
    _callbacks = callbacks;
    cacheDom();
    injectStyles();
    ensureHiddenInput('select-arcade-mode', 'circuit');
    upgradeTitle();
    buildModePanel();
    buildVehicleCards();
    ensureCareerScreen();
    ensureGarageScreen();
    ensureRaceOverlays();
    bindCoreButtons();
    bindSettings();
    bindDelegatedClicks();
    initMenuParticles();
    drawTrackPreview('oval');
    drawVehiclePreview('p1', getValue('select-p1-car', 'balanced'));
    drawVehiclePreview('p2', getValue('select-p2-car', 'speedster'));
    setState(GameState.MENU);
}

function cacheDom() {
    $menu = document.getElementById('menu');
    $settings = document.getElementById('settings');
    $countdown = document.getElementById('countdown');
    $hud1 = document.getElementById('hud-p1');
    $hud2 = document.getElementById('hud-p2');
    $postRace = document.getElementById('post-race');
    $pauseMenu = document.getElementById('pause-menu');
    $minimapContainer = document.getElementById('minimap-container');
    $minimapCanvas = document.getElementById('minimap-canvas');
    minimapCtx = $minimapCanvas.getContext('2d');
    $feedbackP1 = document.getElementById('feedback-p1');
    $feedbackP2 = document.getElementById('feedback-p2');
}

function injectStyles() {
    if (document.getElementById('splitshift-premium-ui')) return;
    const style = document.createElement('style');
    style.id = 'splitshift-premium-ui';
    style.textContent = `
        .home-meta-strip,.mode-grid,.garage-grid,.career-layout,.garage-layout,.post-race-grid{display:grid;gap:1rem}
        .home-meta-strip{grid-template-columns:repeat(3,minmax(0,1fr));margin-top:1.5rem}
        .meta-chip,.premium-panel,.race-banner,.standings-panel,.race-alert,.result-panel{background:linear-gradient(180deg,rgba(18,18,22,.96),rgba(8,8,10,.94));border:1px solid rgba(255,255,255,.08);box-shadow:0 18px 36px rgba(0,0,0,.35)}
        .meta-chip{padding:.8rem 1rem}.meta-label,.tiny-pill,.status-pill{font-family:'Orbitron',sans-serif;text-transform:uppercase;letter-spacing:.12em;font-size:.68rem;color:#8d8d8d}.meta-value{display:block;margin-top:.2rem;font-weight:800;color:#fff}
        .premium-panel{padding:1.1rem}.mode-grid{grid-template-columns:repeat(3,minmax(0,1fr));margin-bottom:1rem}.mode-card span,.track-preview-meta,.card-copy{font-size:.82rem;color:#aaa;line-height:1.45}
        .career-layout{grid-template-columns:280px 1.2fr 1fr}.garage-layout{grid-template-columns:320px 1fr}.garage-grid{grid-template-columns:repeat(auto-fit,minmax(210px,1fr))}
        .league-card,.event-card,.garage-card{padding:1rem;background:rgba(255,255,255,.03);border:1px solid rgba(255,255,255,.08);cursor:pointer;transition:transform .18s ease,border-color .18s ease}
        .league-card:hover,.event-card:hover,.garage-card:hover{transform:translateY(-2px);border-color:rgba(255,255,255,.18)}.league-card.active,.garage-card.active{border-color:#ffd84a}.event-card.locked,.garage-card.locked{opacity:.55}
        .card-row{display:flex;justify-content:space-between;gap:.5rem;margin-bottom:.55rem}.tiny-pill,.status-pill{padding:.28rem .55rem;border:1px solid rgba(255,255,255,.12);color:#fff}
        .status-pill.green{color:#00d084}.status-pill.red{color:#ff7676}.status-pill.gold{color:#ffd84a}.status-pill.blue{color:#78aeff}
        .card-title-xl,.card-title-lg{font-family:'Orbitron',sans-serif;font-style:italic;font-weight:800}.card-title-lg{font-size:1rem}.card-title-xl{font-size:1.35rem}
        .race-banner,.standings-panel,.race-alert{position:fixed;z-index:75;padding:.85rem 1rem;backdrop-filter:blur(10px)}
        .race-banner{top:20px;left:50%;transform:translateX(-50%) skewX(-12deg);display:flex;gap:1rem;align-items:center;min-width:320px}.race-banner>*{transform:skewX(12deg)}
        .standings-panel{top:190px;right:20px;width:260px}.standings-row{display:grid;grid-template-columns:24px 1fr auto;gap:.5rem;padding:.42rem 0;border-bottom:1px solid rgba(255,255,255,.05);font-size:.84rem}.standings-row:last-child{border-bottom:none}
        .race-alert{left:50%;bottom:30px;transform:translateX(-50%) skewX(-12deg)}.race-alert>span{display:inline-block;transform:skewX(12deg);font-family:'Orbitron',sans-serif}
        .home-side{position:absolute;top:12vh;right:7vw;display:flex;flex-direction:column;gap:1rem;width:min(34vw,420px)}.feature-callout{padding:1rem 1.1rem;background:rgba(255,255,255,.04);border-left:4px solid #0066ff}.feature-callout.red{border-left-color:#e60000}.feature-callout.gold{border-left-color:#ffd84a}
        .feature-callout strong{display:block;font-family:'Orbitron',sans-serif;margin-bottom:.35rem}
        .screen-shell{padding:5vh 6vw;display:flex;flex-direction:column;gap:1.2rem}
        .screen-head{display:flex;justify-content:space-between;gap:1rem;align-items:center}.screen-head h2{font-family:'Orbitron',sans-serif;font-size:2.2rem;font-style:italic}.screen-summary{max-width:420px;padding:.9rem 1rem;background:rgba(0,0,0,.25);border:1px solid rgba(255,255,255,.08);color:#b5b5b5}
        .post-race-grid{grid-template-columns:1.2fr .9fr;width:min(1000px,88vw);margin-bottom:2rem}.result-line{display:flex;justify-content:space-between;gap:1rem;padding:.5rem 0;border-bottom:1px solid rgba(255,255,255,.06)}.result-line:last-child{border-bottom:none}
        @media (max-width:1100px){.home-side{display:none}.career-layout,.garage-layout,.mode-grid,.post-race-grid{grid-template-columns:1fr}.home-meta-strip{grid-template-columns:1fr}.standings-panel{top:auto;bottom:120px;right:12px}}
    `;
    document.head.appendChild(style);
}

function ensureHiddenInput(id, value) {
    let el = document.getElementById(id);
    if (!el) {
        el = document.createElement('input');
        el.type = 'hidden';
        el.id = id;
        el.value = value;
        $menu.appendChild(el);
    }
    return el;
}

function upgradeTitle() {
    const btnCareer = document.getElementById('btn-online');
    const btnMode = document.getElementById('btn-time-trial');
    const btnGarage = document.getElementById('btn-garage');
    const btnPlay = document.getElementById('btn-play');
    const btnReset = document.getElementById('btn-credits');
    btnCareer.disabled = false; btnCareer.id = 'btn-career'; btnCareer.innerHTML = '<span>Career</span>'; btnCareer.style.background = '#e60000'; btnCareer.style.color = '#fff'; btnCareer.style.border = 'none'; btnCareer.style.cursor = 'pointer'; btnCareer.style.boxShadow = '4px 4px 0 rgba(0,0,0,0.5)';
    btnGarage.disabled = false; btnGarage.innerHTML = '<span>Garage</span>'; btnGarage.style.background = '#111'; btnGarage.style.color = '#fff'; btnGarage.style.border = '2px solid rgba(255,255,255,.12)'; btnGarage.style.cursor = 'pointer'; btnGarage.style.boxShadow = '4px 4px 0 rgba(0,0,0,0.5)';
    btnPlay.innerHTML = '<span>Arcade Split Screen</span>'; btnPlay.style.background = '#0066ff';
    btnReset.innerHTML = '<span>Reset Career</span>';
    btnMode.classList.add('hidden');
    const title = document.getElementById('screen-title');
    title.style.position = 'relative';
    const stack = title.querySelector('div[style*="flex-direction: column"]');
    stack.insertAdjacentHTML('afterend', `<div class="home-meta-strip"><div class="meta-chip"><span class="meta-label">Credits</span><span id="home-career-credits" class="meta-value">450 CR</span></div><div class="meta-chip"><span class="meta-label">League</span><span id="home-career-league" class="meta-value">Rookie Division</span></div><div class="meta-chip"><span class="meta-label">Garage</span><span id="home-career-garage" class="meta-value">1 Owned</span></div></div>`);
    title.insertAdjacentHTML('beforeend', `<div class="home-side"><div class="feature-callout"><strong>Career Ladder</strong><div class="card-copy">Five leagues, AI rivals, and premium reward reveals.</div></div><div class="feature-callout red"><strong>Arcade Freedom</strong><div class="card-copy">All cars and all modes stay unlocked for couch racing.</div></div><div class="feature-callout gold"><strong>Showroom Garage</strong><div class="card-copy">Buy complete cars for Career while preserving instant-access Arcade.</div></div></div>`);
    const hint = title.querySelector('.controls-hint'); if (hint) hint.textContent = 'Career uses Player 1 controls. Arcade keeps everything unlocked.';
}

function buildModePanel() {
    if (document.getElementById('arcade-mode-cards')) return;
    const wrap = document.createElement('div');
    wrap.innerHTML = `<div class="premium-panel"><div class="section-label" style="margin-bottom:.8rem">Arcade Modes</div><div id="arcade-mode-cards" class="mode-grid"></div><div id="arcade-mode-summary" class="track-preview-meta"></div></div>`;
    const screen = document.getElementById('screen-track');
    screen.insertBefore(wrap.firstChild, screen.firstElementChild);
    const grid = document.getElementById('arcade-mode-cards');
    MODE_ORDER.forEach((modeId) => {
        const mode = MODE_DEFS[modeId];
        const card = document.createElement('div');
        card.className = `selection-card mode-card${modeId === getValue('select-arcade-mode', 'circuit') ? ' active' : ''}`;
        card.dataset.target = 'select-arcade-mode'; card.dataset.value = modeId;
        card.innerHTML = `<div><div class="card-title">${mode.name}</div><span>${mode.subtitle}</span></div>`;
        grid.appendChild(card);
    });
    const preview = document.getElementById('track-preview-canvas');
    preview.insertAdjacentHTML('afterend', `<div id="track-preview-meta" class="track-preview-meta"></div>`);
    updateModeSummary(getValue('select-arcade-mode', 'circuit'));
    updateTrackMeta(getValue('select-track', 'oval'));
}

function buildVehicleCards() {
    renderVehicleGrid('p1-cards', 'select-p1-car', getValue('select-p1-car', 'balanced'));
    renderVehicleGrid('p2-cards', 'select-p2-car', getValue('select-p2-car', 'speedster'));
}

function renderVehicleGrid(id, target, selected) {
    const container = document.getElementById(id);
    container.innerHTML = '';
    Object.values(CAR_PROFILES).forEach((car) => {
        const card = document.createElement('div');
        card.className = `selection-card${car.id === selected ? ' active' : ''}`;
        card.dataset.target = target; card.dataset.value = car.id;
        card.innerHTML = `<div><div class="card-title">${car.title}</div><span style="font-size:.75rem;color:#aaa">${car.class}-Class · ${car.signatureTrait}</span></div>`;
        container.appendChild(card);
    });
}

function ensureCareerScreen() {
    if (document.getElementById('screen-career')) return;
    const screen = document.createElement('div');
    screen.id = 'screen-career'; screen.className = 'menu-screen hidden screen-shell';
    screen.innerHTML = `<div class="screen-head"><div><div class="section-label">Career Hub</div><h2>League Deck</h2></div><div class="screen-summary">Progress through leagues, earn credits, and unlock better Career cars while Arcade remains fully open.</div></div><div class="home-meta-strip"><div class="meta-chip"><span class="meta-label">Credits</span><span id="career-credits" class="meta-value">450 CR</span></div><div class="meta-chip"><span class="meta-label">Current League</span><span id="career-current-league" class="meta-value">Rookie Division</span></div><div class="meta-chip"><span class="meta-label">Equipped Car</span><span id="career-equipped-car" class="meta-value">Street Scout</span></div></div><div class="career-layout"><div class="premium-panel"><div class="section-label" style="margin-bottom:.8rem">Leagues</div><div id="career-league-list"></div></div><div class="premium-panel"><div class="section-label" style="margin-bottom:.8rem">Events</div><div id="career-event-list"></div></div><div class="premium-panel"><div class="section-label" style="margin-bottom:.8rem">Brief</div><div id="career-feature"></div></div></div><div style="display:flex;gap:1rem"><button id="btn-career-back" class="btn-racing btn-small" style="background:#333;"><span>Back</span></button><button id="btn-career-garage" class="btn-racing"><span>Open Garage</span></button></div>`;
    $menu.appendChild(screen);
}

function ensureGarageScreen() {
    if (document.getElementById('screen-garage')) return;
    const screen = document.createElement('div');
    screen.id = 'screen-garage'; screen.className = 'menu-screen hidden screen-shell';
    screen.innerHTML = `<div class="screen-head"><div><div class="section-label">Career Garage</div><h2>Performance Showroom</h2></div><div id="garage-summary" class="screen-summary">Buy complete cars for Career. Arcade ignores ownership and keeps the grid wide open.</div></div><div class="garage-layout"><div class="premium-panel"><canvas id="garage-preview-canvas" width="260" height="400" style="background:rgba(0,0,0,.6);border:1px solid rgba(255,216,74,.25);border-radius:12px"></canvas><div id="garage-preview-details" class="track-preview-meta" style="margin-top:1rem"></div><div style="margin-top:1rem"><button id="btn-garage-action" class="btn-racing"><span>Buy Car</span></button></div></div><div class="premium-panel"><div class="section-label" style="margin-bottom:.8rem">Inventory</div><div id="garage-grid" class="garage-grid"></div></div></div><div style="display:flex;gap:1rem"><button id="btn-garage-back" class="btn-racing btn-small" style="background:#333;"><span>Back</span></button><button id="btn-garage-career" class="btn-racing"><span>Career Hub</span></button></div>`;
    $menu.appendChild(screen);
}

function ensureRaceOverlays() {
    if (!document.getElementById('race-banner')) document.body.insertAdjacentHTML('beforeend', `<div id="race-banner" class="race-banner hidden"><div id="race-banner-icon" class="status-pill blue">Circuit</div><div><div id="race-banner-title" style="font-family:'Orbitron',sans-serif;font-style:italic">Circuit</div><div id="race-banner-subtitle" style="color:#aaa;font-size:.8rem"></div></div></div>`);
    if (!document.getElementById('standings-panel')) document.body.insertAdjacentHTML('beforeend', `<div id="standings-panel" class="standings-panel hidden"><div class="section-label" style="margin-bottom:.5rem;color:#ddd">Race Order</div><div id="standings-rows"></div></div>`);
    if (!document.getElementById('race-alert')) document.body.insertAdjacentHTML('beforeend', `<div id="race-alert" class="race-alert hidden"><span id="race-alert-text">Elimination in 10s</span></div>`);
}

function bindCoreButtons() {
    const byId = (id) => document.getElementById(id);
    byId('btn-start').addEventListener('click', async () => { await primeAudio(); playUiBlip(); _callbacks.onStartArcade?.(getArcadeSelections()); });
    byId('btn-again').addEventListener('click', async () => { await primeAudio(); playUiBlip(); _callbacks.onPlayAgain?.(); });
    byId('btn-settings').addEventListener('click', async () => { await primeAudio(); setState(GameState.SETTINGS); });
    byId('btn-career').addEventListener('click', async () => { await primeAudio(); playUiBlip(); refreshCareerUI(_careerState); showScreen('screen-career'); });
    byId('btn-play').addEventListener('click', async () => { await primeAudio(); playUiBlip(); showScreen('screen-track'); });
    byId('btn-garage').addEventListener('click', async () => { await primeAudio(); playUiBlip(); refreshGarageUI(_careerState); showScreen('screen-garage'); });
    byId('btn-credits').addEventListener('click', async () => { await primeAudio(); playUiBlip(); _callbacks.onResetCareer?.(); });
    byId('btn-track-back').addEventListener('click', () => showScreen('screen-title'));
    byId('btn-track-next').addEventListener('click', () => showScreen('screen-vehicles'));
    byId('btn-vehicles-back').addEventListener('click', () => showScreen('screen-track'));
    byId('btn-career-back').addEventListener('click', () => showScreen('screen-title'));
    byId('btn-career-garage').addEventListener('click', () => showScreen('screen-garage'));
    byId('btn-garage-back').addEventListener('click', () => showScreen('screen-title'));
    byId('btn-garage-career').addEventListener('click', () => showScreen('screen-career'));
    byId('btn-garage-action').addEventListener('click', async () => {
        await primeAudio();
        const car = getAvailableGarageCars(_careerState || {}).find((item) => item.id === _selectedGarageCar);
        if (!car) return;
        if (car.owned) _callbacks.onEquipGarageCar?.(car.id); else _callbacks.onBuyGarageCar?.(car.id);
    });
    document.getElementById('btn-resume')?.addEventListener('click', () => setState(GameState.RACING));
    document.getElementById('btn-restart-pause')?.addEventListener('click', () => _callbacks.onPlayAgain?.());
    document.getElementById('btn-main-menu-pause')?.addEventListener('click', () => { setState(GameState.MENU); _callbacks.onReturnToMenu?.(); });
    document.getElementById('btn-main-menu-post')?.addEventListener('click', () => { setState(GameState.MENU); _callbacks.onReturnToMenu?.(); });
    document.getElementById('btn-settings-close').addEventListener('click', () => setState(GameState.MENU));
}

function bindSettings() {
    const saved = localStorage.getItem('splitshift_bindings');
    if (saved) try { const parsed = JSON.parse(saved); Object.assign(BINDINGS[0], parsed[0]); Object.assign(BINDINGS[1], parsed[1]); } catch {}
    document.querySelectorAll('.tab-btn').forEach((btn) => btn.addEventListener('click', () => { document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active')); document.querySelectorAll('.tab-content').forEach((c) => c.classList.add('hidden')); btn.classList.add('active'); document.getElementById(btn.dataset.tab).classList.remove('hidden'); }));
    let listening = null; window.uiIsListeningForKey = false;
    const render = () => document.querySelectorAll('.bind-btn').forEach((btn) => { btn.textContent = BINDINGS[btn.dataset.player][btn.dataset.action].replace('Key', '').replace('Arrow', ''); });
    document.querySelectorAll('.bind-btn').forEach((btn) => btn.addEventListener('click', () => { listening = btn; btn.textContent = '???'; btn.classList.add('listening'); window.uiIsListeningForKey = true; }));
    window.addEventListener('keydown', (e) => { if (!listening) return; e.preventDefault(); if (e.code !== 'Escape') { BINDINGS[listening.dataset.player][listening.dataset.action] = e.code; localStorage.setItem('splitshift_bindings', JSON.stringify(BINDINGS)); } listening.classList.remove('listening'); listening = null; setTimeout(() => { window.uiIsListeningForKey = false; }, 50); render(); });
    render();
}

function bindDelegatedClicks() {
    document.body.addEventListener('click', (e) => {
        const card = e.target.closest('.selection-card');
        if (card?.dataset.target) {
            card.parentElement.querySelectorAll('.selection-card').forEach((item) => item.classList.remove('active'));
            card.classList.add('active');
            ensureHiddenInput(card.dataset.target, card.dataset.value).value = card.dataset.value;
            if (card.dataset.target === 'select-track') { drawTrackPreview(card.dataset.value); updateTrackMeta(card.dataset.value); }
            if (card.dataset.target === 'select-arcade-mode') updateModeSummary(card.dataset.value);
            if (card.dataset.target === 'select-p1-car') drawVehiclePreview('p1', card.dataset.value);
            if (card.dataset.target === 'select-p2-car') drawVehiclePreview('p2', card.dataset.value);
        }
        const leagueCard = e.target.closest('.league-card'); if (leagueCard) { _selectedLeague = leagueCard.dataset.leagueId; refreshCareerUI(_careerState); }
        const eventCard = e.target.closest('.event-card'); if (eventCard && !eventCard.classList.contains('locked')) _callbacks.onStartCareerEvent?.(eventCard.dataset.eventId);
        const garageCard = e.target.closest('.garage-card'); if (garageCard) { _selectedGarageCar = garageCard.dataset.carId; refreshGarageUI(_careerState); }
    });
}

function initMenuParticles() {
    const c = document.getElementById('menu-particles'); const ctx = c.getContext('2d');
    const resize = () => { c.width = innerWidth; c.height = innerHeight; }; resize(); addEventListener('resize', resize);
    const particles = Array.from({ length: 60 }, () => ({ x: Math.random() * innerWidth, y: Math.random() * innerHeight, vx: (Math.random() - .5) * .4, vy: (Math.random() - 1) * .35, size: Math.random() * 2 + .5, alpha: Math.random() * .45 + .08 }));
    const tick = () => { requestAnimationFrame(tick); if (_state !== GameState.MENU) return; ctx.clearRect(0, 0, c.width, c.height); particles.forEach((p) => { p.x += p.vx; p.y += p.vy; if (p.x < 0) p.x = c.width; if (p.x > c.width) p.x = 0; if (p.y < 0) p.y = c.height; if (p.y > c.height) p.y = 0; ctx.globalAlpha = p.alpha; ctx.fillStyle = 'rgba(190,215,255,.9)'; ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill(); }); ctx.globalAlpha = 1; }; tick();
}

function refreshHome(state) {
    if (!state) return;
    const overview = getCareerOverview(state);
    document.getElementById('home-career-credits').textContent = `${state.credits} CR`;
    document.getElementById('home-career-league').textContent = overview.currentLeague.name;
    document.getElementById('home-career-garage').textContent = `${state.ownedCarIds.length} Owned`;
}

function refreshCareerUI(state) {
    if (!state) return;
    const overview = getCareerOverview(state);
    document.getElementById('career-credits').textContent = `${state.credits} CR`;
    document.getElementById('career-current-league').textContent = overview.currentLeague.name;
    document.getElementById('career-equipped-car').textContent = CAR_PROFILES[state.equippedCarId]?.title || 'Street Scout';
    const leagues = document.getElementById('career-league-list'); const events = document.getElementById('career-event-list'); const feature = document.getElementById('career-feature');
    leagues.innerHTML = ''; events.innerHTML = '';
    CAREER_LEAGUES.forEach((league, i) => { const unlocked = i <= overview.unlockedLeagueIndex; leagues.insertAdjacentHTML('beforeend', `<div class="league-card${league.id === _selectedLeague ? ' active' : ''}${unlocked ? '' : ' locked'}" data-league-id="${league.id}"><div class="card-row"><span class="tiny-pill">${league.badge}</span><span class="status-pill ${unlocked ? 'blue' : 'red'}">${unlocked ? 'Open' : 'Locked'}</span></div><div class="card-title-lg">${league.name}</div><div class="card-copy">${league.summary}</div></div>`); });
    const list = getCareerEventList(state, _selectedLeague);
    list.forEach((event) => { events.insertAdjacentHTML('beforeend', `<div class="event-card${event.unlocked ? '' : ' locked'}" data-event-id="${event.id}"><div class="card-row"><span class="tiny-pill">${event.mode.name}</span><span class="status-pill ${event.completed ? 'green' : event.unlocked ? 'blue' : 'red'}">${event.completed ? `${event.stars} Star` : event.unlocked ? 'Ready' : 'Locked'}</span></div><div class="card-title-lg">${event.name}</div><div class="card-copy">${event.trackId.toUpperCase()} · ${event.mode.subtitle}</div><div class="track-preview-meta">${event.completed ? `Best Finish P${event.bestFinish}` : 'Not yet run'} · Up to ${event.rewards.win} CR</div></div>`); });
    const league = getLeagueDefinition(_selectedLeague);
    feature.innerHTML = `<div class="card-title-xl">${league.name}</div><div class="card-copy" style="margin-bottom:.8rem">${league.summary}</div><div class="meta-chip"><span class="meta-label">Career Wins</span><span class="meta-value">${state.totalWins}</span></div><div class="meta-chip" style="margin-top:.8rem"><span class="meta-label">Season Stars</span><span class="meta-value">${state.stars}</span></div><div class="track-preview-meta" style="margin-top:.8rem">Cup finals unlock the next league when you finish on the podium.</div>`;
}

function refreshGarageUI(state) {
    if (!state) return;
    const cars = getAvailableGarageCars(state); const car = cars.find((item) => item.id === _selectedGarageCar) || cars[0]; _selectedGarageCar = car.id;
    document.getElementById('garage-summary').textContent = `${state.credits} CR available. Buy complete cars for Career while Arcade ignores ownership.`;
    const grid = document.getElementById('garage-grid'); grid.innerHTML = '';
    cars.forEach((item) => grid.insertAdjacentHTML('beforeend', `<div class="garage-card${item.id === car.id ? ' active' : ''}${item.owned ? ' equipped' : ''}${item.canUse ? '' : ' locked'}" data-car-id="${item.id}"><div class="card-row"><span class="tiny-pill">${item.badge}</span><span class="status-pill ${item.owned ? 'green' : item.canUse ? 'gold' : 'red'}">${item.owned ? (item.equipped ? 'Equipped' : 'Owned') : item.canUse ? `${item.price} CR` : getLeagueDefinition(item.careerAvailability).shortName}</span></div><div class="card-title-lg">${item.title}</div><div class="card-copy">${item.shortDescription}</div><div class="track-preview-meta">${item.class}-Class · ${item.signatureTrait}</div></div>`));
    drawCanvas(document.getElementById('garage-preview-canvas'), car, '#ffd84a');
    document.getElementById('garage-preview-details').innerHTML = `<div class="card-title-lg">${car.title}</div><div class="track-preview-meta">${car.class}-Class · Tier ${car.tier}</div><div class="card-copy">${car.signatureTrait}</div><div class="track-preview-meta" style="margin-top:.8rem">Power ${Math.round(car.maxForce / 16)} · Boost ${Math.round((car.boostMultiplier - 1) * 100)} · Grip ${Math.round(car.suspensionStiffness)}</div>`;
    const action = document.getElementById('btn-garage-action'); const purchase = canBuyCar(state, car.id);
    if (car.owned) { action.innerHTML = `<span>${car.equipped ? 'Equipped' : 'Equip Car'}</span>`; action.disabled = car.equipped; } else { action.innerHTML = `<span>${purchase.ok ? `Buy for ${car.price} CR` : purchase.reason}</span>`; action.disabled = !purchase.ok; }
}

function setCareerState(state) { _careerState = state; if (state) { _selectedLeague ||= state.unlockedLeagueId; _selectedGarageCar = state.equippedCarId || 'starter'; } refreshHome(state); refreshCareerUI(state); refreshGarageUI(state); }
function getState() { return _state; }
function getArcadeSelections() { return { trackId: getValue('select-track', 'oval'), modeId: getValue('select-arcade-mode', 'circuit'), p1CarId: getValue('select-p1-car', 'balanced'), p2CarId: getValue('select-p2-car', 'speedster') }; }

function showScreen(id) { ['screen-title', 'screen-track', 'screen-vehicles', 'screen-career', 'screen-garage'].forEach((screenId) => document.getElementById(screenId)?.classList.add('hidden')); document.getElementById(id)?.classList.remove('hidden'); }

function setState(next) {
    _state = next;
    $menu.classList.toggle('hidden', next !== GameState.MENU);
    $settings.classList.toggle('hidden', next !== GameState.SETTINGS);
    $countdown.classList.toggle('hidden', next !== GameState.COUNTDOWN);
    $hud1.classList.toggle('hidden', next !== GameState.RACING && next !== GameState.PAUSED);
    $hud2.classList.toggle('hidden', next !== GameState.RACING && next !== GameState.PAUSED);
    $minimapContainer.classList.toggle('hidden', next !== GameState.RACING && next !== GameState.PAUSED);
    $postRace.classList.toggle('hidden', next !== GameState.POST_RACE);
    $pauseMenu.classList.toggle('hidden', next !== GameState.PAUSED);
    document.getElementById('race-banner')?.classList.toggle('hidden', next !== GameState.RACING && next !== GameState.PAUSED);
    document.getElementById('standings-panel')?.classList.toggle('hidden', next !== GameState.RACING && next !== GameState.PAUSED);
    if (next === GameState.MENU) showScreen('screen-title');
}

async function runCountdown() {
    setState(GameState.COUNTDOWN);
    const el = document.getElementById('countdown-text');
    for (const text of ['3', '2', '1', 'GO!']) {
        playCountdownCue(text);
        el.textContent = text;
        el.classList.remove('countdown-pop');
        void el.offsetWidth;
        el.classList.add('countdown-pop');
        await new Promise((resolve) => setTimeout(resolve, text === 'GO!' ? 600 : 1000));
    }
    setState(GameState.RACING);
}

function updateHUD(playerIndex, data) {
    const el = playerIndex === 0 ? $hud1 : $hud2; if (!el) return;
    el.querySelector('.hud-speed').textContent = `${Math.round(data.speed || 0)} km/h`;
    el.querySelector('.hud-lap').textContent = data.modeLabel || `Lap ${Math.min((data.lap || 0) + 1, data.totalLaps || 1)}/${data.totalLaps || 1}`;
    el.querySelector('.hud-time').textContent = formatTime(data.elapsed || 0);
    if (data.boost !== undefined) { const bar = el.querySelector('.hud-boost-bar'); bar.style.width = `${data.boost}%`; bar.style.backgroundColor = data.boost < 20 ? '#ff3333' : '#00ff88'; }
    const wrong = el.querySelector('.hud-wrong-way'); if (wrong) { wrong.classList.toggle('hidden', !data.wrongWay && !data.alertLabel); wrong.textContent = data.alertLabel || 'WRONG WAY'; }
}

function showRaceBanner(config) { const mode = getModeDefinition(config.modeId || 'circuit'); document.getElementById('race-banner-icon').textContent = mode.name; document.getElementById('race-banner-icon').style.color = mode.accent; document.getElementById('race-banner-title').textContent = config.title || mode.name; document.getElementById('race-banner-subtitle').textContent = config.subtitle || mode.subtitle; document.getElementById('race-banner').classList.remove('hidden'); }

function updateStandings(participants, raceState, humanCount = 1) {
    const rows = document.getElementById('standings-rows'); if (!rows || !raceState) return; rows.innerHTML = '';
    raceState.positions.slice(0, 6).forEach((participantIndex, i) => { const p = participants[participantIndex]; const ps = raceState.players[participantIndex]; rows.insertAdjacentHTML('beforeend', `<div class="standings-row${participantIndex < humanCount ? ' player' : ''}"><div>${i + 1}</div><div>${p?.name || `Driver ${participantIndex + 1}`}</div><div>${raceState.modeId === 'battle_race' ? `${ps.battleScore} pt` : ps.finished ? formatTime(ps.raceTime) : `L${ps.lap + 1}`}</div></div>`); });
    const alert = document.getElementById('race-alert'); const alertText = document.getElementById('race-alert-text');
    if (raceState.modeId === 'elimination' && !raceState.finished) { alert.classList.remove('hidden'); alertText.textContent = `Elimination in ${Math.max(0, raceState.nextEliminationAt - raceState.elapsed).toFixed(1)}s`; }
    else if (raceState.modeId === 'checkpoint_rush' && !raceState.finished) { alert.classList.remove('hidden'); alertText.textContent = `Checkpoint Rush ${Math.max(0, raceState.timeLimit - raceState.elapsed).toFixed(1)}s`; }
    else if (raceState.modeId === 'battle_race' && !raceState.finished) { alert.classList.remove('hidden'); alertText.textContent = `Battle leader ${raceState.players[raceState.positions[0]].battleScore} pt`; }
    else alert.classList.add('hidden');
}

function showPostRace(payload) {
    setState(GameState.POST_RACE);
    $postRace.querySelector('.winner-text').textContent = payload.title || `${payload.winnerName || 'Winner'} takes the flag`;
    $postRace.querySelector('.race-details').innerHTML = `<div class="post-race-grid"><div class="result-panel"><div class="card-title-lg" style="margin-bottom:.7rem">Race Summary</div>${(payload.participants || []).map((item) => `<div class="result-line"><span>${item.name}</span><span>${item.value}</span></div>`).join('')}</div><div class="result-panel"><div class="card-title-lg" style="margin-bottom:.7rem">Rewards</div>${(payload.summary?.lines || []).map((line) => `<div class="result-line"><span>${line.label}</span><span>${line.value}</span></div>`).join('')}${payload.summary?.chips?.length ? `<div style="display:flex;flex-wrap:wrap;gap:.5rem;margin-top:.8rem">${payload.summary.chips.map((chip) => `<span class="status-pill ${chip.tone || 'blue'}">${chip.label}</span>`).join('')}</div>` : ''}</div></div>`;
}

function triggerPowerUpFeedback(playerIndex, type, label) { const el = playerIndex === 0 ? $feedbackP1 : $feedbackP2; const cls = playerIndex === 0 ? 'feedback-anim' : 'feedback-anim-p2'; el.textContent = label || (type === 'boost' ? 'BOOST!' : 'IMPACT!'); el.style.color = type === 'boost' ? '#00ff88' : '#ff6633'; el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); }

function initMinimap(spline) { minimapSpline = spline; let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity; for (let i = 0; i <= 100; i++) { const p = spline.getPointAt(i / 100); minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x); minZ = Math.min(minZ, p.z); maxZ = Math.max(maxZ, p.z); } minimapScale = Math.min(120 / (maxX - minX), 120 / (maxZ - minZ)); minimapOffset = { x: -(minX + maxX) / 2, y: -(minZ + maxZ) / 2 }; }

function updateMinimap(vehicles) {
    if (!minimapSpline) return;
    const ctx = minimapCtx, w = $minimapCanvas.width, h = $minimapCanvas.height;
    ctx.clearRect(0, 0, w, h);
    const map = (x, z) => ({ x: (x + minimapOffset.x) * minimapScale + w / 2, y: (z + minimapOffset.y) * minimapScale + h / 2 });
    ctx.beginPath();
    for (let i = 0; i <= 60; i++) { const p = minimapSpline.getPointAt(i / 60), m = map(p.x, p.z); if (!i) ctx.moveTo(m.x, m.y); else ctx.lineTo(m.x, m.y); }
    ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 6; ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.stroke();
    vehicles.forEach((vehicle, i) => { const m = map(vehicle.chassisBody.position.x, vehicle.chassisBody.position.z); ctx.beginPath(); ctx.arc(m.x, m.y, i === 0 ? 5.5 : 4.3, 0, Math.PI * 2); ctx.fillStyle = `#${(vehicle.uiColor || (i === 0 ? 0x0066ff : 0xe60000)).toString(16).padStart(6, '0')}`; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = '#fff'; ctx.stroke(); });
}

function drawTrackPreview(trackId) {
    const c = document.getElementById('track-preview-canvas'), ctx = c.getContext('2d'), w = c.width, h = c.height;
    ctx.clearRect(0, 0, w, h);
    const layout = TRACK_LAYOUTS[trackId] || TRACK_LAYOUTS.oval, spline = new THREE.CatmullRomCurve3(layout.points, true, 'catmullrom', 0.5);
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (let i = 0; i <= 100; i++) { const p = spline.getPointAt(i / 100); minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x); minZ = Math.min(minZ, p.z); maxZ = Math.max(maxZ, p.z); }
    const scale = Math.min((w - 60) / (maxX - minX), (h - 60) / (maxZ - minZ)), ox = -(minX + maxX) / 2, oy = -(minZ + maxZ) / 2;
    ctx.beginPath();
    for (let i = 0; i <= 100; i++) { const p = spline.getPointAt(i / 100), px = (p.x + ox) * scale + w / 2, py = (p.z + oy) * scale + h / 2; if (!i) ctx.moveTo(px, py); else ctx.lineTo(px, py); }
    ctx.strokeStyle = layout.accent || '#00ccff'; ctx.lineWidth = 8; ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.shadowColor = layout.accent || '#00ccff'; ctx.shadowBlur = 15; ctx.stroke();
    const start = spline.getPointAt(0); ctx.beginPath(); ctx.arc((start.x + ox) * scale + w / 2, (start.z + oy) * scale + h / 2, 6, 0, Math.PI * 2); ctx.fillStyle = '#fff'; ctx.shadowBlur = 0; ctx.fill();
}

function drawVehiclePreview(player, carId) { const canvas = document.getElementById(`${player}-preview-canvas`); if (canvas) drawCanvas(canvas, CAR_PROFILES[carId] || CAR_PROFILES.balanced, player === 'p1' ? '#0066ff' : '#e60000'); }

function drawCanvas(canvas, car, color) {
    const ctx = canvas.getContext('2d'), w = canvas.width, h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    ctx.save(); ctx.translate(w / 2, h / 2 - 60); ctx.shadowColor = color; ctx.shadowBlur = 20; ctx.strokeStyle = color; ctx.lineWidth = 3; ctx.fillStyle = 'rgba(20,20,20,.85)';
    ctx.fillRect(-35, -50, 15, 25); ctx.fillRect(20, -50, 15, 25); ctx.fillRect(-35, 40, 15, 25); ctx.fillRect(20, 40, 15, 25);
    ctx.beginPath(); ctx.moveTo(-15, -70); ctx.lineTo(15, -70); ctx.lineTo(25, -30); ctx.lineTo(25, 50); ctx.lineTo(-25, 50); ctx.lineTo(-25, -30); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-12, -15); ctx.lineTo(12, -15); ctx.lineTo(15, 20); ctx.lineTo(-15, 20); ctx.closePath(); ctx.fillStyle = '#000'; ctx.fill(); ctx.stroke(); ctx.fillRect(-30, 55, 60, 8); ctx.strokeRect(-30, 55, 60, 8); ctx.restore();
    ctx.fillStyle = '#fff'; ctx.font = 'italic 800 12px Orbitron'; const y = h - 110; ctx.fillText(car.title.toUpperCase(), 30, y - 18); drawBar(ctx, 30, y + 4, car.maxForce / 1600, color); drawBar(ctx, 30, y + 42, (car.boostMultiplier - 1) / .72, color); drawBar(ctx, 30, y + 80, car.suspensionStiffness / 52, color);
}

function drawBar(ctx, x, y, pct, color) { ctx.fillStyle = 'rgba(255,255,255,.1)'; ctx.fillRect(x, y, 160, 6); ctx.fillStyle = color; ctx.fillRect(x, y, 160 * THREE.MathUtils.clamp(pct, 0, 1), 6); }
function updateModeSummary(modeId) { document.getElementById('arcade-mode-summary').textContent = `${getModeDefinition(modeId).name}. ${getModeDefinition(modeId).subtitle}`; }
function updateTrackMeta(trackId) { const layout = TRACK_LAYOUTS[trackId] || TRACK_LAYOUTS.oval; document.getElementById('track-preview-meta').textContent = `${layout.name}. ${layout.subtitle || 'Circuit preview'}${layout.heroCorner ? ` Hero sector: ${layout.heroCorner}.` : ''}`; }
function getValue(id, fallback) { return document.getElementById(id)?.value || fallback; }
function formatTime(seconds) { const value = Number.isFinite(seconds) ? seconds : 0, m = Math.floor(value / 60), s = (value % 60).toFixed(2); return `${m}:${s.padStart(5, '0')}`; }

export { GameState, getArcadeSelections, getState, initMinimap, initUI, runCountdown, setCareerState, setState, showPostRace, showRaceBanner, triggerPowerUpFeedback, updateHUD, updateMinimap, updateStandings };

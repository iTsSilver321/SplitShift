import * as THREE from 'three';
import * as CANNON from 'cannon-es';

import { world, stepPhysics } from './physics.js';
import { getPlayerControls } from './input.js';
import { createVehicle, applyControls, CAR_PROFILES } from './vehicle.js';
import { createTrack } from './track.js';
import { createRaceState, updateRace, registerBoostPickup, registerCollisionImpact } from './race.js';
import { initUI, runCountdown, updateHUD, showPostRace, getState, setState, GameState, initMinimap, updateMinimap, triggerPowerUpFeedback, setCareerState, showRaceBanner, updateStandings } from './ui.js';
import { createPowerUps } from './powerups.js';
import { createParticleSystem } from './particles.js';
import { CAREER_EVENTS, loadCareerState, applyCareerEventResult, buyCar, equipCar, resetCareerState, getEventDefinition } from './career.js';
import { buildModeConfig } from './modes.js';
import { createAIDriver, updateAIDriver } from './ai.js';
import { primeAudio, setMasterVolume, updateAudio, playImpact, playReward, playFinish } from './audio.js';

const renderer = new THREE.WebGLRenderer({ canvas: document.getElementById('game-canvas'), antialias: true, powerPreference: 'high-performance' });
const scene = new THREE.Scene();

renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.autoClear = false;

scene.background = new THREE.Color(0x87ceeb);
scene.fog = new THREE.Fog(0x87ceeb, 80, 350);
scene.add(new THREE.AmbientLight(0xffffff, 0.45));
scene.add(new THREE.HemisphereLight(0x88ccff, 0x445511, 0.3));

const sun = new THREE.DirectionalLight(0xffffff, 1.1);
sun.position.set(50, 80, 30);
sun.castShadow = true;
sun.shadow.mapSize.width = 2048;
sun.shadow.mapSize.height = 2048;
sun.shadow.camera.near = 0.5;
sun.shadow.camera.far = 250;
sun.shadow.camera.left = -100;
sun.shadow.camera.right = 100;
sun.shadow.camera.top = 100;
sun.shadow.camera.bottom = -100;
scene.add(sun);
scene.add(sun.target);

const floor = new THREE.Mesh(new THREE.PlaneGeometry(800, 800), new THREE.MeshStandardMaterial({ color: 0x3a7d23, roughness: 0.95 }));
floor.rotation.x = -Math.PI / 2;
floor.position.y = -0.5;
floor.receiveShadow = true;
scene.add(floor);

const cameras = [new THREE.PerspectiveCamera(60, 1, 0.1, 600), new THREE.PerspectiveCamera(60, 1, 0.1, 600)];
const particleSystems = [];
const cameraShake = [0, 0];
const boostActive = [];
const clock = new THREE.Clock();

let enableParticles = true;
let careerState = loadCareerState();
let currentTrack = null;
let powerUps = null;
let checkpointMarkers = [];
let participants = [];
let vehicles = [];
let aiDrivers = [];
let raceState = null;
let raceElapsed = 0;
let currentSession = null;
let resultShown = false;

const SESSION_KIND = {
    ARCADE: 'ARCADE',
    CAREER: 'CAREER',
};

function boot() {
    buildTrackEnvironment('oval', 'circuit');
    seedShowcaseCars();
    initUI({
        onStartArcade: startArcadeSession,
        onPlayAgain: restartCurrentSession,
        onStartCareerEvent: startCareerEvent,
        onBuyGarageCar: handleBuyGarageCar,
        onEquipGarageCar: handleEquipGarageCar,
        onResetCareer: handleResetCareer,
        onReturnToMenu: returnToMenu,
    });
    setCareerState(careerState);
    wireSettings();
    window.addEventListener('resize', onResize);
    window.togglePause = togglePause;
    animate();
}

function wireSettings() {
    document.getElementById('setting-gfx').addEventListener('change', (e) => {
        renderer.shadowMap.enabled = e.target.value === 'high';
        scene.traverse((child) => { if (child.material) child.material.needsUpdate = true; });
    });
    document.getElementById('setting-ptcl').addEventListener('change', (e) => { enableParticles = e.target.checked; });
    document.getElementById('setting-vol').addEventListener('input', (e) => setMasterVolume(Number(e.target.value) / 100));
}

function buildTrackEnvironment(trackId, modeId) {
    if (currentTrack) {
        scene.remove(currentTrack.trackGroup);
        currentTrack.trackBodies.forEach((body) => world.removeBody(body));
        currentTrack = null;
    }
    if (powerUps?.destroy) powerUps.destroy();
    checkpointMarkers.forEach((mesh) => scene.remove(mesh));
    checkpointMarkers = [];

    currentTrack = createTrack(scene, world, trackId);
    const checkpoints = [];
    const checkpointCount = 24;
    const markerStride = 3;
    for (let i = 0; i < checkpointCount; i++) checkpoints.push(currentTrack.spline.getPointAt(i / checkpointCount));
    checkpoints.forEach((cp, index) => {
        if (index % markerStride !== 0) return;
        const mesh = new THREE.Mesh(new THREE.RingGeometry(3, 3.4, 32), new THREE.MeshBasicMaterial({ color: 0x00ddff, side: THREE.DoubleSide, transparent: true, opacity: 0.25 }));
        mesh.position.set(cp.x, cp.y + 0.1, cp.z);
        mesh.rotation.x = -Math.PI / 2;
        scene.add(mesh);
        checkpointMarkers.push(mesh);
    });

    powerUps = createPowerUps(scene, currentTrack.spline, (participantIndex, type) => {
        triggerPowerUpFeedback(participantIndex === 0 ? 0 : 1, type, type === 'boost' ? 'BOOST!' : 'SCRAMBLE!');
        if (raceState?.players[participantIndex]) {
            if (type === 'boost') {
                raceState.players[participantIndex].boostAmount = 100;
                registerBoostPickup(raceState, participantIndex);
            }
        }
        if (type === 'hazard') addCameraShake(0, 0.6);
    }, { modeId });
    initMinimap(currentTrack.spline);
    return checkpoints;
}

function clearVehicles() {
    vehicles.forEach((vehicle) => {
        vehicle.vehicle.removeFromWorld(world);
        scene.remove(vehicle.chassisMesh);
        vehicle.wheelMeshes.forEach((mesh) => scene.remove(mesh));
    });
    particleSystems.forEach((system) => system.destroy?.());
    vehicles = [];
    particleSystems.splice(0, particleSystems.length);
    boostActive.length = 0;
}

function seedShowcaseCars() {
    clearVehicles();
    spawnVehicleSet([
        { name: 'Player 1', carId: 'balanced', color: 0x2277ff, human: true },
        { name: 'Player 2', carId: 'speedster', color: 0xff3322, human: true },
    ]);
}

function spawnVehicleSet(roster) {
    clearVehicles();
    participants = roster.map((entry, index) => ({ ...entry, index }));
    aiDrivers = roster.map((entry, index) => entry.human ? null : createAIDriver(index - 1, entry.difficulty || 0.9));

    const startPos = currentTrack.startPosition;
    const startDir = currentTrack.startDirection;
    const yaw = Math.atan2(startDir.x, startDir.z);
    const right = new THREE.Vector3().crossVectors(startDir, new THREE.Vector3(0, 1, 0)).normalize();

    vehicles = roster.map((entry, index) => {
        const offset = (index - (roster.length - 1) / 2) * 3.4;
        const pos = new CANNON.Vec3(startPos.x + right.x * offset, startPos.y + 1, startPos.z + right.z * offset);
        const vehicle = createVehicle(world, scene, index, pos, yaw, entry.carId, { color: entry.color });
        vehicle.uiColor = entry.color;
        vehicle.name = entry.name;
        particleSystems.push(createParticleSystem(scene, entry.human ? 0x555555 : 0x999999));
        return vehicle;
    });

    vehicles.forEach((vehicleA, a) => {
        vehicleA.chassisBody.addEventListener('collide', (event) => {
            const b = vehicles.findIndex((item) => item.chassisBody === event.body);
            if (b <= a) return;
            const relVel = new CANNON.Vec3();
            vehicleA.chassisBody.velocity.vsub(vehicles[b].chassisBody.velocity, relVel);
            const speed = relVel.length();
            if (speed > 8) {
                addCameraShake(0, speed * 0.03);
                playImpact(speed * 0.06);
                registerCollisionImpact(raceState, a, b, speed);
            }
        });
    });
}

function addCameraShake(index, amount) { cameraShake[index] = Math.max(cameraShake[index] || 0, amount); }

function startArcadeSession(config) {
    currentSession = {
        kind: SESSION_KIND.ARCADE,
        modeId: config.modeId,
        event: null,
        title: `Arcade ${buildModeConfig(config.modeId).name}`,
        subtitle: buildModeConfig(config.modeId).subtitle,
        trackId: config.trackId,
        humanCount: 2,
    };
    const checkpoints = buildTrackEnvironment(config.trackId, config.modeId);
    spawnVehicleSet([
        { name: 'Player 1', carId: config.p1CarId, color: 0x2277ff, human: true },
        { name: 'Player 2', carId: config.p2CarId, color: 0xff3322, human: true },
    ]);
    raceState = createRaceState(checkpoints, buildModeConfig(config.modeId), vehicles.length);
    raceElapsed = 0;
    resultShown = false;
    document.getElementById('hud-p2').classList.remove('hidden');
    showRaceBanner({ modeId: config.modeId, title: currentSession.title, subtitle: currentSession.subtitle });
    primeAudio();
    runCountdown();
}

function startCareerEvent(eventId) {
    const event = getEventDefinition(eventId);
    if (!event) return;
    currentSession = {
        kind: SESSION_KIND.CAREER,
        modeId: event.modeId,
        event,
        title: event.name,
        subtitle: `${event.mode.name} · ${event.trackId.toUpperCase()}`,
        trackId: event.trackId,
        humanCount: 1,
    };
    const checkpoints = buildTrackEnvironment(event.trackId, event.modeId);
    const rivals = Array.from({ length: event.aiCount }, (_, index) => {
        const aiDriver = createAIDriver(index, 0.92 + index * 0.02);
        return { name: aiDriver.name, carId: pickAICar(event.allowedClasses, index), color: aiDriver.color, human: false, difficulty: aiDriver.difficulty };
    });
    spawnVehicleSet([{ name: 'You', carId: careerState.equippedCarId, color: 0x2277ff, human: true }, ...rivals]);
    aiDrivers = [null, ...rivals.map((_, index) => createAIDriver(index, 0.92 + index * 0.02))];
    raceState = createRaceState(checkpoints, event.mode, vehicles.length);
    raceElapsed = 0;
    resultShown = false;
    document.getElementById('hud-p2').classList.add('hidden');
    showRaceBanner({ modeId: event.modeId, title: event.name, subtitle: event.mode.subtitle });
    primeAudio();
    runCountdown();
}

function pickAICar(allowedClasses, index) {
    const pool = Object.values(CAR_PROFILES).filter((car) => allowedClasses.includes(car.class));
    return (pool[index % pool.length] || CAR_PROFILES.balanced).id;
}

function handleBuyGarageCar(carId) {
    const result = buyCar(careerState, carId);
    if (result.success) {
        careerState = result.state;
        playReward();
        setCareerState(careerState);
    }
}

function handleEquipGarageCar(carId) {
    const result = equipCar(careerState, carId);
    if (result.success) {
        careerState = result.state;
        setCareerState(careerState);
    }
}

function handleResetCareer() {
    careerState = resetCareerState();
    setCareerState(careerState);
}

function restartCurrentSession() {
    if (!currentSession) {
        startArcadeSession({ trackId: 'oval', modeId: 'circuit', p1CarId: 'balanced', p2CarId: 'speedster' });
        return;
    }
    if (currentSession.kind === SESSION_KIND.CAREER && currentSession.event) startCareerEvent(currentSession.event.id);
    else startArcadeSession({
        trackId: currentSession.trackId,
        modeId: currentSession.modeId,
        p1CarId: participants[0]?.carId || 'balanced',
        p2CarId: participants[1]?.carId || 'speedster',
    });
}

function returnToMenu() {
    currentSession = null;
    raceState = null;
    raceElapsed = 0;
    resultShown = false;
    buildTrackEnvironment('oval', 'circuit');
    seedShowcaseCars();
}

function togglePause() {
    const state = getState();
    if (state === GameState.RACING) setState(GameState.PAUSED);
    else if (state === GameState.PAUSED) setState(GameState.RACING);
}

function onResize() {
    renderer.setSize(window.innerWidth, window.innerHeight);
}

function animate() {
    requestAnimationFrame(animate);
    const delta = Math.min(clock.getDelta(), 0.05);
    const uiState = getState();

    if (uiState === GameState.RACING || uiState === GameState.COUNTDOWN) {
        stepPhysics(delta);
        vehicles.forEach((vehicle) => vehicle.update());
        if (vehicles.length > 1) {
            const midpoint = vehicles.reduce((sum, vehicle) => sum.add(vehicle.chassisMesh.position), new THREE.Vector3()).multiplyScalar(1 / vehicles.length);
            sun.position.set(midpoint.x + 50, midpoint.y + 80, midpoint.z + 30);
            sun.target.position.copy(midpoint);
        }
    }

    if (uiState === GameState.RACING && raceState) {
        raceElapsed += delta;
        document.getElementById('hud-p2').classList.toggle('hidden', currentSession?.kind === SESSION_KIND.CAREER);

        vehicles.forEach((vehicle, index) => {
            const playerState = raceState.players[index];
            let controls;
            if (participants[index]?.human) {
                controls = getPlayerControls(index);
            } else {
                controls = updateAIDriver(aiDrivers[index], vehicle, {
                    delta,
                    elapsed: raceElapsed,
                    raceState,
                    participantIndex: index,
                    track: currentTrack,
                    vehicles,
                });
            }

            if (controls.respawn) respawnVehicle(index);
            if (controls.boost && playerState.boostAmount > 0) playerState.boostAmount = Math.max(0, playerState.boostAmount - delta * 40);
            else { controls.boost = false; playerState.boostAmount = Math.min(100, (playerState.boostAmount || 0) + delta * 15); }
            boostActive[index] = !!controls.boost;
            applyControls(vehicle, controls);
        });

        updateRace(raceState, vehicles, raceElapsed);
        powerUps?.update(vehicles);

        if (enableParticles) vehicles.forEach((vehicle, index) => {
            const vel = vehicle.chassisBody.velocity;
            const speed = Math.sqrt(vel.x * vel.x + vel.z * vel.z);
            particleSystems[index]?.update(delta, vehicle.chassisBody.position, speed, !!boostActive[index]);
        });

        const humanLabel = currentSession?.kind === SESSION_KIND.CAREER
            ? currentSession.modeId === 'checkpoint_rush' ? `CP ${raceState.players[0].currentCheckpoint + 1}` : `P${raceState.players[0].position}`
            : undefined;

        updateHUD(0, { speed: raceState.players[0]?.speed, lap: raceState.players[0]?.lap, totalLaps: raceState.totalLaps, elapsed: raceElapsed, boost: raceState.players[0]?.boostAmount, wrongWay: raceState.players[0]?.wrongWay, modeLabel: humanLabel });
        if (participants[1]?.human) updateHUD(1, { speed: raceState.players[1]?.speed, lap: raceState.players[1]?.lap, totalLaps: raceState.totalLaps, elapsed: raceElapsed, boost: raceState.players[1]?.boostAmount, wrongWay: raceState.players[1]?.wrongWay, modeLabel: currentSession?.modeId === 'checkpoint_rush' ? `CP ${raceState.players[1].currentCheckpoint + 1}` : `P${raceState.players[1].position}` });

        updateStandings(participants, raceState, currentSession?.humanCount || 1);
        updateMinimap(vehicles);
        updateAudio({ raceActive: true, speed: raceState.players[0]?.speed || 0, boost: !!boostActive[0] });

        if (raceState.finished && !resultShown) {
            resultShown = true;
            playFinish();
            handleRaceFinish();
        }
    } else {
        updateAudio({ raceActive: false, speed: 0, boost: false });
    }

    render(uiState, delta);
}

function respawnVehicle(index) {
    const playerState = raceState.players[index];
    const cpCount = raceState.checkpoints.length;
    const cpIndex = (playerState.currentCheckpoint - 1 + cpCount) % cpCount;
    const cp = raceState.checkpoints[cpIndex];
    const next = raceState.checkpoints[playerState.currentCheckpoint % cpCount];
    const yaw = Math.atan2(next.x - cp.x, next.z - cp.z);
    const body = vehicles[index].chassisBody;
    body.position.set(cp.x, cp.y + 2, cp.z);
    body.quaternion.setFromEuler(0, yaw, 0);
    body.velocity.set(0, 0, 0);
    body.angularVelocity.set(0, 0, 0);
}

function handleRaceFinish() {
    const positions = raceState.positions.map((participantIndex) => {
        const ps = raceState.players[participantIndex];
        return {
            participantIndex,
            name: participants[participantIndex].name,
            value: currentSession.modeId === 'battle_race' ? `${ps.battleScore} pt` : formatResultTime(ps.raceTime),
        };
    });

    if (currentSession.kind === SESSION_KIND.CAREER) {
        const summary = applyCareerEventResult(careerState, currentSession.event.id, {
            finishPosition: raceState.players[0].finishPosition || raceState.players[0].position,
            raceTime: raceState.players[0].raceTime,
        });
        careerState = summary.state;
        setCareerState(careerState);
        playReward();
        showPostRace({
            title: `${participants[raceState.positions[0]].name} wins ${currentSession.event.name}`,
            winnerName: participants[raceState.positions[0]].name,
            participants: positions,
            summary: {
                lines: [
                    { label: 'Finish', value: `P${summary.summary.finishPosition}` },
                    { label: 'Credits Earned', value: `${summary.summary.creditsEarned} CR` },
                    { label: 'Series Points', value: `${summary.summary.seriesPoints}` },
                ],
                chips: [
                    ...summary.summary.medals.map((medal) => ({ label: medal.toUpperCase(), tone: medal === 'gold' ? 'gold' : medal === 'silver' ? 'blue' : 'green' })),
                    ...summary.summary.newUnlocks.map((unlock) => ({ label: `UNLOCKED ${unlock.label.toUpperCase()}`, tone: 'gold' })),
                ],
            },
        });
    } else {
        showPostRace({
            title: `${participants[raceState.positions[0]].name} wins ${buildModeConfig(currentSession.modeId).name}`,
            winnerName: participants[raceState.positions[0]].name,
            participants: positions,
            summary: {
                lines: [
                    { label: 'Track', value: currentSession.trackId.toUpperCase() },
                    { label: 'Mode', value: buildModeConfig(currentSession.modeId).name },
                ],
                chips: [{ label: 'ARCADE', tone: 'blue' }],
            },
        });
    }
}

function formatResultTime(value) {
    const seconds = Number.isFinite(value) ? value : raceElapsed;
    const m = Math.floor(seconds / 60);
    const s = (seconds % 60).toFixed(2);
    return `${m}:${s.padStart(5, '0')}`;
}

function render(uiState, delta) {
    const w = window.innerWidth;
    const h = window.innerHeight;
    if (uiState === GameState.MENU || uiState === GameState.SETTINGS || !currentSession) {
        const orbitRadius = 140;
        const orbitTime = Date.now() * 0.00005;
        cameras[0].aspect = w / h;
        cameras[0].updateProjectionMatrix();
        cameras[0].position.set(Math.cos(orbitTime) * orbitRadius, 70, Math.sin(orbitTime) * orbitRadius);
        cameras[0].lookAt(0, 0, 0);
        renderer.setViewport(0, 0, w, h);
        renderer.setScissorTest(false);
        renderer.clear();
        renderer.render(scene, cameras[0]);
        return;
    }

    renderer.clear();
    if (currentSession.kind === SESSION_KIND.CAREER) {
        renderer.setViewport(0, 0, w, h);
        renderer.setScissorTest(false);
        updateCamera(cameras[0], vehicles[0].chassisMesh, delta, 0);
        renderer.render(scene, cameras[0]);
        return;
    }

    const halfW = Math.floor(w / 2);
    renderer.setScissorTest(true);
    renderer.setViewport(0, 0, halfW, h);
    renderer.setScissor(0, 0, halfW, h);
    updateCamera(cameras[0], vehicles[0].chassisMesh, delta, 0);
    cameras[0].aspect = halfW / h;
    cameras[0].updateProjectionMatrix();
    renderer.render(scene, cameras[0]);

    renderer.setViewport(halfW, 0, w - halfW, h);
    renderer.setScissor(halfW, 0, w - halfW, h);
    updateCamera(cameras[1], vehicles[1].chassisMesh, delta, 1);
    cameras[1].aspect = (w - halfW) / h;
    cameras[1].updateProjectionMatrix();
    renderer.render(scene, cameras[1]);
    renderer.setScissorTest(false);
}

function updateCamera(cam, chassisMesh, delta, index) {
    const offset = new THREE.Vector3(0, 6, -14).applyQuaternion(chassisMesh.quaternion);
    const target = new THREE.Vector3().copy(chassisMesh.position).add(offset);
    if (cameraShake[index] > 0) {
        target.x += (Math.random() - 0.5) * cameraShake[index];
        target.y += (Math.random() - 0.5) * cameraShake[index];
        target.z += (Math.random() - 0.5) * cameraShake[index];
        cameraShake[index] = Math.max(0, cameraShake[index] - delta * 3);
    }
    cam.position.lerp(target, 1 - Math.exp(-5 * delta));
    cam.lookAt(chassisMesh.position.x, chassisMesh.position.y + 2, chassisMesh.position.z);
}

boot();

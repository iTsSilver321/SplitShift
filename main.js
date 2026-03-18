// —— main.js ——————————————————————————————————————————————
// SplitShift — Full Game Integration (Phases 1–7)
// ———————————————————————————————————————————————————————————

import * as THREE  from 'three';
import * as CANNON from 'cannon-es';

import { world, groundBody, stepPhysics }             from './physics.js';
import { getPlayerControls }                           from './input.js';
import { createVehicle, applyControls }                from './vehicle.js';
import { createTrack, getCheckpointPositions }         from './track.js';
import { createRaceState, updateRace, LAPS_TO_WIN }    from './race.js';
import { initUI, runCountdown, updateHUD,
         showPostRace, getState, setState, GameState, 
         initMinimap, updateMinimap, triggerPowerUpFeedback }  from './ui.js';
import { createPowerUps }                              from './powerups.js';
import { createParticleSystem }                        from './particles.js';

// —— Settings State —————————————————————————————————————————
let enableParticles = true;

// —— Renderer ——————————————————————————————————————————————
const canvas   = document.getElementById('game-canvas');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type    = THREE.PCFSoftShadowMap;
renderer.autoClear         = false;           // we clear manually for split-screen

// —— Scene ——————————————————————————————————————————————————
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x87ceeb);
scene.fog        = new THREE.Fog(0x87ceeb, 80, 350);

// —— Lighting —————————————————————————————————————————————
scene.add(new THREE.AmbientLight(0xffffff, 0.45));

const sun = new THREE.DirectionalLight(0xffffff, 1.1);
sun.position.set(50, 80, 30);
sun.castShadow             = true;
sun.shadow.mapSize.width   = 2048;
sun.shadow.mapSize.height  = 2048;
sun.shadow.camera.near     = 0.5;
sun.shadow.camera.far      = 250;
sun.shadow.camera.left     = -100;
sun.shadow.camera.right    =  100;
sun.shadow.camera.top      =  100;
sun.shadow.camera.bottom   = -100;
scene.add(sun);
scene.add(sun.target); // Essential for dynamic tracking
window.mainDirLight = sun;

// Optional hemisphere light for richer fill
scene.add(new THREE.HemisphereLight(0x88ccff, 0x445511, 0.3));

// —— Track & Environment state ———————————————————————————
let currentTrackParams = null;
let checkpointPositions = [];
let checkpointMarkers = [];
let powerUps = null;

// Add a large aesthetic ground plane below the track
const floorGeo = new THREE.PlaneGeometry(800, 800);
const floorMat = new THREE.MeshStandardMaterial({ color: 0x3a7d23, roughness: 0.95 });
const floor    = new THREE.Mesh(floorGeo, floorMat);
floor.rotation.x    = -Math.PI / 2;
floor.position.y    = -0.5;
floor.receiveShadow = true;
scene.add(floor);

function buildTrackEnvironment(trackId) {
    if (currentTrackParams) {
        scene.remove(currentTrackParams.trackGroup);
        for (const body of currentTrackParams.trackBodies) {
            world.removeBody(body);
        }
    }
    if (powerUps && powerUps.destroy) {
        powerUps.destroy();
    }
    for (const m of checkpointMarkers) {
        scene.remove(m);
    }
    checkpointMarkers = [];

    currentTrackParams = createTrack(scene, world, trackId);
    
    // Checkpoints
    checkpointPositions = getCheckpointPositions(currentTrackParams.spline, 8);
    for (const cp of checkpointPositions) {
        const geo = new THREE.RingGeometry(3, 3.4, 32);
        const mat = new THREE.MeshBasicMaterial({
            color: 0x00ddff, side: THREE.DoubleSide, transparent: true, opacity: 0.25,
        });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.set(cp.x, cp.y + 0.1, cp.z);
        mesh.rotation.x = -Math.PI / 2;
        scene.add(mesh);
        checkpointMarkers.push(mesh);
    }

    // Power Ups
    powerUps = createPowerUps(scene, currentTrackParams.spline, (p, type) => {
        triggerPowerUpFeedback(p, type);
        if (type === 'boost') {
            if (raceState && raceState.players[p]) {
                raceState.players[p].boostAmount = 100;
            }
            addCameraShake(p, 1.0);
        }
    });

    // Initialise Minimap
    initMinimap(currentTrackParams.spline);
}

// —— Vehicles —————————————————————————————————————————————
let vehicles = [];

function spawnVehicles(p1CarId = 'balanced', p2CarId = 'balanced') {
    // Remove previous vehicles from world/scene if any (for restart)
    for (const v of vehicles) {
        v.vehicle.removeFromWorld(world);
        scene.remove(v.chassisMesh);
        for (const w of v.wheelMeshes) scene.remove(w);
    }

    if (!currentTrackParams) return;

    const startPosition = currentTrackParams.startPosition;
    const startDirection = currentTrackParams.startDirection;

    function getSpawnPos(offset) {
        const right = new THREE.Vector3().crossVectors(startDirection, new THREE.Vector3(0, 1, 0)).normalize();
        return new CANNON.Vec3(
            startPosition.x + right.x * offset,
            startPosition.y + 1,
            startPosition.z + right.z * offset,
        );
    }
    
    const yaw = Math.atan2(startDirection.x, startDirection.z);
    
    const v1 = createVehicle(world, scene, 0, getSpawnPos(-3.0), yaw, p1CarId);
    const v2 = createVehicle(world, scene, 1, getSpawnPos( 3.0), yaw, p2CarId);
    vehicles = [v1, v2];

    // Impact Physics
    v1.chassisBody.addEventListener("collide", (e) => {
        if (e.body === v2.chassisBody) {
            const relVel = new CANNON.Vec3();
            v1.chassisBody.velocity.vsub(v2.chassisBody.velocity, relVel);
            const speed = relVel.length();
            if (speed > 10) {
                addCameraShake(0, speed * 0.05);
                addCameraShake(1, speed * 0.05);
                triggerPowerUpFeedback(0, 'hazard'); // "OUCH!" text
                triggerPowerUpFeedback(1, 'hazard');
            }
        }
    });
}

// Initial background build
buildTrackEnvironment('oval');
spawnVehicles();

// —— Cameras (one per player) —————————————————————————————
const cameras = [
    new THREE.PerspectiveCamera(60, 1, 0.1, 600),
    new THREE.PerspectiveCamera(60, 1, 0.1, 600),
];

const cameraShake = [0, 0];
function addCameraShake(playerIndex, intensity) {
    cameraShake[playerIndex] = Math.max(cameraShake[playerIndex], intensity);
}

// Camera follow settings
const CAM_OFFSET  = new THREE.Vector3(0, 6, -14);   // behind & above
const CAM_LOOK_UP = new THREE.Vector3(0, 2, 0);     // look-at offset above car
const CAM_LERP    = 5;                               // smoothing speed

function updateCamera(cam, chassisMesh, delta, pIndex) {
    // Get vehicle forward direction
    const quat = new THREE.Quaternion(
        chassisMesh.quaternion.x,
        chassisMesh.quaternion.y,
        chassisMesh.quaternion.z,
        chassisMesh.quaternion.w,
    );
    const offset = CAM_OFFSET.clone().applyQuaternion(quat);
    const target = new THREE.Vector3(
        chassisMesh.position.x + offset.x,
        chassisMesh.position.y + offset.y,
        chassisMesh.position.z + offset.z,
    );

    let shakeOffset = new THREE.Vector3(0,0,0);
    if (cameraShake[pIndex] > 0) {
        shakeOffset.x = (Math.random() - 0.5) * cameraShake[pIndex];
        shakeOffset.y = (Math.random() - 0.5) * cameraShake[pIndex];
        shakeOffset.z = (Math.random() - 0.5) * cameraShake[pIndex];
        cameraShake[pIndex] -= delta * 3; // decay
        if (cameraShake[pIndex] < 0) cameraShake[pIndex] = 0;
    }
    
    target.add(shakeOffset);

    cam.position.lerp(target, 1 - Math.exp(-CAM_LERP * delta));

    const lookAt = new THREE.Vector3(
        chassisMesh.position.x + CAM_LOOK_UP.x,
        chassisMesh.position.y + CAM_LOOK_UP.y,
        chassisMesh.position.z + CAM_LOOK_UP.z,
    );
    cam.lookAt(lookAt);
}

// —— Particles (one system per vehicle) ———————————————————
const particleSystems = [
    createParticleSystem(scene, 0x555555),
    createParticleSystem(scene, 0x555555),
];

// —— Race State ———————————————————————————————————————————
let raceState = createRaceState(checkpointPositions, LAPS_TO_WIN);
let raceElapsed = 0;

// —— UI / Settings Init ————————————————————————————————————
function startRace() {
    const trackId = document.getElementById('select-track').value;
    const p1CarId = document.getElementById('select-p1-car').value;
    const p2CarId = document.getElementById('select-p2-car').value;

    buildTrackEnvironment(trackId);
    spawnVehicles(p1CarId, p2CarId);

    raceState   = createRaceState(checkpointPositions, LAPS_TO_WIN);
    raceElapsed = 0;
    runCountdown();
}

function playAgain() {
    startRace();
}

initUI(startRace, playAgain);

// Hook up settings menu
document.getElementById('setting-gfx').addEventListener('change', (e) => {
    const isHigh = e.target.value === 'high';
    renderer.shadowMap.enabled = isHigh;
    scene.traverse((child) => {
        if (child.material) {
            child.material.needsUpdate = true;
        }
    });
});

document.getElementById('setting-ptcl').addEventListener('change', (e) => {
    enableParticles = e.target.checked;
});

// —— Resize ————————————————————————————————————————————————
function onResize() {
    renderer.setSize(window.innerWidth, window.innerHeight);
}
window.addEventListener('resize', onResize);

// —— Clock & Main Loop —————————————————————————————————————
const clock = new THREE.Clock();

function animate() {
    requestAnimationFrame(animate);

    const delta = Math.min(clock.getDelta(), 0.05);   // clamp huge spikes
    const state = getState();

    // —— Physics & gameplay (only during countdown/racing) ——
    if (state === GameState.RACING || state === GameState.COUNTDOWN) {
        stepPhysics(delta);

        // Update vehicle meshes (always, even during countdown, so cars sit on track)
        for (const v of vehicles) v.update();
        
        // Dynamically track shadows based on cars' midpoint
        if (window.mainDirLight && vehicles.length === 2 && vehicles[0] && vehicles[1]) {
            const midPt = new THREE.Vector3().addVectors(vehicles[0].chassisMesh.position, vehicles[1].chassisMesh.position).multiplyScalar(0.5);
            window.mainDirLight.position.set(midPt.x + 50, midPt.y + 80, midPt.z + 30);
            window.mainDirLight.target.position.copy(midPt);
        }
    }

    // —— Input → vehicle forces (only while racing) —————————
    if (state === GameState.RACING) {
        raceElapsed += delta;

        for (let p = 0; p < 2; p++) {
            const ctl = getPlayerControls(p);
            const ps = raceState.players[p];
            
            // Respawn mechanic
            if (ctl.respawn) {
                // Determine last checkpoint
                const totalCps = raceState.checkpoints.length;
                const cpIdx = (ps.currentCheckpoint - 1 + totalCps) % totalCps;
                const cp = raceState.checkpoints[cpIdx];
                const nextCp = raceState.checkpoints[ps.currentCheckpoint % totalCps];
                
                const dx = nextCp.x - cp.x;
                const dz = nextCp.z - cp.z;
                const yaw = Math.atan2(dx, dz);
                
                const body = vehicles[p].chassisBody;
                body.position.set(cp.x, cp.y + 2, cp.z);
                body.quaternion.setFromEuler(0, yaw, 0);
                body.velocity.set(0,0,0);
                body.angularVelocity.set(0,0,0);
                
                ps.speed = 0;
                // Add a small delay/cooldown by just setting controls to null effectively if we had a state, but resetting velocity makes them stop anyway.
            }
            
            // Boost management
            if (ctl.boost && ps.boostAmount > 0) {
                ps.boostAmount = Math.max(0, ps.boostAmount - delta * 40); // Costs 2.5s of full boost
            } else {
                ctl.boost = false; // Force boost off if out of energy
                ps.boostAmount = Math.min(100, (ps.boostAmount || 0) + delta * 15); // Recharges fully in ~6.6s
            }
            
            applyControls(vehicles[p], ctl);
        }

        // Race checkpoint / lap logic
        updateRace(raceState, vehicles, raceElapsed);

        // Power-ups
        powerUps.update(vehicles);

        // Particles
        if (enableParticles) {
            for (let p = 0; p < 2; p++) {
                const ctl  = getPlayerControls(p);
                const body = vehicles[p].chassisBody;
                const vel  = body.velocity;
                const speed = Math.sqrt(vel.x * vel.x + vel.z * vel.z);
                particleSystems[p].update(delta, body.position, speed, ctl.boost);
            }
        }

        // HUD
        for (let p = 0; p < 2; p++) {
            const ps = raceState.players[p];
            updateHUD(p, {
                speed:    ps.speed,
                lap:      ps.lap,
                totalLaps: raceState.totalLaps,
                elapsed:  raceElapsed,
                boost:    ps.boostAmount,
                wrongWay: ps.wrongWay,
            });
        }

        updateMinimap(vehicles);

        // Win check
        if (raceState.finished) {
            showPostRace(raceState.winner, raceState.players);
        }
    }

    // —— Render split-screen ——————————————————————————————
    const w = window.innerWidth;
    const h = window.innerHeight;

    if (state === GameState.MENU || state === GameState.SETTINGS) {
        // Live 3D Background loop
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
    } else {
        const halfW = Math.floor(w / 2);

        renderer.clear();
        renderer.setScissorTest(true);

        // Left half — Player 1
        renderer.setViewport(0, 0, halfW, h);
        renderer.setScissor(0, 0, halfW, h);
        cameras[0].aspect = halfW / h;
        cameras[0].updateProjectionMatrix();
        if (vehicles[0]) updateCamera(cameras[0], vehicles[0].chassisMesh, delta, 0);
        renderer.render(scene, cameras[0]);

        // Right half — Player 2
        renderer.setViewport(halfW, 0, w - halfW, h);
        renderer.setScissor(halfW, 0, w - halfW, h);
        cameras[1].aspect = (w - halfW) / h;
        cameras[1].updateProjectionMatrix();
        if (vehicles[1]) updateCamera(cameras[1], vehicles[1].chassisMesh, delta, 1);
        renderer.render(scene, cameras[1]);

        renderer.setScissorTest(false);
    }
}

// —— App flow bridging —————————————————————————————————————
window.togglePause = function() {
    const state = getState();
    if (state === GameState.RACING) {
        setState(GameState.PAUSED);
    } else if (state === GameState.PAUSED) {
        setState(GameState.RACING);
    }
};

window.onReturnToMenu = function() {
    if (currentTrackParams) {
        scene.remove(currentTrackParams.trackGroup);
        for (const body of currentTrackParams.trackBodies) {
            world.removeBody(body);
        }
        currentTrackParams = null;
    }
    for (const v of vehicles) {
        v.vehicle.removeFromWorld(world);
        scene.remove(v.chassisMesh);
        for (const w of v.wheelMeshes) scene.remove(w);
    }
    vehicles = [];
    if (powerUps && powerUps.destroy) powerUps.destroy();
    for (const m of checkpointMarkers) scene.remove(m);
    checkpointMarkers = [];
    document.getElementById('hud-p1').classList.add('hidden');
    document.getElementById('hud-p2').classList.add('hidden');
    document.getElementById('minimap-container').classList.add('hidden');
    
    // Re-build a default track for the background
    buildTrackEnvironment('oval');
};

animate();

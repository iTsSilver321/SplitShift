// —— vehicle.js ———————————————————————————————————————————
// Phase 3 — RaycastVehicle
// Creates a drivable vehicle with chassis + 4 wheels.
// ———————————————————————————————————————————————————————————

import * as THREE from 'three';
import * as CANNON from 'cannon-es';

// —— Car Profiles ——————————————————————————————————————————
const CAR_PROFILES = {
    starter: {
        id: 'starter',
        name: 'Street Scout',
        title: 'Street Scout',
        type: 'sports',
        class: 'D',
        tier: 1,
        price: 0,
        careerAvailability: 'rookie',
        showroomArt: 'pulse',
        badge: 'D1',
        signatureTrait: 'Forgiving grip and low running cost',
        shortDescription: 'Starter coupe built for the first league climb.',
        mass: 168,
        maxForce: 760,
        boostMultiplier: 1.18,
        suspensionStiffness: 24,
        width: 1.58, height: 0.56, length: 3.2,
        cabinScale: [0.68, 0.66, 0.42], cabinPos: [0, 0.5, -0.15],
    },
    balanced: {
        id: 'balanced',
        name: 'Apex GT',
        title: 'Apex GT',
        type: 'sports',
        class: 'C',
        tier: 2,
        price: 1200,
        careerAvailability: 'rookie',
        showroomArt: 'precision',
        badge: 'C2',
        signatureTrait: 'All-rounder with premium boost recovery',
        shortDescription: 'The benchmark car for smooth, confident laps.',
        mass: 150,
        maxForce: 1000,
        boostMultiplier: 1.4,
        suspensionStiffness: 30,
        width: 1.6, height: 0.5, length: 3.4,
        cabinScale: [0.7, 0.6, 0.4], cabinPos: [0, 0.5, -0.2],
    },
    drifter: {
        id: 'drifter',
        name: 'Slidewire R',
        title: 'Slidewire R',
        type: 'sports',
        class: 'B',
        tier: 3,
        price: 2100,
        careerAvailability: 'club',
        showroomArt: 'drift',
        badge: 'B3',
        signatureTrait: 'Loose rear end and long boost window',
        shortDescription: 'Tail-happy coupe made for stylish angle and recovery.',
        mass: 142,
        maxForce: 1080,
        boostMultiplier: 1.52,
        suspensionStiffness: 34,
        width: 1.62, height: 0.48, length: 3.5,
        cabinScale: [0.66, 0.58, 0.38], cabinPos: [0, 0.48, -0.12],
    },
    heavyweight: {
        id: 'heavyweight',
        name: 'Titan Hauler',
        title: 'Titan Hauler',
        type: 'truck',
        class: 'B',
        tier: 3,
        price: 2600,
        careerAvailability: 'club',
        showroomArt: 'impact',
        badge: 'B3',
        signatureTrait: 'Crushes contact and stays planted',
        shortDescription: 'A heavy race truck with brutal launch and stability.',
        mass: 250,
        maxForce: 1600,
        boostMultiplier: 1.25,
        suspensionStiffness: 22,
        width: 1.8, height: 1.0, length: 4.0,
        cabinScale: [0.9, 0.6, 0.3], cabinPos: [0, 0.6, 0.6],
    },
    speedster: {
        id: 'speedster',
        name: 'Tempest F1',
        title: 'Tempest F1',
        type: 'f1',
        class: 'A',
        tier: 4,
        price: 4200,
        careerAvailability: 'pro',
        showroomArt: 'velocity',
        badge: 'A4',
        signatureTrait: 'Max pace on clean straights, punishing in traffic',
        shortDescription: 'Open-wheel missile built for fearless commitment.',
        mass: 120,
        maxForce: 1250,
        boostMultiplier: 1.6,
        suspensionStiffness: 45,
        width: 1.6, height: 0.35, length: 4.0,
        cabinScale: [0.4, 0.5, 0.25], cabinPos: [0, 0.4, -0.2],
    },
    interceptor: {
        id: 'interceptor',
        name: 'Interceptor XR',
        title: 'Interceptor XR',
        type: 'sports',
        class: 'A',
        tier: 4,
        price: 4700,
        careerAvailability: 'elite',
        showroomArt: 'pursuit',
        badge: 'A4',
        signatureTrait: 'Late-braking specialist with sharp front bite',
        shortDescription: 'Purpose-built grand tourer with pro-level precision.',
        mass: 136,
        maxForce: 1180,
        boostMultiplier: 1.58,
        suspensionStiffness: 40,
        width: 1.64, height: 0.46, length: 3.8,
        cabinScale: [0.65, 0.55, 0.35], cabinPos: [0, 0.45, -0.25],
    },
    prototype: {
        id: 'prototype',
        name: 'Nova Prototype',
        title: 'Nova Prototype',
        type: 'f1',
        class: 'S',
        tier: 5,
        price: 6500,
        careerAvailability: 'finals',
        showroomArt: 'halo',
        badge: 'S5',
        signatureTrait: 'Top-tier aero, razor response, championship speed',
        shortDescription: 'Final-tier prototype reserved for the biggest nights.',
        mass: 112,
        maxForce: 1380,
        boostMultiplier: 1.72,
        suspensionStiffness: 52,
        width: 1.62, height: 0.32, length: 4.15,
        cabinScale: [0.38, 0.45, 0.24], cabinPos: [0, 0.38, -0.18],
    },
};

const WHEEL_RADIUS = 0.4;
const WHEEL_WIDTH = 0.3;

const SUSPENSION_REST = 0.35;
const DAMPING_COMPRESSION = 4.4;
const DAMPING_RELAXATION = 2.3;
const FRICTION_SLIP = 1.5;
const ROLL_INFLUENCE = 0.1;

const MAX_STEER_ANGLE = 0.5;          // radians
const MAX_BRAKE_FORCE = 45;

// —— Vehicle colours (so P1 and P2 look different) —————————
const PLAYER_COLORS = [0x2277ff, 0xff3322]; // blue, red

/**
 * Creates a fully configured RaycastVehicle + matching Three.js meshes.
 *
 * @param {CANNON.World}  world
 * @param {THREE.Scene}   scene
 * @param {number}        playerIndex  0 or 1 (controls colour)
 * @param {CANNON.Vec3}   startPos     spawn position
 * @param {string}        carId
 * @param {{ color?: number }} options
 * @returns {{ vehicle, chassisBody, chassisMesh, wheelMeshes, update, profile }}
 */
function createVehicle(world, scene, playerIndex, startPos, startYaw = 0, carId = 'balanced', options = {}) {
    const color = options.color ?? PLAYER_COLORS[playerIndex] ?? 0xffffff;
    const profile = CAR_PROFILES[carId] || CAR_PROFILES['balanced'];
    const COM_OFFSET_Y = 0.4;

    // —— Chassis physics —————————————————————————————————————
    const chassisShape = new CANNON.Box(
        new CANNON.Vec3(profile.width / 2, profile.height / 2, profile.length / 2),
    );
    const chassisBody = new CANNON.Body({ mass: profile.mass });
    chassisBody.addShape(chassisShape, new CANNON.Vec3(0, COM_OFFSET_Y, 0));
    chassisBody.position.copy(startPos);
    chassisBody.quaternion.setFromEuler(0, startYaw, 0);
    
    // Stabilizers to prevent flipping
    chassisBody.angularDamping = 0.6;
    chassisBody.linearDamping = 0.05;

    // —— RaycastVehicle ——————————————————————————————————————
    const vehicle = new CANNON.RaycastVehicle({
        chassisBody,
        indexRightAxis: 0,  // x
        indexUpAxis: 1,  // y
        indexForwardAxis: 2,  // z
    });

    // Wheel connection options (shared, positions differ)
    const wheelOpts = {
        radius: WHEEL_RADIUS,
        directionLocal: new CANNON.Vec3(0, -1, 0),
        axleLocal: new CANNON.Vec3(-1, 0, 0),
        suspensionStiffness: profile.suspensionStiffness,
        suspensionRestLength: SUSPENSION_REST,
        dampingCompression: DAMPING_COMPRESSION,
        dampingRelaxation: DAMPING_RELAXATION,
        frictionSlip: 3.0,
        rollInfluence: 0.01,
        maxSuspensionForce: 100000,
        maxSuspensionTravel: 0.3,
        customSlidingRotationalSpeed: -300,
        useCustomSlidingRotationalSpeed: true,
    };

    const halfW = profile.width / 2 + 0.15;
    const halfL = profile.length / 2 - 0.3;
    const connY = -0.1 + COM_OFFSET_Y;

    // Front-left, Front-right, Rear-left, Rear-right
    const positions = [
        new CANNON.Vec3(-halfW, connY, halfL),
        new CANNON.Vec3(halfW, connY, halfL),
        new CANNON.Vec3(-halfW, connY, -halfL),
        new CANNON.Vec3(halfW, connY, -halfL),
    ];

    for (const pos of positions) {
        vehicle.addWheel({ ...wheelOpts, chassisConnectionPointLocal: pos });
    }

    vehicle.addToWorld(world);

    // —— Three.js meshes —————————————————————————————————————
    const chassisMesh = new THREE.Group();
    scene.add(chassisMesh);

    // Build vehicle specific mesh
    if (profile.type === 'f1') {
        buildF1Mesh(chassisMesh, color, profile);
    } else if (profile.type === 'sports') {
        buildSportsMesh(chassisMesh, color, profile);
    } else if (profile.type === 'truck') {
        buildTruckMesh(chassisMesh, color, profile);
    } else {
        // Fallback
        const cGeo = new THREE.BoxGeometry(profile.width, profile.height, profile.length);
        const cMat = new THREE.MeshStandardMaterial({ color, flatShading: true });
        const cP = new THREE.Mesh(cGeo, cMat);
        cP.castShadow = true;
        chassisMesh.add(cP);
    }

    // Wheels
    const wheelGeo = new THREE.CylinderGeometry(WHEEL_RADIUS, WHEEL_RADIUS, WHEEL_WIDTH, 16);
    wheelGeo.rotateZ(Math.PI / 2);  // align axis
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x111111, flatShading: true, roughness: 0.9 });

    // Hubcap
    const hubcapGeo = new THREE.CylinderGeometry(WHEEL_RADIUS * 0.6, WHEEL_RADIUS * 0.6, WHEEL_WIDTH + 0.02, 8);
    hubcapGeo.rotateZ(Math.PI / 2);
    const hubcapMat = new THREE.MeshStandardMaterial({ color: 0x999999, metalness: 0.8, flatShading: true });

    const wheelMeshes = vehicle.wheelInfos.map(() => {
        const group = new THREE.Group();
        const tire = new THREE.Mesh(wheelGeo, wheelMat);
        tire.castShadow = true;
        const hubcap = new THREE.Mesh(hubcapGeo, hubcapMat);
        group.add(tire);
        group.add(hubcap);
        scene.add(group);
        return group;
    });

    // —— Sync function (call every frame) ————————————————————
    function update() {
        // Chassis (use interpolated for smooth rendering)
        chassisMesh.position.copy(chassisBody.interpolatedPosition || chassisBody.position);
        chassisMesh.quaternion.copy(chassisBody.interpolatedQuaternion || chassisBody.quaternion);
        // Align visual mesh with physics shape offset
        chassisMesh.translateY(COM_OFFSET_Y);

        // Wheels
        for (let i = 0; i < vehicle.wheelInfos.length; i++) {
            vehicle.updateWheelTransform(i);
            const t = vehicle.wheelInfos[i].worldTransform;
            wheelMeshes[i].position.copy(t.position);
            wheelMeshes[i].quaternion.copy(t.quaternion);
        }
    }

    return { vehicle, chassisBody, chassisMesh, wheelMeshes, update, profile };
}

// —— Detailed Builders —————————————————————————————————————

function buildF1Mesh(group, color, profile) {
    const matBody = new THREE.MeshStandardMaterial({ color, flatShading: true, metalness: 0.2, roughness: 0.5 });
    const matBlack = new THREE.MeshStandardMaterial({ color: 0x111111, flatShading: true });
    const matWhite = new THREE.MeshStandardMaterial({ color: 0xdddddd, flatShading: true });

    // Main fuselage (nose to tail)
    const bodyGeo = new THREE.BoxGeometry(0.5, 0.3, profile.length);
    const bodyM = new THREE.Mesh(bodyGeo, matBody);
    bodyM.position.y = 0.15;
    bodyM.castShadow = true;
    group.add(bodyM);

    // Side pods
    const podGeo = new THREE.BoxGeometry(1.4, 0.25, 1.4);
    const podM = new THREE.Mesh(podGeo, matBody);
    podM.position.set(0, 0.125, -0.2);
    podM.castShadow = true;
    group.add(podM);

    // Front Wing
    const fWingGeo = new THREE.BoxGeometry(1.5, 0.05, 0.4);
    const fWingM = new THREE.Mesh(fWingGeo, matBlack);
    fWingM.position.set(0, 0.05, profile.length / 2 - 0.2);
    fWingM.castShadow = true;
    group.add(fWingM);

    // Rear Wing
    const rWingGeo = new THREE.BoxGeometry(1.4, 0.05, 0.4);
    const rWingM = new THREE.Mesh(rWingGeo, matBody);
    rWingM.position.set(0, 0.6, -profile.length / 2 + 0.2);
    rWingM.rotateX(-0.1);
    rWingM.castShadow = true;
    group.add(rWingM);

    // Rear Wing struts
    const strutGeo = new THREE.BoxGeometry(0.05, 0.4, 0.2);
    const strutL = new THREE.Mesh(strutGeo, matBlack);
    strutL.position.set(-0.3, 0.35, -profile.length / 2 + 0.2);
    group.add(strutL);
    const strutR = new THREE.Mesh(strutGeo, matBlack);
    strutR.position.set(0.3, 0.35, -profile.length / 2 + 0.2);
    group.add(strutR);

    // Driver / Cockpit opening
    const holeGeo = new THREE.BoxGeometry(0.4, 0.05, 0.6);
    const holeM = new THREE.Mesh(holeGeo, matBlack);
    holeM.position.set(0, 0.31, 0);
    group.add(holeM);

    // Driver Helmet
    const helmGeo = new THREE.SphereGeometry(0.15, 8, 8);
    const helmM = new THREE.Mesh(helmGeo, matWhite);
    helmM.position.set(0, 0.4, 0.1);
    group.add(helmM);

    // Halo
    const haloGeo = new THREE.TorusGeometry(0.2, 0.03, 8, 16, Math.PI);
    const haloM = new THREE.Mesh(haloGeo, matBlack);
    haloM.position.set(0, 0.45, 0.1);
    haloM.rotateX(Math.PI / 2);
    haloM.rotateZ(Math.PI / 2);
    group.add(haloM);
    const haloPillar = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.2), matBlack);
    haloPillar.position.set(0, 0.35, 0.3);
    group.add(haloPillar);
}

function buildSportsMesh(group, color, profile) {
    const matBody = new THREE.MeshStandardMaterial({ color, flatShading: true, metalness: 0.3, roughness: 0.3 });
    const matGlass = new THREE.MeshStandardMaterial({ color: 0x111111, flatShading: true, metalness: 0.8, roughness: 0.1 });
    const matGrill = new THREE.MeshStandardMaterial({ color: 0x050505, flatShading: true });
    const matTailLight = new THREE.MeshStandardMaterial({ color: 0xff0000, emissive: 0xaa0000 });
    const matHeadLight = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xdddddd });

    // Main Body Block
    const bodyGeo = new THREE.BoxGeometry(profile.width, 0.35, profile.length);
    const bodyM = new THREE.Mesh(bodyGeo, matBody);
    bodyM.position.y = 0.175;
    bodyM.castShadow = true;
    group.add(bodyM);

    // Sloped Hood
    const hoodGeo = new THREE.BoxGeometry(profile.width - 0.1, 0.15, 1.0);
    const hoodM = new THREE.Mesh(hoodGeo, matBody);
    hoodM.position.set(0, 0.4, profile.length / 2 - 0.7);
    hoodM.rotateX(0.15);
    hoodM.castShadow = true;
    group.add(hoodM);

    // Grill
    const grillGeo = new THREE.BoxGeometry(profile.width - 0.4, 0.15, 0.1);
    const grillM = new THREE.Mesh(grillGeo, matGrill);
    grillM.position.set(0, 0.15, profile.length / 2 + 0.01);
    group.add(grillM);

    // Headlights
    const hlGeo = new THREE.BoxGeometry(0.3, 0.1, 0.1);
    const hlL = new THREE.Mesh(hlGeo, matHeadLight);
    hlL.position.set(-profile.width / 2 + 0.25, 0.25, profile.length / 2 + 0.01);
    group.add(hlL);
    const hlR = new THREE.Mesh(hlGeo, matHeadLight);
    hlR.position.set(profile.width / 2 - 0.25, 0.25, profile.length / 2 + 0.01);
    group.add(hlR);

    // Taillights
    const tlGeo = new THREE.BoxGeometry(0.4, 0.08, 0.1);
    const tlL = new THREE.Mesh(tlGeo, matTailLight);
    tlL.position.set(-profile.width / 2 + 0.3, 0.25, -profile.length / 2 - 0.01);
    group.add(tlL);
    const tlR = new THREE.Mesh(tlGeo, matTailLight);
    tlR.position.set(profile.width / 2 - 0.3, 0.25, -profile.length / 2 - 0.01);
    group.add(tlR);

    // Cabin / Glass
    const cabinW = profile.width * profile.cabinScale[0];
    const cabinH = profile.height * profile.cabinScale[1] + 0.1;
    const cabinL = profile.length * profile.cabinScale[2] + 0.3;
    const cabinGeo = new THREE.BoxGeometry(cabinW, cabinH, cabinL);
    const cabinM = new THREE.Mesh(cabinGeo, matGlass);
    cabinM.position.set(0, 0.35 + cabinH / 2, -0.2);
    // Slant roof
    const positions = cabinM.geometry.attributes.position.array;
    for (let i = 0; i < positions.length; i += 3) {
        if (positions[i + 1] > 0) { // Top vertices
            positions[i + 2] -= Math.sign(positions[i + 2]) * 0.15; // pinch in length
            positions[i] -= Math.sign(positions[i]) * 0.1;    // pinch in width
        }
    }
    cabinM.geometry.computeVertexNormals();
    cabinM.castShadow = true;
    group.add(cabinM);

    // Spoiler
    const spWGeo = new THREE.BoxGeometry(profile.width - 0.1, 0.05, 0.2);
    const spW = new THREE.Mesh(spWGeo, matBody);
    spW.position.set(0, 0.55, -profile.length / 2 + 0.2);
    spW.rotateX(-0.1);
    spW.castShadow = true;
    group.add(spW);
    const spStrut = new THREE.BoxGeometry(0.05, 0.2, 0.15);
    const spSL = new THREE.Mesh(spStrut, matGrill);
    spSL.position.set(-0.4, 0.45, -profile.length / 2 + 0.2);
    group.add(spSL);
    const spSR = new THREE.Mesh(spStrut, matGrill);
    spSR.position.set(0.4, 0.45, -profile.length / 2 + 0.2);
    group.add(spSR);
}

function buildTruckMesh(group, color, profile) {
    const matBody = new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 0.7 });
    const matDark = new THREE.MeshStandardMaterial({ color: 0x222222, flatShading: true });
    const matGlass = new THREE.MeshStandardMaterial({ color: 0x111133, flatShading: true, metalness: 0.6 });
    const matSilver = new THREE.MeshStandardMaterial({ color: 0xaaaaaa, metalness: 0.8, roughness: 0.2 });

    // Main Chassis frame
    const frameGeo = new THREE.BoxGeometry(profile.width - 0.2, 0.2, profile.length);
    const frameM = new THREE.Mesh(frameGeo, matDark);
    frameM.position.y = 0.1;
    frameM.castShadow = true;
    group.add(frameM);

    // Front Cab
    const cabGeo = new THREE.BoxGeometry(profile.width, 0.8, 1.4);
    const cabM = new THREE.Mesh(cabGeo, matBody);
    cabM.position.set(0, 0.6, profile.length / 2 - 0.7);
    cabM.castShadow = true;
    group.add(cabM);

    // Cab Windows
    const winGeo = new THREE.BoxGeometry(profile.width + 0.02, 0.3, 1.42);
    const winM = new THREE.Mesh(winGeo, matGlass);
    winM.position.set(0, 0.7, profile.length / 2 - 0.7);
    group.add(winM);

    // Grill & Bumper
    const bumperGeo = new THREE.BoxGeometry(profile.width + 0.1, 0.25, 0.2);
    const bumperM = new THREE.Mesh(bumperGeo, matSilver);
    bumperM.position.set(0, 0.2, profile.length / 2 + 0.05);
    group.add(bumperM);

    const grillGeo = new THREE.BoxGeometry(0.8, 0.5, 0.1);
    const grillM = new THREE.Mesh(grillGeo, matDark);
    grillM.position.set(0, 0.55, profile.length / 2 - 0.01);
    group.add(grillM);

    // Rear Bed
    const bedGeo = new THREE.BoxGeometry(profile.width, 0.15, profile.length - 1.4);
    const bedM = new THREE.Mesh(bedGeo, matBody);
    bedM.position.set(0, 0.275, -0.7);
    bedM.castShadow = true;
    group.add(bedM);

    // Bed Walls
    const wallGeo = new THREE.BoxGeometry(0.1, 0.4, profile.length - 1.4);
    const wallL = new THREE.Mesh(wallGeo, matBody);
    wallL.position.set(-profile.width / 2 + 0.05, 0.45, -0.7);
    group.add(wallL);
    const wallR = new THREE.Mesh(wallGeo, matBody);
    wallR.position.set(profile.width / 2 - 0.05, 0.45, -0.7);
    group.add(wallR);

    // Exhaust stacks
    const stackGeo = new THREE.CylinderGeometry(0.08, 0.08, 1.2, 8);
    const stackL = new THREE.Mesh(stackGeo, matSilver);
    stackL.position.set(-profile.width / 2 - 0.1, 0.7, profile.length / 2 - 1.5);
    group.add(stackL);
    const stackR = new THREE.Mesh(stackGeo, matSilver);
    stackR.position.set(profile.width / 2 + 0.1, 0.7, profile.length / 2 - 1.5);
    group.add(stackR);
}

function applyControls(vehicleState, controls) {
    const { vehicle, chassisBody, profile } = vehicleState;

    const steerInput = typeof controls.steer === 'number'
        ? THREE.MathUtils.clamp(controls.steer, -1, 1)
        : (controls.left ? 1 : controls.right ? -1 : 0);
    const throttleInput = typeof controls.throttle === 'number'
        ? THREE.MathUtils.clamp(controls.throttle, -1, 1)
        : (controls.forward ? 1 : controls.backward ? -0.6 : 0);
    const brakeInput = THREE.MathUtils.clamp(controls.brake || 0, 0, 1);

    const steerValue = steerInput * MAX_STEER_ANGLE;

    vehicle.setSteeringValue(steerValue, 0);
    vehicle.setSteeringValue(steerValue, 1);

    // Determine forward/backward movement using local velocity
    const localVel = new CANNON.Vec3();
    chassisBody.vectorToLocalFrame(chassisBody.velocity, localVel);
    const isMovingForward = localVel.z > 0.5;
    const isMovingBackward = localVel.z < -0.5;

    let engineForce = 0;
    let brakeForce = 0;

    if (throttleInput > 0.05) {
        if (isMovingBackward) {
            brakeForce = MAX_BRAKE_FORCE;
        } else {
            engineForce = -profile.maxForce * throttleInput * (controls.boost ? profile.boostMultiplier : 1);
        }
    } else if (throttleInput < -0.05) {
        if (isMovingForward) {
            brakeForce = MAX_BRAKE_FORCE;
        } else {
            engineForce = profile.maxForce * Math.abs(throttleInput);
        }
    } else if (!controls.handbrake) {
        brakeForce = 4;
    }

    brakeForce = Math.max(brakeForce, MAX_BRAKE_FORCE * brakeInput);

    // Apply engine force to all 4 wheels (AWD) for better handling, halved to maintain total force limit
    for (let i = 0; i < 4; i++) {
        vehicle.applyEngineForce(engineForce / 2, i);
        vehicle.setBrake(brakeForce, i);
    }
    
    // Apply handbrake drifting mechanics
    if (controls.handbrake) {
        vehicle.setBrake(MAX_BRAKE_FORCE * 0.6, 2);
        vehicle.setBrake(MAX_BRAKE_FORCE * 0.6, 3);
        vehicle.wheelInfos[2].frictionSlip = 0.8; // Lose rear grip to kick out tail
        vehicle.wheelInfos[3].frictionSlip = 0.8;
        vehicle.wheelInfos[0].frictionSlip = 2.0; // Front loses a little grip
        vehicle.wheelInfos[1].frictionSlip = 2.0;
    } else {
        // Restore grip
        for (let i = 0; i < 4; i++) {
            vehicle.wheelInfos[i].frictionSlip = 3.0;
        }
    }

    // Advanced Anti-Roll/Anti-Flip Stabilizer (Clever solution)
    // Instantly prevents the car from tilting further if it exceeds ~25 degrees of pitch or roll
    const localUp = new CANNON.Vec3(0, 1, 0);
    chassisBody.quaternion.vmult(localUp, localUp);
    
    // Average the track normals beneath the car
    let trackNormal = new CANNON.Vec3(0, 0, 0);
    let hitCount = 0;
    for (let i = 0; i < vehicle.wheelInfos.length; i++) {
        const wi = vehicle.wheelInfos[i];
        if (wi.isInContact && wi.raycastResult) {
            trackNormal.vadd(wi.raycastResult.hitNormalWorld, trackNormal);
            hitCount++;
        }
    }
    if (hitCount > 0) {
        trackNormal.scale(1 / hitCount, trackNormal);
        trackNormal.normalize();
    } else {
        trackNormal.set(0, 1, 0); // Fallback to world up if flying
    }
    
    if (localUp.dot(trackNormal) < 0.9) {
        const rightingTorque = localUp.cross(trackNormal);
        rightingTorque.scale(profile.mass * 20, rightingTorque);
        chassisBody.applyTorque(rightingTorque);
    }
}

export { createVehicle, applyControls, CAR_PROFILES };

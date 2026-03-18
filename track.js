// —— track.js —————————————————————————————————————————————
// Phase 5 — Procedural Track
// Generates a closed-loop track from a CatmullRomCurve3 spline.
// Includes road mesh, wall meshes, and matching cannon-es bodies.
// ———————————————————————————————————————————————————————————

import * as THREE from 'three';
import * as CANNON from 'cannon-es';

// —— Track layout control points —————————————————————————
const TRACK_LAYOUTS = {
    'oval': {
        name: 'Classic Oval',
        subtitle: 'High-speed loop',
        accent: '#5ca8ff',
        heroCorner: 'Thunder Bend',
        points: [
            new THREE.Vector3(0, 0, 60),
            new THREE.Vector3(40, 0, 50),
            new THREE.Vector3(60, 0, 20),
            new THREE.Vector3(55, 0, -20),
            new THREE.Vector3(30, 2, -50),
            new THREE.Vector3(0, 3, -65),
            new THREE.Vector3(-35, 2, -50),
            new THREE.Vector3(-60, 0, -15),
            new THREE.Vector3(-55, 0, 25),
            new THREE.Vector3(-35, 0, 55),
        ]
    },
    'monza': {
        name: 'Monza Loop',
        subtitle: 'Heavy braking zones',
        accent: '#ff874a',
        heroCorner: 'Parabolica Dive',
        points: [
            new THREE.Vector3(0, 0, 80), // start/finish
            new THREE.Vector3(-20, 0, 80), // rettifilo
            new THREE.Vector3(-25, 0, 70), // curva grande
            new THREE.Vector3(-20, 0, 10), // roggia
            new THREE.Vector3(-30, 0, -10), // lesmo 1
            new THREE.Vector3(-20, 0, -30), // lesmo 2
            new THREE.Vector3(0, 0, -80), // ascari
            new THREE.Vector3(20, 0, -80), // ascari exit
            new THREE.Vector3(40, 0, 0), // back straight
            new THREE.Vector3(30, 0, 70), // parabolica
            new THREE.Vector3(10, 0, 80), // parabolica exit
        ]
    },
    'silverstone': {
        name: 'Silverstone Draft',
        subtitle: 'Technical corners',
        accent: '#b67dff',
        heroCorner: 'Maggotts Complex',
        points: [
            new THREE.Vector3(0, 0, 60), // Start/Copse
            new THREE.Vector3(-20, 0, 40), // Maggotts
            new THREE.Vector3(-30, 0, 20), // Becketts
            new THREE.Vector3(-10, 0, -20), // Chapel
            new THREE.Vector3(-10, 0, -60), // Stowe
            new THREE.Vector3(10, 0, -80), // Vale
            new THREE.Vector3(30, 0, -70), // Club
            new THREE.Vector3(50, 0, -20), // Abbey
            new THREE.Vector3(40, 0, 10), // Village
            new THREE.Vector3(30, 0, 40), // Brooklands
            new THREE.Vector3(20, 0, 50), // Luffield
            new THREE.Vector3(10, 0, 55), // Woodcote
        ]
    }
};

const ROAD_WIDTH = 24;
const WALL_HEIGHT = 2.0;
const WALL_THICKNESS = 0.5;
const SEGMENTS = 400;     // sample count along the spline

/**
 * Build the full track and add it to the scene + physics world.
 *
 * @param {THREE.Scene}   scene
 * @param {CANNON.World}  world
 * @param {string}        trackId
 * @returns {{ spline, startPosition: THREE.Vector3, startDirection: THREE.Vector3 }}
 */
function createTrack(scene, world, trackId = 'oval') {
    const trackGroup = new THREE.Group();
    scene.add(trackGroup);
    const trackBodies = [];

    // —— Spline ——————————————————————————————————————————————
    const trackConfig = TRACK_LAYOUTS[trackId] || TRACK_LAYOUTS['oval'];
    const spline = new THREE.CatmullRomCurve3(trackConfig.points, true, 'catmullrom', 0.5);

    // —— Sample the spline ————————————————————————————————————
    const points = [];   // centre points
    const lefts = [];   // left edge
    const rights = [];   // right edge
    const tangents = [];

    for (let i = 0; i <= SEGMENTS; i++) {
        const t = i / SEGMENTS;
        const pt = spline.getPointAt(t);
        const tg = spline.getTangentAt(t).normalize();

        // "right" vector = tangent × up
        const up = new THREE.Vector3(0, 1, 0);
        const right = new THREE.Vector3().crossVectors(tg, up).normalize();

        points.push(pt);
        tangents.push(tg);
        lefts.push(pt.clone().add(right.clone().multiplyScalar(-ROAD_WIDTH / 2)));
        rights.push(pt.clone().add(right.clone().multiplyScalar(ROAD_WIDTH / 2)));
    }

    // —— Road mesh ——————————————————————————————————————————
    const roadGeo = buildRibbonGeometry(lefts, rights);
    const roadMat = new THREE.MeshStandardMaterial({
        color: 0x2a2a2a,
        roughness: 0.9,
        metalness: 0.1,
        flatShading: true,
        side: THREE.DoubleSide,
    });
    const roadMesh = new THREE.Mesh(roadGeo, roadMat);
    roadMesh.receiveShadow = true;
    trackGroup.add(roadMesh);

    // —— Center Line ————————————————————————————————————————
    buildCenterLine(points, tangents, trackGroup);

    // —— Kerbs ——————————————————————————————————————————————
    buildKerbs(lefts, rights, tangents, trackGroup);

    // —— Detailed Walls (Armco Barriers) ————————————————————
    buildDetailedWall(lefts, tangents, trackGroup, world, trackBodies, -1);
    buildDetailedWall(rights, tangents, trackGroup, world, trackBodies, 1);

    // —— Road physics (Trimesh) ————————————————————————————
    // Generate a wider ribbon for physics to prevent falling through kerbs
    const physLefts = [];
    const physRights = [];
    for (let i = 0; i <= SEGMENTS; i++) {
        const pt = spline.getPointAt(i / SEGMENTS);
        const tg = spline.getTangentAt(i / SEGMENTS).normalize();
        const up = new THREE.Vector3(0, 1, 0);
        const right = new THREE.Vector3().crossVectors(tg, up).normalize();
        
        // Add extra width covering the kerbs and a small padding (e.g. 2.0 extra each side)
        physLefts.push(pt.clone().add(right.clone().multiplyScalar(-ROAD_WIDTH / 2 - 2.0)));
        physRights.push(pt.clone().add(right.clone().multiplyScalar(ROAD_WIDTH / 2 + 2.0)));
    }
    const roadPhysGeo = buildRibbonGeometry(physLefts, physRights);
    
    const roadTri = geoToTrimesh(roadPhysGeo);
    const roadPhysBody = new CANNON.Body({ type: CANNON.Body.STATIC });
    roadPhysBody.addShape(roadTri);
    world.addBody(roadPhysBody);
    trackBodies.push(roadPhysBody);

    // —— Start line info —————————————————————————————————————
    const startPosition = spline.getPointAt(0).clone();
    startPosition.y += 1; // spawn slightly above the road
    const startDirection = spline.getTangentAt(0).normalize();

    // —— Start/finish visual line ——————————————————————————
    addStartLine(trackGroup, spline, trackConfig);

    // —— Scenery elements ———————————————————————————————————
    addScenery(trackGroup, spline, trackConfig);

    return { spline, startPosition, startDirection, trackGroup, trackBodies, trackConfig };
}

// —— Helpers ———————————————————————————————————————————————

/** Build a flat ribbon between two edge arrays. */
function buildRibbonGeometry(leftEdge, rightEdge) {
    const positions = [];
    const indices = [];
    const normals = [];
    const uvs = [];

    for (let i = 0; i <= SEGMENTS; i++) {
        const L = leftEdge[i];
        const R = rightEdge[i];
        positions.push(L.x, L.y + 0.02, L.z);  // tiny offset to avoid z-fight
        positions.push(R.x, R.y + 0.02, R.z);
        normals.push(0, 1, 0, 0, 1, 0);
        const v = i / SEGMENTS;
        uvs.push(0, v, 1, v);
    }

    for (let i = 0; i < SEGMENTS; i++) {
        const a = i * 2;
        const b = a + 1;
        const c = a + 2;
        const d = a + 3;
        // Reversed winding order to point normals UP for accurate Cannon-es raycasting
        indices.push(a, b, c);
        indices.push(b, d, c);
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
}

/** Build alternating Red/White kerbs along the edges */
function buildKerbs(leftEdge, rightEdge, tangents, trackGroup) {
    const positions = [];
    const colors = [];
    const indices = [];
    const colorRed = new THREE.Color(0xd00000);
    const colorWhite = new THREE.Color(0xeeeeee);
    const KERB_WIDTH = 0.8;

    let vertIdx = 0;

    // Helper to add a quad
    function addQuad(p1, p2, p3, p4, color) {
        positions.push(p1.x, p1.y + 0.03, p1.z);
        positions.push(p2.x, p2.y + 0.03, p2.z);
        positions.push(p3.x, p3.y + 0.03, p3.z);
        positions.push(p4.x, p4.y + 0.03, p4.z);

        colors.push(color.r, color.g, color.b);
        colors.push(color.r, color.g, color.b);
        colors.push(color.r, color.g, color.b);
        colors.push(color.r, color.g, color.b);

        indices.push(vertIdx, vertIdx + 1, vertIdx + 2);
        indices.push(vertIdx + 1, vertIdx + 3, vertIdx + 2);
        vertIdx += 4;
    }

    for (let i = 0; i < SEGMENTS; i++) {
        // Stripe every 5 segments
        const isRed = Math.floor(i / 5) % 2 === 0;
        const col = isRed ? colorRed : colorWhite;

        const up = new THREE.Vector3(0, 1, 0);

        // Left kerb
        const lRight = new THREE.Vector3().crossVectors(tangents[i], up).normalize();
        const lRightNext = new THREE.Vector3().crossVectors(tangents[i + 1], up).normalize();

        const L1 = leftEdge[i];
        const L2 = L1.clone().add(lRight.clone().multiplyScalar(-KERB_WIDTH));
        const L3 = leftEdge[i + 1];
        const L4 = L3.clone().add(lRightNext.clone().multiplyScalar(-KERB_WIDTH));

        addQuad(L2, L1, L4, L3, col); // Swapped order for correct upward facing normals

        // Right kerb
        const R1 = rightEdge[i];
        const R2 = R1.clone().add(lRight.clone().multiplyScalar(KERB_WIDTH));
        const R3 = rightEdge[i + 1];
        const R4 = R3.clone().add(lRightNext.clone().multiplyScalar(KERB_WIDTH));

        addQuad(R1, R2, R3, R4, col);
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();

    const mat = new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.9,
        flatShading: true,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    trackGroup.add(mesh);
}

/** Build a dashed center line */
function buildCenterLine(points, tangents, trackGroup) {
    const positions = [];
    const indices = [];
    const LINE_WIDTH = 0.2;
    let vertIdx = 0;

    for (let i = 0; i < SEGMENTS; i++) {
        // Dash pattern: 3 segments solid, 3 segments empty
        if (Math.floor(i / 3) % 2 !== 0) continue;

        const p1 = points[i];
        const p2 = points[i + 1];
        const up = new THREE.Vector3(0, 1, 0);
        const right1 = new THREE.Vector3().crossVectors(tangents[i], up).normalize().multiplyScalar(LINE_WIDTH / 2);
        const right2 = new THREE.Vector3().crossVectors(tangents[i + 1], up).normalize().multiplyScalar(LINE_WIDTH / 2);

        positions.push(p1.x - right1.x, p1.y + 0.04, p1.z - right1.z);
        positions.push(p1.x + right1.x, p1.y + 0.04, p1.z + right1.z);
        positions.push(p2.x - right2.x, p2.y + 0.04, p2.z - right2.z);
        positions.push(p2.x + right2.x, p2.y + 0.04, p2.z + right2.z);

        indices.push(vertIdx, vertIdx + 1, vertIdx + 2);
        indices.push(vertIdx + 1, vertIdx + 3, vertIdx + 2);
        vertIdx += 4;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();

    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    trackGroup.add(mesh);
}

/** Build Armco barrier mesh + box physics bodies */
function buildDetailedWall(edgePoints, tangents, trackGroup, world, trackBodies, sideScale) { // sideScale -1 (left) or 1 (right)
    const positions = [];
    const indices = [];
    let vertIdx = 0;

    // Add horizontal rail segment
    function addRail(p1, p2, right1, right2, yOffset, thickness, height) {
        const off1 = right1.clone().multiplyScalar(sideScale * thickness);
        const off2 = right2.clone().multiplyScalar(sideScale * thickness);

        const BL = p1.clone().add(new THREE.Vector3(0, yOffset, 0));
        const BR = p1.clone().add(off1).add(new THREE.Vector3(0, yOffset, 0));
        const TL = p1.clone().add(new THREE.Vector3(0, yOffset + height, 0));
        const TR = p1.clone().add(off1).add(new THREE.Vector3(0, yOffset + height, 0));

        const nBL = p2.clone().add(new THREE.Vector3(0, yOffset, 0));
        const nBR = p2.clone().add(off2).add(new THREE.Vector3(0, yOffset, 0));
        const nTL = p2.clone().add(new THREE.Vector3(0, yOffset + height, 0));
        const nTR = p2.clone().add(off2).add(new THREE.Vector3(0, yOffset + height, 0));

        // Front face (facing track)
        if (sideScale === -1) {
            pushQuad(BR, TR, nBR, nTR); // Left wall front
            pushQuad(BL, nBL, TL, nTL); // Left wall back
        } else {
            pushQuad(BL, nBL, TL, nTL); // Right wall front
            pushQuad(BR, TR, nBR, nTR); // Right wall back
        }
        // Top
        pushQuad(TL, nTL, TR, nTR);
    }

    function pushQuad(v1, v2, v3, v4) {
        positions.push(v1.x, v1.y, v1.z, v2.x, v2.y, v2.z, v3.x, v3.y, v3.z, v4.x, v4.y, v4.z);
        indices.push(vertIdx, vertIdx + 1, vertIdx + 2, vertIdx + 1, vertIdx + 3, vertIdx + 2);
        vertIdx += 4;
    }

    for (let i = 0; i < SEGMENTS; i++) {
        const p1 = edgePoints[i];
        const p2 = edgePoints[i + 1];

        const up = new THREE.Vector3(0, 1, 0);
        const right1 = new THREE.Vector3().crossVectors(tangents[i], up).normalize();
        const right2 = new THREE.Vector3().crossVectors(tangents[i + 1], up).normalize();

        // Gap from track edge
        const GAP = 1.0;
        const base1 = p1.clone().add(right1.clone().multiplyScalar(sideScale * GAP));
        const base2 = p2.clone().add(right2.clone().multiplyScalar(sideScale * GAP));

        // Lower Rail
        addRail(base1, base2, right1, right2, 0.4, 0.4, 0.4);
        // Upper Rail
        addRail(base1, base2, right1, right2, 1.0, 0.4, 0.4);

        // Vertical Posts
        if (i % 8 === 0) {
            addRail(base1, base1.clone().add(tangents[i].clone().normalize().multiplyScalar(0.4)), right1, right1, 0, 0.6, 1.6);
        }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();

    const mat = new THREE.MeshStandardMaterial({
        color: 0x9999a0,
        metalness: 0.6,
        roughness: 0.4,
        flatShading: true
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    trackGroup.add(mesh); // Add Armco visual

    // Physics (Use the exact same bounding logic, but shifted by GAP)
    for (let i = 0; i < SEGMENTS; i++) {
        const p1 = edgePoints[i];
        const p2 = edgePoints[i + 1];

        const up = new THREE.Vector3(0, 1, 0);
        const right1 = new THREE.Vector3().crossVectors(tangents[i], up).normalize();
        const GAP = 1.0;

        const shiftedP1 = p1.clone().add(right1.clone().multiplyScalar(sideScale * GAP));
        const shiftedP2 = p2.clone().add(new THREE.Vector3().crossVectors(tangents[i + 1], up).normalize().multiplyScalar(sideScale * GAP));

        const dist = shiftedP1.distanceTo(shiftedP2);
        const center = shiftedP1.clone().lerp(shiftedP2, 0.5);
        center.y += WALL_HEIGHT / 2;

        const angle = Math.atan2(shiftedP1.x - shiftedP2.x, shiftedP1.z - shiftedP2.z) + Math.PI / 2;

        const boxShape = new CANNON.Box(new CANNON.Vec3(WALL_THICKNESS / 2, WALL_HEIGHT / 2, dist / 2));
        const body = new CANNON.Body({ type: CANNON.Body.STATIC });
        body.addShape(boxShape);
        body.position.set(center.x, center.y, center.z);
        body.quaternion.setFromAxisAngle(new CANNON.Vec3(0, 1, 0), angle);

        world.addBody(body);
        trackBodies.push(body);
    }
}

/** Convert a Three.js BufferGeometry into a CANNON.Trimesh. */
function geoToTrimesh(geo) {
    const pos = geo.getAttribute('position').array;
    const idx = geo.getIndex().array;
    return new CANNON.Trimesh(
        Array.from(pos),
        Array.from(idx),
    );
}

/** Paint a start/finish line on the track. */
function addStartLine(trackGroup, spline, trackConfig) {
    const p = spline.getPointAt(0);
    const t = spline.getTangentAt(0).normalize();
    const up = new THREE.Vector3(0, 1, 0);
    const right = new THREE.Vector3().crossVectors(t, up).normalize();

    const geo = new THREE.PlaneGeometry(ROAD_WIDTH, 1.5);
    const mat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.6,
        side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(p).add(new THREE.Vector3(0, 0.05, 0));

    // Align the plane perpendicular to the track direction
    const q = new THREE.Quaternion();
    const m = new THREE.Matrix4().lookAt(
        new THREE.Vector3(),       // from
        t,                         // to (tangent direction)
        up
    );
    q.setFromRotationMatrix(m);
    mesh.quaternion.copy(q);
    mesh.rotateX(-Math.PI / 2);   // lay flat

    mesh.receiveShadow = true;
    trackGroup.add(mesh);

    const banner = new THREE.Mesh(
        new THREE.BoxGeometry(ROAD_WIDTH * 0.65, 1.4, 0.4),
        new THREE.MeshStandardMaterial({
            color: new THREE.Color(trackConfig?.accent || '#e60000'),
            emissive: new THREE.Color(trackConfig?.accent || '#e60000'),
            emissiveIntensity: 0.35,
            metalness: 0.25,
            roughness: 0.4,
        }),
    );
    banner.position.copy(p).add(new THREE.Vector3(0, 6.2, 0));
    banner.quaternion.copy(q);
    trackGroup.add(banner);
}

/** Add scenery elements around the track */
function addScenery(trackGroup, spline, trackConfig) {
    // Trees
    const trunkGeo = new THREE.CylinderGeometry(0.5, 0.5, 2, 8);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x553311, roughness: 1.0 });
    const leavesGeo = new THREE.ConeGeometry(2.5, 6, 8);
    const leavesMat = new THREE.MeshStandardMaterial({ color: 0x22aa44, flatShading: true, roughness: 0.8 });

    // Neon arches
    const accent = new THREE.Color(trackConfig?.accent || '#00ccff');
    const archMat = new THREE.MeshStandardMaterial({ color: accent, emissive: accent, emissiveIntensity: 0.8 });
    const archGeo = new THREE.TorusGeometry(ROAD_WIDTH * 0.8, 0.4, 8, 24, Math.PI);

    // Track light poles
    const poleGeo = new THREE.CylinderGeometry(0.2, 0.2, 10, 8);
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x888888, metalness: 0.5 });
    const lightGeo = new THREE.BoxGeometry(2, 0.5, 1);
    const lightMat = new THREE.MeshStandardMaterial({ color: 0xffffee, emissive: 0xffffee, emissiveIntensity: 1 });

    for (let i = 0; i < SEGMENTS; i += 12) {
        const t = i / SEGMENTS;
        const pt = spline.getPointAt(t);
        const tg = spline.getTangentAt(t).normalize();
        const up = new THREE.Vector3(0, 1, 0);
        const rightDir = new THREE.Vector3().crossVectors(tg, up).normalize();

        // Add a tree randomly on left or right
        if (Math.random() > 0.3) {
            const isLeft = Math.random() > 0.5;
            const dist = ROAD_WIDTH / 2 + 3 + Math.random() * 20;
            const offset = rightDir.clone().multiplyScalar(isLeft ? -dist : dist);
            const treePos = pt.clone().add(offset);
            treePos.y += 1;

            const trunk = new THREE.Mesh(trunkGeo, trunkMat);
            const leaves = new THREE.Mesh(leavesGeo, leavesMat);
            leaves.position.y = 3;
            trunk.add(leaves);
            trunk.position.copy(treePos);
            trunk.rotation.y = Math.random() * Math.PI;

            trunk.castShadow = true;
            leaves.castShadow = true;
            trackGroup.add(trunk);
        }

        // Add an arch every 50 segments
        if (i > 0 && i % 50 === 0) {
            const arch = new THREE.Mesh(archGeo, archMat);
            arch.position.copy(pt);

            const m = new THREE.Matrix4().lookAt(new THREE.Vector3(), tg, up);
            const q = new THREE.Quaternion().setFromRotationMatrix(m);
            arch.quaternion.copy(q);

            trackGroup.add(arch);
        }

        // Add light poles
        if (i > 0 && i % 30 === 0) {
            const isLeft = (i % 60 === 0);
            const dist = ROAD_WIDTH / 2 + 1;
            const offset = rightDir.clone().multiplyScalar(isLeft ? -dist : dist);
            const polePos = pt.clone().add(offset);
            polePos.y += 5;

            const pole = new THREE.Mesh(poleGeo, poleMat);
            pole.position.copy(polePos);

            const light = new THREE.Mesh(lightGeo, lightMat);
            light.position.y = 5;
            light.position.add(rightDir.clone().multiplyScalar(isLeft ? 1 : -1));
            light.lookAt(pt.clone().add(new THREE.Vector3(0, 5, 0)));

            pole.add(light);
            pole.castShadow = true;
            trackGroup.add(pole);
        }
    }
}

// —— Checkpoint helpers (used by race.js in Phase 6) —————————
/**
 * Generates evenly-spaced checkpoint positions along the spline.
 * @param {THREE.CatmullRomCurve3} spline
 * @param {number} count   Number of checkpoints (excluding start/finish)
 * @returns {THREE.Vector3[]}
 */
function getCheckpointPositions(spline, count = 8) {
    const positions = [];
    for (let i = 1; i <= count; i++) {
        const t = i / (count + 1);
        positions.push(spline.getPointAt(t));
    }
    return positions;
}

export { createTrack, getCheckpointPositions, ROAD_WIDTH, TRACK_LAYOUTS };

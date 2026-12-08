// TO ADD:
// - sfx
// - fire shot
// - better lighting
// GAMEPLAY PLAN:
// - toothless [player] must find the light fury
// - astrid, who spawns at the beginning of the game, will offer help to find the light fury
//      if the player finds all the friendly dragons in berk
// - hostile dragons will patrol the skies & cliffs that can attack the player if they get too close
// - the player can fire at hostile dragons to defeat them
// - upon finding friendly dragons, they will follow the player back to Astrid
// - finding every dragon will spawn the light fury and astrid will hint to her location
// - shrek easter egg
// - waffles that boost speed

import * as THREE from 'three';

import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

import { GLTFLoader }
from 'https://unpkg.com/three@0.179.1/examples/jsm/loaders/GLTFLoader.js';

import * as SkeletonUtils
from 'https://unpkg.com/three@0.179.1/examples/jsm/utils/SkeletonUtils.js';

import { RGBELoader }
from 'https://unpkg.com/three@0.179.1/examples/jsm/loaders/RGBELoader.js';

import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { MeshBVH, acceleratedRaycast, computeBoundsTree, disposeBoundsTree } from 'three-mesh-bvh';


// ----------------------------------------------------
// Scene
// ----------------------------------------------------
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x87ceeb);

// ----------------------------------------------------
// Camera
// ----------------------------------------------------
const camera = new THREE.PerspectiveCamera(
    75,
    window.innerWidth / window.innerHeight,
    0.1,
    5000
);


const lastPlayerPos = new THREE.Vector3();
const moved = new THREE.Vector3();
let cameraStart = false;

const camOffset = new THREE.Vector3();
// radius is length/scroll wheel
// theta is how far around the cam is, left/right
// phi is high or low, overhead/underneath
const camSpherical = new THREE.Spherical();
let dragging = false;

const CAM_FOLLOW = 4;       // higher = snappier swing
const CAM_LEVEL_PHI = 1.3;     // slightly above him in level flight
const GROUND_MAX_PHI = Math.PI / 2 - 0.05;
const FLY_MAX_PHI = 2.3;    

function updateCamera(dt)
{

    // not flying, moving, or mouse is dragged means view is left alone
    if (!cameraStart) {
        controls.target.copy(player.position).y += 1.5;
        camera.position.set(player.position.x, 7, player.position.z + 10);
        lastPlayerPos.copy(player.position);
        cameraStart = true;
        return;
    }


    // slide the camera and its orbit point along with the player
    moved.copy(player.position).sub(lastPlayerPos);
    lastPlayerPos.copy(player.position);
    camera.position.add(moved);
    controls.target.add(moved);

    const flying = mode === 'flying';

    // ease the limit back after landing so the view doesn't snap
    controls.maxPolarAngle = flying
        ? FLY_MAX_PHI
        : THREE.MathUtils.damp(controls.maxPolarAngle, GROUND_MAX_PHI, 4, dt);

    const moving = keys['ArrowUp'] || keys['ArrowDown'] || keys[' '] || keys['Shift'];
    if (!flying || !moving || dragging) return;

    camOffset.copy(camera.position).sub(controls.target);
    camSpherical.setFromVector3(camOffset);

    // directly behind his heading
    const wantTheta = player.rotation.y + Math.PI;

    // climbing: camera drops & looks up. diving: rises & looks down
    const pitch = Math.atan2(velocity.y, Math.hypot(velocity.x, velocity.z));
    const wantPhi = CAM_LEVEL_PHI + THREE.MathUtils.clamp(pitch, -0.8, 0.8) * 0.8;

    // take the short way around the circle
    const diff = wantTheta - camSpherical.theta;
    const shortest = Math.atan2(Math.sin(diff), Math.cos(diff));

    camSpherical.theta += shortest * (1 - Math.exp(-CAM_FOLLOW * dt));
    camSpherical.phi = THREE.MathUtils.damp(camSpherical.phi, wantPhi, CAM_FOLLOW, dt);

    camera.position.setFromSpherical(camSpherical).add(controls.target);
}

// OBSTACLES LIST
const obstacles = [];

// ----------------------------------------------------
// Renderer
// ----------------------------------------------------
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;

document.body.appendChild(renderer.domElement);

// ----------------------------------------------------
// Orbit Controls
// Allows Zoom, Pan, Orbit (Tilt/Rotate)
// ----------------------------------------------------
const controls = new OrbitControls(
    camera,
    renderer.domElement
);

controls.enableDamping = true;
controls.dampingFactor = 0.05;
controls.enablePan = false;
controls.minDistance = 4;
controls.maxDistance = 20;
controls.maxPolarAngle = Math.PI / 2 - 0.05;
controls.addEventListener('start', () => dragging = true);
controls.addEventListener('end', () => dragging = false);

// KEY CONTROLS
window.addEventListener(
    'keydown',
    (e) => keys[e.key] = true
);
window.addEventListener(
    'keyup',
    (e) => keys[e.key] = false
);

// ----------------------------------------------------
// TEXTURE LOADER
// ----------------------------------------------------
const loader = new THREE.TextureLoader();

// ----------------------------------------------------
// Raycaster
// ----------------------------------------------------
const raycaster = new THREE.Raycaster();

// ----------------------------------------------------
// AUDIO
// ----------------------------------------------------
const listener = new THREE.AudioListener();
camera.add(listener);

const audioLoader = new THREE.AudioLoader();

// victory chime on waffle eaten
const interactSound = new THREE.Audio(listener);
audioLoader.load(
    "audio/victory.mp3",
    function(buffer) {
        interactSound.setBuffer(buffer);
        interactSound.setVolume(0.5);
    }
);
// looped walking sounds for toothless
const walkingSound = new THREE.Audio(listener);
audioLoader.load("audio/walking.mp3", function(buffer) {
    walkingSound.setBuffer(buffer);
    walkingSound.setLoop(true);
    walkingSound.setVolume(0.8);
});
// ocean ambiance
const oceanSound = new THREE.Audio(listener);
audioLoader.load("audio/ocean.mp3", function(buffer) {
    oceanSound.setBuffer(buffer);
    oceanSound.setLoop(true);
    oceanSound.setVolume(0.8);
})
// music
const music = new THREE.Audio(listener);
audioLoader.load("audio/Forbidden_Friendship.mp3", function(buffer) {
    music.setBuffer(buffer);
    music.setLoop(true);
    music.setVolume(0.3);
})


// VARIABLES
const modelLoader = new GLTFLoader();
const clock = new THREE.Clock();
const walkers = [];
const mixers = [];
const keys = {};
const obstacleBoxes = obstacles.map(m => new THREE.Box3().setFromObject(m));
let player;
const playerSpeed = 20;
let playerMixer;
let playerIdleAction;
let playerWalkAction;
let playerCurrentAction;
let isPickingUp;
let pickupMidpointReached;
let pickupAction;
let pendingWaffle;
let waffles = [];
let score = 0;
let mode = 'walking';
let onGround = false;
let lastSpaceTap = 0;
const JUMP_SPEED = 15;
const DOUBLE_TAP_MS = 300;
const FLY_SPEED = 55;
const CLIMB_SPEED = 35;
const DIVE_SPEED = -60;
const MAX_ALTITUDE = 1500;
const JUMP_ANIM_STRETCH = 1.6;
const LEDGE_DELAY = 0.5;
const LAND_SPEED = 1.5;
const WALKABLE_ANGLE = 50;
const WALKABLE_Y = Math.cos(THREE.MathUtils.degToRad(WALKABLE_ANGLE));
let airTime = 0;
let playerFlyAction;
let playerFlyStartAction;
let playerFlyEndAction;
let playerHoverAction;
let playerTurnLeftAction;
let playerTurnRightAction;
let animPhase = 'ground';  // 'ground', 'jumpUp', 'takeoff', 'flying', 'landing'
const SHOW_HITBOXES = true; 

// MAP
let colGeo = null;

// berk map placement so there's a collision mesh for the player to walk on
new GLTFLoader().load('models/berk.glb', gltf => {
    const berk = gltf.scene;
    scene.add(berk);
    berk.updateMatrixWorld(true);

    berk.traverse(o => {
        if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; }
    });

    // tells how big the map is for placement
    const size = new THREE.Box3().setFromObject(berk);
    console.log('berk bounds', size.min, size.max);

    const geoms = [];
    berk.traverse(o => {
        if (!o.isMesh || o.isSkinnedMesh) return;
        let g = o.geometry.clone().applyMatrix4(o.matrixWorld);
        for (const k in g.attributes) if (k !== 'position') g.deleteAttribute(k);
        if (g.index) g = g.toNonIndexed();
        geoms.push(g);
    });

    colGeo = mergeGeometries(geoms, false);
    colGeo.boundsTree = new MeshBVH(colGeo);
    console.log('collision tris', colGeo.attributes.position.count / 3);
});

const RADIUS = 2;     // how fat the player is
const HEIGHT = 2.4;     // how tall
const GRAVITY = 30;
const FOOT_LIFT = 0.25;    // how far the capsule bottom floats above the feet
const velocity = new THREE.Vector3();

const seg = new THREE.Line3();
const tmpBox = new THREE.Box3();
const triPoint = new THREE.Vector3();
const capPoint = new THREE.Vector3();
const pushDir = new THREE.Vector3();
const newFeet = new THREE.Vector3();

// holds all models with collisions
const colliders = [];

// NEW COLLISION DETECTION FOR MAP!
function collide(dt) {
    const p = player.position;
    const base = p.y + RADIUS + FOOT_LIFT;

    // capsule spine, from just above the feet to just below the head
    seg.start.set(p.x, base, p.z);
    seg.end.set(p.x, Math.max(base, p.y + HEIGHT - RADIUS), p.z);

    tmpBox.makeEmpty();
    tmpBox.expandByPoint(seg.start);
    tmpBox.expandByPoint(seg.end);
    tmpBox.min.addScalar(-RADIUS);
    tmpBox.max.addScalar(RADIUS);

    colGeo.boundsTree.shapecast({
        intersectsBounds: box => box.intersectsBox(tmpBox),
        intersectsTriangle: tri => {
            const dist = tri.closestPointToSegment(seg, triPoint, capPoint);
            if (dist < RADIUS) {
                const depth = RADIUS - dist;
                pushDir.subVectors(capPoint, triPoint);
                if (pushDir.lengthSq() === 0) return;
                pushDir.normalize();
                if (pushDir.y >= WALKABLE_Y) {
                    // gentle slope, purely verticale resolve
                    const lift = depth / pushDir.y;
                    seg.start.y += lift;
                    seg.end.y += lift;
                } else {
                    // steep slope, push away from the triangle
                    seg.start.addScaledVector(pushDir, depth);
                    seg.end.addScaledVector(pushDir, depth);
                }
            }
        }
    });

    newFeet.set(seg.start.x, seg.start.y - RADIUS - FOOT_LIFT, seg.start.z);
    const grounded = (newFeet.y - p.y) > Math.abs(dt * velocity.y * 0.25);
    onGround = grounded; 
    p.copy(newFeet);

    if (grounded) velocity.y = 0;   // standing on something, stop falling
}

function addCollider(object, radius, height) {
    const c = {object, radius, height};

    if (SHOW_HITBOXES) {
        c.debug = new THREE.Mesh(
            new THREE.CapsuleGeometry(radius, Math.max(0, height - radius * 2)),
            new THREE.MeshBasicMaterial({ color: 0xff0000, wireframe: true })
        );
        scene.add(c.debug);
    }

    colliders.push(c);
    return c;
}

function collideNPCs() {
    const p = player.position;
    const myY = p.y + RADIUS + FOOT_LIFT; // center of toothless's hitbox

    for (const {object, radius, height} of colliders) {
        const o = object.position;

        // closest height on NPC's capsule to toothless
        const y = THREE.MathUtils.clamp(myY, o.y, + radius, o.y + Math.max(radius, height, - radius));
        const dy = myY - y;
        const minDist = RADIUS + radius;
        if (Math.abs(dy) >= minDist) {
            continue;
        }

        const dx = p.x - o.x;
        const dz = p.z - o.z;
        const dist = Math.hypot(dx, dz);
        const need = Math.sqrt(minDist * minDist - dy * dy);

        if (dist < need && dist > 0.0001) {
            // shove him sideways so he can't get stuck on anyon'es head
            p.x += (dx / dist) * (need - dist);
            p.z += (dz / dist) * (need - dist);
        }
    }
}


// ----------------------------------------------------
// MODELS
// ----------------------------------------------------
// PLAYER [toothless]
modelLoader.load('models/night_fury.glb', (gltf) => {
    player = gltf.scene;
    player.position.set(0, 12, 200);
    player.scale.set(5, 5, 5.5);
    player.rotation.y = Math.PI;
    player.rotation.order = 'YXZ';   // yaw first, then pitch in his local frame
    scene.add(player);

    playerMixer = new THREE.AnimationMixer(player);
    playerIdleAction = playerMixer.clipAction(gltf.animations[14]);
    playerWalkAction = playerMixer.clipAction(gltf.animations[20]);
    playerFlyStartAction = playerMixer.clipAction(gltf.animations[11]);
    playerFlyAction = playerMixer.clipAction(gltf.animations[9]);
    playerFlyEndAction = playerMixer.clipAction(gltf.animations[10]);
    playerHoverAction = playerMixer.clipAction(gltf.animations[6]);
    playerTurnLeftAction = playerMixer.clipAction(gltf.animations[18]);
    playerTurnRightAction = playerMixer.clipAction(gltf.animations[19]);

    playerMixer.addEventListener('finished', (event) => {
        if (event.action === playerFlyStartAction) {
            if (animPhase === 'takeoff') {
                animPhase = 'flying';
            } else if (animPhase === 'jumpUp') {
                startFreeFall();
            }
        }
        if (event.action === playerFlyEndAction && animPhase === 'landing') {
            animPhase = 'ground';
        }
    });

    pickupAction = playerMixer.clipAction(gltf.animations[3]);
    playerMixer.addEventListener('finished', finishPickupAnimation);

    playerIdleAction.play();
    playerCurrentAction = playerIdleAction;
    mixers.push(playerMixer);
});

// ASTRID NPC
modelLoader.load('models/astrid.glb', (gltf) => {
    const astrid = gltf.scene;
    astrid.position.set(0, 12.7, 190);
    astrid.scale.set(2, 2, 2);
    astrid.rotation.y = 2;
    scene.add(astrid);
    addCollider(astrid, 2, 3);

    const mixer = new THREE.AnimationMixer(astrid);
    const action = mixer.clipAction(gltf.animations[2]);
    action.play();
    mixers.push(mixer);
})
// SCREAMING DEATH
modelLoader.load('models/screaming_death.glb', (gltf) => {
    const screaming_death = gltf.scene;
    screaming_death.position.set(0, 50, 200);
    screaming_death.scale.set(20, 20, 20);
    scene.add(screaming_death);
    addCollider(screaming_death, 10, 10);

    const mixer = new THREE.AnimationMixer(screaming_death);
    const action = mixer.clipAction(gltf.animations[6]);
    action.play();
    mixers.push(mixer);
})


// MODELS OMMITTED
// // Market Stand
// modelLoader.load('models/marketStand.glb', (gltf) => {
//     const marketStand = gltf.scene;
//     marketStand.position.set(-5, 0, 3);
//     marketStand.scale.set(6, 6, 6);
//     scene.add(marketStand);
//     // obstacles.push(marketStand);
// });

// // Idle Knights
// modelLoader.load('models/knight.glb', (gltf) => {
//     const knightPositions = [[3, -10], [-3, -10]];

//     knightPositions.forEach(([x, z]) => {
//         const knight = SkeletonUtils.clone(gltf.scene);
//         knight.position.set(x, 0, z);
//         knight.scale.set(0.3, 0.3, 0.3);
//         scene.add(knight);
//         // obstacles.push(knight);

//         const mixer = new THREE.AnimationMixer(knight);
//         const action = mixer.clipAction(gltf.animations[0]);
//         action.play();
//         mixers.push(mixer);
//     });
// });

// // King walking
// modelLoader.load('models/king.glb', (gltf) => {
//     king = gltf.scene;
//     king.position.set(0, 0, kingMinZ);
//     king.rotation.y = kingDirection > 0 ? 0 : Math.PI;
//     king.scale.set(2.2, 2.2, 2.2);
//     scene.add(king);


//     const mixer = new THREE.AnimationMixer(king);

//     kingWalkAction = mixer.clipAction(gltf.animations[22]);
//     const waveClip = gltf.animations[23];
//     kingWaveAction = mixer.clipAction(waveClip);
//     kingWalkAction.play();
//     mixers.push(mixer);
// });

// // witch stand
// modelLoader.load('models/witch.glb', (gltf) => {
//     const witch = gltf.scene;
//     witch.position.set(-8.5, 0, 3);
//     witch.rotation.y = Math.PI / 2;
//     witch.scale.set(2.2, 2.2, 2.2);
//     scene.add(witch);

//     const mixer = new THREE.AnimationMixer(witch);
//     const action = mixer.clipAction(gltf.animations[23]);
//     action.play();
//     mixers.push(mixer);
// });

// // witch walker
// modelLoader.load('models/witch.glb', (gltf) => {
//     const spawns = [[-8.5, 0, 5], [-8.5, 0, 2]];

//     spawns.forEach(([x, z]) => {
//         const witch = SkeletonUtils.clone(gltf.scene);
//         witch.position.set(x, 0, z);
//         witch.rotation.y = Math.random() * Math.PI * 2;
//         witch.scale.set(2.2, 2.2, 2.2);
//         scene.add(witch);

//         const mixer = new THREE.AnimationMixer(witch);
//         const action = mixer.clipAction(gltf.animations[22]);
//         action.time = Math.random() * action.getClip().duration;
//         action.play();
//         mixers.push(mixer);

//         addWalker(witch, 3, 1.2)   // model, speed, hitbox size
//     })
// });

// // SHREK
// modelLoader.load('models/shrekToothlessDance.glb', (gltf) => {
//     const shrek = gltf.scene;
//     shrek.position.set(0, 7, -12);
//     shrek.scale.set(2, 2, 2);
//     scene.add(shrek);

//     // attach the song to him!
//     shrek.add(shrekMusic);

//     const mixer = new THREE.AnimationMixer(shrek);
//     const action = mixer.clipAction(gltf.animations[0]);
//     action.play();
//     mixers.push(mixer);
// });

// // adventurers walking
// modelLoader.load('models/adventurer.glb', (gltf) => {
//     const spawns = [[3, 0], [-2, 8], [9, -5], [-18, 10], [28, 23], [0, 0]];

//     spawns.forEach(([x, z]) => {
//         const adventurer = SkeletonUtils.clone(gltf.scene);
//         adventurer.position.set(x, 0, z);
//         adventurer.rotation.y = Math.random() * Math.PI * 2;
//         adventurer.scale.set(2.2, 2.2, 2.2);
//         scene.add(adventurer);

//         const mixer = new THREE.AnimationMixer(adventurer);
//         const action = mixer.clipAction(gltf.animations[22]);
//         action.time = Math.random() * action.getClip().duration;
//         action.play();
//         mixers.push(mixer);

//         addWalker(adventurer, 3, 1.2)   // model, speed, hitbox size
//     })
// });

// // chickens!!!
// modelLoader.load('models/chicken.glb', (gltf) => {
//     const spawns = [[3, 2], [-1, 3], [5, -5], [-1, 4]];

//     spawns.forEach(([x, z]) => {
//         const chicken = new THREE.Group();
//         chicken.position.set(x, 1, z);
//         chicken.rotation.y = Math.random() * Math.PI * 2;

//         const chickenModel = SkeletonUtils.clone(gltf.scene);
//         chickenModel.rotation.y = Math.PI / 2;
//         chickenModel.scale.set(0.5, 0.5, 0.5);
//         chicken.add(chickenModel);
//         scene.add(chicken);

//         addWalker(chicken, 3, 1.2)   // model, speed, hitbox size
//     })
// });


// // waffleS
// modelLoader.load('models/waffle.glb', (gltf) => {
//     const spawns = [[15.5, 0.8, 0, (-Math.PI / 3)], [6, 1.1, 1.5, Math.PI / 2], [-23.5, 0.8, -26, Math.PI / 5]];

//     spawns.forEach(([x, y, z, r]) => {
//         const waffle = SkeletonUtils.clone(gltf.scene);
//         waffle.position.set(x, y, z);
//         waffle.rotation.z = r;
//         scene.add(waffle);
//         waffles.push(waffle)
//     })
// });


// // stable
// modelLoader.load('models/stable.glb', (gltf) => {
//     const stable = gltf.scene;
//     stable.position.set(18, 0, 28);
//     stable.rotation.y = -Math.PI / 2;
//     stable.scale.set(3, 3, 3);
//     scene.add(stable);
//     // obstacles.push(stable);
// });

// // inn
// modelLoader.load('models/inn.glb', (gltf) => {
//     const inn = gltf.scene;
//     inn.position.set(-17, 0, 26);
//     inn.rotation.y = -Math.PI / 2;
//     inn.scale.set(5, 5, 5);
//     scene.add(inn);
//     // obstacles.push(inn);
// });

// // market stalls
// modelLoader.load('models/marketstalls.glb', (gltf) => {
//     const stalls = gltf.scene;
//     stalls.position.set(-13, 0, -30);
//     stalls.scale.set(10, 10, 10);
//     scene.add(stalls);
// });
// modelLoader.load('models/marketstalls.glb', (gltf) => {
//     const stalls = gltf.scene;
//     stalls.position.set(15, 0, -30);
//     stalls.rotation.y = -Math.PI / 2;
//     stalls.scale.set(10, 10, 10);
//     scene.add(stalls);
// });

// // horses for stable
// function spawnStableHorses(file, positions) {
//     modelLoader.load(file, (gltf) => {
//         const idleIDs = [10, 11, 12];

//         positions.forEach(([x, z]) => {
//             const horse = SkeletonUtils.clone(gltf.scene);
//             horse.position.set(x, 0, z);
//             horse.rotation.y = Math.random() < 0.5 ? 0 : Math.PI;
//             scene.add(horse);
//             // obstacles.push(horse);

//             const mixer = new THREE.AnimationMixer(horse);
//             const pick = idleIDs[Math.floor(Math.random() * idleIDs.length)];
//             const action = mixer.clipAction(gltf.animations[pick]);
//             action.time = Math.random() * action.getClip().duration;
//             action.play();
//             mixers.push(mixer);
//         });
//     });
// }

// spawnStableHorses('models/horse.glb', [[23, 28], [5, 28]]);
// spawnStableHorses('models/whiteHorse.glb', [[31, 28], [13, 28]]);

//function for walking peoples, add once per model after loading
function addWalker(model, speed = 1.5, size = 1) {
    walkers.push({
        model, speed,
        box: new THREE.Box3(),
        size: new THREE.Vector3(size, 2, size),
        wanderTimer: 1 + Math.random() * 3
    })
}

const nextPos = new THREE.Vector3();
const center = new THREE.Vector3();
const mapLimit = 40;

// updates for walking direction/angle/hitbox
function updateWalker(walker, dt) {

    // nudge heading every few seconds
    walker.wanderTimer -= dt;
    if (walker.wanderTimer <= 0) {
        walker.model.rotation.y += (Math.random() - 0.5) * 1.2;
        walker.wanderTimer = 2 + Math.random() * 4;
    }

    // where would I be next frame?
    const angle = walker.model.rotation.y;
    nextPos.set(
        walker.model.position.x + Math.sin(angle) * walker.speed * dt,
        walker.model.position.y,
        walker.model.position.z + Math.cos(angle) * walker.speed * dt
    );

    //hitbox around there
    center.copy(nextPos).setY(nextPos.y + 1);
    walker.box.setFromCenterAndSize(center, walker.size);

    //if blocked or map limit, turn around
    const outOfBounds = Math.abs(nextPos.x) > mapLimit || Math.abs(nextPos.z) > mapLimit;

    if (outOfBounds || obstacleBoxes.some(b => walker.box.intersectsBox(b))) {
        walker.model.rotation.y += Math.PI + (Math.random() - 0.5) * 0.8;
    } else {
        walker.model.position.copy(nextPos);
    }
}

window.addEventListener(
    "keydown",
    (event) => {
        if(event.key === "e") {
            checkInteraction();
        }
    }
);
window.addEventListener(
    'keydown',
    (e) => {
        if (intro || e.key !== ' ' || e.repeat) {
            return
        }
        e.preventDefault();

        const now = performance.now();
        if (now - lastSpaceTap < DOUBLE_TAP_MS) {
            // double tap detected, switch to flying mode
            mode = mode === 'flying' ? 'walking' : 'flying';
            if (mode === 'flying') {
                velocity.y = 2;       // small pop so he lifts off
                startTakeoff();
            }
            else if (!onGround) {
                startFreeFall();
            }
            else { 
                animPhase = 'ground';
            }
            lastSpaceTap = 0; // reset lastSpaceTap to avoid triple tap
        } else {
            if (mode === 'walking' && onGround) {
                velocity.y = JUMP_SPEED;
                startJump();
            }
            lastSpaceTap = now;
        }
    }
);

function toggleFlight() {
    mode = mode === 'flying' ? 'walking' : 'flying';
    if (mode === 'flying') velocity.y = 2;       // small pop so he lifts off
}

function checkInteraction() {
    if (!player || isPickingUp) {
        return;
    }

    const direction = new THREE.Vector3(0, 0, 1).applyQuaternion(player.quaternion);
    const origin = player.position.clone();
    origin.y += 1;
    raycaster.set(origin, direction);
    raycaster.far = 4;

    const hit = raycaster.intersectObjects(waffles, true)[0];
    if (!hit) {
        return;
    }

    const waffle = waffles.find(candidate => {
        let object = hit.object;
        while (object && object !== candidate) {
            object = object.parent;
        }
        return object === candidate;
    });
    if (!waffle) {
        return;
    }

    if (playPickupAnimation()) {
        pendingWaffle = waffle;
    }
}

function collectWaffle() {
    interactSound.play();
    score++;
    setScore(score);
    if (score >= 3) {
        setMessage( "YOU GOT ALL THE WAFFLES! Mmmmmm");
    } else {
        setMessage( "WAFFLE Collected!");
    }
}

function setScore(score) {
    document.getElementById("score").innerHTML = score;
}

function setMessage(text) {
    document.getElementById("message").innerHTML = text;
}

// Start the one-shot animation used when the player reaches for a waffle.
function playPickupAnimation()
{
    if(!pickupAction)
        return false;

    playerCurrentAction?.fadeOut(0.1);
    isPickingUp = true;
    pickupMidpointReached = false;
    pickupAction.reset();
    pickupAction.setLoop(THREE.LoopOnce, 1);
    pickupAction.clampWhenFinished = true;
    pickupAction.fadeIn(0.1).play();
    playerCurrentAction = pickupAction;
    waffleSound.play();
    return true;
}

// Register a pickup at the midpoint of its reach animation.
function updatePickupProgress()
{
    if(!isPickingUp || !pickupAction || pickupMidpointReached)
        return;

    const midpoint = pickupAction.getClip().duration / 2;
    if(pickupAction.time >= midpoint)
        finishPickup();
}


// Return to idle when the one-shot pickup animation ends.
function finishPickupAnimation(event)
{
    if(event.action !== pickupAction)
        return;

    if (pickupAction.time >= pickupAction.getClip().duration / 2) {
        finishPickup();
    }
    isPickingUp = false;
    setAction(playerIdleAction);
}

function finishPickup()
{
    if(pickupMidpointReached)
        return;

    pickupMidpointReached = true;
    if (!pendingWaffle) {
        return;
    }

    scene.remove(pendingWaffle);
    waffles.splice(waffles.indexOf(pendingWaffle), 1);
    pendingWaffle = null;
    collectWaffle();
}


// ----------------------------------------------------
// Shadows: every mesh casts and receives
// ----------------------------------------------------
scene.traverse((obj) => {
    if (obj.isMesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
    }
});

// ----------------------------------------------------
// Ambient Light
// ----------------------------------------------------
const ambientLight = new THREE.AmbientLight(
    0xffffff,
    0.6
);

scene.add(ambientLight);

// ----------------------------------------------------
// Directional Light
// ----------------------------------------------------
const directionalLight = new THREE.DirectionalLight(
    0xffffff,
    2
);

directionalLight.position.set(20, 30, 10);
directionalLight.castShadow = true;

// widen the shadow area so the whole courtyard is covered
directionalLight.shadow.camera.left = -35;
directionalLight.shadow.camera.right = 35;
directionalLight.shadow.camera.top = 35;
directionalLight.shadow.camera.bottom = -35;
directionalLight.shadow.mapSize.set(2048, 2048);

scene.add(directionalLight);


// ----------------------------------------------------
// Window Resize
// ----------------------------------------------------
window.addEventListener("resize", () => {

    camera.aspect =
        window.innerWidth / window.innerHeight;

    camera.updateProjectionMatrix();

    renderer.setSize(
        window.innerWidth,
        window.innerHeight
    );
});


const playerBox = new THREE.Box3();
let obstacleBox = new THREE.Box3();

// helper function
function playerCollision() {
    playerBox.setFromObject(player);

    for (const obstacle of obstacles) {
        obstacleBox.setFromObject(obstacle);
        if (playerBox.intersectsBox(obstacleBox)) {
            return true;
        }
    }
    return false;
}
// ------------------------------------------------
// ANIMATION FUNCTIONS
// ------------------------------------------------

// for animation changes
function setAction(next) {
    if (next === playerCurrentAction) {
        return;
    }
    next.reset().fadeIn(0.2).play();
    playerCurrentAction.fadeOut(0.2);
    playerCurrentAction = next;
}

// for playing an animation once
function playOnce(action, speed = 1, fadeIn = 0.1) {
    if (playerCurrentAction !== action) {
        playerCurrentAction?.fadeOut(fadeIn);
    }
    action.reset();
    action.setLoop(THREE.LoopOnce, 1);
    action.clampWhenFinished = true;
    action.timeScale = speed;
    action.fadeIn(0.2).play();
    playerCurrentAction = action;
}

// jump speeds with physics, rise time = JUMP_SPEED / GRAVITY
function startJump() {
    const t = JUMP_SPEED / GRAVITY * JUMP_ANIM_STRETCH;
    animPhase = 'jumpUp';
    playOnce(playerFlyStartAction, playerFlyStartAction.getClip().duration / t);
}
function startFreeFall() {
    animPhase = 'falling';
    playOnce(playerHoverAction);
}
function startTakeoff() {
    animPhase = 'takeoff';
    playOnce(playerFlyStartAction, 1, 0.15);
}
function startLanding(speed = 1) {
    animPhase = 'landing';
    playOnce(playerFlyEndAction, speed, 0.1);
}

const SLOPE_HALF_LEN = 0.7;         // how far ahead/behind to probe [about his half-length]
const MAX_TILT = THREE.MathUtils.degToRad(35);        // never tilt past this
const TILT_SMOOTH = 5;      // higher = snappier

const probeRay = new THREE.Ray();
const probeOrigin = new THREE.Vector3();
const probeDown = new THREE.Vector3(0, -1, 0);

function groundHeightAt(x, y, z) {
    probeOrigin.set(x, y, z);
    probeRay.set(probeOrigin, probeDown);
    const hit = colGeo.boundsTree.raycastFirst(probeRay, THREE.DoubleSide);
    return hit ? hit.point.y : null;
}

function updateTilt(dt) {
    let target = 0;     // default: level out [air, flight, etc.]

    if (colGeo && animPhase === 'ground' && onGround) {
        const p = player.position;
        const sx = Math.sin(player.rotation.y) * SLOPE_HALF_LEN;
        const sz = Math.cos(player.rotation.y) * SLOPE_HALF_LEN;
        const rayY = p.y + 1.5;                        // start above the feet, shoot down

        const front = groundHeightAt(p.x + sx, rayY, p.z + sz);
        const back  = groundHeightAt(p.x - sx, rayY, p.z - sz);

        if (front !== null && back !== null) {
            // uphill [front higher] = nose up = negative X rotation
            target = -Math.atan2(front - back, SLOPE_HALF_LEN * 2);
            target = THREE.MathUtils.clamp(target, -MAX_TILT, MAX_TILT);
        }
    // diving nose down while flying
    } else if (mode === 'flying' && keys['Shift']) {
        target = MAX_TILT + 0.2;
    // climbing nose up while flying
    } else if (mode === 'flying' && keys[' ']) {
        target = -MAX_TILT;
    }

    player.rotation.x = THREE.MathUtils.damp(player.rotation.x, target, TILT_SMOOTH, dt);
}

function updateBank(dt) {
    const turn = (keys['ArrowRight'] ? 1 : 0) - (keys['ArrowLeft'] ? 1 : 0);
    const target = mode === 'flying' ? turn * MAX_TILT * 0.7 : 0;
    player.rotation.z = THREE.MathUtils.damp(player.rotation.z, target, TILT_SMOOTH, dt);
}

// INTRO STUFF + CLICK TO PLAY
// intro camera
const SPAWN = new THREE.Vector3(0, 13, 200);
const INTRO_START = new THREE.Vector3(0, 55, 260);
const INTRO_TIME = 3.5;

let intro = false;
let introT = 0;
let introLanding = false;

// black curtain!
const fade = document.createElement('div');
fade.style.cssText = 'position:fixed; inset:0; background:black; z-index:10; pointer-events:none; transition:opacity 2s;';
document.body.appendChild(fade);
let started = false;
fade.style.pointerEvents = 'auto';

const playButton = document.createElement('button');
playButton.textContent = 'Play!';
playButton.style.cssText = 'position:fixed; top:50%; left:50%; transform:translate(-50%,-50%); z-index:11; font-size:2rem; padding:12px 48px; cursor:pointer;';
document.body.appendChild(playButton);

// play starts intro
playButton.onclick = () => {
    listener.context.resume();
    started = true;
    intro = true;
    playButton.remove();
    fade.style.pointerEvents = 'none';
    music.play();
    oceanSound.play();
}

// INTRO CINEMATIC
function updateIntro(dt) {
    if (!started || !player || !colGeo) { // black until loading
        return;
    }

    if (introT === 0) {
        fade.style.opacity = 0;
        controls.enabled = false;
        setAction(playerFlyAction);
        camera.position.set(SPAWN.x, SPAWN.y + 4, SPAWN.z + 14);
    }

    introT += dt;
    const t = Math.min(introT / INTRO_TIME, 1);
    const ease = 1 - Math.pow(1 - t, 3);    // fast, then gentle

    player.position.lerpVectors(INTRO_START, SPAWN, ease);
    player.rotation.x = 0.5 * (1 - t);  // nose down, then levelling out

    if (t > 0.75 && !introLanding) {
        introLanding = true;
        startLanding(LAND_SPEED);
    }

    // camera waits & watches
    controls.target.copy(player.position).y += 1.5;
    camera.lookAt(controls.target);

    if (t === 1) {
        intro = false;
        controls.enabled = true;
        lastPlayerPos.copy(player.position);
        cameraStart = true;
    }
}

// ----------------------------------------------------
// Animation Loop
// ----------------------------------------------------
function animate() {

    requestAnimationFrame(animate);

    const delta = clock.getDelta();
    for (const mixer of mixers) {
        mixer.update(delta);
    }
    updatePickupProgress();

    const dt = Math.min(delta, 0.1);
    walkers.forEach(walker => updateWalker(walker, dt));

    const oceanLevel = -50;

    // Distance above the ocean
    const height = camera.position.y - oceanLevel;

    // Fade parameters
    const fadeStart = 25;
    const fadeEnd = 250;

    // Calculate volume
    const volume = (0.05 * THREE.MathUtils.clamp(1 - (height - fadeStart) / (fadeEnd - fadeStart), 0, 1));

    oceanSound.setVolume(volume);

    // player stuff
    if (player && !isPickingUp && !intro) {
        // turning
        if (keys['ArrowLeft'])  player.rotation.y += 2.5 * delta;
        if (keys['ArrowRight']) player.rotation.y -= 2.5 * delta;

        const forward = (keys['ArrowUp'] ? 1 : 0) - (keys['ArrowDown'] ? 1 : 0);
        const targetX = Math.sin(player.rotation.y) * forward;
        const targetZ = Math.cos(player.rotation.y) * forward;

        if (mode === 'walking') {  // walking
            velocity.x = targetX * playerSpeed;
            velocity.z = targetZ * playerSpeed;
            velocity.y -= GRAVITY * dt;
        } else {    // flying
            const climb = (keys[' '] ? 1 : 0) - (keys['Shift'] ? 1 : 0);
            velocity.x = THREE.MathUtils.damp(velocity.x, targetX * FLY_SPEED, 4, dt);
            velocity.z = THREE.MathUtils.damp(velocity.z, targetZ * FLY_SPEED, 4, dt);
            const verticalSpeed = climb < 0 ? DIVE_SPEED : climb * CLIMB_SPEED;
            velocity.y = THREE.MathUtils.damp(velocity.y, verticalSpeed, 6, dt);

            if (onGround && climb < 0) {
                mode = 'walking';   // hold Shift to land
                startLanding();
            }
        }

        if (colGeo) {                                       // wait for the map before moving
            player.position.addScaledVector(velocity, dt);
            player.position.y = Math.min(player.position.y, MAX_ALTITUDE);
            collide(dt);
            collideNPCs();
        }

        updateTilt(dt);
        updateBank(dt);

        // animation + sound
        const turning = keys['ArrowLeft'] || keys['ArrowRight'];
        const moving = forward !== 0 || !!turning;

        airTime = onGround ? 0 : airTime + dt;

        // jump phase stuff
        // hand off to free fall if the jump is over, or to ground if landed
        if (animPhase === 'jumpUp' && velocity.y <= 0) {
            startFreeFall();
        }
        // touched down after any free fall, landing clip
        if (animPhase === 'falling' && onGround) {
            startLanding(LAND_SPEED);
        }

        // walked off a ledge
        if (animPhase === 'ground' && mode === 'walking' && airTime > LEDGE_DELAY) {
            startFreeFall();
        }

        // walking
        if (animPhase === 'ground') {
            if (moving) {
                if (!walkingSound.isPlaying) {
                    walkingSound.play();
                }
            } else {
                walkingSound.stop();
            }
            const pureTurn = forward === 0 && turning;
            playerWalkAction.timeScale = (forward < 0 ? -1 : 1) * (pureTurn ? 0.5 : 1.5);

            // turn animations
            if (turning && mode === 'walking') {
                setAction(keys['ArrowLeft'] ? playerTurnLeftAction : playerTurnRightAction);
            } else {
                setAction(moving ? playerWalkAction : playerIdleAction);
            }
        // flying
        } else {
            walkingSound.stop();

            if (animPhase === 'flying') {
                // flapping while cruising, hovering while still
                if (animPhase === 'flying') {
                    playerHoverAction.setLoop(THREE.LoopRepeat, Infinity);
                    playerHoverAction.clampWhenFinished = false;
                }
                setAction(forward !== 0 ? playerFlyAction : playerHoverAction);
            }
        }
    }

    if (intro) {
        updateIntro(dt);
    } else {
        if (player) {
            updateCamera(dt);
        }
        controls.update();
    }

    for (const c of colliders) {
        c.debug.position.copy(c.object.position).y += c.height / 2;
    }
    renderer.render(scene, camera);
}

animate();
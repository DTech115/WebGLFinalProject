// TO ADD:
// - sfx
// - friendly dragosn chilling
// - funni transformation into toothless dance

// EXTRA GAMEPLAY PLAN:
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

// looped walking sounds for toothless
const walkingSound = new THREE.Audio(listener);
audioLoader.load("audio/walking.mp3", function(buffer) {
    walkingSound.setBuffer(buffer);
    walkingSound.setLoop(true);
    walkingSound.setVolume(0.8);
});
// looped flying sounds
const flyingSound = new THREE.Audio(listener);
audioLoader.load("audio/flying.mp3", function(buffer) {
    flyingSound.setBuffer(buffer);
    flyingSound.setLoop(true);
    flyingSound.setVolume(0.8);
});
// shoot sound
const shootSound = new THREE.Audio(listener);
audioLoader.load("audio/blast.mp3", function(buffer) {
    shootSound.setBuffer(buffer);
    shootSound.setVolume(0.2);
});
// hurt sound
const hurtSound = new THREE.Audio(listener);
audioLoader.load("audio/grunt.mp3", function(buffer) {
    hurtSound.setBuffer(buffer);
    hurtSound.setVolume(0.5);
});
// enemy attack sound
const hissSound = new THREE.Audio(listener);
audioLoader.load("audio/hiss.mp3", function(buffer) {
    hissSound.setBuffer(buffer);
    hissSound.setVolume(0.5);
});
// happy sound
const happySound = new THREE.Audio(listener);
audioLoader.load("audio/happy.mp3", function(buffer) {
    happySound.setBuffer(buffer);
    happySound.setVolume(0.5);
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
const mixers = [];
const keys = {};
let player;
const playerSpeed = 20;
let playerMixer;
let playerIdleAction;
let playerWalkAction;
let playerCurrentAction;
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
let playerHurtAction;
let playerFireAction;
let playerDefeatedAction;
let playerWinAction;
let defeated = false;
let victory = false;
const health = 5;
let animPhase = 'ground';  // 'ground', 'jumpUp', 'takeoff', 'flying', 'landing'
const SHOW_HITBOXES = false; 

// MAP
let colGeo = null;

// berk map placement so there's a collision mesh for the player to walk on
new GLTFLoader().load('models/berk.glb', gltf => {
    const berk = gltf.scene;
    scene.add(berk);
    berk.updateMatrixWorld(true);

    berk.traverse(o => {
    if (!o.isMesh) return;
    if (o.material.isMeshBasicMaterial) { // unlit, so lights do nothing to it
        o.material = new THREE.MeshStandardMaterial({
            map: o.material.map,
            color: o.material.color,
            vertexColors: o.material.vertexColors,
            transparent: o.material.transparent,
            alphaTest: o.material.alphaTest,
            side: o.material.side
        });
    }
    if (!o.geometry.attributes.normal) o.geometry.computeVertexNormals();
    o.castShadow = true;
    o.receiveShadow = true;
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
        const y = THREE.MathUtils.clamp(myY, o.y + radius, o.y + Math.max(radius, height, - radius));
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
    playerHurtAction = playerMixer.clipAction(gltf.animations[5]);
    playerFireAction = playerMixer.clipAction(gltf.animations[0]);
    playerDefeatedAction = playerMixer.clipAction(gltf.animations[7]);
    playerWinAction = playerMixer.clipAction(gltf.animations[13]);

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
        if (event.action === playerHurtAction && animPhase === 'hurt' || event.action === playerFireAction && animPhase === 'fire' ) {
            if (mode === 'flying') animPhase = 'flying';
            else if (onGround) animPhase = 'ground';
            else startFreeFall();
        } 
    });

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
});
// FRIENDLY DRAGONS
// hookfang
modelLoader.load('models/hookfang.glb', (gltf) => {
    const hookfang = gltf.scene;
    hookfang.position.set(-12, 17, 210);
    hookfang.scale.setScalar(7);
    hookfang.rotation.y = 2;
    scene.add(hookfang);
    addCollider(hookfang, 3, 4);

    const mixer = new THREE.AnimationMixer(hookfang);
    const action = mixer.clipAction(gltf.animations[19]);
    action.play();
    mixers.push(mixer);
});
// stormfly
modelLoader.load('models/cloud_jumper.glb', (gltf) => {
    const cloud_jumper = gltf.scene;
    cloud_jumper.position.set(-25, 20, 220);
    cloud_jumper.scale.setScalar(7);
    cloud_jumper.rotation.y = 2;
    scene.add(cloud_jumper);
    addCollider(cloud_jumper, 3, 4);

    const mixer = new THREE.AnimationMixer(cloud_jumper);
    const action = mixer.clipAction(gltf.animations[17]);
    action.play();
    mixers.push(mixer);
});

// ---------------------------
// ENEMY DRAGONS
// ---------------------------

const DRAGON_TYPES = [
    {
        file: 'models/screaming_death.glb',
        scale: 20,
        yaw: -0.5,
        hitbox: [10, 10],
        anims: { fly: 6, chase: 6, attack: 3, hurt: 5 },
        homes: [[0, 300, 300]]
    },
    {
        file: 'models/boneknapper.glb',
        scale: 7,
        yaw: -1.5,
        hitbox: [5, 5],
        anims: { fly: 4, chase: 5, attack: 0, hurt: 6 },
        homes: [[200, 50, 100]],
        recenter: true,
        offsetY: -10
    },
    {
    file: 'models/death_song.glb',
        scale: 100,
        yaw: -1.5,
        hitbox: [5, 5],
        anims: { fly: 9, chase: 12, attack: 0, hurt: 8 },
        homes: [[-200, 50, 50]],
        recenter: true,
        offsetY: -10
    },
    {
    file: 'models/change_wing.glb',
        scale: 8,
        yaw: -0.5,
        hitbox: [5, 5],
        anims: { fly: 9, chase: 12, attack: 0, hurt: 8 },
        homes: [[0, 450, 1500]],
        recenter: true,
        offsetY: -10
    }
]

// enemy model loader
DRAGON_TYPES.forEach(type => {
    modelLoader.load(type.file, gltf => {
        type.homes.forEach(h => spawnEnemy(gltf, type, new THREE.Vector3(...h)));
    });
});

const WANDER_RADIUS = 200
const ATTACK_REACH = 10;
const ATTACK_COOLDOWN = 0.8;
const ATTACK_SPEED = 1.5;
let flapBuffer = null;
audioLoader.load('audio/flying.mp3', buffer => flapBuffer = buffer);
const enemies = [];
let playerHits = 0;

function spawnEnemy(gltf, type, home) {
    const model = SkeletonUtils.clone(gltf.scene);
    model.scale.setScalar(type.scale);
    model.rotation.y = type.yaw;

    const body = new THREE.Group();

    // some dragons get anchored to the world radius, fix with this
    if (type.recenter) {
        model.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(model);
        const mid = box.getCenter(new THREE.Vector3());
        model.position.x -= mid.x;
        model.position.y -= box.min.y;
        model.position.z -= mid.z;
    }
    model.position.y += type.offsetY || 0;

    body.add(model);
    body.position.copy(home);
    scene.add(body);

    const mixer = new THREE.AnimationMixer(model);
    mixers.push(mixer);

    const actions = {};
    for (const key in type.anims) {
        actions[key] = mixer.clipAction(gltf.animations[type.anims[key]]);
    }
    const e = { body, home, actions, current: null, target: home.clone(), timer: 0, attackT: -1, cooldown: 0, hasHit: false, hp: 3, dying: false, hurtT: 0, collider: addCollider(body, ...type.hitbox) };
    playEnemy(e, 'fly');

    e.sound = new THREE.PositionalAudio(listener);
    e.sound.setLoop(true);
    e.sound.setRefDistance(20);
    e.sound.setVolume(0.8);
    e.sound.setPlaybackRate(1.1 + Math.random() * 0.3);
    body.add(e.sound);

    enemies.push(e);
}

function playEnemy(e, name, once = false) {
    const next = e.actions[name];
    if (e.current !== next) e.current?.fadeOut(0.2);
    else if (!once && next.loop === THREE.LoopRepeat) return;
    next.reset().setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, Infinity);
    next.clampWhenFinished = once;
    next.fadeIn(0.2).play();
    e.current = next;
}

const toTarget = new THREE.Vector3();
const prey = new THREE.Vector3();

function updateEnemy(e, dt) {
    if (e.hurtT > 0) {
        if (e.sound.isPlaying) e.sound.stop();
    } else if (started && flapBuffer && !e.sound.isPlaying) {
        if (!e.sound.buffer) e.sound.setBuffer(flapBuffer);
        e.sound.play();
    }
    if (e.hurtT > 0) {
        e.hurtT -= dt;
        if (e.dying) {
            e.body.position.y -= 8 * dt;
            if (e.hurtT <= 0) {
                scene.remove(e.body);
                enemies.splice(enemies.indexOf(e), 1);

                score ++;
                setScore(score);
            }
        }
        return;
    }
    const pos = e.body.position;
    prey.copy(player.position).y += RADIUS + FOOT_LIFT;
    const capsuleHalfSegment = Math.max(0, e.collider.height - e.collider.radius * 2) / 2;
    const closestY = THREE.MathUtils.clamp(
        prey.y,
        pos.y - capsuleHalfSegment,
        pos.y + capsuleHalfSegment
    );
    const gap = Math.hypot(prey.x - pos.x, prey.y - closestY, prey.z - pos.z)
                - e.collider.radius - RADIUS;

    const hunting = !defeated && player.position.distanceTo(e.home) < WANDER_RADIUS;
    e.cooldown -= dt;

    if (e.attackT < 0 && hunting && gap < ATTACK_REACH && e.cooldown <= 0) {
        e.attackT = 0;
        e.hasHit = false;
        playEnemy(e, 'attack', true);
        hissSound.play();
    }

    let speed = 0;

    if (e.attackT >= 0) {
        const length = e.actions.attack.getClip().duration / ATTACK_SPEED;
        e.attackT += dt;
        if (!e.hasHit && e.attackT >= length / 2) {
            e.hasHit = true;
            if (gap < ATTACK_REACH + 1) {
                hurtPlayer();
            }
        }
        if (e.attackT >= length) { e.attackT = -1; e.cooldown = ATTACK_COOLDOWN; }
        toTarget.copy(prey).sub(pos);

    } else if (hunting) {
        playEnemy(e, 'chase');
        toTarget.copy(prey).sub(pos);
        toTarget.y -= e.collider.height / 2;
        speed = gap > ATTACK_REACH * 0.5 ? 50 : 0;      // slow, menacing approach
    
    } else {
        playEnemy(e, 'fly');
        e.timer -= dt;
        if (e.timer <= 0 || pos.distanceTo(e.target) < 8) {
            e.target.randomDirection().multiplyScalar(Math.random() * WANDER_RADIUS);
            e.target.y *= 0.2;                            // keep it mostly level
            e.target.add(e.home);
            e.timer = 6;
        }
        toTarget.copy(e.target).sub(pos);
        speed = 15;
    }

    // turn smoothly, then fly
    const diff = Math.atan2(toTarget.x, toTarget.z) - e.body.rotation.y;
    e.body.rotation.y += Math.atan2(Math.sin(diff), Math.cos(diff)) * (1 - Math.exp(-3 * dt));
    pos.x += Math.sin(e.body.rotation.y) * speed * dt;
    pos.z += Math.cos(e.body.rotation.y) * speed * dt;
    if (speed) pos.y += THREE.MathUtils.clamp(toTarget.y, -speed * dt, speed * dt);
}

// PLASMA BLAST
let fireModel;
const fireballs = [];
let lastShot = 0;
const FIRE_SPEED = 70;
const FIRE_COOLDOWN = 800;

modelLoader.load('models/blast.glb', gltf => {
    fireModel = gltf.scene;
    fireModel.traverse(o => {
        if (o.isMesh) {
            o.material = new THREE.MeshBasicMaterial({
                color: 0xb066ff,                   // plasma purple
                transparent: true,
                blending: THREE.AdditiveBlending,
                depthWrite: false
            });
        }
    });
});
function shoot() {
    if (animPhase === 'hurt') {
        return;
    }
    if (!player || !fireModel || intro) {
        return;
    }
    if (performance.now() - lastShot < FIRE_COOLDOWN) {
        return;
    }
    lastShot = performance.now();
    animPhase = 'fire';
    walkingSound.stop();
    playOnce(playerFireAction, 2);
    shootSound.play();

    const dir = new THREE.Vector3(0, 0, 1).applyQuaternion(player.quaternion);
    const start = player.position.clone().addScaledVector(dir, 6);
    start.y += 1;                              // mouth height

    // aim assist: pick the dragon closest to where he's facing
    let best = 0.97;                           // closer to 1 = stricter
    const aim = dir.clone();
    for (const e of enemies) {
        if (e.dying) continue;
        const to = e.body.position.clone();
        to.y += e.collider.height / 2;
        to.sub(start);
        if (to.length() > 200) continue;
        to.normalize();
        if (to.dot(dir) > best) { best = to.dot(dir); aim.copy(to); }
    }

    
    const ball = new THREE.Group();
    const model = fireModel.clone();
    model.scale.setScalar(0.001);                  // tune size
    model.rotation.x = -Math.PI / 2;
    ball.add(model);
    ball.position.copy(start);
    ball.lookAt(start.clone().add(aim));
    scene.add(ball);
    fireballs.push({ ball, dir: aim, life: 3 });
}

const fireRay = new THREE.Ray();

function updateFireballs(dt) {
    for (let i = fireballs.length - 1; i >= 0; i--) {
        const f = fireballs[i];
        const pos = f.ball.position;
        const step = FIRE_SPEED * dt;

        let gone = (f.life -= dt) <= 0;

        // did it smack into Berk?
        if (colGeo) {
            fireRay.set(pos, f.dir);
            const wall = colGeo.boundsTree.raycastFirst(fireRay, THREE.DoubleSide);
            if (wall && wall.distance <= step) gone = true;
        }

        pos.addScaledVector(f.dir, step);

        // did it smack into a dragon?
        for (const e of enemies) {
            if (gone || e.dying) continue;
            const { radius, height } = e.collider;
            const base = e.body.position;
            const y = THREE.MathUtils.clamp(pos.y, base.y + radius,
                                            base.y + Math.max(radius, height - radius));
            if (Math.hypot(pos.x - base.x, pos.y - y, pos.z - base.z) < radius + 2) {
                damageEnemy(e);
                gone = true;
            }
        }

        if (gone) {
            scene.remove(f.ball);
            fireballs.splice(i, 1);
        }
    }
}

window.addEventListener('keydown', ev => {
    if (ev.code === 'KeyF' && !ev.repeat) shoot();
});

// HURT THEM
function damageEnemy(e) {
    if (e.dying) {
        return;
    }

    e.attackT = -1; // interrupts their attack
    e.cooldown = 1;
    e.hurtT = e.actions.hurt.getClip().duration;
    playEnemy(e, 'hurt', true);


    if (--e.hp <= 0) {
        e.dying = true;
        colliders.splice(colliders.indexOf(e.collider), 1);
    }
}
// HURT YOU
function hurtPlayer() {
    if (defeated) {
        return;
    }
    if (++playerHits >= health) {
        return defeatPlayer();
    }
    
    setHP((health - playerHits));
    animPhase = 'hurt';
    walkingSound.stop();
    playOnce(playerHurtAction, 0.5);
    hurtSound.play();
}

function defeatPlayer() {
    if (isSilly) {
        toggleSilly();
    }
    defeated = true;
    animPhase = 'defeated'
    mode = 'walking';
    walkingSound.stop();
    controls.enabled = false;
    setAction(playerDefeatedAction);
    setMessage('Toothless was defeated!');
}

function winGame() {
    victory = true;
    defeated = true;  // for input lockout
    animPhase = 'won';
    mode = 'walking';
    
    if (!isSilly) {
        setAction(playerWinAction);
    }
    walkingSound.stop();
    controls.enabled = false;
    setMessage('YOU DID IT!');
}


window.addEventListener(
    'keydown',
    (e) => {
        if (defeated || intro || e.key !== ' ' || e.repeat) {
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


function setScore(score) {
    document.getElementById("score").innerHTML = score;
}
function setMessage(text) {
    document.getElementById("message").innerHTML = text;
}
function setHP(hp) {
    document.getElementById("hp").innerHTML = hp;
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
    setMessage('Dragons defeated:');
    setScore(score)
    setHP(health);
    happySound.play();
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

    const dt = Math.min(delta, 0.1);

    if (player && !intro) {
        enemies.forEach(e => updateEnemy(e, dt));
        updateFireballs(dt);
    }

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
    if (player && !intro && !defeated) {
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

    if (player && score >= 4 && !defeated) {
        winGame();
    }

    // floats down on defeat
    if (defeated && !victory && colGeo) {
        const p = player.position;
        const ground = groundHeightAt(p.x, p.y + 1.5, p.z) ?? -50;
        p.y = Math.max(ground, p.y - 8 * dt);
        player.rotation.x = THREE.MathUtils.damp(player.rotation.x, 0, TILT_SMOOTH, dt);
        player.rotation.z = THREE.MathUtils.damp(player.rotation.z, 0, TILT_SMOOTH, dt);
    }

    const flapping = mode === 'flying' && !defeated && animPhase !== 'hurt';

    if (flapping && !flyingSound.isPlaying && flyingSound.buffer) {
        flyingSound.play();
    } else if (!flapping && flyingSound.isPlaying) {
        flyingSound.stop();
    }

    if (intro) {
        updateIntro(dt);
    } else {
        if (player) {
            updateCamera(dt);
        }
        controls.update();
    }

    // for (const c of colliders) {
    //     c.debug.position.copy(c.object.position).y += c.height / 2;
    // }

    if (isSilly) {
        silly.position.copy(player.position);
    }

    renderer.render(scene, camera);
}

// TOOTHLESS DANCE TRANSFORMATION
let silly;
let isSilly = false;

modelLoader.load('models/toothless_dance.glb', gltf => {
    silly = gltf.scene;
    silly.rotation.z = -0.7;
    silly.rotation.y = 1.5;
    // silly.rotation.x = 2;
    silly.scale.setScalar(5);
    silly.visible = false;
    scene.add(silly);

    const mixer = new THREE.AnimationMixer(silly);
    mixer.clipAction(gltf.animations[0]).play();
    mixers.push(mixer);
});

const sillyMusic = new THREE.Audio(listener);
audioLoader.load('audio/toothless.mp3', buffer => {
    sillyMusic.setBuffer(buffer);
    sillyMusic.setLoop(true);
    sillyMusic.setVolume(2);
});

function toggleSilly() {
    if (!player || !silly) return;
    isSilly = !isSilly;
    silly.visible = isSilly;
    player.visible = !isSilly;

    if (isSilly) {
        music.pause();
        sillyMusic.play();
    } else {
        sillyMusic.stop();
        music.play();
    }
}

window.addEventListener('keydown', ev => {
    if (ev.key === '0' && !ev.repeat && started && !defeated) toggleSilly();
});

animate();
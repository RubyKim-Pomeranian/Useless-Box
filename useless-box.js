import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

// =====================================================================
//  Useless Box — 스위치를 켜면 팔이 뚜껑을 밀고 나와 레버를 끝까지 밀어 끈 뒤 들어갑니다.
//  스위치를 클릭하세요. 다시 클릭하면 직접 끌 수도 있습니다. (드래그: 시점 회전)
//  5초 안에 10~20번(매번 무작위) 넘게 건드리면 화가 나서 레버를 부숴 버리고, 그 뒤로는 반응하지 않습니다.
// =====================================================================

// ── 기본 장면 ────────────────────────────────────────────────────────
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xe8e2d8);

const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 100);
camera.position.set(3.6, 3.0, 4.4);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
document.body.appendChild(renderer.domElement);

const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 0.9, 0);
controls.enableDamping = true;
controls.minDistance = 3;
controls.maxDistance = 12;
controls.maxPolarAngle = Math.PI * 0.48;   // 바닥 아래로는 못 내려가게
controls.update();

scene.add(new THREE.HemisphereLight(0xffffff, 0xb8a990, 1.2));
const sun = new THREE.DirectionalLight(0xffffff, 2.2);
sun.position.set(4, 7, 3);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 1, far: 20 });
sun.shadow.bias = -0.0005;
scene.add(sun);

const floor = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), new THREE.MeshStandardMaterial({ color: 0xe0d8cc, roughness: 1 }));
floor.rotation.x = -Math.PI / 2;
floor.receiveShadow = true;
scene.add(floor);

// ── 치수 (단위: three.js 1 = 약 10cm) ────────────────────────────────
const deg = THREE.MathUtils.degToRad;
const W = 2, H = 1.4, D = 2, T = 0.08;              // 상자 가로·높이·깊이·판 두께
const LID_EDGE = 0.6;                               // 뚜껑: 뒤쪽 z = -1 ~ 0.6, 그 앞은 고정된 윗판
const LEVER_PIVOT = new THREE.Vector3(0, H + 0.08, 0.75);
const LEVER_LENGTH = 0.4;
const LEVER_ON = -0.3, LEVER_OFF = 0.3;             // 레버 기울기: 뒤로 = 켜짐, 앞으로 = 꺼짐
const ARM_PIVOT = new THREE.Vector3(0, 1.0, 0.1);   // 팔이 도는 축 (상자 안)
const ARM_LENGTH = 0.92, TIP_RADIUS = 0.08;
const ARM_REST = deg(-140);                         // 상자 안에 누워 있는 각도
const ARM_PUSH = deg(40);                           // 레버를 미는 쪽 끝 각도 (36° 근처에서 스위치가 꺼짐)
const ARM_SAFE = deg(-80);                          // 손끝이 아직 상자 안인 마지막 각도 — 여기까지 오는 동안 뚜껑이 다 열림
const LID_OPEN = deg(55);
const ARM_SPEED = 18.0;                              // 팔의 기본 회전 속도(rad/초)

// ── 상자 ─────────────────────────────────────────────────────────────
const wood = new THREE.MeshStandardMaterial({ color: 0xc99a6b, roughness: 0.75 });
const metal = new THREE.MeshStandardMaterial({ color: 0xc8ccd2, metalness: 0.9, roughness: 0.25 });
const darkMetal = new THREE.MeshStandardMaterial({ color: 0x2b2d31, metalness: 0.6, roughness: 0.4 });

function part(geometry, material, x = 0, y = 0, z = 0) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}
const panel = (w, h, d, x, y, z, material = wood) => part(new THREE.BoxGeometry(w, h, d), material, x, y, z);

const wallH = H - 2 * T;   // 바닥판과 윗판 사이 벽 높이
scene.add(
  panel(W, T, D, 0, T / 2, 0),                                          // 바닥
  panel(W, wallH, T, 0, H / 2, D / 2 - T / 2),                          // 앞
  panel(W, wallH, T, 0, H / 2, -D / 2 + T / 2),                         // 뒤
  panel(T, wallH, D - 2 * T, -W / 2 + T / 2, H / 2, 0),                 // 왼쪽
  panel(T, wallH, D - 2 * T, W / 2 - T / 2, H / 2, 0),                  // 오른쪽
  panel(W, T, D / 2 - LID_EDGE, 0, H - T / 2, (LID_EDGE + D / 2) / 2),  // 고정된 윗판 (스위치 자리)
);

// 뚜껑: 뒤쪽 모서리를 축으로 회전
const lidHinge = new THREE.Group();
lidHinge.position.set(0, H, -D / 2);
const lidDepth = LID_EDGE + D / 2 - 0.006;   // 앞쪽에 얇은 틈
lidHinge.add(panel(W, T, lidDepth, 0, -T / 2, lidDepth / 2));
scene.add(lidHinge);
for (const x of [-0.6, 0.6]) {
  const hinge = part(new THREE.CylinderGeometry(0.04, 0.04, 0.3, 12), metal, x, H, -D / 2);
  hinge.rotation.z = Math.PI / 2;
  scene.add(hinge);
}

// 스위치: 받침 + 고리 + 레버(축은 받침 위)
const base = panel(0.34, 0.08, 0.14, 0, H + 0.04, LEVER_PIVOT.z, darkMetal);
const collar = part(new THREE.CylinderGeometry(0.065, 0.065, 0.05, 20), metal, 0, H + 0.105, LEVER_PIVOT.z);
const leverHinge = new THREE.Group();
leverHinge.position.copy(LEVER_PIVOT);
const leverRod = part(new THREE.CylinderGeometry(0.025, 0.035, LEVER_LENGTH, 16), metal, 0, LEVER_LENGTH / 2, 0);
const knob = part(new THREE.SphereGeometry(0.055, 20, 12), metal, 0, LEVER_LENGTH, 0);
leverHinge.add(leverRod, knob);
// 레버가 가늘어서 누르기 쉽도록 보이지 않는 클릭 영역
const hitArea = new THREE.Mesh(
  new THREE.BoxGeometry(0.45, 0.55, 0.55),
  new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }),
);
hitArea.position.set(0, H + 0.27, LEVER_PIVOT.z);
scene.add(base, collar, leverHinge, hitArea);
const switchParts = [base, collar, leverRod, knob, hitArea];   // 클릭 판정 대상

// 켜짐 표시등
const ledMaterial = new THREE.MeshStandardMaterial({ color: 0x551111, emissive: 0xff2a2a, emissiveIntensity: 0 });
scene.add(part(new THREE.SphereGeometry(0.04, 16, 10), ledMaterial, 0.55, H + 0.015, 0.8));

// 레버가 부서진 뒤 남는 그루터기 + 부서질 때 번쩍이는 빛 (평소엔 안 보임)
const stump = part(new THREE.CylinderGeometry(0.03, 0.035, 0.07, 10), darkMetal, 0, LEVER_PIVOT.y + 0.035, LEVER_PIVOT.z);
stump.visible = false;
const flash = new THREE.PointLight(0xffaa55, 0, 3);
flash.position.set(0, LEVER_PIVOT.y + 0.1, LEVER_PIVOT.z);
scene.add(stump, flash);

// 팔: 축(ARM_PIVOT)에서 위로 뻗은 막대 + 둥근 손끝
const armMaterial = new THREE.MeshStandardMaterial({ color: 0xe6e6e6, roughness: 0.45 });
const arm = new THREE.Group();
arm.position.copy(ARM_PIVOT);
const axle = part(new THREE.CylinderGeometry(0.07, 0.07, 0.3, 16), darkMetal);
axle.rotation.z = Math.PI / 2;
arm.add(
  part(new THREE.BoxGeometry(0.16, ARM_LENGTH, 0.12), armMaterial, 0, ARM_LENGTH / 2, 0),
  part(new THREE.SphereGeometry(TIP_RADIUS, 20, 12), armMaterial, 0, ARM_LENGTH, 0),
  axle,
);
scene.add(arm);

// ── 안내 문구 · 효과음 ────────────────────────────────────────────────
const hint = document.createElement('div');
hint.textContent = 'Click the switch';
Object.assign(hint.style, {
  position: 'fixed', left: '50%', bottom: '28px', transform: 'translateX(-50%)',
  padding: '8px 18px', borderRadius: '999px', background: 'rgba(30, 30, 30, 0.75)',
  color: '#fff', font: '14px/1.2 system-ui, sans-serif', pointerEvents: 'none',
});
document.body.appendChild(hint);
const LINES = ['Hey!', 'Stop it.', 'Again?', 'Seriously?', 'I said no.', '...', 'I can do this all day.'];
let turnedOffCount = 0;

// 레버를 당긴 횟수 (왼쪽 위)
const counter = document.createElement('div');
const counterLabel = document.createElement('div');
const counterValue = document.createElement('div');
counterLabel.textContent = 'LEVER PULLED';
counterValue.textContent = '0';
counter.append(counterLabel, counterValue);
Object.assign(counter.style, {
  position: 'fixed', left: '20px', top: '16px', minWidth: '110px', padding: '10px 16px',
  borderRadius: '12px', background: 'rgba(30, 30, 30, 0.75)', color: '#fff',
  font: '14px/1.1 system-ui, sans-serif', textAlign: 'center', pointerEvents: 'none',
});
Object.assign(counterLabel.style, { fontSize: '11px', letterSpacing: '0.12em', opacity: '0.7' });
Object.assign(counterValue.style, { fontSize: '34px', fontWeight: '700', marginTop: '4px' });
document.body.appendChild(counter);
let pullCount = 0;

function countPull() {
  pullCount++;
  counterValue.textContent = pullCount;
  counterValue.animate([{ transform: 'scale(1.35)' }, { transform: 'scale(1)' }], { duration: 200, easing: 'ease-out' });
}

// 후원 안내 (횟수 아래). DONATE_URL에 후원 페이지 주소를 넣으면 'Donate' 버튼이 생깁니다.
const DONATE_URL = '';
const donation = document.createElement('div');
const donationTitle = document.createElement('div');
const donationLine1 = document.createElement('div');
const donationLine2 = document.createElement('div');
donationTitle.textContent = 'DONATIONS WELCOME';
donationLine1.textContent = 'more actions, more interactions';
donationLine2.textContent = 'required ROG RTX 5090 Astral(Dhahab), not LC';
donation.append(donationTitle, donationLine1, donationLine2);
Object.assign(donation.style, {
  position: 'fixed', left: '20px', top: '100px', maxWidth: '340px', padding: '12px 16px',
  borderRadius: '12px', border: '1px solid rgba(212, 175, 55, 0.6)',
  background: 'linear-gradient(135deg, rgba(25, 22, 15, 0.92), rgba(60, 48, 18, 0.92))',
  color: '#f3e6c0', font: '13px/1.45 system-ui, sans-serif', pointerEvents: 'none',
  boxShadow: '0 6px 20px rgba(0, 0, 0, 0.25)',
});
Object.assign(donationTitle.style, { fontSize: '11px', letterSpacing: '0.12em', color: '#d4af37', marginBottom: '4px' });
Object.assign(donationLine2.style, { fontWeight: '700', color: '#ffd76a' });
if (DONATE_URL) {
  const button = document.createElement('a');
  button.href = DONATE_URL;
  button.target = '_blank';
  button.rel = 'noopener';
  button.textContent = 'Donate →';
  Object.assign(button.style, {
    display: 'inline-block', marginTop: '8px', padding: '5px 12px', borderRadius: '999px',
    background: '#d4af37', color: '#1a1408', fontWeight: '700', textDecoration: 'none',
  });
  donation.append(button);
  donation.style.pointerEvents = 'auto';
}
document.body.appendChild(donation);

let audio = null;
function sound(from, to, duration, volume = 0.12, type = 'square') {
  audio ??= new AudioContext();
  const t = audio.currentTime;
  const osc = audio.createOscillator();
  const gain = audio.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(from, t);
  osc.frequency.exponentialRampToValueAtTime(to, t + duration);
  gain.gain.setValueAtTime(volume, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + duration);
  osc.connect(gain).connect(audio.destination);
  osc.start(t);
  osc.stop(t + duration);
}
const clickSound = () => sound(1800, 300, 0.04);
const thudSound = () => sound(140, 50, 0.12, 0.25, 'sine');
function crashSound() {
  audio ??= new AudioContext();
  const buffer = audio.createBuffer(1, audio.sampleRate * 0.35, audio.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) ** 3;   // 잦아드는 잡음
  const noise = audio.createBufferSource();
  const gain = audio.createGain();
  noise.buffer = buffer;
  gain.gain.value = 0.5;
  noise.connect(gain).connect(audio.destination);
  noise.start();
  sound(1200, 160, 0.35, 0.15, 'sawtooth');   // 금속이 부러지는 '쨍'
}

// ── 상태 ─────────────────────────────────────────────────────────────
let switchOn = false;
let leverAngle = LEVER_OFF;
let lidAngle = 0;
let armAngle = ARM_REST;
let phase = 'idle';   // 'idle' 쉬는 중 · 'out' 나가서 레버 밀기 · 'back' 돌아가기 · 'rage' 화남 · 'dead' 고장
let speed = 1;        // 움직일 때마다 아주 조금씩 달라지는 속도 배율

const randomSpeed = () => THREE.MathUtils.randFloat(0.9, 1.1);   // ±10%

// 연타 감지: RAGE_WINDOW 안에 RAGE_LIMIT번 건드리면 화남
const RAGE_LIMIT = THREE.MathUtils.randInt(10, 20);
const RAGE_WINDOW = 5000;   // ms
const recentClicks = [];

// 화난 동작 순서: 튀어나옴 → 노려봄 → 뒤로 젖힘 → 내려침(레버 부서짐) → 멈칫 → 천천히 들어감
const RAGE_STEPS = [
  { to: deg(5), speed: 10 },
  { wait: 0.35 },
  { to: deg(-25), speed: 3 },
  { to: deg(42), speed: 30, hit: true },
  { wait: 0.6 },
  { to: ARM_REST, speed: 2 },
];
let rageStep = 0;
let rageWait = 0;
let leverBroken = false;
let ledFlicker = 0;          // 부서진 뒤 표시등이 지직거리는 남은 시간(초)
const debris = [];           // 날아가는 조각들 { object, velocity, spin, radius, lie }

// value를 target 쪽으로 maxStep만큼 이동 (모터처럼 일정한 속도, 도착하면 정확히 target)
const approach = (value, target, maxStep) =>
  Math.abs(target - value) <= maxStep ? target : value + Math.sign(target - value) * maxStep;

// 손끝(구)이 레버를 앞으로 밀어낸 각도. 손끝이 레버에 닿지 않으면 -Infinity
function pushedLeverAngle() {
  const dy = ARM_PIVOT.y + ARM_LENGTH * Math.cos(armAngle) - LEVER_PIVOT.y;
  const dz = ARM_PIVOT.z + ARM_LENGTH * Math.sin(armAngle) - LEVER_PIVOT.z;
  const dist = Math.hypot(dy, dz);
  const touch = TIP_RADIUS + 0.03;   // 손끝 반지름 + 레버 반지름
  if (dy < 0 || dist > LEVER_LENGTH + touch) return -Infinity;
  return Math.atan2(dz, dy) + Math.asin(Math.min(1, touch / dist));
}

// ── 화나면: 레버 부수기 ──────────────────────────────────────────────
function startRage() {
  phase = 'rage';
  rageStep = 0;
  rageWait = 0;
  switchOn = false;
  hint.textContent = "THAT'S IT.";
  renderer.domElement.style.cursor = '';
}

function nextRageStep() {
  rageStep++;
  rageWait = 0;
  if (rageStep >= RAGE_STEPS.length) phase = 'dead';   // 끝 — 이제 아무 반응 없음
}

function updateRage(dt) {
  const step = RAGE_STEPS[rageStep];
  if ('wait' in step) {
    rageWait += dt;
    if (rageWait >= step.wait) nextRageStep();
    return;
  }
  armAngle = approach(armAngle, step.to, step.speed * dt);
  // 손끝이 레버에 닿는 순간 부서짐 (혹시 못 맞혔어도 내려치기가 끝나면 부서짐)
  if (step.hit && !leverBroken && (pushedLeverAngle() >= leverAngle || armAngle === step.to)) breakLever();
  if (armAngle === step.to) nextRageStep();
}

function breakLever() {
  leverBroken = true;

  // 막대 + 손잡이를 떼어 내서, 무게중심을 기준으로 도는 그룹으로 옮겨 날려 보냄
  leverHinge.updateWorldMatrix(true, false);
  const flying = new THREE.Group();
  flying.position.set(0, LEVER_LENGTH / 2, 0).applyMatrix4(leverHinge.matrixWorld);
  flying.quaternion.copy(leverHinge.quaternion);
  leverRod.position.set(0, 0, 0);
  knob.position.set(0, LEVER_LENGTH / 2, 0);
  flying.add(leverRod, knob);
  scene.add(flying);
  const { randFloat, randFloatSpread } = THREE.MathUtils;
  debris.push({
    object: flying,
    velocity: new THREE.Vector3(randFloat(1.2, 1.7), 2.4, randFloat(0.4, 0.8)),   // 위로 튀어 → 상자 앞 오른쪽 바닥 (기본 시점에서 보이는 곳)
    spin: new THREE.Vector3(12, randFloatSpread(6), randFloatSpread(8)),
    radius: 0.055,
    lie: true,                                                    // 멈추면 바닥에 눕힘
  });

  // 작은 파편들
  for (let i = 0; i < 10; i++) {
    const bit = part(new THREE.BoxGeometry(0.035, 0.035, 0.035), i % 2 ? metal : darkMetal, 0, LEVER_PIVOT.y + 0.03, LEVER_PIVOT.z);
    scene.add(bit);
    debris.push({
      object: bit,
      velocity: new THREE.Vector3(randFloat(-0.6, 2.2), randFloat(1.5, 3.0), randFloat(0.6, 1.8)),
      spin: new THREE.Vector3(randFloatSpread(20), randFloatSpread(20), randFloatSpread(20)),
      radius: 0.018,
    });
  }

  stump.visible = true;
  flash.intensity = 4;
  ledFlicker = 1.2;
  crashSound();
  hint.textContent = 'Broken. Happy now?';
  // 부서지고 나면 후원 안내가 금빛으로 계속 반짝임
  donation.animate(
    [{ boxShadow: '0 0 0 0 rgba(212, 175, 55, 0.8)' }, { boxShadow: '0 0 0 14px rgba(212, 175, 55, 0)' }],
    { duration: 1200, iterations: Infinity },
  );
}

const LYING = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0));   // 막대가 바닥에 누운 자세
const axis = new THREE.Vector3();
function updateDebris(dt) {
  for (const d of debris) {
    const p = d.object.position;
    if (d.resting) {
      if (d.lie) {   // 멈춘 뒤 스르르 눕기
        d.object.quaternion.slerp(LYING, Math.min(1, 10 * dt));
        p.y = THREE.MathUtils.lerp(p.y, d.radius, Math.min(1, 10 * dt));
      }
      continue;
    }
    d.velocity.y -= 9.8 * dt;   // 중력
    p.addScaledVector(d.velocity, dt);
    d.object.rotation.x += d.spin.x * dt;
    d.object.rotation.y += d.spin.y * dt;
    d.object.rotation.z += d.spin.z * dt;

    const onBox = Math.abs(p.x) < W / 2 && Math.abs(p.z) < D / 2;   // 상자 윗면 위인지
    // 막대는 서 있을수록 끝이 아래로 내려가므로, 기울기만큼 바닥에서 띄움
    const tilt = d.lie ? Math.abs(axis.set(0, 1, 0).applyQuaternion(d.object.quaternion).y) : 0;
    const groundY = (onBox ? H : 0) + d.radius + tilt * (LEVER_LENGTH / 2);
    if (p.y < groundY) {
      p.y = groundY;
      d.velocity.y *= -0.35;   // 튕기기
      d.velocity.x *= 0.6;
      d.velocity.z *= 0.6;
      d.spin.multiplyScalar(0.5);
      if (d.velocity.length() < 0.3) d.resting = true;
    }
  }
}

function update(dt) {
  // 1) 팔: 나가서(out) 레버를 끝(ARM_PUSH)까지 민 다음에야 돌아감(back)
  if (phase === 'out') {
    armAngle = approach(armAngle, ARM_PUSH, ARM_SPEED * speed * dt);
    if (armAngle === ARM_PUSH) {
      phase = 'back';
      speed = randomSpeed();
    }
  } else if (phase === 'back') {
    armAngle = approach(armAngle, ARM_REST, ARM_SPEED * speed * dt);
    if (armAngle === ARM_REST) phase = 'idle';
  } else if (phase === 'rage') {
    updateRage(dt);
  }

  // 2) 뚜껑: 팔이 상자 안에서 올라오는 만큼 열리고, 내려가는 만큼 닫힘 (팔이 밀어 여는 느낌)
  const wasOpen = lidAngle > 0;
  const lift = THREE.MathUtils.clamp((armAngle - ARM_REST) / (ARM_SAFE - ARM_REST), 0, 1);
  lidAngle = LID_OPEN * (1 - (1 - lift) ** 2);
  if (wasOpen && lidAngle === 0) thudSound();

  // 3) 레버: 켜져 있으면 손끝에 밀려 넘어가고, 가운데(0)를 넘으면 '탁' 꺼짐
  //    (켜는 순간 레버가 OFF→ON으로 넘어가는 중에는 각도가 잠깐 0 이상이므로,
  //     레버 각도가 아니라 '손끝이 민 각도'로 꺼짐을 판단해야 바로 꺼지지 않음)
  if (switchOn) {
    const pushed = pushedLeverAngle();
    leverAngle = Math.max(approach(leverAngle, LEVER_ON, 25 * dt), pushed);
    if (pushed >= 0) {
      switchOn = false;
      clickSound();
      hint.textContent = LINES[Math.min(turnedOffCount++, LINES.length - 1)];
    }
  } else {
    leverAngle = approach(leverAngle, LEVER_OFF, 25 * dt);
  }

  // 4) 부서진 조각 · 섬광
  updateDebris(dt);
  flash.intensity = Math.max(0, flash.intensity - 20 * dt);

  // 5) 화면에 반영
  lidHinge.rotation.x = -lidAngle;
  arm.rotation.x = armAngle;
  leverHinge.rotation.x = leverAngle;
  if (phase === 'rage' && !leverBroken) {
    ledMaterial.emissiveIntensity = Math.floor(performance.now() / 80) % 2 ? 3 : 0;   // 화나서 빠르게 깜빡
  } else if (ledFlicker > 0) {
    ledFlicker -= dt;
    ledMaterial.emissiveIntensity = Math.random() < 0.5 ? 3 : 0;                     // 부서진 뒤 지직거림
  } else {
    ledMaterial.emissiveIntensity = switchOn ? 2 : 0;
  }
}

// ── 스위치 클릭 ──────────────────────────────────────────────────────
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
const down = new THREE.Vector2();

function hitsSwitch(event) {
  pointer.set((event.clientX / window.innerWidth) * 2 - 1, -(event.clientY / window.innerHeight) * 2 + 1);
  raycaster.setFromCamera(pointer, camera);
  return raycaster.intersectObjects(switchParts).length > 0;
}

renderer.domElement.addEventListener('pointerdown', (event) => down.set(event.clientX, event.clientY));
renderer.domElement.addEventListener('pointerup', (event) => {
  if (phase === 'rage' || phase === 'dead') return;   // 화났거나 고장 나면 더 이상 반응 없음
  if (down.distanceTo(new THREE.Vector2(event.clientX, event.clientY)) > 5 || !hitsSwitch(event)) return;
  countPull();   // 레버를 건드릴 때마다 횟수 +1 (부서진 뒤에는 위에서 막혀서 안 셈)

  // 최근 5초 동안 건드린 횟수 세기
  const now = performance.now();
  recentClicks.push(now);
  while (now - recentClicks[0] > RAGE_WINDOW) recentClicks.shift();
  if (recentClicks.length >= RAGE_LIMIT) {
    startRage();
    return;
  }

  if (switchOn) {
    switchOn = false;                                // 직접 끄면 팔은 그냥 돌아감
    if (phase === 'out') phase = 'back';
  } else {
    if (pushedLeverAngle() > 0) return;              // 손가락이 막고 있으면 못 켬
    switchOn = true;
    phase = 'out';
    speed = randomSpeed();
  }
  clickSound();
});
renderer.domElement.addEventListener('pointermove', (event) => {
  const usable = phase !== 'rage' && phase !== 'dead';
  renderer.domElement.style.cursor = usable && hitsSwitch(event) ? 'pointer' : '';
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// ── 애니메이션 루프 ──────────────────────────────────────────────────
let last = 0;
renderer.setAnimationLoop((time) => {
  const dt = Math.min((time - last) / 1000, 0.05);
  last = time;
  update(dt);
  controls.update();
  renderer.render(scene, camera);
});

/* ============================================================
   Ohm — Ascent · prototype
   Scene assembly, the render loop, and the rail.
   ============================================================ */
import * as THREE from 'three';
import { EffectComposer }  from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass }      from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass }      from 'three/addons/postprocessing/OutputPass.js';

import { STATIONS, COLUMN, detectQuality, aheadOf, forwardAt } from './config.js';
import { Ascent } from './ascent.js';
import { createSky, DawnRig, createMist, createMotes } from './dawn.js';
import { buildScaffold, updateRings, updateLamp } from './scaffold.js';
import { createMandala, MANDALA } from './mandala.js';
import { clockString, dayListString, conflictNote } from './schedule-data.js';
import { createCairn } from './cairn.js';
import { createCrown, Arrival } from './crown.js';
import { savasanaPose, applyRest } from './savasana.js';
import { PRINCIPLES } from './principles-data.js';

const Q = detectQuality();

/* ---------------- renderer ---------------- */
const canvas = document.getElementById('scene');
let renderer;
try {
	renderer = new THREE.WebGLRenderer({ canvas, antialias: Q.tier !== 'low', powerPreference: 'high-performance' });
} catch (err) {
	document.getElementById('nowebgl').classList.add('show');
	document.getElementById('loader').style.display = 'none';
	throw err;
}
renderer.setPixelRatio(Math.min(window.devicePixelRatio, Q.pixelRatio));
renderer.setSize(Math.max(1, window.innerWidth), Math.max(1, window.innerHeight), false);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.84;

/* ---------------- scene ---------------- */
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.1, 2000);

const sky = createSky(900);
scene.add(sky);

const dawn = new DawnRig(scene, renderer, sky);

const { group: scaffold, rings, lamp, lampGlobe } = buildScaffold();
scene.add(scaffold);

const mist = createMist(Q.mist, 6, 96);
scene.add(mist);

const motes = createMotes(Q.motes, 0, COLUMN.yMax + 16, 70);
scene.add(motes);

const mandala = createMandala();
scene.add(mandala.mesh);

/* The cairn stands in front of the visitor at the heart, not on the column
   axis: the helix faces along its own tangent, which points away from the
   axis, so anything placed at the centre sits squarely behind you. */
const cairn = createCairn();
const CAIRN_POSE = { position: new THREE.Vector3(), lookAt: new THREE.Vector3() };
const HEART = STATIONS[3];
{
	const at = aheadOf(HEART.p, 8.5, new THREE.Vector3());
	cairn.group.position.set(at.x, HEART.y - cairn.height * 0.5, at.z);

	// step toward it and a little to the side, for a three-quarter view
	const centre = new THREE.Vector3(at.x, cairn.group.position.y + cairn.height * 0.55, at.z);
	const fwd = forwardAt(HEART.p, new THREE.Vector3());
	const right = new THREE.Vector3().crossVectors(fwd, new THREE.Vector3(0, 1, 0));
	CAIRN_POSE.position.copy(centre).addScaledVector(fwd, -6.2)
		.addScaledVector(right, 2.6).setY(centre.y + 1.0);
	CAIRN_POSE.lookAt.copy(centre);
}
scene.add(cairn.group);

/* The summit: the first ground under the visitor since the mat, and a
   threshold aligned to the sunrise. */
const crown = createCrown();
scene.add(crown.group);

/* ---------------- post ---------------- */
let composer = null, bloomPass = null;
if (Q.bloom) {
	composer = new EffectComposer(renderer);
	composer.addPass(new RenderPass(scene, camera));
	bloomPass = new UnrealBloomPass(
		new THREE.Vector2(window.innerWidth, window.innerHeight),
		0.20,   // driven by the dawn ramp from here on
		0.9,
		0.80    // only the sun and the horizon band blow out
	);
	composer.addPass(bloomPass);
	composer.addPass(new OutputPass());
}

/* ---------------- rig ---------------- */
const ascent = new Ascent(camera, renderer.domElement, { reduced: Q.reduced });

/* ---------------- rail ---------------- */
const railEl = document.getElementById('rail');
const stationName = document.getElementById('station-name');
const stationHolds = document.getElementById('station-holds');
const phaseEl = document.getElementById('phase');
const altEl = document.getElementById('alt');

// built top-down: the crown is at the top of the screen, as it is in the world
const railItems = [];
[...STATIONS].reverse().forEach((s) => {
	const li = document.createElement('li');
	li.innerHTML = `<button type="button"><span class="rail-dot"></span><span class="rail-label">${s.sanskrit}<em>${s.name}</em></span></button>`;
	li.querySelector('button').addEventListener('click', () => ascent.jumpTo(STATIONS.indexOf(s)));
	railEl.appendChild(li);
	railItems.push({ li, station: s });
});

function setStation(i) {
	const s = STATIONS[i];
	stationName.innerHTML = `${s.sanskrit} <em>${s.name}</em>`;
	stationHolds.textContent = s.holds;
	for (const r of railItems) r.li.classList.toggle('on', r.station === s);
}
ascent.onStation = setStation;
setStation(0);

const breatheEl = document.getElementById('breathe');

/* ---------------- the sites ----------------
   Two places on the climb hold something worth stopping for. They are
   described rather than special-cased, so the third and fourth cost a
   table row instead of another branch in the click handler. */
const SCHEDULE_POSE = {
	// far enough back that a 30-metre wheel fits a 58° field, and offset
	// a little so it is read at a slight angle rather than dead flat
	position: new THREE.Vector3(0, MANDALA.y + 29, 8),
	lookAt:   new THREE.Vector3(0, MANDALA.y, 0),
};

const SITES = [
	{ id: 'schedule', p: STATIONS[1].p, range: 0.055, pose: SCHEDULE_POSE,
	  prompt: 'Click to read the week' },
	{ id: 'cairn',    p: STATIONS[3].p, range: 0.055, pose: CAIRN_POSE,
	  prompt: 'Click to consider the balance' },
];

const promptEl = document.getElementById('prompt');
const panelEl = document.getElementById('panel');
const legendEl = document.getElementById('legend');
const balanceRow = document.getElementById('balance-row');
const balanceEl = document.getElementById('balance');
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2(0, 0);
const _local = new THREE.Vector3();
let pointerSeen = false;
let activeSite = null;

renderer.domElement.addEventListener('pointermove', (e) => {
	const r = renderer.domElement.getBoundingClientRect();
	pointer.set(
		((e.clientX - r.left) / r.width) * 2 - 1,
		-((e.clientY - r.top) / r.height) * 2 + 1
	);
	pointerSeen = true;
});

const siteNear = () => SITES.find(s => Math.abs(ascent.p - s.p) < s.range) || null;

/* ---------------- arrival at the crown ----------------
   Reaching the top is not a click, so the invitation waits for a breath
   instead: once the visitor is up here and has stopped, it arrives on the
   next exhale. Being sold to in the same instant you arrive would undo the
   climb. */
const invitationEl = document.getElementById('invitation');
const arrival = new Arrival();
arrival.onShow = () => {
	invitationEl.classList.add('show');
	document.body.classList.add('arrived');
};
arrival.onHide = () => {
	invitationEl.classList.remove('show');
	document.body.classList.remove('arrived');
};

document.getElementById('inv-cta').addEventListener('click', () => {
	alert('Joined (demo).');
});

/* ---------------- savasana ----------------
   The same reveal used at the crown, keyed on `rest` instead of height.
   Lying down is a place you arrive at too, and it earns the same pause. */
const closeEl = document.getElementById('close');
ascent.setRestPose(savasanaPose(crown));

const settle = new Arrival({ atOrAbove: 0.97, stillness: 0.004, minWait: 3.5 });
settle.onShow = () => closeEl.classList.add('show');
settle.onHide = () => closeEl.classList.remove('show');

function openSite(site) {
	activeSite = site;
	ascent.focusOn(site.pose);
	document.body.classList.add('reading');
	document.body.classList.toggle('at-cairn', site.id === 'cairn');
	promptEl.textContent = 'Esc to rejoin the climb';
}

function closeSite() {
	ascent.releaseFocus();
	mandala.select(null);
	mandala.setHoverDay(null);
	cairn.select(null);
	cairn.setHovered(null);
	syncLegend();
	document.body.classList.remove('reading', 'at-cairn');
	panelEl.classList.remove('show');
	// activeSite is cleared in the loop once the camera has actually left,
	// so the cairn keeps settling until the visitor is really gone
}

/* ---------------- the panel ----------------
   One panel, two kinds of content. Rows that have nothing to say are
   removed rather than left blank. */
function panelRow(id, text) {
	const el = document.getElementById(id);
	el.textContent = text || '';
	el.style.display = text ? '' : 'none';
}

function openPanel({ num, name, kind, when, note, flag, action, tone }) {
	panelRow('panel-num', num);
	panelRow('panel-name', name);
	panelRow('panel-kind', kind);
	panelRow('panel-when', when);
	panelRow('panel-note', note);

	const flagEl = document.getElementById('panel-flag');
	flagEl.textContent = flag || '';
	flagEl.classList.toggle('show', !!flag);

	const act = document.getElementById('panel-reserve');
	act.textContent = action || '';
	act.style.display = action ? '' : 'none';

	panelEl.style.setProperty('--tone', tone);
	panelEl.classList.add('show');
}

const hexOf = n => '#' + n.toString(16).padStart(6, '0');

function showClass(cls) {
	if (!cls) { panelEl.classList.remove('show'); return; }
	openPanel({
		num: cls.num, name: cls.name,
		kind: `${cls.kind} · ${cls.level}`,
		when: `${dayListString(cls.days)} · ${clockString(cls.start)} – ${clockString(cls.end)}`,
		note: cls.note, flag: conflictNote(cls),
		action: 'Reserve a place', tone: cls.tone,
	});
}

function showPrinciple(pr) {
	if (!pr) { panelEl.classList.remove('show'); return; }
	openPanel({
		num: pr.num, name: pr.name, kind: pr.eyebrow,
		note: pr.note, action: 'Book your first class', tone: hexOf(pr.tone),
	});
}

/* ---------------- the cairn's legend ----------------
   Listed crown-first so the rows sit in the same order as the stones. */
[...PRINCIPLES].reverse().forEach((pr) => {
	const li = document.createElement('li');
	li.dataset.id = pr.id;
	li.innerHTML = `<button type="button"><span class="legend-num">${pr.num}</span>` +
		`<span class="legend-name">${pr.name}</span></button>`;
	li.querySelector('button').addEventListener('click', () => {
		cairn.select(pr.id);
		showPrinciple(pr);
		syncLegend();
	});
	li.addEventListener('pointerenter', () => {
		const m = cairn.stones.find(s => s.userData.principle.id === pr.id);
		cairn.setHovered(m);
	});
	li.addEventListener('pointerleave', () => cairn.setHovered(null));
	legendEl.appendChild(li);
});

function syncLegend() {
	for (const li of legendEl.children) {
		const hoveredId = cairn.hovered?.userData.principle.id;
		li.classList.toggle('on', cairn.selected === li.dataset.id);
		li.classList.toggle('hot', hoveredId === li.dataset.id);
	}
}

/* ---------------- picking ---------------- */

/* Raycast the wheel, then hand the hit to the mandala's own inverse
   mapping — no second set of hit-meshes to drift out of alignment. */
function readWheel() {
	if (!pointerSeen) return null;
	raycaster.setFromCamera(pointer, camera);
	const hits = raycaster.intersectObject(mandala.mesh, false);
	if (!hits.length) return null;
	_local.copy(hits[0].point);
	mandala.mesh.worldToLocal(_local);
	return mandala.locate(_local.x, _local.y);
}

function readCairn() {
	if (!pointerSeen) return null;
	raycaster.setFromCamera(pointer, camera);
	const hits = raycaster.intersectObjects(cairn.stones, false);
	return hits.length ? hits[0].object : null;
}

renderer.domElement.addEventListener('click', () => {
	if (!ascent.focused) {
		const site = siteNear();
		if (site) openSite(site);
		return;
	}
	if (activeSite?.id === 'schedule') {
		const hit = readWheel();
		mandala.select(hit?.cls ? hit.cls.id : null);
		showClass(hit?.cls || null);
	} else if (activeSite?.id === 'cairn') {
		const stone = readCairn();
		const pr = stone?.userData.principle || null;
		cairn.select(pr?.id || null);
		showPrinciple(pr);
		syncLegend();
	}
});

window.addEventListener('keydown', (e) => {
	if (e.code === 'Escape' && ascent.focused) { closeSite(); e.preventDefault(); }
	if ((e.code === 'Enter' || e.code === 'KeyE') && !ascent.focused) {
		const site = siteNear();
		if (site) { openSite(site); e.preventDefault(); }
	}
});

document.getElementById('panel-close').addEventListener('click', () => {
	mandala.select(null);
	cairn.select(null);
	syncLegend();
	panelEl.classList.remove('show');
});

/* ---------------- resize ---------------- */
let sizeW = 0, sizeH = 0;
function applySize() {
	const w = Math.max(1, canvas.clientWidth  || window.innerWidth  || 1);
	const h = Math.max(1, canvas.clientHeight || window.innerHeight || 1);
	if (w === sizeW && h === sizeH) return;
	sizeW = w; sizeH = h;
	camera.aspect = w / h;
	camera.updateProjectionMatrix();
	renderer.setSize(w, h, false);
	composer?.setSize(w, h);
	motes.userData.material.uniforms.uPixel.value = Math.min(window.devicePixelRatio, Q.pixelRatio);
}
if ('ResizeObserver' in window) new ResizeObserver(applySize).observe(canvas);
window.addEventListener('resize', applySize);
applySize();

/* ---------------- loop ---------------- */
const clock = new THREE.Clock();
let running = false;

function tick() {
	requestAnimationFrame(tick);
	if (!running) return;
	applySize();
	if (sizeW <= 1 || sizeH <= 1) return;

	const dt = Math.min(clock.getDelta(), 0.1);
	const t = clock.elapsedTime;

	ascent.update(dt, t);

	const b = (ascent.breath - 0.5) * 2;
	const s = dawn.apply(ascent.p, b);

	// the sky rides with the camera so the dome has no near edge
	sky.position.copy(camera.position);

	// mist decks drift with the sun so the light never disagrees with itself
	mist.userData.material.uniforms.uTime.value = t;
	mist.userData.material.uniforms.uColor.value.copy(s.fog);
	/* Two mist decks sit between the reading pose and the wheel, and from
	   directly above their rim-fade draws big soft circles straight across
	   the schedule. Reading is the one moment the weather has to get out
	   of the way. */
	mist.userData.material.uniforms.uOpacity.value =
		(0.40 - ascent.p * 0.20) * (1 - ascent.focusAmount * 0.94);

	const mu = motes.userData.material.uniforms;
	mu.uTime.value = t;
	mu.uSunDir.value.copy(dawn.sunDirection);
	mu.uLit.value.copy(s.sunColor);
	mu.uDim.value.copy(s.ambColor);
	mu.uGain.value = 0.35 + ascent.p * 0.9;

	updateRings(rings, ascent.p, b, 1 - ascent.focusAmount);
	updateLamp(lamp, lampGlobe, ascent.p);

	mandala.update(b);
	if (ascent.focused && activeSite?.id === 'schedule') {
		const hit = readWheel();
		mandala.setHoverDay(hit ? hit.day : null);
	}
	mandala.redraw();

	/* The cairn settles under attention. Reduced motion holds it still
	   throughout — a swaying stack is exactly the kind of idle drift that
	   makes a motion-sensitive visitor ill. */
	const attention = Q.reduced ? 1
		: (activeSite?.id === 'cairn' ? ascent.focusAmount : 0);
	if (ascent.focused && activeSite?.id === 'cairn') {
		cairn.setHovered(readCairn());
		syncLegend();
	}
	cairn.update(dt, t, b, attention);

	// let the focus fully release before forgetting where we were
	if (!ascent.focused && activeSite && ascent.focusAmount < 0.01) activeSite = null;

	// the invitation only exists where it can be accepted
	if (!ascent.focused) {
		promptEl.textContent = siteNear()?.prompt || '';
	}

	crown.update(s, b);
	// the invitation is only ever offered from a standstill, at the top
	arrival.update(dt, ascent.p, ascent.velocity, ascent.breath);
	if (arrival.state === 'shown' && ascent.rest < 0.02) {
		promptEl.textContent = 'Keep going to rest';
	}

	/* Rest is applied after everything the ramp set, because it modifies
	   those values rather than replacing them — bloom included, which is
	   why its base is assigned here and not further down the loop. */
	if (bloomPass) bloomPass.strength = s.bloom;
	applyRest(ascent.rest, { renderer, scene, mist, motes, bloomPass, dawnState: s });
	settle.update(dt, ascent.rest, ascent.restTarget - ascent.rest, ascent.breath);
	document.body.classList.toggle('resting', ascent.rest > 0.35);

	if (activeSite?.id === 'cairn') {
		balanceRow.style.display = '';
		balanceEl.textContent = cairn.unrest < 0.04 ? 'held'
			: cairn.unrest < 0.22 ? 'settling' : 'restless';
	} else {
		balanceRow.style.display = 'none';
	}


	// readouts
	phaseEl.textContent = s.label;
	altEl.textContent = `${Math.round(ascent.altitude)} m`;
	breatheEl.style.transform = `scale(${(0.72 + ascent.breath * 0.34).toFixed(3)})`;
	breatheEl.style.opacity = (0.30 + ascent.breath * 0.55).toFixed(3);

	if (composer) composer.render(dt);
	else renderer.render(scene, camera);
}

document.addEventListener('visibilitychange', () => {
	if (document.hidden) clock.stop(); else clock.start();
});

/* ---------------- boot ---------------- */
const loader = document.getElementById('loader');
document.getElementById('begin').addEventListener('click', () => {
	loader.classList.add('gone');
	setTimeout(() => { loader.style.display = 'none'; }, 900);
});

renderer.compile(scene, camera);
if (Q.reduced) document.body.classList.add('reduced');
running = true;
tick();

/* The wheel's type is baked into a canvas, so a redraw before the fonts
   land would set the whole schedule in a fallback serif and never
   correct itself. Redraw once they are in. */
if (document.fonts?.ready) {
	document.fonts.ready.then(() => {
		mandala.state.hoverDay = undefined;   // force the redraw guard open
		mandala.setHoverDay(null);
		mandala.redraw();
	});
}

/* ============================================================
   Scaffold — stand-in geometry, not the finished world.

   A camera rig in an empty void is unverifiable: without something
   to pass, you cannot tell a helix from a lift, and without a
   surface to catch it you cannot judge the light. This is the
   smallest set of objects that makes both readable — the ground,
   a threshold at each station, and enough standing stones to give
   the climb parallax. Everything here is meant to be replaced.
   ============================================================ */
import * as THREE from 'three';
import { COLUMN, STATIONS, CAIRN_SITE, positionAt, radiusAt } from './config.js';

const STONE = 0x6b6356;   // --slate
const STONE_DEEP = 0x3a342a;

export function buildScaffold() {
	const group = new THREE.Group();
	group.name = 'scaffold';
	const rings = [];

	/* ---------- ground ----------
	   Sits below the first station and is swallowed by fog long before
	   its edge, so the world reads as continuing rather than ending.

	   Stone rather than moss: a dark olive floor under a pre-dawn sky
	   resolves to nothing at all, and a studio floor is stone anyway. */
	const ground = new THREE.Mesh(
		new THREE.CircleGeometry(520, 64),
		new THREE.MeshStandardMaterial({ color: STONE, roughness: 0.97, metalness: 0 })
	);
	ground.rotation.x = -Math.PI / 2;
	ground.position.y = -0.02;
	ground.name = 'ground';
	group.add(ground);

	/* The mat you begin on — the one object at the root that is not stone. */
	const rootPos = positionAt(0, new THREE.Vector3());
	const mat = new THREE.Mesh(
		new THREE.CircleGeometry(1.5, 48),
		new THREE.MeshStandardMaterial({ color: 0x8a5638, roughness: 0.9 })
	);
	mat.rotation.x = -Math.PI / 2;
	mat.position.set(rootPos.x, 0.01, rootPos.z);
	group.add(mat);

	/* A lamp beside the mat. The blue hour is all one cold hue, so the
	   opening frame needs a warm note to read against — and a studio at
	   dawn would have exactly one light on. It fades out as you climb;
	   past the first station the sun is doing the work. */
	const lamp = new THREE.PointLight(0xffb877, 7, 45, 2);
	lamp.position.set(rootPos.x - 2.0, 1.1, rootPos.z + 1.4);
	group.add(lamp);

	const lampGlobe = new THREE.Mesh(
		new THREE.SphereGeometry(0.16, 16, 12),
		new THREE.MeshBasicMaterial({ color: 0xffd2a0 })
	);
	lampGlobe.position.copy(lamp.position);
	group.add(lampGlobe);

	/* ---------- station thresholds ----------
	   A ring centred on the path, so arriving at a station means passing
	   through something. Gives the climb punctuation and makes altitude
	   legible without a single number on screen.
	   The crown is the exception, and gets none. Everywhere else you pass
	   through the ring in a moment; at the summit you stop inside it, and a
	   3.4-metre torus seen edge-on from its own centre draws a hard glowing
	   line straight across the middle of the arrival shot. The crown has a
	   threshold of its own — the gate — which is the better object anyway. */
	const ringGeo = new THREE.TorusGeometry(3.4, 0.055, 8, 96);
	for (const s of STATIONS.slice(0, -1)) {
		const m = new THREE.Mesh(ringGeo, new THREE.MeshStandardMaterial({
			color: STONE,
			roughness: 0.55,
			emissive: new THREE.Color(0xb87a5a),
			emissiveIntensity: 0.25,
		}));
		positionAt(s.p, m.position);
		m.rotation.x = Math.PI / 2;
		m.name = `ring-${s.id}`;
		m.userData.station = s;
		group.add(m);
		rings.push(m);
	}

	/* ---------- standing stones ----------
	   Scattered on a ring outside the path at mixed radii and heights so
	   the helix produces real parallax. Deterministic placement — a
	   prototype you cannot re-run identically is hard to judge. */
	const rand = mulberry32(20260812);
	const stoneMat = new THREE.MeshStandardMaterial({ color: STONE_DEEP, roughness: 0.94, metalness: 0 });
	for (let i = 0; i < 22; i++) {
		const a = (i / 22) * Math.PI * 2 + rand() * 0.22;
		let r = 16 + rand() * 30;
		const h = 14 + rand() * 78;
		const w = 1.1 + rand() * 2.3;

		/* Keep out of the cairn's view. Two monoliths happened to fall
		   between the reading pose and the heart, and a 90-metre black slab
		   cutting through the frame is not a background. Pushed outward
		   rather than dropped, so the ring keeps its count. */
		r = clearOf(a, r, CAIRN_SITE, 11);

		const s = new THREE.Mesh(new THREE.BoxGeometry(w, h, w * (0.6 + rand() * 0.7)), stoneMat);
		s.position.set(Math.cos(a) * r, h / 2, Math.sin(a) * r);
		s.rotation.y = rand() * Math.PI;
		group.add(s);
	}

	/* A few high, far slabs — they only appear once you are above the
	   mist, which is what proves you actually climbed. */
	for (let i = 0; i < 8; i++) {
		const a = (i / 8) * Math.PI * 2 + 0.4;
		const r = 90 + rand() * 120;
		const h = 40 + rand() * 60;
		const s = new THREE.Mesh(new THREE.BoxGeometry(6 + rand() * 8, h, 6 + rand() * 8), stoneMat);
		s.position.set(Math.cos(a) * r, h / 2, Math.sin(a) * r);
		s.rotation.y = rand() * Math.PI;
		group.add(s);
	}

	return { group, rings, ground, lamp, lampGlobe };
}

/* The lamp belongs to the root and nowhere else — carrying it up the
   column would read as a follow-light and flatten the climb.

   It hands over to the sun slowly. Cutting it at 0.22 left a trough
   where the lamp was gone and the sun had not yet arrived, so the second
   station read as a step backwards. Inverse-square falloff already
   removes its *illumination* within a few metres; letting the globe
   linger costs nothing and gives the early climb its best altitude cue —
   a warm point shrinking away beneath you. */
export function updateLamp(lamp, globe, p) {
	lamp.intensity = 7 * (1 - THREE.MathUtils.smoothstep(p, 0.0, 0.55));
	globe.visible = p < 0.62;
}

/* Walk a stone outward along its own bearing until it is `margin` clear of
   `site` in plan. Returns the original radius when it was never in the way. */
function clearOf(angle, radius, site, margin) {
	const cx = Math.cos(angle), cz = Math.sin(angle);
	for (let i = 0; i < 60; i++) {
		const d = Math.hypot(cx * radius - site.x, cz * radius - site.z);
		if (d >= margin) break;
		radius += 1.5;
	}
	return radius;
}

/* Small deterministic PRNG so the scaffold is identical run to run. */
function mulberry32(seed) {
	let a = seed >>> 0;
	return function () {
		a |= 0; a = (a + 0x6D2B79F5) | 0;
		let t = Math.imul(a ^ (a >>> 15), 1 | a);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

/* The rings brighten as you approach and pulse with the breath — the
   only station feedback in the prototype, standing in for whatever
   content eventually hangs there. */
/* `fade` steps the whole set back. Seen from the schedule's reading pose
   the rings project as bright rust circles offset from the axis by the
   path radius, and they cross the wheel — the climb's own furniture
   getting in the way of the thing it brought you to. */
export function updateRings(rings, p, breathBias, fade = 1) {
	for (const m of rings) {
		const d = Math.abs(m.userData.station.p - p);
		const near = 1 - THREE.MathUtils.smoothstep(d, 0.0, 0.10);
		m.material.emissiveIntensity = (0.18 + near * (0.75 + breathBias * 0.28)) * fade;
		m.visible = fade > 0.02;
	}
}

/* Exposed for the verifier: the path must stay clear of the stones. */
export function pathClearance() {
	let worst = Infinity;
	for (let i = 0; i <= 100; i++) {
		const r = radiusAt(i / 100);
		worst = Math.min(worst, 16 - r);   // 16 = inner radius of the stone ring
	}
	return worst;
}

export { COLUMN };

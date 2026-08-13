/* ============================================================
   The cairn — three principles, balanced.

   The studio's tagline is "Honing the balance" and it has exactly
   three principles, so the object is the argument: three stones
   stacked, holding each other up.

   Two decisions carry it.

   1. The stack is a chain of nested pivots, not three meshes with
      three rotations. Each stone hangs off a pivot sitting at the
      contact point of the one below, so tilting a lower pivot
      carries everything above it — for free, through the transform
      hierarchy. That is what a real cairn does, and it means the
      top stone accumulates every disturbance in the stack and
      sways most without any of that being written down.

   2. Each pivot is a damped spring, and the forcing is switched off
      by attention. Left alone the cairn is always slightly restless;
      look at it and it settles. Balance is something the visitor
      does, not something the model asserts.
   ============================================================ */
import * as THREE from 'three';
import { PRINCIPLES } from './principles-data.js';

/* Stiffness and damping per stone, bottom to top. Higher stones are
   softer and less damped, so disturbance grows as it travels up. */
const SPRING = [
	{ k: 26, c: 4.4, amp: 0.9 },
	{ k: 17, c: 3.3, amp: 1.5 },
	{ k: 11, c: 2.4, amp: 2.2 },
];

const STONES = [
	{ r: 1.25, flatten: 0.40, lumps: 0.20 },   // broad, flat, grounded
	{ r: 0.92, flatten: 0.62, lumps: 0.24 },
	{ r: 0.66, flatten: 0.80, lumps: 0.28 },   // smallest, roundest, most restless
];

/* A lumpy river stone. Faceted rather than smoothed, to sit with the
   low-poly monoliths already in the scene. */
function makeStone(rand, { r, flatten, lumps }) {
	const geo = new THREE.IcosahedronGeometry(r, 2);
	const pos = geo.attributes.position;
	const v = new THREE.Vector3();
	const n = new THREE.Vector3();
	const p1 = rand() * 10, p2 = rand() * 10, p3 = rand() * 10;

	for (let i = 0; i < pos.count; i++) {
		v.fromBufferAttribute(pos, i);
		n.copy(v).normalize();
		const d = Math.sin(n.x * 2.7 + p1) * 0.45
		        + Math.sin(n.y * 3.3 + p2) * 0.30
		        + Math.sin(n.z * 2.1 + p3) * 0.38
		        + Math.sin((n.x + n.z) * 5.1 + p1 * 2) * 0.16;
		v.addScaledVector(n, d * lumps * r);
		pos.setXYZ(i, v.x, v.y, v.z);
	}

	geo.scale(1, flatten, 0.86 + rand() * 0.22);
	geo.computeVertexNormals();
	geo.computeBoundingBox();
	return geo;
}

function mulberry32(seed) {
	let a = seed >>> 0;
	return function () {
		a |= 0; a = (a + 0x6D2B79F5) | 0;
		let t = Math.imul(a ^ (a >>> 15), 1 | a);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

export function createCairn(seed = 0x0ca19) {
	const rand = mulberry32(seed);
	const group = new THREE.Group();
	group.name = 'cairn';

	/* A slab underneath, so three stones are standing on something
	   rather than hanging in the air. */
	const plinthGeo = makeStone(rand, { r: 1.85, flatten: 0.14, lumps: 0.13 });
	const plinth = new THREE.Mesh(plinthGeo, new THREE.MeshStandardMaterial({
		color: 0x5e5b54, roughness: 0.96, metalness: 0,
	}));
	plinth.position.y = -plinthGeo.boundingBox.min.y;
	group.add(plinth);

	const plinthTop = plinthGeo.boundingBox.max.y - plinthGeo.boundingBox.min.y;

	/* The chain. `parent` walks up the stack as each pivot is added. */
	const pivots = [];
	const stones = [];
	let parent = group;
	let nextY = plinthTop;

	for (let i = 0; i < 3; i++) {
		const pivot = new THREE.Object3D();
		pivot.position.y = nextY;
		parent.add(pivot);

		const geo = makeStone(rand, STONES[i]);
		const principle = PRINCIPLES[i];
		const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
			color: principle.tone,
			roughness: 0.93,
			metalness: 0,
			emissive: new THREE.Color(0xb87a5a),
			emissiveIntensity: 0,
		}));
		mesh.position.y = -geo.boundingBox.min.y;
		mesh.userData.principle = principle;
		mesh.userData.index = i;
		pivot.add(mesh);

		pivots.push({
			node: pivot,
			tx: 0, tz: 0, vx: 0, vz: 0,
			phase: rand() * Math.PI * 2,
			...SPRING[i],
		});
		stones.push(mesh);

		// the next stone sits on this one's crown
		nextY = geo.boundingBox.max.y - geo.boundingBox.min.y;
		parent = pivot;
	}

	const height = plinthTop + pivots.reduce((h, p, i) => {
		const g = stones[i].geometry;
		return h + (g.boundingBox.max.y - g.boundingBox.min.y);
	}, 0);

	let hovered = null;
	let selected = null;
	let unrest = 0;

	const api = {
		group, stones, pivots, height,

		get hovered() { return hovered; },
		get selected() { return selected; },

		/* 0 = perfectly still, 1 = as restless as it ever gets. Drives the
		   readout, and makes the metaphor legible rather than merely true. */
		get unrest() { return unrest; },

		setHovered(mesh) { hovered = mesh || null; },
		select(id) { selected = id || null; },

		/* `settle` is the visitor's attention, 0..1. It removes the forcing
		   and stiffens the damping, so looking at the cairn brings it to
		   rest instead of merely freezing it. */
		update(dt, t, breathBias, settle = 0) {
			const calm = THREE.MathUtils.clamp(settle, 0, 1);
			let speed = 0;

			for (const p of pivots) {
				// two incommensurate sines never quite repeat
				const drive = (Math.sin(t * 0.37 + p.phase) * 0.6
				             + Math.sin(t * 0.19 + p.phase * 2.1) * 0.4
				             + breathBias * 0.35) * p.amp * (1 - calm);

				const c = p.c * (1 + calm * 2.6);
				const ax = -p.k * p.tx - c * p.vx + drive;
				const az = -p.k * p.tz - c * p.vz + drive * 0.7;

				p.vx += ax * dt;  p.vz += az * dt;
				p.tx += p.vx * dt; p.tz += p.vz * dt;

				p.node.rotation.set(p.tx, 0, p.tz);
				speed += Math.abs(p.vx) + Math.abs(p.vz);
			}

			unrest = THREE.MathUtils.clamp(speed / 2.4, 0, 1);

			for (const mesh of stones) {
				const pr = mesh.userData.principle;
				const isHover = hovered === mesh;
				const isSel = selected === pr.id;
				const dimmed = selected && !isSel;

				const target = isSel ? 0.55 : isHover ? 0.34 : dimmed ? 0.0 : 0.015;
				mesh.material.emissiveIntensity +=
					(target - mesh.material.emissiveIntensity) * Math.min(1, dt * 7);

				const s = isHover || isSel ? 1.035 : 1;
				mesh.scale.lerp(_v.set(s, s, s), Math.min(1, dt * 7));
			}
		},

		dispose() {
			plinthGeo.dispose(); plinth.material.dispose();
			for (const m of stones) { m.geometry.dispose(); m.material.dispose(); }
		},
	};

	return api;
}

const _v = new THREE.Vector3();

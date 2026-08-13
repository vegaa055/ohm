/* ============================================================
   The crown — arrival, and the invitation.

   The climb has spent 132 metres in open air with nothing underfoot
   but floating stone. The summit is the first ground since the mat,
   which is most of what makes arriving feel like arriving.

   A threshold stands on it, aligned to the sunrise. Not a doorway to
   anywhere — you are already here — but something to frame the sun,
   so the last thing the climb shows you is the thing that caused it.

   The offer itself is DOM, not geometry. It is the one surface in
   the whole experience someone is meant to *act* on: it needs a real
   button, real focus order and real text. What the world contributes
   is the timing.
   ============================================================ */
import * as THREE from 'three';
import { COLUMN, SUN_AZIMUTH, positionAt } from './config.js';

export const CROWN = {
	y: COLUMN.yMax,
	radius: 15,
	gateDistance: 13,     // out from the platform centre, toward the sun
	gateWidth: 5.4,
	gateHeight: 6.2,
};

const STONE = 0x7d786e;
/* Light enough to keep some stone in it. The gate stands between the
   visitor and a 200-of-255 sky, so it is a silhouette whatever its albedo
   — but a darker one read as a hole cut in the sunrise rather than as
   something built. */
const STONE_DEEP = 0x8d8578;

export function createCrown() {
	const group = new THREE.Group();
	group.name = 'crown';

	/* The camera arrives on the helix, not on the axis, so the terrace is
	   centred under where the visitor actually stands. */
	const at = positionAt(1, new THREE.Vector3());
	group.position.set(at.x, CROWN.y, at.z);

	/* ---------- the terrace ----------
	   Sits a little below eye height so you are standing on it, and is
	   thick enough to read as ground rather than as a floating disc. */
	const deck = new THREE.Mesh(
		new THREE.CylinderGeometry(CROWN.radius, CROWN.radius * 0.94, 1.1, 64),
		new THREE.MeshStandardMaterial({ color: STONE, roughness: 0.95, metalness: 0 })
	);
	deck.position.y = -1.75;
	group.add(deck);

	// a low rim, so the edge reads as an edge rather than a cut
	const rim = new THREE.Mesh(
		new THREE.TorusGeometry(CROWN.radius - 0.15, 0.16, 8, 96),
		new THREE.MeshStandardMaterial({ color: STONE_DEEP, roughness: 0.9 })
	);
	rim.rotation.x = Math.PI / 2;
	rim.position.y = -1.2;
	group.add(rim);

	/* ---------- the threshold ----------
	   Placed along the sun's own bearing, so it frames whatever the dawn
	   ramp is doing rather than a hardcoded direction. */
	const sunDir = new THREE.Vector3(Math.cos(SUN_AZIMUTH), 0, Math.sin(SUN_AZIMUTH));
	const gate = new THREE.Group();
	gate.position.copy(sunDir).multiplyScalar(CROWN.gateDistance).setY(-1.2);
	gate.lookAt(gate.position.clone().add(sunDir));
	group.add(gate);

	const postGeo = new THREE.BoxGeometry(0.7, CROWN.gateHeight, 0.85);
	const gateMat = new THREE.MeshStandardMaterial({ color: STONE_DEEP, roughness: 0.92, metalness: 0 });
	for (const side of [-1, 1]) {
		const post = new THREE.Mesh(postGeo, gateMat);
		post.position.set(side * CROWN.gateWidth * 0.5, CROWN.gateHeight * 0.5, 0);
		post.rotation.z = side * 0.012;         // leaning in, very slightly
		gate.add(post);
	}

	const lintel = new THREE.Mesh(
		new THREE.BoxGeometry(CROWN.gateWidth + 1.7, 0.62, 1.05),
		gateMat
	);
	lintel.position.y = CROWN.gateHeight;
	gate.add(lintel);

	/* ---------- the mat ----------
	   The same clay circle the climb began on, laid at the summit. The
	   practice returns to where it started; so does the visitor. It is
	   the only object here that is not stone, and it is the argument the
	   membership copy makes — a practice you can return to — put on the
	   floor rather than in a sentence. */
	const mat = new THREE.Mesh(
		new THREE.CircleGeometry(1.5, 48),
		new THREE.MeshStandardMaterial({ color: 0x8a5638, roughness: 0.9 })
	);
	mat.rotation.x = -Math.PI / 2;
	mat.position.set(sunDir.x * 3.6, -1.19, sunDir.z * 3.6);
	group.add(mat);

	/* ---------- first light on the stone ----------
	   A soft warm pool where the gate's opening lands on the deck. Cheap:
	   an additive plane, no shadow map at 134 metres. */
	const poolMat = new THREE.ShaderMaterial({
		transparent: true, depthWrite: false, fog: false,
		blending: THREE.AdditiveBlending,
		uniforms: { uColor: { value: new THREE.Color(0xffe6c4) }, uStrength: { value: 0.0 } },
		vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
		fragmentShader: /* glsl */`
			uniform vec3 uColor; uniform float uStrength; varying vec2 vUv;
			void main(){
				vec2 d = vUv - 0.5;
				float a = smoothstep(0.5, 0.04, length(vec2(d.x * 1.35, d.y)));
				gl_FragColor = vec4(uColor, a * uStrength);
				#include <tonemapping_fragment>
				#include <colorspace_fragment>
			}
		`,
	});
	const pool = new THREE.Mesh(new THREE.PlaneGeometry(CROWN.gateWidth * 1.6, 17), poolMat);
	pool.rotation.x = -Math.PI / 2;
	pool.rotation.z = -SUN_AZIMUTH;
	pool.position.set(sunDir.x * 5.5, -1.17, sunDir.z * 5.5);
	pool.renderOrder = 7;
	group.add(pool);

	return {
		group, gate, deck, mat,
		sunDir: sunDir.clone(),

		/* The pool brightens with the sun and breathes, so the summit is
		   never quite static even when the camera has stopped. */
		update(dawnState, breathBias) {
			poolMat.uniforms.uColor.value.copy(dawnState.sunColor);
			poolMat.uniforms.uStrength.value =
				Math.max(0, dawnState.sunI - 1.4) * 0.20 * (1 + breathBias * 0.18);
		},

		dispose() {
			deck.geometry.dispose(); deck.material.dispose();
			rim.geometry.dispose(); rim.material.dispose();
			postGeo.dispose(); gateMat.dispose();
			lintel.geometry.dispose();
			mat.geometry.dispose(); mat.material.dispose();
			pool.geometry.dispose(); poolMat.dispose();
		},
	};
}

/* ============================================================
   Arrival.

   Reaching the top is not a click, so the invitation cannot wait for
   one. It waits for a breath instead: once the visitor is at the
   crown and has stopped moving, it appears on the next exhale.

   That delay is the whole point. Arriving somewhere and being sold to
   in the same instant would undo the climb — and "reveals on the
   exhale" is the one idea in the original concept that had not yet
   found a job.
   ============================================================ */
export class Arrival {
	/* `minWait` is a floor, not the whole timing: after it passes, the
	   invitation still waits for the breath to be falling. Typical wait is
	   three or four seconds, bounded at about six and a half — long enough
	   to be a pause, short enough not to feel broken. */
	constructor({ atOrAbove = 0.985, stillness = 0.0025, minWait = 2.5 } = {}) {
		this.atOrAbove = atOrAbove;
		this.stillness = stillness;
		this.minWait = minWait;
		this.state = 'below';        // below → waiting → shown
		this.onShow = null;
		this.onHide = null;
		this._waited = 0;
		this._lastBreath = null;
	}

	/* `breath` is the 0..1 envelope; the exhale is where it descends.

	   An earlier version watched for a falling edge through 0.5 and kept
	   `_lastBreath` from frames before the visitor got here — so arriving
	   at the wrong phase produced a crossing on the first frame and the
	   invitation appeared instantly, with no pause at all. The clock now
	   starts on arrival and the previous sample is discarded with it. */
	update(dt, p, speed, breath) {
		const here = p >= this.atOrAbove && Math.abs(speed) < this.stillness;

		if (!here) {
			if (this.state !== 'below') { this.state = 'below'; this.onHide?.(); }
			this._waited = 0;
			this._lastBreath = null;
			return this.state;
		}

		if (this.state === 'below') { this.state = 'waiting'; this._waited = 0; this._lastBreath = null; }

		if (this.state === 'waiting') {
			this._waited += dt;
			const falling = this._lastBreath !== null && breath < this._lastBreath - 1e-9;
			if (this._waited >= this.minWait && falling) {
				this.state = 'shown';
				this.onShow?.();
			}
		}

		this._lastBreath = breath;
		return this.state;
	}

	get waited() { return this._waited; }
	reset() { this.state = 'below'; this._waited = 0; this._lastBreath = null; }
}

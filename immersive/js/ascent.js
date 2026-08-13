/* ============================================================
   The ascent rig — breath, and a climb that cannot be rushed.

   Two ideas do all the work here:

   1. Every input adds to a *target* progress, and the camera eases
      toward it exponentially. Exponential easing is always
      decelerating, so no motion ever ends abruptly.

   2. The target is clamped to a small lead ahead of the camera
      (MAX_LEAD). Flick the trackpad as hard as you like and you
      still only ever queue up six percent of the climb. This is the
      studio's whole argument, enforced in the input layer rather
      than written on a page.
   ============================================================ */
import * as THREE from 'three';
import {
	BREATH, STATIONS, SPAN,
	positionAt, yawAt, pitchAt,
} from './config.js';

const WHEEL_CLAMP = 60;      // per-event, before gain — tames trackpad spikes
const WHEEL_GAIN  = 0.00042; // wheel units → progress
const TOUCH_GAIN  = 0.0016;  // pixels → progress
const KEY_STEP    = 0.035;
const MAX_LEAD    = 0.06;    // the governor
const EASE_K       = 1.9;    // e-folds per second; lower = more luxurious
const JUMP_EASE_K  = 0.9;    // station jumps settle even more slowly
const FOCUS_EASE_K = 1.15;   // leaving the path is the slowest move there is

/* Savasana. Once the climb has nowhere left to go, the same forward
   gesture lies the visitor down instead, so the coda costs no new control.

   Unlike the climb this one *commits*: a third of the way and the rest
   carries itself. Lying down is a decision rather than a distance, and
   holding a scroll for six seconds to complete it made the gesture the
   subject instead of the moment. What cannot be rushed is the settling —
   `REST_EASE_K` is the slowest ease in the rig, so a violent flick and a
   gentle push still take the same six seconds to arrive. */
const REST_GAIN   = 12;      // nudge units → rest progress
const REST_COMMIT = 0.33;    // past this, lying down completes on its own
const REST_EASE_K = 0.62;    // the slowest move in the rig

const smootherstep = x => x * x * x * (x * (x * 6 - 15) + 10);

/* Breath as a 0..1 envelope. Not a sine — the exhale is longer than the
   inhale and settles rather than turning around, which is the difference
   between a body and an oscillator. */
export function breathAt(t) {
	const phase = (t % BREATH.period) / BREATH.period;
	const inFrac = BREATH.inhale / BREATH.period;
	if (phase < inFrac) {
		const x = phase / inFrac;
		return x * x * (3 - 2 * x);
	}
	const x = (phase - inFrac) / (1 - inFrac);
	const e = x * x * (3 - 2 * x);
	return 1 - e;
}

export class Ascent {
	constructor(camera, domElement, opts = {}) {
		this.camera = camera;
		this.dom = domElement;
		this.reduced = !!opts.reduced;

		this.p = 0;            // where the camera actually is
		this.target = 0;       // where the input wants it
		this.velocity = 0;     // progress per second, for readouts and mist drift
		this.easeK = EASE_K;
		this.breath = 0;
		this.station = 0;
		this.onStation = null;

		this._pos = new THREE.Vector3();
		this._euler = new THREE.Euler(0, 0, 0, 'YXZ');
		this._touchY = null;
		this._enabled = true;

		/* Focus: a second pose the rig can ease into and back out of,
		   for the moments the climb has to stop so something can be
		   read. The climb is passive; reading is not. */
		this._focus = 0;
		this._focusTarget = 0;
		this._focusPose = null;
		this._pathPos = new THREE.Vector3();
		this._pathQuat = new THREE.Quaternion();
		this._focusQuat = new THREE.Quaternion();
		this._m4 = new THREE.Matrix4();
		this._up = new THREE.Vector3(0, 1, 0);

		/* Rest is a second axis, not more of the first: `p` keeps meaning
		   height of the climb, and everything driven by it stays put while
		   the visitor lies down. */
		this.rest = 0;
		this.restTarget = 0;
		this.restPose = null;
		this._restQuat = new THREE.Quaternion();

		this._bind();
	}

	/* pose: { position: Vector3, lookAt: Vector3 } */
	focusOn(pose) { this._focusPose = pose; this._focusTarget = 1; }
	releaseFocus() { this._focusTarget = 0; }
	get focused() { return this._focusTarget === 1; }
	get focusAmount() { return this._focus; }

	/* ---------------- input ---------------- */
	_bind() {
		this._onWheel = (e) => {
			if (!this._enabled) return;
			e.preventDefault();
			const d = THREE.MathUtils.clamp(e.deltaY, -WHEEL_CLAMP, WHEEL_CLAMP);
			this.nudge(d * WHEEL_GAIN);
		};
		this.dom.addEventListener('wheel', this._onWheel, { passive: false });

		this._onTouchStart = (e) => { this._touchY = e.touches[0].clientY; };
		this._onTouchMove = (e) => {
			if (!this._enabled || this._touchY === null) return;
			const y = e.touches[0].clientY;
			this.nudge((this._touchY - y) * TOUCH_GAIN);
			this._touchY = y;
			e.preventDefault();
		};
		this._onTouchEnd = () => { this._touchY = null; };
		this.dom.addEventListener('touchstart', this._onTouchStart, { passive: true });
		this.dom.addEventListener('touchmove',  this._onTouchMove,  { passive: false });
		this.dom.addEventListener('touchend',   this._onTouchEnd,   { passive: true });

		this._onKey = (e) => {
			if (!this._enabled) return;
			switch (e.code) {
				case 'ArrowDown': case 'ArrowRight': this.nudge( KEY_STEP); break;
				case 'ArrowUp':   case 'ArrowLeft':  this.nudge(-KEY_STEP); break;
				case 'PageDown':  case 'Space':      this.nudge( KEY_STEP * 3); break;
				case 'PageUp':                       this.nudge(-KEY_STEP * 3); break;
				case 'Home':      this.jumpTo(0); break;
				case 'End':       this.jumpTo(STATIONS.length - 1); break;
				default: return;
			}
			e.preventDefault();
		};
		window.addEventListener('keydown', this._onKey);
	}

	/* Add to the target, then apply the governor. Clamping the *lead*
	   rather than the delta is what makes a violent flick and a gentle
	   push feel like the same instrument. */
	nudge(delta) {
		// while something is being read, the scroll belongs to it, not the climb
		if (this._focusTarget === 1) return;
		this.easeK = EASE_K;

		/* At the top the climb is finished, so forward input lies you down
		   and backward input sits you up again. Rest is unwound before the
		   descent resumes, or scrolling back would leave the visitor
		   travelling down the column while still flat on the mat. */
		const atTop = this.p > 0.995 && this.target >= 1 - 1e-6;
		if ((delta > 0 && atTop) || (delta < 0 && this.restTarget > 0)) {
			const next = THREE.MathUtils.clamp(this.restTarget + delta * REST_GAIN, 0, 1);
			// each direction commits once it is a third of the way there
			this.restTarget = delta > 0
				? (next > REST_COMMIT ? 1 : next)
				: (next < 1 - REST_COMMIT ? 0 : next);
			return;
		}

		this.target = THREE.MathUtils.clamp(
			this.target + delta,
			Math.max(0, this.p - MAX_LEAD),
			Math.min(1, this.p + MAX_LEAD)
		);
	}

	/* pose: { position: Vector3, lookAt: Vector3 } — where savasana lies. */
	setRestPose(pose) { this.restPose = pose; }
	get resting() { return this.rest > 0.5; }

	/* Station jumps bypass the governor — an explicit request to travel
	   is different from a scroll — but ease in more slowly to compensate. */
	jumpTo(index) {
		const s = STATIONS[THREE.MathUtils.clamp(index, 0, STATIONS.length - 1)];
		this.target = s.p;
		this.easeK = JUMP_EASE_K;
	}

	setEnabled(v) { this._enabled = v; if (!v) this._touchY = null; }

	dispose() {
		this.dom.removeEventListener('wheel', this._onWheel);
		this.dom.removeEventListener('touchstart', this._onTouchStart);
		this.dom.removeEventListener('touchmove', this._onTouchMove);
		this.dom.removeEventListener('touchend', this._onTouchEnd);
		window.removeEventListener('keydown', this._onKey);
	}

	/* ---------------- frame ---------------- */
	update(dt, elapsed) {
		const prev = this.p;

		// frame-rate independent exponential ease; always decelerating
		const k = 1 - Math.exp(-this.easeK * dt);
		this.p += (this.target - this.p) * k;
		if (Math.abs(this.target - this.p) < 1e-5) this.p = this.target;
		this.velocity = dt > 0 ? (this.p - prev) / dt : 0;

		this.breath = this.reduced ? 0.5 : breathAt(elapsed);
		// centred ±0.5 so it reads as displacement from rest, not a 0..1 ramp
		const b = (this.breath - 0.5) * 2;

		positionAt(this.p, this._pos);

		// The chest rises on the inhale. Scaled by altitude so the gesture
		// grows as the space opens rather than staying a fixed twitch.
		const lift = this.reduced ? 0 : b * (0.16 + this.p * 0.22);
		this._pathPos.set(this._pos.x, this._pos.y + lift, this._pos.z);

		// Sway is a quarter-cycle behind the lift — the body settles after
		// the breath, it does not move with it.
		const sway = this.reduced ? 0 : Math.sin(elapsed * (Math.PI * 2 / BREATH.period) - Math.PI / 2) * 0.05;

		this._euler.set(pitchAt(this.p) + (this.reduced ? 0 : b * 0.006), yawAt(this.p) + sway, 0);
		this._pathQuat.setFromEuler(this._euler);

		/* Blend toward the focus pose. Slower than the climb's own ease and
		   smootherstepped on top, so leaving the path and rejoining it both
		   have no perceptible start or stop. */
		this._focus += (this._focusTarget - this._focus) * (1 - Math.exp(-FOCUS_EASE_K * dt));
		if (Math.abs(this._focusTarget - this._focus) < 1e-4) this._focus = this._focusTarget;

		if (this._focus > 1e-4 && this._focusPose) {
			const f = smootherstep(this._focus);
			this._m4.lookAt(this._focusPose.position, this._focusPose.lookAt, this._up);
			this._focusQuat.setFromRotationMatrix(this._m4);
			this.camera.position.lerpVectors(this._pathPos, this._focusPose.position, f);
			this.camera.quaternion.slerpQuaternions(this._pathQuat, this._focusQuat, f);
		} else {
			this.camera.position.copy(this._pathPos);
			this.camera.quaternion.copy(this._pathQuat);
		}

		/* Lying down is applied last, over whatever the camera was doing —
		   it is the end of the whole thing, not a variation on the climb. */
		this.rest += (this.restTarget - this.rest) * (1 - Math.exp(-REST_EASE_K * dt));
		if (Math.abs(this.restTarget - this.rest) < 1e-5) this.rest = this.restTarget;

		if (this.rest > 1e-4 && this.restPose) {
			const r = smootherstep(this.rest);
			this._m4.lookAt(this.restPose.position, this.restPose.lookAt, this._up);
			this._restQuat.setFromRotationMatrix(this._m4);
			this.camera.position.lerp(this.restPose.position, r);
			this.camera.quaternion.slerp(this._restQuat, r);
		}

		// Field of view breathes too. Nobody sees this; everybody feels it.
		const fov = 58 + (this.reduced ? 0 : b * 1.1);
		if (Math.abs(this.camera.fov - fov) > 0.002) {
			this.camera.fov = fov;
			this.camera.updateProjectionMatrix();
		}

		const s = this.nearestStation();
		if (s !== this.station) { this.station = s; this.onStation?.(s); }
	}

	nearestStation() {
		let best = 0, bestD = Infinity;
		for (let i = 0; i < STATIONS.length; i++) {
			const d = Math.abs(STATIONS[i].p - this.p);
			if (d < bestD) { bestD = d; best = i; }
		}
		return best;
	}

	get altitude() { return this.camera.position.y; }
	get metresClimbed() { return this.p * SPAN; }
}

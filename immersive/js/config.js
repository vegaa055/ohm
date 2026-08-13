/* ============================================================
   Ohm — Ascent
   Shared configuration: the column, the stations, the dawn ramp.

   Everything in the experience is a function of one number: `p`,
   the normalised height of the climb (0 at the mat, 1 at the crown).
   The camera path, the sun, the sky, the fog and the exposure all
   read from `p`, which is why the sunrise feels caused by the climb
   rather than merely concurrent with it.
   ============================================================ */
import * as THREE from 'three';

/* ---------- The column ---------- */
export const COLUMN = {
	yMin:      1.6,    // eye height, standing on the mat
	yMax:    134.0,    // the crown
	rBottom:   4.2,    // the path hugs the axis down low — enclosed
	rTop:      9.5,    // and swings wider as it opens out
	turns:     0.55,   // just over half a revolution across the whole climb
	theta0:    0.0,
};

export const SPAN = COLUMN.yMax - COLUMN.yMin;

/* ---------- The seven stations ----------
   `y` is authored, `p` is derived, so moving a station never desyncs
   the rail, the jump targets or the dawn ramp. Gaps widen as you rise:
   12.4, 16, 20, 24, 28, 32 — the climb opens up rather than marching. */
const STATION_DEFS = [
	{ id: 'root',    sanskrit: 'Mūlādhāra',     name: 'Root',         y:   1.6, holds: 'The studio, hours, your first class' },
	{ id: 'sacral',  sanskrit: 'Svādhiṣṭhāna',  name: 'Sacral',       y:  14.0, holds: 'The schedule · vinyasa flow' },
	{ id: 'solar',   sanskrit: 'Maṇipūra',      name: 'Solar plexus', y:  30.0, holds: 'Power vinyasa · mat pilates' },
	{ id: 'heart',   sanskrit: 'Anāhata',       name: 'Heart',        y:  50.0, holds: 'Principles · no judgment' },
	{ id: 'throat',  sanskrit: 'Viśuddha',      name: 'Throat',       y:  74.0, holds: 'Instructors · the newsletter' },
	{ id: 'brow',    sanskrit: 'Ājñā',          name: 'Third eye',    y: 102.0, holds: 'Philosophy · meditation · pranayama' },
	{ id: 'crown',   sanskrit: 'Sahasrāra',     name: 'Crown',        y: 134.0, holds: 'Membership · the invitation' },
];

export const STATIONS = STATION_DEFS.map(s => ({ ...s, p: (s.y - COLUMN.yMin) / SPAN }));

/* ---------- The camera path ----------
   A lazy helix. A pure vertical dolly gives no parallax and reads as a
   lift; half a turn across 132 metres reads as rising *through* a place. */
export function radiusAt(p) {
	const e = p * p * (3 - 2 * p);               // ease so the opening-out is felt late
	return THREE.MathUtils.lerp(COLUMN.rBottom, COLUMN.rTop, e);
}

export function thetaAt(p) {
	return COLUMN.theta0 + p * COLUMN.turns * Math.PI * 2;
}

export function heightAt(p) {
	return COLUMN.yMin + p * SPAN;
}

export function positionAt(p, out = new THREE.Vector3()) {
	const th = thetaAt(p), r = radiusAt(p);
	return out.set(Math.cos(th) * r, heightAt(p), Math.sin(th) * r);
}

/* Facing: tangent to the helix, so the world wheels slowly past. */
export function yawAt(p) {
	return thetaAt(p) + Math.PI / 2;
}

/* Pitch: eyes down on the mat at the start, level through the middle,
   lifted to the horizon at the crown. This is the emotional arc of the
   climb expressed as a single angle.

   Kept shallow at the start on purpose. At -17° two thirds of the opening
   frame was unlit floor, which averages to black however well the scene
   is lit — the fix for a dark first shot is composition, not more lamps. */
export function pitchAt(p) {
	const e = p * p * (3 - 2 * p);
	return THREE.MathUtils.degToRad(THREE.MathUtils.lerp(-9, 11, e));
}

/* Which way the camera is looking at `p`. The helix faces along its own
   tangent, which points *away* from the column — so anything meant to be
   seen has to be placed outward, not on the axis. */
export function forwardAt(p, out = new THREE.Vector3()) {
	const yaw = yawAt(p);
	return out.set(-Math.sin(yaw), 0, -Math.cos(yaw));
}

/* A point `distance` metres in front of the visitor at `p`. Objects sited
   this way stay framed if the helix is retuned, which hand-placed
   coordinates would not. */
export function aheadOf(p, distance, out = new THREE.Vector3()) {
	const yaw = yawAt(p);
	positionAt(p, out);
	out.x -= Math.sin(yaw) * distance;
	out.z -= Math.cos(yaw) * distance;
	return out;
}

/* Where the cairn stands. Declared here rather than in `cairn.js` so the
   scaffold can keep its standing stones out of the view without importing
   the thing it is making room for. */
export const CAIRN_SITE = aheadOf(STATIONS[3].p, 8.5, new THREE.Vector3());

/* The sun sits just off the heading you arrive on, so the crown lands on
   the sunrise. Derived rather than hardcoded — retuning `turns` must not
   cost you the payoff.

   Note the conversion. A yaw is a rotation about Y, so it points along
   (-sin, -cos); an azimuth here indexes (cos, sin) in the xz-plane. They
   are not the same number, and an earlier version set this to
   `yawAt(1) - 9°` as though they were, leaving the sun 63° off the heading
   for the entire climb. The test that was meant to catch it subtracted the
   two values it had just defined in terms of each other and reported the
   9° it had put there itself. It now measures the angle between the
   forward vector and the sun's horizontal direction, which is the thing
   that was actually wrong. */
export const SUN_AZIMUTH =
	-yawAt(1) - Math.PI / 2 + THREE.MathUtils.degToRad(9);

/* ---------- Breath ----------
   Four seconds in, six out. The asymmetry matters: an even sine reads
   as a machine, a long exhale reads as a body. */
export const BREATH = {
	inhale: 4.0,
	exhale: 6.0,
	get period() { return this.inhale + this.exhale; },
};

/* ---------- The dawn ramp ----------
   Keyframes over `p`. Colours are the studio's own palette — sand, clay,
   moss, paper — never a nebula. Sky zeniths desaturate toward blue only
   as far as a real morning does, so the warm horizon still governs.

   `sunColor` is a *key light*, not a sky colour, and the two cannot be
   the same value. The ember keyframe originally used 0xb8562a — a fine
   colour for a band of sky, but as linear light it is (0.476, 0.093,
   0.024): green a fifth of red, blue a twentieth. Measured at the heart,
   the directional sun supplies 93.5% of everything landing on the cairn,
   so that ratio became the ratio of every lit surface and the stones came
   out as terracotta pots. The saturation now lives in `skyGlow`, which
   only paints the horizon; the sun that touches objects is a far paler
   warm. Two earlier attempts — greying the stone albedo, cooling the
   hemisphere — were both adjusting the other 6.5%.

   `hemiSky` stays cool the whole way up regardless. Skylight does not
   turn brown at sunrise, which is why a sunrise photograph has warm
   highlights and cool shadows.

   `exposure` is held under 1 through the dark half so the blue hour keeps
   its weight, easing to neutral once the sun is doing the work. It is art
   direction, not simulation.

   It went through two wrong versions first, both caused by an instrument
   that was not measuring the shipped image:

     1. It ran 2.60 → 1.12, to rescue a root frame that measured almost
        black. The reading came from a WebGLRenderTarget, which three.js
        leaves in linear space — every value understated by the sRGB
        transfer curve. The root was never black.
     2. Corrected for that, exposure still appeared to do nothing. three.js
        disables tone mapping entirely when rendering into a render target,
        so the harness had been measuring an untone-mapped image the whole
        time, and `toneMappingExposure` genuinely had no effect on it.

   Both are fixed: the sky, mist and mote shaders now include
   <tonemapping_fragment>, and `_verify.html` reads the canvas rather than
   a render target. The numbers below were chosen against that. */
export const DAWN = [
	{
		/* Blue hour is dark but never black — the sky is a deep luminous
		   blue and the stones read as silhouettes against it. Rendering
		   this literally unlit means arriving at a black screen. */
		p: 0.00, label: 'blue hour',
		sunElev: -9,  sunColor: 0x4a5c76, sunI: 0.18,
		skyZenith: 0x1b2230, skyHorizon: 0x3d4550, skyGlow: 0x4a5364, glowTight: 5.5,
		hemiSky: 0x44506a, hemiGround: 0x1c1e18, hemiI: 0.75,
		ambColor: 0x2e3646, ambI: 0.55,
		fog: 0x2b3038, fogNear: 4,  fogFar: 95,
		exposure: 0.70, bloom: 0.20,
	},
	{
		p: 0.18, label: 'first light',
		sunElev: -3.5, sunColor: 0xa07a5e, sunI: 0.62,
		skyZenith: 0x232b38, skyHorizon: 0x5e4c40, skyGlow: 0x87593c, glowTight: 4.6,
		hemiSky: 0x4e535c, hemiGround: 0x262419, hemiI: 0.80,
		ambColor: 0x3a3a38, ambI: 0.58,
		fog: 0x35322b, fogNear: 6,  fogFar: 135,
		exposure: 0.76, bloom: 0.26,
	},
	{
		p: 0.38, label: 'the ember',
		sunElev:  0.4, sunColor: 0xd9976e, sunI: 1.45,
		skyZenith: 0x2e2f38, skyHorizon: 0x8a5638, skyGlow: 0xc06438, glowTight: 3.4,
		hemiSky: 0x525c70, hemiGround: 0x2c2820, hemiI: 0.78,
		ambColor: 0x3e4250, ambI: 0.52,
		fog: 0x463a2e, fogNear: 10, fogFar: 195,
		exposure: 0.88, bloom: 0.38,
	},
	{
		p: 0.58, label: 'breaking',
		sunElev:  4.5, sunColor: 0xeeb184, sunI: 2.35,
		skyZenith: 0x3c4048, skyHorizon: 0xb87a5a, skyGlow: 0xe0a066, glowTight: 2.6,
		hemiSky: 0x6b7688, hemiGround: 0x363024, hemiI: 0.72,
		ambColor: 0x4e4a4a, ambI: 0.46,
		fog: 0x5c4c3c, fogNear: 16, fogFar: 290,
		exposure: 0.96, bloom: 0.44,
	},
	{
		p: 0.78, label: 'open',
		sunElev:  9.5, sunColor: 0xf5c98a, sunI: 3.00,
		skyZenith: 0x7d8896, skyHorizon: 0xd4a085, skyGlow: 0xf0c89a, glowTight: 2.1,
		hemiSky: 0x93a3b4, hemiGround: 0x4a5238, hemiI: 0.80,
		ambColor: 0x9a8a76, ambI: 0.48,
		fog: 0x9a8a76, fogNear: 26, fogFar: 430,
		exposure: 1.02, bloom: 0.40,
	},
	{
		p: 1.00, label: 'full morning',
		sunElev: 16.0, sunColor: 0xfff0d8, sunI: 3.40,
		skyZenith: 0x9fb3c4, skyHorizon: 0xefe6d5, skyGlow: 0xfdf2dc, glowTight: 1.7,
		hemiSky: 0xbcc9d4, hemiGround: 0x7a8568, hemiI: 0.92,
		ambColor: 0xd8cdb8, ambI: 0.55,
		fog: 0xd8cdb8, fogNear: 40, fogFar: 640,
		exposure: 1.00, bloom: 0.34,
	},
];

const COLOR_KEYS  = ['sunColor', 'skyZenith', 'skyHorizon', 'skyGlow', 'hemiSky', 'hemiGround', 'ambColor', 'fog'];
const SCALAR_KEYS = ['sunElev', 'sunI', 'glowTight', 'hemiI', 'ambI', 'fogNear', 'fogFar', 'exposure', 'bloom'];

/* A reusable state object — sampled every frame, so it must not allocate. */
export function makeDawnState() {
	const s = {};
	for (const k of COLOR_KEYS)  s[k] = new THREE.Color();
	for (const k of SCALAR_KEYS) s[k] = 0;
	s.label = '';
	return s;
}

/* Sample the ramp at `p` into `out`. Colours interpolate in the renderer's
   linear working space, which is what you want for light. */
export function sampleDawn(p, out) {
	p = THREE.MathUtils.clamp(p, 0, 1);

	let i = 0;
	while (i < DAWN.length - 2 && p > DAWN[i + 1].p) i++;
	const a = DAWN[i], b = DAWN[i + 1];
	const span = b.p - a.p;
	const raw = span > 1e-6 ? (p - a.p) / span : 0;
	const t = raw * raw * (3 - 2 * raw);          // smooth the seams between keys

	for (const k of COLOR_KEYS) {
		out[k].setHex(a[k], THREE.SRGBColorSpace);
		out[k].lerp(_tmp.setHex(b[k], THREE.SRGBColorSpace), t);
	}
	for (const k of SCALAR_KEYS) out[k] = THREE.MathUtils.lerp(a[k], b[k], t);
	out.label = t < 0.5 ? a.label : b.label;
	return out;
}
const _tmp = new THREE.Color();

/* World-space sun direction for a given elevation, on the fixed azimuth.
   Points *from* the sun toward the scene, matching DirectionalLight usage. */
export function sunPosition(elevDeg, distance = 900, out = new THREE.Vector3()) {
	const el = THREE.MathUtils.degToRad(elevDeg);
	return out.set(
		Math.cos(el) * Math.cos(SUN_AZIMUTH) * distance,
		Math.sin(el) * distance,
		Math.cos(el) * Math.sin(SUN_AZIMUTH) * distance
	);
}

/* ---------- Quality tiers ---------- */
export function detectQuality() {
	const ua = navigator.userAgent;
	const isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(ua);
	const cores = navigator.hardwareConcurrency || 4;
	const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

	if (isMobile || cores <= 2) {
		return { tier: 'low',  bloom: false, motes: 1200, mist: 3, pixelRatio: 1,    reduced };
	}
	if (cores <= 6) {
		return { tier: 'med',  bloom: true,  motes: 3000, mist: 5, pixelRatio: 1.35, reduced };
	}
	return   { tier: 'high', bloom: true,  motes: 5000, mist: 7, pixelRatio: 1.75, reduced };
}

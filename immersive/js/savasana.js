/* ============================================================
   Savasana — the coda.

   Every practice ends on the floor. The climb ends by lying down on
   the mat at the summit and looking up at the sky it rose through,
   which is an unusual way for a page to finish: almost everything on
   the web ends at its climax, and a yoga studio is the one client for
   whom stopping *after* the peak is the honest shape.

   It reuses the mat the crown already lays. The whole ascent was a
   hundred and thirty-two metres of climbing to reach a mat — the same
   object it began on — and lying down on it is the argument closing
   rather than a new scene starting.
   ============================================================ */
import * as THREE from 'three';

/* How high the eye sits above the mat when lying on it. */
const EYE = 0.24;

/* Pitch of the gaze. Not ninety degrees: straight up is the singularity
   of a lookAt with a vertical up-vector, and it also has nowhere to
   compose toward. Seventy-eight degrees reads unmistakably as lying
   down while leaving the frame a field of open sky. */
const GAZE = THREE.MathUtils.degToRad(78);

export function savasanaPose(crown) {
	const mat = new THREE.Vector3();
	crown.mat.getWorldPosition(mat);

	const position = new THREE.Vector3(mat.x, mat.y + EYE, mat.z);

	// feet toward the gate, so the gaze lifts along the sun's own bearing
	const lookAt = position.clone().addScaledVector(
		new THREE.Vector3(
			crown.sunDir.x * Math.cos(GAZE),
			Math.sin(GAZE),
			crown.sunDir.z * Math.cos(GAZE)
		).normalize(), 60);

	return { position, lookAt };
}

/* ============================================================
   What rest does to the world.

   Nothing structural — no new geometry, and deliberately so. Lying in
   savasana you should be looking at an empty sky. The only changes are
   the ones a body makes: the light softens, the air stops moving, and
   the motes overhead become the only thing left to watch.
   ============================================================ */
export function applyRest(rest, { renderer, scene, mist, motes, bloomPass, dawnState }) {
	const r = THREE.MathUtils.clamp(rest, 0, 1);
	if (r <= 1e-4) return;

	// the sky opens a little further as you let go
	renderer.toneMappingExposure = dawnState.exposure * (1 + r * 0.09);
	scene.fog.far = dawnState.fogFar * (1 + r * 0.35);

	// the weather settles with you
	mist.userData.material.uniforms.uOpacity.value *= 1 - r * 0.85;

	// and the motes are all that is left moving
	const mu = motes.userData.material.uniforms;
	mu.uGain.value *= 1 + r * 0.55;

	if (bloomPass) bloomPass.strength = dawnState.bloom * (1 + r * 0.30);
}

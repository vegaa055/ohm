/* ============================================================
   Dawn — the sky dome and the light rig, both driven by `p`.

   Every ShaderMaterial here ends with <tonemapping_fragment> and
   <colorspace_fragment>. Without them a raw shader writes its working
   -space colour straight to the framebuffer: it skips the filmic curve
   and the sRGB encode, so the sky ignores exposure entirely. Since the
   sky fills most of most frames, that made `toneMappingExposure` look
   like a dead control — changing it moved the measured image by a
   percent or two, because only the ground was listening.

   The sun rises because you do. Elevation, colour, fog depth and
   exposure are all sampled from the same ramp on every frame, so
   they can never disagree with each other — which is the usual way
   a sky like this falls apart.
   ============================================================ */
import * as THREE from 'three';
import { makeDawnState, sampleDawn, sunPosition, SUN_AZIMUTH } from './config.js';

/* ============================================================
   Sky dome — a gradient with a warm band sitting on the horizon
   and a sun disc that only appears once the sun clears it.
   ============================================================ */
export function createSky(radius = 900) {
	// generous tessellation keeps a very smooth gradient free of banding
	const geo = new THREE.SphereGeometry(radius, 64, 40);

	const mat = new THREE.ShaderMaterial({
		side: THREE.BackSide,
		depthWrite: false,
		fog: false,
		uniforms: {
			uZenith:   { value: new THREE.Color(0x0f1218) },
			uHorizon:  { value: new THREE.Color(0x272b2b) },
			uGlow:     { value: new THREE.Color(0x2f3742) },
			uTight:    { value: 5.5 },
			uSunDir:   { value: new THREE.Vector3(1, 0, 0) },
			uSunColor: { value: new THREE.Color(0xffffff) },
			uSunI:     { value: 0.0 },
		},
		vertexShader: /* glsl */`
			varying vec3 vDir;
			void main() {
				vDir = normalize(position);
				// translated to the camera so the dome never has an inside edge
				vec4 mv = modelViewMatrix * vec4(position, 1.0);
				gl_Position = projectionMatrix * mv;
			}
		`,
		fragmentShader: /* glsl */`
			uniform vec3  uZenith;
			uniform vec3  uHorizon;
			uniform vec3  uGlow;
			uniform float uTight;
			uniform vec3  uSunDir;
			uniform vec3  uSunColor;
			uniform float uSunI;
			varying vec3  vDir;

			void main() {
				vec3 d = normalize(vDir);

				// vertical gradient, biased so most of the drama sits low
				float h = clamp(d.y * 0.5 + 0.5, 0.0, 1.0);
				vec3 col = mix(uHorizon, uZenith, pow(h, 0.62));

				/* Warm band hugging the horizon, concentrated toward the sun.

				   The horizontal component has to be guarded. At the zenith
				   d.x and d.z both go to zero, and normalising that amplifies
				   floating-point noise into an arbitrary bearing — which drew
				   a soft cone converging on the pole. Invisible for the whole
				   climb, because nothing before savasana ever looks straight
				   up. The horiz factor also fades the term out as it nears
				   the singularity, which is where it means nothing anyway. */
				float band  = exp(-abs(d.y) * uTight);
				vec2  dh    = vec2(d.x, d.z);
				float dhLen = length(dh);
				float horiz = smoothstep(0.0, 0.14, dhLen);
				float toSun = dhLen > 1e-5
					? max(dot(dh / dhLen, normalize(vec2(uSunDir.x, uSunDir.z))), 0.0)
					: 0.0;
				col = mix(col, uGlow, band * pow(toSun, 2.2) * horiz * 0.85);

				// broad halo, then the disc itself
				float cosA = max(dot(d, normalize(uSunDir)), 0.0);
				col += uSunColor * pow(cosA, 220.0) * uSunI * 0.55;
				col += uSunColor * smoothstep(0.9993, 0.9998, cosA) * uSunI * 2.2;

				// a touch of ground haze below the horizon so the dome bottom
				// does not read as a hard lid
				col = mix(col, uHorizon * 0.72, smoothstep(0.0, -0.30, d.y));

				gl_FragColor = vec4(col, 1.0);

				#include <tonemapping_fragment>
				#include <colorspace_fragment>
			}
		`,
	});

	const mesh = new THREE.Mesh(geo, mat);
	mesh.name = 'sky';
	mesh.frustumCulled = false;
	mesh.renderOrder = -1000;
	mesh.userData.material = mat;
	return mesh;
}

/* ============================================================
   The rig: one directional sun, a hemisphere for sky bounce, and a
   low ambient so nothing in shadow goes fully black.
   ============================================================ */
export class DawnRig {
	constructor(scene, renderer, sky) {
		this.scene = scene;
		this.renderer = renderer;
		this.sky = sky;
		this.state = makeDawnState();

		this.sun = new THREE.DirectionalLight(0xffffff, 0);
		this.sun.position.set(1, 0, 0);
		scene.add(this.sun, this.sun.target);

		this.hemi = new THREE.HemisphereLight(0x2c3440, 0x14150f, 0.36);
		scene.add(this.hemi);

		this.ambient = new THREE.AmbientLight(0x1c212a, 0.30);
		scene.add(this.ambient);

		scene.fog = new THREE.Fog(0x1a1c1b, 4, 95);

		this._sunPos = new THREE.Vector3();
		this._sunDir = new THREE.Vector3();

		this.apply(0);
	}

	/* Sample and push. Called every frame — allocates nothing. */
	apply(p, breathBias = 0) {
		const s = sampleDawn(p, this.state);

		sunPosition(s.sunElev, 900, this._sunPos);
		this.sun.position.copy(this._sunPos);
		this.sun.color.copy(s.sunColor);
		this.sun.intensity = s.sunI;

		this.hemi.color.copy(s.hemiSky);
		this.hemi.groundColor.copy(s.hemiGround);
		this.hemi.intensity = s.hemiI;

		this.ambient.color.copy(s.ambColor);
		this.ambient.intensity = s.ambI;

		// The fog opens on the exhale — the world seems to widen as you
		// let go. Tiny, deliberately below the threshold of notice.
		const ease = 1 + breathBias * 0.035;
		this.scene.fog.color.copy(s.fog);
		this.scene.fog.near = s.fogNear;
		this.scene.fog.far  = s.fogFar * ease;

		const u = this.sky.userData.material.uniforms;
		u.uZenith.value.copy(s.skyZenith);
		u.uHorizon.value.copy(s.skyHorizon);
		u.uGlow.value.copy(s.skyGlow);
		u.uTight.value = s.glowTight;
		u.uSunColor.value.copy(s.sunColor);
		u.uSunI.value = Math.max(0, s.sunI);
		this._sunDir.copy(this._sunPos).normalize();
		u.uSunDir.value.copy(this._sunDir);

		this.renderer.toneMappingExposure = s.exposure;
		return s;
	}

	get sunDirection() { return this._sunDir; }
}

/* ============================================================
   Mist decks — the layers you rise through. Cheap: a handful of big
   planes with scrolling value noise, tinted from the live fog colour
   so they can never drift out of agreement with the sky.
   ============================================================ */
export function createMist(count = 5, yLow = 6, yHigh = 96) {
	const group = new THREE.Group();
	group.name = 'mist';

	const mat = new THREE.ShaderMaterial({
		transparent: true,
		depthWrite: false,
		side: THREE.DoubleSide,
		fog: false,
		uniforms: {
			uTime:    { value: 0 },
			uColor:   { value: new THREE.Color(0x9a8a76) },
			uOpacity: { value: 0.34 },
		},
		vertexShader: /* glsl */`
			varying vec2 vUv;
			varying float vSeed;
			attribute float aSeed;
			void main() {
				vUv = uv;
				vSeed = aSeed;
				gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
			}
		`,
		fragmentShader: /* glsl */`
			uniform float uTime;
			uniform vec3  uColor;
			uniform float uOpacity;
			varying vec2  vUv;
			varying float vSeed;

			float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
			float noise(vec2 p){
				vec2 i = floor(p), f = fract(p);
				f = f * f * (3.0 - 2.0 * f);
				return mix(mix(hash(i), hash(i + vec2(1,0)), f.x),
				           mix(hash(i + vec2(0,1)), hash(i + vec2(1,1)), f.x), f.y);
			}
			float fbm(vec2 p){
				float v = 0.0, a = 0.5;
				for (int i = 0; i < 4; i++) { v += a * noise(p); p *= 2.03; a *= 0.5; }
				return v;
			}

			void main() {
				vec2 q = vUv * 3.4 + vec2(uTime * 0.006 + vSeed * 13.0, uTime * 0.004);
				float n = fbm(q);
				n = smoothstep(0.34, 0.86, n);

				// fade the rim so a deck never shows its own edge
				vec2 d = vUv - 0.5;
				float rim = smoothstep(0.5, 0.16, length(d));

				float a = n * rim * uOpacity;
				if (a < 0.004) discard;
				gl_FragColor = vec4(uColor, a);

				#include <tonemapping_fragment>
				#include <colorspace_fragment>
			}
		`,
	});

	for (let i = 0; i < count; i++) {
		const t = count === 1 ? 0 : i / (count - 1);
		// decks bunch low, where the air is thick, and thin out with height
		const y = yLow + Math.pow(t, 1.55) * (yHigh - yLow);
		const size = 180 + t * 420;

		const geo = new THREE.PlaneGeometry(size, size, 1, 1);
		const seeds = new Float32Array(geo.attributes.position.count).fill(i * 0.61);
		geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));

		const m = new THREE.Mesh(geo, mat);
		m.rotation.x = -Math.PI / 2;
		m.position.set(0, y, 0);
		m.renderOrder = 6;
		m.frustumCulled = false;
		group.add(m);
	}

	group.userData.material = mat;
	return group;
}

/* ============================================================
   Motes — pollen rather than dust. They brighten when they sit
   between the camera and the sun, which is the only cue that
   actually sells low, raking light.
   ============================================================ */
export function createMotes(count = 3000, yLow = 0, yHigh = 150, radius = 70) {
	const positions = new Float32Array(count * 3);
	const seeds = new Float32Array(count);
	const sizes = new Float32Array(count);

	for (let i = 0; i < count; i++) {
		const a = Math.random() * Math.PI * 2;
		const r = Math.sqrt(Math.random()) * radius;
		positions[i * 3]     = Math.cos(a) * r;
		positions[i * 3 + 1] = yLow + Math.random() * (yHigh - yLow);
		positions[i * 3 + 2] = Math.sin(a) * r;
		seeds[i] = Math.random();
		sizes[i] = 0.6 + Math.random() * 1.7;
	}

	const geo = new THREE.BufferGeometry();
	geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
	geo.setAttribute('aSeed',    new THREE.BufferAttribute(seeds, 1));
	geo.setAttribute('aSize',    new THREE.BufferAttribute(sizes, 1));

	const mat = new THREE.ShaderMaterial({
		transparent: true,
		depthWrite: false,
		blending: THREE.AdditiveBlending,
		uniforms: {
			uTime:   { value: 0 },
			uPixel:  { value: window.devicePixelRatio || 1 },
			uSunDir: { value: new THREE.Vector3(1, 0, 0) },
			uLit:    { value: new THREE.Color(0xfff0d8) },
			uDim:    { value: new THREE.Color(0x6b6152) },
			uSpan:   { value: yHigh - yLow },
			uLow:    { value: yLow },
			uGain:   { value: 1.0 },
		},
		vertexShader: /* glsl */`
			attribute float aSeed;
			attribute float aSize;
			uniform float uTime;
			uniform float uPixel;
			uniform vec3  uSunDir;
			uniform float uSpan;
			uniform float uLow;
			varying float vLit;
			varying float vAlpha;

			void main() {
				vec3 p = position;

				// slow convection with wrap-around, plus a wandering drift
				float rise = uTime * (0.10 + aSeed * 0.16);
				p.y = uLow + mod(p.y - uLow + rise, uSpan);
				p.x += sin(uTime * 0.13 + aSeed * 27.0) * 0.9;
				p.z += cos(uTime * 0.11 + aSeed * 19.0) * 0.9;

				vec4 mv = modelViewMatrix * vec4(p, 1.0);

				// a mote glows when the camera is looking through it at the sun
				vec3 toCam = normalize(-mv.xyz);
				vec3 sunView = normalize((viewMatrix * vec4(uSunDir, 0.0)).xyz);
				vLit = pow(max(dot(-toCam, sunView), 0.0), 3.0);

				/* Clamped at both ends. Unclamped, point size goes as 1/distance,
				   so a mote a couple of metres from the lens becomes a
				   hundred-pixel white disc — at the crown the frame filled
				   with what looked like dirt on the glass. The near limit
				   caps the divisor; the outer min caps the result. */
				gl_PointSize = min(
					aSize * uPixel * (1.0 + vLit * 1.5) * (150.0 / max(-mv.z, 7.0)),
					9.0 * uPixel);
				gl_Position = projectionMatrix * mv;

				vAlpha = smoothstep(0.6, 4.0, -mv.z) * (1.0 - smoothstep(60.0, 130.0, -mv.z));
			}
		`,
		fragmentShader: /* glsl */`
			uniform vec3  uLit;
			uniform vec3  uDim;
			uniform float uGain;
			varying float vLit;
			varying float vAlpha;

			void main() {
				vec2 c = gl_PointCoord - 0.5;
				float m = smoothstep(0.5, 0.06, length(c));
				if (m < 0.01) discard;
				vec3 col = mix(uDim, uLit, vLit);
				gl_FragColor = vec4(col, m * vAlpha * (0.09 + vLit * 0.8) * uGain);

				#include <tonemapping_fragment>
				#include <colorspace_fragment>
			}
		`,
	});

	const pts = new THREE.Points(geo, mat);
	pts.name = 'motes';
	pts.frustumCulled = false;
	pts.renderOrder = 12;
	pts.userData.material = mat;
	return pts;
}

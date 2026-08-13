/* ============================================================
   The mandala — the week as a wheel.

   A week is a cycle and the studio sells "a practice you can return
   to, daily", so the schedule is drawn as one: angle is the day,
   radius is the hour. That is not decoration. A list cannot show you
   that the studio opens two hours later on Sunday and closes three
   hours earlier, or that every class before nine is Pilates; the
   wheel shows both without being read.

   It is an annulus, not a disc. The ascent path passes the sacral
   station at radius 4.33 from the column axis, so a filled disc would
   intersect the camera — and rising up through the eye of the week is
   a better arrival than skimming over it anyway.

   Geometry convention throughout: +x right, +y up, angles CCW from
   +x, matching the mesh's local space. The canvas is y-down, so every
   angle is negated exactly once, at the drawing call.
   ============================================================ */
import * as THREE from 'three';
import { HOURS, DAYS, SESSIONS, CLASSES, sessionConflict } from './schedule-data.js';

export const MANDALA = {
	y:        14.0,   // the sacral station's altitude
	rInner:    6.5,   // 06:00, and the clearance the camera rises through
	rTime:    13.5,   // 21:00
	rLabel:   14.5,
	rOuter:   15.2,
};

const TEX = 2048;
const C = TEX / 2;
const SECTOR = (Math.PI * 2) / 7;
const PAD = 0.018;                       // angular breathing room between days

/* ---------- the two mappings, and their inverses ---------- */

export function hourToRadius(h) {
	const t = (h - HOURS.min) / (HOURS.max - HOURS.min);
	return MANDALA.rInner + t * (MANDALA.rTime - MANDALA.rInner);
}

export function radiusToHour(r) {
	const t = (r - MANDALA.rInner) / (MANDALA.rTime - MANDALA.rInner);
	return HOURS.min + t * (HOURS.max - HOURS.min);
}

/* Monday sits at the top and the week runs clockwise, as a clock does. */
export function dayAngles(i) {
	const a1 = Math.PI / 2 - i * SECTOR;
	return { a0: a1 - SECTOR, a1 };
}

export function angleToDay(phi) {
	// how far clockwise from the top, normalised into [0, 2π)
	let d = Math.PI / 2 - phi;
	d = ((d % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
	return Math.min(6, Math.floor(d / SECTOR));
}

const px = worldR => (worldR / MANDALA.rOuter) * (TEX / 2);

/* ============================================================
   Drawing. Everything lands on one canvas, redrawn only when the
   selection changes — crisp type and one draw call beats a hundred
   little meshes, and it keeps the layout in a single source of truth.
   ============================================================ */

/* Annular sector path, in canvas space. The one place angles flip. */
function sectorPath(ctx, rIn, rOut, a0, a1) {
	ctx.beginPath();
	ctx.arc(C, C, rOut, -a1, -a0, false);
	ctx.arc(C, C, rIn,  -a0, -a1, true);
	ctx.closePath();
}

/* Text set along an arc, letter by letter — the defining typographic
   gesture of a mandala, and it labels each band without a legend.

   Below the centre the winding has to reverse, or every label on the
   bottom half of the wheel is set upside down. `dir` flips both the
   direction of travel and the glyph rotation; the start angle is
   always the leftmost end of the run, which is the larger angle when
   travelling backwards. */
function arcText(ctx, text, r, phiCentre, { size, colour, weight = 400, spacing = 0 }) {
	ctx.save();
	ctx.font = `${weight} ${size}px "Cormorant Garamond", Garamond, serif`;
	ctx.fillStyle = colour;
	ctx.textAlign = 'center';
	ctx.textBaseline = 'middle';

	const chars = [...text];
	const widths = chars.map(ch => ctx.measureText(ch).width + spacing);
	const total = widths.reduce((a, b) => a + b, 0);

	const ca = -phiCentre;
	const dir = Math.sin(ca) > 0 ? -1 : 1;      // below the centre, wind the other way

	let a = ca - dir * (total / r) / 2;
	for (let i = 0; i < chars.length; i++) {
		const step = (widths[i] / r) * dir;
		a += step / 2;
		ctx.save();
		ctx.translate(C + Math.cos(a) * r, C + Math.sin(a) * r);
		ctx.rotate(a + dir * Math.PI / 2);
		ctx.fillText(chars[i], 0, 0);
		ctx.restore();
		a += step / 2;
	}
	ctx.restore();
}

function drawMandala(ctx, state) {
	const { hoverDay, selected } = state;
	ctx.clearRect(0, 0, TEX, TEX);

	const rIn = px(MANDALA.rInner);
	const rTi = px(MANDALA.rTime);
	const rLa = px(MANDALA.rLabel);
	const rOu = px(MANDALA.rOuter);

	/* ---- the open-hours field, per day ----
	   Drawn against one shared scale, so Saturday and Sunday are
	   visibly shorter bands rather than being stretched to fit. */
	for (let i = 0; i < 7; i++) {
		const d = DAYS[i];
		const { a0, a1 } = dayAngles(i);
		const lit = hoverDay === i;

		sectorPath(ctx, px(hourToRadius(d.open)), px(hourToRadius(d.close)), a0 + PAD, a1 - PAD);
		ctx.fillStyle = lit ? 'rgba(239, 230, 213, 0.22)' : 'rgba(239, 230, 213, 0.105)';
		ctx.fill();

		// the closed hours, faintly, so the shortfall is legible as absence
		if (d.open > HOURS.min) {
			sectorPath(ctx, rIn, px(hourToRadius(d.open)), a0 + PAD, a1 - PAD);
			ctx.fillStyle = 'rgba(26, 22, 18, 0.22)';
			ctx.fill();
		}
		if (d.close < HOURS.max) {
			sectorPath(ctx, px(hourToRadius(d.close)), rTi, a0 + PAD, a1 - PAD);
			ctx.fillStyle = 'rgba(26, 22, 18, 0.22)';
			ctx.fill();
		}
	}

	/* ---- hour rings ---- */
	for (let h = HOURS.min; h <= HOURS.max; h++) {
		const major = h % 3 === 0;
		ctx.beginPath();
		ctx.arc(C, C, px(hourToRadius(h)), 0, Math.PI * 2);
		ctx.strokeStyle = major ? 'rgba(212, 200, 173, 0.34)' : 'rgba(212, 200, 173, 0.13)';
		ctx.lineWidth = major ? 2 : 1;
		ctx.stroke();
	}

	/* ---- day dividers ---- */
	for (let i = 0; i < 7; i++) {
		const { a1 } = dayAngles(i);
		ctx.beginPath();
		ctx.moveTo(C + Math.cos(-a1) * rIn, C + Math.sin(-a1) * rIn);
		ctx.lineTo(C + Math.cos(-a1) * rLa, C + Math.sin(-a1) * rLa);
		ctx.strokeStyle = 'rgba(212, 200, 173, 0.26)';
		ctx.lineWidth = 1.5;
		ctx.stroke();
	}

	/* ---- the classes ---- */
	for (const s of SESSIONS) {
		const { a0, a1 } = dayAngles(s.day);
		const r0 = px(hourToRadius(s.start));
		const r1 = px(hourToRadius(s.end));
		const dim = selected && selected !== s.classId;
		const on  = selected === s.classId;

		sectorPath(ctx, r0, r1, a0 + PAD * 2, a1 - PAD * 2);
		ctx.globalAlpha = dim ? 0.22 : 1;
		ctx.fillStyle = s.cls.tone;
		ctx.fill();

		if (on) {
			ctx.strokeStyle = 'rgba(253, 250, 242, 0.9)';
			ctx.lineWidth = 3;
			ctx.stroke();
		}

		/* The part of a class that falls outside opening hours, marked.
		   The wheel is the only place this contradiction is visible, so
		   it would be perverse to draw over it. */
		const clash = sessionConflict(s);
		if (clash) {
			const [cs, ce] = clash.kind === 'after'
				? [clash.bound, s.end]
				: [s.start, clash.bound];
			sectorPath(ctx, px(hourToRadius(cs)), px(hourToRadius(ce)), a0 + PAD * 2, a1 - PAD * 2);
			ctx.save();
			ctx.globalAlpha = dim ? 0.25 : 1;
			ctx.setLineDash([14, 10]);
			ctx.strokeStyle = 'rgba(253, 250, 242, 0.85)';
			ctx.lineWidth = 2.5;
			ctx.stroke();
			ctx.restore();
		}

		/* One size for every class. Scaling type to the band made a
		   two-hour workshop shout and a one-hour class whisper, which
		   says something the data does not — duration is already drawn,
		   by the thickness of the band it is written on. */
		const mid = (r0 + r1) / 2;
		const arcLen = (a1 - a0 - PAD * 4) * mid;
		const label = arcLen > 260 ? s.cls.name : s.cls.num;
		arcText(ctx, label, mid, (a0 + a1) / 2, {
			size: 28,
			colour: dim ? 'rgba(253, 250, 242, 0.30)' : 'rgba(253, 250, 242, 0.95)',
			spacing: 1.5,
		});
		ctx.globalAlpha = 1;
	}

	/* ---- hour labels, along the Sunday|Monday spoke at the top ---- */
	for (let h = HOURS.min; h <= HOURS.max; h += 3) {
		const r = px(hourToRadius(h));
		const x = C, y = C - r;
		ctx.save();
		ctx.fillStyle = 'rgba(15, 18, 24, 0.78)';
		ctx.beginPath();
		ctx.roundRect(x - 34, y - 20, 68, 40, 6);
		ctx.fill();
		ctx.font = '500 27px Manrope, system-ui, sans-serif';
		ctx.fillStyle = 'rgba(212, 200, 173, 0.92)';
		ctx.textAlign = 'center';
		ctx.textBaseline = 'middle';
		ctx.fillText(String(h).padStart(2, '0'), x, y + 1);
		ctx.restore();
	}

	/* ---- day names, upright on the rim ---- */
	for (let i = 0; i < 7; i++) {
		const { a0, a1 } = dayAngles(i);
		const mid = (a0 + a1) / 2;
		const x = C + Math.cos(-mid) * rLa;
		const y = C + Math.sin(-mid) * rLa;
		ctx.save();
		ctx.font = `${hoverDay === i ? 500 : 400} 52px "Cormorant Garamond", Garamond, serif`;
		ctx.fillStyle = hoverDay === i ? '#fdfaf2' : 'rgba(253, 250, 242, 0.62)';
		ctx.textAlign = 'center';
		ctx.textBaseline = 'middle';
		ctx.fillText(DAYS[i].short, x, y);
		ctx.restore();
	}

	/* ---- rim ---- */
	ctx.beginPath();
	ctx.arc(C, C, rOu - 3, 0, Math.PI * 2);
	ctx.strokeStyle = 'rgba(212, 200, 173, 0.34)';
	ctx.lineWidth = 2;
	ctx.stroke();

	ctx.beginPath();
	ctx.arc(C, C, rIn, 0, Math.PI * 2);
	ctx.strokeStyle = 'rgba(212, 200, 173, 0.40)';
	ctx.lineWidth = 2.5;
	ctx.stroke();
}

/* ============================================================
   The object
   ============================================================ */
export function createMandala() {
	const canvas = document.createElement('canvas');
	canvas.width = canvas.height = TEX;
	const ctx = canvas.getContext('2d');

	const texture = new THREE.CanvasTexture(canvas);
	texture.colorSpace = THREE.SRGBColorSpace;
	texture.anisotropy = 8;

	const geo = new THREE.RingGeometry(MANDALA.rInner, MANDALA.rOuter, 192, 1);
	// RingGeometry's own UVs run (angle, radius); the wheel needs a planar
	// map so the polar drawing above lands where it was drawn.
	const pos = geo.attributes.position;
	const uv = geo.attributes.uv;
	for (let i = 0; i < pos.count; i++) {
		uv.setXY(i,
			0.5 + pos.getX(i) / (2 * MANDALA.rOuter),
			0.5 + pos.getY(i) / (2 * MANDALA.rOuter));
	}
	uv.needsUpdate = true;

	const material = new THREE.MeshBasicMaterial({
		map: texture,
		transparent: true,
		side: THREE.DoubleSide,     // you meet it from underneath
		depthWrite: false,
		/* Exempt from the exposure ramp. The climb runs from a 2.6-stop
		   blue hour to a 1.12-stop morning, and a schedule that dims and
		   brightens with the weather is a schedule you cannot read at the
		   bottom of the wheel. Unmapped, it reads as light inscribed in
		   the air rather than as a surface being lit — which is also the
		   better idea. */
		toneMapped: false,
	});

	const mesh = new THREE.Mesh(geo, material);
	mesh.rotation.x = -Math.PI / 2;
	mesh.position.y = MANDALA.y;
	mesh.renderOrder = 8;
	mesh.name = 'mandala';

	const state = { hoverDay: null, selected: null };
	let dirty = true;

	const api = {
		mesh, material, texture, state,

		setHoverDay(i) {
			if (state.hoverDay === i) return;
			state.hoverDay = i;
			dirty = true;
		},
		select(classId) {
			if (state.selected === classId) return;
			state.selected = classId;
			dirty = true;
		},

		/* Inverse of the two mappings: a point on the wheel back to the
		   thing drawn there. Analytic, so picking cannot drift out of
		   agreement with the drawing the way a second set of hit-meshes
		   eventually would. */
		locate(localX, localY) {
			const r = Math.hypot(localX, localY);
			if (r < MANDALA.rInner || r > MANDALA.rOuter) return null;
			const day = angleToDay(Math.atan2(localY, localX));
			const hour = radiusToHour(r);
			const session = SESSIONS.find(s =>
				s.day === day && hour >= s.start && hour <= s.end) || null;
			return { day, hour, session, cls: session ? session.cls : null };
		},

		redraw() {
			if (!dirty) return;
			drawMandala(ctx, state);
			texture.needsUpdate = true;
			dirty = false;
		},

		/* The wheel breathes with everything else, but only in opacity —
		   its colour is left alone so the class tones stay themselves. */
		update(breathBias) {
			material.opacity = 0.93 + breathBias * 0.05;
		},

		dispose() { geo.dispose(); material.dispose(); texture.dispose(); },
	};

	api.redraw();
	return api;
}

export { CLASSES, SESSIONS };

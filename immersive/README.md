# Ascent — a climb, a sunrise, and lying down at the end of it

A prototype of the systems the Ohm immersive concept stands or falls on: a
climb that cannot be hurried, one continuous sunrise that the climb itself
appears to cause, the schedule drawn as a wheel at the sacral station, the
three principles stacked as a cairn at the heart, the membership invitation
arriving at the crown, and savasana after it. No build step, no framework,
no CDN at runtime — serve the folder and open `index.html`.

Everything else — the instructor pool, the real body copy at the remaining
stations — is deliberately absent. The rest of the geometry in here is
scaffolding.

## One number

The whole experience is a function of `p`, the normalised height of the
climb: 0 at the mat, 1 at the crown. Camera position, heading, pitch, sun
elevation, sky colour, fog depth, bloom and exposure are all sampled from
`p` on every frame. Nothing keeps its own clock, so nothing can drift out
of agreement with anything else.

Station altitudes are authored in metres and their `p` is derived:

```js
export const STATIONS = STATION_DEFS.map(s => ({ ...s, p: (s.y - COLUMN.yMin) / SPAN }));
```

Move a station and the rail, the jump targets and the light ramp all follow.
The verifier asserts this rather than trusting it.

## The rig

**A lazy helix, not a lift.** Half a turn across 132 metres. A pure vertical
dolly gives no parallax — nothing passes you, so you cannot tell you are
moving. 13.6 m of lateral displacement is enough that the standing stones
wheel slowly past.

**Pitch carries the emotional arc.** −9° at the mat, +11° at the crown. You
begin looking down at the floor and end looking up at the horizon, and that
is the whole story of the climb told with one angle.

**The sun is placed from the path, not hardcoded.** `SUN_AZIMUTH` is derived
from `yawAt(1)`, so the crown always lands facing the sunrise even if the
helix is retuned. Retuning `turns` must not silently cost you the payoff.

It was derived *wrongly* for most of this build. A yaw is a rotation about
Y and points along `(-sin, -cos)`; an azimuth here indexes `(cos, sin)` in
the xz-plane. Setting `SUN_AZIMUTH = yawAt(1) - 9°` treats them as the same
number, and left the sun **63° off** the heading for the entire climb — the
payoff the whole thing is built around, pointing somewhere else.

The test that was meant to catch it subtracted the two values it had just
defined in terms of each other and reported the 9° it had put there itself.
It now measures the angle between the camera's forward vector and the sun's
horizontal direction, in the world, which is the thing that was wrong. A
test written from the same mistake as the code cannot find the mistake.

**Breath is 4 s in, 6 s out.** Not a sine — the exhale is longer than the
inhale and settles rather than turning around, which is the difference
between a body and an oscillator. It drives camera lift, a sway a quarter
cycle behind it, and ±1.1° of field of view. Nobody sees the FOV move;
everybody feels it.

### The governor

Two lines do the work that the concept is actually about:

```js
this.target = THREE.MathUtils.clamp(
    this.target + delta,
    Math.max(0, this.p - MAX_LEAD),
    Math.min(1, this.p + MAX_LEAD)
);
```

Every input adds to a *target*; the camera eases toward it exponentially, so
motion is always decelerating and never overshoots. Clamping the **lead**
rather than the delta means a violent trackpad flick and a gentle push feel
like the same instrument — you can only ever queue six percent of the climb.
The studio's argument, enforced in the input layer instead of written on a
page. The verifier fires fifty full-scale nudges at it and asserts the target
moved 0.06.

Pointer lock, WASD and collision are all absent by design. Being carried
rather than walking is the point, and it means touch works without special
handling.

## The light

Six keyframes from blue hour to full morning, interpolated in the renderer's
linear working space. Colours are the studio's own palette — sand, clay,
moss, paper. There is no nebula anywhere in this file.

### Exposure, and two rounds of measuring the wrong image

Exposure runs 0.70 at the root to 1.02 near the top — held under 1 through
the dark half so the blue hour keeps its weight, easing to neutral once the
sun is doing the work. The climb measures 19 → 14 → 26 → 40 → 82 → 160 → 200,
a 10.6× swing.

Those numbers took three attempts, because the first two were tuned against
a harness that was not measuring the shipped image. Both failures were
silent — the tests passed, the ratios looked plausible, and the picture was
simply of something else:

1. **The render target was linear.** Readback from a `WebGLRenderTarget`
   comes back in the working colour space, so treating it as sRGB understated
   every value by roughly the transfer curve. The root frame measured ~1/255
   and looked black; it was really about 13/255, which is what a blue hour
   should be. Exposure got pushed to 2.60 to "rescue" it.
2. **Render targets are not tone-mapped at all.** three.js switches tone
   mapping off whenever it renders into one, since they are normally
   intermediate buffers and the filmic curve belongs at the end of the chain.
   So `toneMappingExposure` genuinely had no effect on anything measured —
   which is why retuning the ramp moved the numbers by one or two counts and
   the next change moved them by zero.

The tell for the second one was bit-identical results across two unrelated
edits. A probe rendering the sky at exposure 0.5, 1, 2 and 4 returned 197.4
every time.

Both are fixed: `_verify.html` now renders to the canvas with
`preserveDrawingBuffer` and reads that, and the sky, mist and mote shaders
end with `<tonemapping_fragment>` and `<colorspace_fragment>`. A raw
`ShaderMaterial` gets neither unless you ask — and since the sky fills most
of most frames, its absence made exposure look like a dead control while
also skipping the sRGB encode.

Two findings from the first round survive the correction, because they were
about composition rather than level:

- At the original −17° opening pitch, two thirds of the first frame was
  unlit floor, which averages to black however well the scene is lit. The
  fix for a dark first shot is framing, not lamps. It is −9° now.
- A stone floor rather than a dark olive one. A studio floor is stone, and
  moss under a pre-dawn sky resolves to nothing.

### A sky colour is not a key light

The cairn at the heart came out looking like terracotta pots. Two plausible
fixes did nothing: greying the stone albedo, then keeping the hemisphere
cool through the warm keyframes. Measuring instead of guessing found why —
at the heart the directional sun supplies **93.5%** of everything landing on
the stones, so both fixes were adjusting the other 6.5%.

The cause was the ember keyframe's `sunColor`, `0xb8562a`. A fine colour for
a band of sky; as linear light it is `(0.476, 0.093, 0.024)` — green a fifth
of red, blue a twentieth. Every lit surface inherited that ratio.

The saturation now lives in `skyGlow`, which only paints the horizon, while
the sun that actually touches objects is a much paler warm. The rule the
ramp follows: **a colour used to paint the sky and a colour used to light
objects are different values, even when they describe the same sun.**

### The lamp, and the dip

A single warm practical burns beside the mat. Blue hour is all one cold hue
and the opening frame needs something to read against — and a studio at dawn
would have exactly one light on.

Leaving it produces a real brightness dip in the first five percent of the
climb (19 → 14). That is kept. Walking away from the only warm light in
the world *should* feel like something, and the lamp lingers as a shrinking
point below you, which is the best altitude cue the early climb has.

So the render test asserts the invariant that actually matters — the sky
brightens monotonically from the second sample onward, and the sunrise proper
(elevation, intensity, fog depth) is monotonic across the entire ramp — and
documents the root as an explicit exception rather than quietly widening a
tolerance until it passes.

## The mandala

The schedule, at the sacral station: **angle is the day, radius is the hour.**

That is not decoration. Rendering a week as a wheel shows, without being
read, two things a vertical list cannot: that the studio opens later and
closes earlier at the weekend — Saturday's band is 11 hours against a
weekday's 15, Sunday's is 9 — and that everything before nine in the
morning is Pilates. Every day is drawn against the same 06:00–21:00 scale
rather than being stretched to fill its own sector, which is what makes
the short days read as short.

It is an **annulus**, not a disc. The ascent path passes the sacral station
at radius 4.33 from the column axis, so a filled disc would intersect the
camera. Rising up through the eye of the week is a better arrival anyway.

### Reading it means stopping

A radial chart is only legible face-on, so engaging the schedule eases the
camera up to a pose 29 m above the wheel looking down. The climb is passive;
reading is not. `Ascent.focusOn()` blends between the path pose and a focus
pose with a smootherstep on top of the usual exponential ease, and while
focused the scroll belongs to the wheel rather than the climb.

Two things step back during the transition, both for the same reason — the
climb's own furniture was getting in the way of the thing it brought you to:

- **Mist decks**, because two of them sit between the reading pose and the
  wheel, and from directly above their rim-fade draws soft circles across
  the schedule.
- **Station rings**, because from overhead they project as bright rust
  circles offset from the axis by the path radius, straight over the data.

### One source of truth

The whole wheel is one 2048² canvas texture, redrawn only when the selection
changes. Picking does not use a second set of hit-meshes — it raycasts the
ring, converts the hit to the mesh's local space and runs the *inverse* of
the two mappings:

```js
locate(localX, localY) {
    const r = Math.hypot(localX, localY);
    const day = angleToDay(Math.atan2(localY, localX));
    const hour = radiusToHour(r);
    …
}
```

Drawing and picking are two separate pieces of trigonometry over the same
data, and if they disagree by one sector the wheel still looks perfect while
every click is wrong. So the verifier takes the centre of each arc *as
drawn* and asks the picker what is there — all nine placements, round trip.

The type is set letter-by-letter along each arc, which is the defining
typographic gesture of the form and labels every band without a legend.
Below the centre the winding has to reverse, or the bottom half of the wheel
is set upside down.

### It found a contradiction in the site

Transcribing the schedule straight through surfaced one: **Yin & Restore
runs Sunday 18:00–19:30, and the footer closes the studio at 18:00 on
Sundays.** The class ends ninety minutes after the doors shut.

That is left in, not quietly corrected — the studio's hours are theirs to
set. The out-of-hours portion of the arc is drawn with a dashed outline and
the panel explains it in words. The assertion in `_verify.html` is that the
wheel *catches* the conflict, not that it does not exist; a test tuned until
the data looked clean would have thrown away the most useful thing here.

It is also the argument for the form, made by accident. A list can hold that
contradiction indefinitely without anyone noticing. A wheel draws it as an
arc sticking out past the closing ring.

## The cairn

The three principles at the heart, stacked. The studio's tagline is
"Honing the balance" and it has exactly three principles, so the object is
the argument rather than an illustration of it.

Order is bottom-to-top and carries meaning: **Mindful Spaces** is the
physical studio and the foundation, **Considered Practice** rests on it,
and **No Judgment** — the most human of the three — sits on top, where it
is the lightest thing and the first to be disturbed.

### The stack is a chain, not three rotations

Each stone hangs off a pivot placed at the contact point of the one below,
nested:

```
group → pivot0 → stone0
                 pivot1 → stone1
                          pivot2 → stone2
```

Tilting a lower pivot carries everything above it through the transform
hierarchy, for free. That is what a real cairn does, and it means the top
stone accumulates every disturbance in the stack and sways most without any
of that being written down. Measured over a long run: **2.3° < 5.6° <
12.8°** going up. The verifier asserts both the parenting and the ordering,
because neither is visible in a screenshot.

### Attention is the interaction

Every pivot is a damped spring. The forcing is two incommensurate sines so
it never quite repeats, and it is scaled by `1 - attention` while the
damping is stiffened by it. Left alone the cairn is always slightly
restless; look at it and it comes to rest — not frozen, *settled*. Balance
is something the visitor does, not something the model asserts. A readout
in the corner names the state (restless / settling / held) so the metaphor
is legible rather than merely true.

`prefers-reduced-motion` holds it still throughout. A swaying stack is
exactly the kind of idle drift that makes a motion-sensitive visitor ill.

### Siting it

The helix faces along its own tangent, which points *away* from the column
— so anything placed on the axis sits squarely behind the visitor. The
cairn is placed with `aheadOf(HEART.p, 8.5)`, which stays framed if the
helix is ever retuned. Two monoliths happened to fall between the reading
pose and the heart, so `scaffold.js` now walks any standing stone outward
along its own bearing until it is 11 m clear of the site — pushed rather
than dropped, so the ring keeps its count.

## The crown

The climb has spent 132 metres in open air with nothing underfoot but
floating stone. The summit is the first ground since the mat, and most of
what makes arriving feel like arriving is simply having somewhere to stand.

A threshold stands on it, aligned to `SUN_AZIMUTH` rather than to a
hardcoded bearing, so it frames whatever the dawn ramp is doing. Not a
doorway to anywhere — you are already here — but something to put the sun
inside, so the last thing the climb shows you is the thing that caused it.

And the mat returns. The same clay circle the climb began on, laid at the
summit, the only object up here that is not stone. The membership copy says
*a practice you can return to, daily*; the sun is the thing that returns
daily, and the mat is that argument put on the floor rather than in a
sentence.

### The invitation arrives on an exhale

Reaching the top is not a click, so the offer cannot wait for one. It waits
for a breath instead: once the visitor is at the crown **and has stopped
moving**, a floor of 2.5 seconds passes, and then it appears on the first
frame the breath stops rising. Typical wait is four seconds, bounded at six
and a half across every possible arrival phase — the verifier checks all
sixty.

That pause is the point. Arriving somewhere and being sold to in the same
instant would undo the climb, and "content reveals on the exhale" was the
one idea in the original concept that had not yet found a job.

The offer itself is **real markup**, not canvas. It is the only surface in
the whole experience anyone is meant to act on: it needs a focusable button,
a sensible reading order and text that exists whether or not WebGL ever
starts. It sits as a band across the lower third rather than a centred
modal, because covering the sunrise the whole climb was for would be a
strange way to ask for the sale.

### Two things the arrival shot cost

- **A dead edge case in the reveal.** The first version watched for the
  breath to fall through 0.5 and kept its previous sample from frames before
  the visitor arrived — so arriving at the wrong phase produced a crossing
  on the very first frame and the invitation appeared instantly, with no
  pause at all. The clock now starts on arrival and the stale sample is
  discarded with it.
- **The station ring.** Every station has a threshold torus centred on the
  path, and passing through one is the intended beat. At the summit you
  *stop* inside it, and a 3.4-metre ring seen edge-on from its own centre
  drew a hard glowing line straight across the middle of the arrival shot.
  The crown now gets none; the gate is its threshold, and a better one.

## Savasana

Every practice ends on the floor, so the climb does too. After the
invitation, continuing to scroll — the same gesture that carried you up —
lies you down on the mat at the summit to look at the sky you rose through.

Almost everything on the web ends at its climax. A yoga studio is the one
client for whom stopping *after* the peak is the honest shape, and it costs
nothing: the mat is already there, because the crown lays one. The whole
ascent is a hundred and thirty-two metres of climbing to reach the same
object it began on.

### Rest is a second axis

`p` keeps meaning height of the climb. Lying down is `rest`, a separate
0..1 that only the top of the column can start, so nothing driven by `p` —
the dawn ramp, the stations, the rail — moves while the visitor settles.

It **commits**: a third of the way and it completes on its own. Holding a
scroll for six seconds to finish lying down made the gesture the subject
instead of the moment. What cannot be rushed is the settling —
`REST_EASE_K` is the slowest ease in the rig, so a violent flick and a
gentle push both take about six and a half seconds to arrive. Scrolling
back sits you up *before* it resumes the descent, or you would travel down
the column while still flat on your back.

The close then arrives on a breath, reusing the crown's `Arrival` keyed on
`rest` instead of height. Lying down is somewhere you arrive at too, and it
earns the same pause.

### What rest changes, and what it does not

No new geometry, deliberately. In savasana you should be looking at an
empty sky. The only changes are the ones a body makes: the light opens
about nine percent, the fog recedes a third further, the mist settles to
almost nothing, and the motes overhead become the only thing left moving.
All monotonic in `rest`, so the transition can never flicker.

### The bug that only this shot could find

Looking straight up put a soft cone in the middle of the frame, converging
on the zenith. It was not the dome's tessellation, which was the obvious
suspect and cost a wrong fix first. It was this, in the sky's horizon-glow
term:

```glsl
float toSun = max(dot(normalize(vec3(d.x, 0.0, d.z)), …), 0.0);
```

At the zenith `d.x` and `d.z` both go to zero, and normalising that
amplifies floating-point noise into an arbitrary bearing. The term is
guarded now and faded out as it approaches the singularity, where it means
nothing anyway.

It had been there the entire build. Nothing before savasana ever looks
straight up.

## Files

| File | Responsibility |
|---|---|
| `config.js` | The column, the stations, the dawn keyframes, quality tiers |
| `ascent.js` | The rig: breath, input, the governor, focus, the exponential ease |
| `dawn.js` | Sky dome, light rig, mist decks, sun-facing motes |
| `scaffold.js` | Stand-in geometry — ground, thresholds, standing stones, lamp |
| `schedule-data.js` | The week, transcribed, plus the opening-hours conflict check |
| `mandala.js` | The wheel: the two mappings, the canvas, and their inverse |
| `principles-data.js` | The three principles, and the order they stack in |
| `cairn.js` | Stone geometry, the pivot chain, and the balance springs |
| `crown.js` | The summit, the threshold, and the arrival's timing |
| `savasana.js` | Where you lie, and what letting go does to the light |
| `main.js` | Assembly, the sites, the rail, the render loop |

Three.js r180 is vendored under `vendor/three/`, copied from the Pixel Perfect
exhibit along with the bloom addons.

## Performance

`detectQuality()` scales mote count, mist decks and pixel ratio from CPU
cores and pointer type, and switches bloom off entirely on low-end and mobile
devices. Sizing is driven by a `ResizeObserver` on the canvas rather than the
window `resize` event, so the composer is never handed a zero-sized target.

`prefers-reduced-motion` zeroes the breath entirely — lift, sway and FOV all
go still while the climb still works. For a wellness brand a site that makes
motion-sensitive visitors queasy is a uniquely bad failure, so the verifier
asserts the camera does not move between two different timestamps when it
is set.

## Verification

`_verify.html` exercises the real modules — 138 checks. Open it directly;
results print as pass/fail. Safe to delete, nothing imports it.

It covers the rig's geometry and monotonicity, station derivation, the dawn
ramp's invariants, the breath envelope's shape and asymmetry, the governor
under abuse, easing convergence without overshoot or reversal, reduced
motion, the focus pose leaving and rejoining the path, both of the mandala's
mappings and their inverses, every placed class round-tripping through the
picker, the opening-hours conflict being caught, the cairn's pivot chain and
contact points, disturbance growing up the stack, attention settling it and
letting go again, long-run stability, the summit's geometry and the gate's
bearing, the arrival's pause being bounded from all sixty breath phases,
savasana's pose and its avoidance of the lookAt singularity, rest committing
without being rushable, sitting up before descending, and seven rendered
viewpoints read back off the canvas.

The render checks need a real WebGL context, so run them in a foreground tab.

## Running it

```bash
python .claude/serve.py 8131
```

Then open `http://localhost:8131/immersive/`. ES modules and the import map
need HTTP — opening `index.html` from the filesystem will not work.

`serve.py` is `http.server` with `Cache-Control: no-store`. The default
sends `Last-Modified` and no cache directive, so browsers apply heuristic
freshness to ES modules and keep serving stale JS after an edit — which
makes a re-render look like a failed fix twice before you notice.

## Known gaps

- **Interaction is not smoke-tested anywhere.** The browser pane here never
  composited, so `requestAnimationFrame` never fired and nothing could be
  clicked. Picking, hover, selection and the focus transitions are verified
  by driving the modules directly, and every pose was rendered offscreen and
  inspected — but hovering a day on the wheel, selecting a stone on the
  cairn, and easing in and out of both have not been done by hand.
- The cairn's sway peaks near 13° on the top stone. That reads as balanced
  in a still; whether it reads as *precarious* in motion is a judgement that
  needs a real window. `SPRING` in `cairn.js` is the dial.
- The arrival's four-second pause is verified as a duration, not as a
  *feeling*. Whether it reads as composure or as the page having hung is
  the one thing about the crown that a test cannot answer. `minWait` in
  `crown.js` is the dial.
- Savasana's six-and-a-half-second settle is verified as a duration, not a
  feeling — the same caveat as the arrival's pause, and the same dial
  (`REST_EASE_K` in `ascent.js`).
- Nothing renders behind the close in savasana but sky and motes. That is
  the intent, but whether an empty sky holds attention for the length of a
  footer is a judgement for a real window.
- No shadows. At this scale a single directional shadow map spanning 134 m
  would be coarse; the climb needs cascades or nothing, and nothing is the
  right call until the real geometry exists.
- The mist decks are flat planes. They read from below and at altitude but
  are thin when passed through edge-on.

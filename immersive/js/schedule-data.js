/* ============================================================
   The week — transcribed from the classic site.

   Days are 0 = Monday. Times are decimal hours, because the whole
   point of the mandala is that time is a *position*, and 18.5 is a
   position while "18:30" is a string.
   ============================================================ */

/* The radial domain. Every day is drawn against the same scale —
   the studio's widest window — so a short Sunday reads as short
   rather than being silently rescaled to fill its sector. */
export const HOURS = { min: 6, max: 21 };

export const DAYS = [
	{ short: 'Mon', long: 'Monday',    open:  6, close: 21 },
	{ short: 'Tue', long: 'Tuesday',   open:  6, close: 21 },
	{ short: 'Wed', long: 'Wednesday', open:  6, close: 21 },
	{ short: 'Thu', long: 'Thursday',  open:  6, close: 21 },
	{ short: 'Fri', long: 'Friday',    open:  6, close: 21 },
	{ short: 'Sat', long: 'Saturday',  open:  8, close: 19 },
	{ short: 'Sun', long: 'Sunday',    open:  9, close: 18 },
];

/* Tones are all drawn from the studio's earth palette. Six classes
   need six distinguishable marks, and the temptation is a rainbow —
   which would read as a chakra poster and wreck the brand. Separating
   them by warmth and depth instead keeps the wheel in one family. */
export const CLASSES = [
	{
		id: 'pilates', num: '03',
		name: 'Mat Pilates', kind: 'Strength', level: 'All Levels',
		days: [0, 2, 4], start: 7, end: 8,
		tone: '#7a8568',            // sage — grounded, structural
		note: "Core-focused work rooted in Joseph Pilates' classical sequence. Builds postural strength and the kind of stability that carries off the mat.",
	},
	{
		id: 'sun-salutations', num: '01',
		name: 'Sun Salutations', kind: 'Vinyasa', level: 'All Levels',
		days: [1], start: 11, end: 13,
		tone: '#b87a5a',            // clay — the studio's own accent
		note: 'A flowing sequence of twelve postures linked to the breath. Greet the morning and warm the body for what lies ahead.',
	},
	{
		id: 'chakra', num: '02',
		name: 'Chakra Workshop', kind: 'Restorative', level: 'Intermediate',
		days: [3], start: 11, end: 13,
		tone: '#8a5638',            // clay-deep
		note: "An exploration of the body's seven energy centers. Move through postures and meditation designed to open and settle each in turn.",
	},
	{
		id: 'pranayama', num: '05',
		name: 'Pranayama & Meditation', kind: 'Breath', level: 'Beginners Welcome',
		days: [5], start: 9, end: 10,
		tone: '#a3aa8e',            // sage-soft — the lightest mark on the wheel
		note: 'A seated practice of guided breath and stillness. No prior experience needed — only willingness to sit and notice.',
	},
	{
		id: 'yin', num: '04',
		name: 'Yin & Restore', kind: 'Slow', level: 'Open to All',
		days: [6], start: 18, end: 19.5,
		tone: '#4a5238',            // moss — deep, slow, evening
		note: 'Long-held floor postures supported by bolsters and blankets. Releases connective tissue and resets the nervous system. Ideal in the evening.',
	},
	{
		id: 'power', num: '06',
		name: 'Power Vinyasa', kind: 'Vigorous', level: 'Intermediate+',
		days: [1, 3], start: 18.5, end: 19.75,
		tone: '#c0632f',            // ember — the hottest mark, and it earns it
		note: 'A heated, faster-paced flow that builds heat, strength, and steady focus. For practitioners ready for a challenge.',
	},
];

/* Flattened: one entry per placed arc, since Mat Pilates is three
   marks on the wheel and Power Vinyasa is two. */
export const SESSIONS = CLASSES.flatMap(c =>
	c.days.map(day => ({ day, start: c.start, end: c.end, classId: c.id, cls: c }))
);

/* ------------------------------------------------------------
   Opening-hours conflicts.

   Transcribing the site straight through surfaced one: Yin & Restore
   runs Sunday 18:00–19:30, and the footer closes the studio at 18:00
   on Sundays. The class ends ninety minutes after the doors shut.

   That is a real contradiction in the source content, and it is left
   in rather than quietly corrected — the studio's hours are theirs to
   set. It is worth keeping visible for its own sake, too: a list can
   hold that contradiction indefinitely without anyone noticing, and a
   wheel draws it as an arc sticking out past the closing ring. The
   schedule checking itself is a property of the form, not a feature
   bolted onto it.
   ------------------------------------------------------------ */
export function sessionConflict(s) {
	const d = DAYS[s.day];
	if (s.start < d.open)  return { kind: 'before', bound: d.open,  day: d };
	if (s.end   > d.close) return { kind: 'after',  bound: d.close, day: d };
	return null;
}

export const CONFLICTS = SESSIONS
	.map(s => ({ session: s, conflict: sessionConflict(s) }))
	.filter(x => x.conflict);

/* A sentence for the panel, or null when the class is unremarkable. */
export function conflictNote(cls) {
	const found = CONFLICTS.find(x => x.session.classId === cls.id);
	if (!found) return null;
	const { conflict, session } = found;
	const d = conflict.day;
	return conflict.kind === 'after'
		? `Listed until ${clockString(session.end)}, but the studio closes at ${clockString(conflict.bound)} on ${d.long}.`
		: `Listed from ${clockString(session.start)}, but the studio opens at ${clockString(conflict.bound)} on ${d.long}.`;
}

export function classById(id) {
	return CLASSES.find(c => c.id === id) || null;
}

/* "18:30", not 18.5 — for the panel, where a string is what you want. */
export function clockString(h) {
	const hh = Math.floor(h);
	const mm = Math.round((h - hh) * 60);
	return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

export function dayListString(days) {
	return days.map(d => DAYS[d].short).join(' · ');
}

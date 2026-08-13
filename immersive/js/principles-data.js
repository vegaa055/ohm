/* ============================================================
   The three principles, transcribed from the classic site.

   Tones are deliberately grey rather than warm. The heart sits where
   the dawn ramp is at its most saturated — a low ember sun — and stones
   given any warmth of their own came out of it looking like terracotta
   pots. Neutral rock takes that light and stays rock.

   Order is bottom-to-top and it is not arbitrary. The physical
   studio is the foundation; the teaching rests on it; the openness
   at the top is the lightest thing and the first to be disturbed —
   which is exactly how the cairn behaves, since the top stone
   inherits every tilt below it and sways most.
   ============================================================ */

export const PRINCIPLES = [
	{
		id: 'spaces', num: '01',
		name: 'Mindful Spaces',
		eyebrow: 'The foundation',
		note: 'Three studios designed around natural light, warm wood, and zero distraction. Your phone stays at the door. So does the noise of the day.',
		tone: 0x74736d,        // the broadest, most grounded stone
	},
	{
		id: 'practice', num: '02',
		name: 'Considered Practice',
		eyebrow: 'What rests on it',
		note: 'Class sizes capped at fifteen. Hands-on adjustments only when invited. Modifications offered for every body, every day.',
		tone: 0x5c5b55,
	},
	{
		id: 'judgment', num: '03',
		name: 'No Judgment',
		eyebrow: 'The lightest thing to hold',
		note: "You don't need to touch your toes. You don't need a particular body. You only need to show up — we'll meet you where you are.",
		tone: 0x918c81,        // palest — it catches the dawn first
	},
];

export function principleById(id) {
	return PRINCIPLES.find(p => p.id === id) || null;
}

// What armour looks like on a body: every suit has its own shapes, made of boxes, and its own surface (`plated` in the shader of people.ts).
import type { RGB } from '../sim/clothes.ts';

/** Left, bottom, front, width, height, depth, in blocks from the joint it hangs on (forward is -z); how bright, or a colour of its own. */
type Box = readonly [x: number, y: number, z: number, w: number, h: number, d: number, tone?: number | RGB];
/** Where the boxes go: on the head, beside it (both sides), on the chest, on the chest left and right, on each shoulder, leg and foot. Sides are given for the right one. */
interface Suit { colour: RGB; /** Which surface: a number for the shader. */ surface: number; head: Box[]; ears: Box[]; chest: Box[]; hips: Box[]; shoulder: Box[]; leg: Box[]; foot: Box[] }
const BRASS: RGB = [.86, .68, .3], CORD: RGB = [.8, .66, .44], ICE: RGB = [.8, 1, 1];
// what most of them have: a bowl over the hair, the back of the head, the breast, the leg, the boot
const BOWL: Box = [-.255, .3, -.255, .51, .16, .51], NAPE: Box = [-.255, .02, -.06, .51, .3, .315], CHEEK: Box = [.22, .04, -.24, .035, .3, .2], BROW: Box = [-.265, .285, -.275, .53, .05, .54, .7];
const BREAST: Box = [-.255, .1, -.155, .51, .53, .31], BELT: Box = [-.262, .08, -.162, .524, .07, .324, .66], COLLAR: Box = [-.17, .59, -.165, .34, .06, .33, .82];
const CAP: Box = [-.105, -.13, -.125, .21, .2, .25], HEM: Box = [-.112, -.15, -.132, .224, .05, .264, .72], TASSET: Box = [.02, -.07, -.168, .2, .2, .035];
const LEG: Box = [-.118, -.44, -.118, .236, .42, .236], SHAFT: Box = [-.118, -.74, -.118, .236, .24, .236], SOLE: Box = [-.12, -.74, -.17, .24, .1, .29, .8], TOE: Box = [-.112, -.72, -.186, .224, .09, .07, 1.15];

export const ARMOUR: Record<string, Suit> = {
  // a soft cap with ear flaps, a laced jerkin with a belt, boots with a fold
  leather: { colour: [.5, .32, .19], surface: 1,
    head: [[-.25, .3, -.25, .5, .12, .5], [-.19, .41, -.19, .38, .06, .38, .94], [-.25, .06, 0, .5, .26, .25], [-.262, .285, -.262, .524, .06, .524, .72]], ears: [[.222, .02, -.1, .034, .29, .13, .9]],
    chest: [BREAST, [-.25, -.05, -.148, .5, .16, .296, .86], [-.264, .1, -.164, .528, .06, .328, .5], [-.045, .092, -.178, .09, .076, .02, BRASS], [-.012, .3, -.163, .024, .3, .012, .45], ...[.33, .41, .49, .57].map((y): Box => [-.045, y, -.166, .09, .022, .014, CORD])], hips: [],
    shoulder: [[-.1, -.2, -.12, .2, .27, .24], [-.106, -.22, -.126, .212, .04, .252, .72]], leg: [LEG, [-.075, -.43, -.128, .15, .13, .02, .74]], foot: [SOLE, SHAFT, [-.134, -.56, -.134, .268, .075, .268, 1.2]] },
  // a hammered pot with a knob and a wide neck, a round disc on the breast
  copper: { colour: [.8, .47, .3], surface: 2,
    head: [[-.255, .3, -.255, .51, .13, .51], [-.2, .42, -.2, .4, .06, .4], [-.035, .47, -.035, .07, .08, .07, .8], NAPE, [-.29, .02, .12, .58, .06, .2, .85], BROW], ears: [CHEEK],
    chest: [BREAST, BELT, [-.13, .32, -.176, .26, .14, .03, 1.12], [-.09, .27, -.177, .18, .24, .03, 1.12], [-.045, .35, -.194, .09, .08, .03, .75]], hips: [], shoulder: [CAP, HEM],
    leg: [LEG, [-.055, -.43, -.142, .11, .15, .03, 1.12], [-.085, -.395, -.141, .17, .08, .03, 1.12]], foot: [SOLE, SHAFT, [-.126, -.53, -.126, .252, .04, .252, .72]] },
  // a guard over the nose, a breast of bands one under the other, all riveted
  iron: { colour: [.78, .79, .82], surface: 3,
    head: [BOWL, NAPE, BROW, [-.03, .1, -.268, .06, .22, .04, .86]], ears: [CHEEK],
    chest: [[-.255, .38, -.155, .51, .25, .31], [-.264, .27, -.164, .528, .13, .328, .9], [-.255, .17, -.155, .51, .12, .31], [-.264, .06, -.164, .528, .13, .328, .9], [-.17, .6, -.162, .34, .05, .324, .72]], hips: [],
    shoulder: [CAP, [-.116, -.19, -.136, .232, .1, .272, .88]], leg: [LEG, [-.1, -.43, -.146, .2, .14, .04, .86], [-.125, -.2, -.125, .25, .04, .25, .72]], foot: [SOLE, SHAFT, TOE] },
  // closed but for the eyes and a slit under them, broad shoulders, plates over the hips
  steel: { colour: [.45, .54, .69], surface: 4,
    head: [BOWL, NAPE, [-.27, .28, -.3, .54, .06, .3, .8], [-.03, .44, -.22, .06, .07, .44, .8]], ears: [[.22, 0, -.24, .035, .34, .24], [.05, -.02, -.272, .205, .2, .045, .94]],
    chest: [BREAST, BELT, [-.035, .16, -.185, .07, .42, .05, 1.14], COLLAR], hips: [TASSET], shoulder: [[-.125, -.1, -.145, .25, .19, .29], [-.105, .08, -.115, .21, .035, .23, 1.1], HEM, [-.09, -.42, -.105, .18, .13, .21, .9]],
    leg: [LEG, [-.1, -.24, -.138, .2, .2, .03], [-.09, -.44, -.158, .18, .15, .05, 1.12]], foot: [SOLE, SHAFT, TOE, [-.025, -.63, -.142, .05, .13, .03, 1.15]] },
  // brass along every edge, wings at the helmet and the heels
  nickel_steel: { colour: [.36, .64, .58], surface: 5,
    head: [BOWL, NAPE, BROW, [-.055, .29, -.296, .11, .2, .05, 1.1]], ears: [CHEEK, [.255, .2, -.1, .03, .18, .26, 1.1], [.262, .34, 0, .03, .16, .24, 1.1], [.27, .47, .1, .03, .1, .18, 1.1]],
    chest: [BREAST, BELT, [-.09, .2, -.182, .18, .4, .035, 1.1], COLLAR], hips: [TASSET], shoulder: [[-.125, -.1, -.145, .25, .19, .29], [.09, .04, -.12, .035, .13, .24, 1.1], HEM, [-.09, -.42, -.105, .18, .13, .21, .9]],
    leg: [LEG, [-.1, -.24, -.138, .2, .2, .03], [-.09, -.44, -.155, .18, .15, .045, 1.1]], foot: [SOLE, SHAFT, TOE, [.118, -.62, -.02, .025, .17, .17, 1.1]] },
  // cut like a stone: a crest, a gem on the brow and the breast, crystals on the shoulders
  diamond: { colour: [.36, .74, .79], surface: 6,
    head: [BOWL, NAPE, BROW, [-.028, .45, -.24, .056, .09, .46, 1.08], [-.022, .53, -.16, .044, .09, .34, 1.16], [-.018, .61, -.06, .036, .06, .2, 1.24], [-.05, .315, -.3, .1, .1, .05, ICE]], ears: [[.22, 0, -.24, .035, .34, .24], [.15, .0, -.268, .1, .2, .04, .94]],
    chest: [BREAST, BELT, [-.035, .16, -.182, .07, .2, .04, 1.14], [-.1, .42, -.176, .2, .08, .03, .8], [-.06, .39, -.2, .12, .14, .06, ICE], COLLAR], hips: [TASSET, [.08, -.12, -.17, .08, .06, .035, 1.15]],
    shoulder: [[-.125, -.1, -.145, .25, .19, .29], HEM, [.02, .08, -.1, .07, .13, .08, ICE], [.05, .06, .02, .06, .1, .08, 1.2], [-.04, .08, -.03, .05, .07, .07, 1.25], [-.09, -.42, -.105, .18, .13, .21, .9]],
    leg: [LEG, [-.1, -.24, -.138, .2, .2, .03], [-.085, -.44, -.15, .17, .15, .04, .85], [-.045, -.41, -.178, .09, .1, .05, ICE]], foot: [SOLE, SHAFT, TOE, [-.035, -.71, -.21, .07, .06, .05, ICE]] },
};
/** The suit a piece belongs to, from its name. */
export const suitOf = (id: string | undefined): Suit | null => { const k = id && id.replace(/_(helmet|body_armour|leg_armour|boots)$/, ''); return k ? ARMOUR[k] ?? null : null; };
/** Draws the boxes of one place. q: 1 the right side, -1 the left one, mirrored. part: draws one box in that colour with that surface. */
export function plates(s: Suit, l: readonly Box[], q: number, part: (lo: RGB, size: RGB, colour: RGB, surface: number) => void): void {
  for (const [x, y, z, w, h, d, tone = 1] of l) part([q > 0 ? x : -x - w, y, z], [w, h, d], typeof tone === 'number' ? [s.colour[0] * tone, s.colour[1] * tone, s.colour[2] * tone] : tone, tone === CORD || tone === BRASS ? 0 : s.surface);
}

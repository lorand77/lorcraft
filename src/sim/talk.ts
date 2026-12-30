// What villagers say. They notice what goes on around them: the night, wolves, your armour, a friend who died, what you sold.
import type { Mood, Trade } from './trade.ts';

/** What a villager knows when you talk to them. Everything that isn't so is left out. */
export interface Around {
  trade?: Trade | null; sitting?: boolean; mood?: Mood; night?: boolean;
  /** The most dangerous animal nearby. */ beast?: 'wolf' | 'bear' | 'boar' | null;
  /** Health of 20, and food of 20. */ hp?: number; food?: number;
  /** What most of your armour is made of ("iron"), and how many pieces you wear. */ armour?: { of: string; n: number } | null;
  /** Who died lately and how ("drowned"); you: it was yourself. */ died?: { name: string; how: string; you: boolean } | null;
  /** What you last sold in this village, how many, and to whom. */ sold?: { what: string; n: number; to: string; mine: boolean } | null;
  /** The way to a mine or a crater. */ tip?: string | null;
  /** Where something is dearer or cheaper than here. */ pays?: string | null;
}
const CHAT = ['Mind the wells, they are deep.', 'Lock your door? We only have the one road.', 'Iron needs a stone pickaxe, at least.', 'Put ore in a furnace, then coal. Not the other way round. Well, that works too.',
  'You can sleep the night away, if half of you do.', 'Good apples in those oaks.', 'Take torches if you go down there.', 'Cows, sheep, chickens. That is the whole news.', 'Traders only sell what you have found yourself. Old custom.'];
const DAY = ['Nice weather for building.'], STANDS = ['My back hurts from all this standing.'], SITS = ['Best seat in the village, this one.'];
const ANGRY = ['I have nothing to say to you.', 'Go away.', 'We know what you did.', 'Not one step nearer.'];
const TRADES: Record<Trade, string[]> = {
  smith: ['Metals, bought and sold!', 'Good ingots, fair prices.', 'Steel pays better than iron.', 'What did you dig up today?', 'A good pickaxe is half the work.'],
  farmer: ['Fresh bread, still warm!', 'I only need a little every day. Come back tomorrow with the rest.', 'Rain or no rain, things have to be watered.', 'Hungry? You look hungry.'],
  hunter: ['Fur and tusks, I take them all.', 'A bow is no use without arrows.', 'Bears let you be, if you let them be.', 'Never run from wolves. They like that.'],
  builder: ['Glass, tiles, marble: everything for a house.', 'Old bones? I know people who pay for those.', 'A lantern lasts longer than a torch looks good.', 'Measure twice, dig once.'],
};
const BEASTS = { wolf: ['Wolves! Get inside!', 'Did you hear that howling? They are close.'], bear: ['There is a bear about. Walk, don\'t run.', 'Keep away from that bear.'], boar: ['Careful, a boar. They run you over.', 'That boar is in a bad mood. It always is.'] };
const NIGHT = ['You should be in bed. So should I.', 'The wolves come out at night. Stay near the torches.', 'Quiet night. Too quiet.', 'I only stay up for the stars.'], LATE = ['Late for shopping, isn\'t it?', 'Still open. Who can sleep with these prices?'];

/** What they say now. n picks between the lines that fit; it goes up by one now and then. */
export function talk(n: number, a: Around): string {
  const pick = (l: readonly string[], k = n): string => l[Math.abs(k) % l.length];
  if (a.mood === 2) return pick(ANGRY);
  if (a.mood && a.trade) return 'For you it costs more. You know why.';
  if (a.beast) return pick(BEASTS[a.beast]);
  if (a.hp !== undefined && a.hp <= 6) return pick(['You are bleeding! Sit down and eat something.', 'You look terrible. What happened?']);
  // two times of three something about what goes on, if there is something; then each of those in turn
  const now: string[] = [], turn = Math.floor(Math.abs(n) / 3), k = turn * 2 + Math.abs(n) % 3;
  if (a.died) { const d = a.died; now.push(d.you ? `They say you ${d.how.replace(/^was /, 'were ')}. You look well for that.` : pick([`I heard ${d.name} ${d.how}. Poor soul.`, `${d.name} ${d.how}? Look after each other out there.`], turn)); }
  if (a.sold) { const s = a.sold; now.push(s.mine ? pick([`That ${s.what} you sold me was a good one.`, `Back again? I still have your ${s.what}.`], turn) : pick([`${s.to} is very happy with your ${s.what}.`, s.n > 9 ? `So much ${s.what}! ${s.to} talks of nothing else.` : `So you sell ${s.what}. ${s.to} told everybody.`], turn)); }
  if (a.armour) { const { of, n: pieces } = a.armour; now.push(pieces < 4 ? `Is that ${of}? The rest of the armour would help, too.` : of === 'diamond' ? 'Diamond, from head to toe! Don\'t fall into the well.' : of === 'leather' ? 'Leather is light. Wolves know that, too.' : pick([`All in ${of}! Expecting trouble?`, `That ${of} armour must be heavy.`], turn)); }
  if (a.food !== undefined && a.food <= 6) now.push('I can hear your stomach from here. Eat something.');
  if (a.night) now.push(pick(a.trade ? LATE : NIGHT, turn));
  if (now.length && Math.abs(n) % 3 < 2) return pick(now, k);
  if (a.trade) return a.pays && Math.abs(n) % 2 ? a.pays : pick(TRADES[a.trade]);
  if (a.tip && Math.abs(n) % 2) return a.tip;
  return pick([...CHAT, ...(a.night ? [] : DAY), ...(a.sitting ? SITS : STANDS)]);
}

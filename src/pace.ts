// How often the game draws: at most so many times a second, whatever the screen can do. Saves battery and heat on fast screens.

/** So much (ms) a picture may come before its time. Screens never run at exactly 60: without this, one of them would skip a picture every few seconds. */
const EARLY = 2.4;

export class Pace {
  private next = 0;
  /** Asked at every refresh of the screen (t: ms): is it time for a picture? most: how many a second, 0 for no limit. */
  due(t: number, most: number): boolean {
    if (!most) { this.next = 0; return true; } const step = 1000 / most; if (this.next - t > step) this.next = 0;      // the limit was lower until now
    if (t < this.next - EARLY) return false;
    this.next = this.next + step < t ? t + step : Math.min(this.next, t) + step; return true;      // a bit late: the next one comes sooner, so that the number is right. After a long break: from here
  }
}

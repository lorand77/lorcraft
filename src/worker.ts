// Runs beside the game: makes columns of the world and the faces of sections, so the picture never stutters.
import { WorldMaker } from './gen/generate.ts';
import { MIN_Y } from './gen/land.ts';
import { fileToDesign, type DesignFile } from './world/design.ts';
import { lightColumn } from './world/light.ts';
import { meshPadded, type SectionMesh } from './render/mesher.ts';

export type Job =
  | { kind: 'start'; seed: number; houses: DesignFile[] }
  | { kind: 'column'; cx: number; cz: number; stored: [sy: number, cells: Uint16Array][] }
  | { kind: 'mesh'; key: number; stamp: number; at: [number, number, number]; pad: Uint16Array; light: Uint8Array };
export type Done =
  | { kind: 'column'; cx: number; cz: number; cells: Uint16Array; light: Uint8Array }
  | { kind: 'mesh'; key: number; stamp: number; at: [number, number, number]; mesh: SectionMesh };

let maker: WorldMaker | null = null;
const send = (d: Done, move: ArrayBufferLike[]): void => (self as unknown as { postMessage(d: Done, move: ArrayBufferLike[]): void }).postMessage(d, move);
self.onmessage = (e: MessageEvent<Job>): void => {
  const j = e.data;
  if (j.kind === 'start') { maker = new WorldMaker(j.seed); maker.setHouses(j.houses.map(fileToDesign)); }
  else if (j.kind === 'column') {
    let { cells } = maker!.column(j.cx, j.cz);
    const base = MIN_Y >> 4;
    for (const [sy, s] of j.stored) {                            // what players changed here before
      const at = (sy - base) * 4096;
      if (at + 8192 > cells.length) { const more = new Uint16Array(Math.min(20, sy - base + 2) * 4096); more.set(cells); cells = more; }
      cells.set(s, at);
    }
    const light = lightColumn(cells);
    send({ kind: 'column', cx: j.cx, cz: j.cz, cells, light }, [cells.buffer, light.buffer]);
  } else {
    const mesh = meshPadded(j.pad, j.light, ...j.at);
    send({ kind: 'mesh', key: j.key, stamp: j.stamp, at: j.at, mesh }, [mesh.solid.buffer, mesh.blend.buffer]);
  }
};

import * as THREE from 'three';
import { mergePieces, Piece } from './piece3d';
import type { RoofPanel } from './solar';

/** One panel lying in the x/z plane, with its long side along the wider measure */
export function addPanel(p: Piece, width: number, depth: number): void {
  p.box('#16181B', [width, 0.035, depth], [0, 0, 0], 'metal');
  p.box('#0F1826', [width - 0.03, 0.004, depth - 0.03], [0, 0.0185, 0], 'gloss');
  // Cells
  const [cols, rows] = [Math.round(width / 0.19), Math.round(depth / 0.19)];
  for (let i = 1; i < cols; i++) p.box('#263449', [0.004, 0.001, depth - 0.05], [(i / cols - 0.5) * (width - 0.03), 0.021, 0]);
  for (let i = 1; i < rows; i++) p.box('#263449', [width - 0.05, 0.001, 0.004], [0, 0.021, (i / rows - 0.5) * (depth - 0.03)]);
}

/** Panels on the roof of the house, on rails just above the surface */
export function buildRoofPanels(panels: RoofPanel[]): THREE.Group {
  return mergePieces(
    panels.map(({ at: [x, y, h], slope, size }) => {
      const u = new THREE.Vector3(1, slope[0], 0).normalize();
      const v = new THREE.Vector3(0, slope[1], 1).normalize();
      const n = new THREE.Vector3().crossVectors(v, u).normalize();
      const piece = new Piece();
      addPanel(piece, ...size);
      for (const s of [-0.3, 0.3]) {
        const across = Math.abs(slope[1]) >= Math.abs(slope[0]);
        piece.box('#5D6268', across ? [size[0] + 0.02, 0.05, 0.04] : [0.04, 0.05, size[1] + 0.02], across ? [0, -0.045, s * size[1]] : [s * size[0], -0.045, 0], 'metal');
      }
      return {
        piece,
        place: new THREE.Matrix4().makeBasis(u, n, v).setPosition(new THREE.Vector3(x, h, y).addScaledVector(n, 0.185)),
      };
    })
  );
}

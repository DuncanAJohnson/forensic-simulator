import type { Minutia, Point } from "./types.ts";

/**
 * Finds the minutiae in a black-and-white ridge picture and names each one,
 * using the kinds in GLOSSARY.md.
 *
 * It works the way an examiner traces ridges with a fingertip: first every
 * ridge is thinned to a one-pixel line (its skeleton), then the skeleton is
 * read as a map of ridge ends, forks and the stretches of ridge between them.
 * The shape of that map around each point says what kind of minutia it is.
 */

export interface RidgeImage {
  width: number;
  height: number;
  /** 1 where there is ridge, 0 where there is furrow, row by row. */
  isRidge: Uint8Array;
}

export interface FindOptions {
  /** Distance from one ridge to the next, in pixels. Sizes are judged against it. */
  period: number;
  /**
   * Whether a point is far enough inside the print to trust. Ridges stop at the
   * edge of a print without ending on the finger, so nothing is reported near
   * it. By default, anything within one period of the picture's edge is ignored.
   */
  isInside?: (x: number, y: number) => boolean;
}

/** Thins every ridge to a line one pixel wide (Zhang and Suen's method). */
function thin({ width, height, isRidge }: RidgeImage): Uint8Array {
  const skeleton = Uint8Array.from(isRidge);
  const at = (x: number, y: number) =>
    x < 0 || y < 0 || x >= width || y >= height ? 0 : skeleton[y * width + x];
  const toClear: number[] = [];
  let changed = true;
  while (changed) {
    changed = false;
    for (const step of [0, 1]) {
      toClear.length = 0;
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          if (!skeleton[y * width + x]) continue;
          // Neighbours clockwise from straight up.
          const p = [
            at(x, y - 1), at(x + 1, y - 1), at(x + 1, y), at(x + 1, y + 1),
            at(x, y + 1), at(x - 1, y + 1), at(x - 1, y), at(x - 1, y - 1),
          ];
          const count = p.reduce((sum, v) => sum + v, 0);
          if (count < 2 || count > 6) continue;
          let transitions = 0;
          for (let i = 0; i < 8; i++) if (!p[i] && p[(i + 1) % 8]) transitions++;
          if (transitions !== 1) continue;
          if (step === 0 && (p[0] * p[2] * p[4] || p[2] * p[4] * p[6])) continue;
          if (step === 1 && (p[0] * p[2] * p[6] || p[0] * p[4] * p[6])) continue;
          toClear.push(y * width + x);
        }
      }
      for (const i of toClear) skeleton[i] = 0;
      if (toClear.length) changed = true;
    }
  }
  return skeleton;
}

const AROUND = [
  [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1],
] as const;

/** A ridge end or a fork in the skeleton. */
interface Node {
  id: number;
  kind: "end" | "fork";
  at: Point;
  pixels: number[];
  /** How many ridges leave this node: 1 for an end, 3 for a fork, 4 for a three-way split. */
  arms: number;
}

/** A stretch of ridge between two nodes. */
interface Branch {
  from: number;
  to: number;
  /** Length in pixels along the ridge. */
  length: number;
  pixels: number[];
}

interface RidgeMap {
  nodes: Node[];
  branches: Branch[];
}

/** Reads the skeleton as nodes (ends and forks) joined by branches. */
function mapSkeleton(skeleton: Uint8Array, width: number, height: number): RidgeMap {
  const on = (x: number, y: number) =>
    x >= 0 && y >= 0 && x < width && y < height && skeleton[y * width + x] === 1;

  // How many separate ridges leave each pixel: 1 at an end, 3 or more at a fork.
  const crossings = (x: number, y: number) => {
    let count = 0;
    for (let i = 0; i < 8; i++) {
      const [ax, ay] = AROUND[i];
      const [bx, by] = AROUND[(i + 1) % 8];
      if (!on(x + ax, y + ay) && on(x + bx, y + by)) count++;
    }
    return count;
  };

  const nodeOf = new Int32Array(width * height).fill(-1);
  const nodes: Node[] = [];

  // Fork pixels that touch belong to the same fork.
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      if (!skeleton[i] || nodeOf[i] !== -1) continue;
      const c = crossings(x, y);
      if (c === 1 || c === 0) {
        nodeOf[i] = nodes.length;
        nodes.push({ id: nodes.length, kind: "end", at: { x, y }, pixels: [i], arms: c });
      } else if (c >= 3) {
        const id = nodes.length;
        const pixels: number[] = [];
        const queue = [i];
        nodeOf[i] = id;
        while (queue.length) {
          const p = queue.pop()!;
          pixels.push(p);
          const px = p % width;
          const py = (p - px) / width;
          for (const [dx, dy] of AROUND) {
            const nx = px + dx;
            const ny = py + dy;
            const n = ny * width + nx;
            if (on(nx, ny) && nodeOf[n] === -1 && crossings(nx, ny) >= 3) {
              nodeOf[n] = id;
              queue.push(n);
            }
          }
        }
        const cx = pixels.reduce((s, p) => s + (p % width), 0) / pixels.length;
        const cy = pixels.reduce((s, p) => s + Math.floor(p / width), 0) / pixels.length;
        const arms = Math.max(...pixels.map((p) => crossings(p % width, Math.floor(p / width))));
        nodes.push({ id, kind: "fork", at: { x: cx, y: cy }, pixels, arms });
      }
    }
  }

  // Walk out of every node along each ridge leaving it, until the next node.
  const branches: Branch[] = [];
  const walked = new Uint8Array(width * height);
  for (const node of nodes) {
    for (const start of node.pixels) {
      const sx = start % width;
      const sy = (start - sx) / width;
      for (const [dx, dy] of AROUND) {
        const fx = sx + dx;
        const fy = sy + dy;
        const first = fy * width + fx;
        if (!on(fx, fy) || nodeOf[first] === node.id || walked[first]) continue;
        const pixels: number[] = [];
        let previous = start;
        let current = first;
        let length = Math.hypot(dx, dy);
        let to = -1;
        while (true) {
          if (nodeOf[current] !== -1) {
            to = nodeOf[current];
            break;
          }
          pixels.push(current);
          walked[current] = 1;
          const cx = current % width;
          const cy = (current - cx) / width;
          let next = -1;
          let step = 0;
          // Prefer a neighbouring node, then straight steps, then diagonals.
          for (const [ax, ay] of AROUND) {
            const n = (cy + ay) * width + cx + ax;
            if (!on(cx + ax, cy + ay) || n === previous || nodeOf[n] === node.id && pixels.length < 2) continue;
            if (nodeOf[n] !== -1) {
              next = n;
              step = Math.hypot(ax, ay);
              break;
            }
            if (walked[n]) continue;
            if (next === -1 || (Math.abs(ax) + Math.abs(ay) === 1 && step > 1)) {
              next = n;
              step = Math.hypot(ax, ay);
            }
          }
          if (next === -1) break;
          length += step;
          previous = current;
          current = next;
        }
        // Two touching nodes are reached from both sides; keep the join once.
        const repeated =
          pixels.length === 0 &&
          branches.some((b) => b.pixels.length === 0 && b.from === to && b.to === node.id);
        if (to !== -1 && !repeated) branches.push({ from: node.id, to, length, pixels });
      }
    }
  }
  return { nodes, branches };
}

const midpoint = (a: Point, b: Point): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

/** The direction a branch sets off in from one of its nodes, as an angle. */
function headingFrom(branch: Branch, nodeId: number, nodes: Node[], width: number, reach: number): number {
  const start = nodes[nodeId].at;
  const pixels = branch.from === nodeId ? branch.pixels : [...branch.pixels].reverse();
  let target: Point;
  if (pixels.length === 0) {
    target = nodes[branch.from === nodeId ? branch.to : branch.from].at;
  } else {
    const p = pixels[Math.min(pixels.length - 1, Math.round(reach))];
    target = { x: p % width, y: Math.floor(p / width) };
  }
  return Math.atan2(target.y - start.y, target.x - start.x);
}

/** The angle between two directions, ignoring which way along the line they point (0 to 90°). */
function lineAngle(a: number, b: number): number {
  let d = Math.abs(a - b) % Math.PI;
  if (d > Math.PI / 2) d = Math.PI - d;
  return d;
}

/** Names the minutiae on a ridge map. Each node is used by at most one minutia. */
function nameMinutiae({ nodes, branches }: RidgeMap, period: number, width: number): Minutia[] {
  const branchesAt = nodes.map(() => [] as Branch[]);
  for (const branch of branches) {
    branchesAt[branch.from].push(branch);
    if (branch.to !== branch.from) branchesAt[branch.to].push(branch);
  }
  const used = new Set<number>();
  const minutiae: Minutia[] = [];
  const add = (kind: Minutia["kind"], at: Point, ...nodeIds: number[]) => {
    minutiae.push({ kind, at });
    for (const id of nodeIds) used.add(id);
  };

  // A dot: a speck of ridge on its own, or a ridge too short to be anything else.
  // A short ridge: a ridge with two ends and nothing else, a few periods long.
  for (const node of nodes) {
    if (node.kind !== "end" || used.has(node.id)) continue;
    const own = branchesAt[node.id];
    if (own.length === 0) {
      add("dot", node.at, node.id);
      continue;
    }
    const [branch] = own;
    const other = branch.from === node.id ? branch.to : branch.from;
    if (own.length === 1 && nodes[other].kind === "end" && branchesAt[other].length === 1) {
      const kind = branch.length <= period * 0.8 ? "dot" : branch.length <= period * 3 ? "short-ridge" : null;
      if (kind) add(kind, midpoint(node.at, nodes[other].at), node.id, other);
    }
  }

  // An enclosure: two forks joined by two separate short ridges, making an eye.
  for (const fork of nodes) {
    if (fork.kind !== "fork" || used.has(fork.id)) continue;
    const toOther = new Map<number, number>();
    for (const branch of branchesAt[fork.id]) {
      const other = branch.from === fork.id ? branch.to : branch.from;
      if (other === fork.id || nodes[other].kind !== "fork" || used.has(other)) continue;
      if (branch.length > period * 4) continue;
      toOther.set(other, (toOther.get(other) ?? 0) + 1);
    }
    for (const [other, count] of toOther) {
      if (count >= 2) {
        add("enclosure", midpoint(fork.at, nodes[other].at), fork.id, other);
        break;
      }
    }
  }

  // A spur: a fork where one side stops almost at once, like a hook.
  for (const fork of nodes) {
    if (fork.kind !== "fork" || used.has(fork.id)) continue;
    for (const branch of branchesAt[fork.id]) {
      const other = branch.from === fork.id ? branch.to : branch.from;
      const isStub = nodes[other].kind === "end" && !used.has(other) && branchesAt[other].length === 1;
      if (isStub && branch.length <= period * 1.5) {
        add("spur", fork.at, fork.id, other);
        break;
      }
    }
  }

  // A trifurcation: one ridge splitting into three at a single point.
  for (const fork of nodes) {
    if (fork.kind === "fork" && fork.arms >= 4 && !used.has(fork.id)) add("trifurcation", fork.at, fork.id);
  }

  // Two forks joined by a short stretch of ridge. If the joining piece runs
  // across the ridge flow, it is a bridge between neighbouring ridges; if it
  // runs along the flow, it is a double bifurcation (or, when the forks almost
  // touch, a trifurcation).
  for (const branch of [...branches].sort((a, b) => a.length - b.length)) {
    const { from, to } = branch;
    if (from === to || used.has(from) || used.has(to)) continue;
    if (nodes[from].kind !== "fork" || nodes[to].kind !== "fork") continue;
    if (branch.length > period * 3) continue;
    const at = midpoint(nodes[from].at, nodes[to].at);
    if (branch.length <= period * 0.6) {
      add("trifurcation", at, from, to);
      continue;
    }
    // Which way the ridges run here: the other ridges leaving both forks.
    const reach = period * 0.75;
    let sumX = 0;
    let sumY = 0;
    for (const id of [from, to]) {
      for (const other of branchesAt[id]) {
        if (other === branch) continue;
        const heading = headingFrom(other, id, nodes, width, reach);
        // Double the angle so that opposite directions along a ridge agree.
        sumX += Math.cos(heading * 2);
        sumY += Math.sin(heading * 2);
      }
    }
    const flow = Math.atan2(sumY, sumX) / 2;
    const joining = Math.atan2(nodes[to].at.y - nodes[from].at.y, nodes[to].at.x - nodes[from].at.x);
    add(lineAngle(flow, joining) > Math.PI / 4 ? "bridge" : "double-bifurcation", at, from, to);
  }

  // Whatever is left: plain ridge endings and bifurcations.
  for (const node of nodes) {
    if (used.has(node.id)) continue;
    add(node.kind === "end" ? "ridge-ending" : "bifurcation", node.at, node.id);
  }
  return minutiae;
}

export function findMinutiae(image: RidgeImage, options: FindOptions): Minutia[] {
  const { width, height } = image;
  const margin = options.period;
  const isInside =
    options.isInside ??
    ((x: number, y: number) => x >= margin && y >= margin && x < width - margin && y < height - margin);

  const skeleton = thin(image);
  return nameMinutiae(mapSkeleton(skeleton, width, height), options.period, width).filter((m) =>
    isInside(m.at.x, m.at.y),
  );
}

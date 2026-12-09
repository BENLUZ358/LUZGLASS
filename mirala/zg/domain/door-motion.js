// Opening and closing the doors in the live view (docs/superpowers/specs/2026-10-27-door-swing-design.md): which glass
// turns, around which hinge line, and where every pane stands at a moment of the motion. Pure — it reads the render
// payload (render-payload.js) and returns poses in the payload's own units (mm, degrees, the renderer's y-rotation), so
// it is proven in Node; the renderer only applies them. Nothing here touches the sketch, the price or the hardware list.
//
//   a door hung by a hinge (glass-glass 180°/90°, or a wall hinge) turns on that hinge's line: "out" toward the room,
//   "in" into the shower — in only where the hinge allows it (not a 90° corner hinge)
//   a folding pair: the pane hung by its hinge turns, and the other folds onto it on the harmonica hinge until the two
//   lie together (FOLD_DEG)
//   fixed glass, a Prima door and a door with no hinge never move
export const SWING_DEG = 90;
export const FOLD_DEG = 176;            // not a full 180: the two glasses lie together without passing through each other
const BOTH_WAYS = new Set(['gg-180', 'wall']);

const rad = d => (d * Math.PI) / 180;
// the renderer's rotation about the vertical axis (three.js Object3D.rotation.y), on the floor plane (x, z)
const turn = ([x, z], deg) => { const c = Math.cos(rad(deg)), s = Math.sin(rad(deg)); return [x * c + z * s, -x * s + z * c]; };
const add = (a, b) => [a[0] + b[0], a[1] + b[1]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];

// a point given on a pane (its own mm: x along the width, z through the thickness) where it stands on the floor plane
export const worldOf = (pose, local) => add([pose.x, pose.z], turn(local, pose.rotationDeg));
// the same pose turned by `deg` about a vertical line through floor point `at`
function about(pose, at, deg) {
  const [x, z] = add(at, turn(sub([pose.x, pose.z], at), deg));
  return { x, z, rotationDeg: pose.rotationDeg + deg };
}
const closedPose = p => ({ x: p.placement.x, z: p.placement.z, rotationDeg: p.placement.rotationDeg });
// a hinge's line on its pane: at the hinged edge, through the middle of the glass
const lineOn = (p, edge) => [edge === 'right' ? p.widthMm : 0, p.thicknessMm / 2];

// what moves: [{ paneId, edge, variant, both, parent }] — `parent` is the pane a folding pane rides on (null: hung
// on a hinge of its own). A pane is listed once, from its hanging hinge.
export function doorPlan(payload) {
  const panes = payload.panes ?? [], at = new Map(panes.map((p, i) => [p.id, i]));
  const hinges = (payload.hardware ?? []).filter(h => h.type === 'hinge');
  const plan = new Map();
  for (const h of hinges) {
    const p = panes[at.get(h.paneId)];
    if (!p || p.kind !== 'door' || h.variant === 'prima' || h.variant === 'harmonica' || plan.has(p.id)) continue;
    if (!['left', 'right'].includes(h.edge)) continue;
    plan.set(p.id, { paneId: p.id, edge: h.edge, variant: h.variant, both: BOTH_WAYS.has(h.variant), parent: null });
  }
  // a harmonica hinge joins a pane to its neighbour across that edge; the one not hung rides on the one that is
  for (const h of hinges.filter(x => x.variant === 'harmonica')) {
    const i = at.get(h.paneId);
    const j = h.edge === 'right' ? i + 1 : i - 1;
    const a = panes[i], b = panes[j];
    if (!a || !b || a.kind !== 'door' || b.kind !== 'door') continue;
    const [child, root, edge] = plan.has(a.id) && !plan.has(b.id) ? [b, a, h.edge === 'right' ? 'left' : 'right']
      : plan.has(b.id) && !plan.has(a.id) ? [a, b, h.edge] : [null];
    if (!child) continue;
    plan.set(child.id, { paneId: child.id, edge, variant: 'harmonica', both: plan.get(root.id).both, parent: root.id });
  }
  return [...plan.values()];
}

// can the view open these doors inward too (every hung door allows it)? and is there anything to open at all?
export function doorModes(payload) {
  const plan = doorPlan(payload), hung = plan.filter(m => !m.parent);
  return { any: hung.length > 0, inward: hung.length > 0 && hung.every(m => m.both) };
}

// every pane's pose at `t` (0 closed … 1 open) for mode 'out' | 'in' | 'closed': Map paneId → { x, z, rotationDeg },
// and `turned`: Map paneId → degrees added to that pane (a hinge's other half turns back by its pane's difference)
export function doorPoses(payload, mode, t) {
  const panes = payload.panes ?? [], byId = new Map(panes.map(p => [p.id, p]));
  const poses = new Map(panes.map(p => [p.id, closedPose(p)])), turned = new Map(panes.map(p => [p.id, 0]));
  const k = mode === 'closed' ? 0 : Math.max(0, Math.min(1, t));
  if (!k) return { poses, turned };
  const plan = doorPlan(payload);
  const out = mode !== 'in';
  for (const m of plan.filter(x => !x.parent)) {
    const p = byId.get(m.paneId);
    // out: the free edge comes toward the room (+z on the pane); a hinge on the left turns the pane the negative way
    const dir = (m.edge === 'left' ? -1 : 1) * (out || !m.both ? 1 : -1);
    const deg = dir * SWING_DEG * k;
    const line = worldOf(poses.get(p.id), lineOn(p, m.edge));
    poses.set(p.id, about(poses.get(p.id), line, deg));
    turned.set(p.id, deg);
    for (const c of plan.filter(x => x.parent === p.id)) {
      const q = byId.get(c.paneId);
      const joint = worldOf(poses.get(q.id), lineOn(q, c.edge));
      const rode = about(poses.get(q.id), line, deg);                       // carried by the hung pane…
      const fold = -Math.sign(deg) * FOLD_DEG * k;                            // …and folded back onto it
      poses.set(q.id, about(rode, add(line, turn(sub(joint, line), deg)), fold));
      turned.set(q.id, deg + fold);
    }
  }
  return { poses, turned };
}

// for a hinge mesh: how far its other half must turn back to stay on the glass (or wall) it is fixed to
export function hingeHalfTurn(payload, h, turned) {
  if (h.type !== 'hinge' || !['left', 'right'].includes(h.edge)) return 0;
  const panes = payload.panes ?? [], i = panes.findIndex(p => p.id === h.paneId);
  const other = panes[h.edge === 'right' ? i + 1 : i - 1];
  const across = h.variant === 'wall' || !other ? 0 : turned.get(other.id) ?? 0;
  return across - (turned.get(h.paneId) ?? 0);
}

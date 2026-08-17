import { GraphEdge, GraphNode, GraphProject } from "./types";

export const emptyProject = (): GraphProject => ({
  version: 1,
  name: "İsimsiz graf",
  canvas: { width: 1600, height: 900 },
  nodes: [],
  edges: [],
});

export function smoothPath(points: [number, number][]) {
  if (points.length < 2) return "";
  if (points.length === 2) return `M ${points[0][0]} ${points[0][1]} L ${points[1][0]} ${points[1][1]}`;
  let d = `M ${points[0][0]} ${points[0][1]}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(0, i - 1)];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[Math.min(points.length - 1, i + 2)];
    const c1: [number, number] = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2: [number, number] = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += ` C ${c1[0]} ${c1[1]}, ${c2[0]} ${c2[1]}, ${p2[0]} ${p2[1]}`;
  }
  return d;
}

export function edgePoints(edge: GraphEdge, nodes: GraphNode[]): [number, number][] {
  const from = nodes.find((node) => node.id === edge.from)?.position;
  const to = nodes.find((node) => node.id === edge.to)?.position;
  return from && to ? [from, ...edge.points, to] : [];
}

export function findRoute(project: GraphProject, start: string, target: string): string[] {
  const distance = new Map(project.nodes.map((node) => [node.id, Infinity]));
  const previous = new Map<string, { node: string; edge: string }>();
  const open = new Set([start]);
  distance.set(start, 0);
  const targetNode = project.nodes.find((node) => node.id === target);
  const costScale = project.edges.reduce((minimum, edge) => {
    const from = project.nodes.find((node) => node.id === edge.from);
    const to = project.nodes.find((node) => node.id === edge.to);
    if (!from || !to) return minimum;
    const geometric = Math.hypot(from.position[0] - to.position[0], from.position[1] - to.position[1]);
    return geometric > 0 ? Math.min(minimum, Math.max(0, edge.cost || edge.distance || 1) / geometric) : minimum;
  }, Infinity);
  const heuristic = (id: string) => {
    const node = project.nodes.find((item) => item.id === id);
    if (!node || !targetNode) return 0;
    return Math.hypot(node.position[0] - targetNode.position[0], node.position[1] - targetNode.position[1]) * (Number.isFinite(costScale) ? costScale : 0);
  };

  while (open.size) {
    const current = [...open].sort((a, b) => (distance.get(a)! + heuristic(a)) - (distance.get(b)! + heuristic(b)))[0];
    if (current === target) break;
    open.delete(current);
    for (const edge of project.edges.filter((item) => item.active && (item.from === current || (!item.directed && item.to === current)))) {
      const next = edge.from === current ? edge.to : edge.from;
      const score = distance.get(current)! + Math.max(0, edge.cost || edge.distance || 1);
      if (score < distance.get(next)!) {
        distance.set(next, score);
        previous.set(next, { node: current, edge: edge.id });
        open.add(next);
      }
    }
  }
  if (start !== target && !previous.has(target)) return [];
  const route: string[] = [];
  let cursor = target;
  while (cursor !== start) {
    const step = previous.get(cursor);
    if (!step) return [];
    route.unshift(step.edge);
    cursor = step.node;
  }
  return route;
}

export function validate(project: GraphProject): string[] {
  const issues: string[] = [];
  const ids = new Set<string>();
  [...project.nodes, ...project.edges].forEach((item) => {
    if (!item.id.trim()) issues.push("Boş bir ID var.");
    if (ids.has(item.id)) issues.push(`Tekrarlanan ID: ${item.id}`);
    ids.add(item.id);
  });
  const connected = new Set(project.edges.flatMap((edge) => [edge.from, edge.to]));
  project.nodes.filter((node) => !connected.has(node.id)).forEach((node) => issues.push(`Bağlantısız node: ${node.id}`));
  project.edges.forEach((edge) => {
    if (!project.nodes.some((node) => node.id === edge.from) || !project.nodes.some((node) => node.id === edge.to)) issues.push(`Eksik uç: ${edge.id}`);
    if (edge.from === edge.to) issues.push(`Kendi üzerine edge: ${edge.id}`);
  });
  return issues;
}

export function toGeoJSON(project: GraphProject) {
  return {
    type: "FeatureCollection",
    name: project.name,
    features: [
      ...project.nodes.map((node) => ({ type: "Feature", geometry: { type: "Point", coordinates: node.position }, properties: { id: node.id, node_type: node.type, label: node.label } })),
      ...project.edges.map((edge) => ({ type: "Feature", geometry: { type: "LineString", coordinates: edgePoints(edge, project.nodes) }, properties: { id: edge.id, from: edge.from, to: edge.to, directed: edge.directed, edge_type: edge.type, distance: edge.distance, cost: edge.cost, speed: edge.speed, active: edge.active } })),
    ],
  };
}

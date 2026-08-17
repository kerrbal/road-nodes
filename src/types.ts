export type NodeType = "normal" | "junction" | "target" | "start" | "stop";
export type EdgeType = "road" | "left" | "right" | "straight" | "roundabout" | "stop-link";

export interface GraphNode {
  id: string;
  position: [number, number];
  type: NodeType;
  label?: string;
}

export interface GraphEdge {
  id: string;
  from: string;
  to: string;
  directed: boolean;
  points: [number, number][];
  type: EdgeType;
  distance: number;
  cost: number;
  speed: number;
  active: boolean;
}

export interface GraphProject {
  version: 1;
  name: string;
  canvas: { width: number; height: number };
  background?: { name: string; dataUrl: string; opacity: number };
  nodes: GraphNode[];
  edges: GraphEdge[];
}

export type Selection = { kind: "node" | "edge"; id: string } | null;
export type Tool = "select" | "node" | "edge" | "pan";

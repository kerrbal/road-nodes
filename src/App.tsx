import { ChangeEvent, MouseEvent as ReactMouseEvent, PointerEvent as ReactPointerEvent, useEffect, useMemo, useRef, useState } from "react";
import { edgePoints, emptyProject, findRoute, smoothPath, toGeoJSON, validate } from "./graph";
import { loadAutosave, saveAutosave } from "./storage";
import { EdgeType, GraphEdge, GraphNode, GraphProject, NodeType, Selection, Tool } from "./types";
import "./App.css";

const nodeLabels: Record<NodeType, string> = { normal: "Normal", junction: "Kavşak", target: "Hedef", start: "Başlangıç", stop: "Durak" };
const edgeLabels: Record<EdgeType, string> = { road: "Normal yol", left: "Sola dönüş", right: "Sağa dönüş", straight: "Düz", roundabout: "Dönel kavşak", "stop-link": "Durak bağlantısı" };
const icons: Record<string, string> = { select: "↖", node: "●", edge: "⌁", pan: "✥", undo: "↶", redo: "↷", save: "⇩", open: "↥", image: "▧", json: "{ }", geo: "◎", fit: "⊙", trash: "×", play: "▶" };

function App() {
  const [project, setProject] = useState<GraphProject>(emptyProject);
  const [tool, setTool] = useState<Tool>("select");
  const [selection, setSelection] = useState<Selection>(null);
  const [edgeStart, setEdgeStart] = useState<string | null>(null);
  const [directed, setDirected] = useState(true);
  const [view, setView] = useState({ x: 0, y: 0, zoom: 1 });
  const [routeStart, setRouteStart] = useState("");
  const [routeTarget, setRouteTarget] = useState("");
  const [route, setRoute] = useState<string[]>([]);
  const [notice, setNotice] = useState("Hazır");
  const [issuesOpen, setIssuesOpen] = useState(false);
  const [historyTick, setHistoryTick] = useState(0);
  const [storageReady, setStorageReady] = useState(false);
  const history = useRef<GraphProject[]>([]);
  const future = useRef<GraphProject[]>([]);
  const svgRef = useRef<SVGSVGElement>(null);
  const drag = useRef<{ kind: "node" | "point" | "pan"; id?: string; index?: number; x: number; y: number; origin?: [number, number] } | null>(null);

  const issues = useMemo(() => validate(project), [project]);
  const selectedNode = selection?.kind === "node" ? project.nodes.find((node) => node.id === selection.id) : undefined;
  const selectedEdge = selection?.kind === "edge" ? project.edges.find((edge) => edge.id === selection.id) : undefined;

  useEffect(() => {
    let active = true;
    loadAutosave().then((saved) => {
      if (!active) return;
      if (saved?.nodes && saved?.edges) {
        setProject(saved);
        setNotice(`Otomatik kayıt geri yüklendi · ${saved.nodes.length} node, ${saved.edges.length} edge`);
      } else {
        setNotice("Hazır · otomatik kayıt açık");
      }
      setStorageReady(true);
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!storageReady) return;
    // The lightweight backup is written immediately; the full image-inclusive copy is debounced.
    const timer = window.setTimeout(() => {
      saveAutosave(project).catch(() => setNotice("Otomatik kayıt yapılamadı; JSON olarak kaydet"));
    }, 250);
    return () => window.clearTimeout(timer);
  }, [project, storageReady]);

  const commit = (next: GraphProject, message?: string) => {
    history.current.push(project);
    if (history.current.length > 80) history.current.shift();
    future.current = [];
    setProject(next);
    setHistoryTick((value) => value + 1);
    if (message) setNotice(message);
  };
  const updateNode = (id: string, patch: Partial<GraphNode>, message?: string) => {
    const nextId = patch.id;
    commit({
      ...project,
      nodes: project.nodes.map((node) => node.id === id ? { ...node, ...patch } : node),
      edges: nextId === undefined || nextId === id ? project.edges : project.edges.map((edge) => ({ ...edge, from: edge.from === id ? nextId : edge.from, to: edge.to === id ? nextId : edge.to })),
    }, message);
    if (nextId !== undefined && selection?.kind === "node") setSelection({ kind: "node", id: nextId });
  };
  const updateEdge = (id: string, patch: Partial<GraphEdge>, message?: string) => {
    commit({ ...project, edges: project.edges.map((edge) => edge.id === id ? { ...edge, ...patch } : edge) }, message);
    if (patch.id !== undefined && selection?.kind === "edge") {
      setSelection({ kind: "edge", id: patch.id });
      setRoute([]);
    }
  };
  const pointAt = (event: { clientX: number; clientY: number }): [number, number] => {
    const rect = svgRef.current!.getBoundingClientRect();
    return [(event.clientX - rect.left - view.x) / view.zoom, (event.clientY - rect.top - view.y) / view.zoom];
  };
  const nextId = (prefix: "n" | "e") => {
    const all = prefix === "n" ? project.nodes : project.edges;
    let index = all.length + 1;
    while (all.some((item) => item.id === `${prefix}${index}`)) index++;
    return `${prefix}${index}`;
  };

  const undo = () => {
    const previous = history.current.pop();
    if (!previous) return;
    future.current.push(project); setProject(previous); setSelection(null); setRoute([]); setHistoryTick((v) => v + 1); setNotice("Geri alındı");
  };
  const redo = () => {
    const next = future.current.pop();
    if (!next) return;
    history.current.push(project); setProject(next); setSelection(null); setRoute([]); setHistoryTick((v) => v + 1); setNotice("Yinelendi");
  };
  const removeSelection = () => {
    if (!selection) return;
    if (selection.kind === "node") commit({ ...project, nodes: project.nodes.filter((node) => node.id !== selection.id), edges: project.edges.filter((edge) => edge.from !== selection.id && edge.to !== selection.id) }, "Node ve bağlı edge'ler silindi");
    else commit({ ...project, edges: project.edges.filter((edge) => edge.id !== selection.id) }, "Edge silindi");
    setSelection(null); setRoute([]);
  };

  useEffect(() => {
    const keydown = (event: KeyboardEvent) => {
      if ((event.target as HTMLElement).matches("input, select, textarea")) return;
      if (event.key === "Delete" || event.key === "Backspace") removeSelection();
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z") { event.preventDefault(); event.shiftKey ? redo() : undo(); }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "y") { event.preventDefault(); redo(); }
      if (event.key === "Escape") { setEdgeStart(null); setSelection(null); }
      if (!event.ctrlKey && !event.metaKey && !event.altKey) {
        const shortcut: Partial<Record<string, Tool>> = { v: "select", n: "node", e: "edge", h: "pan" };
        const nextTool = shortcut[event.key.toLowerCase()];
        if (nextTool) { setTool(nextTool); setEdgeStart(null); }
      }
    };
    window.addEventListener("keydown", keydown);
    return () => window.removeEventListener("keydown", keydown);
  });

  const canvasPointerDown = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (event.button === 1 || tool === "pan") {
      drag.current = { kind: "pan", x: event.clientX - view.x, y: event.clientY - view.y };
      event.currentTarget.setPointerCapture(event.pointerId); return;
    }
    if (event.target !== event.currentTarget && (event.target as Element).closest("[data-graph-item]")) return;
    if (tool === "node") {
      const position = pointAt(event); const id = nextId("n");
      commit({ ...project, nodes: [...project.nodes, { id, position, type: "normal" }] }, `${id} eklendi`);
      setSelection({ kind: "node", id });
    } else { setSelection(null); setEdgeStart(null); }
  };
  const pointerMove = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (!drag.current) return;
    if (drag.current.kind === "pan") { setView((old) => ({ ...old, x: event.clientX - drag.current!.x, y: event.clientY - drag.current!.y })); return; }
    const position = pointAt(event);
    if (drag.current.kind === "node" && drag.current.id) setProject((old) => ({ ...old, nodes: old.nodes.map((node) => node.id === drag.current!.id ? { ...node, position } : node) }));
    if (drag.current.kind === "point" && drag.current.id && drag.current.index !== undefined) setProject((old) => ({ ...old, edges: old.edges.map((edge) => edge.id === drag.current!.id ? { ...edge, points: edge.points.map((point, index) => index === drag.current!.index ? position : point) } : edge) }));
  };
  const pointerUp = () => {
    if (drag.current?.origin && (drag.current.kind === "node" || drag.current.kind === "point")) {
      const current = project;
      const before = structuredClone(project) as GraphProject;
      if (drag.current.kind === "node") before.nodes = before.nodes.map((node: GraphNode) => node.id === drag.current!.id ? { ...node, position: drag.current!.origin! } : node);
      else before.edges = before.edges.map((edge: GraphEdge) => edge.id === drag.current!.id ? { ...edge, points: edge.points.map((p: [number, number], i: number) => i === drag.current!.index ? drag.current!.origin! : p) } : edge);
      history.current.push(before); future.current = []; setProject(current); setHistoryTick((v) => v + 1);
    }
    drag.current = null;
  };
  const nodePointerDown = (event: ReactPointerEvent, node: GraphNode) => {
    event.stopPropagation();
    if (tool === "edge") {
      if (!edgeStart) { setEdgeStart(node.id); setNotice("Edge'in bitiş node'unu seç"); }
      else if (edgeStart !== node.id) {
        const id = nextId("e"); const from = project.nodes.find((item) => item.id === edgeStart)!;
        const distance = Math.round(Math.hypot(from.position[0] - node.position[0], from.position[1] - node.position[1]) * 10) / 10;
        commit({ ...project, edges: [...project.edges, { id, from: edgeStart, to: node.id, directed, points: [], type: "road", distance, cost: distance, speed: 50, active: true }] }, `${id} eklendi`);
        setEdgeStart(null); setSelection({ kind: "edge", id });
      }
      return;
    }
    setSelection({ kind: "node", id: node.id });
    if (tool === "select") { drag.current = { kind: "node", id: node.id, x: event.clientX, y: event.clientY, origin: [...node.position] }; (event.currentTarget as Element).setPointerCapture(event.pointerId); }
  };
  const edgeDoubleClick = (event: ReactMouseEvent, edge: GraphEdge) => {
    event.stopPropagation(); const point = pointAt(event);
    let best = 0; let bestDistance = Infinity;
    const pts = edgePoints(edge, project.nodes);
    for (let i = 0; i < pts.length - 1; i++) { const mid: [number, number] = [(pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2]; const d = Math.hypot(mid[0] - point[0], mid[1] - point[1]); if (d < bestDistance) { best = i; bestDistance = d; } }
    const points = [...edge.points]; points.splice(best, 0, point); updateEdge(edge.id, { points }, "Kontrol noktası eklendi"); setSelection({ kind: "edge", id: edge.id });
  };
  const wheel = (event: React.WheelEvent) => {
    event.preventDefault(); const rect = svgRef.current!.getBoundingClientRect(); const mouse = { x: event.clientX - rect.left, y: event.clientY - rect.top };
    const zoom = Math.min(4, Math.max(.2, view.zoom * (event.deltaY > 0 ? .9 : 1.1)));
    setView({ zoom, x: mouse.x - ((mouse.x - view.x) / view.zoom) * zoom, y: mouse.y - ((mouse.y - view.y) / view.zoom) * zoom });
  };

  const download = (value: unknown, filename: string) => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(value, null, 2)], { type: "application/json" }));
    const anchor = document.createElement("a"); anchor.href = url; anchor.download = filename; anchor.click(); URL.revokeObjectURL(url); setNotice(`${filename} indirildi`);
  };
  const openProject = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]; if (!file) return;
    const reader = new FileReader(); reader.onload = () => { try { const loaded = JSON.parse(String(reader.result)) as GraphProject; if (!Array.isArray(loaded.nodes) || !Array.isArray(loaded.edges)) throw new Error(); commit({ ...loaded, version: 1 }, `${file.name} açıldı`); setSelection(null); setRoute([]); } catch { setNotice("Dosya geçerli bir graph.json değil"); } }; reader.readAsText(file); event.target.value = "";
  };
  const openBackground = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]; if (!file) return;
    const reader = new FileReader(); reader.onload = () => commit({ ...project, background: { name: file.name, dataUrl: String(reader.result), opacity: .7 } }, "Arka plan yüklendi"); reader.readAsDataURL(file); event.target.value = "";
  };
  const testRoute = () => {
    if (!routeStart || !routeTarget) { setNotice("Başlangıç ve hedef seçmelisin"); return; }
    const result = findRoute(project, routeStart, routeTarget); setRoute(result); setNotice(result.length ? `Rota bulundu · ${result.length} edge` : "Uygun rota bulunamadı");
  };

  return <div className="app-shell">
    <header className="topbar">
      <div className="brand"><span className="brand-mark">RN</span><div><strong>Road Nodes</strong><small>Visual graph editor</small></div></div>
      <input className="project-name" value={project.name} onChange={(e) => setProject({ ...project, name: e.target.value })} onBlur={() => setNotice("Proje adı güncellendi")} />
      <div className="top-actions">
        <label className="button"><span>{icons.open}</span> Aç<input hidden type="file" accept=".json,application/json" onChange={openProject} /></label>
        <button onClick={() => download(project, `${project.name || "graph"}.graph.json`)}><span>{icons.save}</span> Kaydet</button>
        <button className="primary" onClick={() => download(toGeoJSON(project), `${project.name || "graph"}.geojson`)}><span>{icons.geo}</span> GeoJSON</button>
      </div>
    </header>
    <div className="workspace">
      <aside className="toolbar">
        {(["select", "node", "edge", "pan"] as Tool[]).map((item) => <button key={item} title={{ select: "Seç ve taşı (V)", node: "Node ekle (N)", edge: "Edge çiz (E)", pan: "Tuvali sürükle (H)" }[item]} className={tool === item ? "active" : ""} onClick={() => { setTool(item); setEdgeStart(null); }}><span>{icons[item]}</span></button>)}
        <i />
        <button title="Geri al" disabled={!history.current.length} onClick={undo}><span>{icons.undo}</span></button>
        <button title="Yinele" disabled={!future.current.length} onClick={redo}><span>{icons.redo}</span></button>
        <i />
        <label title="Arka plan yükle"><span>{icons.image}</span><input hidden type="file" accept="image/png,image/jpeg,image/svg+xml" onChange={openBackground} /></label>
        <button title="Görünümü sıfırla" onClick={() => setView({ x: 0, y: 0, zoom: 1 })}><span>{icons.fit}</span></button>
      </aside>
      <main className={`canvas-wrap tool-${tool}`}>
        <svg ref={svgRef} onPointerDown={canvasPointerDown} onPointerMove={pointerMove} onPointerUp={pointerUp} onPointerCancel={pointerUp} onWheel={wheel}>
          <defs><pattern id="grid" width="24" height="24" patternUnits="userSpaceOnUse"><path d="M 24 0 L 0 0 0 24" fill="none" stroke="#dce2ea" strokeWidth="1" /></pattern><marker id="arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M 0 0 L 10 5 L 0 10 z" fill="context-stroke" /></marker></defs>
          <g transform={`translate(${view.x} ${view.y}) scale(${view.zoom})`}>
            <rect width={project.canvas.width} height={project.canvas.height} fill="#f8fafc" />
            {project.background && <image href={project.background.dataUrl} width={project.canvas.width} height={project.canvas.height} preserveAspectRatio="xMidYMid meet" opacity={project.background.opacity} pointerEvents="none" />}
            <rect width={project.canvas.width} height={project.canvas.height} fill="url(#grid)" opacity={project.background ? .35 : 1} pointerEvents="none" />
            <g className="edges">{project.edges.map((edge) => {
              const active = selection?.kind === "edge" && selection.id === edge.id; const inRoute = route.includes(edge.id); const path = smoothPath(edgePoints(edge, project.nodes));
              return <g key={edge.id} data-graph-item onPointerDown={(e) => { e.stopPropagation(); setSelection({ kind: "edge", id: edge.id }); }} onDoubleClick={(e) => edgeDoubleClick(e, edge)} className={`${active ? "selected" : ""} ${!edge.active ? "disabled" : ""} ${inRoute ? "route" : ""}`}>
                <path className="edge-hit" d={path} /><path className="edge-line" d={path} markerEnd={edge.directed ? "url(#arrow)" : undefined} />
                {active && edge.points.map((point, index) => <circle key={index} className="control-point" cx={point[0]} cy={point[1]} r={7 / view.zoom} onPointerDown={(e) => { e.stopPropagation(); drag.current = { kind: "point", id: edge.id, index, x: e.clientX, y: e.clientY, origin: [...point] }; e.currentTarget.setPointerCapture(e.pointerId); }} onDoubleClick={(e) => { e.stopPropagation(); updateEdge(edge.id, { points: edge.points.filter((_, i) => i !== index) }, "Kontrol noktası silindi"); }} />)}
              </g>;
            })}</g>
            <g className="nodes">{project.nodes.map((node) => { const active = selection?.kind === "node" && selection.id === node.id; return <g key={node.id} data-graph-item transform={`translate(${node.position[0]} ${node.position[1]})`} className={`${active ? "selected" : ""} ${edgeStart === node.id ? "edge-start" : ""} type-${node.type}`} onPointerDown={(e) => nodePointerDown(e, node)}>
              <circle className="node-halo" r={17 / view.zoom} /><circle className="node-dot" r={9 / view.zoom} /><text y={-17 / view.zoom} fontSize={12 / view.zoom}>{node.label || node.id}</text>
            </g>; })}</g>
          </g>
        </svg>
        <div className="canvas-hint">{tool === "edge" ? edgeStart ? "Bitiş node'unu seç" : "Başlangıç node'unu seç" : tool === "node" ? "Eklemek için tuvale tıkla" : "Tekerlek: zoom · Orta tuş: pan"}</div>
        {tool === "edge" && <button className="direction-pill" onClick={() => setDirected(!directed)}><span>{directed ? "→" : "↔"}</span>{directed ? "Tek yönlü" : "Çift yönlü"}</button>}
        <div className="zoom-pill"><button onClick={() => setView((v) => ({ ...v, zoom: Math.max(.2, v.zoom - .1) }))}>−</button><span>{Math.round(view.zoom * 100)}%</span><button onClick={() => setView((v) => ({ ...v, zoom: Math.min(4, v.zoom + .1) }))}>+</button></div>
      </main>
      <aside className="inspector">
        <section className="stats"><div><strong>{project.nodes.length}</strong><span>Node</span></div><div><strong>{project.edges.length}</strong><span>Edge</span></div><div><strong>{issues.length}</strong><span>Uyarı</span></div></section>
        {selectedNode ? <NodeInspector node={selectedNode} onChange={(patch) => updateNode(selectedNode.id, patch)} onDelete={removeSelection} /> : selectedEdge ? <EdgeInspector edge={selectedEdge} directed={directed} onDirectedDefault={setDirected} onChange={(patch) => updateEdge(selectedEdge.id, patch)} onDelete={removeSelection} /> : <section className="empty-inspector"><div>◇</div><h3>Bir öğe seç</h3><p>Node veya edge özelliklerini düzenlemek için çalışma alanından bir öğe seç.</p><div className="tip"><b>İpucu</b> Edge üzerine çift tıklayarak eğri kontrol noktası ekleyebilirsin.</div></section>}
        <section className="route-panel"><div className="section-title"><span>A* rota testi</span><span className="live-dot">CANLI</span></div><label>Başlangıç<select value={routeStart} onChange={(e) => { setRouteStart(e.target.value); setRoute([]); }}><option value="">Node seç…</option>{project.nodes.map((node) => <option key={node.id} value={node.id}>{node.label || node.id}</option>)}</select></label><label>Hedef<select value={routeTarget} onChange={(e) => { setRouteTarget(e.target.value); setRoute([]); }}><option value="">Node seç…</option>{project.nodes.map((node) => <option key={node.id} value={node.id}>{node.label || node.id}</option>)}</select></label><button className="route-button" onClick={testRoute}>{icons.play} Rotayı hesapla</button></section>
        <section className="validation"><button onClick={() => setIssuesOpen(!issuesOpen)}><span><i className={issues.length ? "warn" : "ok"}>{issues.length ? "!" : "✓"}</i> Graf kontrolü</span><b>{issuesOpen ? "⌃" : "⌄"}</b></button>{issuesOpen && <div className="issue-list">{issues.length ? issues.map((issue, index) => <p key={index}>{issue}</p>) : <p>Her şey yolunda.</p>}</div>}</section>
      </aside>
    </div>
    <footer><span><i className="status-dot" /> {notice}</span><span>{project.canvas.width} × {project.canvas.height} px · Offline</span></footer>
  </div>;
}

function NodeInspector({ node, onChange, onDelete }: { node: GraphNode; onChange: (patch: Partial<GraphNode>) => void; onDelete: () => void }) {
  return <section className="property-panel"><div className="section-title"><span>Node özellikleri</span><button className="icon-danger" onClick={onDelete}>×</button></div><label>ID<input value={node.id} onChange={(e) => onChange({ id: e.target.value })} /></label><label>Etiket<input value={node.label || ""} placeholder="İsteğe bağlı" onChange={(e) => onChange({ label: e.target.value })} /></label><label>Tür<select value={node.type} onChange={(e) => onChange({ type: e.target.value as NodeType })}>{Object.entries(nodeLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label><div className="field-row"><label>X<input type="number" value={Math.round(node.position[0])} onChange={(e) => onChange({ position: [Number(e.target.value), node.position[1]] })} /></label><label>Y<input type="number" value={Math.round(node.position[1])} onChange={(e) => onChange({ position: [node.position[0], Number(e.target.value)] })} /></label></div></section>;
}

function EdgeInspector({ edge, directed, onDirectedDefault, onChange, onDelete }: { edge: GraphEdge; directed: boolean; onDirectedDefault: (v: boolean) => void; onChange: (patch: Partial<GraphEdge>) => void; onDelete: () => void }) {
  return <section className="property-panel"><div className="section-title"><span>Edge özellikleri</span><button className="icon-danger" onClick={onDelete}>×</button></div><label>ID<input value={edge.id} onChange={(e) => onChange({ id: e.target.value })} /></label><div className="field-row"><label>Başlangıç<input value={edge.from} disabled /></label><label>Bitiş<input value={edge.to} disabled /></label></div><label>Tür<select value={edge.type} onChange={(e) => onChange({ type: e.target.value as EdgeType })}>{Object.entries(edgeLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label><div className="field-row"><label>Mesafe<input type="number" min="0" value={edge.distance} onChange={(e) => onChange({ distance: Number(e.target.value) })} /></label><label>Maliyet<input type="number" min="0" value={edge.cost} onChange={(e) => onChange({ cost: Number(e.target.value) })} /></label></div><label>Hız (km/sa)<input type="number" min="0" value={edge.speed} onChange={(e) => onChange({ speed: Number(e.target.value) })} /></label><div className="switch-row"><span>Tek yönlü</span><button className={`switch ${edge.directed ? "on" : ""}`} onClick={() => { onChange({ directed: !edge.directed }); onDirectedDefault(!edge.directed); }}><i /></button></div><div className="switch-row"><span>Aktif</span><button className={`switch ${edge.active ? "on" : ""}`} onClick={() => onChange({ active: !edge.active })}><i /></button></div><small className="muted">Yeni edge varsayılanı: {directed ? "tek yönlü" : "çift yönlü"}</small></section>;
}

export default App;

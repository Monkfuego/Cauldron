import React, { useEffect, useRef, useState } from "react";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Code2,
  Download,
  Gauge,
  LayoutTemplate,
  Loader2,
  Play,
  Plus,
  Save,
  Sparkles,
  Trash2,
  Workflow,
} from "lucide-react";
import { api } from "@/services/api";
import {
  analyzeArchitectureLocally,
  generateStarterCodeFromBoard,
  NODE_PALETTE,
  reviewArchitectureWithAi,
  simulateWorkflowExecution,
  SYSTEM_DESIGN_TEMPLATES,
  type ArchitectureAnalysis,
  type NodePaletteItem,
  type SimulationResult,
  type SystemDesignTemplate,
  type WorkflowEdge,
  type WorkflowNode,
} from "@/services/architecture/workflowBoardEngine";
import { useAppStore } from "@/stores/useAppStore";
import type { Project } from "@/types";
import { Badge, Button, Card, Input, Modal, Select } from "@/components/ui/Primitives";
import { downloadJson, newId } from "@/utils/format";

const NODE_WIDTH = 176;
const NODE_HEIGHT = 76;

export const ArchitectureBoardPage: React.FC = () => {
  const { settings, addToast, openConfirm } = useAppStore();

  const [boardId, setBoardId] = useState<string | null>(null);
  const [boardName, setBoardName] = useState("Untitled System Architecture");
  const [nodes, setNodes] = useState<WorkflowNode[]>([]);
  const [edges, setEdges] = useState<WorkflowEdge[]>([]);
  const [savedBoards, setSavedBoards] = useState<{ id: string; name: string; nodes_json: string; edges_json: string; last_analysis_json: string }[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [linkedProjectId, setLinkedProjectId] = useState("");

  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [connectFromId, setConnectFromId] = useState<string | null>(null);
  const [mousePos, setMousePos] = useState<{ x: number; y: number } | null>(null);
  const [draggingNode, setDraggingNode] = useState<{ id: string; offsetX: number; offsetY: number } | null>(null);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [zoom, setZoom] = useState<number>(1);
  const [panning, setPanning] = useState<{ startX: number; startY: number; origX: number; origY: number } | null>(null);

  const [targetRps, setTargetRps] = useState("1000");
  const [simResult, setSimResult] = useState<SimulationResult | null>(null);
  const [analysis, setAnalysis] = useState<ArchitectureAnalysis | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const [templateSearch, setTemplateSearch] = useState("");
  const [codeModalOpen, setCodeModalOpen] = useState(false);
  const [startBlank, setStartBlank] = useState(false);
  const [paletteCategory, setPaletteCategory] = useState<string>("ALL");

  const canvasRef = useRef<HTMLDivElement | null>(null);
  const panZoomRef = useRef({ x: 0, y: 0, zoom: 1, active: false });
  panZoomRef.current = { x: pan.x, y: pan.y, zoom, active: nodes.length > 0 || startBlank };

  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      const state = panZoomRef.current;
      if (!state.active) return;
      e.preventDefault();
      if (e.shiftKey && !e.ctrlKey && !e.metaKey) {
        const nextX = state.x - e.deltaY;
        panZoomRef.current.x = nextX;
        setPan((prev) => ({ ...prev, x: nextX }));
        return;
      }
      const rect = el.getBoundingClientRect();
      const mouseX = e.clientX - rect.left;
      const mouseY = e.clientY - rect.top;
      const delta = -e.deltaY;
      const factor = delta > 0 ? 1.1 : 0.9;
      const nextZoom = Math.min(2.5, Math.max(0.2, Number((state.zoom * factor).toFixed(3))));
      const ratio = nextZoom / state.zoom;
      const nextX = mouseX - (mouseX - state.x) * ratio;
      const nextY = mouseY - (mouseY - state.y) * ratio;
      panZoomRef.current = { ...state, x: nextX, y: nextY, zoom: nextZoom };
      setPan({ x: nextX, y: nextY });
      setZoom(nextZoom);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  const loadSaved = async () => {
    try {
      const [boards, projs] = await Promise.all([api.listWorkflowBoards(), api.listProjects()]);
      setSavedBoards(boards);
      setProjects(projs);
      if (projs.length > 0 && !linkedProjectId) setLinkedProjectId(projs[0].id);
    } catch {
      // Ignore outside Tauri
    }
  };

  useEffect(() => {
    loadSaved();
  }, []);

  const screenToWorld = (clientX: number, clientY: number) => {
    if (!canvasRef.current) return { x: 0, y: 0 };
    const rect = canvasRef.current.getBoundingClientRect();
    return {
      x: (clientX - rect.left - pan.x) / zoom,
      y: (clientY - rect.top - pan.y) / zoom,
    };
  };

  const fitView = (targetNodes: WorkflowNode[] = nodes) => {
    if (!canvasRef.current || targetNodes.length === 0) {
      setPan({ x: 0, y: 0 });
      setZoom(1);
      return;
    }
    const rect = canvasRef.current.getBoundingClientRect();
    const minX = Math.min(...targetNodes.map((n) => n.x));
    const minY = Math.min(...targetNodes.map((n) => n.y));
    const maxX = Math.max(...targetNodes.map((n) => n.x + NODE_WIDTH));
    const maxY = Math.max(...targetNodes.map((n) => n.y + NODE_HEIGHT));
    const contentW = Math.max(1, maxX - minX);
    const contentH = Math.max(1, maxY - minY);
    const pad = 60;
    const nextZoom = Math.min(1.1, Math.max(0.35, Math.min((rect.width - pad * 2) / contentW, (rect.height - pad * 2) / contentH)));
    setZoom(Number(nextZoom.toFixed(2)));
    setPan({
      x: Math.round((rect.width - contentW * nextZoom) / 2 - minX * nextZoom),
      y: Math.round((rect.height - contentH * nextZoom) / 2 - minY * nextZoom),
    });
  };

  const addNodeAt = (item: NodePaletteItem, x: number, y: number) => {
    const id = newId("node");
    const newNode: WorkflowNode = {
      id,
      label: item.label,
      tech: item.tech,
      category: item.category,
      x: Math.round(x / 20) * 20,
      y: Math.round(y / 20) * 20,
      rpsCapacity: item.rpsCapacity,
      latencyMs: item.latencyMs,
      replicas: 1,
    };
    setNodes((prev) => [...prev, newNode]);
    setSelectedNodeId(id);
    setStartBlank(true);
  };

  const loadTemplate = (tpl: SystemDesignTemplate) => {
    setBoardId(null);
    setBoardName(tpl.name);
    const nextNodes = tpl.nodes.map((n) => ({ ...n }));
    setNodes(nextNodes);
    setEdges(tpl.edges.map((e) => ({ ...e })));
    setSimResult(null);
    setAnalysis(null);
    setSelectedNodeId(tpl.nodes[0]?.id ?? null);
    setTemplatesOpen(false);
    setStartBlank(true);
    requestAnimationFrame(() => fitView(nextNodes));
    addToast({ type: "info", title: `Loaded template: ${tpl.name}` });
  };

  const snap = (v: number) => Math.round(v / 20) * 20;

  const handleCanvasDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const raw = e.dataTransfer.getData("application/rexx-node");
    if (!raw || !canvasRef.current) return;
    const item = JSON.parse(raw) as NodePaletteItem;
    const pt = screenToWorld(e.clientX, e.clientY);
    addNodeAt(item, snap(pt.x - NODE_WIDTH / 2), snap(pt.y - NODE_HEIGHT / 2));
  };

  const handleCanvasMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (panning) {
      setPan({
        x: panning.origX + (e.clientX - panning.startX),
        y: panning.origY + (e.clientY - panning.startY),
      });
      return;
    }
    if (!canvasRef.current) return;
    const pt = screenToWorld(e.clientX, e.clientY);
    if (connectFromId) {
      setMousePos(pt);
    }
    if (!draggingNode) return;
    const nx = snap(pt.x - draggingNode.offsetX);
    const ny = snap(pt.y - draggingNode.offsetY);
    setNodes((prev) => prev.map((n) => (n.id === draggingNode.id ? { ...n, x: nx, y: ny } : n)));
  };

  const handleConnectPort = (targetId: string) => {
    if (!connectFromId) return;
    if (connectFromId === targetId) {
      setConnectFromId(null);
      return;
    }
    const exists = edges.some((e) => e.source === connectFromId && e.target === targetId);
    if (!exists) {
      setEdges((prev) => [...prev, { id: newId("edge"), source: connectFromId, target: targetId }]);
    }
    setConnectFromId(null);
  };

  const handleRunTest = () => {
    const res = simulateWorkflowExecution(nodes, edges);
    setSimResult(res);
    addToast({
      type: res.passed ? "success" : "warning",
      title: res.passed ? "Workflow simulation passed" : "Workflow issues detected",
      description: `${res.executionOrder.length} step(s) traced`,
    });
  };

  const handleLocalAnalyze = () => {
    const res = analyzeArchitectureLocally(nodes, edges, Number(targetRps) || 1000);
    setAnalysis(res);
  };

  const handleAiAnalyze = () => {
    const run = async () => {
      setAiLoading(true);
      try {
        const res = await reviewArchitectureWithAi(
          settings,
          boardName,
          nodes,
          edges,
          Number(targetRps) || 1000
        );
        setAnalysis(res);
        addToast({ type: "success", title: `AI rated architecture: Grade ${res.grade} (${res.score}/100)` });
      } catch (err) {
        addToast({ type: "error", title: "AI Review failed", description: String(err) });
      } finally {
        setAiLoading(false);
      }
    };

    if (settings.confirm_before_external_ai) {
      openConfirm({
        title: "Send architecture graph to AI Reviewer?",
        description: `Sends your node/edge topology (${nodes.length} nodes) to ${settings.ai_provider} (${settings.ai_model}) for rating, throughput prediction, and fault analysis.`,
        confirmLabel: "Run AI Review",
        onConfirm: run,
      });
    } else {
      run();
    }
  };

  const handleSaveBoard = async () => {
    try {
      const saved = await api.saveWorkflowBoard({
        id: boardId,
        projectId: linkedProjectId || null,
        name: boardName.trim() || "Untitled Board",
        description: "",
        nodesJson: JSON.stringify(nodes),
        edgesJson: JSON.stringify(edges),
        lastAnalysisJson: JSON.stringify(analysis ?? {}),
      });
      setBoardId(saved.id);
      await loadSaved();
      addToast({ type: "success", title: "Workflow board saved" });
    } catch (err) {
      addToast({ type: "error", title: "Failed to save board", description: String(err) });
    }
  };

  const selectedNode = nodes.find((n) => n.id === selectedNodeId) ?? null;

  return (
    <div className="h-[calc(100vh-3rem)] flex flex-col overflow-hidden">
      {/* Top Toolbar */}
      <div className="px-4 py-2.5 bg-[var(--surface)] border-b border-[var(--border)] flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <Workflow className="w-4 h-4 text-[var(--primary)] shrink-0" />
          <Input
            className="w-64 h-7.5 font-medium"
            value={boardName}
            onChange={(e) => setBoardName(e.target.value)}
          />
          {savedBoards.length > 0 && (
            <Select
              className="w-44 h-7.5"
              value={boardId ?? ""}
              onChange={(e) => {
                const b = savedBoards.find((x) => x.id === e.target.value);
                if (!b) return;
                setBoardId(b.id);
                setBoardName(b.name);
                setNodes(JSON.parse(b.nodes_json || "[]"));
                setEdges(JSON.parse(b.edges_json || "[]"));
                try {
                  const a = JSON.parse(b.last_analysis_json || "{}");
                  setAnalysis(a.grade ? a : null);
                } catch {
                  setAnalysis(null);
                }
                setStartBlank(true);
              }}
            >
              <option value="">Load Saved Board...</option>
              {savedBoards.map((b) => (
                <option key={b.id} value={b.id}>{b.name}</option>
              ))}
            </Select>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <Button size="sm" variant="outline" onClick={() => setTemplatesOpen(true)}>
            <LayoutTemplate className="w-3.5 h-3.5" />
            Templates
          </Button>
          <Button size="sm" variant="secondary" onClick={handleRunTest} disabled={nodes.length === 0}>
            <Play className="w-3.5 h-3.5" />
            Test / Simulate
          </Button>
          <Button size="sm" variant="secondary" onClick={handleLocalAnalyze} disabled={nodes.length === 0}>
            <Gauge className="w-3.5 h-3.5" />
            Quick Rate
          </Button>
          <Button size="sm" onClick={handleAiAnalyze} loading={aiLoading} disabled={nodes.length === 0}>
            {aiLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
            AI Rate & Predict Faults
          </Button>
          <Button size="sm" variant="secondary" onClick={() => setCodeModalOpen(true)} disabled={nodes.length === 0}>
            <Code2 className="w-3.5 h-3.5" />
            Start Code
          </Button>
          <Button size="sm" variant="outline" onClick={handleSaveBoard}>
            <Save className="w-3.5 h-3.5" />
            Save
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => downloadJson(`${boardName.replace(/\s+/g, "_")}.json`, { boardName, nodes, edges, analysis })}
          >
            <Download className="w-3.5 h-3.5" />
          </Button>
        </div>
      </div>

      {/* Main 3-Pane Board */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* Left: Node Palette */}
        <aside className="w-56 bg-[var(--surface)] border-r border-[var(--border)] p-3 overflow-y-auto shrink-0 space-y-3">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Drag or Click Nodes ({NODE_PALETTE.length})
          </div>
          <Select className="h-7 text-[11px]" value={paletteCategory} onChange={(e) => setPaletteCategory(e.target.value)}>
            <option value="ALL">All Categories</option>
            <option value="Trigger / Edge">Trigger / Edge</option>
            <option value="Compute / API">Compute / API / K8s</option>
            <option value="Database / Storage">Database / Storage</option>
            <option value="Cache / Queue">Cache / Message Queues</option>
            <option value="AI / ML">AI / ML / Vector</option>
            <option value="Security / Ops">Security / Ops</option>
          </Select>
          {NODE_PALETTE.filter((i) => paletteCategory === "ALL" || i.category === paletteCategory).map((item) => (
            <div
              key={item.tech}
              draggable
              onDragStart={(e) => {
                e.dataTransfer.setData("application/rexx-node", JSON.stringify(item));
              }}
              onClick={() => {
                const rect = canvasRef.current?.getBoundingClientRect();
                const cx = rect ? (rect.width / 2 - pan.x) / zoom : 240;
                const cy = rect ? (rect.height / 2 - pan.y) / zoom : 160;
                const stagger = (nodes.length % 5) * 30 - 60;
                addNodeAt(item, cx - NODE_WIDTH / 2 + stagger, cy - NODE_HEIGHT / 2 + stagger);
              }}
              className="p-2 rounded-md border border-[var(--border)] bg-[var(--bg)] hover:border-[var(--primary)] cursor-grab active:cursor-grabbing text-xs space-y-0.5"
            >
              <div className="flex items-center justify-between gap-1">
                <span className="font-medium truncate">{item.label}</span>
                <Plus className="w-3 h-3 text-[var(--text-muted)] shrink-0" />
              </div>
              <div className="text-[10px] text-[var(--text-muted)] truncate">
                {item.tech} · {item.rpsCapacity} RPS
              </div>
            </div>
          ))}
        </aside>

        {/* Center: Unlimited Pan / Scroll / Zoom Canvas */}
        <div
          ref={canvasRef}
          onDragOver={(e) => e.preventDefault()}
          onDrop={handleCanvasDrop}
          onMouseDown={(e) => {
            if (e.button !== 0 && e.button !== 1) return;
            if (nodes.length === 0 && !startBlank) return;
            setConnectFromId(null);
            setPanning({ startX: e.clientX, startY: e.clientY, origX: pan.x, origY: pan.y });
          }}
          onMouseMove={handleCanvasMouseMove}
          onMouseUp={() => {
            setDraggingNode(null);
            setPanning(null);
          }}
          onMouseLeave={() => {
            setDraggingNode(null);
            setPanning(null);
          }}
          onClick={() => setConnectFromId(null)}
          className={`flex-1 relative bg-[var(--bg)] select-none ${
            nodes.length === 0 && !startBlank
              ? "overflow-y-auto"
              : panning
                ? "overflow-hidden cursor-grabbing"
                : "overflow-hidden cursor-grab"
          }`}
          style={{
            backgroundImage: "radial-gradient(var(--border) 1px, transparent 1px)",
            backgroundSize: `${20 * zoom}px ${20 * zoom}px`,
            backgroundPosition: `${pan.x}px ${pan.y}px`,
          }}
        >
          {/* Blank Canvas Template Chooser */}
          {nodes.length === 0 && !startBlank && (
            <div className="p-6 max-w-4xl mx-auto space-y-4 cursor-default">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-semibold text-[var(--text)]">
                    Choose a Proven System Design Template or Start Blank
                  </h2>
                  <p className="text-xs text-[var(--text-muted)]">
                    Each template explains when to use it and its architectural trade-offs
                  </p>
                </div>
                <Button size="sm" variant="secondary" onClick={() => setStartBlank(true)}>
                  Start Blank Canvas
                </Button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {SYSTEM_DESIGN_TEMPLATES.map((tpl) => (
                  <Card
                    key={tpl.id}
                    onClick={() => loadTemplate(tpl)}
                    className="p-4 space-y-2 cursor-pointer hover:border-[var(--primary)] transition-colors"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-xs font-semibold text-[var(--text)]">{tpl.name}</span>
                      <Badge variant="info">{tpl.nodes.length} nodes</Badge>
                    </div>
                    <p className="text-[11px] text-[var(--text-muted)]">{tpl.situation}</p>
                    <p className="text-[10px] text-amber-500">Trade-off: {tpl.tradeOffs}</p>
                  </Card>
                ))}
              </div>
            </div>
          )}

          {/* Unlimited World Layer (Pan + Zoom) */}
          {(nodes.length > 0 || startBlank) && (
            <div
              className="absolute left-0 top-0 pointer-events-none"
              style={{
                transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
                transformOrigin: "0 0",
              }}
            >
              {/* SVG Edges Layer (overflow-visible = unlimited coordinates) */}
              <svg width="1" height="1" className="overflow-visible pointer-events-none absolute left-0 top-0">
            <defs>
              <marker id="rexx-arrow" markerWidth="8" markerHeight="8" refX="7" refY="3.5" orient="auto">
                <polygon points="0 0, 8 3.5, 0 7" fill="#8B5CF6" />
              </marker>
            </defs>
            {edges.map((edge) => {
              const src = nodes.find((n) => n.id === edge.source);
              const tgt = nodes.find((n) => n.id === edge.target);
              if (!src || !tgt) return null;
              const x1 = src.x + NODE_WIDTH;
              const y1 = src.y + NODE_HEIGHT / 2;
              const x2 = tgt.x;
              const y2 = tgt.y + NODE_HEIGHT / 2;
              const dx = Math.max(40, Math.abs(x2 - x1) * 0.5);
              const path = `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`;
              const midX = (x1 + x2) / 2;
              const midY = (y1 + y2) / 2;
              return (
                <g key={edge.id} className="pointer-events-auto">
                  <path d={path} fill="none" stroke="#8B5CF6" strokeWidth="1.75" markerEnd="url(#rexx-arrow)" />
                  {edge.label && (
                    <text
                      x={midX}
                      y={midY - 11}
                      textAnchor="middle"
                      fontSize="9"
                      fontFamily="monospace"
                      fill="var(--text-muted)"
                      className="pointer-events-none"
                    >
                      {edge.label}
                    </text>
                  )}
                  <circle
                    cx={midX}
                    cy={midY}
                    r="7"
                    fill="var(--surface)"
                    stroke="var(--border)"
                    className="cursor-pointer"
                    onClick={(e) => {
                      e.stopPropagation();
                      setEdges((prev) => prev.filter((x) => x.id !== edge.id));
                    }}
                  />
                  <text
                    x={midX}
                    y={midY + 3}
                    textAnchor="middle"
                    fontSize="10"
                    fill="var(--text-muted)"
                    className="pointer-events-none"
                  >
                    ×
                  </text>
                </g>
              );
            })}
            {connectFromId && mousePos && (() => {
              const src = nodes.find((n) => n.id === connectFromId);
              if (!src) return null;
              const x1 = src.x + NODE_WIDTH;
              const y1 = src.y + NODE_HEIGHT / 2;
              const x2 = mousePos.x;
              const y2 = mousePos.y;
              const dx = Math.max(40, Math.abs(x2 - x1) * 0.5);
              return (
                <path
                  d={`M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`}
                  fill="none"
                  stroke="#8B5CF6"
                  strokeWidth="1.75"
                  strokeDasharray="5 5"
                />
              );
            })()}
          </svg>

          {/* Draggable Nodes */}
          {nodes.map((node) => {
            const isSelected = selectedNodeId === node.id;
            const isConnectSrc = connectFromId === node.id;
            return (
              <div
                key={node.id}
                style={{ left: node.x, top: node.y, width: NODE_WIDTH, height: NODE_HEIGHT }}
                onMouseDown={(e) => {
                  e.stopPropagation();
                  setSelectedNodeId(node.id);
                  const pt = screenToWorld(e.clientX, e.clientY);
                  setDraggingNode({
                    id: node.id,
                    offsetX: pt.x - node.x,
                    offsetY: pt.y - node.y,
                  });
                }}
                onClick={(e) => e.stopPropagation()}
                className={`pointer-events-auto absolute rounded-[6px] bg-[var(--surface)] border p-2.5 cursor-move flex flex-col justify-between ${
                  isSelected ? "border-[var(--primary)] ring-1 ring-[var(--primary)]" : "border-[var(--border)]"
                }`}
              >
                {/* Input Port (Left) */}
                <button
                  type="button"
                  title="Connect to this input port"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleConnectPort(node.id);
                  }}
                  className={`w-3 h-3 rounded-full border-2 absolute -left-1.5 top-1/2 -translate-y-1/2 cursor-pointer ${
                    connectFromId && connectFromId !== node.id
                      ? "bg-emerald-500 border-white scale-125"
                      : "bg-[var(--surface)] border-[var(--text-muted)]"
                  }`}
                />

                <div className="flex items-start justify-between gap-1">
                  <div className="text-xs font-semibold truncate">{node.label}</div>
                  {node.replicas > 1 && <Badge variant="info">×{node.replicas}</Badge>}
                </div>
                <div className="text-[10px] text-[var(--text-muted)] truncate">{node.tech}</div>
                <div className="text-[10px] font-mono text-[var(--text-muted)] flex justify-between">
                  <span>{node.rpsCapacity * node.replicas} rps</span>
                  <span>{node.latencyMs}ms</span>
                </div>

                {/* Output Port (Right) */}
                <button
                  type="button"
                  title="Click to connect from this output port"
                  onClick={(e) => {
                    e.stopPropagation();
                    setConnectFromId(isConnectSrc ? null : node.id);
                  }}
                  className={`w-3 h-3 rounded-full border-2 absolute -right-1.5 top-1/2 -translate-y-1/2 cursor-pointer ${
                    isConnectSrc
                      ? "bg-[var(--primary)] border-white scale-125"
                      : "bg-[var(--primary)]/70 border-white"
                  }`}
                />
              </div>
            );
          })}
            </div>
          )}

          {/* Floating Viewport Controls (Pan / Zoom / Fit) */}
          {(nodes.length > 0 || startBlank) && (
            <div
              onMouseDown={(e) => e.stopPropagation()}
              onClick={(e) => e.stopPropagation()}
              className="absolute bottom-3 left-3 z-10 flex items-center gap-1 px-2 py-1 rounded-[4px] bg-[var(--surface)]/95 border border-[var(--border)] text-[11px] font-mono text-[var(--text-muted)]"
            >
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(0.3, Number((z - 0.1).toFixed(2))))}
                className="px-1.5 py-0.5 rounded-[3px] hover:bg-[var(--surface-elevated)] hover:text-[var(--text)] cursor-pointer"
                title="Zoom Out"
              >
                −
              </button>
              <span className="px-1 text-[var(--text)] tabular-nums">{Math.round(zoom * 100)}%</span>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(2, Number((z + 0.1).toFixed(2))))}
                className="px-1.5 py-0.5 rounded-[3px] hover:bg-[var(--surface-elevated)] hover:text-[var(--text)] cursor-pointer"
                title="Zoom In"
              >
                +
              </button>
              <span className="text-[var(--border)]">|</span>
              <button
                type="button"
                onClick={() => fitView()}
                className="px-1.5 py-0.5 rounded-[3px] hover:bg-[var(--surface-elevated)] hover:text-[var(--text)] cursor-pointer"
                title="Fit all nodes in view"
              >
                Fit
              </button>
              <button
                type="button"
                onClick={() => {
                  setPan({ x: 0, y: 0 });
                  setZoom(1);
                }}
                className="px-1.5 py-0.5 rounded-[3px] hover:bg-[var(--surface-elevated)] hover:text-[var(--text)] cursor-pointer"
                title="Reset pan & zoom"
              >
                Reset
              </button>
              <span className="hidden sm:inline text-[10px] pl-1 opacity-75">
                · Drag canvas to pan · Wheel to zoom · Shift+Wheel horizontal
              </span>
            </div>
          )}
        </div>

        {/* Right: Inspector, Simulator & AI Rating */}
        <aside className="w-80 bg-[var(--surface)] border-l border-[var(--border)] p-3.5 overflow-y-auto shrink-0 space-y-4 text-xs">
          <div className="space-y-1.5">
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Target Traffic Load (RPS)
            </label>
            <Input type="number" min="1" value={targetRps} onChange={(e) => setTargetRps(e.target.value)} />
          </div>

          {selectedNode && (
            <Card className="p-3 space-y-2 bg-[var(--bg)]">
              <div className="flex items-center justify-between">
                <span className="font-semibold">Selected Node</span>
                <button
                  onClick={() => {
                    setNodes((prev) => prev.filter((n) => n.id !== selectedNode.id));
                    setEdges((prev) =>
                      prev.filter((e) => e.source !== selectedNode.id && e.target !== selectedNode.id)
                    );
                    setSelectedNodeId(null);
                  }}
                  className="text-red-500 hover:opacity-80 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
              <Input
                value={selectedNode.label}
                onChange={(e) =>
                  setNodes((prev) =>
                    prev.map((n) => (n.id === selectedNode.id ? { ...n, label: e.target.value } : n))
                  )
                }
              />
              <div className="grid grid-cols-3 gap-1.5">
                <div>
                  <label className="text-[10px] text-[var(--text-muted)]">Replicas</label>
                  <Input
                    type="number"
                    min="1"
                    value={selectedNode.replicas}
                    onChange={(e) =>
                      setNodes((prev) =>
                        prev.map((n) =>
                          n.id === selectedNode.id ? { ...n, replicas: Math.max(1, Number(e.target.value) || 1) } : n
                        )
                      )
                    }
                  />
                </div>
                <div>
                  <label className="text-[10px] text-[var(--text-muted)]">RPS/Node</label>
                  <Input
                    type="number"
                    value={selectedNode.rpsCapacity}
                    onChange={(e) =>
                      setNodes((prev) =>
                        prev.map((n) =>
                          n.id === selectedNode.id ? { ...n, rpsCapacity: Number(e.target.value) || 0 } : n
                        )
                      )
                    }
                  />
                </div>
                <div>
                  <label className="text-[10px] text-[var(--text-muted)]">Latency(ms)</label>
                  <Input
                    type="number"
                    value={selectedNode.latencyMs}
                    onChange={(e) =>
                      setNodes((prev) =>
                        prev.map((n) =>
                          n.id === selectedNode.id ? { ...n, latencyMs: Number(e.target.value) || 0 } : n
                        )
                      )
                    }
                  />
                </div>
              </div>
              <div>
                <label className="text-[10px] text-[var(--text-muted)]">Sample Payload JSON (for Simulation)</label>
                <Input
                  className="font-mono text-[11px]"
                  value={selectedNode.config?.samplePayload ?? ""}
                  placeholder='{"userId": 1}'
                  onChange={(e) =>
                    setNodes((prev) =>
                      prev.map((n) =>
                        n.id === selectedNode.id
                          ? { ...n, config: { ...(n.config ?? {}), samplePayload: e.target.value } }
                          : n
                      )
                    )
                  }
                />
              </div>
            </Card>
          )}

          {analysis && (
            <Card className="p-3 space-y-2.5 bg-[var(--bg)]">
              <div className="flex items-center justify-between">
                <span className="font-semibold">
                  {analysis.source === "ai" ? "AI Architect Rating" : "Local Structure Rating"}
                </span>
                <Badge variant={analysis.score >= 80 ? "success" : analysis.score >= 60 ? "warning" : "danger"}>
                  Grade {analysis.grade} · {analysis.score}/100
                </Badge>
              </div>
              <div className="grid grid-cols-2 gap-2 text-[11px]">
                <div className="p-2 rounded bg-[var(--surface)] border border-[var(--border)]">
                  <div className="text-[var(--text-muted)]">Max Throughput</div>
                  <div className="font-semibold">{analysis.predictedMaxRps.toLocaleString()} RPS</div>
                </div>
                <div className="p-2 rounded bg-[var(--surface)] border border-[var(--border)]">
                  <div className="text-[var(--text-muted)]">Est. P95 Latency</div>
                  <div className="font-semibold">{analysis.estimatedP95LatencyMs} ms</div>
                </div>
              </div>
              <div className="text-[11px]">
                <strong>Bottleneck:</strong> {analysis.bottleneckNode}
              </div>
              {analysis.faultRisks.length > 0 && (
                <div className="space-y-1">
                  <div className="font-semibold text-amber-500 flex items-center gap-1">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    Predicted Faults / Risks
                  </div>
                  {analysis.faultRisks.map((f, i) => (
                    <div key={i} className="text-[11px] text-[var(--text-muted)]">• {f}</div>
                  ))}
                </div>
              )}
              {analysis.recommendations.length > 0 && (
                <div className="space-y-1">
                  <div className="font-semibold text-blue-500">Recommendations</div>
                  {analysis.recommendations.map((r, i) => (
                    <div key={i} className="text-[11px] text-[var(--text-muted)]">• {r}</div>
                  ))}
                </div>
              )}
              {projects.length > 0 && (
                <div className="pt-2 border-t border-[var(--border)] space-y-1.5">
                  <Select value={linkedProjectId} onChange={(e) => setLinkedProjectId(e.target.value)}>
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>{p.name}</option>
                    ))}
                  </Select>
                  <Button
                    size="sm"
                    variant="outline"
                    className="w-full"
                    onClick={async () => {
                      if (!linkedProjectId) return;
                      await api.saveDocument({
                        projectId: linkedProjectId,
                        title: `Architecture Review — ${boardName}`,
                        docType: "Architecture",
                        content: `# ${boardName}\n\n- **Grade**: ${analysis.grade} (${analysis.score}/100)\n- **Predicted Max RPS**: ${analysis.predictedMaxRps}\n- **Est. P95 Latency**: ${analysis.estimatedP95LatencyMs} ms\n- **Bottleneck**: ${analysis.bottleneckNode}\n\n## Fault Risks\n${analysis.faultRisks.map((f) => `- ${f}`).join("\n")}\n\n## Recommendations\n${analysis.recommendations.map((r) => `- ${r}`).join("\n")}\n`,
                        isApproved: true,
                      });
                      addToast({ type: "success", title: "Saved Architecture Review to Project" });
                    }}
                  >
                    Save Review to Project Docs
                  </Button>
                </div>
              )}
            </Card>
          )}

          {simResult && (
            <Card className="p-3 space-y-2 bg-[var(--bg)]">
              <div className="flex items-center justify-between font-semibold">
                <span className="flex items-center gap-1">
                  <Activity className="w-3.5 h-3.5 text-[var(--primary)]" />
                  Simulation Trace
                </span>
                {simResult.passed ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-amber-500" />
                )}
              </div>
              <div className="space-y-1 max-h-48 overflow-y-auto font-mono text-[10px]">
                {simResult.logs.map((l, i) => (
                  <div key={i} className="text-[var(--text-muted)]">{l}</div>
                ))}
              </div>
            </Card>
          )}
        </aside>
      </div>

      {/* Templates Modal */}
      <Modal
        open={templatesOpen}
        onClose={() => setTemplatesOpen(false)}
        title={`System Design & Company Architectures (${SYSTEM_DESIGN_TEMPLATES.length})`}
        maxWidth="max-w-4xl"
      >
        <div className="space-y-3">
          <Input
            value={templateSearch}
            onChange={(e) => setTemplateSearch(e.target.value)}
            placeholder="Search 30+ architectures (e.g. Netflix, Uber, Stripe, Razorpay, ChatGPT, Kafka)..."
          />
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-[60vh] overflow-y-auto pr-1">
            {SYSTEM_DESIGN_TEMPLATES.filter(
              (t) =>
                !templateSearch.trim() ||
                t.name.toLowerCase().includes(templateSearch.toLowerCase()) ||
                t.situation.toLowerCase().includes(templateSearch.toLowerCase())
            ).map((tpl) => (
              <Card
                key={tpl.id}
                onClick={() => loadTemplate(tpl)}
                className="p-3.5 space-y-1.5 cursor-pointer hover:border-[var(--primary)]"
              >
                <div className="text-xs font-semibold">{tpl.name}</div>
                <p className="text-[11px] text-[var(--text-muted)]">{tpl.situation}</p>
                <p className="text-[10px] text-amber-400">Trade-off: {tpl.tradeOffs}</p>
              </Card>
            ))}
          </div>
        </div>
      </Modal>

      {/* Start Code Modal */}
      <Modal
        open={codeModalOpen}
        onClose={() => setCodeModalOpen(false)}
        title="Start Code Directly from Workflow Board"
        maxWidth="max-w-3xl"
      >
        {(() => {
          const generatedFiles = generateStarterCodeFromBoard(boardName, nodes, edges);
          const targetProj = projects.find((p) => p.id === linkedProjectId);
          const writeAndOpen = async (editor?: "antigravity" | "vscode") => {
            if (!targetProj?.folder_path) {
              addToast({
                type: "warning",
                title: "Selected project has no local folder",
                description: "Initialize a folder in Projects -> Files tab first.",
              });
              return;
            }
            const res = await api.writeProjectFilesBatch(targetProj.folder_path, generatedFiles, false);
            addToast({
              type: "success",
              title: `Generated ${res.created_files.length} starter code file(s)`,
              description: targetProj.folder_path,
            });
            setCodeModalOpen(false);
            if (editor) {
              await api.openInEditor(targetProj.folder_path, editor);
            }
          };
          return (
            <div className="space-y-4 text-xs">
              <div>
                <label className="block font-medium mb-1">Target Project Workspace</label>
                <Select value={linkedProjectId} onChange={(e) => setLinkedProjectId(e.target.value)}>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} {p.folder_path ? `(${p.folder_path})` : "(No disk folder)"}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="space-y-2 max-h-72 overflow-y-auto">
                {generatedFiles.map((f) => (
                  <div key={f.relative_path} className="p-2.5 rounded bg-[var(--bg)] border border-[var(--border)]">
                    <div className="font-mono font-semibold text-[var(--primary)] mb-1">{f.relative_path}</div>
                    <pre className="font-mono text-[10px] text-[var(--text-muted)] max-h-28 overflow-auto whitespace-pre-wrap">
                      {f.content}
                    </pre>
                  </div>
                ))}
              </div>
              <div className="flex flex-wrap justify-end gap-2">
                <Button size="sm" variant="secondary" onClick={() => writeAndOpen()} disabled={!targetProj?.folder_path}>
                  Write Files Only
                </Button>
                <Button size="sm" variant="secondary" onClick={() => writeAndOpen("vscode")} disabled={!targetProj?.folder_path}>
                  <Code2 className="w-3.5 h-3.5" />
                  Write & Open in VS Code
                </Button>
                <Button size="sm" onClick={() => writeAndOpen("antigravity")} disabled={!targetProj?.folder_path}>
                  <Sparkles className="w-3.5 h-3.5" />
                  Write & Open in Antigravity
                </Button>
              </div>
            </div>
          );
        })()}
      </Modal>
    </div>
  );
};

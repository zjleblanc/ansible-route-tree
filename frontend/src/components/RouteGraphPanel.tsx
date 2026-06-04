import { Spinner, Switch, Title, Toolbar, ToolbarContent, ToolbarGroup, ToolbarItem } from "@patternfly/react-core";
import { playbookDisplayLabel } from "../lib/displayNames";
import {
  Background,
  Controls,
  MiniMap,
  ReactFlow,
  useReactFlow,
  type Edge,
  type Node,
} from "@xyflow/react";
import { useEffect, useRef } from "react";
import type { GraphLayoutDensity } from "../graph/layoutSpacing";
import type { GraphNode, RouteGraph } from "../types/routeGraph";
import { PRIMARY_ACCENT } from "../graph/constants";
import { viewportFocusedOnRootNode, rootFlowNode } from "../graph/focusRootViewport";
import { flowNodeTypes } from "../graph/flowNodes";
import { graphRootNodeId } from "../graph/layoutNodes";
import type { LoadingPhase } from "./RepoFormCard";

function GraphRootFocus({ graph, nodes }: { graph: RouteGraph; nodes: Node[] }) {
  const { setViewport, viewportInitialized } = useReactFlow();
  const focusedGraphRef = useRef<RouteGraph | null>(null);

  useEffect(() => {
    if (!viewportInitialized || nodes.length === 0) return;
    if (focusedGraphRef.current === graph) return;
    const root = rootFlowNode(nodes, graphRootNodeId(graph));
    if (!root) return;
    focusedGraphRef.current = graph;
    const frame = requestAnimationFrame(() => {
      void setViewport(viewportFocusedOnRootNode(root), { duration: 150 });
    });
    return () => cancelAnimationFrame(frame);
  }, [graph, nodes, setViewport, viewportInitialized]);

  return null;
}

export type RouteGraphPanelProps = {
  graph: RouteGraph | null;
  playbookPath: string | null;
  nodes: Node[];
  edges: Edge[];
  loadingPhase: LoadingPhase;
  /** Shown on the graph overlay while `loadingPhase === "graph"` */
  graphLoadingMessage: string | null;
  showGroupFrames: boolean;
  onShowGroupFramesChange: (value: boolean) => void;
  layoutDensity: GraphLayoutDensity;
  onLayoutDensityChange: (compact: boolean) => void;
  onNodeClick: (graphNode: GraphNode) => void;
};

export function RouteGraphPanel({
  graph,
  playbookPath,
  nodes,
  edges,
  loadingPhase,
  graphLoadingMessage,
  showGroupFrames,
  onShowGroupFramesChange,
  layoutDensity,
  onLayoutDensityChange,
  onNodeClick,
}: RouteGraphPanelProps) {
  return (
    <div className="art-graph-host" style={{ border: "1px solid #d2d2d2", borderRadius: 4 }}>
      {graph ? (
        <>
          <Toolbar className="art-graph-toolbar">
            <ToolbarContent>
              <ToolbarGroup align={{ default: "alignStart" }}>
                <ToolbarItem>
                  <Title headingLevel="h5" size="md" style={{ margin: 0 }}>
                    {playbookDisplayLabel(playbookPath ?? graph.playbook_path)}
                  </Title>
                </ToolbarItem>
              </ToolbarGroup>
              <ToolbarGroup align={{ default: "alignEnd" }}>
                <ToolbarItem>
                  <Switch
                    id="art-compact-layout"
                    label="Compact layout"
                    isChecked={layoutDensity === "compact"}
                    onChange={(_e, checked) => onLayoutDensityChange(checked)}
                  />
                </ToolbarItem>
                <ToolbarItem>
                  <Switch
                    id="art-show-group-frames"
                    label="Show group outlines"
                    isChecked={showGroupFrames}
                    onChange={(_e, checked) => onShowGroupFramesChange(checked)}
                  />
                </ToolbarItem>
              </ToolbarGroup>
            </ToolbarContent>
          </Toolbar>
        <ReactFlow
          nodes={nodes}
          edges={edges}
          nodeTypes={flowNodeTypes}
          minZoom={0.02}
          maxZoom={1.5}
          defaultEdgeOptions={{ type: "straight", style: { stroke: PRIMARY_ACCENT, strokeWidth: 2 } }}
          onNodeClick={(_, n) => {
            if (n.type === "scopeGroup") return;
            const gn = graph.nodes.find((x) => x.id === n.id);
            if (gn) onNodeClick(gn);
          }}
        >
          <GraphRootFocus graph={graph} nodes={nodes} />
          <MiniMap
            pannable
            zoomable
            style={{ backgroundColor: "#dedede" }}
            nodeColor={(node) => {
              if (node.type === "scopeGroup") {
                const kind = (node.data as { frameKind?: string } | undefined)?.frameKind;
                if (kind === "play") return "#d0c5f4";
                if (kind === "include") return "#fbc5c5";
                return "#e8e8e8";
              }
              return String((node.data as { minimapFill?: string } | undefined)?.minimapFill ?? "#e0e0e0");
            }}
            nodeStrokeColor={(node) => {
              if (node.type === "scopeGroup") {
                const kind = (node.data as { frameKind?: string } | undefined)?.frameKind;
                if (kind === "play") return "#5e40be";
                if (kind === "include") return "#ee0000";
                return "#a6a6a6";
              }
              return String((node.data as { outlineColor?: string } | undefined)?.outlineColor ?? "#707070");
            }}
            nodeStrokeWidth={2}
            maskColor="rgba(120, 120, 120, 0.28)"
          />
          <Controls />
          <Background />
        </ReactFlow>
        </>
      ) : (
        <div style={{ padding: 24 }}>
          <Title headingLevel="h4">Choose a playbook to see its route tree</Title>
          <p style={{ marginTop: 8 }}>Run analyze, then load route graph.</p>
        </div>
      )}
      {loadingPhase === "graph" && graphLoadingMessage && (
        <div className="art-graph-loading-overlay" role="status" aria-live="polite">
          <Spinner size="lg" aria-label={graphLoadingMessage} />
          <span>{graphLoadingMessage}</span>
        </div>
      )}
    </div>
  );
}

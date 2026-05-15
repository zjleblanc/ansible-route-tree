import { Spinner, Title } from "@patternfly/react-core";
import {
  Background,
  Controls,
  MiniMap,
  ReactFlow,
  type Edge,
  type Node,
} from "@xyflow/react";
import type { GraphNode, RouteGraph } from "../types/routeGraph";
import { PRIMARY_ACCENT } from "../graph/constants";
import { flowNodeTypes } from "../graph/flowNodes";
import type { LoadingPhase } from "./RepoFormCard";

export type RouteGraphPanelProps = {
  graph: RouteGraph | null;
  nodes: Node[];
  edges: Edge[];
  loadingPhase: LoadingPhase;
  /** Shown on the graph overlay while `loadingPhase === "graph"` */
  graphLoadingMessage: string | null;
  onNodeClick: (graphNode: GraphNode) => void;
};

export function RouteGraphPanel({
  graph,
  nodes,
  edges,
  loadingPhase,
  graphLoadingMessage,
  onNodeClick,
}: RouteGraphPanelProps) {
  return (
    <div className="art-graph-host" style={{ border: "1px solid #d2d2d2", borderRadius: 4 }}>
      {graph ? (
        <ReactFlow
          nodes={nodes}
          edges={edges}
          nodeTypes={flowNodeTypes}
          fitView
          fitViewOptions={{ padding: 0.12, minZoom: 0.04, maxZoom: 1.25 }}
          minZoom={0.02}
          maxZoom={1.5}
          defaultEdgeOptions={{ type: "straight", style: { stroke: PRIMARY_ACCENT, strokeWidth: 2 } }}
          onNodeClick={(_, n) => {
            const gn = graph.nodes.find((x) => x.id === n.id);
            if (gn) onNodeClick(gn);
          }}
        >
          <MiniMap
            pannable
            zoomable
            style={{ backgroundColor: "#dedede" }}
            nodeColor={(node) =>
              String((node.data as { minimapFill?: string } | undefined)?.minimapFill ?? "#e0e0e0")
            }
            nodeStrokeColor={(node) =>
              String((node.data as { outlineColor?: string } | undefined)?.outlineColor ?? "#707070")
            }
            nodeStrokeWidth={2}
            maskColor="rgba(120, 120, 120, 0.28)"
          />
          <Controls />
          <Background />
        </ReactFlow>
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

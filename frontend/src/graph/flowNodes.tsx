import { Button } from "@patternfly/react-core";
import { Handle, Position, type NodeProps } from "@xyflow/react";

const handleCenter = { top: "50%" } as const;

export function ForkNode({ data }: NodeProps) {
  const active = (data.activeBranch as string) || "on_true";
  const onPick = data.onPick as (k: string) => void;
  const outline = String(data.outlineColor ?? "#b98412");
  return (
    <div
      className="art-fork-node"
      style={{
        position: "relative",
        width: "100%",
        height: "100%",
        minWidth: 220,
        padding: 10,
        borderRadius: 4,
        border: `2px solid ${outline}`,
        background: "#fff",
        boxSizing: "border-box",
      }}
    >
      <Handle type="target" position={Position.Left} style={handleCenter} />
      <div
        style={{
          marginBottom: 10,
          padding: "8px 10px",
          borderRadius: 4,
          border: "1px solid #4d4d4d",
          background: "#f2f2f2",
          fontSize: 12,
          color: "#1f1f1f",
          lineHeight: 1.35,
          wordBreak: "break-word",
        }}
      >
        <span style={{ display: "block", fontSize: 10, fontWeight: 600, color: "#4d4d4d", marginBottom: 4 }}>
          when
        </span>
        {String(data.whenExpr || "—")}
      </div>
      <div style={{ display: "flex", gap: 8, justifyContent: "stretch" }}>
        <Button
          size="sm"
          variant={active === "on_true" ? "primary" : "secondary"}
          onClick={() => onPick("on_true")}
          style={{ flex: 1 }}
        >
          True
        </Button>
        <Button
          size="sm"
          variant={active === "on_false" ? "primary" : "secondary"}
          onClick={() => onPick("on_false")}
          style={{ flex: 1 }}
        >
          False
        </Button>
      </div>
      <Handle type="source" position={Position.Right} id="on_true" style={handleCenter} />
      <Handle type="source" position={Position.Right} id="on_false" style={handleCenter} />
    </div>
  );
}

export function ArtDefault({ data }: NodeProps) {
  const outline = String(data.outlineColor ?? "#707070");
  return (
    <div
      style={{
        position: "relative",
        width: "100%",
        height: "100%",
        display: "flex",
        alignItems: "center",
        padding: 10,
        borderRadius: 4,
        border: `2px solid ${outline}`,
        minWidth: 140,
        background: "#fff",
        boxSizing: "border-box",
      }}
    >
      <Handle type="target" position={Position.Left} style={handleCenter} />
      <div style={{ flex: 1, minWidth: 0 }}>
        <small style={{ display: "block", lineHeight: 1.3 }}>{String(data.label)}</small>
        {data.subtitle ? (
          <small
            style={{
              display: "block",
              marginTop: 4,
              fontSize: 10,
              lineHeight: 1.25,
              color: "#4d4d4d",
              wordBreak: "break-word",
            }}
          >
            {String(data.subtitle)}
          </small>
        ) : null}
      </div>
      <Handle type="source" position={Position.Right} style={handleCenter} />
    </div>
  );
}

export const flowNodeTypes = { fork: ForkNode, art: ArtDefault };

import { Button } from "@patternfly/react-core";
import { Handle, Position, useReactFlow, type NodeProps } from "@xyflow/react";
import type { ScopeFrameKind } from "./groupChrome";
import { scopeFrameClass, scopeFrameLabelColor } from "./groupChrome";
import { viewportForPlayTop } from "./focusPlayViewport";
import { scopeGroupFrameId } from "./scopeGroups";

const handleCenter = { left: "50%", transform: "translateX(-50%)" } as const;
const handleSide = { top: "50%" } as const;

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
      <Handle type="target" position={Position.Top} style={handleCenter} />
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
      <Handle type="source" position={Position.Bottom} id="on_true" style={handleCenter} />
      <Handle type="source" position={Position.Right} id="on_false" style={handleSide} />
    </div>
  );
}

export function ArtDefault({ data }: NodeProps) {
  const outline = String(data.outlineColor ?? "#707070");
  const inactive = Boolean(data.inactive);
  return (
    <div
      className={inactive ? "art-art-node--inactive" : undefined}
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
      <Handle type="target" position={Position.Top} style={handleCenter} />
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
      <Handle type="source" position={Position.Bottom} style={handleCenter} />
    </div>
  );
}

export function ConditionalTaskNode({ data }: NodeProps) {
  const active = (data.activeBranch as string) || "on_true";
  const skipped = active === "on_false" || Boolean(data.inactive);
  const onPick = data.onPick as (k: string) => void;
  const outline = String(data.outlineColor ?? "#707070");
  return (
    <div
      className={`art-conditional-task-node${skipped ? " art-conditional-task-node--skipped" : ""}`}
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
      <Handle type="target" position={Position.Top} style={handleCenter} />
      {skipped ? (
        <span className="art-conditional-task-node__badge">Skipped</span>
      ) : null}
      <div style={{ marginBottom: 8 }}>
        <small
          className="art-conditional-task-node__title"
          style={{ display: "block", lineHeight: 1.3, fontWeight: 600 }}
        >
          {String(data.label)}
        </small>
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
      <div className="art-conditional-task-node__when">
        <span className="art-conditional-task-node__when-label">when</span>
        {String(data.whenExpr || "—")}
      </div>
      <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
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
      <Handle type="source" position={Position.Bottom} style={handleCenter} />
    </div>
  );
}

function PlayScopeFooter({
  nextPlayId,
  isLastPlay,
}: {
  nextPlayId: string | null;
  isLastPlay: boolean;
}) {
  const { setViewport, getNode } = useReactFlow();

  if (isLastPlay || !nextPlayId) return null;

  return (
    <div className="art-scope-group-node__footer">
      <Button
        size="sm"
        variant="secondary"
        onClick={() => {
          const nextFrame = getNode(scopeGroupFrameId(nextPlayId));
          if (!nextFrame) return;
          void setViewport(viewportForPlayTop(nextFrame), { duration: 200 });
        }}
      >
        Next play ↓
      </Button>
    </div>
  );
}

export function ScopeGroupNode({ data }: NodeProps) {
  const frameKind = (data.frameKind as ScopeFrameKind | undefined) ?? "block";
  const includeDepth = data.includeDepth as number | undefined;
  const labelColor = scopeFrameLabelColor(frameKind);
  const isPlay = frameKind === "play";
  const inactive = Boolean(data.inactive);

  return (
    <div
      className={`${scopeFrameClass(frameKind, includeDepth)}${inactive ? " art-scope-group-node--inactive" : ""}${isPlay ? " art-scope-group-node--play-host" : ""}`}
      aria-hidden
    >
      <span className="art-scope-group-node__label" style={{ color: labelColor }}>
        {String(data.label ?? "")}
      </span>
      {isPlay ? (
        <PlayScopeFooter
          nextPlayId={(data.nextPlayId as string | null) ?? null}
          isLastPlay={Boolean(data.isLastPlay)}
        />
      ) : null}
    </div>
  );
}

export const flowNodeTypes = {
  fork: ForkNode,
  art: ArtDefault,
  conditionalTask: ConditionalTaskNode,
  scopeGroup: ScopeGroupNode,
};

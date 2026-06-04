import {
  Alert,
  AlertActionCloseButton,
  AlertGroup,
  AlertVariant,
  Page,
  PageSection,
} from "@patternfly/react-core";
import type { Edge, Node } from "@xyflow/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { playbookDisplayLabel, repoDisplayLabel } from "./lib/displayNames";
import {
  deleteRouteSnapshot,
  listSavedRouteSnapshots,
  loadPersistedRepo,
  loadGraphLayoutDensity,
  persistRepo,
  persistGraphLayoutDensity,
  clearPersistedRepo,
  saveRouteSnapshot,
} from "./lib/browserPersistence";
import { analyzeRepository, fetchRouteGraph, simulateRouteGraph } from "./api/sessionApi";
import { Masthead } from "./components/Masthead";
import { NodeDetailDrawer } from "./components/NodeDetailDrawer";
import { RepoFormCard } from "./components/RepoFormCard";
import { RouteGraphPanel } from "./components/RouteGraphPanel";
import { SavedSessionsCard } from "./components/SavedSessionsCard";
import { SimulationCard } from "./components/SimulationCard";
import { branchChoicesFromForkHints } from "./graph/activePath";
import type { PathViewMode } from "./graph/activePath";
import { buildFlowElements } from "./graph/flowElements";
import type { GraphLayoutDensity } from "./graph/layoutSpacing";
import type { BranchChoice, ForkEval, GraphNode, PlaybookInfo, RouteGraph } from "./types/routeGraph";

const TOAST_AUTO_DISMISS_MS = 3000;

type ToastAlert = { id: string; title: string; variant: AlertVariant };

function readInitialRepoFields() {
  const p = loadPersistedRepo();
  if (!p) return { gitUrl: "", gitRef: "main", username: "" };
  return { gitUrl: p.gitUrl, gitRef: p.gitRef || "main", username: p.username };
}

export function InnerApp() {
  const initialRepo = readInitialRepoFields();
  const [gitUrl, setGitUrl] = useState(initialRepo.gitUrl);
  const [gitRef, setGitRef] = useState(initialRepo.gitRef);
  const [username, setUsername] = useState(initialRepo.username);
  const [password, setPassword] = useState("");
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [playbooks, setPlaybooks] = useState<PlaybookInfo[]>([]);
  const [playbook, setPlaybook] = useState("");
  const [graph, setGraph] = useState<RouteGraph | null>(null);
  const [alerts, setAlerts] = useState<ToastAlert[]>([]);
  const alertDismissTimers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const nextAlertId = useRef(0);
  const [loadingPhase, setLoadingPhase] = useState<null | "analyze" | "graph" | "simulate">(null);
  const loading = loadingPhase !== null;
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [selected, setSelected] = useState<GraphNode | null>(null);
  const [branchChoices, setBranchChoices] = useState<Record<string, BranchChoice>>({});
  const [pathViewMode, setPathViewMode] = useState<PathViewMode>("all");
  const [showGroupFrames, setShowGroupFrames] = useState(true);
  const [layoutDensity, setLayoutDensity] = useState<GraphLayoutDensity>(() => loadGraphLayoutDensity());
  const [envJson, setEnvJson] = useState("{}");
  const [extraJson, setExtraJson] = useState("{}");
  const [forkHints, setForkHints] = useState<ForkEval[] | null>(null);
  const [savedSessions, setSavedSessions] = useState(() => listSavedRouteSnapshots());
  const [selectedSnapshotId, setSelectedSnapshotId] = useState("");
  const [saveName, setSaveName] = useState("");

  useEffect(() => {
    const url = gitUrl.trim();
    if (!url) {
      clearPersistedRepo();
      return;
    }
    persistRepo({
      gitUrl: url,
      gitRef: gitRef.trim() || "main",
      username: username.trim(),
    });
  }, [gitUrl, gitRef, username]);

  const dismissAlert = useCallback((id: string) => {
    const t = alertDismissTimers.current.get(id);
    if (t !== undefined) {
      clearTimeout(t);
      alertDismissTimers.current.delete(id);
    }
    setAlerts((a) => a.filter((x) => x.id !== id));
  }, []);

  const pushAlert = useCallback(
    (title: string, variant: AlertVariant = AlertVariant.danger) => {
      const id = `toast-${nextAlertId.current++}`;
      setAlerts((a) => [...a, { id, title, variant }]);
      const t = window.setTimeout(() => dismissAlert(id), TOAST_AUTO_DISMISS_MS);
      alertDismissTimers.current.set(id, t);
    },
    [dismissAlert],
  );

  useEffect(() => {
    const timers = alertDismissTimers.current;
    return () => {
      for (const handle of timers.values()) clearTimeout(handle);
      timers.clear();
    };
  }, []);

  const setBranchChoice = useCallback((id: string, k: BranchChoice) => {
    setBranchChoices((prev) => ({ ...prev, [id]: k }));
  }, []);

  const onLayoutDensityChange = useCallback((compact: boolean) => {
    const next: GraphLayoutDensity = compact ? "compact" : "comfortable";
    setLayoutDensity(next);
    persistGraphLayoutDensity(next);
  }, []);

  const { nodes, edges } = useMemo(() => {
    if (!graph) return { nodes: [] as Node[], edges: [] as Edge[] };
    return buildFlowElements(graph, {
      pathViewMode,
      branchChoices,
      setBranchChoice,
      showGroupFrames,
      layoutDensity,
    });
  }, [graph, pathViewMode, branchChoices, setBranchChoice, showGroupFrames, layoutDensity]);

  const formLoadingMessage = useMemo(() => {
    switch (loadingPhase) {
      case "analyze":
        return `Analyzing ${repoDisplayLabel(gitUrl)}…`;
      case "graph":
        return `Loading route graph for ${playbookDisplayLabel(playbook)}…`;
      case "simulate":
        return `Evaluating fork expressions for ${playbookDisplayLabel(playbook)}…`;
      default:
        return null;
    }
  }, [loadingPhase, gitUrl, playbook]);

  const graphLoadingMessage = loadingPhase === "graph" ? formLoadingMessage : null;

  const analyze = async () => {
    setLoadingPhase("analyze");
    setForkHints(null);
    try {
      const data = await analyzeRepository({
        git_url: gitUrl,
        ref: gitRef || undefined,
        username: username || undefined,
        password: password || undefined,
      });
      setSessionId(data.session_id);
      setPlaybooks(data.playbooks);
      setPlaybook(data.playbooks[0]?.path || "");
      setGraph(null);
      pushAlert("Repository analyzed — choose a playbook and load the route graph.", AlertVariant.success);
    } catch (e) {
      pushAlert(String(e));
    } finally {
      setLoadingPhase(null);
    }
  };

  const loadGraph = async () => {
    if (!sessionId || !playbook) return;
    setLoadingPhase("graph");
    setForkHints(null);
    try {
      const g = await fetchRouteGraph(sessionId, playbook);
      setGraph(g);
      setBranchChoices({});
      setPathViewMode("all");
    } catch (e) {
      pushAlert(String(e));
    } finally {
      setLoadingPhase(null);
    }
  };

  const runSimulate = async () => {
    if (!sessionId || !playbook) return;
    setLoadingPhase("simulate");
    try {
      let env: Record<string, string> = {};
      let extra: Record<string, unknown> = {};
      try {
        env = JSON.parse(envJson || "{}") as Record<string, string>;
        extra = JSON.parse(extraJson || "{}") as Record<string, unknown>;
      } catch {
        throw new Error("Invalid JSON in environment or extra vars");
      }
      const data = await simulateRouteGraph(sessionId, playbook, env, extra);
      setForkHints(data.forks);
      setBranchChoices((prev) => branchChoicesFromForkHints(prev, data.forks));
      setPathViewMode("active");
    } catch (e) {
      pushAlert(String(e));
    } finally {
      setLoadingPhase(null);
    }
  };

  const onNodeClick = useCallback((gn: GraphNode) => {
    setSelected(gn);
    setDrawerOpen(true);
  }, []);

  const refreshSavedSessions = useCallback(() => {
    setSavedSessions(listSavedRouteSnapshots());
  }, []);

  const handleSaveCurrentSnapshot = useCallback(() => {
    const name = saveName.trim();
    if (!graph || !name) return;
    saveRouteSnapshot({
      name,
      gitUrl: gitUrl.trim(),
      gitRef: gitRef.trim() || "main",
      playbookPath: playbook,
      graph,
      branchChoices,
      pathViewMode,
      envJson,
      extraJson,
      forkHints,
    });
    setSaveName("");
    refreshSavedSessions();
    pushAlert(`Saved route tree “${name}” in this browser.`, AlertVariant.success);
  }, [
    saveName,
    graph,
    gitUrl,
    gitRef,
    playbook,
    branchChoices,
    pathViewMode,
    envJson,
    extraJson,
    forkHints,
    refreshSavedSessions,
    pushAlert,
  ]);

  const handleLoadSelectedSnapshot = useCallback(() => {
    const snap = savedSessions.find((s) => s.id === selectedSnapshotId);
    if (!snap) return;
    setGitUrl(snap.gitUrl);
    setGitRef(snap.gitRef || "main");
    setGraph(snap.graph);
    setPlaybook(snap.playbookPath);
    setBranchChoices({ ...snap.branchChoices });
    setPathViewMode(snap.pathViewMode ?? "all");
    setEnvJson(snap.envJson);
    setExtraJson(snap.extraJson);
    setForkHints(snap.forkHints);
    setSessionId(null);
    setPlaybooks([]);
    pushAlert(`Loaded saved tree “${snap.name}”. Analyze the repository again to start a new server session.`, AlertVariant.success);
  }, [savedSessions, selectedSnapshotId, pushAlert]);

  const handleDeleteSelectedSnapshot = useCallback(() => {
    if (!selectedSnapshotId) return;
    deleteRouteSnapshot(selectedSnapshotId);
    setSelectedSnapshotId("");
    refreshSavedSessions();
    pushAlert("Saved route tree removed.", AlertVariant.success);
  }, [selectedSnapshotId, refreshSavedSessions, pushAlert]);

  return (
    <Page sidebar={null} isContentFilled className="art-app-page">
      <PageSection style={{ background: "#151515", color: "#fff" }} stickyOnBreakpoint={{ default: "top" }}>
        <Masthead />
      </PageSection>

      <PageSection isWidthLimited={false}>
        <AlertGroup isToast isLiveRegion>
          {alerts.map((a) => (
            <Alert
              key={a.id}
              variant={a.variant}
              title={a.title}
              isLiveRegion
              actionClose={<AlertActionCloseButton onClose={() => dismissAlert(a.id)} />}
            />
          ))}
        </AlertGroup>

        <div className="art-config-grid">
          <RepoFormCard
            gitUrl={gitUrl}
            setGitUrl={setGitUrl}
            gitRef={gitRef}
            setGitRef={setGitRef}
            username={username}
            setUsername={setUsername}
            password={password}
            setPassword={setPassword}
            playbooks={playbooks}
            playbook={playbook}
            setPlaybook={setPlaybook}
            loading={loading}
            loadingPhase={loadingPhase}
            formLoadingMessage={formLoadingMessage}
            sessionId={sessionId}
            onAnalyze={analyze}
            onLoadGraph={loadGraph}
          />
          <SavedSessionsCard
            savedSessions={savedSessions}
            selectedSnapshotId={selectedSnapshotId}
            setSelectedSnapshotId={setSelectedSnapshotId}
            hasGraph={graph !== null}
            saveName={saveName}
            setSaveName={setSaveName}
            onSaveCurrent={handleSaveCurrentSnapshot}
            onLoadSelected={handleLoadSelectedSnapshot}
            onDeleteSelected={handleDeleteSelectedSnapshot}
          />
        </div>
      </PageSection>

      <PageSection isFilled isWidthLimited={false} className="art-app-section-grow">
        <div className="art-main-grid">
          <div className="art-graph-cell">
            <RouteGraphPanel
              graph={graph}
              playbookPath={graph?.playbook_path ?? null}
              nodes={nodes}
              edges={edges}
              loadingPhase={loadingPhase}
              graphLoadingMessage={graphLoadingMessage}
              showGroupFrames={showGroupFrames}
              onShowGroupFramesChange={setShowGroupFrames}
              layoutDensity={layoutDensity}
              onLayoutDensityChange={onLayoutDensityChange}
              onNodeClick={onNodeClick}
            />
          </div>
          <div className="art-simulation-cell">
            <SimulationCard
              envJson={envJson}
              setEnvJson={setEnvJson}
              extraJson={extraJson}
              setExtraJson={setExtraJson}
              loading={loading}
              sessionId={sessionId}
              playbook={playbook}
              forkHints={forkHints}
              graph={graph}
              pathViewMode={pathViewMode}
              setPathViewMode={setPathViewMode}
              onEvaluateForks={runSimulate}
            />
          </div>
        </div>
      </PageSection>

      <NodeDetailDrawer isExpanded={drawerOpen} selected={selected} onClose={() => setDrawerOpen(false)} />
    </Page>
  );
}

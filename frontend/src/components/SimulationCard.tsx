import { Alert, Button, Card, CardBody, FormGroup, TextArea, Title } from "@patternfly/react-core";
import type { ForkEval, RouteGraph } from "../types/routeGraph";

export type SimulationCardProps = {
  envJson: string;
  setEnvJson: (v: string) => void;
  extraJson: string;
  setExtraJson: (v: string) => void;
  loading: boolean;
  sessionId: string | null;
  playbook: string;
  forkHints: ForkEval[] | null;
  graph: RouteGraph | null;
  onEvaluateForks: () => void;
};

export function SimulationCard({
  envJson,
  setEnvJson,
  extraJson,
  setExtraJson,
  loading,
  sessionId,
  playbook,
  forkHints,
  graph,
  onEvaluateForks,
}: SimulationCardProps) {
  return (
    <Card className="art-simulation-card">
      <CardBody>
        <Title headingLevel="h4" size="md">
          Likely path (simulation)
        </Title>
        <p style={{ marginBottom: 8, fontSize: 12 }}>
          Provide JSON for process environment and extra vars to evaluate simple <code>when</code> expressions.
        </p>
        <FormGroup label="env (JSON object of strings)" fieldId="env-json">
          <TextArea id="env-json" value={envJson} onChange={(_e, v) => setEnvJson(v)} rows={4} />
        </FormGroup>
        <FormGroup label="extra_vars (JSON)" fieldId="extra-json">
          <TextArea id="extra-json" value={extraJson} onChange={(_e, v) => setExtraJson(v)} rows={4} />
        </FormGroup>
        <Button
          className="art-simulation-evaluate"
          variant="secondary"
          onClick={onEvaluateForks}
          isDisabled={loading || !sessionId || !playbook}
        >
          Evaluate forks
        </Button>
        {forkHints && (
          <ul style={{ marginTop: 12, paddingLeft: 16, fontSize: 12 }}>
            {forkHints.map((f) => (
              <li key={f.fork_node_id}>
                <strong>{f.fork_node_id}</strong>:{" "}
                {f.result === null ? `unknown (${f.reason || ""})` : String(f.result)}
              </li>
            ))}
          </ul>
        )}
        {graph?.warnings?.length ? (
          <Alert variant="warning" isInline title="Warnings" style={{ marginTop: 12 }}>
            <ul>
              {graph.warnings.map((w, i) => (
                <li key={i}>{w}</li>
              ))}
            </ul>
          </Alert>
        ) : null}
        {graph?.collections?.length ? (
          <div className="art-simulation-collections">
            <Title headingLevel="h5" size="md">
              Collections
            </Title>
            <ul>
              {graph.collections.map((c) => (
                <li key={c.fqcn_prefix}>
                  {c.fqcn_prefix} — {c.source}
                  {c.warning ? ` (${c.warning})` : ""}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </CardBody>
    </Card>
  );
}

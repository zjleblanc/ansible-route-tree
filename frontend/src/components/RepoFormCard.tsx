import {
  Button,
  Card,
  CardBody,
  CardTitle,
  Form,
  FormGroup,
  FormSelect,
  FormSelectOption,
  Spinner,
  TextInput,
  Toolbar,
  ToolbarContent,
  ToolbarItem,
} from "@patternfly/react-core";
import type { PlaybookInfo } from "../types/routeGraph";

export type LoadingPhase = null | "analyze" | "graph" | "simulate";

export type RepoFormCardProps = {
  gitUrl: string;
  setGitUrl: (v: string) => void;
  gitRef: string;
  setGitRef: (v: string) => void;
  username: string;
  setUsername: (v: string) => void;
  password: string;
  setPassword: (v: string) => void;
  playbooks: PlaybookInfo[];
  playbook: string;
  setPlaybook: (v: string) => void;
  loading: boolean;
  /** Shown under the toolbar while analyze, graph load, or simulate is in progress */
  formLoadingMessage: string | null;
  sessionId: string | null;
  onAnalyze: () => void;
  onLoadGraph: () => void;
};

export function RepoFormCard({
  gitUrl,
  setGitUrl,
  gitRef,
  setGitRef,
  username,
  setUsername,
  password,
  setPassword,
  playbooks,
  playbook,
  setPlaybook,
  loading,
  formLoadingMessage,
  sessionId,
  onAnalyze,
  onLoadGraph,
}: RepoFormCardProps) {
  return (
    <Card>
      <CardTitle>Connect to repository</CardTitle>
      <CardBody>
        <Form>
          <FormGroup label="Git URL" fieldId="git-url" isRequired>
            <TextInput
              id="git-url"
              value={gitUrl}
              onChange={(_e, v) => setGitUrl(v)}
              placeholder="https://github.com/org/ansible-repo.git"
            />
          </FormGroup>
          <FormGroup label="Ref (branch / tag)" fieldId="ref">
            <TextInput id="ref" value={gitRef} onChange={(_e, v) => setGitRef(v)} />
          </FormGroup>
          <FormGroup label="Username (optional)" fieldId="user">
            <TextInput id="user" value={username} onChange={(_e, v) => setUsername(v)} />
          </FormGroup>
          <FormGroup label="Password / token (optional)" fieldId="pass">
            <TextInput id="pass" type="password" value={password} onChange={(_e, v) => setPassword(v)} />
          </FormGroup>
          <Toolbar>
            <ToolbarContent>
              <ToolbarItem>
                <Button variant="primary" onClick={onAnalyze} isDisabled={loading || !gitUrl}>
                  Analyze repository
                </Button>
              </ToolbarItem>
              <ToolbarItem>
                {playbooks.length > 0 ? (
                  <FormSelect
                    id="playbook-select"
                    className="art-playbook-select"
                    value={playbook}
                    onChange={(_e, value) => setPlaybook(value)}
                    aria-label="Playbook path"
                  >
                    {playbooks.map((p) => (
                      <FormSelectOption key={p.path} value={p.path} label={p.path} />
                    ))}
                  </FormSelect>
                ) : (
                  <TextInput
                    type="text"
                    value={playbook}
                    onChange={(_e, v) => setPlaybook(v)}
                    placeholder="playbook path"
                    aria-label="Playbook path"
                  />
                )}
              </ToolbarItem>
              <ToolbarItem>
                <Button onClick={onLoadGraph} isDisabled={loading || !sessionId || !playbook}>
                  Load route graph
                </Button>
              </ToolbarItem>
            </ToolbarContent>
          </Toolbar>
          {formLoadingMessage && (
            <div className="art-form-loading" role="status" aria-live="polite">
              <Spinner size="md" aria-label={formLoadingMessage} />
              <span>{formLoadingMessage}</span>
            </div>
          )}
          {playbooks.length > 0 && (
            <p style={{ marginTop: 8, fontSize: 12 }}>
              {playbooks.length} playbook{playbooks.length === 1 ? "" : "s"} discovered — choose one above.
            </p>
          )}
        </Form>
      </CardBody>
    </Card>
  );
}

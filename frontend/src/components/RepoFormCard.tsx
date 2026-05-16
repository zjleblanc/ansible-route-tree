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
import { ProcessAutomationIcon, RouteIcon } from "@patternfly/react-icons";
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
  loadingPhase: LoadingPhase;
  /** Analyze progress message (shown between action buttons and playbook select) */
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
  loadingPhase,
  formLoadingMessage,
  sessionId,
  onAnalyze,
  onLoadGraph,
}: RepoFormCardProps) {
  const hasAnalyzed = sessionId !== null;
  const showAnalyzeProgress = loadingPhase === "analyze" && formLoadingMessage !== null;
  const showPlaybooksHint = hasAnalyzed && playbooks.length > 0;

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
          <div className="art-repo-actions">
            <Toolbar>
              <ToolbarContent>
                <ToolbarItem>
                  <Button
                    variant="primary"
                    icon={<ProcessAutomationIcon />}
                    onClick={onAnalyze}
                    isDisabled={loading || !gitUrl}
                  >
                    Analyze
                  </Button>
                </ToolbarItem>
                {hasAnalyzed && (
                  <ToolbarItem>
                    <Button icon={<RouteIcon />} onClick={onLoadGraph} isDisabled={loading || !playbook}>
                      Graph
                    </Button>
                  </ToolbarItem>
                )}
              </ToolbarContent>
            </Toolbar>
            {(showAnalyzeProgress || showPlaybooksHint) && (
              <div className="art-repo-actions-notes">
                {showAnalyzeProgress && (
                  <div className="art-form-loading" role="status" aria-live="polite">
                    <Spinner size="md" aria-label={formLoadingMessage} />
                    <span>{formLoadingMessage}</span>
                  </div>
                )}
                {showPlaybooksHint && (
                  <p className="art-repo-hint">
                    {playbooks.length} playbook{playbooks.length === 1 ? "" : "s"} discovered — choose one below.
                  </p>
                )}
              </div>
            )}
            {hasAnalyzed && (
              <Toolbar>
                <ToolbarContent>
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
                </ToolbarContent>
              </Toolbar>
            )}
          </div>
        </Form>
      </CardBody>
    </Card>
  );
}

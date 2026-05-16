import {
  Button,
  Card,
  CardBody,
  CardTitle,
  FormGroup,
  FormSelect,
  FormSelectOption,
  TextInput,
  Toolbar,
  ToolbarContent,
  ToolbarItem,
} from "@patternfly/react-core";
import { UploadIcon, SaveIcon, TrashIcon } from "@patternfly/react-icons";
import type { SavedRouteSnapshot } from "../lib/browserPersistence";

export type SavedSessionsCardProps = {
  savedSessions: SavedRouteSnapshot[];
  selectedSnapshotId: string;
  setSelectedSnapshotId: (id: string) => void;
  hasGraph: boolean;
  saveName: string;
  setSaveName: (v: string) => void;
  onSaveCurrent: () => void;
  onLoadSelected: () => void;
  onDeleteSelected: () => void;
};

export function SavedSessionsCard({
  savedSessions,
  selectedSnapshotId,
  setSelectedSnapshotId,
  hasGraph,
  saveName,
  setSaveName,
  onSaveCurrent,
  onLoadSelected,
  onDeleteSelected,
}: SavedSessionsCardProps) {
  const hasSaved = savedSessions.length > 0;
  if (!hasSaved && !hasGraph) return null;

  return (
    <Card>
      <CardTitle>Saved route trees</CardTitle>
      <CardBody>
        {hasSaved && (
          <>
            <p style={{ marginBottom: 12, fontSize: 12 }}>
              Load a previously saved tree from this browser. Re-run <strong>Analyze</strong> before using
              server features that require a live session.
            </p>
            <FormGroup label="Saved session" fieldId="saved-session-select">
              <Toolbar>
                <ToolbarContent>
                  <ToolbarItem>
                    <FormSelect
                      id="saved-session-select"
                      value={selectedSnapshotId}
                      onChange={(_e, v) => setSelectedSnapshotId(v)}
                      aria-label="Saved route tree"
                    >
                      <FormSelectOption value="" label="Choose a saved tree…" />
                      {savedSessions.map((s) => (
                        <FormSelectOption
                          key={s.id}
                          value={s.id}
                          label={`${s.name} (${new Date(s.savedAt).toLocaleString()})`}
                        />
                      ))}
                    </FormSelect>
                  </ToolbarItem>
                  <ToolbarItem>
                    <Button
                      variant="primary"
                      icon={<UploadIcon />}
                      aria-label="Load"
                      onClick={onLoadSelected}
                      isDisabled={!selectedSnapshotId}
                    />
                  </ToolbarItem>
                  <ToolbarItem>
                    <Button
                      variant="danger"
                      icon={<TrashIcon />}
                      aria-label="Delete"
                      onClick={onDeleteSelected}
                      isDisabled={!selectedSnapshotId}
                    />
                  </ToolbarItem>
                </ToolbarContent>
              </Toolbar>
            </FormGroup>
          </>
        )}
        {hasGraph && (
          <FormGroup label="Name for saved copy" fieldId="save-session-name" style={{ marginTop: hasSaved ? 16 : 0 }}>
            <Toolbar>
              <ToolbarContent>
                <ToolbarItem>
                  <TextInput
                    id="save-session-name"
                    value={saveName}
                    onChange={(_e, v) => setSaveName(v)}
                    placeholder="e.g. release-2026 routing"
                    aria-label="Name for saved route tree"
                  />
                </ToolbarItem>
                <ToolbarItem>
                  <Button icon={<SaveIcon />} aria-label="Save" onClick={onSaveCurrent} isDisabled={!saveName.trim()} />
                </ToolbarItem>
              </ToolbarContent>
            </Toolbar>
          </FormGroup>
        )}
      </CardBody>
    </Card>
  );
}

import {
  Drawer,
  DrawerActions,
  DrawerCloseButton,
  DrawerContent,
  DrawerContentBody,
  DrawerHead,
  DrawerPanelBody,
  DrawerPanelContent,
} from "@patternfly/react-core";
import type { GraphNode } from "../types/routeGraph";

export type NodeDetailDrawerProps = {
  isExpanded: boolean;
  selected: GraphNode | null;
  onClose: () => void;
};

export function NodeDetailDrawer({ isExpanded, selected, onClose }: NodeDetailDrawerProps) {
  return (
    <Drawer isExpanded={isExpanded} position="end">
      <DrawerContent
        panelContent={
          <DrawerPanelContent>
            <DrawerHead>
              <span tabIndex={0} id="drawer-title">
                {selected?.label}
              </span>
              <DrawerActions>
                <DrawerCloseButton onClick={onClose} />
              </DrawerActions>
            </DrawerHead>
            <DrawerPanelBody>
              <DrawerContentBody>
                {selected && (
                  <>
                    <p style={{ fontSize: 12 }}>
                      <small>Kind: {selected.kind}</small>
                    </p>
                    {selected.metadata && Object.keys(selected.metadata).length > 0 && (
                      <pre
                        style={{
                          marginTop: 8,
                          fontSize: 11,
                          overflow: "auto",
                          background: "#f5f5f5",
                          padding: 8,
                        }}
                      >
                        {JSON.stringify(selected.metadata, null, 2)}
                      </pre>
                    )}
                    <p style={{ fontSize: 11, marginTop: 12, marginBottom: 4 }}>
                      <small>Data</small>
                    </p>
                    <pre
                      style={{
                        marginTop: 12,
                        fontSize: 11,
                        overflow: "auto",
                        maxHeight: 400,
                        background: "#f5f5f5",
                        padding: 8,
                      }}
                    >
                      {JSON.stringify(selected.data, null, 2)}
                    </pre>
                  </>
                )}
              </DrawerContentBody>
            </DrawerPanelBody>
          </DrawerPanelContent>
        }
      >
        <DrawerContentBody />
      </DrawerContent>
    </Drawer>
  );
}

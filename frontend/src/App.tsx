import { ReactFlowProvider } from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { InnerApp } from "./InnerApp";

export function App() {
  return (
    <ReactFlowProvider>
      <InnerApp />
    </ReactFlowProvider>
  );
}

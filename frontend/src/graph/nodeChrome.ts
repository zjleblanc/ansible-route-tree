/**
 * Node chrome from Red Hat brand palette (core, secondary, information).
 * @see https://www.redhat.com/en/about/brand/standards/color
 */
export function nodeChromeForKind(kind: string): { outline: string; minimap: string } {
  const t: Record<string, { outline: string; minimap: string }> = {
    Playbook: { outline: "#ee0000", minimap: "#fbc5c5" },
    Play: { outline: "#5e40be", minimap: "#d0c5f4" },
    Task: { outline: "#0066cc", minimap: "#e0f0ff" },
    Fork: { outline: "#b98412", minimap: "#fff4cc" },
    Block: { outline: "#37a3a3", minimap: "#daf2f2" },
    Rescue: { outline: "#f0561d", minimap: "#ffe3d9" },
    Always: { outline: "#f5921b", minimap: "#ffe8cc" },
    Role: { outline: "#63993d", minimap: "#e9f7df" },
    Include: { outline: "#4394e5", minimap: "#b9dafc" },
    ImportPlaybook: { outline: "#876fd4", minimap: "#ece6ff" },
    TasksFile: { outline: "#147878", minimap: "#b9e5e5" },
    Unknown: { outline: "#707070", minimap: "#e0e0e0" },
  };
  return t[kind] ?? t.Unknown!;
}

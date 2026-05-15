import { Title, Toolbar, ToolbarContent, ToolbarItem } from "@patternfly/react-core";
import logoImage from "../assets/ansible_route_tree_helmet.png";

export function Masthead() {
  return (
    <Toolbar id="masthead-toolbar" ouiaId="masthead-toolbar" className="art-masthead-toolbar">
      <ToolbarContent>
        <ToolbarItem>
          <div className="art-masthead">
            <img src={logoImage} alt="" className="art-masthead-logo" />
            <Title headingLevel="h1" className="art-masthead-title">
              Ansible Route Tree
            </Title>
          </div>
        </ToolbarItem>
      </ToolbarContent>
    </Toolbar>
  );
}

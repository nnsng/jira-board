export interface ProjectConfig {
  projectKey: string;
  label?: string;
}

export type DeploymentType = "cloud" | "datacenter";

export type ThemeMode = "light" | "dark" | "system";

export interface AppConfig {
  jiraDomain: string;
  deploymentType?: DeploymentType;
  email: string;
  projects: ProjectConfig[];
  activeProjectKey: string;
  theme: ThemeMode;
  proxyUrl?: string;
}

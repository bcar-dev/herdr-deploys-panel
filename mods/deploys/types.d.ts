/**
 * Herdr's view context. The types here are global, so any file can name them in its JSDoc comments. Herdr's own types
 * are named here instead of imported by the files, since Herdr reads an import of "gpui-kit" as a real one even in a
 * comment
 */
type Context = import("gpui-kit").Context;
type NativeElement = import("gpui-kit").NativeElement;
/** A color as Herdr's style methods take it, as "#rrggbb" or "#rrggbbaa" */
type Color = import("gpui-kit").Color;
/** The result of a command run through Herdr */
type ExecResult = import("herdr").ExecResult;
/** The theme's colors the mod draws with, by name, so a misspelled one fails the type check */
type Theme = Record<
  | "accent" | "background" | "border" | "chrome" | "dim" | "foreground" | "hover" | "muted" | "popover" | "raised"
  | "selected",
  Color
>;
type LayoutNode = { id?: string; hidden?: boolean; active?: string; children?: LayoutNode[];
  content?: { mod?: string; props?: Record<string, unknown> } };
/** A frozen map read by any key, such as a value GitHub or GitLab answers */
type Lookup<T> = Readonly<Record<string, T>>;
/** A fixed color, with one variant for dark themes and one for light themes */
type ThemedColor = { dark: Color; light: Color };
type DeployEnvironment = { branch: string; name: string; from?: string };
type GitlabSettings = { host: string; groups: string[] };
type DeploySettings = { windowMinutes: number; environments: DeployEnvironment[]; owners: string[]; site: string;
  services: Record<string, string>; gitlab: GitlabSettings | null; agent: string | string[]; repos: string[];
  pipelinePrompt: string };
/** A failed pipeline's jobs and the pipelines they ran in, each by its page */
type FailedJobs = { jobs: string[]; pipelines: string[] };
/**
 * A merge handed to the button, which starts its agent, or plays its deploy job when `action` is Ask.DEPLOY. A popup's
 * tasks end as it closes
 */
type FixRequest = { at: number; deploy: Deploy; action?: string };
type DeployCheck = { name: string; run: string; url: string | null; detailsUrl: string | null; startedAt: string | null;
  workflow: number | string | null; runId: number | string | null };
/** The GitLab job that deploys a merge to its environment: its global id, its run, and whether it waits to be played */
type DeployJob = { id: string; run: string; playable: boolean };
type Deploy = { url: string; number: number; title: string; repo: string; owner: string; nameWithOwner: string;
  base: string; head: string; mergedAt: string; author: string | null; assignees: string[]; environment: string;
  release: boolean; checks: DeployCheck[]; site?: string; sha?: string | null; mine?: boolean;
  job?: DeployJob | null };
type DeployData = { fetchedAt: number; login: string | null; deploys: Deploy[]; error: string | null };
/** What one site answered: its merges, your login on it, and its error when the read failed */
type SiteRead = { deploys: Deploy[]; login: string | null; error: string | null; missing: boolean };
/** The post-merge pipeline in one state, with the time left while it runs and the page of the run to show */
type PipelineState = { run: string; url: string | null; left: number | null; names: string[] };
/** An environment's deploys, for its section of the list. `final` is for production, the end of the line */
type DeployGroup = { name: string; final: boolean; deploys: Deploy[] };
/** A length learned for a workflow, in ms, and when it was learned */
type Learned = { ms: number; at: number };

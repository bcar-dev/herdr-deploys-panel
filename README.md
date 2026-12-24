# Deploys for Herdr

A side panel for what you shipped in the last hour, from GitHub and GitLab. It lists three kinds of merge:

- the pull and merge requests **assigned to you** that merged into `dev`, which deploys to staging
- the ones assigned to you that merged straight into `main`, which deploys to production: a hotfix, or a repository
  with no `dev` branch
- the releases from `dev` into `main`, which deploy to production too, when you are assigned to one or it carries a
  commit of yours

A rocket in the top bar opens and closes the panel, and brightens while the panel shows. The rocket has a red and
yellow flame, and its body takes the theme's text color, white on a dark theme. While something deploys, its flame
pulses and a halo glows around it, from white to yellow, orange and red. A deploy is under way while its pipeline runs,
or is about to. The lime number beside the rocket counts the deploys in the window. A click on a row opens the
service's **live** logs in Datadog for that environment. The panel is one of the side panel's stack, so opening another
panel of the stack closes it.

![Deploys](preview.png)

The list has a section for each environment, production's first, then staging's, each newest first. The heading above
them counts the deploys, and the failed ones in red. Each row shows the service with a dot in its own color, the
pipeline and when the merge happened. The pipeline is deploying, with the time left once its usual length is known,
merged, deployed or failed. A merge of the last 5 minutes with no pipeline yet is starting, and an older one has no
pipeline. On GitLab, the pipeline is the one the merge started on its branch, such as `dev`, on the commit it landed as,
a squashed one's included; the merge request's own pipelines never count. A merge whose pipeline ended well reads
**Merged**, in blue, until that pipeline's deploy job ran, then shows a green check alone. The deploy job is the job
whose GitLab environment has the environment's name, such as `deploy-staging` with `environment: staging`. A repository
with no such job counts as deployed once its pipeline ends well, even one that waits on a manual job. The second line is
the pull request, such as `#12`, or the merge request, such as `!491`.

- **Click a row** to open Datadog's live tail, `env:<environment> service:<repository>-*`, which streams
  (`live=true`). `datadog.services` names another service pattern.
- **Click Failed**, or **Fix with an agent** in the row's right-click menu, to start an agent that fixes the pipeline.
  See below.
- **Right-click a row** to open the live logs, the pull or merge request, or the pipeline run, or to copy the live logs'
  link. On a GitLab merge with a deploy job, **Run deploy job** plays the job while it waits to be played, shown by a
  grey circle, and shows a green check once the job ran.
- **The keyboard** is the panel's while the pointer rests on it, and goes back to the terminal when the pointer leaves.
- **R**, while the panel has the keyboard, or the round button reads again now. The button turns accent blue with a
  breathing halo while it reads. Its arrows never turn. It then shows a check, or a warning if the read failed.
- **Shift V**, while the panel has the keyboard, or the sliders button left of the reload button opens the display
  options: a slider for the window, from 30 minutes to 24 hours (30m, 1h, 2h, 3h, 6h, 12h, 24h). Every list follows it
  as it moves, and letting it go on a wider window reads the merges again. Herdr keeps the choice across restarts.
- **The palette** command "Deploys in the last hour" opens the list as a popup.
- **A shortcut** can toggle the panel. Bind `deploys.toggle` in `keys.json`, for example
  `"cmd-shift-r": "deploys.toggle"`.
- **Tooltips** wait for the pointer to rest a second on a control. While one shows, and for half a second after, the
  next control's tooltip shows at once. A press hides it. The rocket's tooltip waits 0.75 s.

## Fixing a failed pipeline

The merge is already in, so the fix goes on a new branch, `fix/<branch>-pipeline-<pipeline id>`, where `<branch>` is the
branch the merge went into, and the merge's number stands in for a pipeline with no id. The branch starts from the
latest commit of the branch the merge went into, or for a release, of the branch the release came from. So a release's
failure in production is fixed on dev, and a merge straight into main is fixed on main. The branch tracks nothing, so a
plain `git push` cannot land on the base.

The agent starts in a new space on that branch, in a tab named `pipeline`. The space is a worktree of your clone of the
repository, or a fresh clone when you have none, in Herdr's worktrees folder (`worktrees.directory` in its
settings.json, else `~/.herdr/worktrees`). The mod looks for your clone in your terminals' and spaces' folders, in the
folders `repos` names, and in their submodules. The agent is the first installed agent Herdr knows, or the one `agent`
names. Its first message names the failed jobs and their pipeline. On GitLab, the mod asks the pipeline for its failed
jobs and leaves out the jobs allowed to fail. On GitHub, the failed checks are the jobs. For a merge request into dev
whose pipeline 77 failed, the first message reads:

```text
Job <job URL> on pipeline <pipeline URL> is failing, investigate and fix on branch fix/dev-pipeline-77. It failed
after <merge URL> merged. fix/dev-pipeline-77 starts from dev: push it and open a merge request into dev
```

The branches follow the merge. A release from dev into main gives `fix/main-pipeline-77`, which starts from dev and
goes back into dev, so the fix reaches main with the next release. A merge straight into main gives
`fix/main-pipeline-77` from main and into main. On GitHub, the message says pull request.

"Failed" reads "Starting an agent" until the space opens. The top-bar button starts the agent, since a popup's work
ends when the popup closes, so the button needs to be in the layout.

## Install

This repository is `herdr-deploys-panel`; the mod inside it is `deploys`. Ask the coding agent in a Herdr terminal
(Claude Code, Codex) to add the mod from this repository. It copies `mods/deploys` into your Herdr folder and adds its
two blocks to your layout. [RECIPE.md](RECIPE.md) is the brief to build the mod from scratch. To install by hand,
follow the steps below.

Deploys needs Herdr, and `gh` (`gh auth login`), `glab` (`glab auth login`) or both. A site whose tool is missing is
left out.

```sh
git clone https://github.com/bcar-dev/herdr-deploys-panel.git
cd herdr-deploys-panel
pnpm run link   # links mods/deploys into ~/.config/herdr-app/mods
```

Then add the button to your top bar, in a row with the tab bar, such as the `top` row the recipe describes. The
settings go in this block's props:

```json
{ "id": "deploys-button", "type": "block", "window_drag": true, "size": { "px": 44 },
  "content": { "mod": "deploys", "props": { "width": 44 } } }
```

And add the panel to the side panel's stack, `panel-body`. `bare` is for a panel the layout sheet frames, as in
Herdr's `main`; without it, the panel draws its own border and background:

```json
{ "id": "deploys", "type": "block", "content": { "mod": "deploys", "props": { "part": "panel", "bare": true } } }
```

Check the mod with `herdr-app check mods/deploys`, from the folder Herdr's mods are in.

## Settings

The settings are the button block's props.

| Prop | Default | What |
| --- | --- | --- |
| `window_minutes` | `60` | how long a deploy stays listed, until a window is chosen on the panel's slider |
| `environments` | `[{ "branch": "dev", "name": "staging" }, { "branch": "main", "name": "production", "from": "dev" }]` | which branch deploys where. A merge into the branch counts when it is assigned to you, from any branch. A merge from `from` is a release, which also counts when one of its commits is yours |
| `owners` | your account and organizations | the GitHub accounts to search |
| `gitlab.host` | glab's default | the GitLab host, for a self-managed GitLab |
| `gitlab.groups` | your top-level groups | the GitLab groups to search for releases |
| `gitlab` | `{}` | `false` leaves GitLab out |
| `datadog.site` | `app.datadoghq.com` | your Datadog site |
| `datadog.services` | `{}` | a repository's Datadog service pattern when it is not `<repository>-*`, for example `{ "storefront": "web-*" }` |
| `width` | none | a fixed button width, so the top bar's buttons share one size |
| `block` | `deploys-button` | the button block's id |
| `agent` | the first installed agent | the agent, as its key in Herdr, such as `"claude"`, or as a command, such as `["claude"]` |
| `repos` | `[]` | folders that hold your clones, searched for the repository before cloning it |
| `pipeline_prompt` | see above | the agent's first message. The mod fills in `{job}`, `{pipeline}`, `{branch}`, `{base}`, `{request}` (pull or merge request), `{url}`, `{number}`, `{repo}` and `{title}` |

## Code

| File | What |
| --- | --- |
| `mod.json` | the mod's title, its popup's size, and the palette's "Deploys in the last hour" |
| `main.js` | the view Herdr runs for each block, which picks the block's part from its `part` prop |
| `config.js` | the mod's name, icons, timings, sizes and fixed colors |
| `store.js` | the merges last read, kept in Herdr's shared state, their refresh, the queue of agent requests, and the window chosen on the slider |
| `sources.js` | the reads from GitHub and GitLab, and the lengths learned for their pipelines |
| `cli.js` | runs `gh` and `glab` and reads their answers |
| `actions.js` | opens a page in the browser, and starts an agent on a failed pipeline |
| `checkout.js` | finds a clone of the repository, or makes one, and the worktree the agent works in |
| `dock.js` | shows and hides the panel in the side panel's stack |
| `lib/` | the logic, with no Herdr import: settings, GitHub's and GitLab's queries and answers, the pipeline's state, links, words, colors and the agent's branch and first message |
| `parts/` | what the mod draws: the button and its rocket, the panel, its header, the list and its rows, the menu, tooltips, the display options and the reload button |
| `parts/ids.js` | the ids of the elements, with `{name}` slots that `fill` fills, such as `deploy-{url}` for a row |
| `types.d.ts` | the shapes of the settings, the merges and their pipelines, for the type check |
| `icons/` | the icons, with their license |

## Develop

```sh
pnpm install        # once: TypeScript, for the type check
pnpm test           # node --test, with stand-ins for Herdr's elements in tests/host
pnpm coverage       # the same, with the lines, branches and functions each file leaves untested; it fails
                    # under 98 % of any of them
pnpm run typecheck  # the strict TypeScript check of the mod; needs gpui-kit.d.ts, which Herdr writes into the
                    # mod's folder
pnpm check          # herdr-app check mods/deploys
```

The tests mirror the mod's folders: `tests/lib` and `tests/parts` hold the tests of `lib/` and `parts/`, and the
others sit at the top. They reach every line, branch and function of the mod. They run without Herdr, `gh`, `glab` or
`git`:

| Folder or file | What it holds |
| --- | --- |
| `tests/host/` | the stand-ins for the `herdr` module and Herdr's elements. An element keeps its calls, children and handlers; a slider's state keeps its value and the handlers a test calls as a drag would |
| `tests/fixtures/merges.js` | made-up merges, as GitHub and GitLab answer them and as the mod reads them |
| `tests/fixtures/samples.js` | made-up deploys that, between them, show every look a row takes |
| `tests/fixtures/shell.js` | scripted answers to `gh`, `glab`, `git` and `ls`, keyed by the start of the command line |
| `tests/fixtures/store.js` | the mod's shared-state keys, a stored read, and a layout with the button and the side panel |
| `tests/fixtures/theme.js` | a dark and a light theme, with a color of its own for each name |
| `tests/fixtures/context.js` | a view context whose timers run on a clock the test moves |
| `tests/fixtures/tree.js` | finds elements, texts and calls in a drawn tree, and fires its handlers |
| `tests/recipe.test.js` | checks that each constant RECIPE.md names, as `NAME = value`, has that value in the mod |

CI runs on every push to `main` and every pull request (`.github/workflows/test.yml`). It installs Herdr's latest
release and runs `herdr-app check mods/deploys` first, which also writes `gpui-kit.d.ts` into the mod's folder. The type
check, `pnpm audit` and `pnpm coverage` then run against that file, so they follow each Herdr release, and the run fails
when the mod's coverage drops under 98 % of its lines, branches or functions. Dependabot proposes updates of the actions
and of TypeScript once a week, none younger than ten days, the wait `pnpm-workspace.yaml` also sets for installs
(`.github/dependabot.yml`).

Icons are [Lucide](https://lucide.dev), ISC licensed (see `mods/deploys/icons/LUCIDE-LICENSE.txt`), except the progress
and done marks and the display options' sliders, which are MIT licensed as their files say. The top-bar rocket is
Lucide's, split into body, flame and core.

# Deploys

A rocket in the top bar and a side panel for what you shipped in the last hour, from GitHub and GitLab: the pull and
merge requests assigned to you that merged into `dev`, which deploys to staging, or straight into `main`, which deploys
to production, and the releases from `dev` into `main` that carry a commit of yours. Each row shows the service, its
environment and its post-merge pipeline. A click opens the service's live logs in Datadog, and a click on a failed
pipeline starts an agent that fixes it.

![Deploys](preview.png)

## What you see

**The rocket.** A block in the 46 px top bar, after the tab bar, filled with the theme's chrome color. The button sits
in the bar's bottom 35 px, where the tab bar centers its Files and Changes buttons: 28 px high, 7 px corners, 9 px
padding a side (none when the block's props set a `width`, which fixes the button's width and centers its content),
its parts 5 px apart, 12.5 px text. It holds the rocket and, when anything is in the window, the count in semibold
lime (`#addb67` on a dark theme, `#5f8c00` on a light one). While the panel shows, the button takes the theme's
selected color and the rocket is at full brightness; while it is hidden, the button is the chrome color, the rocket's
body is at 85 % opacity and its flame at 70 %. Under the pointer it takes the theme's hover color.

The rocket is Lucide's, 19.2 px so that it shows 16 px like Herdr's top-bar icons, split into three layers drawn on
top of each other: the body in the theme's foreground color, the flame in red (`#ff5a36`, `#d93a1f` on light) and its
core in yellow (`#ffd60a`, `#e0a800` on light). While a deploy is under way, its pipeline running or about to start,
the flame's opacity swings from 0.45 to 1 every 1.2 s, and a halo glows around the icon: five discs, each 1 px wider
than the last, white, `#ffd60a`, `#ff9f0a`, `#ff6b2c` and `#ff3b30` outermost, each at 10 % opacity, so the tints add
up and fade outward. The halo's opacity swings from 0 to 1 every 5 s.

**The side panel.** A child of the side panel's stack, beside Files and Changes, 368 px wide by default. A 1 px edge
that turns the theme's accent color while the panel has the keyboard; the layout sheet frames it, so the edge is
otherwise clear and its right corners are rounded 11 px like the sheet's. 13 px text in the foreground color.

- **The header,** 42 px, 8 px padding on the left and 14 px on the right, a 1 px border below. At its left, a 14 px
  rocket and "Deploys" in semibold. At its right, a 14 px warning triangle in amber (`#ffd60a`, `#9a7600` on light)
  when the last read failed while the list still shows merges, then the display options button and the reload button,
  8 px apart: each a 26 px circle with a 1 px ring in the border color and a 14 px glyph, muted, in the foreground
  color under the pointer. The display options' glyph is two sliders, also bright while its card is open; the reload
  button's is Lucide's refresh arrows.
- **The heading,** a 26 px line 6 px below the header, 16 px in from the sides: "Deployed in the last hour" in medium
  weight and the muted color, then the count in the dim color, then "1 failed" in red when a listed
  pipeline failed. The window's words follow `window_minutes`: "the last 90 minutes", "the last 2 hours", "the last
  day".
- **The environments,** a section each in the list, production's first, then the others in the settings' order, and
  none for one with no deploy. Its heading is a 26 px line, 14 px in, 12 px below the section before it: the name in
  11 px semibold capitals, in the foreground color for production and muted for the others, then its count, dim. The
  headings scroll with the rows.
- **The rows,** newest first in each section, in a scrolling list with a scrollbar and 6 px padding. A row is 48 px
  high, 8 px padding a side, 6 px corners, the hover color under the pointer, two lines 2 px apart.
  - The first line: the service's mark, 8 px, a dot in the service's color; the repository's name in semibold, cut
    short with an ellipsis; then, at the right, the pipeline's mark and how long ago the merge happened, 12 px, dim,
    right-aligned in 30 px: "now", "12m", "5h", "2d".
  - The pipeline's mark is a 12 px icon and 12 px words in one color. Running: a still progress mark in the accent
    color and "Deploying", or "4m left" once the pipeline's usual length is known. A merge of under 5 minutes ago with
    no pipeline yet: the same mark and "Starting". Passed: a filled check, green (`#30d158`, `#1f8f43` on light), with
    no words. Merged, a GitLab pipeline that ended well while its deploy job has not run: Lucide's git-merge, GitLab's
    blue (`#428fdc`, `#1f75cb` on light), "Merged". Failed: Lucide's circle-x, red (`#ef5350`, `#c62828` on light),
    "Failed". No pipeline: a dashed circle, muted, "No pipeline". While an agent starts for the merge: the progress
    mark, accent, "Starting an agent".
  - The second line, 14 px in, 12 px, muted: the merge's number in the dim color, `#12` for a pull request and `!491`
    for a merge request, then its title, cut short.
- **Service colors** come from 15 tints with no bright red, amber, green or cyan, which mean a pipeline's state. A
  service's name picks its tint, the same on every machine, and moves to the next free one when another service in the
  list has it.
- **With nothing in the window,** the list shows, centered, a 20 px rocket in the dim color, "Nothing deployed in the
  last hour", and in 12 px muted "Your merges into dev and main show here." When the read failed and nothing is
  listed: a dashed circle, "Can't read your deploys", and the error.

**Tooltips** are cards below their control, 6 px down: 9 px padding a side, 8 px corners, at most 300 px wide, the
theme's popover color (the background color for the rocket's), a 1 px border, a medium shadow, 12 px text. A one-line
card is 26 px high and ends with its key in a 20 px keycap; a card of several lines has 5 px above and below and 2 px
between lines. The rocket's says "Nothing deployed in the last hour", or "2 deploys in the last hour: storefront to
staging, storefront to production", or "Deploys: " and the error. A row's says "Live logs: env:staging
service:storefront-*", and on a failed pipeline a second line, "Click Failed to start an agent that fixes the
pipeline". The reload button's says "Reload" with an R keycap; the display options' says "Show display options" with
⇧ and V keycaps, and hides while its card is open; the warning's says "Last read failed: " and the error.

**The display options,** a card under its button, its top right corner 6 px below the button's: 248 px wide, 12 px
padding, 8 px corners, a 1 px border, the popover color and a shadow, 12 px text. "Window" in the muted color with
the window in words at the right in semibold, such as "3 hours", then a slider: a 4 px groove in the border color,
filled in accent up to a 12 px thumb in the foreground color. The thumb always stands on a stop: while dragged, it
jumps to the next stop once the pointer is nearer it. Under it, 7 stops: 30m, 1h, 2h, 3h, 6h, 12h, 24h, each
a 1 px by 4 px tick over an 11 px label, in the dim color but for the stop the slider is on, in the foreground color.

**The menu,** on a right click on a row: a 230 px popup in the popover color, 4 px padding, rows of 30 px with a 14 px
muted icon, 8 px apart, 6 px corners. "Fix with an agent" (Lucide's bot), only on a failed pipeline; "Run deploy job",
only on a GitLab merge with a deploy job, with Lucide's circle until the job ran, then a green check, and dimmed while
the job cannot be played; "Open live logs"; "Open pull request" or "Open merge request"; "Open pipeline run", or "No
pipeline run" dimmed; "Copy live logs link".

## How it behaves

- **Reading.** The rocket's block reads both sites when it starts, then checks every 5 s whether a read is due: a minute
  after the last one, or 15 s while a pipeline runs or a merge of the last 5 minutes has none yet. It reads nothing
  while the window is hidden, and nothing while another copy of the mod is reading. A deploy stays listed for
  `window_minutes`, 60 by default, after its merge, or for the window chosen on the slider.
- **The window.** Shift V while the panel has the keyboard, or a click on the display options button, opens or closes
  its card; Escape or a press outside closes it. The card opens on the stop nearest the window shown. Each stop the
  slider passes becomes the window of every list at once, the rocket's count and tooltip too. Letting the slider go on
  a wider window than it started from reads the merges again with the reload button's look; a narrower one reads
  nothing, since the merges read cover it. Herdr keeps the chosen window across restarts, under `deploys/window`.
- **Whose merges.** On GitHub, the pull requests merged into each environment's branch in your account and your
  organizations, from any branch, where you are an assignee; a merge into `main` from another branch than `dev`, such
  as a hotfix or a repository with no `dev`, is a plain merge into production. A release, a merge from `dev` into
  `main`, also counts with a commit of yours among the pull request's first and last 100 commits, asked once per
  release. On GitLab, the merge requests assigned to you from any branch, and every release from `dev` into `main` in
  your top-level groups with a commit of yours. A merge that answers two searches is listed once.
- **The pipeline.** On GitHub, the checks of the merge commit: failed when one failed, running while one runs, else
  passed; a cancelled or skipped check counts as passed. On GitLab, the pipeline the merge started on its branch: the
  last one a push to that branch started on the commit the merge landed as, which is the merge commit, else for a merge
  request squashed on merge the squash commit, else its head. GraphQL does not name a squash commit, so the REST API is
  asked for it once per merge, a project's merges in one question. The merge request's own pipelines never count. A
  pipeline that waits on a manual job counts as passed. Its deploy job is the job of that pipeline whose GitLab
  environment has the environment's name: one that succeeded, else one running, else one waiting to be played. A passed
  pipeline is merged until that job succeeds, and deploying while it runs; with no such job, it is deployed. The
  pipelines are asked for 8 merges at a time, under GitLab's complexity limit. "4m left" is the longest time left among
  the running checks: the median length of the workflow's last 5 passed runs on that branch, minus the time since the
  check started.
- **A click on a row** opens Datadog's live tail for `env:<environment> service:<repository>-*`, streaming, its first
  page reaching 15 minutes back. A click on "Failed" asks for an agent instead and does not open the logs. In a popup,
  both close the popup.
- **The menu's items** open the live logs, the pull or merge request and the pipeline run in the browser, copy the
  live logs' link and show "Copied the live logs link" for 1.5 s, ask for an agent, or ask to play the deploy job. Each
  closes the menu. The rocket's block plays the job, then reads at once; when GitLab refuses, a notification says
  "Could not run the deploy job of rewards!540" and why.
- **Fixing a failed pipeline.** The rocket's block starts the agent, even when the click came from the panel or a popup.
  The row shows "Starting an agent" until the new space opens. The agent starts in a new space named after the merge
  (`storefront#12`), in a tab named `pipeline`, on a new branch `fix/<branch>-pipeline-<pipeline id>` made from the
  latest commit of the branch the merge went into, or for a release, of the branch it came from, so a release's failure
  in production is fixed on `dev`, and a merge straight into `main` on `main`. Its first message names the failed jobs
  and their pipeline. When the agent cannot start, a notification says "Could not start an agent on storefront#12" and
  why.
- **Reloading.** R while the panel has the keyboard, or a click on the reload button, reads at once. The button turns
  accent, its ring and arrows, with 4 rings fading outward that breathe from 0.15 to 1 opacity every 1.2 s, for at
  least 0.6 s. It then shows a green check, or an amber warning when the read failed, for 0.7 s, and the arrows again.
  The arrows never turn. A reload asked while one runs is dropped.
- **The rocket** shows the panel, or hides it when it shows; so does a key bound to `deploys.toggle`. The palette's
  "Deploys in the last hour" opens the list as a 440 by 300 popup, with "Click a row for its live logs" in its header,
  and the failed count as in the panel's heading.
- **Tooltips** show once the pointer rests 1 s on a control, 0.75 s on the rocket. While one shows, and for 0.5 s after,
  the next control's shows at once. A press hides it until the pointer leaves the control.
- **Presses on the rocket** never drag the window, though the block around it does. A press in the panel gives it the
  keyboard, and so does the pointer once it has rested on the panel for 150 ms. The keyboard goes back to the terminal,
  with `pane.focus`, when the pointer leaves, unless the display options are open.
- Nothing moves but the rocket's flame and halo while a deploy is under way, and the reload button's halo.

## Built from

**The layout.** Two blocks in the person's layout; the mod ships no layout and no keys. Shipped layouts are read-only,
so work in a clone (`herdr-app do layout.clone '{"name":"main","as":"main-deploys"}'`). In Herdr 0.1.21's `main`, the
tab bar is the block `tabs` (`sheet-tabs`, 46 px, `window_drag`) at the top of the `work` column. Replace it with a row
`top` (`"size": { "px": 46 }`, `"resizable": false`) holding `tabs` (`"size": { "weight": 1 }`, `window_drag`) and the
rocket's block, or add the block at the end of such a row. Its id is `deploys-button` unless its props name another in
`block`; the button resizes it by that id. The settings go in its props:

```json
{ "id": "deploys-button", "type": "block", "window_drag": true, "size": { "px": 44 },
  "content": { "mod": "deploys", "props": { "width": 44 } } }
```

The side panel is the column `panel` (368 px, hidden until opened) in `work-body` > `sheet`, holding the stack
`panel-body`. Add the panel's block to that stack, with the id `deploys`:

```json
{ "id": "deploys", "type": "block", "content": { "mod": "deploys", "props": { "part": "panel", "bare": true } } }
```

**The mod folder,** `mods/deploys/`, plain JavaScript typed through JSDoc and `types.d.ts`:

- `mod.json`: `"place": "none"`, the title "Deploys", `"overlay": { "width": 440, "height": 300 }`, and a palette entry
  "Deploys in the last hour" running `mod.open {"name":"deploys"}`.
- `main.js`: the one `View`. Herdr runs a copy per block, and the `part` prop says what each draws: none is the rocket,
  `panel` the side panel, `menu` a row's menu, `list` or a palette overlay the list. Only the rocket's copy reads the
  sites, ticks with `context.timer.every(TICK_MS)`, `TICK_MS = 5_000`, answers `nextCommand()` and starts agents; the
  others draw what it stored. The panel and the palette's list take the rocket block's props as their settings, found
  in `layout()` as the deploys block with no `part`.
- `config.js`: `MOD = "deploys"`, `DEFAULT_BLOCK = "deploys-button"`, `SLOT = "deploys"`, the icons, the timings
  (`REFRESH_MS = 60_000`, `FAST_REFRESH_MS = 15_000`, `GH_TIMEOUT_MS = 30_000`, `CLONE_TIMEOUT_MS = 600_000`), the
  type scale (`Text.CAPTION = 11`, `Text.SMALL = 12`, `Text.BAR = 12.5`, `Text.BODY = 13`), the sizes
  (`Size.BAND = 35`, `Size.CONTROL = 28`, `Size.BAR_PADDING = 9`, `Size.BAR_ICON = 19.2`, `Size.ROW = 48`,
  `Size.HEADER = 42`, `Size.SECTION = 26`, `Size.ICON_BUTTON = 26`, `Size.PIP = 8`, `Size.AGE = 30`,
  `Size.MENU_WIDTH = 230`, `Size.MENU_ROW = 30`), the fixed colors, each a dark and a light variant picked by the
  background's luminance, and the halo (`Halo.ALPHA = "1a"`, `Halo.CORE = 16`).
- `store.js`: the merges last read, in Herdr's shared state under `deploys/data`, so every block draws the same list;
  `deploys/fetching` keeps two copies from reading at once, and a read older than 3 times `GH_TIMEOUT_MS` counts as
  stalled. The queue of agent requests is `deploys/fixes`, at most `FIXES_KEPT = 10`; `deploys/fix-served` lets one
  rocket take each request when several windows run the mod; `deploys/busy` marks the merges whose agent is starting;
  `deploys/window` is the window chosen on the slider, which `settingsIn` puts in place of `window_minutes` for every
  block.
- `sources.js` reads GitHub and GitLab and keeps, in shared state, your accounts and groups for a day, the verdicts on
  releases for 2 days, and the pipelines' learned lengths for 30 minutes. `cli.js` runs `gh` and `glab`.
- `actions.js` opens pages and starts the agent; `checkout.js` finds or makes the checkout; `dock.js` shows and hides
  the panel.
- `lib/`, free of Herdr: settings, GitHub's and GitLab's queries and answers, the pipeline's state, links, words,
  colors, service tints and the agent's branch and first message.
- `parts/`: the rocket (`button.js`, `logo.js`), the panel and its header, the list, its rows and their marks
  (`look.js`), the empty list, the menu, the tooltips (`hints.js`, `tooltip.js`), the display options (`options.js`),
  the reload button (`reload.js`) and the element ids (`ids.js`), such as `deploy-{url}` for a row.

**The programs it runs,** with `exec` from `herdr`, each with a 30 s timeout. Through them it reaches api.github.com,
gitlab.com or the GitLab host the props name, and the clones' remotes.

- GitHub, `gh api graphql -f query=<query>`: per environment a `search(type: ISSUE, first: 30)` for `is:pr is:merged
  base:<branch> assignee:@me merged:>=<since>`, and for a release environment another with `head:<from>` instead of
  `assignee:@me`, each with a `user:<owner>` for each account, reading each pull request's assignees and its merge
  commit's `statusCheckRollup` contexts (first 50). Your accounts come from `viewer { login organizations(first: 50) }`;
  a release's authors from `commits(first: 100)` and `commits(last: 100)`. Pipeline lengths come from `gh api <path>`,
  the path being `repos/<owner>/<repo>/actions/workflows/<id>/runs?status=success&per_page=5&branch=<branch>`.
- GitLab, `glab api graphql [--hostname <host>] -f query=<query>`: per environment `assignedMergeRequests(state: merged,
  targetBranches, mergedAfter, first: 30)`, and for a release `group(fullPath).mergeRequests(..., sourceBranches,
  includeSubgroups: true, first: 30)` with `commitsWithoutMergeCommits(first: 100)` in each of your top-level groups
  (`currentUser { groups(first: 100) }`). A merge request squashed on merge with no merge commit is asked once for its
  `squash_commit_sha`, else its `sha`, with one `glab api
  projects/<project>/merge_requests?iids[]=<iid>&...&per_page=100` per project. Then per merge `project(fullPath) {
  branch: pipelines(ref, sha, source: "push", first: 1) { jobs { expandedEnvironmentName } } recent: pipelines(ref,
  status: SUCCESS, first: 5) { duration } }`, and for an agent `pipeline(id) { jobs(statuses: [FAILED]) }`, leaving out
  the jobs allowed to fail.
- The checkout: `git -C <folder> -c safe.bareRepository=explicit rev-parse --show-toplevel`, so a bare repository
  committed among another's files is never used, `remote get-url origin` and the submodules' paths in `.gitmodules`, in
  your terminals' and local spaces' folders and in the folders under `repos` (`ls -1`). A submodule counts by its own
  `origin`, never by the URL `.gitmodules` gives. Then `git fetch origin <base>`,
  `worktree prune`, `worktree list --porcelain` and `worktree add --no-track -b <branch> <path> origin/<base>`. With no
  clone, `gh repo clone` or `glab repo clone <repo> <path> -- --branch <base>`, then `git switch --no-track -c
  <branch>`. The path is Herdr's worktrees folder (`worktrees.directory` in settings.json, else `~/.herdr/worktrees`),
  then the repository's name, then the branch.
- The browser: `open <url>` on macOS, `xdg-open <url>` on Linux (`window().platform`).

**From Herdr:** `exec`, `checking`, `layout`, `props`, `settings`, `theme`, `window`, `shared`, `setShared`, `run`,
`notify`, `nextCommand`, `openOverlay`, `closeOverlay`, `knownAgents`, `focused`, `panes`, `spaces`, `home`, `appHome`
and `readTextFile` from `herdr`; `View`, `div` and `svg` from `gpui-kit`; `h_flex`, `v_flex` and `Popup` from
`gpui-base`; `context.spawn`, `context.timer.every`, `context.timer.after`, `context.notify`, `context.focus_handle`,
`context.stop_propagation` and `context.write_to_clipboard`. The commands: `layout.resize` for the rocket's block;
`layout.select {stack: "panel-body", child: "deploys"}` then `layout.show {id: "panel"}` to show the panel,
`layout.hide {id: "panel"}` to hide it; `space.new {name, folder, tab, argv, task}` for the agent. The panel adds
`deploys` to the shared `workspace.panels` list. The glows are `loop("opacity", { from, to, period })` on a box of
`rounded_full()` discs.

**Its art:** Lucide's icons, ISC licensed: the rocket, whole in the header and the empty list and split into
`rocket-body.svg`, `rocket-flame.svg` and `rocket-core.svg` for the top bar, and bot, check, circle-x, circle-dashed,
git-pull-request, link, refresh-cw, scroll-text, triangle-alert and workflow. The progress and done marks
(`progress.svg`, `passed.svg`) and the display options' sliders (`display.svg`, the Linear panel's) are the mod's own,
MIT licensed.

## Watch out

- **Only the rocket's block reads and starts agents.** Herdr ends a popup's tasks when it closes, so a click on
  "Failed" in a popup or the panel puts a request in shared state and the rocket's copy starts the agent. Without the
  rocket in the layout, nothing reads and no agent starts. Give each request a time that grows even within a
  millisecond, and serve only the requests newer than the last one at start, or a restart replays old ones.
- **Start nothing while `checking()` is true,** or the work outlives `herdr-app check`.
- **Write `mod.json` before `main.js`.** Herdr docks a new mod folder the first time it sees it; without
  `"place": "none"` it adds a fixed copy to the layout's root.
- **A missing program rejects `exec`; a failing one resolves** with a nonzero code. Treat the rejection as "not
  installed" and leave the site out, or a person who uses one site never sees a list. When both tools are missing,
  show GitHub's hint: "Install the GitHub CLI (gh), then run gh auth login". A site that fails keeps its last merges.
- **A merge has no pipeline for a moment after it merges.** Show "Starting" for 5 minutes, `STARTING_MS = 5 * 60_000`,
  and read every 15 s meanwhile, or the row says "No pipeline" while it is about to deploy.
- **GitLab's merge commit can be missing** (a fast-forward merge); ask for the pipeline of `diffHeadSha` then, or of
  the squash commit when `squashOnMerge` is true. Not `squash`: that is what the merge request asked for, and the
  project's squash setting overrides it. REST's `squash_commit_sha` is null when it was not squashed after all: use its
  `sha`, the head, then.
- **Learn a length per workflow and branch,** keyed `<workflow>@<branch>`, and GitLab's under `gitlab:<project>`, or
  staging's length predicts production's. A workflow whose runs cannot be read is learned as 0 and not asked again
  until the length is stale.
- **The fix branch tracks nothing** (`--no-track`), so a plain `git push` cannot land on the base. Refuse a base that
  starts with `-`, which git would read as an option. A worktree that already has the branch is reused as it stands.
- **Open only `https://` addresses.** They come from the sites' answers and go to `open`, which also opens files and
  apps.
- **Herdr draws no radial gradient or colored shadow.** A soft halo is stacked faint discs; pulse the halo's box and
  the flame's, not the rocket's body.
- **A Lucide icon draws in 20 of its 24 units,** so 19.2 px shows 16 px. Center the halo on the visible 16 px, 1.6 px
  in from the icon's box.
- **The block drags the window** (`window_drag`), so the rocket stops its own `on_mouse_down("left")`. Divide the
  button's width by `settings().zoom` before `layout.resize`: it reports window pixels.
- **Herdr's `tooltip()` always opens after half a second.** These tooltips hang from a `Popup` anchor laid over the
  control, out of the layout's flow, with their own timer; a popup wrapped around the control would take room. A
  control removed while the pointer is on it gets no leave event, so drop its tooltip at the end of the drawing.
- **Each element needs an id of its own in a view.** GPUI keeps hover and focus under it; a row's is built from its
  merge's page.
- **Keep the shared key `deploys/busy`,** the first name of the agent-starting marks, so a running copy of an older
  build still reads it.
- **Limits:** 30 merges per environment per search, and per group on GitLab; 50 checks per merge commit; 15 service
  colors before they repeat; 10 agent requests queued; a release's authors from its first and last 100 commits. No
  Windows opener: a click there only shows "Could not open <url>".
- **It assumes** `gh` signed in to github.com and `glab` to the GitLab host, branches `dev` and `main` unless
  `environments` says otherwise, and Datadog services named `<repository>-*` with an `env` tag named like the
  environment, unless `datadog.services` maps them.

## Done when

- `herdr-app check mods/deploys` passes.
- The rocket sits level with the tab bar's Files and Changes buttons, and a click on it shows the side panel; a second
  click hides it, and the rocket dims again.
- A pull request assigned to you and merged into `dev` in the last hour shows as a row, with the count in lime beside
  the rocket, within a minute of the merge.
- While its pipeline runs, the row says "Deploying" or "Nm left" in the accent color, the rocket's flame pulses and
  its halo glows; once it passes, the row shows a green check alone and the rocket is still.
- A click on the row opens Datadog's live tail for `env:staging service:<repository>-*`, streaming.
- A right click opens the menu with the live logs, the pull request, the pipeline run and the link to copy.
- On a failed pipeline, a click on "Failed" shows "Starting an agent", then opens a new space on
  `fix/dev-pipeline-<id>`, made from the latest `dev`, whose agent's first message names the failed jobs.
- R with the panel focused, or the reload button, turns the button accent with a breathing halo, then a green check.
- Shift V with the panel focused, or the sliders button, opens the window's slider; dragging it to 24h lists the day's
  deploys, says "Deployed in the last day", and reads the merges again as it is let go.
- With `gh` signed out, the header's warning or the empty list names the error, and the merges read before stay.
- The palette's "Deploys in the last hour" opens the list as a popup, and a row's click there closes it.
- Resting the pointer on a row shows its live logs' filter after 1 s; on the rocket, its summary after 0.75 s.

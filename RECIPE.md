# Mac OS 9 Platinum Retro

Herdr dressed as Mac OS 9 Platinum: flat light-grey chrome, a periwinkle
selection, square corners, black 1px outlines, Lucida Grande bold titles
over embossed pinstripes, and a bevelled status bar along the bottom with a
resize grip. Nine mods make the pieces. They need a layout with matching
block slots (see Built from).

![Mac OS 9 Platinum Retro](preview.png)

## What you see

Palette (theme tokens the mods read through `theme()`): chrome and surface
`#dddddd`, canvas `#b8b8c4`, selected and accent `#9999cc`, hover `#cccccc`,
border `#777777`, dim and muted `#555555`, input `#ffffff`, foreground
`#000000`, working `#cc9900`, blocked `#cc0000`, done `#3366cc`. Terminal
background white. Text is 14px or larger, except the status bar and the
Spaces and Agents rows (13px).
UI font Geneva, titles Lucida Grande bold, terminal Monaco 14.

Top to bottom:

- **Window bar**, 28px, `chrome`, raised bevel (white 2px top and left, grey
  2px bottom, grey 1px right), 1px `border` underneath. Left gap of
  78px (divided by UI zoom) clears the macOS window buttons. Then five
  embossed stripes, the active space's name centred (bold, max 320px,
  truncated), five more stripes, and a right gap 8px shorter than the left.
  A stripe is a 1px `dim` line over a 1px white line, 1px apart, 4px side
  padding.
- **Left column**, 240px: Spaces over Agents. Each has a 14px header on a
  dotted, embossed title bar (an SVG of dots) with a 1px `border` line under
  it. The action button at the right of each header (the `+` in Spaces, the
  sort button in Agents) is a 20x16 Platinum push button with the same bevel
  as the tab bar buttons. Rows follow the Mac OS 9 Application menu: bold 13px Lucida Grande, 28px high (26px for worktree
  rows), a `✓` in a 12px slot before the icon on the active space or focused
  agent, and the `selected` highlight only under the pointer.
- **Tab bar**, 40px, `chrome`. Tabs 32px tall with slanted sides and rounded
  tops, as in Mac OS 9 tab panels, bold Lucida Grande text, no gap between
  tabs. The active tab is `surface` with a black outline on top and the
  slants, open at the bottom so it joins the pane below. Inactive tabs are
  `#bbbbbb` with the same outline. Right after the last tab, a small
  inactive tab holds a bold `+` (same caps and face, inside the scrolling
  row). Then come Files and Changes panel buttons (24px high). These are Platinum push buttons, bold 14px text, black 1px outline,
  radius 3, white highlight top and left, `#808080` shadow bottom and right
  (same bevel as the status bar buttons). The open panel's button is
  depressed: the bevel is swapped and the face is darker grey `#bbbbbb`.
  A `> Preview` button sits between `+` and Files. It opens the `platinum-open` dialog (a text box, Cancel, Open
  Tab, Open Split): paste a path, newlines removed, and the file opens in a
  split pane to the right (the default button, and Return), or a preview tab. With the `agenttrail` mod
  installed (sodiumsun/agenttrail, set its `mod.json` `place` to `none` or it
  docks itself into the layout), a compass `Map` button follows Preview and
  runs `pane.split` `{direction:"right", mod:"agenttrail"}`. Buttons, tab, space and agent names, and
  the status bar items carry `.tooltip(text)` labels: names in full (a space adds its grey repo and branch text), buttons
  a few words (the grip says "Resize window"; the pane close and zoom boxes
  say "Close pane" and "Zoom pane").
- **Pane**, white, 1px black border, no radius. Header 26px with a raised
  bevel (white 2px top and left, grey `#808080` 2px bottom and 1px right): a
  14px close box at the left (1px black outline, sunken 1px bevel, face
  darkening downwards in five bands of black at rising alpha, empty),
  pinstripes, the title centred in bold, pinstripes, a 14px zoom box at the
  right (same box with a 6px inner square). Only the focused pane has stripes and boxes. An
  unfocused pane has a plain `surface` title in `muted`.
- **Panel bevels**, 2px. The Spaces and Agents title strips are raised (1px
  grey on the right) and their lists are sunken (grey `#808080` top and
  left, white bottom and right), with the list on `chrome`, via `raised` and `sunken` helpers. The right panel (Files, Changes)
  sits in a sunken `frame`.
- **Right panel**, 320px, hidden until opened: Files or Changes, same dotted
  title bar. Files uses full-colour folder (closed and open) and page icons,
  square corners, lilac row hover. Under the title bar, a strip holds
  `Show:` and a Mac OS 9 pop-up (bold label, divider, up/down arrows) with
  "Branch changes" and "All files", and the count at the right ("N files"
  or "N items"). Branch changes is the default. It lists what a PR would
  show, `git diff --name-status origin/HEAD...HEAD`, plus uncommitted and
  untracked files, as a tree with every folder open and A/M/D marks;
  deleted files are listed but do not open. It falls back to All files,
  with Branch greyed out, when there is no `origin/HEAD`, no repo, or no
  changed files. The file-set logic is in `branch.js` (no imports;
  `node --test branch.test.js`). Changes has a grey header, square
  corners, black borders, a square commit input and a rectangular bordered
  Commit button.
- **Status bar**, 26px, full window width under everything, `chrome`, 1px
  `border` above, 13px Lucida Grande, 8px side padding, 6px gaps. Left to
  right: breadcrumbs of the focused pane's folder (fills the row), the git
  branch in a sunken field, two split buttons, `A−`, a zoom percent field,
  `A+`, `⌘`, the clock in a sunken field, the resize grip.

## How it behaves

- Agent status shows on tabs and in the agents list: working is a spinner
  (tab) in `working`, blocked and done are an 8px dot in `blocked` or
  `done`, idle is a plain hollow marker. This is Herdr's own behaviour,
  kept unchanged in the copies.
- Click a pane header to focus it, or move the pointer onto it: the header
  is the only part of a pane a mod can hook, so focus follows hover there
  only. The close box closes the pane. The zoom box zooms the pane.
- Tabs: click selects, double click renames, right click opens the tab
  menu, drag onto another tab moves it, the wheel or a touchpad swipe
  switches tabs. `+` opens the new-tab menu. The panel button toggles that
  panel. The open panel is the same in every space and starts closed.
- Hover: buttons go to `hover` grey, pane boxes to `accent`.
- Menus and dialogs follow Mac OS 9. A menu is a `#dddddd` face with a black
  1px outline, a white 1px highlight inside on the top and left, `#808080`
  on the bottom and right, and a 2px drop shadow (`#00000066`, offset down
  and right). Rows are 22px, bold 14px Lucida Grande, with a solid `#3366aa`
  highlight and white text under the pointer. A separator is a grey line
  over a white line. Disabled rows are `#808080`. Shortcuts sit on the right
  as glyphs (`⇧⌘D`), each modifier in a 14px cell so they line up. A dialog
  is the same grey with a 3px shadow, bevelled push buttons (the default one
  double outlined), and a text box with a black outline, a grey inner edge
  on the top and left, and a `#6a9fd0` ring while focused. Menus and dialogs
  open with `frame: "none"` so Herdr draws no border or corners of its own,
  and the popup is a few px larger than the menu to hold the shadow.
- Status bar breadcrumbs: `~` for the home folder, then at most the last four
  folders joined with ` › `, prefixed with `… › ` when longer. Updates with
  focus.
- Branch field: appears only inside a git repository, as `main ✓` (clean) or
  `main ✗` (changes). Git is asked when the folder or machine changes and
  every 20 seconds.
- Status bar buttons: split right (`pane.split` `{direction:"right"}`),
  split down (`{direction:"down"}`), `A−` (`app.zoom_out`), `A+`
  (`app.zoom_in`), `⌘` (`app.palette`). The zoom field shows
  `settings().zoom` as a percent. The clock reads `h:mm AM/PM` and redraws
  every 2 seconds.
- Resize grip: shows a diagonal-resize cursor. A click runs
  `window.maximize`, toggling the window zoom. It does not drag.
- `cmd-k` opens the command palette (`keys.json`).

## Built from

Every mod folder holds `main.js` and `mod.json` (`{ "place": "none" }`), plus
SVGs where named. All use `gpui-kit` (`View`, `div`, `svg`, `image`) and
`gpui-base` (`h_flex`, `v_flex`). Image and SVG paths are relative to the
Herdr home: `mods/<name>/<file>`.

Layout the mods expect (the person's own layout must provide it): a root
column with `titlebar: "none"`, `traffic_lights: [14, 7]`, `font: "Monaco"`,
`font_size: 14`, `ui_font: "Geneva"`. Children, in order:

1. block `titlebar`, 28px, `window_drag`, mod `platinum-bar`.
2. row `body`, 1px `border` dividers, holding column `sidebar` (240px, min
   40, max 480, `surface`; blocks `spaces` = `platinum-spaces`, `agents` =
   `platinum-agents` and `prs` = `platinum-prs`), column `work` (`canvas`; block `tabs` 40px =
   `platinum-tabs`, then block `main` showing the active tab with pane
   options gap 8, radius 0, background `surface`, border and focus 1px
   `#000000`, `lone: true`, header mod `platinum-pane`, 26px, top, reveal
   always), and column `panel` (320px, min 200, max 640, hidden, a stack
   `panel-body` with active `files`, children blocks `files` =
   `platinum-files` and `changes` = `platinum-changes`). The tabs mod looks
   up the ids `sidebar`, `panel` and `panel-body`.
3. block `footer`, 26px, mod `platinum-grip`, as the last child of the root
   so it spans the full width.

Mods:

- `platinum-bar`: reads `spaces()`, `theme()`, `settings()`. Shows the active
  space name between stripes.
- `platinum-pane`: pane header. Props `{pane, terminal}`. Calls `pane.close`,
  `pane.zoom`, `pane.focus`. Strips a leading `user@host:` from titles.
- `platinum-tabs`, `platinum-spaces`, `platinum-agents`, `platinum-files`,
  `platinum-changes`: modified copies of Herdr's shipped `tabs`, `spaces`,
  `agents`, `files` and `changes` mods, restyled only (grey tokens, square
  corners, 14px text, taller rows). Start from Herdr's copy, keep behaviour,
  change the look as in What you see. Apache 2.0, see `LICENSE` and `NOTICE`. They call
  `exec` for git and read files, and the tabs mod draws Herdr's own
  `mods/pane/close.svg`.
  The tabs and agents mods show an agent state diamond (`diamond.svg`): orange
  working, blue done, red blinking (900ms cycle) when it needs you, none when
  idle. `diamond.js` holds the colours and blink rule, with a test. It is
  duplicated in both mods and the copies must stay identical. The blink timer
  redraws only while an agent is blocked.
  The Trash: closing a tab that runs more than idle shells (tab close button,
  or Close in the tab's right-click menu, which sets the shared key
  `platinum.trash.close` for the tabs mod) parks its terminals with
  `terminal.park`, writes them to the shared list `platinum.trash`
  (`{id, name, space, spaceName, at, terminals: [{id, born, program, cwd}]}`),
  then closes the tab once no terminal pane is left. A tab of idle shells
  closes at once. `platinum-tabs` draws a Trash button (can, count) in the tab
  bar after Changes; it opens the tabs mod as a centred dialog
  (`props: {trash: true}`; as a popup at the right edge it never showed)
  listing the entries with Restore (`terminal.keep`, first into a new tab of
  the old space, the rest `right`), Delete (two clicks, ends that entry) and
  Empty Trash (two clicks, ends all, `terminal.kill`). Both kill only terminals still named in the list, with the same start time
  (`born`) and no pane. Entries leave the list on their own once their
  terminals end or get a pane, but not in their first 10s. `trash.js` holds
  the rules, with tests.
  Closing a space (right-click menu, then the Platinum alert, whose `share`
  prop writes `{id, kind: "space"}` to `platinum.trash.close`) parks every
  tab that needs it, then runs `space.close` once no terminal pane is left.
  Restore uses the current space when the old one is gone.
  The files mod makes each row a native drag source (`drag_paths`, absolute
  path, on the row's machine), so dropping one on a terminal pastes its path.
  Deleted files are not draggable.
  Art: `titlebar-dots.svg`, `dots-emboss.svg`, `dots-emboss-tall.svg`
  (dotted title bars), `folder-closed.svg`, `folder-open.svg`, `file.svg`,
  and `tab-left-fill.svg`, `tab-left-line.svg`, `tab-right-fill.svg`,
  `tab-right-line.svg` (14x32 tab caps). SVGs are one-colour masks tinted by
  `text_color`, so each cap is a fill layer and an outline layer.
- `platinum-prs`: Pull Requests, the bottom sidebar pane. Not a copy of a
  Herdr mod. `prs.js` is pure (no imports; `node --test prs.test.js`): the
  GraphQL query, parsing, bucketing and sorting. `main.js` runs one
  `gh api graphql` call through `sh` (PATH gets Homebrew added) at start,
  every 60s and on the refresh button, with no LLM calls. One query holds
  three searches: `author:@me`, `assignee:@me` and `review-requested:@me`.
  Archived repos are left out (`archived:false`). Approvals are distinct
  reviewers whose latest opinionated review (not a comment) is APPROVED,
  bots excluded and approvals older than the head commit's `committedDate`
  ignored. A popup menu picks 0, >= 1 or >= 2 approvals (shared key
  `prs.bucket`); a checkbox adds review-requested PRs (`prs.requested`).
  Rows show a CI dot (green, red, amber), a red warning sign for a merge
  conflict, and "draft". Clicking a row runs `open <url>`. Conflicts and CI
  failures sort first. Right-click a row for "Hide for 24 Hours", "Hide for 7
  Days" or "Remove" (until the PR closes), through `platinum-context`. Expiries
  live in `shared("prs.hidden")` as `{url: ms}`; a clean refresh prunes expired
  and closed entries. A "N hidden · Unhide" line clears them. The same menu
  starts with "Analyze...", which opens a dialog overlay of this mod (props
  `{ analyze }`, via the `{ open }` action of `platinum-context`). `analyze.js`
  is pure: it classifies each changed file by technology (extension) and
  type (code, tests, docs, fixtures, config), leaves lockfiles, generated
  files, snapshots and vendored trees out as "excluded", and sorts rows by
  share of the lines left to review (additions plus deletions). One
  `gh api --paginate repos/O/R/pulls/N/files` call feeds it. Results live
  in `shared("prs.analysis")` as `{url: {at, result}}` for one hour; a clean
  refresh prunes stale and closed entries. The dialog has tick boxes,
  Recalculate, and Copy, which puts a one-line summary of the ticked rows on
  the clipboard for Slack. Clarus the Dogcow (`clarus.png`, a click shows
  "Moof!") sits at the bottom of this pane. Art: `dots-emboss.svg`.
- `platinum-grip`: the status bar. `herdr` functions: `exec`, `focused`,
  `panes`, `run`, `settings`, `spaces`, `theme`. Runs
  `git --no-optional-locks status --porcelain=v1 -b -uno` in the focused
  folder, on the pane's machine when it is remote. `cx.timer.every(2000)` for
  the clock. Art: `split-right.svg`, `split-down.svg` (14x14, white box, 1px
  black outline, a vertical or horizontal divider) and `grip-2.svg` (14x14,
  three diagonal `#555555` lines with a white copy shifted 1px right,
  `crispEdges`). Sunken field: outer div `pr(1).pb(1)` white, inner
  `pt(1).pl(1)` `#808080`, face `surface`, 18px high. Raised button: 20x16,
  black 1px outline, radius 3, outer `pr(1).pb(1)` `#808080`, inner
  `pt(1).pl(1)` white, face `chrome`, bold 13px.

Required mod (gsydler/herdr-cria), installed in
`${HERDR_APP_HOME:-$HOME/.config/herdr-app}/mods`. The mods do not check for it.

- `cria-file-preview`: a click on a file in `platinum-files` opens it in a
  preview tab (`tab.new` with `mod` and `props` `{file, on}`).

Mods in this repo:

- `platinum-open` (needs `cria-file-preview`): the open-by-path
  dialog. Same folder layout as the other mods; no layout block needed.
- `platinum-link` (needs `cria-file-preview` and a Herdr with link handlers,
  PR 1203): `link.js` previews a Cmd-clicked local file path in a right
  split. URLs, directories, binaries and remote paths pass to the OS opener.
  `mod.json` declares `link_handlers` (a `file` rule) and `place: none`. The
  layout root lists it: `"link_handlers": ["platinum-link"]`.
  `node --test decide.test.js` covers the open-or-pass rule.
- `platinum-menu`: modified copy of Herdr's `menu` mod, the right-click menu
  for spaces, tabs and terminals. Opened by `platinum-spaces` and
  `platinum-tabs`, and by the layout root's `"terminal_menu":
  "platinum-menu"`; its `mod.json` sets the popup size and `frame: "none"`.
  A chosen item blinks three times (45ms a step, `flash.js`, tested with
  `node --test flash.test.js`) before it runs, as in Mac OS 9.
  The tab menu has "Move to <space>" and the space menu "Merge into <space>"
  (same machine only). Herdr can't move a tab across spaces, so each
  terminal is parked (`terminal.park`, it keeps running) and kept again in
  the target: the first as a tab, the rest `right` of it, so splits flatten.
  A chosen tab name is carried over, a numbered one renumbers. Herdr closes
  a space when its last tab empties, with no dialog. `move.js` plans it,
  tested with `node --test move.test.js`.
  "Move to new space" first runs `space.new`, named after the tab if it has
  a chosen name. The new space's starter tab closes once the moved tab is
  in, unless it has more than one pane.
- `platinum-new-menu`: the `+` menu, written to replace Herdr's `new-menu`,
  which a layout can't swap. Uses `knownAgents()` (installed ones only),
  `tab.new`, `space.new`. Opened by `platinum-tabs`. Blinks the chosen item
  like `platinum-menu`, with its own copy of `flash.js`.
- `platinum-worktree`: modified copy of Herdr's `worktree` mod (New, Open and
  Remove worktree dialogs). Opened by `platinum-new-menu` and
  `platinum-menu`.
- `platinum-context`: the right-click menu for rows in Files and Changes. A
  popup can't call back into a panel, so the panel passes the whole menu as
  props: `{items: [{label, icon?, enabled?, sep?, act}]}`. `act` is
  `{run: [command, args]}`, `{exec: {cmd, args, cwd, on}}`, `{copy: text}`,
  `{shared: [key, value]}` or `{dialog: {...}}`. Arrows move, Return runs.
  `icon: "split-right"` uses `platinum-grip/split-right.svg`.
- `platinum-dialog`: a Platinum alert or one-line prompt, opened by
  `platinum-context` with `{kind: "confirm" | "prompt", title, message, ok,
  danger, value, exec}`. OK runs `exec`; in a prompt, an arg that is exactly
  `"{input}"` becomes the typed text. A failure shows the first line of its
  stderr. `danger` makes Cancel the default button.
- `platinum-diff`: one file's uncommitted diff in a pane or tab, props
  `{path, root, on}`. Refreshes every 3 seconds. It repeats the diff code in
  `platinum-changes`, as mods can't import from each other.
- `platinum-minesweeper`: Minesweeper in a dialog, opened by the Mines tile
  in the `platinum-grip` control strip with `mod.open`. Rules are in
  `board.js` (no imports; `node --test board.test.js`). Beginner,
  Intermediate and Expert buttons reopen the dialog at the new size. State
  (level, sound, best times) lives in `shared("platinum.mines")`. It loads
  its icons and sounds from `mods/platinum-minesweeper/`.
- Files rows: Open in Split and Open in Tab (needs `cria-file-preview`),
  Reveal in Finder, Copy Path, Copy Relative Path, Rename…, Move to Trash….
  Changes rows: Open Diff in Split and Tab, Open File in Split and Tab, Stage,
  Unstage, Discard Changes…, Reveal in Finder, Copy Path, Copy Relative Path.
  Reveal, Rename and Trash are local only. Reads and writes go through `exec`
  (`git`, `open -R`, `osascript` for the Trash, `pbcopy`).

`keys.json` merges into the person's own: add `cmd-k` under `global` and ask
before replacing a key they use.

## Watch out

- Elements have no per-edge border colours. Bevels are nested divs with
  padding. Do not try `border_color` per side.
- Image cache is keyed by path. A changed SVG must get a new file name
  (`grip.svg` became `grip-2.svg`), or the old one shows.
- The macOS window corner is rounded and clips the bottom-right. Keep the
  grip inset (`pr(8)` on the status bar).
- Mods linked with `ln -s` do not reload on edit: run `layout.switch` to
  another layout and back. Re-running `ln -s` on an existing folder link
  makes a self-link inside it.
- The window buttons sit over the bar's left gap. `BUTTONS_GAP` (78) in
  `platinum-bar` must follow the layout's `traffic_lights`.
- There is no command to resize the window and no drag events, so the grip
  cannot drag. A terminal cols×rows readout is left out for the same
  reason: no such field exists.
- The copied mods do not follow Herdr updates.
- Programs that assume a dark terminal may be hard to read on white.
- Assumes macOS, the Geneva, Lucida Grande and Monaco fonts, and `git` on the
  path.

## Done when

- `herdr-app check mods/<name>` passes for all fifteen mods.
- After switching to a layout that hosts them, the window bar shows the
  space name between five stripes each side and the macOS buttons are clear
  of it.
- The focused pane header shows a close box, stripes, a bold centred title
  and a zoom box. A second, unfocused pane shows a plain grey title and no
  boxes.
- The active tab is `surface` with a black outline open at the bottom.
- In a git repository the status bar shows `branch ✓` or `branch ✗`; in a
  plain folder it shows no branch field.
- Split right and split down add a pane. `A+` and `A−` change the zoom
  percent shown. `⌘` and `cmd-k` open the palette.
- The clock matches the system time within a minute.
- The grip sits inside the bottom-right corner, fully visible, and a click
  maximizes or restores the window.
- The Files panel shows folder and page icons in colour. The Commit button
  in Changes is a bordered rectangle.
- The `> Preview` button opens a dialog. A pasted path, even with a stray
  newline, opens in a preview tab (Open) or a split pane (Open Split).

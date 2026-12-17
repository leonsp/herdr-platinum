// Modified copy of Herdr's shipped `tabs` mod, from the Herdr project
// (https://github.com/herdrdev/herdr), licensed under the Apache License 2.0.
// See NOTICE. Changes: Platinum grays, a black outline on the active tab, and
// larger text and controls (14px text, taller tabs and buttons), and bevelled
// push buttons. Behaviour is unchanged.
import { View, div, svg, image } from "gpui-kit";
import { h_flex, v_flex, ScrollHandle } from "gpui-base";
import { spaces, panes, terminals, run, exec, openOverlay, closeOverlay, props, theme, window, shared, setShared, layout, settings } from "herdr";
import { diamond, BLINK_MS } from "./diamond.js";
import { needsTrash, makeEntry, heldIds, prune, label as trashLabel } from "./trash.js";

// The Trash list and the request to close a tab into it, both shared keys: the
// tab's right-click menu asks here to close a tab.
const TRASH = "platinum.trash";
const CLOSE = "platinum.trash.close";
// How long a parked tab may wait for its panes to go before we stop waiting.
const PARK_WAIT = 8000;

// The Trash as it really is: what has ended or got a pane again is dropped.
// A new entry is left alone for 10s, while its terminals are still being parked.
function trashList() {
  const kept = shared(TRASH);
  const list = Array.isArray(kept) ? kept.filter((e) => e && Array.isArray(e.terminals)) : [];
  const terms = new Map(terminals().map((t) => [t.address, { born: t.created_ms ?? null, state: t.state ?? null }]));
  const paned = new Set(panes().filter((p) => p.terminal).map((p) => p.terminal));
  const clean = prune(list, terms, paned, { now: Date.now(), grace: 10000 });
  if (clean !== list || list.length !== (kept?.length ?? 0)) setShared(TRASH, clean);
  return { list: clean, terms, paned };
}

const ago = (ms) => {
  const m = Math.floor(ms / 60000);
  return m < 1 ? "just now" : m < 60 ? `${m}m ago` : m < 1440 ? `${Math.floor(m / 60)}h ago` : `${Math.floor(m / 1440)}d ago`;
};

const DARK = "#808080";
const LIGHT = "#ffffff";
const PRESSED = "#bbbbbb";
// Geneva has no bold face. Lucida Grande does, as in the status bar.
const FONT = "Lucida Grande";

// A Platinum push button: black outline, white highlight on the top and left,
// grey shadow on the bottom and right. Pressed swaps the bevel and darkens
// the face. Elements have no per-edge border colours, so the bevel is nested
// divs with padding.
function bevel(t, id, pressed, kids, onClick, small = false, tip = "") {
  const face = h_flex().h(small ? 20 : 24).when(small, el => el.w(24), el => el.px(10)).gap(6).items_center().justify_center()
    .text_size(14).font_family(FONT).font_bold().text_color(t.foreground)
    .bg(pressed ? PRESSED : t.chrome)
    .when(!pressed, el => el.hover(s => s.bg(t.hover)))
    // Extra room after the label, as a spacer: pr() on the face did not show.
    .children(small ? kids : [...kids, div().w(0).h(1).flex_none()]);
  return div().id(id).flex_none().rounded(3).border_1().border_color("#000000").bg(DARK)
    .when(Boolean(tip), el => el.tooltip(tip))
    .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
    .on_click(onClick)
    .child(div().pr(1).pb(1).rounded(2).bg(pressed ? LIGHT : DARK)
      .child(div().pt(1).pl(1).rounded(2).bg(pressed ? DARK : LIGHT).child(face)));
}

function find(node, id) {
  if (node?.id === id) return node;
  for (const child of node?.children ?? []) {
    const found = find(child, id);
    if (found) return found;
  }
  return null;
}

// Same as the agents mod: drops a status glyph, keeps a leading bracket or quote.
const clean = (s) => (s ?? "").replace(/^[^\p{L}\p{N}\p{Ps}\p{Pi}]+/u, "").replace(/^\[ [!.] \] /, "").trim();

// A tab Herdr named (unnamed, or after its program) follows its agent's live
// title, as the agents list does; a name the person gave stays.
function label(tab, lead) {
  const prog = lead?.program?.name;
  const base = tab.named ? tab.name : prog ?? "Terminal";
  if (!lead?.program?.agent) return base;
  const live = clean(lead.title);
  // clean() would strip a path's leading ~ or /: test the title with only its status glyph gone.
  const path = /^[~/]|^[A-Za-z]:\\/.test((lead.title ?? "").replace(/^[^\p{L}\p{N}~/]+/u, ""));
  const telling = live && live !== lead.terminal && live !== prog && !path && !live.includes("@") && live.toLowerCase() !== lead.program.key;
  return (tab.name === prog || !tab.named) && telling ? live : base;
}

export default class PlatinumTabs extends View {
  init(_props, cx) {
    // The Trash window is this mod drawn as a popup: no tab bar.
    if (props()?.trash) { this.confirm = false; this.putting = null; this.deleting = null; return; }
    this.pressed = null;
    this.scroll = ScrollHandle.new();
    try { this.panels = JSON.parse(localStorage.getItem("panels") ?? "{}"); } catch { this.panels = {}; }
    if (!this.panels || typeof this.panels !== "object" || Array.isArray(this.panels)) this.panels = {};
    this.swipe = { acc: 0, steps: 0, at: 0, last: 0 };
    // The blink phase of a blocked agent's diamond. Redraws only while one blinks.
    this.phase = true;
    this.blinking = false;
    // Tabs being parked, waiting for their panes to go: [{ tab, since }].
    this.closing = [];
    // Spaces being emptied the same way: [{ space, since }].
    this.closingSpaces = [];
    // A close request left from an earlier run is not ours to act on.
    this.handled = shared(CLOSE)?.at ?? 0;
    cx.timer.every(BLINK_MS, (cx) => {
      this.phase = !this.phase;
      if (this.blinking || this.closing.length || this.closingSpaces.length) cx.notify();
    });
    // The Map button shows only when the agenttrail mod is installed.
    this.map = false;
    const installed = (name) => exec("sh", ["-c", `test -d "\${HERDR_APP_HOME:-$HOME/.config/herdr-app}/mods/${name}"`])
      .then(r => r?.code === 0).catch(() => false);
    cx.spawn(async cx => {
      this.map = await installed("agenttrail");
      cx.notify();
    });
  }

  // Closes a tab. One with only idle shells closes at once. One with a running
  // program goes to the Trash: its terminals are parked (they keep running,
  // without a pane) and written down, and the tab closes once they are gone.
  closeTab(id) {
    const space = spaces().find((s) => s.tabs.some((t) => t.id === id));
    const tab = space?.tabs.find((t) => t.id === id);
    if (!tab) return;
    if (this.park(tab, space)) this.closing.push({ tab: id, since: Date.now() });
    else run("tab.close", { id });
  }

  // Closes a space. Tabs with a running program are parked in the Trash first;
  // the space closes once none of its tabs has a terminal pane left.
  closeSpace(id) {
    const space = spaces().find((s) => s.id === id);
    if (!space) return;
    let parked = false;
    for (const tab of space.tabs) parked = this.park(tab, space) || parked;
    if (parked) this.closingSpaces.push({ space: id, since: Date.now() });
    else run("space.close", { id, confirmed: true });
  }

  // Writes a tab's running terminals into the Trash and parks them. False when
  // the tab holds only idle shells and needs nothing.
  park(tab, space) {
    const id = tab.id;
    const tabPanes = panes().filter((p) => p.tab === id);
    if (!needsTrash(tabPanes)) return false;
    const now = Date.now();
    const born = new Map(terminals().map((t) => [t.address, t.created_ms ?? null]));
    const entry = makeEntry({ tab, space, panes: tabPanes, born, now, id: `${now.toString(36)}-${Math.floor(Math.random() * 1e6).toString(36)}` });
    // Written down first: a terminal is never parked that the list does not name.
    const kept = shared(TRASH);
    setShared(TRASH, [...(Array.isArray(kept) ? kept : []), entry]);
    for (const t of entry.terminals) run("terminal.park", { terminal: t.id });
    return true;
  }

  // Once a parked tab has no terminal pane left, close the tab itself. Same
  // for a space: close it when none of its tabs has one.
  finishClosing() {
    if (!this.closing.length && !this.closingSpaces.length) return;
    const now = Date.now(), all = panes();
    this.closingSpaces = this.closingSpaces.filter((c) => {
      if (now - c.since > PARK_WAIT) return false;
      const tabs = new Set(spaces().find((s) => s.id === c.space)?.tabs.map((t) => t.id));
      if (!tabs.size) return false;
      if (all.some((p) => tabs.has(p.tab) && p.terminal)) return true;
      run("space.close", { id: c.space, confirmed: true });
      return false;
    });
    this.closing = this.closing.filter((c) => {
      if (now - c.since > PARK_WAIT) return false;
      if (all.some((p) => p.tab === c.tab && p.terminal)) return true;
      if (all.some((p) => p.tab === c.tab)) run("tab.close", { id: c.tab });
      return false;
    });
  }

  // One tab per wheel notch. A touchpad or smooth-scrolling mouse sends many
  // small events per gesture: a short swipe or one smoothed notch (about
  // 25 px) switches one tab, a longer swipe keeps going a tab per 60 px, at
  // most one every 100 ms so each shows.
  wheel(e) {
    if (e.delta_lines) {
      if (e.delta_lines.y) run(e.delta_lines.y > 0 ? "tab.prev" : "tab.next");
      return;
    }
    const s = this.swipe, now = Date.now();
    // Phases often arrive only as moves (a macOS touchpad included): a pause
    // or a turn starts a new gesture.
    if (e.touch_phase === "started" || now - s.at > 250 || e.delta.y * s.acc < 0) Object.assign(s, { acc: 0, steps: 0 });
    s.at = now;
    s.acc += e.delta.y;
    const need = s.steps ? 60 : 20;
    if (Math.abs(s.acc) < need || now - s.last < 100) return;
    s.acc -= Math.sign(s.acc) * need;
    s.steps++;
    s.last = now;
    run(e.delta.y > 0 ? "tab.prev" : "tab.next");
  }

  // The side panel is remembered per space: switching shows that space's choice
  // (closed if it never had one), and opening or closing it records it.
  syncPanel(space, panel, body, enabled) {
    if (!space || !panel) return;
    const now = panel.hidden ? null : body?.active ?? null;
    if (space.id !== this.space) {
      const first = this.space === undefined;
      this.space = space.id; this.pending = null;
      if (!(first && !(space.id in this.panels))) {
        const stored = this.panels[space.id] ?? null, want = enabled.includes(stored) ? stored : null;
        if (want !== now) {
          this.pending = { want, until: Date.now() + 1000 };
          if (want) { run("layout.select", { stack: "panel-body", child: want }); run("layout.show", { id: "panel" }); }
          else run("layout.hide", { id: "panel" });
          return;
        }
      }
    }
    // Until the restore lands (or something else won), the old state isn't a choice.
    if (this.pending) {
      if (this.pending.want !== now && Date.now() < this.pending.until) return;
      this.pending = null;
    }
    if (this.panels[space.id] === now) return;
    this.panels[space.id] = now;
    localStorage.setItem("panels", JSON.stringify(this.panels));
  }

  // Delete ends the programs of one entry and takes it off the list. Only the
  // terminals still held (heldIds); one still being parked stays listed.
  deleteEntry(entry) {
    const { list, terms, paned } = trashList();
    const ids = new Set(heldIds(entry, terms, paned));
    for (const id of ids) run("terminal.kill", { terminal: id });
    this.drop(entry, ids);
  }

  // Takes terminals out of an entry, and the entry off the list when none are
  // left. Read fresh: the list may have changed while a restore slept.
  drop(entry, ids) {
    const { list } = trashList();
    setShared(TRASH, list.flatMap((e) => {
      if (e.id !== entry.id) return [e];
      const left = e.terminals.filter((t) => !ids.has(t.id));
      return left.length ? [{ ...e, terminals: left }] : [];
    }));
  }

  // Restore: the tab's terminals get panes again, in a tab of the space they
  // came from, or of the current space when that one is gone. The first goes to a new tab, the rest beside it. The entry
  // leaves the list by itself once its terminals have panes (trashList).
  putAway(entry, cx) {
    if (this.putting) return;
    const { terms, paned } = trashList();
    const ids = heldIds(entry, terms, paned);
    if (!ids.length) return;
    this.putting = entry.id;
    cx.notify();
    cx.spawn(async (cx) => {
      try {
        const there = spaces().find((s) => s.id === entry.space);
        if (there && !there.active) { run("space.select", { id: there.id }); await cx.sleep(250); }
        run("terminal.keep", { terminal: ids[0], place: "tab" });
        for (const id of ids.slice(1)) { await cx.sleep(400); run("terminal.keep", { terminal: id, place: "right" }); }
        await cx.sleep(300);
        // Off the list now, not at the next prune: the 10s grace would keep a
        // tab restored soon after it was closed.
        this.drop(entry, new Set(ids));
      } finally {
        this.putting = null;
        cx.notify();
      }
    });
  }

  // Empty Trash ends the programs in it. Only terminals this Trash parked, and
  // only while they are still those and still without a pane (heldIds).
  emptyTrash() {
    const { list, terms, paned } = trashList();
    for (const e of list) for (const id of heldIds(e, terms, paned)) run("terminal.kill", { terminal: id });
    setShared(TRASH, []);
    closeOverlay(props()?.overlay);
  }

  trashWindow() {
    const t = theme(), { list } = trashList(), now = Date.now();
    const button = (id, text, action, enabled = true, danger = false) => div().id(id).flex_none().rounded(3).border_1().border_color(enabled ? "#000000" : "#808080").bg("#808080")
      .when(enabled, (el) => el.on_click(action))
      .child(div().pr(1).pb(1).rounded(2).bg("#808080").child(div().pt(1).pl(1).rounded(2).bg("#ffffff")
        .child(div().h(22).px(12).flex().items_center().justify_center().bg(t.chrome).text_size(14).font_family(FONT).font_bold()
          .text_color(enabled ? (danger ? "#cc0000" : "#000000") : "#808080").when(enabled, (el) => el.hover((s) => s.bg(t.hover))).child(text))));
    const row = (e) => h_flex().id(`trash-${e.id}`).h(46).flex_none().px(10).gap(8).items_center().border_b(1).border_color("#bbbbbb")
      .child(v_flex().flex_1().min_w(0)
        .child(div().truncate().text_size(14).font_family(FONT).font_bold().text_color("#000000").child(e.name))
        .child(div().truncate().text_size(14).font_family(FONT).text_color("#444444")
          .child(`${trashLabel(e)} · ${e.spaceName ?? ""} · ${ago(now - e.at)}${e.terminals.length > 1 ? ` · ${e.terminals.length} terminals` : ""}`)))
      .child(button(`away-${e.id}`, this.putting === e.id ? "Restoring…" : "Restore", (_e, cx) => this.putAway(e, cx), !this.putting))
      // Delete ends the programs, so it takes a second click.
      .child(button(`del-${e.id}`, this.deleting === e.id ? "End it?" : "Delete", (_e, cx) => {
        if (this.deleting === e.id) { this.deleting = null; this.deleteEntry(e); } else this.deleting = e.id;
        cx.notify();
      }, !this.putting, this.deleting === e.id));
    const ending = list.reduce((n, e) => n + e.terminals.length, 0);
    const body = list.length
      ? v_flex().id("trash-list").flex_1().min_h(0).overflow_y_scroll().children(list.map(row))
      : div().flex_1().flex().items_center().justify_center().text_size(14).font_family(FONT).text_color("#444444").child("The Trash is empty.");
    const win = v_flex().size_full().bg("#dddddd").border_1().border_color("#000000")
      .child(div().h(30).flex_none().px(10).flex().items_center().text_size(14).font_family(FONT).font_bold().text_color("#000000").child("Trash"))
      .child(div().h(1).flex_none().bg("#808080"))
      .child(body)
      .child(h_flex().h(42).flex_none().px(10).gap(8).items_center().justify_end().border_t(1).border_color("#808080")
        .when(this.confirm, (el) => el.child(div().flex_1().min_w(0).truncate().text_size(14).font_family(FONT).text_color("#000000").child(`End ${ending} ${ending === 1 ? "program" : "programs"}?`)))
        .when(this.confirm, (el) => el.child(button("trash-no", "Cancel", (_e, cx) => { this.confirm = false; cx.notify(); })))
        .child(button("trash-empty", this.confirm ? "Empty" : "Empty Trash", (_e, cx) => {
          if (this.confirm) return this.emptyTrash();
          this.confirm = true;
          cx.notify();
        }, list.length > 0 && !this.putting, this.confirm)));
    // The drop shadow is a dark block offset 3px down and right, behind.
    return div().relative().size_full()
      .child(div().absolute().top(3).left(3).right(0).bottom(0).bg("#00000066"))
      .child(div().absolute().top(0).left(0).right(3).bottom(3).child(win));
  }

  render() {
    if (props()?.trash) return this.trashWindow();
    const t = theme();
    const space = spaces().find(p => p.active);
    const shown = space?.tabs ?? [];
    this.blinking = false;
    const ask = shared(CLOSE);
    if (ask?.at > this.handled) {
      this.handled = ask.at;
      if (ask.kind === "space") this.closeSpace(ask.id); else this.closeTab(ask.id);
    }
    this.finishClosing();
    const active = shown.findIndex(tab => tab.active);
    const selected = shown[active]?.id;
    if (selected !== this.selected || active !== this.selectedIndex) {
      this.selected = selected;
      this.selectedIndex = active;
      if (active >= 0) this.scroll.scroll_to_item(active);
    }
    const stop = (_e, cx) => cx.stop_propagation();
    const button = (id, label, action) => div().id(id).size(30).flex_none().flex().items_center().justify_center().rounded(6).text_size(18).text_color(t.dim).hover(s => s.bg(t.hover).text_color(t.foreground))
      .on_mouse_down("left", stop).on_click(action).child(label);
    // SVGs are masks tinted by text_color, so the fill and the outline are
    // two layers.
    const cap = (side, color) => div().relative().w(14).h(32).flex_none()
      .child(svg(`mods/platinum-tabs/tab-${side}-fill.svg`).w(14).h(32).text_color(color))
      .child(svg(`mods/platinum-tabs/tab-${side}-line.svg`).absolute().inset_0().w(14).h(32).text_color("#000000"));
    // The + is a small inactive tab after the last one, as in Platinum.
    const plus = h_flex().id("tab-new").tooltip("New tab or terminal").h(32).items_center().flex_none()
      .on_mouse_down("left", stop)
      .on_click(() => openOverlay({ mod: "platinum-new-menu", kind: "popup", width: 250, height: 300, frame: "none" }))
      .child(cap("left", PRESSED))
      .child(h_flex().h_full().px(2).items_center().justify_center().border_t(1).border_color("#000000").bg(PRESSED)
        .text_size(16).font_family(FONT).font_bold().text_color(t.foreground).child("+"))
      .child(cap("right", PRESSED));
    const item = (c, i) => {
      const lead = panes().find(p => p.tab === c.id && p.program?.agent) ?? panes().find(p => p.tab === c.id);
      const program = lead?.program;
      const name = label(c, lead);
      const dia = diamond(c.status, this.phase);
      if (c.status === "blocked") this.blinking = true;
      // Slanted caps (SVG) on each side of a flat body, as in Mac OS 9
      // Platinum tab panels. The active tab is the pane colour, the others
      // are a darker grey.
      const face = c.active ? t.surface : PRESSED;
      const body = h_flex().h_full().px(2).gap(8).items_center().flex_none()
        .text_size(14).font_family(FONT).font_bold()
        .border_t(1).border_color("#000000").bg(face).text_color(t.foreground)
        .when(Boolean(program?.icon), el => el.child(program.tint ? svg(program.icon).size(16).text_color(t.muted) : image(program.icon).size(16)))
        .child(div().max_w(170).truncate().child(c.zoomed ? `${name} Z` : name))
        // Lit off, a blank spacer: the diamond's outline would still show.
        .when(Boolean(dia), el => el.child(dia.visible
          ? svg("mods/platinum-tabs/diamond.svg").size(10).flex_none().text_color(dia.color)
          : div().size(10).flex_none()))
        .when(c.active, el => el.child(div().id(`close-${c.id}`).text_color(t.dim).on_mouse_down("left", stop).on_click((_e, cx) => { cx.stop_propagation(); this.closeTab(c.id); }).child(svg("mods/pane/close.svg").size(12))));
      return h_flex().id(`tab-${c.id}`).tooltip(String(name)).relative().h(32).items_center().flex_none()
        // A rename or status dot on this or an earlier tab can push the active one out.
        .when(i <= active, el => el.on_size_change((_size, cx) => { this.scroll.scroll_to_item(active); cx.notify(); }))
        .on_mouse_down("left", (e, cx) => { cx.stop_propagation(); this.pressed = i; if (e.click_count === 2) run("tab.rename", { id: c.id }); })
        .on_mouse_up("left", () => {
          const from = this.pressed; this.pressed = null;
          if (from !== null && from !== i) run("tab.move", { id: shown[from].id, index: space.tabs.findIndex(x => x.id === c.id) + 1 });
          else run("tab.select", { id: c.id });
        })
        .on_mouse_down("right", (_e, cx) => { cx.stop_propagation(); openOverlay({ mod: "platinum-menu", kind: "popup", width: 210, height: 100, frame: "none", props: { tab: "tab", target: { id: c.id, space: space.id } } }); })
        .child(cap("left", face))
        .child(body)
        .child(cap("right", face));
    };
    const root = layout(), sidebar = find(root, "sidebar"), w = window();
    // Old saved rails and a dragged-narrow sidebar can be smaller than the window buttons.
    const lightsPadding = w?.platform === "macos" && w.titlebar === "none" && !w.fullscreen && root?.traffic_lights
      ? Math.max(10, (root.traffic_lights[0] + 64) / settings().zoom - (sidebar?.hidden ? 0 : sidebar?.size?.px ?? 0))
      : 10;
    const panel = find(root, "panel"), body = find(root, "panel-body");
    const enabled = shared("workspace.panels") ?? ["files", "changes"];
    const trashCount = trashList().list.length;
    this.syncPanel(space, panel, body, enabled);
    const panelButton = (id, label, icon, tip) => {
      const on = panel && !panel.hidden && body?.active === id;
      return bevel(t, `panel-${id}`, Boolean(on), [svg(icon).size(16), label], () => {
        if (on) run("layout.hide", { id: "panel" });
        else { run("layout.select", { stack: "panel-body", child: id }); run("layout.show", { id: "panel" }); }
      }, false, tip);
    };
    return h_flex().size_full().min_w(0).px(10).pl(lightsPadding).gap(3).items_center().bg(t.chrome)
      .on_mouse_up("left", () => { this.pressed = null; })
      .on_scroll_wheel(e => this.wheel(e))
      .child(h_flex().id("tab-scroll").flex_1().min_w(0).h_full().items_end().gap(0).overflow_x_scrollbar().track_scroll(this.scroll)
        .on_size_change((_size, cx) => { if (active >= 0) { this.scroll.scroll_to_item(active); cx.notify(); } })
        .children([...shown.map(item), plus]))
      .child(bevel(t, "tab-open", false, [">", "Preview"], () => openOverlay({ mod: "platinum-open", kind: "dialog", width: 463, height: 187, frame: "none" }), false, "Open a file by path"))
      .when(this.map, el => el.child(bevel(t, "tab-map", false, [svg("mods/platinum-tabs/compass.svg").size(16), "Map"], () => run("pane.split", { direction: "right", mod: "agenttrail" }), false, "Show the Agenttrail map")))
      .when(enabled.includes("files"), el => el.child(panelButton("files", "Files", "mods/files/file.svg", "Browse files")))
      .when(enabled.includes("changes"), el => el.child(panelButton("changes", "Changes", "mods/changes/changes.svg", "Review git changes")))
      .child(bevel(t, "tab-trash", false, [svg("mods/platinum-tabs/trash.svg").size(16), trashCount ? `Trash ${trashCount}` : "Trash"], () => {
        const rows = Math.min(Math.max(trashCount, 1), 6);
        // A dialog: a popup this wide at the window's right edge never showed.
        openOverlay({ mod: "platinum-tabs", kind: "dialog", width: 443, height: 87 + rows * 46, frame: "none", props: { trash: true } });
      }, false, trashCount ? `${trashCount} closed ${trashCount === 1 ? "tab" : "tabs"} still running` : "Trash is empty"))
      .when(w?.buttons, el => el.child(button("minimize", w.platform === "windows" ? svg("mods/tabs/win-min.svg").size(16) : "−", () => run("window.minimize")))
        .child(button("maximize", w.platform === "windows" ? svg(`mods/tabs/${w.maximized ? "win-restore" : "win-max"}.svg`).size(16) : "□", () => run("window.maximize")))
        .child(button("close-window", w.platform === "windows" ? svg("mods/tabs/win-close.svg").size(16) : svg("mods/pane/close.svg").size(13), () => run("window.close"))));
  }
}

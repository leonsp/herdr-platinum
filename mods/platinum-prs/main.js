// Pull Requests: your open PRs (authored or assigned, and optionally
// review-requested) by approval count, with CI, conflict and draft marks.
// One `gh api graphql` call per refresh. No LLM calls. Styled after the
// Platinum Agents mod.

import { View, div, image } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { exec, theme, shared, setShared, openOverlay, closeOverlay, props, layout } from "herdr";
import {
  buildQuery, fromExec, visible, sortPrs, BUCKETS,
  hide, withoutHidden, countHidden, prune, rowTooltip, DAY,
} from "./prs.js";
import {
  FILES_CMD, repoAndNumber, fromExec as filesFromExec, summarize, fresh,
  store, prune as pruneAnalysis, summaryLine, pct,
} from "./analyze.js";

const REFRESH_MS = 60000;
// A GUI app's PATH lacks Homebrew, where gh usually lives.
const GH = 'PATH="$PATH:/opt/homebrew/bin:/usr/local/bin"; gh api graphql -f query="$1"';
const CI_COLOR = { pass: "#339933", fail: "#cc2222", pending: "#cc9900" };
const FONT = "Lucida Grande";
// Zebra stripes, as in the Finder's list view: every other row is lighter.
const STRIPE = "#e9e9e9";
// The popup button is narrow, since the checkbox shares its line.
const SHORT = { zero: "0", one: "≥ 1", two: "≥ 2" };

function find(node, id) {
  if (node?.id === id) return node;
  for (const child of node?.children ?? []) {
    const found = find(child, id);
    if (found) return found;
  }
  return null;
}

const narrow = () => (find(layout(), "sidebar")?.size?.px ?? Infinity) < 160;

// Platinum push button: black outline, white top-left, grey bottom-right.
// The caller adds the id, tooltip and click.
const bevelBox = (t, kid) => div().flex_none().rounded(3).border_1().border_color("#000000").bg("#808080")
  .child(div().pr(1).pb(1).rounded(2).bg("#808080").child(div().pt(1).pl(1).rounded(2).bg("#ffffff")
    .child(div().w(20).h(16).flex().items_center().justify_center().bg(t.chrome).hover((s) => s.bg(t.hover)).child(kid))));

// Raised 2px bevel: white top and left, grey bottom and right.
const raised = (kid) => div().size_full().bg("#808080").pr(1).pb(2)
  .child(div().size_full().bg("#ffffff").pt(2).pl(2).child(kid));

const bucketOf = () => BUCKETS.find((b) => b.id === shared("prs.bucket")) ?? BUCKETS[0];
const wantsRequested = () => shared("prs.requested") === true;
const hiddenMap = () => shared("prs.hidden") ?? {};
const analysisCache = () => shared("prs.analysis") ?? {};
const count = (x) => x.toLocaleString("en-US");

// Platinum push button: black outline, white top-left, grey bottom-right.
const pushButton = (t, id, text, action) =>
  div().flex_none().p(3).child(
    div().id(id).rounded(3).border_1().border_color("#000000").bg("#808080").cursor_pointer()
      .on_click(action)
      .child(div().pr(1).pb(1).rounded(2).bg("#808080").child(div().pt(1).pl(1).rounded(2).bg("#ffffff")
        .child(div().h(22).px(14).flex().items_center().justify_center().bg(t.chrome).hover((s) => s.bg(t.hover))
          .text_size(14).font_family(FONT).font_bold().text_color("#000000").child(text)))));

export default class Prs extends View {
  init(_props, cx) {
    if (props()?.menu) return;
    if (props()?.analyze) return this.initAnalyze(cx);
    this.prs = null;
    this.error = null;
    this.busy = false;
    this.moof = false;
    this.refresh(cx);
    cx.timer.every(REFRESH_MS, (cx) => this.refresh(cx));
  }

  // Keeps the last good list when gh fails or GitHub reports errors.
  refresh(cx) {
    if (this.busy) return;
    this.busy = true;
    cx.notify();
    cx.spawn(async (cx) => {
      try {
        const { prs, error } = fromExec(await exec("sh", ["-c", GH, "prs", buildQuery()]));
        if (prs) {
          this.prs = prs;
          // Partial results would drop entries for PRs that are only missing.
          const kept = error ? hiddenMap() : prune(hiddenMap(), prs);
          if (Object.keys(kept).length !== Object.keys(hiddenMap()).length) setShared("prs.hidden", kept);
          const cache = analysisCache();
          const trimmed = error ? cache : pruneAnalysis(cache, prs.map((p) => p.url));
          if (Object.keys(trimmed).length !== Object.keys(cache).length) setShared("prs.analysis", trimmed);
        }
        this.error = error ? error.slice(0, 120) : null;
      } catch (e) {
        this.error = `gh failed: ${String(e?.message ?? e)}`.slice(0, 120);
      } finally {
        this.busy = false;
        cx.notify();
      }
    });
  }

  // The bucket popup: a Mac OS 9 menu, black outline, grey face, blue
  // selection with white text, a check mark for the current choice.
  menu(t) {
    const on = bucketOf().id;
    const rows = BUCKETS.map((b) => h_flex()
      .id(`bucket-${b.id}`)
      .h(22).px(10).gap(8).items_center()
      .text_size(14).font_family(FONT).font_bold().text_color("#000000")
      .hover((el) => el.bg("#3366aa").text_color("#ffffff"))
      .on_click(() => {
        setShared("prs.bucket", b.id);
        closeOverlay(props().overlay);
      })
      .child(div().w(12).flex_none().child(b.id === on ? "✓" : ""))
      .child(div().flex_1().child(b.label)));
    const title = div().h(22).px(10).flex().items_center().text_size(14).font_family(FONT).font_bold().text_color("#808080").child("Show PRs with");
    // The drop shadow is a dark block offset 2px down and right, behind.
    return div().relative().w_full().child(div().absolute().top(2).left(2).right(0).bottom(0).bg("#00000066")).child(
      div().relative().mr(2).mb(2).border(1).border_color("#000000").bg("#808080").pr(1).pb(1).child(
        div().bg("#ffffff").pt(1).pl(1).child(
          v_flex().w_full().py(2).bg("#dddddd")
            .child(title)
            .child(v_flex().px(2).py(2).child(div().h(1).bg("#808080")).child(div().h(1).bg("#ffffff")))
            .children(rows))));
  }

  // The bucket popup button: bevelled face, label, a black triangle at the right.
  popupButton(t) {
    return div().id("pr-bucket").flex_1().min_w(0).cursor_pointer()
      .rounded(3).border_1().border_color("#000000").bg("#808080")
      .on_click(() => openOverlay({ mod: "platinum-prs", kind: "popup", width: 202, height: 124, frame: "none", props: { menu: true } }))
      .tooltip(`Showing PRs with ${bucketOf().label}. Click to change.`)
      .child(div().pr(1).pb(1).rounded(2).bg("#808080").child(div().pt(1).pl(1).rounded(2).bg("#ffffff")
        .child(h_flex().h(20).px(8).gap(6).items_center().bg(t.chrome).hover((s) => s.bg(t.hover))
          .text_size(13).font_family(FONT).font_bold().text_color(t.foreground)
          .child(div().flex_1().truncate().child(SHORT[bucketOf().id]))
          .child(div().flex_none().text_size(10).child("▼")))));
  }

  // A Platinum checkbox: square, black outline, white face, a check when on.
  checkbox(t) {
    const on = wantsRequested();
    return h_flex().id("pr-requested").flex_none().gap(6).items_center().cursor_pointer()
      .on_click((_e, cx) => {
        setShared("prs.requested", !on);
        cx.notify();
      })
      .child(div().w(14).h(14).flex_none().border_1().border_color("#000000").bg("#ffffff")
        .flex().items_center().justify_center().text_size(12).font_bold().text_color("#000000")
        .child(on ? "✓" : ""))
      .child(div().text_size(13).font_family(FONT).font_bold().text_color(t.foreground).child("Review requested"));
  }

  // The right-click menu: analyze this PR, or hide it for a while, or until
  // it closes.
  rowMenu(p) {
    const to = (ms) => ({ shared: ["prs.hidden", hide(hiddenMap(), p.url, ms)] });
    const target = repoAndNumber(p.url);
    const items = [
      ...(target ? [{
        label: "Analyze...",
        act: { open: { mod: "platinum-prs", kind: "dialog", width: 460, height: 340, frame: "none",
          props: { analyze: { url: p.url, ...target, title: p.title } } } },
      }] : []),
      { label: "Hide for 24 Hours", sep: Boolean(target), act: to(DAY) },
      { label: "Hide for 7 Days", act: to(7 * DAY) },
      { label: "Remove", sep: true, act: to(Infinity) },
    ];
    // Each separator row is 6px high.
    const seps = items.filter((it) => it.sep).length;
    openOverlay({ mod: "platinum-context", kind: "popup", width: 200, height: items.length * 22 + seps * 6 + 14, frame: "none", props: { items } });
  }

  row(t, p, n = 0) {
    const short = p.repo.split("/").pop();
    return h_flex().id(`pr-${p.url}`)
      .h(26).flex_none().pl(8).pr(8).gap(6).items_center().cursor_pointer()
      .text_size(13).font_family(FONT).font_bold().text_color(t.foreground)
      .bg(n % 2 ? STRIPE : t.chrome)
      .hover((s) => s.bg(t.selected))
      .tooltip(rowTooltip(p))
      .on_click(() => { exec("open", [p.url]).catch(() => {}); })
      .on_mouse_down("right", (_e, cx) => { cx.stop_propagation(); this.rowMenu(p); })
      .child(div().w(14).flex_none().flex().items_center().justify_center()
        .when(p.ci !== "none", (el) => el.child(div().size(10).rounded(5).bg(CI_COLOR[p.ci]))))
      .child(div().w(14).flex_none().text_size(13).text_color("#cc2222").child(p.conflict ? "⚠" : ""))
      .child(div().flex_1().min_w(0).truncate().child(`${short}#${p.number} ${p.title}`))
      .when(p.draft, (el) => el.child(div().flex_none().text_color(t.dim).child("draft")));
  }

  // Clarus the Dogcow: a click shows "Moof!" for a moment.
  clarus(t) {
    return div().flex_none().h(110).relative().bg(t.chrome)
      .child(div().id("clarus").absolute().bottom(4).right(10).cursor_pointer()
        // The top row of the picture is transparent; clip it, as its edge
        // draws a faint line.
        .child(div().w(128).h(104).overflow_hidden().child(image("mods/platinum-prs/clarus.png").w(128).h(106).flex_none().mt(-2)))
        .on_click((_e, cx) => {
          this.moof = true;
          cx.notify();
          this.moofTimer?.cancel?.();
          this.moofTimer = cx.timer.after(1500, (cx) => {
            this.moof = false;
            cx.notify();
          });
        }))
      .when(this.moof, (el) => el.child(
        div().absolute().top(0).right(120).px(10).h(22).flex().items_center().rounded(11)
          .bg("#ffffff").border_1().border_color("#000000")
          .font_family(FONT).font_bold().text_size(14).text_color("#dd2211")
          .child("Moof!")));
  }

  // The Analyze dialog. Shows the cached result when it is under an hour
  // old, otherwise fetches. All rows start ticked; Copy takes the ticked ones.
  initAnalyze(cx) {
    const { url } = props().analyze;
    const entry = analysisCache()[url];
    this.result = null;
    this.at = 0;
    this.error = null;
    this.busy = false;
    this.copied = false;
    this.ticked = new Set();
    this.handle = cx.focus_handle();
    this.handle.focus();
    if (fresh(entry)) this.show(entry.result, entry.at);
    else this.analyze(cx);
  }

  show(result, at) {
    this.result = result;
    this.at = at;
    this.ticked = new Set(result.rows.map((r) => r.key));
  }

  // On failure the last result stays and the error shows beside it.
  analyze(cx) {
    if (this.busy) return;
    const { url, repo, number } = props().analyze;
    this.busy = true;
    this.error = null;
    cx.notify();
    cx.spawn(async (cx) => {
      try {
        const { files, partial, error } = filesFromExec(
          await exec("sh", ["-c", FILES_CMD, "files", repo, String(number)]));
        if (files) {
          const result = summarize(files, partial);
          setShared("prs.analysis", store(analysisCache(), url, result));
          this.show(result, Date.now());
        } else {
          this.error = error.slice(0, 120);
        }
      } catch (e) {
        this.error = `gh failed: ${String(e?.message ?? e)}`.slice(0, 120);
      } finally {
        this.busy = false;
        cx.notify();
      }
    });
  }

  copy(cx) {
    if (!this.result) return;
    const line = summaryLine(this.result, this.result.rows.map((r) => r.key).filter((k) => this.ticked.has(k)));
    exec("sh", ["-c", 'printf %s "$1" | pbcopy', "copy", line]).catch(() => {});
    this.copied = true;
    cx.notify();
    this.copyTimer?.cancel?.();
    this.copyTimer = cx.timer.after(1500, (cx) => {
      this.copied = false;
      cx.notify();
    });
  }

  analyzeRow(t, r) {
    const on = this.ticked.has(r.key);
    return h_flex().id(`an-${r.key}`).h(24).flex_none().gap(8).items_center().cursor_pointer()
      .on_click((_e, cx) => {
        if (on) this.ticked.delete(r.key); else this.ticked.add(r.key);
        cx.notify();
      })
      .child(div().w(14).h(14).flex_none().border_1().border_color("#000000").bg("#ffffff")
        .flex().items_center().justify_center().text_size(12).font_bold().text_color("#000000")
        .child(on ? "✓" : ""))
      .child(div().flex_1().min_w(0).truncate().child(`${r.tech} · ${r.type}`))
      .child(div().w(44).flex_none().flex().justify_end().font_bold().child(pct(r.share)))
      .child(div().w(64).flex_none().flex().justify_end().text_color("#444444").child(count(r.lines)));
  }

  analyzeDialog(t) {
    const { repo, number, title } = props().analyze;
    const s = this.result;
    const mins = Math.floor((Date.now() - this.at) / 60000);
    const age = mins < 1 ? "just now" : `${mins} min ago`;
    const dialog = v_flex().id("pr-analyze").track_focus(this.handle)
      .on_key_down((e, cx) => {
        if (e.key === "escape") { closeOverlay(props().overlay); cx.stop_propagation(); }
      })
      .size_full().px(18).pt(14).pb(12).gap(8).bg("#dddddd").border_1().border_color("#000000")
      .text_size(13).font_family(FONT).text_color("#000000")
      .child(div().font_bold().text_size(14).truncate().child(`Analyze: ${repo.split("/").pop()}#${number} ${title}`))
      .when(Boolean(s), (el) => el.child(div().text_color("#444444")
        .child(`+${count(s.additions)} −${count(s.deletions)} · ${count(s.changed)} changed · ${count(s.review)} to review`)))
      .when(!s && this.busy, (el) => el.child(div().text_color("#444444").child("Analyzing…")))
      // The scroll element is sized by a wrapper, as in the pane's PR list.
      .child(div().flex_1().min_h(0).bg("#ffffff").border_1().border_color("#808080")
        .child(v_flex().id("an-rows").size_full().min_h(0).px(8).py(4)
          .overflow_y_scrollbar().mode("always")
          .when(Boolean(s) && s.review === 0, (el) => el.child(div().py(4).text_color("#444444").child("Nothing to review")))
          .children(s ? s.rows.map((r) => this.analyzeRow(t, r)) : [])))
      .when(Boolean(s) && s.excluded > 0, (el) => el.child(div().text_color("#444444")
        .child(`Excluded (lockfiles, generated): ${count(s.excluded)} lines`)))
      .when(Boolean(s) && s.partial, (el) => el.child(div().text_color("#444444")
        .child("Partial result: GitHub lists only the first 3000 files.")))
      .when(Boolean(this.error), (el) => el.child(div().text_color("#cc2222").child(this.error)))
      .child(h_flex().items_center().gap(4)
        .child(div().flex_1().text_size(12).text_color("#444444")
          .child(this.busy ? "working…" : s ? `Cached ${age}` : ""))
        .child(pushButton(t, "an-recalc", "Recalculate", (_e, cx) => this.analyze(cx)))
        .child(pushButton(t, "an-copy", this.copied ? "Copied" : "Copy", (_e, cx) => this.copy(cx)))
        .child(pushButton(t, "an-close", "Close", () => closeOverlay(props().overlay))));
    // The drop shadow is a dark block offset 3px down and right, behind.
    return div().relative().size_full()
      .child(div().absolute().top(3).left(3).right(0).bottom(0).bg("#00000066"))
      .child(div().absolute().top(0).left(0).right(3).bottom(3).child(dialog));
  }

  render(cx) {
    const t = theme();
    if (props()?.menu) return this.menu(t);
    if (props()?.analyze) return this.analyzeDialog(t);
    if (narrow()) return v_flex().size_full().min_h(0).bg(t.chrome).border_t(1).border_color(t.border);
    const hidden = hiddenMap();
    const shown = this.prs ? visible(this.prs, bucketOf().id, wantsRequested()) : [];
    const list = sortPrs(withoutHidden(shown, hidden));
    const nHidden = countHidden(shown, hidden);
    return v_flex().size_full().min_h(0).bg(t.chrome).border_t(1).border_color(t.border).text_size(14)
      .child(div().flex_none().h(32).child(raised(h_flex()
        .relative().overflow_hidden().size_full().items_center()
        .child(image("mods/platinum-prs/dots-emboss.svg").absolute().top(0).left(0).w(640).h(36))
        .child(div().w(26).flex_none())
        .child(div().flex_1())
        .child(div().px(10).h(20).flex().items_center().bg(t.chrome).font_family(FONT).font_bold().text_size(14).text_color(t.foreground).child("Pull Requests"))
        .child(div().flex_1())
        .child(bevelBox(t, div().text_size(13).text_color(t.foreground).child(this.busy ? "…" : "↻"))
          .id("pr-refresh").mr(6).on_click((_e, cx) => this.refresh(cx)).tooltip("Refresh")))))
      .child(h_flex().flex_none().h(30).px(8).gap(10).items_center().child(this.popupButton(t)).child(this.checkbox(t)))
      .when(Boolean(this.error), (el) => el.child(div().flex_none().px(8).py(2).text_size(13).text_color("#cc2222").child(this.error)))
      .when(nHidden > 0, (el) => el.child(h_flex().id("pr-unhide").flex_none().px(8).py(2).gap(4).cursor_pointer()
        .text_size(13).font_family(FONT).text_color(t.dim)
        .on_click(() => setShared("prs.hidden", {}))
        .tooltip("Unhide every hidden pull request")
        .child(`${nHidden} hidden ·`).child(div().text_color(t.foreground).font_bold().child("Unhide"))))
      .child(div().flex_1().min_h(0).child(v_flex().id("pr-list").size_full().min_h(0).bg(t.chrome).overflow_y_scrollbar().mode("always")
        .when(!this.prs && !this.error, (el) => el.child(div().px(12).py(6).text_size(13).text_color(t.dim).child("Loading…")))
        .when(Boolean(this.prs) && list.length === 0, (el) => el.child(div().px(12).py(6).text_size(13).text_color(t.dim).child("No pull requests")))
        .children(list.map((p, i) => this.row(t, p, i)))))
      .child(this.clarus(t));
  }
}

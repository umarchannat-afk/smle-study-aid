/**
 * Playwright drivers for activity types: mechanism, hotspots, causeEffect, timeline, pathway, beforeAfter,
 * labeling, keywordSentence, sorting, decisionTree, virtualLab, identification.
 *
 * Contract: the activity is already started inside `root` (= [data-testid="activity-<type>"]).
 *  - correct(): one correct scored action (score increases)
 *  - wrong():   one wrong action -> [data-testid="act-feedback"][data-kind="wrong"]
 *  - finish():  drives the activity until [data-testid="act-complete"] appears
 * Every driver is state-aware: it continues a half-played activity and restarts a completed one.
 */
import type { Page, Locator } from "@playwright/test";

type Fn = (page: Page, root: Locator, a: any) => Promise<void>; // eslint-disable-line @typescript-eslint/no-explicit-any
type Driver = { correct: Fn; wrong: Fn; finish?: Fn };

const norm = (s: unknown) => String(s ?? "").trim().toLowerCase().replace(/\s+/g, " ");
const tid = (root: Locator, id: string) => root.locator(`[data-testid="${id}"]`);
const pre = (root: Locator, prefix: string, extra = "") => root.locator(`[data-testid^="${prefix}"]${extra}`);

async function vis(l: Locator) {
  return (await l.count()) > 0 && (await l.first().isVisible());
}
async function clickIf(l: Locator) {
  if (await vis(l)) {
    await l.first().click();
    return true;
  }
  return false;
}
async function isComplete(root: Locator) {
  return (await root.getAttribute("data-complete")) === "true";
}
/** restart a completed activity so there is something left to do */
async function fresh(root: Locator) {
  if (await isComplete(root)) await root.getByTestId("act-restart").click();
}
async function restart(root: Locator) {
  await root.getByTestId("act-restart").click();
}
async function untilComplete(root: Locator, step: () => Promise<void>, max = 80) {
  for (let i = 0; i < max && !(await isComplete(root)); i++) await step();
  if (!(await isComplete(root))) throw new Error("activity did not complete");
}

const RIGHT = '[data-correct="true"]';
const NOT_RIGHT = ':not([data-correct="true"])';

/* ------------------------------- mechanism ------------------------------- */
async function mechPrep(root: Locator) {
  await clickIf(tid(root, "mech-quiz-start"));
  await clickIf(tid(root, "mech-continue"));
}
const mechanism: Driver = {
  correct: async (_p, root) => {
    await fresh(root);
    await mechPrep(root);
    await pre(root, "mech-opt-", `${RIGHT}:enabled`).first().click();
  },
  wrong: async (_p, root) => {
    await fresh(root);
    await mechPrep(root);
    await pre(root, "mech-opt-", `${NOT_RIGHT}:enabled`).first().click();
  },
  finish: async (_p, root) => {
    await untilComplete(root, async () => {
      await mechPrep(root);
      await pre(root, "mech-opt-", `${RIGHT}:enabled`).first().click();
    });
  },
};

/* -------------------------------- hotspots ------------------------------- */
async function hsPrep(root: Locator) {
  await clickIf(tid(root, "hs-quiz-start"));
  await clickIf(tid(root, "hs-next"));
}
const hotspots: Driver = {
  correct: async (_p, root) => {
    await fresh(root);
    await hsPrep(root);
    await pre(root, "hs-spot-", `${RIGHT}:enabled`).first().click();
  },
  wrong: async (_p, root) => {
    await fresh(root);
    await hsPrep(root);
    await pre(root, "hs-spot-", `${NOT_RIGHT}:enabled`).first().click();
  },
  finish: async (_p, root) => {
    await untilComplete(root, async () => {
      await hsPrep(root);
      await pre(root, "hs-spot-", `${RIGHT}:enabled`).first().click();
    });
  },
};

/* ------------------------------ causeEffect ------------------------------ */
async function cePick(root: Locator) {
  await pre(root, "ce-cause-", '[data-done="false"]:enabled').first().click();
}
async function ceCorrect(root: Locator) {
  await cePick(root);
  const chips = pre(root, "ce-eff-", RIGHT);
  const n = await chips.count();
  for (let i = 0; i < n; i++) await chips.nth(i).click();
  await tid(root, "ce-submit").click();
}
const causeEffect: Driver = {
  correct: async (_p, root) => {
    await fresh(root);
    await ceCorrect(root);
  },
  wrong: async (_p, root) => {
    await fresh(root);
    await cePick(root);
    await pre(root, "ce-eff-", `${NOT_RIGHT}:enabled`).first().click();
    await tid(root, "ce-submit").click();
  },
  finish: async (_p, root) => {
    await untilComplete(root, () => ceCorrect(root));
  },
};

/* -------------------------------- timeline ------------------------------- */
const timeline: Driver = {
  correct: async (_p, root) => {
    await fresh(root);
    await clickIf(tid(root, "tl-quiz-start"));
    await pre(root, "tl-opt-", RIGHT).first().click();
  },
  wrong: async (_p, root) => {
    await fresh(root);
    await clickIf(tid(root, "tl-quiz-start"));
    await pre(root, "tl-opt-", NOT_RIGHT).first().click();
  },
  finish: async (_p, root) => {
    await untilComplete(root, async () => {
      await clickIf(tid(root, "tl-quiz-start"));
      await pre(root, "tl-opt-", RIGHT).first().click();
    });
  },
};

/* -------------------------------- pathway -------------------------------- */
/** move the token / open the quiz until an answerable question is on screen */
async function pwReach(page: Page, root: Locator) {
  for (let i = 0; i < 80; i++) {
    await clickIf(tid(root, "pw-quiz-start"));
    await clickIf(tid(root, "pw-continue"));
    if (await vis(pre(root, "pw-opt-", ":enabled"))) return;
    const nx = tid(root, "pw-next");
    if ((await vis(nx)) && (await nx.isEnabled())) await nx.click();
    else await page.waitForTimeout(150);
  }
  throw new Error("pathway: no question reached");
}
const pathway: Driver = {
  correct: async (page, root) => {
    await fresh(root);
    await pwReach(page, root);
    await pre(root, "pw-opt-", `${RIGHT}:enabled`).first().click();
  },
  wrong: async (page, root) => {
    await fresh(root);
    await pwReach(page, root);
    await pre(root, "pw-opt-", `${NOT_RIGHT}:enabled`).first().click();
  },
  finish: async (page, root) => {
    await untilComplete(root, async () => {
      await pwReach(page, root);
      await pre(root, "pw-opt-", `${RIGHT}:enabled`).first().click();
    });
  },
};

/* ------------------------------ beforeAfter ------------------------------ */
const baRight = (root: Locator) => root.locator(`[data-testid^="ba-side-"]${RIGHT}, [data-testid^="ba-q-"]${RIGHT}:enabled`).first();
const beforeAfter: Driver = {
  correct: async (_p, root) => {
    await fresh(root);
    await clickIf(tid(root, "ba-quiz-start"));
    await baRight(root).click();
  },
  wrong: async (_p, root) => {
    await fresh(root);
    await clickIf(tid(root, "ba-quiz-start"));
    await root.locator(`[data-testid^="ba-side-"]${NOT_RIGHT}, [data-testid^="ba-q-"]${NOT_RIGHT}:enabled`).first().click();
  },
  finish: async (_p, root) => {
    await untilComplete(root, async () => {
      await clickIf(tid(root, "ba-quiz-start"));
      await baRight(root).click();
    });
  },
};

/* -------------------------------- labeling ------------------------------- */
async function lbPlace(root: Locator, a: any, want: boolean, allowMissed: boolean) {
  const n = a.targets.length;
  for (let i = 0; i < n; i++) {
    const tile = tid(root, `lb-tile-${i}`);
    if (!(await vis(tile))) continue;
    if (!allowMissed && (await tile.getAttribute("data-missed")) === "true") continue;
    for (let j = 0; j < n; j++) {
      const slot = tid(root, `lb-slot-${j}`);
      if ((await slot.getAttribute("data-filled")) !== "false") continue;
      if ((norm(a.targets[i].label) === norm(a.targets[j].label)) === want) {
        await tile.click();
        await slot.click();
        return true;
      }
    }
  }
  return false;
}
const labeling: Driver = {
  correct: async (_p, root, a) => {
    await fresh(root);
    if (!(await lbPlace(root, a, true, false))) {
      await restart(root);
      if (!(await lbPlace(root, a, true, false))) throw new Error("labeling: no scoreable label");
    }
  },
  wrong: async (_p, root, a) => {
    await fresh(root);
    if (!(await lbPlace(root, a, false, true))) {
      await restart(root);
      if (!(await lbPlace(root, a, false, true))) throw new Error("labeling: no wrong slot available");
    }
  },
  finish: async (_p, root, a) => {
    await untilComplete(root, async () => {
      if (!(await lbPlace(root, a, true, true))) throw new Error("labeling: stuck");
    });
  },
};

/* ---------------------------- keywordSentence ---------------------------- */
async function ksLink(root: Locator, a: any, want: boolean, allowMissed: boolean) {
  const n = a.pairs.length;
  for (let k = 0; k < n; k++) {
    const kw = tid(root, `ks-kw-${k}`);
    if ((await kw.getAttribute("data-locked")) !== "false") continue;
    if (!allowMissed && (await kw.getAttribute("data-missed")) === "true") continue;
    for (let s = 0; s < n; s++) {
      const sen = tid(root, `ks-sen-${s}`);
      if ((await sen.getAttribute("data-locked")) !== "false") continue;
      const ok = k === s || norm(a.pairs[k].sentence) === norm(a.pairs[s].sentence);
      if (ok === want) {
        await kw.click();
        await sen.click();
        return true;
      }
    }
  }
  return false;
}
const keywordSentence: Driver = {
  correct: async (_p, root, a) => {
    await fresh(root);
    if (!(await ksLink(root, a, true, false))) {
      await restart(root);
      if (!(await ksLink(root, a, true, false))) throw new Error("keywordSentence: no scoreable link");
    }
  },
  wrong: async (_p, root, a) => {
    await fresh(root);
    if (!(await ksLink(root, a, false, true))) {
      await restart(root);
      if (!(await ksLink(root, a, false, true))) throw new Error("keywordSentence: no wrong link available");
    }
  },
  finish: async (_p, root, a) => {
    await untilComplete(root, async () => {
      if (!(await ksLink(root, a, true, true))) throw new Error("keywordSentence: stuck");
    });
  },
};

/* -------------------------------- sorting -------------------------------- */
async function soDrop(root: Locator, a: any, want: boolean) {
  const cats: string[] = a.categories;
  for (let i = 0; i < a.items.length; i++) {
    const item = tid(root, `so-item-${i}`);
    if (!(await vis(item))) continue;
    const right = cats.findIndex((c) => norm(c) === norm(a.items[i].category));
    if (right < 0 && want) continue;
    const bin = want ? right : right === 0 ? 1 : 0;
    await item.click();
    await tid(root, `so-bin-${bin}`).click();
    return true;
  }
  return false;
}
const sorting: Driver = {
  correct: async (_p, root, a) => {
    await fresh(root);
    if (!(await soDrop(root, a, true))) throw new Error("sorting: nothing to sort");
  },
  wrong: async (_p, root, a) => {
    await fresh(root);
    if (!(await soDrop(root, a, false))) throw new Error("sorting: nothing to sort");
  },
  finish: async (_p, root, a) => {
    await untilComplete(root, async () => {
      if (!(await soDrop(root, a, true)) && !(await soDrop(root, a, false))) throw new Error("sorting: stuck");
    });
  },
};

/* ------------------------------ decisionTree ----------------------------- */
const dtOpt = (root: Locator, sel: string) => pre(root, "dt-opt-", `${sel}:enabled`).first();
async function dtPrep(root: Locator) {
  await fresh(root);
  await clickIf(tid(root, "dt-back"));
}
const decisionTree: Driver = {
  correct: async (_p, root) => {
    await dtPrep(root);
    // a node that already hit a dead end no longer scores: pass it (unscored) and score at the next one,
    // or start over when it can only end the tree
    if ((await tid(root, "dt-node").getAttribute("data-missed")) === "true") {
      const pass = dtOpt(root, `${RIGHT}[data-terminal="false"]`);
      if (await vis(pass)) await pass.click();
      else await restart(root);
    }
    const nonTerminal = dtOpt(root, `${RIGHT}[data-terminal="false"]`);
    if (await vis(nonTerminal)) await nonTerminal.click();
    else await dtOpt(root, RIGHT).click();
  },
  wrong: async (_p, root) => {
    await dtPrep(root);
    for (let i = 0; i < 30; i++) {
      const bad = dtOpt(root, '[data-correct="false"]');
      if (await vis(bad)) {
        await bad.click();
        return;
      }
      const down = dtOpt(root, `${RIGHT}[data-terminal="false"]`);
      if (!(await vis(down))) break;
      await down.click();
    }
    throw new Error("decisionTree: no wrong branch reachable");
  },
  finish: async (_p, root) => {
    await dtPrep(root);
    await untilComplete(root, async () => {
      await clickIf(tid(root, "dt-back"));
      const end = dtOpt(root, `${RIGHT}[data-terminal="true"]`);
      if (await vis(end)) await end.click();
      else await dtOpt(root, RIGHT).click();
    }, 40);
  },
};

/* ------------------------------- virtualLab ------------------------------ */
async function vlAnswer(root: Locator, right: boolean) {
  if (!(await vis(pre(root, "vl-q-")))) {
    // the decision needs at least one ordered test
    if (!(await tid(root, "vl-diagnose").isEnabled())) await pre(root, "vl-order-").first().click();
    await tid(root, "vl-diagnose").click();
  }
  await pre(root, "vl-q-", `${right ? RIGHT : NOT_RIGHT}:enabled`).first().click();
}
const virtualLab: Driver = {
  correct: async (_p, root) => {
    await fresh(root);
    if (!(await clickIf(pre(root, "vl-order-", RIGHT)))) await vlAnswer(root, true);
  },
  wrong: async (_p, root) => {
    await fresh(root);
    if (!(await clickIf(pre(root, "vl-order-", NOT_RIGHT)))) await vlAnswer(root, false);
  },
  finish: async (_p, root) => {
    await fresh(root);
    for (let i = 0; i < 20 && (await clickIf(pre(root, "vl-order-", RIGHT))); i++);
    await vlAnswer(root, true);
  },
};

/* ----------------------------- identification ---------------------------- */
const identification: Driver = {
  correct: async (_p, root) => {
    await fresh(root);
    await clickIf(tid(root, "id-next"));
    await pre(root, "id-opt-", `${RIGHT}:enabled`).first().click();
  },
  wrong: async (_p, root) => {
    await fresh(root);
    await clickIf(tid(root, "id-next"));
    await pre(root, "id-opt-", `${NOT_RIGHT}:enabled`).first().click();
  },
  finish: async (_p, root) => {
    await untilComplete(root, async () => {
      await clickIf(tid(root, "id-next"));
      await pre(root, "id-opt-", `${RIGHT}:enabled`).first().click();
    });
  },
};

export const drivers: Record<string, Driver> = {
  mechanism,
  hotspots,
  causeEffect,
  timeline,
  pathway,
  beforeAfter,
  labeling,
  keywordSentence,
  sorting,
  decisionTree,
  virtualLab,
  identification,
};

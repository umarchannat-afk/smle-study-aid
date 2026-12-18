/**
 * Playwright drivers for activity types: buildDiagram, clinicalDetective, rapidFire, crossword, wordReconstruct,
 * fillBlank, trueFalse, spotDifference, variableExplorer, escapeRoom, bossBattle.
 *
 * Contract: the activity is already started inside `root` (= [data-testid="activity-<type>"]).
 *  - correct(): one correct scored action (score increases)
 *  - wrong():   one wrong action -> [data-testid="act-feedback"][data-kind="wrong"]
 *  - finish():  drives the activity until [data-testid="act-complete"] appears
 * Every driver is state-aware: it continues a half-played activity and restarts a completed one
 * (or one where no scoreable / wrong action is left).
 */
import type { Page, Locator } from "@playwright/test";

type Fn = (page: Page, root: Locator, a: any) => Promise<void>; // eslint-disable-line @typescript-eslint/no-explicit-any
type Driver = { correct: Fn; wrong: Fn; finish?: Fn };

const tid = (root: Locator, id: string) => root.locator(`[data-testid="${id}"]`);
const pre = (root: Locator, prefix: string, extra = "") => root.locator(`[data-testid^="${prefix}"]${extra}`);
const RIGHT = '[data-correct="true"]';
const NOT_RIGHT = ':not([data-correct="true"])';
const letters = (s: string) => s.toUpperCase().replace(/[^A-Z]/g, "");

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
async function restart(root: Locator) {
  await root.getByTestId("act-restart").click();
}
/** restart a completed activity so there is something left to do */
async function fresh(root: Locator) {
  if (await isComplete(root)) await restart(root);
}
async function untilComplete(root: Locator, step: () => Promise<void>, max = 120) {
  for (let i = 0; i < max && !(await isComplete(root)); i++) await step();
  if (!(await isComplete(root))) throw new Error("activity did not complete");
  await tid(root, "act-complete").waitFor();
}
async function feedbackKind(root: Locator) {
  const f = tid(root, "act-feedback");
  return (await f.count()) ? f.getAttribute("data-kind") : null;
}

/* ------------------------------ buildDiagram ----------------------------- */
const emptyBranchSlot = (root: Locator) => pre(root, "bd-branch-slot-", '[data-empty="true"]');
/** place a leaf of the right branch under its column; returns false when no such move exists */
async function bdPlaceLeaf(root: Locator, a: any, onlyFresh: boolean) {
  for (let col = 0; col < a.branches.length; col++) {
    const b = await tid(root, `bd-branch-slot-${col}`).getAttribute("data-branch");
    if (b === null) continue;
    const slot = pre(root, `bd-leaf-slot-${col}-`);
    if (!(await slot.count())) continue;
    const leaf = pre(root, "bd-piece-", `[data-kind="leaf"][data-branch="${b}"]${onlyFresh ? '[data-missed="false"]' : ""}`);
    if (!(await leaf.count())) continue;
    await leaf.first().click();
    await slot.first().click();
    return true;
  }
  return false;
}
async function bdPlaceBranch(root: Locator, onlyFresh: boolean) {
  const piece = pre(root, "bd-piece-", `[data-kind="branch"]${onlyFresh ? '[data-missed="false"]' : ""}`);
  if (!(await emptyBranchSlot(root).count()) || !(await piece.count())) return false;
  await piece.first().click();
  await emptyBranchSlot(root).first().click();
  return true;
}
const buildDiagram: Driver = {
  correct: async (_p, root, a) => {
    await fresh(root);
    if (await bdPlaceBranch(root, true)) return;
    if (await bdPlaceLeaf(root, a, true)) return;
    await restart(root);
    await bdPlaceBranch(root, true);
  },
  wrong: async (_p, root) => {
    await fresh(root);
    const leaf = pre(root, "bd-piece-", '[data-kind="leaf"]');
    if (!(await emptyBranchSlot(root).count()) || !(await leaf.count())) await restart(root);
    // a detail piece dropped into a main-branch slot is always wrong
    await leaf.first().click();
    await emptyBranchSlot(root).first().click();
  },
  finish: async (_p, root, a) => {
    await fresh(root);
    await untilComplete(root, async () => {
      if (await bdPlaceBranch(root, false)) return;
      if (await bdPlaceLeaf(root, a, false)) return;
      await tid(root, "bd-reveal").click();
    });
  },
};

/* ---------------------------- clinicalDetective --------------------------- */
async function cdOpen(root: Locator) {
  await fresh(root);
  await clickIf(tid(root, "cd-next"));
}
const clinicalDetective: Driver = {
  correct: async (_p, root) => {
    await cdOpen(root);
    await pre(root, "cd-opt-", `${RIGHT}:enabled`).first().click();
  },
  wrong: async (_p, root) => {
    await cdOpen(root);
    const w = pre(root, "cd-opt-", `${NOT_RIGHT}:enabled`);
    if (!(await w.count())) await restart(root);
    await w.first().click();
  },
  finish: async (_p, root) => {
    await fresh(root);
    await untilComplete(root, async () => {
      if (await clickIf(tid(root, "cd-next"))) return;
      await pre(root, "cd-opt-", `${RIGHT}:enabled`).first().click();
    });
  },
};

/* -------------------------------- rapidFire ------------------------------- */
/** turn the countdown off (no timeouts / auto-advance while a test drives it) and get to an open question */
async function rfReady(root: Locator) {
  await fresh(root);
  const tog = tid(root, "rf-timer-toggle");
  if ((await tog.count()) && (await tog.getAttribute("aria-pressed")) === "true") await tog.click();
  await clickIf(tid(root, "rf-next"));
}
const rapidFire: Driver = {
  correct: async (_p, root) => {
    await rfReady(root);
    await pre(root, "rf-opt-", `${RIGHT}:enabled`).first().click();
  },
  wrong: async (_p, root) => {
    await rfReady(root);
    await pre(root, "rf-opt-", `${NOT_RIGHT}:enabled`).first().click();
  },
  finish: async (_p, root) => {
    await rfReady(root);
    await untilComplete(root, async () => {
      if (await clickIf(tid(root, "rf-next"))) return;
      await pre(root, "rf-opt-", `${RIGHT}:enabled`).first().click();
    });
  },
};

/* -------------------------------- crossword ------------------------------- */
const openClue = (root: Locator) => pre(root, "cw-clue-", '[data-status="open"]');
const openBonus = (root: Locator) => pre(root, "cw-bonus-input-", '[data-status="open"]');
async function cwType(page: Page, clue: Locator, text: string) {
  await clue.click(); // focuses the first cell of that word in its direction
  await page.keyboard.type(text);
}
async function cwBonus(root: Locator, input: Locator, text: string) {
  const id = (await input.getAttribute("data-testid"))!;
  await input.fill(text);
  await tid(root, id.replace("cw-bonus-input-", "cw-bonus-check-")).click();
}
const crossword: Driver = {
  correct: async (page, root, a) => {
    await fresh(root);
    if (!(await openClue(root).count()) && !(await openBonus(root).count())) await restart(root);
    if (await openClue(root).count()) {
      const clue = openClue(root).first();
      const entry = Number(await clue.getAttribute("data-entry"));
      await cwType(page, clue, letters(a.entries[entry].answer));
      await tid(root, "cw-check").click();
      return;
    }
    const input = openBonus(root).first();
    await cwBonus(root, input, letters(a.entries[Number(await input.getAttribute("data-entry"))].answer));
  },
  wrong: async (page, root, a) => {
    await fresh(root);
    if (!(await openClue(root).count()) && !(await openBonus(root).count())) await restart(root);
    if (await openClue(root).count()) {
      const clue = openClue(root).first();
      const entry = Number(await clue.getAttribute("data-entry"));
      const bad = [...letters(a.entries[entry].answer)].map((ch) => (ch === "Q" ? "X" : "Q")).join("");
      await cwType(page, clue, bad);
      await tid(root, "cw-check").click();
      if ((await feedbackKind(root)) === "wrong") return;
      // every letter of that word was already locked by solved crossings: reveal (always scored as wrong)
      if (await openClue(root).count()) {
        await openClue(root).first().click();
        await tid(root, "cw-reveal").click();
        return;
      }
    }
    if (await openBonus(root).count()) await cwBonus(root, openBonus(root).first(), "QQQ");
  },
  finish: async (page, root, a) => {
    await fresh(root);
    await untilComplete(root, async () => {
      const ids: string[] = [];
      for (const el of await openClue(root).all()) ids.push((await el.getAttribute("data-testid"))!);
      for (const id of ids) {
        const clue = tid(root, id);
        await cwType(page, clue, letters(a.entries[Number(await clue.getAttribute("data-entry"))].answer));
      }
      if (ids.length) await tid(root, "cw-check").click();
      while (await openBonus(root).count()) {
        const input = openBonus(root).first();
        await cwBonus(root, input, letters(a.entries[Number(await input.getAttribute("data-entry"))].answer));
      }
      // safety net: anything still open gets revealed
      if (!(await isComplete(root)) && (await openClue(root).count())) {
        await openClue(root).first().click();
        await tid(root, "cw-reveal").click();
      }
    }, 40);
  },
};

/* ----------------------------- wordReconstruct ---------------------------- */
async function wrReady(root: Locator) {
  await fresh(root);
  await clickIf(tid(root, "wr-next"));
  const clear = tid(root, "wr-clear");
  if ((await vis(clear)) && (await clear.isEnabled())) await clear.click();
}
async function wrBuildRight(root: Locator, a: any) {
  const i = Number(await tid(root, "wr-current").getAttribute("data-index"));
  const word = letters(a.words[i].word);
  const already = await pre(root, "wr-tile-", '[data-used="true"]').count(); // hint letters stay in place
  for (const ch of word.slice(already)) await pre(root, "wr-tile-", `[data-letter="${ch}"][data-used="false"]`).first().click();
  await tid(root, "wr-check").click();
}
const wordReconstruct: Driver = {
  correct: async (_p, root, a) => {
    await wrReady(root);
    await wrBuildRight(root, a);
  },
  wrong: async (_p, root, a) => {
    await wrReady(root);
    const i = Number(await tid(root, "wr-current").getAttribute("data-index"));
    const word = letters(a.words[i].word);
    const tiles = pre(root, "wr-tile-", '[data-used="false"]');
    const ids: string[] = [];
    const chars: string[] = [];
    for (const t of await tiles.all()) {
      ids.push((await t.getAttribute("data-testid"))!);
      chars.push((await t.getAttribute("data-letter"))!);
    }
    const used = await pre(root, "wr-tile-", '[data-used="true"]').count();
    // tiles are scrambled, so DOM order is not the word; if it happens to be, use the reverse order
    const order = chars.join("") === word.slice(used) ? [...ids].reverse() : ids;
    for (const id of order) await tid(root, id).click();
    await tid(root, "wr-check").click();
  },
  finish: async (_p, root, a) => {
    await fresh(root);
    await untilComplete(root, async () => {
      if (await clickIf(tid(root, "wr-next"))) return;
      const clear = tid(root, "wr-clear");
      if (await clear.isEnabled()) await clear.click();
      await wrBuildRight(root, a);
    });
  },
};

/* -------------------------------- fillBlank ------------------------------- */
async function fbReady(root: Locator) {
  await fresh(root);
  await clickIf(tid(root, "fb-next"));
  const choose = tid(root, "fb-mode-choose");
  if ((await choose.getAttribute("aria-pressed")) !== "true") await choose.click();
}
const fillBlank: Driver = {
  correct: async (_p, root) => {
    await fbReady(root);
    await pre(root, "fb-opt-", RIGHT).first().click();
  },
  wrong: async (_p, root) => {
    await fbReady(root);
    await pre(root, "fb-opt-", NOT_RIGHT).first().click();
  },
  finish: async (_p, root) => {
    await fbReady(root);
    await untilComplete(root, async () => {
      if (await clickIf(tid(root, "fb-next"))) return;
      await pre(root, "fb-opt-", RIGHT).first().click();
    });
  },
};

/* -------------------------------- trueFalse ------------------------------- */
const tfButton = (root: Locator, right: boolean) =>
  root.locator(
    right
      ? `[data-testid="tf-true"]${RIGHT}, [data-testid="tf-false"]${RIGHT}`
      : `[data-testid="tf-true"]${NOT_RIGHT}, [data-testid="tf-false"]${NOT_RIGHT}`,
  );
/** Next card: the answered card slides away (~0.3s), then the next card's True/False buttons appear */
async function tfNext(root: Locator) {
  if (!(await clickIf(tid(root, "tf-next")))) return false;
  await tid(root, "tf-true").waitFor();
  return true;
}
async function tfReady(root: Locator) {
  await fresh(root);
  await tfNext(root);
}
const trueFalse: Driver = {
  correct: async (_p, root) => {
    await tfReady(root);
    await tfButton(root, true).first().click();
  },
  wrong: async (_p, root) => {
    await tfReady(root);
    await tfButton(root, false).first().click();
  },
  finish: async (_p, root) => {
    await fresh(root);
    await untilComplete(root, async () => {
      if (await tfNext(root)) return;
      await tfButton(root, true).first().click();
    });
  },
};

/* ------------------------------ spotDifference ---------------------------- */
async function sdReady(root: Locator) {
  await fresh(root);
  if (!(await vis(tid(root, "sd-check")))) await restart(root);
}
async function sdUnflag(rows: Locator) {
  for (let g = 0; g < 50 && (await rows.count()); g++) await rows.first().click();
}
async function sdFlagAllDiffs(root: Locator) {
  await sdUnflag(pre(root, "sd-row-", `[data-flagged="true"]${NOT_RIGHT}`));
  const todo = pre(root, "sd-row-", `${RIGHT}[data-flagged="false"]`);
  for (let g = 0; g < 50 && (await todo.count()); g++) await todo.first().click();
}
const spotDifference: Driver = {
  correct: async (_p, root) => {
    await sdReady(root);
    await sdUnflag(pre(root, "sd-row-", `[data-flagged="true"]${NOT_RIGHT}`));
    if (!(await pre(root, "sd-row-", `${RIGHT}[data-flagged="true"]`).count())) await pre(root, "sd-row-", RIGHT).first().click();
    await tid(root, "sd-check").click();
  },
  wrong: async (_p, root) => {
    await sdReady(root);
    const shared = pre(root, "sd-row-", NOT_RIGHT);
    if (await shared.count()) {
      // circle a shared feature: a false alarm
      if (!(await pre(root, "sd-row-", `${NOT_RIGHT}[data-flagged="true"]`).count())) await shared.first().click();
    } else {
      // every row differs: circling nothing misses them all
      await sdUnflag(pre(root, "sd-row-", '[data-flagged="true"]'));
    }
    await tid(root, "sd-check").click();
  },
  finish: async (_p, root) => {
    await sdReady(root);
    await sdFlagAllDiffs(root);
    await tid(root, "sd-check").click();
    await tid(root, "act-complete").waitFor();
  },
};

/* ----------------------------- variableExplorer --------------------------- */
async function veReady(root: Locator) {
  await fresh(root);
  await clickIf(tid(root, "ve-next"));
}
async function vePredict(root: Locator, right: boolean) {
  const n = await pre(root, "ve-effect-").count();
  for (let e = 0; e < n; e++) await tid(root, `ve-effect-${e}`).locator(`button${right ? RIGHT : NOT_RIGHT}`).first().click();
  await tid(root, "ve-apply").click();
}
const variableExplorer: Driver = {
  correct: async (_p, root) => {
    await veReady(root);
    await vePredict(root, true);
  },
  wrong: async (_p, root) => {
    await veReady(root);
    await vePredict(root, false);
  },
  finish: async (_p, root) => {
    await fresh(root);
    await untilComplete(root, async () => {
      if (await clickIf(tid(root, "ve-next"))) return;
      await vePredict(root, true);
    });
  },
};

/* -------------------------------- escapeRoom ------------------------------ */
/** get to a locked room whose lock can still score: restart when only the assembly / last open door is left */
async function erLockedRoom(root: Locator, a: any) {
  for (let g = 0; g < 20; g++) {
    if ((await isComplete(root)) || (await vis(tid(root, "er-assemble")))) {
      await restart(root);
      continue;
    }
    if (await vis(tid(root, "er-next"))) {
      const idx = Number(await tid(root, "er-room").getAttribute("data-index"));
      if (idx >= a.rooms.length - 1) await restart(root);
      else await tid(root, "er-next").click();
      continue;
    }
    return;
  }
}
const escapeRoom: Driver = {
  correct: async (_p, root, a) => {
    for (let g = 0; g < 12; g++) {
      await erLockedRoom(root, a);
      // a room that already jammed opens without a point: open it and try the next room
      const jammed = await pre(root, "er-opt-", '[data-state="wrong"]').count();
      await pre(root, "er-opt-", `${RIGHT}:enabled`).first().click();
      if (!jammed) return;
    }
    throw new Error("escapeRoom: no scoreable room reached");
  },
  wrong: async (_p, root, a) => {
    await erLockedRoom(root, a);
    if (!(await pre(root, "er-opt-", `${NOT_RIGHT}:enabled`).count())) {
      await pre(root, "er-opt-", `${RIGHT}:enabled`).first().click();
      await erLockedRoom(root, a);
    }
    await pre(root, "er-opt-", `${NOT_RIGHT}:enabled`).first().click();
  },
  finish: async (_p, root, a) => {
    await fresh(root);
    await untilComplete(root, async () => {
      if (await vis(tid(root, "er-assemble"))) {
        for (let r = 0; r < a.rooms.length; r++) await pre(root, "er-frag-", `[data-room="${r}"]`).first().click();
        return;
      }
      if (await clickIf(tid(root, "er-next"))) return;
      await pre(root, "er-opt-", `${RIGHT}:enabled`).first().click();
    });
  },
};

/* -------------------------------- bossBattle ------------------------------ */
async function bbAdvance(root: Locator) {
  for (let g = 0; g < 6; g++) {
    if (await clickIf(tid(root, "bb-next"))) continue;
    if (await clickIf(tid(root, "bb-next-tier"))) continue;
    return;
  }
}
async function bbReady(root: Locator) {
  await fresh(root);
  await bbAdvance(root);
}
const bossBattle: Driver = {
  correct: async (_p, root) => {
    for (let g = 0; g < 40; g++) {
      await bbReady(root);
      // retried questions (missed earlier) still damage the boss but don't score
      const retry = (await tid(root, "bb-question").getAttribute("data-retry")) === "true";
      await pre(root, "bb-opt-", `${RIGHT}:enabled`).first().click();
      if (!retry) return;
    }
    throw new Error("bossBattle: no first-try question reached");
  },
  wrong: async (_p, root) => {
    await bbReady(root);
    await pre(root, "bb-opt-", `${NOT_RIGHT}:enabled`).first().click();
  },
  finish: async (_p, root) => {
    await fresh(root);
    await untilComplete(root, async () => {
      await bbAdvance(root);
      if (await isComplete(root)) return;
      await pre(root, "bb-opt-", `${RIGHT}:enabled`).first().click();
    }, 200);
  },
};

export const drivers: Record<string, Driver> = {
  buildDiagram,
  clinicalDetective,
  rapidFire,
  crossword,
  wordReconstruct,
  fillBlank,
  trueFalse,
  spotDifference,
  variableExplorer,
  escapeRoom,
  bossBattle,
};

// Before an answer is chosen, a hint may use clues already in the question
// and reasoning language. New clues that describe just one choice stay hidden.
type Question = { stem: string; vignette?: string; options: string[]; hints: string[] };

const reasoning = new Set(("a an the to of at by for and or is are be as in on with from your you do does did would could can if this that these those each both which what why how when where first next last step change changes changed cause causes caused effect result happens happen before after earlier later compare two possible explanations choices fits fit predict think trace link links between about helps help decide difference same different most likely pattern clue clues finding findings look back work out start working process mechanism relationship recall lecture use reason explain account accounts expected expect strongest evidence supports support better best timing order action outcome question ask yourself possible likely candidate correct choice answer option choice choice answer correct option fits matches matches well points to points toward indicates suggests describes characterized known as described function role part component element entity feature trait sign signal marker indication descriptor identifier attribute category type class group family kind sort manner style degree level extent amount proportion value magnitude frequency rate speed velocity pace tempo rhythm cycle loop turn phase stage period interval moment point instant time space distance position location site area region zone field domain arena context setting background frame window scope boundary limit extent range span sweep arc curve line path route journey route direction heading vector angle axis vector origin center middle core heart essence nature quality essence identity character identity distinction difference contrast relation relationship connection link connection association bond tie bond attachment link between link across link within link around link over link under link through").split(" "));
const terms = (s: string) => s.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];

function coachingPair(stem: string, clinical: boolean): [string, string] {
  if (/\b(?:medication|drug|exposure)\b/i.test(stem) && /caus|trigger|risk|adverse/i.test(stem))
    return ["Which came first in the link the question asks about: taking the drug or developing the illness?", "For your two likeliest choices, recall why each came up in the lecture. Which one was mentioned as a possible trigger?"];
  if (/\b(?:dose|range|percent|how many|how much|threshold|value|pH)\b/i.test(stem))
    return ["What is being measured? Recall the unit or scale before looking at the numbers.", "Estimate the value first. Which choices are close enough that you need the exact figure to tell them apart?"];
  if (/\b(?:next|initial|first|management|treatment)\b/i.test(stem))
    return ["What problem needs attention at this point?", "Compare your two likeliest choices. What would need to happen first for each to make sense?"];
  if (clinical)
    return ["Which detail in the case changes how you read the other clues?", "Pick two possible explanations. What would each predict, and which prediction fits the case better?"];
  if (/\b(?:cause|causes|why|mechanism|leads|effect|result|function|role)\b/i.test(stem))
    return ["Where does the chain reaction begin, and what unfolds right after that spark?", "Work through your two likeliest choices. Would each unfold to match the change you're being asked to explain?"];
  return ["Cover the choices. How would you answer the question in your own words?", "Compare the two choices you find hardest to separate. What detail from the lecture would help you tell them apart?"];
}

export function studyHints(q: Question): [string, string] {
  const fallback = coachingPair(q.stem, !!q.vignette);
  const given = new Set(terms(q.stem + " " + (q.vignette ?? "")));
  const options = q.options.map(option => new Set(terms(option)));
  const used = new Set<string>();
  return fallback.map((replacement, i) => {
    const hint = q.hints?.[i]?.trim() ?? "";
    const tokens = terms(hint);
    const safe = hint.endsWith("?") && tokens.length >= 5 && !used.has(tokens.join(" ")) &&
      !/\b(?:answer|correct option|starts with|rhymes|choose|select|option [a-d])\b/i.test(hint) &&
      tokens.every(token => {
        const matches = options.filter(option => option.has(token)).length;
        return matches !== 1 && (given.has(token) || reasoning.has(token) || matches >= 2);
      });
    used.add(tokens.join(" "));
    return safe ? hint : replacement;
  }) as [string, string];
}

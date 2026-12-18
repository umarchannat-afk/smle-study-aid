type SourcePage = { n: number; text: string };
type Fact = { page: number; subject: string; text: string };

const words = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
const writtenCount = new RegExp("\\b(" + words.join("|") + "|single) (?=(?:[a-z]+ ){0,2}(?:enzymes?|molecules?|amino acids?|days?|hours?|weeks?|months?|years?|types?|forms?|mechanisms?|stages?|doses?)\\b)", "gi");
const numeric = /(?<![\p{L}\d])(?:[~≈<>≤≥±]\s*)?\d+(?:[.,]\d+)*(?:\s*(?:[-–—±]|to)\s*\d+(?:\.\d+)?)?(?![\d\p{L}])|(?<![\p{L}\d])\d+(?:\.\d+)?(?=(?:mg|kg|gm|mm|ml|cm|mmol|g|h)\b)/iu;
const ordinalHeading = /^\d{1,2}(?:\s*[-.)]\s*|\s+(?=[A-Z]))(?=[A-Z])/;
const metadata = /^(?:https?:|www\.|(?:slide|page|figure|table)\s*\d+\s*$|\d{1,4}\s*[-–/]\s*(?:19|20)\d\d$|(?:19|20)\d\d$|(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun[e]?|Jul[y]?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+\d{1,2},?\s+\d{4}$)/i;

// Ignore numbers that only organize the slide or identify a named entity.
function hasStudyQuantity(text: string) {
  const evidence = text
    .replace(/\b(?:one|1) of (?:these|those|the)\b(?!\s*\d)/gi, "")
    .replace(/\b(?:step|phase|stage|type|class|example|case|question|chapter|section|lecture)\s+\d+\b/gi, "")
    .replace(/\b(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten)\s+(?:(?:main|major|different|possible|basic|distinct|general)\s+)*(?:mechanisms?|pathways?|ways?|categories|types?|forms?|phases?|steps?|stages?|examples?|groups?|methods?|objectives?|reasons?|approaches?)\b/gi, "");
  return numeric.test(evidence);
}

function theme(subject: string, fact: string, title: string) {
  if (/\bpH\b/i.test(fact)) return /digest|gastric|pancrea|stomach/i.test(title + fact) ? "pH & digestion phases" : "pH & acid–base balance";
  if (/peptidase/i.test(subject)) return "Enzymes & peptide breakdown";
  if (/transport|glutamyl|amino acid pool|energetics|amino acids? absorption/i.test(title + " " + subject + " " + fact)) return "Transport & energetics";
  if (/question|case vignette|which of the following/i.test(title)) return "Sample question figures";
  if (/disorder|malnutrition|pancreatitis|prevalence|incidence|of cases/i.test(subject + " " + fact)) return "Clinical & epidemiological numbers";
  return title || "Other lecture figures";
}

export function numberSummary(pages: SourcePage[]) {
  const groups = new Map<string, Fact[]>();
  for (const { n, text } of pages) {
    const lines = text.replace(/[▪•●]/g, "\n•").split(/\r?\n/).map(l => l.trim()).filter(l => l && !metadata.test(l));
    if (!lines.length || /^(?:objectives|learning (?:objectives|outcomes)|references|bibliography|thank you)\b/i.test(lines[0])) continue;
    const first = lines[0].replace(ordinalHeading, "");
    const hasTitle = !first.startsWith("•") && first.length <= 95 && !numeric.test(first);
    const title = hasTitle ? first : "";
    const bulleted = lines.some(l => l.startsWith("•"));
    const isQuestion = /which of the following|which of\s+the following/i.test(text.replace(/\s+/g, " ")) && /%/.test(text);
    let subject = title;
    const facts: { subject: string; body: string }[] = [];
    let body = "";
    const flush = () => {
      if (body.trim()) facts.push({ subject, body: body.trim() });
      body = "";
    };
    for (const raw of lines) {
      let line = raw;
      if (hasTitle && line.replace(ordinalHeading, "") === title) continue;
      if (/^(?:\d+|(?:slide|page)\s+\d+(?:\s*\/\s*\d+)?)$/i.test(line)) continue;
      if (ordinalHeading.test(line) && !/^\d+\s+(?:ATP|IU|mg|kg|mL|enzymes?|patients?|days?|years?)\b/i.test(line)) {
        const content = line.replace(ordinalHeading, "");
        flush();
        if (content.split(/\s+/).length <= 8 && !numeric.test(content) && !/[.!?]$/.test(content)) {
          subject = content;
          continue;
        }
        line = content;
      }
      if (/^[•*-]|^[A-E][.)]\s/.test(line) || /[.!?]$/.test(body) || (!bulleted && numeric.test(body))) flush();
      body += " " + line.replace(/^•\s*|^[-*]\s+/, "");
    }
    flush();
    const add = (subject: string, fact: string) => {
      const name = isQuestion ? "Sample question figures" : theme(subject, fact, title);
      const rows = groups.get(name) ?? [];
      if (!rows.some(r => r.page === n && r.subject === subject && r.text === fact)) rows.push({ page: n, subject, text: fact });
      groups.set(name, rows);
    };
    for (const item of facts) {
      let value = item.body.replace(/\b(?:slide|page|figure|table)\s+\d+(?:[-–]\d+)?|\[\d+(?:[,–-]\s*\d+)*\]/gi, "").trim()
        .replace(writtenCount, word => word.trim().toLowerCase() === "single" ? "1 " : words.indexOf(word.trim().toLowerCase()) + " ")
        .replace(/\b(\d+) gm\b/gi, "$1 g").replace(/(\d)-(\d)/g, "$1–$2");
      value = value.replace(/\ba 1\b/g, "1").replace(/(1 amino acid and )dipeptide\b/i, (_, prefix: string) => prefix + "1 dipeptide");
      // Common OCR spellings in enzyme labels otherwise split the same concept into different groups.
      value = value.replace(/\bEndopetidases\b/gi, "Endopeptidases").replace(/\b(?:Excopeptidases|exopeptidaes)\b/gi, word => /idaes$/i.test(word) ? "exopeptidase" : "Exopeptidases").replace(/\bchemotrypsin\b/gi, "chymotrypsin");
      let label = item.subject;
      if (isQuestion && /\d+[- ](?:month|year|week)s?[- ]old/i.test(value)) {
        const age = value.match(/\d+[- ](?:month|year|week)s?[- ]old(?: (?:infant|adult|child|patient))?/i);
        if (age) add("Patient age", age[0]);
        continue;
      }
      if (isQuestion && /%/.test(value)) label = "Answer choices";
      // Count only explicit, closed lists. An open-ended example list has no implied total.
      const list = value.match(/^(.*?)(?:,\s*including\s+|\boccurs in (?:the )?)(.+)$/i);
      if (list && !numeric.test(value) && /disorders?|diseases?|syndromes?|occurs in/i.test(list[0]) && /,/.test(list[2]) && /\band\b/.test(list[2]) && !/etc|such as|among others|for example/i.test(list[2])) {
        const members = list[2].replace(/[.;]$/, "").split(/,\s*(?:and\s+)?|\s+and\s+/).filter(Boolean);
        if (members.length >= 3 && members.every(m => m.trim().split(/\s+/).length <= 7)) {
          if (!label) label = list[1].replace(/^.*?e\.g\.?\s*/i, "").split(",")[0];
          value = members.length + " listed — " + members.join(", ");
        }
      }
      if (!hasStudyQuantity(value) || /^\d+[.)]\s|\b(?:academic year|copyright|prepared by|department)\b/i.test(value)) continue;
      if (/^(?:it|its)\b/i.test(value) && label) value = value.replace(/^Its optimum pH(?: is)?(?: around|:)?\s*/i, m => /around/i.test(m) ? "Optimum pH ≈" : "Optimum pH ").replace(/^It releases /i, "Releases ");
      if (/optimum pH/i.test(value)) {
        const context = facts.filter(f => f.subject === label && /\b(casein|infants|young animals)\b/i.test(f.body)).map(f => f.body.replace(/^It is (?:an enzyme responsible for |present in )?/i, "").replace(/\.$/, ""));
        if (context.length) value += " (" + context.join(", ") + ")";
      }
      add(label || "Lecture finding", value);
    }
    const defined = facts.map(f => f.body.match(/^([A-Z][\p{L} -]{1,40}):\s+(.+)/u)).filter(m => m !== null);
    if (/malnutrition|disorders?|diseases?|syndromes?|clinical forms/i.test(title) && defined.length >= 2 && defined.length === facts.filter(f => !/^it\b/i.test(f.body)).length) {
      add(title, defined.length + " listed — " + defined.map(m => m[1] + " (" + m[2].replace(/^it is (?:due )?to\s+/i, "").replace(/\.$/, "") + ")").join("; "));
    }
  }
  const order = ["pH & digestion phases", "Enzymes & peptide breakdown", "Transport & energetics", "Clinical & epidemiological numbers", "Sample question figures"];
  const rank = (name: string) => order.includes(name) ? order.indexOf(name) : order.length;
  return [...groups].sort(([a], [b]) => rank(a) - rank(b)).map(([heading, facts]) => ({ heading, facts }));
}

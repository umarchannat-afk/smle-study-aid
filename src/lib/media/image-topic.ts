const normalized = (s: string) => s.toLowerCase().replace(/['’]s\b/g, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();

export function imageTopic(source: string, emphasis: string[]) {
  const text = normalized(source);
  const phrases = emphasis.map(normalized).filter(p => p.length > 3 && p.split(" ").length <= 5 && (" " + text + " ").includes(" " + p + " "));
  // Named signs such as Koplik’s spots often precede a long visual description.
  const sign = source.match(/\b([\p{Lu}][\p{L}-]+)(?:['’]s)?\s+(spots?|sign|bodies|syndrome|rash|ulcers?)\b/u);
  if (sign) return normalized(sign[0]);
  if (phrases.length) return phrases.sort((a, b) => text.indexOf(a) - text.indexOf(b) || b.length - a.length)[0];
  return text.split(/\s+(?:is|are|has|have|causes|occurs|consists)\s+/)[0].split(" ").slice(0, 7).join(" ");
}

// "https://a.com/xhttps://a.com/x" -> "https://a.com/x". Links inside a query (?u=https://...) are kept.
export function cleanLink(text: string) {
  const found = text.match(/https?:\/\/\S+/i)?.[0];
  if (!found) return text.trim();
  return found.split(/(?<![=/?&#:])(?=https?:\/\/)/i)[0];
}

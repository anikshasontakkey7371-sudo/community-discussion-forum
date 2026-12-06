export function extractMentions(text: string): string[] {
  const regex = /(?:^|\s)@([a-zA-Z0-9_]{2,30})\b/g;
  const matches = new Set<string>();
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    matches.add(match[1].toLowerCase());
  }
  return Array.from(matches);
}

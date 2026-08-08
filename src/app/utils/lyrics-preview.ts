export function previewLines(raw: string, maxLines = 3, maxLength = 160): string {
  const lines = raw
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  let text = lines.slice(0, maxLines).join('\n');
  if (text.length > maxLength) text = `${text.slice(0, maxLength)}…`;
  return text;
}
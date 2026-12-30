export function scoreMessageKey(score: number): string {
  if (score >= 90) return 'karaoke.result.message.excellent';
  if (score >= 75) return 'karaoke.result.message.great';
  if (score >= 60) return 'karaoke.result.message.good';
  if (score >= 40) return 'karaoke.result.message.fair';
  return 'karaoke.result.message.keepPracticing';
}

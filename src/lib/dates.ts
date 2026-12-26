export function indiaDayWindow(now = new Date()) {
  const istDay = new Date(now.getTime() + 330 * 60_000).toISOString().slice(0, 10);
  const start = new Date(`${istDay}T00:00:00+05:30`);
  return { start, end: new Date(start.getTime() + 86_400_000) };
}

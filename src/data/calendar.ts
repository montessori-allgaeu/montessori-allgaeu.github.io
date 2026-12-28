const berlinDate = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Berlin" });

/** ISO calendar days compare lexically, independently of the visitor's time zone. */
export const today = (now = new Date()) => berlinDate.format(now);

export function periodStatus(day: string, from?: string, until?: string) {
  if (from && day < from) return "upcoming";
  if (until && day > until) return "expired";
  return "active";
}

export function addDays(iso: string, days: number) {
  const date = new Date(iso + "T00:00:00Z");
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

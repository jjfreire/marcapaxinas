// Wall times in the club's time zone <-> instants, with Intl only (no
// date library). A wall time is "YYYY-MM-DDTHH:mm", what an
// <input type="datetime-local"> gives. The server may run on UTC
// (Vercel), so anything with an hour goes through the club's zone.

const WALL = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/;

export function isTimeZone(zone: string): boolean {
  try {
    new Intl.DateTimeFormat("en", { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

// Every zone the runtime knows, for the club setting.
export function timeZones(): string[] {
  return Intl.supportedValuesOf("timeZone");
}

function parts(date: Date, zone: string) {
  const values = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone: zone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    })
      .formatToParts(date)
      .filter((p) => p.type !== "literal")
      .map((p) => [p.type, Number(p.value)]),
  );
  return values as Record<"year" | "month" | "day" | "hour" | "minute" | "second", number>;
}

// How far ahead of UTC `zone` is at `date`, in ms.
function offset(date: Date, zone: string) {
  const p = parts(date, zone);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return asUtc - Math.floor(date.getTime() / 1000) * 1000;
}

// "2027-01-10T22:00" in Europe/Madrid -> the instant 21:00 UTC. Null for
// a date that doesn't exist (30 February). A wall time skipped by a DST
// change lands an hour later; a repeated one (02:30 on the night clocks
// go back), on its second occurrence.
export function wallToInstant(wall: string, zone: string): Date | null {
  const m = WALL.exec(wall);
  if (!m) return null;
  const [, y, mo, d, h, mi] = m.map(Number);
  const guess = Date.UTC(y, mo - 1, d, h, mi);
  const check = new Date(guess);
  if (check.getUTCMonth() !== mo - 1 || check.getUTCDate() !== d || h > 23 || mi > 59) return null;
  const first = guess - offset(new Date(guess), zone);
  return new Date(guess - offset(new Date(first), zone));
}

export function instantToWall(date: Date, zone: string): string {
  const p = parts(date, zone);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${p.year}-${pad(p.month)}-${pad(p.day)}T${pad(p.hour)}:${pad(p.minute)}`;
}

// The wall time `days` from `now` at `hour`:00, in `zone`: the default
// deadlines of a new vote (7 and 14 days ahead, 22:00).
export function wallDaysAhead(now: Date, zone: string, days: number, hour: number): string {
  const today = instantToWall(now, zone).slice(0, 10);
  const [y, m, d] = today.split("-").map(Number);
  const day = new Date(Date.UTC(y, m - 1, d + days));
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${day.getUTCFullYear()}-${pad(day.getUTCMonth() + 1)}-${pad(day.getUTCDate())}T${pad(hour)}:00`;
}

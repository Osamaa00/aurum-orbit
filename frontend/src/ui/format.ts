const nf = new Intl.NumberFormat('en-US');

export function fmtInt(n: number): string {
  return nf.format(Math.round(n));
}

export function fmtFixed(n: number, digits = 1): string {
  return n.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

export function fmtUtc(ms: number): { date: string; time: string } {
  const iso = new Date(ms).toISOString();
  return { date: iso.slice(0, 10), time: iso.slice(11, 19) };
}

export function fmtAge(fromIso: string, nowMs: number): string {
  const minutes = Math.round((nowMs - Date.parse(fromIso)) / 60_000);
  if (!Number.isFinite(minutes)) return 'unknown';
  if (Math.abs(minutes) < 1) return 'just now';
  const abs = Math.abs(minutes);
  const unit = abs < 60 ? `${abs} min` : abs < 2880 ? `${Math.round(abs / 60)} h` : `${Math.round(abs / 1440)} d`;
  return minutes >= 0 ? `${unit} ago` : `in ${unit}`;
}

export function fmtLat(deg: number): string {
  return `${fmtFixed(Math.abs(deg), 2)}° ${deg >= 0 ? 'N' : 'S'}`;
}

export function fmtLon(deg: number): string {
  return `${fmtFixed(Math.abs(deg), 2)}° ${deg >= 0 ? 'E' : 'W'}`;
}

export function fmtRate(rate: number): string {
  return rate === 1 ? 'Live speed' : `${fmtInt(rate)}x`;
}

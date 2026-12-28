/* Demo dates are written in India time. Reading the parts from the text keeps them the same on any machine. */
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
export const DAYPARTS = ["Night", "Morning", "Afternoon", "Evening"];
export const DAYPART_HOURS = ["12 AM – 8 AM", "8 AM – 12 PM", "12 PM – 4 PM", "4 PM – 12 AM"];

const OFFSET_MS = 5.5 * 3600_000;
/** A moment as an India-time ISO string, the form used in the data. */
export const toIso = (ms: number) => new Date(ms + OFFSET_MS).toISOString().slice(0, 19) + "+05:30";

export const monthKey = (iso: string) => iso.slice(0, 7);
export const monthLabel = (key: string) => MONTHS[Number(key.slice(5, 7)) - 1] ?? key;
export const shortDay = (iso: string) => `${Number(iso.slice(8, 10))} ${MONTHS[Number(iso.slice(5, 7)) - 1]}`;
export const day = (iso: string) => `${shortDay(iso)} ${iso.slice(0, 4)}`;
export const dateTime = (iso: string) => `${day(iso)}, ${iso.slice(11, 16)}`;
export const weekday = (iso: string) => (new Date(`${iso.slice(0, 10)}T00:00:00Z`).getUTCDay() + 6) % 7;
export const daypart = (iso: string) => {
  const h = Number(iso.slice(11, 13));
  return h < 8 ? 0 : h < 12 ? 1 : h < 16 ? 2 : 3;
};
export const clockText = (ms: number) => {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};
export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function downloadCsv(name: string, rows: (string | number)[][]) {
  const csv = rows.map((r) => r.map((c) => (/[",\n]/.test(String(c)) ? `"${String(c).replace(/"/g, '""')}"` : String(c))).join(",")).join("\n");
  const url = URL.createObjectURL(new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

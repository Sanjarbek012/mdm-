const MONTHS = [
  'yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun',
  'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr',
];

const pad = (n: number) => String(n).padStart(2, '0');

/** "YYYY-MM-DD" haqiqiy sanami */
export function isValidDate(date: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const dt = new Date(Date.UTC(y, mo - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d;
}

/** Sanaga n oy qo'shadi. 31-yanvar + 1 oy = 28/29-fevral (oy oxiri) */
export function addMonths(date: string, n: number): string {
  const [y, m, d] = date.split('-').map(Number);
  const total = m - 1 + n;
  const yy = y + Math.floor(total / 12);
  const mm = ((total % 12) + 12) % 12;
  const lastDay = new Date(Date.UTC(yy, mm + 1, 0)).getUTCDate();
  return `${yy}-${pad(mm + 1)}-${pad(Math.min(d, lastDay))}`;
}

/** To'lov kunining boshlanishi (00:00, mahalliy vaqt) — millisekundlarda */
export function dayStartMs(date: string, offset: string): number {
  return Date.parse(`${date}T00:00:00${offset}`);
}

/** 2027-01-02 → "2-yanvar 2027" */
export function formatDateUz(date: string): string {
  const [y, m, d] = date.split('-').map(Number);
  return `${d}-${MONTHS[m - 1]} ${y}`;
}

/** 1500000 → "1 500 000" */
export function formatSum(n: number): string {
  return Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}

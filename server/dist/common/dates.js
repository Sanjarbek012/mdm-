"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.isValidDate = isValidDate;
exports.addMonths = addMonths;
exports.dayStartMs = dayStartMs;
exports.formatDateUz = formatDateUz;
exports.formatSum = formatSum;
const MONTHS = [
    'yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun',
    'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr',
];
const pad = (n) => String(n).padStart(2, '0');
function isValidDate(date) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
    if (!m)
        return false;
    const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
    const dt = new Date(Date.UTC(y, mo - 1, d));
    return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d;
}
function addMonths(date, n) {
    const [y, m, d] = date.split('-').map(Number);
    const total = m - 1 + n;
    const yy = y + Math.floor(total / 12);
    const mm = ((total % 12) + 12) % 12;
    const lastDay = new Date(Date.UTC(yy, mm + 1, 0)).getUTCDate();
    return `${yy}-${pad(mm + 1)}-${pad(Math.min(d, lastDay))}`;
}
function dayStartMs(date, offset) {
    return Date.parse(`${date}T00:00:00${offset}`);
}
function formatDateUz(date) {
    const [y, m, d] = date.split('-').map(Number);
    return `${d}-${MONTHS[m - 1]} ${y}`;
}
function formatSum(n) {
    return Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}
//# sourceMappingURL=dates.js.map
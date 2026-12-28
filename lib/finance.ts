/**
 * Decimal-safe financial calculation utilities for Qurtaba Academy ERP.
 * All currency math uses integer minor units (paisa, 100 paisa = 1 PKR)
 * to eliminate IEEE-754 floating-point rounding errors.
 */

export function toMinorUnits(amount: number | string | null | undefined): number {
  const num = Number(amount);
  if (!Number.isFinite(num)) return 0;
  return Math.round(num * 100);
}

export function fromMinorUnits(minor: number): number {
  if (!Number.isFinite(minor)) return 0;
  return Math.round(minor) / 100;
}

export function addMoney(...amounts: Array<number | string | null | undefined>): number {
  let totalMinor = 0;
  for (const amt of amounts) {
    totalMinor += toMinorUnits(amt);
  }
  return fromMinorUnits(totalMinor);
}

export function subtractMoney(a: number | string | null | undefined, b: number | string | null | undefined): number {
  return fromMinorUnits(toMinorUnits(a) - toMinorUnits(b));
}

export function calculateNetPay(basicSalary: number, bonus = 0, deductions = 0): number {
  const minor = toMinorUnits(basicSalary) + toMinorUnits(bonus) - toMinorUnits(deductions);
  return fromMinorUnits(Math.max(0, minor));
}

export function calculateFeeBalance(totalFee: number, paidAmount: number, discount = 0): {
  netPayable: number;
  paid: number;
  outstanding: number;
  advance: number;
} {
  const totalM = Math.max(0, toMinorUnits(totalFee));
  const discountM = Math.max(0, Math.min(totalM, toMinorUnits(discount)));
  const netPayableM = totalM - discountM;
  const paidM = Math.max(0, toMinorUnits(paidAmount));
  const diff = netPayableM - paidM;
  return {
    netPayable: fromMinorUnits(netPayableM),
    paid: fromMinorUnits(paidM),
    outstanding: diff > 0 ? fromMinorUnits(diff) : 0,
    advance: diff < 0 ? fromMinorUnits(-diff) : 0,
  };
}

export function calculatePercentage(obtained: number, total: number, decimals = 1): number {
  if (!Number.isFinite(total) || total <= 0) return 0;
  const factor = Math.pow(10, decimals);
  return Math.round((obtained / total) * 100 * factor) / factor;
}

export function calculateLetterGrade(pct: number): string {
  if (pct >= 90) return 'A+';
  if (pct >= 80) return 'A';
  if (pct >= 70) return 'B';
  if (pct >= 60) return 'C';
  if (pct >= 50) return 'D';
  return 'F';
}

// All amounts are in Sierra Leonean Leones (SLE, symbol Le).
export const money = (n: number | string | null | undefined) =>
  'Le ' + Number(n ?? 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

/** Normalises an Indian mobile number to 91XXXXXXXXXX, or returns null if invalid. */
export function normalizeIndianMobile(input: string): string | null {
  const digits = input.replace(/\D/g, "");
  const ten = digits.length === 12 && digits.startsWith("91") ? digits.slice(2) : digits.length === 11 && digits.startsWith("0") ? digits.slice(1) : digits;
  if (!/^[6-9]\d{9}$/.test(ten)) return null;
  return `91${ten}`;
}

export function displayPhone(p: string | null | undefined): string {
  if (!p) return "—";
  const ten = p.startsWith("91") && p.length === 12 ? p.slice(2) : p;
  return `+91 ${ten.slice(0, 5)} ${ten.slice(5)}`;
}

export function maskPhone(p: string): string {
  const ten = p.startsWith("91") && p.length === 12 ? p.slice(2) : p;
  return `+91 ${ten.slice(0, 2)}XXXXX${ten.slice(7)}`;
}

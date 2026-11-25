// No 0/O/1/I so references are easy to read out over the phone.
const ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
const REF_PATTERN = new RegExp(`^MOTC-[${ALPHABET}]{6}$`);

/** Public order reference, e.g. MOTC-7KQ2X9. */
export function generateOrderRef(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  return `MOTC-${Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join("")}`;
}

export const isOrderRef = (value: string) => REF_PATTERN.test(value);

/**
 * Our order ref at the start of a provider reference (e.g. "MOTC-7KQ2X9-C",
 * "MOTC-7KQ2X9-R1a2b-D"), or undefined if there is none.
 */
export function orderRefFrom(value: string): string | undefined {
  const ref = value.trim().toUpperCase().slice(0, 11);
  return isOrderRef(ref) ? ref : undefined;
}

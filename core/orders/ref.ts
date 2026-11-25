// No 0/O/1/I so references are easy to read out over the phone.
const ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
const REF_PATTERN = new RegExp(`^MOTC-[${ALPHABET}]{6}$`);

/** Public order reference, e.g. MOTC-7KQ2X9. */
export function generateOrderRef(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  return `MOTC-${Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join("")}`;
}

export const isOrderRef = (value: string) => REF_PATTERN.test(value);

import { stripSpaces } from "./validation";

/** Normalises a valid Ugandan number to international form: 0772… → 256772… */
export function toInternationalMsisdn(value: string) {
  const digits = stripSpaces(value).replace(/^\+/, "");
  return digits.startsWith("256") ? digits : `256${digits.slice(1)}`;
}

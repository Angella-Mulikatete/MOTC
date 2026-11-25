/** Shows a value, or a placeholder when the user has chosen to hide amounts. */
export function Masked({ hidden, children }: { hidden: boolean; children: React.ReactNode }) {
  if (!hidden) return <>{children}</>;
  return <span aria-label="Amount hidden">•••</span>;
}

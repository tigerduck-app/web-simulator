/** What the search of the settings was asked to light up, by its title and, where titles repeat, its section's. A page that does not open within some seconds lets it go. */
let asked: { label: string; section?: string; at: number } | undefined;
const WAITS_MS = 3000;

export function requestFlash(label: string, section?: string): void {
  asked = { label, section, at: performance.now() };
}
/** Whether that is this one, which nothing else gets then. */
export function claimFlash(label: string, section?: string): boolean {
  if (!asked || asked.label !== label || asked.section !== section || performance.now() - asked.at > WAITS_MS) return false;
  asked = undefined;
  return true;
}

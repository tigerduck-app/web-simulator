/** Copies words. The phone's own system says so, which the simulator leaves to the visitor's. */
export const copy = (words: string) => void navigator.clipboard?.writeText(words).catch(() => {});

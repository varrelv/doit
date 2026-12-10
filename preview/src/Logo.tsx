/* doit mark: the user's logo, redrawn as a vector (red tile, white corner stroke). Word stays lowercase. */
export function Logo({ size = 30 }: { size?: number }) {
  return (
    <span className="logo" aria-label="doit">
      <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden><rect width="100" height="100" rx="24" fill="#9e0629"/><path d="M17.7 21.4H69Q77.1 21.4 77.1 29.5V78.4" fill="none" stroke="#fff" strokeWidth="13.6" strokeLinecap="round" strokeLinejoin="round"/></svg>
      <span className="logo-word" aria-hidden>doit</span>
    </span>
  );
}

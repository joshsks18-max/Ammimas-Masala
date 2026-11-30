/** Brand mark: a brass bowl with a mound of chilli powder and a ghee-gold rim. Original artwork (inline SVG). */
export function BrandMark({ className = "brand-mark" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 40 40" aria-hidden="true">
      <circle cx="20" cy="20" r="19" fill="#9c2a1a" />
      <path d="M9 21h22a11 9 0 0 1-22 0z" fill="#c7972f" />
      <path d="M9 21h22" stroke="#fbe6b4" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M12.5 20.5c1.5-5 4-7.5 7.5-7.5s6 2.5 7.5 7.5z" fill="#e0532f" />
      <path d="M20 9.5c1.2 1.4 1.2 2.6 0 3.8" stroke="#2f6b3a" strokeWidth="1.6" fill="none" strokeLinecap="round" />
    </svg>
  );
}

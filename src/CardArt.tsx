/** Purely decorative pieces of the drawn credit card. No card data is ever shown or stored. */
export function CardArt() {
  return (
    <span className="card-art" aria-hidden="true">
      <svg width="40" height="30" viewBox="0 0 40 30">
        <rect width="40" height="30" rx="6" fill="#e9c46a" />
        <path d="M0 10h12v10H0M40 10H28v10h12M12 0v30M28 0v30M12 15h16" fill="none" stroke="#8a6a1c" strokeWidth="1.2" />
      </svg>
      <svg width="20" height="24" viewBox="0 0 20 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
        <path d="M3 8q3 4 0 8M8 5q5 7 0 14M13 2q8 10 0 20" />
      </svg>
    </span>
  )
}

/** The stitched front pocket that makes an account look like a wallet. */
export function Pocket() {
  return (
    <svg className="pocket" viewBox="0 0 340 146" preserveAspectRatio="none" aria-hidden="true">
      <path d="M0 18H112C132 18 132 40 152 40H188C208 40 208 18 228 18H340V146H0Z" fill="#d3efe1" />
      <path d="M10 28H108C126 28 128 50 152 50H188C212 50 214 28 232 28H330" fill="none" stroke="#047a4e" strokeOpacity=".55" strokeDasharray="4 4" />
    </svg>
  )
}

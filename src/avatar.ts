/** The header portrait: a hooded adventurer, cropped to head and shoulders. Combat keeps the pixel sprite. */
export function adventurerAvatar(size = 38): string {
  const h = Math.round(size * 1.05);
  return `<svg width="${size}" height="${h}" viewBox="8 2 60 78" role="img" aria-label="Your adventurer">
    <path d="M14 80 C14 60 22 50 38 50 C54 50 62 60 62 80 Z" fill="#2F5E24"/>
    <path d="M16 34 C16 16 26 8 38 8 C50 8 60 16 60 34 C60 46 52 54 38 54 C24 54 16 46 16 34 Z" fill="#3F7A2E"/>
    <ellipse cx="38" cy="36" rx="15" ry="15" fill="#F2C9A0"/>
    <path d="M23 32 C24 22 31 19 38 19 C46 19 52 22 53 32 C47 27 43 26 38 28 C33 26 28 27 23 32 Z" fill="#7A4A2A"/>
    <ellipse cx="32" cy="37" rx="2.4" ry="3" fill="#1B1F17"/>
    <ellipse cx="44" cy="37" rx="2.4" ry="3" fill="#1B1F17"/>
    <ellipse cx="28" cy="42" rx="3" ry="1.8" fill="#FF9A8A" opacity="0.7"/>
    <ellipse cx="48" cy="42" rx="3" ry="1.8" fill="#FF9A8A" opacity="0.7"/>
    <path d="M35 44 Q38 46.5 41 44" fill="none" stroke="#8A4A3A" stroke-width="1.6" stroke-linecap="round"/>
  </svg>`;
}

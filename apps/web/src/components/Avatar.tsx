import type { Avatar } from '@plauderkiste/shared';
import type { ReactNode } from 'react';

/** Five-pointed star around (cx, cy). */
function star(cx: number, cy: number, outer: number, inner: number): string {
  const points: string[] = [];
  for (let i = 0; i < 10; i++) {
    const radius = i % 2 === 0 ? outer : inner;
    const angle = (Math.PI / 5) * i - Math.PI / 2;
    points.push(`${(cx + radius * Math.cos(angle)).toFixed(1)},${(cy + radius * Math.sin(angle)).toFixed(1)}`);
  }
  return points.join(' ');
}

/** Flat shapes without outlines, like the characters in the room. Each picture fills a 96 by 96 box. */
const PICTURES: Record<Avatar, { background: string; shapes: ReactNode }> = {
  star: {
    background: '#4F5FCC',
    shapes: (
      <>
        <polygon points={star(48, 50, 30, 13)} fill="#FFD24A" />
        <polygon points={star(48, 50, 17, 7.5)} fill="#FFE48A" />
        <circle cx="20" cy="24" r="3" fill="#C9D0FF" />
        <circle cx="78" cy="30" r="2" fill="#C9D0FF" />
        <circle cx="74" cy="74" r="3" fill="#C9D0FF" />
      </>
    ),
  },
  rocket: {
    background: '#1E2452',
    shapes: (
      <>
        <circle cx="20" cy="26" r="2" fill="#AEB8F2" />
        <circle cx="76" cy="20" r="2.5" fill="#AEB8F2" />
        <circle cx="80" cy="62" r="2" fill="#AEB8F2" />
        <g transform="rotate(35 48 48)">
          <path d="M40 66 L32 80 L44 74 Z M56 66 L64 80 L52 74 Z" fill="#E0527B" />
          <path d="M43 74 Q48 92 53 74 Z" fill="#FFD24A" />
          <path d="M48 12 C62 26 62 54 58 74 L38 74 C34 54 34 26 48 12 Z" fill="#F3F4FC" />
          <path d="M48 12 C54 18 57.5 25 59 32 L37 32 C38.5 25 42 18 48 12 Z" fill="#E0527B" />
          <circle cx="48" cy="46" r="7" fill="#27BFB0" />
          <circle cx="46" cy="44" r="2.5" fill="#B9F3EC" />
        </g>
      </>
    ),
  },
  sun: {
    background: '#6FBFFF',
    shapes: (
      <>
        <g fill="#FFB85C">
          {[0, 45, 90, 135, 180, 225, 270, 315].map((angle) => (
            <rect key={angle} x="44" y="10" width="8" height="16" rx="4" transform={`rotate(${angle} 48 48)`} />
          ))}
        </g>
        <circle cx="48" cy="48" r="22" fill="#FFD24A" />
        <circle cx="40" cy="45" r="3" fill="#1E2452" />
        <circle cx="56" cy="45" r="3" fill="#1E2452" />
        <path d="M39 54 Q48 63 57 54" fill="none" stroke="#1E2452" strokeWidth="3" strokeLinecap="round" />
      </>
    ),
  },
  moon: {
    background: '#33429A',
    shapes: (
      <>
        <path d="M58 16 A34 34 0 1 0 80 62 A27 27 0 0 1 58 16 Z" fill="#FFF3C4" />
        <circle cx="40" cy="52" r="4" fill="#F1DE9A" />
        <circle cx="52" cy="68" r="3" fill="#F1DE9A" />
        <polygon points={star(72, 28, 7, 3)} fill="#FFD24A" />
        <circle cx="24" cy="22" r="2" fill="#C9D0FF" />
      </>
    ),
  },
  leaf: {
    background: '#CFEBD2',
    shapes: (
      <>
        <path d="M22 74 C16 40 40 18 78 18 C80 54 58 80 22 74 Z" fill="#3D9467" />
        <path d="M22 74 C16 40 40 18 78 18 C56 30 36 50 22 74 Z" fill="#5DBB78" />
        <path d="M20 78 C34 54 52 36 72 24" fill="none" stroke="#2F7459" strokeWidth="3" strokeLinecap="round" />
      </>
    ),
  },
  fish: {
    background: '#8FD9E8',
    shapes: (
      <>
        <path d="M66 48 L86 32 L84 64 Z" fill="#E3701F" />
        <ellipse cx="44" cy="48" rx="28" ry="19" fill="#F28A3C" />
        <path d="M34 31 Q46 20 56 31 Z" fill="#E3701F" />
        <path d="M44 48 Q54 56 50 66 Q42 62 44 48 Z" fill="#FFB877" />
        <circle cx="30" cy="44" r="5" fill="#fff" />
        <circle cx="29" cy="44" r="2.5" fill="#1E2452" />
        <circle cx="14" cy="26" r="3" fill="#D8F4FA" />
        <circle cx="20" cy="16" r="2" fill="#D8F4FA" />
      </>
    ),
  },
  kite: {
    background: '#D6EFFF',
    shapes: (
      <>
        <path d="M48 10 L72 40 L48 66 L24 40 Z" fill="#E0527B" />
        <path d="M48 10 L72 40 L48 40 Z" fill="#FFD24A" />
        <path d="M48 40 L48 66 L24 40 Z" fill="#C63E68" />
        <path
          d="M48 66 Q40 74 50 80 Q58 85 50 92"
          fill="none"
          stroke="#1E2452"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
        <path d="M40 73 l10 2 l-8 6 Z M58 83 l-10 0 l7 7 Z" fill="#4F5FCC" />
      </>
    ),
  },
  cloud: {
    background: '#AEB8F2',
    shapes: (
      <>
        <circle cx="66" cy="34" r="15" fill="#FFD24A" />
        <path d="M24 70 A14 14 0 0 1 28 43 A18 18 0 0 1 62 40 A15 15 0 0 1 72 70 Z" fill="#fff" />
        <path d="M24 70 A14 14 0 0 1 20 60 L78 60 A15 15 0 0 1 72 70 Z" fill="#E4E8FB" />
      </>
    ),
  },
};

export function AvatarPicture({ avatar, size = 96 }: { avatar: Avatar; size?: number }) {
  const picture = PICTURES[avatar];
  return (
    <svg className="avatar" viewBox="0 0 96 96" width={size} height={size} aria-hidden="true" focusable="false">
      <circle cx="48" cy="48" r="48" fill={picture.background} />
      {picture.shapes}
    </svg>
  );
}

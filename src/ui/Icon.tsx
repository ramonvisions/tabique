/** Iconos propios de la interfaz, en una retícula de 24 px. */
import type { ReactNode } from 'react'

const P = {
  select: <path d="M6 3.5l12.5 8-5.6 1.3L10.4 18z" />,
  ext: <path d="M4 19V5h16" strokeWidth="4.2" strokeLinecap="butt" />,
  int: (
    <>
      <path d="M4 4.5h16M4 19.5h16" opacity=".45" />
      <path d="M12 4.5v15" strokeWidth="2.4" />
    </>
  ),
  door: (
    <>
      <path d="M2.5 19.5H6M18 19.5h3.5" strokeWidth="3" strokeLinecap="butt" />
      <path d="M6 19.5v-12a12 12 0 0 1 12 12" />
    </>
  ),
  window: (
    <>
      <path d="M2 12h3.5M18.5 12H22" strokeWidth="4.5" strokeLinecap="butt" />
      <path d="M5.5 9.5h13v5h-13zM5.5 12h13" />
    </>
  ),
  symbols: (
    <>
      <path d="M12 21v-6M4.5 15h15" />
      <path d="M5 7.5a7 7.5 0 0 0 14 0" />
    </>
  ),
  text: <path d="M5 7V5h14v2M12 5v14M9.5 19h5" />,
  erase: (
    <>
      <path d="M9 19.5h11" />
      <path d="M14.2 4.8l5 5a1.5 1.5 0 0 1 0 2.1L12 19.1H8.4l-3.6-3.6a1.5 1.5 0 0 1 0-2.1l8.3-8.6a.8.8 0 0 1 1.1 0zM9 9.2l6.3 6.3" />
    </>
  ),
  conn: (
    <>
      <circle cx="5" cy="18" r="2.6" />
      <circle cx="19" cy="6" r="2.6" />
      <path d="M7 16C8.5 9 12 7 16.4 6.3" strokeDasharray="2.6 2.6" />
    </>
  ),
  undo: <path d="M8.5 5L4 9.5 8.5 14M4.5 9.5H14a5 5 0 0 1 0 10h-3" />,
  redo: <path d="M15.5 5L20 9.5 15.5 14M19.5 9.5H10a5 5 0 0 0 0 10h3" />,
  plans: (
    <>
      <path d="M8 3.5h11.5V17H8z" />
      <path d="M8 7H4.5v13.5H16V17" />
    </>
  ),
  share: <path d="M12 15V3.5M8 7l4-3.7L16 7M7 10.5H5V20.5h14V10.5h-2" />,
  fit: <path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5M9 12h6M12 9v6" />,
  view: (
    <>
      <path d="M4 4h16v16H4z" />
      <path d="M4 9.3h16M4 14.7h16M9.3 4v16M14.7 4v16" opacity=".6" />
    </>
  ),
  magnet: <path d="M5 4h4.5v8a2.5 2.5 0 0 0 5 0V4H19v8a7 7 0 0 1-14 0zM5 7.5h4.5M14.5 7.5H19" />,
  free: <path d="M3.5 17c3-9 5.5-9 6.5-4s3 5 4.5 0 3.5-5 6-6" />,
  line: <path d="M4 19L20 5M2.5 19a1.5 1.5 0 1 0 3 0 1.5 1.5 0 1 0-3 0zM18.5 5a1.5 1.5 0 1 0 3 0 1.5 1.5 0 1 0-3 0z" />,
  rect: <path d="M4 6h16v12H4z" strokeWidth="2.6" />,
  rotate: <path d="M19.5 12a7.5 7.5 0 1 1-2.4-5.5M17.5 2.5v4.3h-4.3" />,
  copy: <path d="M9 9h11v11H9zM5.5 15H4V4h11v1.5" />,
  duplicate: <path d="M9 9h11v11H9zM5.5 15H4V4h11v1.5M14.5 12v5M12 14.5h5" />,
  paste: <path d="M9 5H5v15.5h14V5h-4M9 3.5h6v3.5H9zM12 10.5v6M9.5 14l2.5 2.5 2.5-2.5" />,
  trash: <path d="M4.5 6.5h15M9.5 6.5V4h5v2.5M6.5 6.5l.8 14h9.4l.8-14M10.3 10.5v6M13.7 10.5v6" />,
  tune: (
    <>
      <path d="M4 7h9M17.5 7H20M4 17h2.5M11 17h9" />
      <circle cx="15.2" cy="7" r="2.3" />
      <circle cx="8.8" cy="17" r="2.3" />
    </>
  ),
  flipH: (
    <>
      <path d="M12 3.5v17" strokeDasharray="2.2 2.8" />
      <path d="M8.5 7.5v9L3 16.5zM15.5 7.5v9l5.5 0z" />
    </>
  ),
  flipV: (
    <>
      <path d="M3.5 12h17" strokeDasharray="2.2 2.8" />
      <path d="M7.5 8.5h9L16.5 3zM7.5 15.5h9l0 5.5z" />
    </>
  ),
  edit: <path d="M4 20l1-4.5L16.5 4 20 7.5 8.5 19zM14 6.5L17.5 10" />,
  multi: (
    <>
      <path d="M4 4h16v16H4z" strokeDasharray="3 3" />
      <path d="M8 12.3l2.8 2.7L16 9.5" />
    </>
  ),
  plus: <path d="M12 5v14M5 12h14" />,
  minus: <path d="M5 12h14" />,
  close: <path d="M6 6l12 12M18 6L6 18" />,
  check: <path d="M4.5 12.5l5 5L19.5 7" />,
  more: (
    <g fill="currentColor" stroke="none">
      <circle cx="5" cy="12" r="1.9" />
      <circle cx="12" cy="12" r="1.9" />
      <circle cx="19" cy="12" r="1.9" />
    </g>
  ),
  up: <path d="M12 19V5M6 11l6-6 6 6" />,
  down: <path d="M12 5v14M6 13l6 6 6-6" />,
  left: <path d="M19 12H5M11 6l-6 6 6 6" />,
  right: <path d="M5 12h14M13 6l6 6-6 6" />,
  import: <path d="M12 3.5V15M8 11.5l4 3.7 4-3.7M5 14.5v6h14v-6" />,
  grid: (
    <g fill="currentColor" stroke="none">
      {[5, 12, 19].flatMap((x) => [5, 12, 19].map((y) => <circle key={`${x}${y}`} cx={x} cy={y} r="1.8" />))}
    </g>
  ),
  phone: <path d="M7 2.5h10v19H7zM10.5 18.5h3" />,
  shapeCorner: <path d="M4 19V6h16" />,
  shapeCurve: <path d="M4 19C5 9 11 5 20 5" />,
  shapeLine: <path d="M4 19L20 5" />
} satisfies Record<string, ReactNode>

export type IconName = keyof typeof P

export function Icon({ n, size = 24 }: { n: IconName; size?: number }) {
  return (
    <svg
      className="icono"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {P[n]}
    </svg>
  )
}

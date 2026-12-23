const drawings = {
  search: 'M17 17l5 5 M19 10.8a8.2 8.2 0 1 1-16.4 0 8.2 8.2 0 0 1 16.4 0',
  arrow:'M4 12h16m-7-7 7 7-7 7',
  upRight: 'M5 19 19 5M6 5h13v13',
  right:'m9 5 7 7-7 7',
  left:'m15 5-7 7 7 7',
  menu:'M2 7h20M7 16h15',
  close:'m5 5 14 14M5 19 19 5',
  prize:'M6 3h12v5a6 6 0 0 1-12 0zM6 5H2q0 6 5 6m11-6h4q0 6-5 6m-5 3v5m-5 2h10',
  radio:'M5 4a10.8 10.8 0 0 0 0 16M8 7a6.8 6.8 0 0 0 0 10m8 0a6.8 6.8 0 0 0 0-10m3-3a10.8 10.8 0 0 1 0 16M14 12a2 2 0 1 1-4 0 2 2 0 0 1 4 0',
  calendar:'M4 5h16q1 0 1 1v14q0 1-1 1H4q-1 0-1-1V6q0-1 1-1ZM7 3v4m10-4v4M3 10h18M8 15h.2m3.8 0h.2m3.8 0h.2',
  pin:'M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0ZM15 10a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
  map:'M2 5 8 2l8 3 6-3v17l-6 3-8-3-6 3zM8 2v17m8-14v17',
  flash:'m14 1-11 13h8l-1 9 11-14h-8z',
  play:'M6 3 21 12 6 21Z',
  pause:'M6 4h4v16H6zM15 4h4v16h-4z',
  person:'M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM4 21a8 7 0 0 1 16 0',
  clock:'M22 12A10 10 0 1 1 2 12a10 10 0 0 1 20 0M12 6v6l4 2',
  pick:'M22 12a10 10 0 1 1-10-10M17 12a5 5 0 1 1-5-5m0 5L22 2m-4 0v4h4',
  steps:'M2 12h5l3-9 4 18 3-9h5',
  bag:'M4 8h16l1.5 13h-19ZM8 10V6a4 4 0 0 1 8 0v4',
  ball:'M22 12A10 10 0 1 1 2 12a10 10 0 1 1 20 0M12 2v20M2 12h20M5 5c5 4 5 10 0 14M19 5c-5 4-5 10 0 14',
  home:'m2 11 10-9 10 9m-17-2v12h5v-7h4v7h5V9',
  refresh:'M20.5 10A8.8 8.8 0 1 0 20 16m.5-12v6h-6',
  up:'M12 21V3m-7 7 7-7 7 7',
  star:'m12 2 3 6.5 7 1-5.1 5 1.2 7L12 18l-6.1 3.5 1.2-7L2 9.5l7-1z',
  link:'m9 15 6-6m-5-2 3-3a5 5 0 0 1 7 7l-3 3m-3 3-3 3a5 5 0 0 1-7-7l3-3',
}
export type IconName = keyof typeof drawings
export function Icon({ name, size = 20 }: { name: IconName, size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" fill={name === 'play' || name === 'pause' ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d={drawings[name]} />
  </svg>
}

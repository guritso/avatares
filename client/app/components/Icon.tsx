const paths = {
  account: 'M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM4 21v-2a8 6 0 0 1 16 0v2H4Z',
  rotate: 'M20 4v6h-6M20 10a8.5 8.5 0 1 0-1 7',
  flip: 'M12 2v20M3 18h5V6L3 18ZM21 18h-5V6l5 12Z',
  square: 'M4 4h16v16H4z',
  circle: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z',
  plus: 'M5 12h14M12 5v14',
  minus: 'M5 12h14',
  reset: 'M4 4v6h6M4 10a8.5 8.5 0 1 1 1 7',
  arrow: 'M4 12h16m-6-6 6 6-6 6',
  external: 'M5 19 19 5M7 5h12v12',
  shuffle:
    'M3 6h3c4 0 8 12 12 12h3m-3-3 3 3-3 3M3 18h3c1 0 2-1 3-2.5M15 8c1-1 2-2 3-2h3m-3-3 3 3-3 3',
  upload: 'M4 15v5h16v-5M12 15V3M7 8l5-5 5 5',
  download: 'M4 16v4h16v-4M12 15V3M7 10l5 5 5-5',
  trash: 'M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7',
  check: 'M4 12l5 5L20 6',
  copy: 'M9 9h12v12H9zM15 6V3H3v12h3',
  close: 'M5 5l14 14M19 5 5 19',
  logout: 'M10 4H4v16h6M9 12h12m-5-5 5 5-5 5',
  shield: 'M12 2L3 6v5c0 6 6 10 9 11 3-1 9-5 9-11V6zM8 12l3 3 5-6',
  refresh: 'M21 10A9 9 0 1 0 20 17M21 4v6h-6',
};
export function Icon({ name }: { name: keyof typeof paths }) {
  return (
    <svg
      aria-hidden="true"
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={paths[name]} />
    </svg>
  );
}

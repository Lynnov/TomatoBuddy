const paths = {
  gear: <><path d="m9.5 3 .6-1h3.8l.6 2.5 2 .95L19 4.4 21.6 8 20 10v3l1.6 2-2.6 4-2.6-.95-1.9 1L14 22h-4l-.6-2.95-2-.95-2.5.9-2.5-4L4 13v-3L2.4 8l2.5-3.6L7.5 5l2-1Z"/><circle cx="12" cy="12" r="3.2"/></>,
  paw: <g fill="currentColor" stroke="none"><ellipse cx="4" cy="10" rx="2.3" ry="3.2" transform="rotate(-22 4 10)"/><ellipse cx="9" cy="6" rx="2.4" ry="3.3"/><ellipse cx="15" cy="6" rx="2.4" ry="3.3"/><ellipse cx="20" cy="10" rx="2.3" ry="3.2" transform="rotate(22 20 10)"/><path d="M12 10c-3 0-4 2-6.5 5S5 22 9 21l3-1 3 1c4 1 6-3 3.5-6S15 10 12 10Z"/></g>,
  reset: <path d="M4 10a8 8 0 1 1 1 7M4 4v6h6"/>,
  play: <path d="M7 4v16l13-8Z" fill="currentColor"/>,
  pause: <path d="M8 5v14M16 5v14" strokeWidth="4"/>,
  back: <path d="M20 12H4m7-7-7 7 7 7"/>,
  cursor: <path d="m4 3 16 9-7 2-4 7Z" strokeWidth="2"/>,
  mini: <><rect x="2.5" y="4" width="19" height="16" rx="3"/><rect x="12" y="11" width="6" height="5.5" rx="1" fill="currentColor"/></>,
  expand: <path d="M4 10V4h6m4 0h6v6m0 4v6h-6m-4 0H4v-6"/>,
  fish: <><path d="M2 12c4-6 10-7 15-2l5-3v10l-5-3c-5 5-11 4-15-2Z" fill="#f9aa5c" stroke="#bb652a"/><circle cx="7" cy="11.5" r="1.1" fill="#784120" stroke="none"/></>,
  clock: <><circle cx="12" cy="12" r="9" fill="#d3e7cf" stroke="#65805e"/><path d="M12 7v5l3 2" stroke="#58744f"/></>,
  tomato: <><path fill="#ed6245" stroke="none" d="M11.9 6C2.4 2.7-1 14 4.6 19.3c3.7 3.4 11.2 3.5 14.9 0C25 14 21.7 2.5 11.9 6Z"/><path fill="#547950" stroke="none" d="m11 5-1-4 3-.3.1 4.3c2-2 4-2 6-1-1.6 1.5-3 2.4-4.5 2.6l2.3 2.7-5.1-1.6-5 1.6 2.1-2.8C7.3 6 6 5 5 4c2.5-1 4.1-.2 6 1Z"/><path stroke="#fff1cf" d="M5.4 13q.1-2 1.5-2.8"/></>,
};

export function Icon({ name, size = 18 }: { name: keyof typeof paths; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {paths[name]}
    </svg>
  );
}

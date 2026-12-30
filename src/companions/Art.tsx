const symbols = {
  left: <><path d="m15 6-6 6 6 6"/></>,
  right: <><path d="m9 6 6 6-6 6"/></>,
  down: <><path d="m6 9 6 6 6-6"/></>,
  next: <><path d="M4 12h16m-6-6 6 6-6 6"/></>,
  check: <><path d="m4.7 12.5 4.9 5L19.8 6.8"/></>,
  add: <><path d="M12 5v14M5 12h14"/></>,
  x: <><path d="m6 6 12 12M18 6 6 18"/></>,
  info: <><circle cx="12" cy="12" r="9"/><path d="M12 16.2v-5M12 7.8v-.1"/></>,
  warn: <><path d="m10.2 4.4-8 13.3a1.8 1.8 0 0 0 1.6 2.7h16.4a1.8 1.8 0 0 0 1.6-2.7l-8-13.3a2.1 2.1 0 0 0-3.6 0Z"/><path d="M12 9v4.7m0 3.2v.1"/></>,
  camera: <><path d="M5 7h2l1.6-3h6.8L17 7h2a2.5 2.5 0 0 1 2.5 2.5V17a2.5 2.5 0 0 1-2.5 2.5H5A2.5 2.5 0 0 1 2.5 17V9.5A2.5 2.5 0 0 1 5 7Z"/><circle cx="12" cy="13" r="3.6"/></>,
  picture: <><rect x="3" y="3" width="18" height="18" rx="3"/><path d="m3 16 5-5 5 5 3-3 5 5"/><circle cx="15.5" cy="8.5" r="1.5"/></>,
  swap: <><path d="M3 8h17l-4-4M21 16H4l4 4"/></>,
  edit: <><path d="M4 16 16 4a2.8 2.8 0 0 1 4 4L8 20l-5 1zm10-10 4 4M13 21h8"/></>,
  trash: <><path d="M4 6h16M9 6V3h6v3M6 6l1 14h10l1-14M10 10v6m4-6v6"/></>,
  cube: <><path d="m12 2 9 5v10l-9 5-9-5V7Zm0 10L3 7m9 5 9-5m-9 5v10"/></>,
  cat: <><path d="M3.6 12 4 4l5 3a11 11 0 0 1 6 0l5-3 .4 8c2 11.4-18.8 11.4-16.8 0Z"/><path d="M8.4 12v.6m7.2-.6v.6M11 15h2l-1 1Z"/></>,
  dog: <><path d="M7 6c2-2 8-2 10 0m-11 6c-2 11 14 11 12 0M7.4 6C4.8 3 1 9 2.4 13.3c2.7 3.9 4.3-4.2 5-7.3Zm9.2 0c2.6-3 6.4 3 5 7.3-2.7 3.9-4.3-4.2-5-7.3Z"/><path d="M9 11v.6m6-.6v.6m-4 3h2l-1 1Z"/></>,
  book: <><path d="M12 20c-3-2-6-2.3-10-1V5c3.8-1.8 7-1.7 10 .2C15 3.3 18.2 3.2 22 5v14c-4-1.3-7-1-10 1Zm0-14v14"/></>,
  spin: <><path d="M5.5 14.7C3.3 14 2 12.9 2 11.5c0-2.6 4.4-4.5 10-4.5s10 1.9 10 4.5-4.5 4.7-10 4.7h-2.5m3.6-3.8-3.7 3.8 3.7 3.5"/></>,
  lock: <><rect x="5.2" y="10" width="13.6" height="10.5" rx="2.7"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 4v2.3"/></>,
  save: <><path d="M5 4a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v17l-7-4-7 4Z"/></>,
};

export function Mark({name, size=18}:{name:keyof typeof symbols; size?:number}) {
  return <svg width={size} height={size} viewBox="0 0 24 24" stroke="currentColor" strokeLinecap="round"
    strokeLinejoin="round" strokeWidth="1.8" fill="none" aria-hidden="true">{symbols[name]}</svg>;
}

export function Meadow() {
  return <div className="pet-land" aria-hidden="true">
    <i className="sun"/><i className="pet-cloud"/>
    <svg className="meadow" viewBox="0 0 360 123" preserveAspectRatio="none">
      <path fill="#d2d2ac" d="M0 44C65 22 114 24 184 62C226 81 283 6 360 22V123H0Z"/>
      <path fill="#b0bc94" d="M0 72C89 56 116 62 185 82C218 95 290 39 360 45V123H0Z"/>
      <path fill="#dbe0b6" d="M0 61Q67 53 149 86Q200 101 270 84T360 80V123H0Z"/>
      <path fill="#f1e2bd" d="M0 91Q55 77 185 92T360 87V123H0Z"/>
      <path fill="#8d9e6c" d="M14 92q-11-11-5-12l9 10q-5-26 4-16l1 15q7-15 11-11t-7 14m289-3q-16-11-13-15t13 9q-5-27 3-22t1 22q8-18 13-15t-10 21"/>
      <g fill="#fff5de"><circle cx="48" cy="88" r="3"/><circle cx="54" cy="82" r="2"/><circle cx="294" cy="84" r="3"/><circle cx="336" cy="71" r="3"/></g>
      <path stroke="#d4b78c" strokeWidth="2" strokeLinecap="round" d="M42 108h9m8-4h2m224-1h7m13 5h3"/></svg>
  </div>;
}

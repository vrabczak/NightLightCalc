const paths = {
  map: '<path d="m3 5 6-2 6 3 6-2v15l-6 2-6-3-6 2zM9 3v15m6-12v15"/>',
  table: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M3 14h18M9 9v11"/>',
  route: '<circle cx="5" cy="18" r="2.5"/><circle cx="19" cy="6" r="2.5"/><path d="M7.5 18H17a3 3 0 0 0 0-6H7a3 3 0 0 1 0-6h9.5"/>',
  chart: '<path d="M3 3v17h18M5.5 15c3.5 0 3.5-8 7-8s3.5 6 8 6"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3 2"/>',
  calendar: '<rect x="3.5" y="5" width="17" height="16" rx="2.5"/><path d="M7.5 3v4M16.5 3v4M4 10h16"/>',
  pin: '<path d="M19.2 10.1c0 5.2-7.2 10.6-7.2 10.6S4.8 15.3 4.8 10.1a7.2 7.2 0 1 1 14.4 0z"/><circle cx="12" cy="10" r="2.2"/>',
  chevron: '<path d="m7 10 5 5 5-5"/>',
  locate: '<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3"/>',
  compass: '<circle cx="12" cy="12" r="9"/><path d="m16 8-2.7 5.3L8 16l2.7-5.3z"/>',
  navigate: '<path d="m20 4-6.2 16-2.9-7.2L4 10z"/>',
  sun: '<circle cx="12" cy="12" r="4.3"/><path d="M12 1.5v2.8m0 15.4v2.8M1.5 12h2.8m15.4 0h2.8M4.6 4.6l2 2m10.8 10.8 2 2m0-14.8-2 2M6.6 17.4l-2 2"/>',
  moon: '<path d="M20.2 14.2A8.8 8.8 0 0 1 9.8 3.8 8.8 8.8 0 1 0 20.2 14.2Z"/>',
  rise: '<path d="M2 17h20M4 20h16m-13-6a5.3 5.3 0 0 1 10 0M12 8V2m-3 3 3-3 3 3M5.2 10.9 3 9.5m15.8 1.4L21 9.5"/>',
  set: '<path d="M2 17h20M4 20h16m-13-6a5.3 5.3 0 0 1 10 0M12 2v6m-3-3 3 3 3-3M5.2 10.9 3 9.5m15.8 1.4L21 9.5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  play: '<path d="m7 4.5 12 7.5-12 7.5Z" fill="currentColor" stroke="none"/>',
  pause: '<path d="M7 5h3v14H7zm7 0h3v14h-3z" fill="currentColor" stroke="none"/>',
  prev: '<path d="m14.5 6-6 6 6 6"/>',
  next: '<path d="m9.5 6 6 6-6 6"/>',
  now: '<path d="M4.2 9a8 8 0 1 1-.2 5M3 4v5h5m4-2v5l3 2"/>',
  hand: '<path d="M7.5 11V7.5a1.5 1.5 0 0 1 3 0v3.2-6.2a1.5 1.5 0 0 1 3 0v6-4.3a1.5 1.5 0 0 1 3 0v5.1-2.7a1.5 1.5 0 0 1 3 0v5.1c0 4.2-1.6 7.1-6.1 7.1-2.5 0-4.4-1.4-5.8-3.1l-4.2-5.3a1.5 1.5 0 0 1 2.2-2l1.9 1.8z"/>',
  info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5m0-9v.3"/>',
  waves: '<path d="M2 14h4l3-7 5 12 3-8h5"/>',
  phase: '<circle cx="12" cy="12" r="8"/><path d="M12 4c-4.6 3.8-4.6 12.2 0 16"/>',
  globe: '<circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3 12h18"/>',
} as const

export type IconName = keyof typeof paths

export function icon(name: IconName, size = 18) {
  return `<svg class="icon" aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">${paths[name]}</svg>`
}

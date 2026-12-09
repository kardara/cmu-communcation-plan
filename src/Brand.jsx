// The Guild wordmark and the tartan ribbon, shared by the site, event pages and portal
export function Brand({ light = false, sub = 'Carnegie Mellon University Africa' }) {
  return (
    <span className="flex items-center gap-3">
      <span aria-hidden="true" className="h-10 w-1.5 rounded-full bg-brand-600" />
      <span className="leading-tight">
        <strong className={`block font-display text-xl font-semibold ${light ? 'text-white' : 'text-neutral-900'}`}>
          Student Guild
        </strong>
        <small className={`block text-[11px] font-semibold tracking-[0.12em] uppercase ${light ? 'text-neutral-400' : 'text-iron'}`}>
          {sub}
        </small>
      </span>
    </span>
  )
}

// A thin strip of the Carnegie tartan
export function Ribbon({ className = 'h-1.5' }) {
  return <div aria-hidden="true" className={`tartan ${className}`} />
}

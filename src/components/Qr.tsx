/* ── The printed square ────────────────────────────────────────────────────
   One component, used on the screen and on the paper, so a code checked on
   the dashboard is the same code that goes out on the lorry.              */

import { useQr } from '@/lib/qr'

export default function Qr({ value, px = 96, light, className, title }: {
  value: string
  /** the drawn size in pixels; 96 is about 25 mm on a printer */
  px?: number
  /** white behind it, for a printed sheet — the screen keeps the card colour */
  light?: boolean
  className?: string
  title?: string
}) {
  const svg = useQr(value)

  /* An empty square rather than nothing, so a sheet never prints with a hole
     where the code should be and nobody notices. */
  if (!svg) {
    return (
      <div className={className} title={title}
        style={{
          width: px, height: px, borderRadius: 2,
          background: light ? '#fff' : 'var(--bg-card2)',
          border: `1px solid ${light ? '#cfd6dd' : 'var(--border-2)'}`,
        }} />
    )
  }

  return (
    <div
      className={className}
      title={title}
      /* The SVG qrcode returns is black on transparent. Boxed in white on a
         printed sheet, because a scanner needs the quiet zone and a coloured
         card behind the pattern is what makes a code refuse to read. */
      style={{
        width: px, height: px, padding: light ? 4 : 0, borderRadius: 2,
        background: light ? '#fff' : 'transparent',
        lineHeight: 0,
      }}
      dangerouslySetInnerHTML={{
        __html: svg.replace('<svg', '<svg style="width:100%;height:100%;display:block"'),
      }}
    />
  )
}

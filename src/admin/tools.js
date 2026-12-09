// Small helpers shared by portal pages
import { useEffect, useState } from 'react'
import QRCode from 'qrcode'

// Download rows as a CSV file (opens in Excel / Google Sheets)
export function downloadCsv(name, columns, rows) {
  const cell = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`
  const text = [
    columns.map(([, label]) => cell(label)).join(','),
    ...rows.map((r) => columns.map(([k]) => cell(typeof k === 'function' ? k(r) : r[k])).join(',')),
  ].join('\r\n')
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([`\ufeff${text}`], { type: 'text/csv;charset=utf-8' }))
  a.download = `${name}.csv`
  a.click()
  URL.revokeObjectURL(a.href)
}

export function useQr(text, size = 640) {
  const [src, setSrc] = useState('')
  useEffect(() => {
    if (!text) return setSrc('')
    QRCode.toDataURL(text, {
      width: size,
      margin: 1,
      color: { dark: '#231f20', light: '#ffffff' },
    }).then(setSrc)
  }, [text, size])
  return src
}

'use client'

import { useState } from 'react'

interface Props {
  value: number
  min: number
  max: number
  onCommit: (value: number) => void
  className?: string
  style?: React.CSSProperties
  ariaLabel?: string
  disabled?: boolean
}

/**
 * Campo numerico che lascia cancellare e riscrivere: il testo digitato resta locale
 * e viene salvato solo se è un intero valido tra `min` e `max`. All'uscita dal campo
 * torna al valore salvato, quindi non resta mai un valore a metà.
 */
export default function NumberField({ value, min, max, onCommit, className, style, ariaLabel, disabled }: Props) {
  const [draft, setDraft] = useState<string | null>(null)

  function handleChange(text: string) {
    const digits = text.replace(/\D/g, '')
    setDraft(digits)
    if (digits === '') return
    const parsed = Number(digits)
    if (parsed >= min && parsed <= max) onCommit(parsed)
  }

  return (
    <input
      type="text"
      inputMode="numeric"
      pattern="[0-9]*"
      aria-label={ariaLabel}
      disabled={disabled}
      value={draft ?? String(value)}
      onChange={e => handleChange(e.target.value)}
      onFocus={e => e.target.select()}
      onBlur={() => setDraft(null)}
      className={className}
      style={style}
    />
  )
}

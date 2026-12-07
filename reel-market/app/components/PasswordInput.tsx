'use client'
import { useState } from 'react'

export default function PasswordInput({
  name,
  placeholder,
  minLength,
  required = true,
  value,
  onChange,
}: {
  name: string
  placeholder: string
  minLength?: number
  required?: boolean
  value?: string
  onChange?: (v: string) => void
}) {
  const [show, setShow] = useState(false)
  return (
    <div className="pw-field">
      <input
        name={name}
        type={show ? 'text' : 'password'}
        placeholder={placeholder}
        minLength={minLength}
        required={required}
        value={value}
        onChange={onChange ? e => onChange(e.target.value) : undefined}
      />
      <button
        type="button"
        className="pw-eye"
        onClick={() => setShow(s => !s)}
        aria-label={show ? 'Hide password' : 'Show password'}
        title={show ? 'Hide password' : 'Show password'}
      >
        {show ? '🙈' : '👁'}
      </button>
    </div>
  )
}

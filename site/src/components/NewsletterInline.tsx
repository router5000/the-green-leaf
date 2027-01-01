'use client'

import Link from 'next/link'
import { FormEvent, useId, useState } from 'react'
import { honeypotValue, submitNewsletter } from '@/lib/newsletterClient'

/**
 * Small inline newsletter signup for articles and strain profiles. Same
 * /api/newsletter endpoint and honeypot as the homepage CTA; a visible label
 * on the email input and a polite live region for the result. Optional
 * next-step link (related article, methodology…) sits underneath.
 */
export default function NewsletterInline({
  source,
  nextStep,
  className = '',
}: {
  /** Stored with the subscriber (max 64 chars), e.g. 'article_inline'. */
  source: string
  nextStep?: { href: string; label: string; lead?: string }
  className?: string
}) {
  const uid = useId()
  const inputId = `newsletter-inline-${uid}`
  const statusId = `${inputId}-status`
  const [email, setEmail] = useState('')
  const [status, setStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle')
  const [message, setMessage] = useState('')

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (status === 'loading') return
    setStatus('loading')
    setMessage('')
    const r = await submitNewsletter({ email, source, website: honeypotValue(e.currentTarget) })
    setStatus(r.ok ? 'success' : 'error')
    setMessage(r.message)
    if (r.ok) setEmail('')
  }

  const busy = status === 'loading' || status === 'success'

  return (
    <section
      aria-labelledby={`${inputId}-heading`}
      className={`rounded-xl border border-gray-200 bg-white p-6 print:hidden ${className}`}
    >
      <h2 id={`${inputId}-heading`} className="font-serif text-xl text-gray-900 mb-1">Get new guides by email</h2>
      <p className="text-sm text-gray-600 mb-4">Occasional updates when we publish or re-check a guide. No spam; unsubscribe any time.</p>
      <form onSubmit={onSubmit} className="flex flex-col sm:flex-row sm:items-end gap-2">
        <div className="flex flex-col gap-1 sm:flex-1">
          <label htmlFor={inputId} className="text-sm font-medium text-gray-700">Email address</label>
          <input
            id={inputId}
            type="email"
            name="email"
            autoComplete="email"
            required
            value={email}
            onChange={(ev) => {
              setEmail(ev.target.value)
              if (status === 'error' || status === 'success') {
                setStatus('idle')
                setMessage('')
              }
            }}
            disabled={busy}
            aria-describedby={statusId}
            className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-leaf-600 focus:outline-none focus:ring-2 focus:ring-leaf-600/30 disabled:opacity-70"
          />
        </div>
        {/* Honeypot: hidden from people and assistive tech; bots fill it */}
        <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="sr-only" defaultValue="" />
        <button
          type="submit"
          disabled={busy}
          className="rounded-lg bg-leaf-700 px-4 py-2 text-sm font-semibold text-white hover:bg-leaf-800 disabled:opacity-70"
        >
          {status === 'loading' ? 'Subscribing…' : status === 'success' ? 'Subscribed' : 'Subscribe'}
        </button>
      </form>
      <p
        id={statusId}
        role={status === 'error' ? 'alert' : 'status'}
        aria-live="polite"
        className={`mt-2 min-h-[1.25rem] text-xs ${status === 'error' ? 'text-red-700' : status === 'success' ? 'text-leaf-700' : 'text-gray-500'}`}
      >
        {message}
      </p>
      {nextStep && (
        <p className="mt-2 text-sm text-gray-600">
          {nextStep.lead ?? 'Next:'}{' '}
          <Link href={nextStep.href} className="font-medium text-leaf-700 hover:text-leaf-800">
            {nextStep.label.replace(/\s*\|\s*The Strain Report\s*$/, '')} →
          </Link>
        </p>
      )}
    </section>
  )
}

import { useEffect } from 'react'
import { X } from '@phosphor-icons/react'

export interface ToastData {
  id: number
  message: string
  action?: { label: string; run: () => void }
}

interface Props {
  toast: ToastData | null
  onClose: () => void
}

export function Toast({ toast, onClose }: Props) {
  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(onClose, 6000)
    return () => window.clearTimeout(timer)
  }, [toast, onClose])

  if (!toast) return null

  return (
    <div className="toast" role="status" key={toast.id}>
      <span className="toast-msg">{toast.message}</span>
      {toast.action && (
        <button
          type="button"
          className="toast-action"
          onClick={() => {
            toast.action?.run()
            onClose()
          }}
        >
          {toast.action.label}
        </button>
      )}
      <button type="button" className="toast-close" aria-label="Dismiss" onClick={onClose}>
        <X />
      </button>
    </div>
  )
}

import type { ReactElement, ReactNode } from 'react'

interface PageHeaderProps {
  title: string
  description: string
  actions?: ReactNode
  children?: ReactNode
}

export function PageHeader({ title, description, actions, children }: PageHeaderProps): ReactElement {
  return (
    <header className="flex flex-wrap items-start justify-between gap-x-6 gap-y-4">
      <div className="min-w-[min(100%,20rem)] flex-1">
        <h1 className="text-title font-semibold text-ink">{title}</h1>
        <p className="mt-0.5 text-body text-muted">{description}</p>
        {children}
      </div>
      {actions && <div className="flex max-w-full shrink-0 flex-wrap items-center gap-2.5 [&_a]:whitespace-nowrap [&_button]:whitespace-nowrap">{actions}</div>}
    </header>
  )
}

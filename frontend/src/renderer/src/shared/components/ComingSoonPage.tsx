import type { ReactElement } from 'react'
import { PageHeader } from './PageHeader'

export function ComingSoonPage({ title }: { title: string }): ReactElement {
  return (
    <div>
      <PageHeader title={title} description="Esta área ainda não foi implementada." />
    </div>
  )
}

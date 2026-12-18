import { useState } from 'react'

import { Button, Group } from '@mantine/core'

import BlockModal from './BlockModal'
import ReportModal from './ReportModal'

interface IBlockReportMenuProps {
  userId: number
  onDone: () => void
}

export default function BlockReportMenu({ userId, onDone }: IBlockReportMenuProps) {
  const [isBlockOpen, setIsBlockOpen] = useState(false)
  const [isReportOpen, setIsReportOpen] = useState(false)

  return (
    <Group>
      <Button color='red' variant='subtle' onClick={() => setIsBlockOpen(true)}>
        차단
      </Button>
      <Button color='red' variant='subtle' onClick={() => setIsReportOpen(true)}>
        신고
      </Button>
      <BlockModal userId={userId} opened={isBlockOpen} onClose={() => setIsBlockOpen(false)} onDone={onDone} />
      <ReportModal userId={userId} opened={isReportOpen} onClose={() => setIsReportOpen(false)} onDone={onDone} />
    </Group>
  )
}

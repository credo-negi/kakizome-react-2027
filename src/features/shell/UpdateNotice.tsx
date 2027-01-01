import { useState } from 'react'
import { useApp } from '../../state/app'
import { Snackbar } from '../../ui'

/** 新しい版の知らせ。書いている途中で勝手に開き直さず、押されるまで待つ */
export function UpdateNotice() {
  const update = useApp((state) => state.update)
  const [closed, setClosed] = useState<typeof update>(null)
  return (
    <Snackbar
      open={update !== null && closed !== update}
      onOpenChange={() => setClosed(() => update)}
      actionLabel="更新"
      onAction={() => update?.()}
    >
      新しい版があります
    </Snackbar>
  )
}

import { create } from 'zustand'

type ModeStore = {
  /** 名前用の小筆を持っている */
  isNaming: boolean
  /** 動かしている印。null でなければ、筆は使えない */
  sealId: string | null
  setNaming: (isNaming: boolean) => void
  editSeal: (id: string | null) => void
}

/** 今、紙に対して何をしているか。開き直したら、いつもの筆に戻る */
export const useMode = create<ModeStore>((set) => ({
  isNaming: false,
  sealId: null,
  setNaming: (isNaming) => set({ isNaming, sealId: null }),
  editSeal: (sealId) => set({ sealId, isNaming: false }),
}))

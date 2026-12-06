import { create } from "zustand"
import { persist } from "zustand/middleware"

type Locale = "en" | "id"

export const useLocale = create<{ locale: Locale; setLocale: (locale: Locale) => void }>()(
  persist((set) => ({ locale: "en", setLocale: (locale) => set({ locale }) }), {
    name: "yohaku-locale",
    partialize: ({ locale }) => ({ locale }),
  }),
)

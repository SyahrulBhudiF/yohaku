import { useLocale } from "@/libs/stores/locale"
import { localizeProcessingError } from "@/libs/utils/localize-processing-error"

export function ProcessingErrorMessage({ children }: { readonly children: string }) {
  const locale = useLocale((state) => state.locale)

  return <span lang={locale}>{localizeProcessingError(children, locale)}</span>
}

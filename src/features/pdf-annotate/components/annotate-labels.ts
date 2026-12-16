import type { PdfAnnotateFormValues } from "@/libs/schemas/pdf"

export const NUMBER_FORMAT_LABEL = {
  en: { number: "1", "page-number": "Page 1", "number-total": "1 / N" },
  id: { number: "1", "page-number": "Halaman 1", "number-total": "1 / N" },
}

export const NUMBER_POSITION_LABEL = {
  en: {
    "top-left": "Top left",
    "top-center": "Top center",
    "top-right": "Top right",
    "middle-left": "Middle left",
    "middle-center": "Middle center",
    "middle-right": "Middle right",
    "bottom-left": "Bottom left",
    "bottom-center": "Bottom center",
    "bottom-right": "Bottom right",
  },
  id: {
    "top-left": "Kiri atas",
    "top-center": "Tengah atas",
    "top-right": "Kanan atas",
    "middle-left": "Kiri tengah",
    "middle-center": "Tengah",
    "middle-right": "Kanan tengah",
    "bottom-left": "Kiri bawah",
    "bottom-center": "Tengah bawah",
    "bottom-right": "Kanan bawah",
  },
}

export const DEFAULT_VALUES: PdfAnnotateFormValues = {
  mode: "numbers",
  pageSelection: "",
  numberStart: 1,
  skipFirstPage: false,
  numberFormat: "number",
  numberPosition: "bottom-center",
  numberFontSize: 12,
  numberMargin: 24,
  watermarkKind: "text",
  watermarkText: "DRAFT",
  watermarkPlacement: "single",
  watermarkOpacity: 15,
  watermarkRotation: -45,
  watermarkFontSize: 64,
  watermarkScale: 35,
}

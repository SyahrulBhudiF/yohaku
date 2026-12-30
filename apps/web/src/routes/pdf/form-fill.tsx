import { createFileRoute } from "@tanstack/react-router"

import { PdfFormFillPage } from "@/features/pdf-form-fill/components/pdf-form-fill-page"

export const Route = createFileRoute("/pdf/form-fill")({ component: PdfFormFillPage })

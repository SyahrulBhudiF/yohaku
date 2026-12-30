import { createFileRoute } from "@tanstack/react-router"

import { PdfFormFlattenPage } from "@/features/pdf-form-flatten/components/pdf-form-flatten-page"

export const Route = createFileRoute("/pdf/flatten-forms")({ component: PdfFormFlattenPage })

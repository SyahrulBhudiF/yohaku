import { createFileRoute } from "@tanstack/react-router"

import { JsonCsvPage } from "@/features/json-csv/components/json-csv-page"

export const Route = createFileRoute("/json-csv")({
  component: JsonCsvPage,
})

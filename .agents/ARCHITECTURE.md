# Architecture contract

This is the review gate for every change. Read it with the root `AGENTS.md`
before touching a feature. `pnpm arch:check` is part of `pnpm check`; a change
that violates the hard rules cannot pass the pre-commit gate.

## The only allowed flow

```text
apps/web/src/routes/<tool>.tsx          thin route: createFileRoute + feature page only
        ↓
apps/web/src/features/<feature>/        page component
        ↓
TanStack Form + TanStack Query  form state + request state
        ↓
process.ts / use-*.ts          local orchestration and typed failures
        ↓
Effect service or codec worker domain work, WASM, files, bytes
        ↓
apps/web/src/libs/schemas/              shared Effect Schema contract
```

Zustand stores only client-owned state: selected files, previews, result
object URLs, and UI selection. It must not hold request status, form values, or
duplicate Query data.

## Hard rules

1. **Routes are thin.** A route imports `createFileRoute` and one feature page.
   No schemas, infrastructure, codecs, or feature internals in a route.
2. **Schemas are Effect Schema.** `apps/web/src/libs/schemas/` contains `Schema.Struct`,
   `Schema.Literals`, and derived `type`s. Do not add `interface` contracts
   there. Parse at the form/server/process boundary.
3. **Process work is Effect.** Every `apps/web/src/features/<feature>/process.ts` uses
   `runEffect`; dependencies, async work, and failures live in the Effect
   channel. Plain `new Error` is forbidden in `apps/web/src/`; use `Schema.TaggedError`.
4. **Views do not own domain work.** Components must not import codecs,
   infrastructure services, `runEffect`, or `fetch`. Use TanStack Query
   mutations/queries and call the feature process.
5. **No raw async form handlers.** Use `mutation.mutate(...)` in
   `onSubmit`/button handlers. Keep `mutateAsync` and multi-step async
   orchestration in a hook or process. Browser pickers such as the File System
   Access picker live in a hook (`useSocialMediaDownloader`), not a view.
6. **`useEffect` is for external synchronization only.** Allowed uses are DOM
   observers, scroll/focus synchronization, theme/DOM integration, object-URL
   cleanup, and route unmount cleanup. Put the exact marker
   `// architecture: external synchronization` immediately above the effect.
   Never use an effect to fetch data; use TanStack Query.
7. **Query owns request state.** `isPending`, `error`, retries, and cached
   async data come from Query. Do not mirror them in Zustand or local state.
8. **Form owns options.** TanStack Form with
   `Schema.toStandardSchemaV1(sharedSchema)` owns editable options and
   validation. Do not hand-roll form state with `useState`.
9. **Server work is `createServerFn`.** Add `apps/web/src/apis/<name>.ts` and
   `<name>.server.ts`; never add `apps/web/src/routes/api/**`. Streaming proxy handlers
   are the documented exception because a server function cannot stream a
   long-lived media response.
10. **Data-oriented hot paths.** Keep bytes/pixels in flat typed arrays, avoid
    per-pixel objects, copy once at a library boundary, and keep heavy codecs
    in workers. Read the image/PDF/document sections of `AGENTS.md` before
    changing a codec path.

## Media proxy boundary

`apps/web/src/apis/social-media-proxy.server.ts` is the one allowed streaming exception to
the server-function rule. Its security contract is:

- Same-origin requests only, checked again in the handler and before the rate
  limit in `apps/web/src/start.ts`.
- Upstream URLs must use HTTPS, carry no credentials, and match the platform
  host allowlist. Every redirect is revalidated against the same rules.
- Forward only the documented upstream header allowlist; never forward cookies,
  authorization, forwarding headers, or other browser credentials.
- Control responses are inert `text/plain` attachments with a sandbox CSP.
  Download responses always use `Content-Disposition: attachment`; non-media
  content types are forced to `application/octet-stream`.
- Enforce request and response size caps, a request-body timeout, an upstream
  header timeout, and an upstream body idle timeout. Never buffer an unbounded
  response.
- Do not store media. Stream it to the client or the user-selected file handle.

Any change to this file needs tests in `apps/web/tests/apis/social-media-proxy.test.ts`
covering the changed boundary.

## OCR document boundary

PDF to Markdown, PDF to Word, PDF to Excel, and Image to text use cross-origin
isolation for threaded browser inference. Links entering or leaving an isolated
OCR path (`/pdf/to-markdown`, `/pdf/to-word`, `/pdf/to-excel`, or
`/image/to-text`) must use document navigation;
client-side navigation cannot change a document's isolation policy. Keep the
document headers on those routes, not globally: media tools embed third-party
previews. Worker assets need an embedder policy in Vite and `apps/web/public/_headers`.
The OCR service falls back to one thread when the browser is not isolated.

## Verification

```sh
pnpm arch:check   # hard architecture gate, also part of pnpm check
pnpm check        # format + lint + typecheck + architecture
pnpm test:run
pnpm build
```

For UI changes also follow
`.agents/skills/verifying-tools/SKILL.md`: run the route in a browser, exercise
empty/selected/pending/success/error states, and inspect the capture.

## When adding a tool

1. Add the shared schemas and limits in `apps/web/src/libs/schemas/`.
2. Add tagged errors in `apps/web/src/infrastructure/errors/`.
3. Put the Effect program in `apps/web/src/features/<tool>/process.ts`; expose it with
   `runEffect`.
4. Add the Zustand store only for files/results/UI selection.
5. Build the page with TanStack Form + Query; keep the route thin.
6. Group tools by their primary input: PDF-input tools belong in PDF, while
   tools starting from Word, Excel, PowerPoint, or Markdown belong in Documents.
   Image-to-PDF belongs in Image.
7. For a public tool, follow [Motion and pictograms](#motion-and-pictograms) and [Search and share previews](#search-and-share-previews).
8. Add tests under `apps/web/tests/` and run the verification commands above.

### Motion and pictograms

- Give each interaction one readable action. For a tool-card pictogram, animate the tool's verb: Compress squeezes inward, Merge brings pages together, and QR Scan sweeps a line over a stationary code. Reuse easing across cards, not the same bounce or spin for unrelated tools.
- Keep the card and SVG viewport fixed. Animate the parts that tell the story and group shapes that belong together, such as a play glyph and its frame. Keep accents secondary; avoid whole-icon 3D tilt, zoom, or parallax that softens edges or makes parts drift out of alignment.
- Prefer eased CSS `transform` and `opacity` transitions for hover and focus. Make the exit settle from the current pose, even when interrupted. Don't read layout or write styles on every pointer move for decorative motion.
- Gate hover motion on hover-capable input, mirror it on keyboard focus, and keep a static, readable pose with `prefers-reduced-motion`. Motion must not carry information that is missing at rest.
- Review the rendered motion in a browser: move the pointer across neighboring cards and leave before the transition finishes. Check that the action reads clearly, edges stay crisp, and nothing jumps or clips. Also verify keyboard focus and reduced motion; a still screenshot alone does not verify motion.

### Search and share previews

- Register the public route in `apps/web/src/features/tools/registry.ts`. Add a distinct search title, description, short usage guide, and links to relevant tools in `apps/web/src/features/tools/search-content.ts`. Use the names and file formats people search for, and describe only supported behavior. The registry and search content drive the server-rendered metadata and tool guides.
- Add a tool-specific illustration to `ToolPictogram`. Share cards reuse the tool grid's light theme, Roboto Flex, Yohaku wordmark, category chip, and pictogram. Use the shared template, not a separate visual style for each feature.
- Run `pnpm --filter yohaku-web seo:assets` from the repository root. It uses Chromium (`CHROME_BIN` can point to Chrome for Testing) and a Japanese-capable system font such as Noto Sans CJK JP. Include the resulting `apps/web/public/social/<tool-id>.png` (1200×630) and `apps/web/public/sitemap.xml` in the same change. Regenerate after changing titles, descriptions, pictograms, or theme tokens that affect the cards.
- Open the generated PNG at full size and as a thumbnail to catch clipping, missing artwork, and unreadable text. Verify that the route's server-rendered canonical and `og:image` URLs match the sitemap and a fetchable PNG. Run `pnpm test:run tests/features/tools/seo.test.ts`.

---
name: ndigo-views
description: Shapes responses with views, targets, and content negotiation. Use when returning ModelAndView, choosing a representation, adding EJS or Web Component rendering, or debugging negotiation.
compatibility: ">=0.0.1 <0.1.0"
package: "@ndigo/view"
---

# Views and representations

A handler returns a result; a **view** turns it into bytes. Keep the decision in
the view or the negotiated representation, not in the handler: return
`ModelAndView` or a view instance, and register a resolver instead of branching
on `Accept`. Verify with an `Accept` request and its content type.

## The surface

| Need                 | Contract                                                        |
| :------------------- | :-------------------------------------------------------------- |
| Custom bytes         | `View.renderTo(model, route)` → `{ status, headers, body }`     |
| Stream / SSE         | `ProducerView` with a stream or async iterable body             |
| Name or instance     | `ModelAndView(viewOrName, model)`                               |
| JSON (default)       | return a plain value or object                                  |
| Explicit status/body | `ResponseEntity` (>= 400 becomes problem+json)                  |
| Negotiation          | path extension or `Accept`, resolved by the view resolver chain |
| Server-rendered HTML | EJS views; Web Components for progressive enhancement           |

`@ndigo/view` ships a version-matched export index at
`node_modules/@ndigo/view/docs/llms.txt` when installed as a dependency.

## Server-rendered pages with EJS

1. Declare `@ndigo/view-ejs`, then install (a direct `pnpm add @ndigo/...`
   resolves against the public registry and 404s).
2. Register the resolver in the app's one `viewResolvers()` array:

   ```ts
   new EJSViewResolver({
       loader: new FileSystemResourceLoader(),
       prefix: fileURLToPath(new URL('../views/', import.meta.url)),
       suffix: '.ejs',
       viewNames: [/^incident-live$/, /^board$/], // allow-list
   });
   ```

3. Return `new ModelAndView('incident-live', { incident, timeline })`; model keys are template
   locals, and the request adds `locale`, `t`, `formatDate`, `formatNumber`, etc.
4. `<%= value %>` HTML-escapes; reserve `<%- %>` for markup the server built.
5. Serve page assets through `StaticController` (`/static/*`) with same-origin URLs: the
   default CSP admits `script-src 'self'`/`style-src 'self'` (no inline hash to pin).
6. Templates are cached per view name: a template edit takes effect on restart.

The helper bag is `createFormattingService` (`@ndigo/core`); share it with the browser entry.
A hydrated page wires template, route, allow-list, `web/` entry + CSS, bundle entry, stylesheet.

## Resolver chains

An application registers **one** `viewResolvers()` entry: an array in
preference order, first match wins.

- **A second single `viewResolver` entry replaces the first.** App page resolver + negotiated
  representation are last-write-wins; the loser's routes 404. Compose them in one array.
- **A configured `viewNames` allow-list gates new pages.** Add the new view name or it falls
  through; without a list, EJS misses a template that does not exist.
- **View names are one flat namespace.** Keep EJS templates and A2UI views
  distinct, or the earlier resolver serves the wrong representation.

## Negotiated representations

- **Path extensions are not routes.** `/export.csv` is a different radix
  segment from `/export`, so each extension needs its own mapped route
  (`@getMapping('/export.csv')`); `PatternsRouteCondition.fileExtensions` is
  not consumed by the dispatcher. Stacked route decorators on one method do
  not accumulate - one method per route.
- **`PathExtensionContentNegotiationStrategy` alone never 406s.** When no path
  extension is registered and no `Accept` range matches, it returns `[]` and
  the resolver serves the first candidate (JSON). Add an `Accept`-header
  strategy after it to reach `NotAcceptableError` (406).
- **`MockHTTP` does not finalize render-phase errors.** A 406 thrown during
  view resolution shows as an empty `200`; assert negotiation errors over a
  real server (`createRelayApplication` + `fetch`).
- **`CSVView` takes explicit `columns`.** Without them it reads the first
  record's keys (no header for an empty list) and stringifies every value
  (`String(value ?? '')`), so nested objects need pre-projection.
- **A later resolver cannot extend a negotiated name** — `ContentNegotiationViewResolver` caches candidates per name and 406s when none match; add representations to that resolver's `viewResolvers` array.
- **Dynamic views:** `ProducerView` may return a plain string; `Route` has no headers — read `If-None-Match` via `getNodeRequest(route)`, handle 304/empty body yourself, and set `Content-Type` explicitly (`MediaType.registered(...)`; `MediaType.toString()` yields `;charset=UTF-8`).

## Localization

- Register a `MessageSource` as a context entry (a configuration class cannot
  call `context.setMessageSource`); only `AcceptHeaderLanguageResolver` ships.
- `LANGUAGE_ATTRIBUTE` applies at render time, after the handler: handler-rendered
  HTML resolves the locale itself and formats with `@ndigo/core`'s
  `DateTimeFormatter`/`RelativeTimeFormatter` (`{{name}}` placeholders).

## Traps

- **Plain values are JSON** (a returned string is not HTML); use a view or `ResponseEntity`.
- **`>= 400` responses are problem details** — throw a framework error or return `ResponseEntity`.
- **The `ModelAndView` model needs an index signature** (a named `interface` fails typecheck; use a type alias or `Record<string, unknown>`).
- **EJS and Web Components are resolver technologies.** The handler names a
  view; the platform chooses the technology.
- **Static mounts:** `StaticFileView` serves `route.path` verbatim (re-path greedy params; `target` unused);
  `spaFallback` treats `*/*` as HTML (gate extensions); `.map` is MIME-blocked; OPTIONS is 404 — build `.gz`/`.br` twins, revalidate unhashed assets.
- **View targeters:** `RouteViewTargeter` matches `route.path` (no leading slash, root `''`); `{mount,eventMap}` is per instance (not per entry); bridged DOM events must bubble (`composed` for shadow) and `detail` is the payload. `VIEW_TARGET_ATTRIBUTE` (`__dispatch:viewTarget`) holds a target, `AttributeViewTargeter`'s `viewTarget` holds a selector string — static config only.
- **Targeter lifecycle:** a `viewTargeters` array entry is not context-destroyed — register each targeter as a token entry or call `destroyViewTargeters`; caches have no single-target evict (`destroy()` kills the targeter); targeter imports touch `HTMLElement` (browser-only modules).

## Verify

The content type matches the negotiated representation; the body matches the view.

## Example prompt

> Return server-rendered HTML for `/orders` with an EJS view. Keep the handler
> returning a named view; start with one route and the default layout. Request
> it with an `Accept` header and confirm the negotiated content type before
> finishing.

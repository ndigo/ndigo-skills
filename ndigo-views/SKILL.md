---
name: ndigo-views
description: Shapes responses with views, targets, and content negotiation. Use when returning ModelAndView, choosing a representation, adding EJS or Web Component rendering, or debugging negotiation.
compatibility: ">=0.0.1 <0.1.0"
package: "@ndigo/view"
---

# Views and representations

A handler returns a result; a **view** turns it into bytes. Keep the decision in
the view or the negotiated representation, not in the handler.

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

## Sequence

1. Choose the representation: JSON for data, a named view for HTML, a
   `ProducerView` for streams.
2. Return `new ModelAndView('name', model)` or a view instance.
3. If a new representation is needed, register a view resolver; do not branch
   on `Accept` inside the handler.
4. Verify the representation with an `Accept` request and its content type.

## Server-rendered pages with EJS

1. Declare `@ndigo/view-ejs`, then install (a direct `pnpm add @ndigo/...`
   resolves against the public registry and 404s).
2. Register the resolver as a context entry:

   ```ts
   @entry()
   viewResolver() {
       return new EJSViewResolver({
           loader: new FileSystemResourceLoader(),
           prefix: fileURLToPath(new URL('../views/', import.meta.url)),
           suffix: '.ejs',
       });
   }
   ```

3. Return `new ModelAndView('incident-live', { incident, timeline })`; the
   model's keys are the template locals, and the request adds `locale`, `t`,
   `formatDate`, `formatNumber`, and the other locale helpers.
4. `<%= value %>` HTML-escapes; reserve `<%- %>` for markup the server built.
5. Serve page assets through `StaticController` (`/static/*`) and reference
   them with same-origin URLs: the platform's default CSP already admits
   `script-src 'self'` and `style-src 'self'`, so there is no inline block to
   hash-pin.
6. Templates are cached per view name: a template edit takes effect on
   restart.

The helper bag is `createFormattingService` from `@ndigo/core`; import the same
formatter in the browser entry so server and client output agree.

A hydrated page is wired in six places: the EJS template, the route returning
`ModelAndView`, the resolver allow-list, the `web/` entry and its CSS imports,
the bundle entry list, and the page stylesheet.

## Resolver chains

An application registers **one** `viewResolvers()` entry: an array of
resolvers in preference order, first match wins.

```ts
@entry()
viewResolvers(): ViewResolver[] {
    const ejs = new EJSViewResolver({ loader: new FileSystemResourceLoader(), prefix, suffix: '.ejs' });
    ejs.viewNames = [/^incident-live$/]; // a property, not a constructor option
    return [ejs, negotiatedResolver];
}
```

- **A second single `viewResolver` entry replaces the first.** Two
  configurations that each register one (an app page resolver and a
  capability's negotiated representation) are last-write-wins; the loser's
  routes 404. Compose them in one array.
- **A configured `viewNames` allow-list gates new pages.** Add the new view
  name or it falls through; without a list, EJS misses a template that does
  not exist.
- **View names are one flat namespace** across technologies. Give an EJS
  template and an A2UI view distinct names, or the earlier resolver serves
  the wrong representation.

## Traps

- **Plain values are JSON.** Returning a string does not produce HTML; use a
  view or `ResponseEntity`.
- **`>= 400` responses are problem details.** Throw a framework error or return
  `ResponseEntity` instead of hand-writing an error body.
- **The `ModelAndView` model needs an index signature.** A named `interface`
  is rejected at the type level; use a type alias or `Record<string, unknown>`.
- **EJS and Web Components are resolver technologies.** The handler names a
  view; the platform chooses the technology and target.

## Verify

The response content type matches the negotiated representation, and the
serialized body matches the view contract.

## Example prompt

> Return server-rendered HTML for `/orders` with an EJS view. Keep the handler
> returning a named view; start with one route and the default layout. Request
> it with an `Accept` header and confirm the negotiated content type before
> finishing.

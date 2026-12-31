---
name: ndigo-endpoint
description: Adds and validates HTTP, WebSocket, and STOMP endpoints. Use when creating controllers, binding request data, validating input, or shaping errors.
compatibility: ">=0.0.1 <0.1.0"
package: "@ndigo/dispatcher"
---

# Endpoints: routes, binding, validation, errors

## The surface

| Need                 | Decorator or API                                                          |
| :------------------- | :------------------------------------------------------------------------ |
| Class path context   | `@requestMapping('/api/orders')`                                          |
| Method route         | `@getMapping('/:id')`, `@postMapping`, `@putMapping`, `@deleteMapping`    |
| Any method or custom | `@requestMapping({ value, method })`                                      |
| Binding              | `@parameters({ id: pathValue(), q: queryValue('q'), body: bodyValue() })` |
| Validation           | `@validatedBy(Schema)`, `@validatedBody`, `@validatedQuery`               |
| Errors               | `@errorMapping`, RFC 9457 problem details                                 |
| WebSocket / STOMP    | `@socketMapping('/chat')`, `@stompMapping('/stomp')`                      |

`@ndigo/dispatcher` ships a version-matched export index at
`node_modules/@ndigo/dispatcher/docs/llms.txt` when installed as a dependency.

## Sequence

1. Under `src/`: `@requestMapping` on the class, verb decorators on methods, every
   parameter bound explicitly (an unbound required one is 400), and the Zod schema
   that also feeds OpenAPI. Register the controller in the application assembly.
2. Verify: `ndigo inspect`, `ndigo openapi`, then a request against `ndigo dev`.

## OpenAPI document

`ndigo openapi` runs the app's `openapi` script. Two independent pieces:

- **Serve the docs**: register `OpenAPIDocsAutoConfiguration` (`@ndigo/platform-node`
  + `swagger-ui-dist`) for `/v3/api-docs` and `/swagger-ui/`.
- **Print the spec** for the CLI/agent: an `openapi` script over the mapping metadata:

  ```ts
  const tables = dispatcher.handlerMappings.filter((m) => 'getHandlerMethods' in m) as RouteMappingTable[];
  const document = new OpenAPISpecGenerator().generate(tables, { title, version });
  ```

`@apiDocs` enriches an operation and `hidden: true` drops it. Every operation
defaults to `200` (`created`/`noContent` are not projected), so declare real
statuses with `@apiDocs({ responses })`. Without the openapi script,
`ndigo verify --capability agent-surface` checks tool ↔ mapping only; with it,
tool ↔ mapping ↔ OpenAPI.

## Error mapping

- `@errorMapping(ErrorClass)` matches `instanceof`; on the default resolver the
  mapped method gets **no arguments**, its exceptions are swallowed, and an `async`
  handler is not awaited (`200 {"viewName":"index"}`); subclass `MetadataErrorResolver`.
- `ProblemDetails`/`writeProblem` drops extension members — emit your own view;
  `ModelAndView` needs an `AbstractView`; customizing one resolver link re-declares
  the platform default list.

## Traps

- **Decorators are camelCase and TC39 stage-3.** Never enable
  `experimentalDecorators`/`emitDecoratorMetadata`; class/method verb decorators split.
- **Binding sources are explicit:** `pathValue`, `queryValue`, `bodyValue`,
  `dataBinderValue`, `headerValue`, `cookieValue`, `requestPart`, `fileValue`; a missing source is 400.
- **A repeated query parameter is an array** (`?tag=a&tag=b`): type `queryValue('tag')` as `string | string[]` and pick.
- **`queryValue()` throws when there is no query string.** `PathRoute.data` is
  `null` without one despite its non-null type; use `routeValue()` and `route.data?.name`.
- **Validation failures are `422`** `application/problem+json`; binding failures are `400`.
- **Bound schemas must be JSON-Schema-representable.** No `.transform()` in
  `validatedBody`/`validatedQuery`; `.refine()` validates but does not project — use
  `.max()`/`.min()`/`.regex()` for document-visible bounds (normalize in the handler).
- **Role metadata is exact-match.** `@authorized('observer')` denies a responder; for
  "observer and above", use `@authenticated` then `principal.hasAnyRole(...)` in the handler.
- **A role change does not reach live sessions.** The principal is a login-time
  snapshot: after changing roles, call `logoutAll(userId)` or old roles persist.
- **Ambient principal:** read it with `currentPrincipal()` (`@ndigo/platform-node`);
  adding a principal parameter to an `@audited` handler changes the audited args.
- **CSRF is per mapping** (`CSRFRouteHandlerInterceptor`), not per path; scope with an
  app-owned wrapper; the minted token is response-only (re-mint in handler).
- **A browser form error is a `200` re-render.** `ResponseEntityView` turns
  every status ≥ 400 into problem+json, so a 422 HTML page is not possible.
- **A multipart file part binds as a union.** `fileValue('files')` yields
  `MultipartFile | MultipartFile[] | null | undefined` (single, array, or default
  `null`): normalize before reading `contentType`.
- **`ndigo inspect` lists parameters under `mappings[]`**, not `routes[]`.
- **Zod `.default()` reads as `required` in OpenAPI**, and blank GET-form select
  values are `''` (not absent): strip blanks before `z.enum(...).optional()`.
- **Route conditions** (`queryParams`/`matrixParams`) are ANDed, case-sensitive (no case option despite docs) and matrix conditions scan every segment; unmatched values can yield `405 Allow`. OpenAPI keeps one op per method+path and inspect omits conditions — name variants explicitly.

## Sockets

- `@socketMapping` handlers bind arguments positionally (`SocketSession.params`
  is empty in Node); a push-only handler (awaits events, not `session.messages`)
  must watch `session.closed` itself - the adapter only drains the generator.
- Test over a real port: Node's `WebSocket` with undici's `headers` init (cast
  it), or a custom `transportFactory` for `STOMPClient`/`WebSocketClient` (no
  cookie seam; `subscribe()` has no receipt - await a barrier SEND's receipt).
- STOMP: `@stompMapping` + `STOMPBroker` (`@ndigo/socket`). Upgrade auth is the
  socket authenticator (refusal closes `1008`, no ERROR frame); roles go in
  broker `authorize`, `/user/*` scope in `resolveUser`.

## DTOs

- **Entity-derived schemas erase keys.** Cast `schemaForEntity`/`insertSchemaForEntity` to `z.ZodObject<Shape>` before `.pick()/.partial()/.extend()` and pipe transforms to explicit `z.object` contracts.
- **`CONVERSION_SERVICE` is in `@ndigo/platform-node`**; `convert(…, Date)` returns `unknown` and breaks under fake timers (name-keyed registry → `ClockDate`).
- **`@apiDocs({ responses })`** takes one JSON schema per status (`schema.array()` for arrays;
  negotiated `ModelAndView` endpoints are undeclarable).

## Verify

`ndigo inspect` (no --json) shows the mapping; `ndigo routes --json` is the machine form; `ndigo openapi` includes the operation; the handler returns the expected status for valid and invalid input.

## Example prompt

> Add `GET /api/orders/:id`: bind `id` with `pathValue`, validate the response
> shape, register the controller, confirm it with `ndigo inspect` and `ndigo openapi`,
> and run the narrowest test.

---
name: ndigo-endpoint
description: Adds and validates HTTP and WebSocket endpoints. Use when creating controllers, binding request data, validating input, or shaping errors.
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
| WebSocket            | `@socketMapping('/chat')`                                                 |

`@ndigo/dispatcher` ships a version-matched export index at
`node_modules/@ndigo/dispatcher/docs/llms.txt` when installed as a dependency.

## Sequence

1. Put the class under `src/` with `@requestMapping` and method decorators.
2. Bind every handler parameter explicitly; an unbound required parameter is a
   400, not a guessed value.
3. Validate with the Zod schema that also feeds the OpenAPI document; do not
   hand-write a second schema.
4. Register the controller in the application assembly.
5. Verify: `ndigo inspect` (route, mapping, parameters), `ndigo openapi`, then a
   request against `ndigo dev`.

## OpenAPI document

`ndigo openapi` runs the app's `openapi` script. Two independent pieces:

- **Serve the docs** (human-facing): register `OpenAPIDocsAutoConfiguration`
  from `@ndigo/platform-node` (plus `swagger-ui-dist`) for `GET /v3/api-docs`
  and `/swagger-ui/`; it accepts `title`, `version`, `description`, `servers`,
  and an `accessGuard`.
- **Print the spec** (agent/CLI): an `openapi` script generating from the
  dispatcher's mapping metadata:

  ```ts
  const tables = dispatcher.handlerMappings.filter((m) => 'getHandlerMethods' in m) as RouteMappingTable[];
  const document = new OpenAPISpecGenerator().generate(tables, { title, version });
  ```

`@apiDocs` enriches an operation and `hidden: true` drops it. Every operation
defaults to a `200` response: `ResponseEntity.created` and `noContent` are not
projected, so declare real statuses with `@apiDocs({ responses })` (declaring
`responses` replaces the implicit `200`). Without the script,
`ndigo verify --capability agent-surface` checks tool ↔ mapping only; with it,
tool ↔ mapping ↔ OpenAPI.

## Traps

- **Decorators are camelCase and TC39 stage-3.** Never enable
  `experimentalDecorators`/`emitDecoratorMetadata`; legacy forms break.
- **A class-level verb decorator is a configuration error.** `@requestMapping`
  may sit on the class; `@getMapping`/`@postMapping` belong on methods.
- **Binding sources are explicit.** Use `pathValue`, `queryValue`, `bodyValue`,
  `dataBinderValue`, `headerValue`, `cookieValue`, `requestPart`, `fileValue`; a missing source is 400 problem+json.
- **A repeated query parameter is an array.** `queryValue('tag')` can hand the
  handler a `string[]` for `?tag=a&tag=b`; type it `string | string[]` and pick.
- **`queryValue()` throws when there is no query string.** `PathRoute.data` is
  `null` without one despite its non-null type; use `routeValue()` and `route.data?.name`.
- **Validation failures are `422`** `application/problem+json`; binding failures are `400`.
- **Bound schemas must be JSON-Schema-representable.** No `.transform()` in
  `validatedBody`/`validatedQuery`: the OpenAPI lane fails with a bare
  `Transforms cannot be represented in JSON Schema`. Normalize in the handler.
- **`.refine()` does not project to OpenAPI.** Use `.max()`, `.min()`, `.regex()`
  for document-visible bounds; a refinement validates but vanishes from the spec.
- **Role metadata is exact-match.** `@authorized('observer')` denies a responder
  without that exact role; for "observer and above", use `@authenticated` then
  `principal.hasAnyRole(...)` in the handler.
- **A role change does not reach live sessions.** The principal is a
  login-time snapshot: after changing roles, revoke the account's sessions
  (`logoutAll(userId)`) or the old roles keep working.
- **CSRF is per mapping, not per path.** `CSRFRouteHandlerInterceptor` checks
  every request through its mapping; scope it with an app-owned wrapper when
  only one form route needs it, and note the minted token is written to the
  response only (re-mint in the handler to embed it).
- **A browser form error is a `200` re-render.** `ResponseEntityView` turns
  every status ≥ 400 into problem+json, so a 422 HTML page is not possible.
- **A multipart file part binds as a union.** `fileValue('files')` yields
  `MultipartFile | MultipartFile[] | null | undefined`: one part is the file
  itself, several are an array, and a missing part is the parameter default
  (`null`, not `undefined`). Normalize before reading `contentType`.
- **`ndigo inspect` lists parameters under `mappings[]`**, not `routes[]`.
- **Zod `.default()` reads as `required` in OpenAPI.** Defaulted query params
  show up in `required`; make them optional and default in the handler if the
  spec matters.
- **Blank GET-form select values are `''`, not absent.** Strip blank strings
  before `z.enum(...).optional()` validation.

## Sockets

- `@socketMapping` handlers bind arguments positionally; `SocketSession.params`
  is empty in the Node adapter, so do not read it.
- A handler that only pushes (awaits events, not `session.messages`) must watch
  `session.closed` itself; the adapter only drains the generator.
- Test over a real port: boot the app, connect Node's built-in `WebSocket`,
  and send the session cookie through undici's nonstandard `headers` init
  (cast it; the DOM types reject it). No mock socket client ships.

## Verify

`ndigo inspect` shows the mapping (it has no --json flag; `ndigo routes --json` is the machine form); `ndigo openapi` includes the operation;
the handler returns the expected status for valid and invalid input.

## Example prompt

> Add `GET /api/orders/:id` to the orders controller: bind `id` with
> `pathValue`, validate the response shape, and register the controller. Start
> with that single route, then confirm it with `ndigo inspect` and
> `ndigo openapi`, and run the narrowest test.

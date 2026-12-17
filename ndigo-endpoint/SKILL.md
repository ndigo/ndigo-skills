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

`ndigo openapi` runs the app's `openapi` script; serving the document is
opt-in:

1. Declare `@ndigo/openapi` and `swagger-ui-dist`, then install.
2. Register `OpenAPIDocsAutoConfiguration` in the application configurations
   (`GET /v3/api-docs`, `GET /swagger-ui/`). It accepts `title`, `version`,
   `description`, `servers`, and an `accessGuard`.
3. Write an `openapi` script that boots on port 0, fetches the spec, prints
   it, and closes:

   ```ts
   const app = await createRelayApplication({ port: 0, startJobs: false });
   try {
       const response = await fetch(`http://127.0.0.1:${app.port}/v3/api-docs`);
       if (!response.ok) throw new Error(`/v3/api-docs answered ${response.status}`);
       process.stdout.write(`${JSON.stringify(await response.json(), null, 2)}\n`);
   } finally {
       await app.close();
   }
   ```

The spec comes from the same mapping metadata that serves requests;
`@apiDocs` enriches an operation and `hidden: true` drops it. Without the
script, `ndigo verify --capability agent-surface` checks tool ↔ mapping only;
with it, tool ↔ mapping ↔ OpenAPI.

## Traps

- **Decorators are camelCase and TC39 stage-3.** Do not enable
  `experimentalDecorators` or `emitDecoratorMetadata`; legacy forms break.
- **A class-level verb decorator is a configuration error.** `@requestMapping`
  may sit on the class; `@getMapping` and `@postMapping` belong on methods.
- **Binding sources are explicit.** Use `pathValue`, `queryValue`, `bodyValue`,
  `dataBinderValue`, `headerValue`, `cookieValue`, `requestPart`, `fileValue`.
  A missing source yields 400 problem+json.

## Verify

`ndigo inspect --json` shows the mapping; `ndigo openapi` includes the operation;
the handler returns the expected status for valid and invalid input.

## Example prompt

> Add `GET /api/orders/:id` to the orders controller: bind `id` with
> `pathValue`, validate the response shape, and register the controller. Start
> with that single route, then confirm it with `ndigo inspect --json` and
> `ndigo openapi`, and run the narrowest test.

---
name: ndigo-reactive
description: Adds reactive state with Ndigo signals, computed values, and effects. Use when introducing client-side state or wiring state to the DOM.
compatibility: ">=0.0.1 <0.1.0"
package: "@ndigo/signals"
---

# Reactive state

## The surface

| Need           | API                                              |
| :------------- | :----------------------------------------------- |
| State cell     | `signal(initial)` from `@ndigo/signals`          |
| Derived value  | `computed(() => …)` → `ReadonlySignal<T>`                              |
| Side effect    | `effect(() => …)`, batched with `batch(() => …)` |
| Decorator form | `@signal`, `@computed`, `@effect`, `@reactive`   |
| Teardown       | `dispose()` on the owner; `effect()` returns its stop function |

`@ndigo/signals` ships a version-matched export index at
`node_modules/@ndigo/signals/docs/llms.txt` when installed as a dependency.

## Sequence

1. Declare state with `signal` (or `@signal` on a class).
2. Derive values with `computed`; do not mirror state manually.
3. Subscribe with `effect`; write side effects there, not inside `computed`.
4. Wrap multi-cell updates in `batch`.
5. Dispose the owner when the element or service disconnects.

## Server push into signals

Bridge the stream into a signal and let one effect own each DOM region:

```ts
const incident = signal<Incident | null>(null);
const timeline = signal<readonly Entry[]>([]);

effect(() => renderTimeline(timeline.value));

source.addEventListener('timeline', (event) => {
    const entry = parseEntry((event as MessageEvent<string>).data);
    if (entry !== null) timeline.value = [...timeline.value, entry];
});
```

- Keep the state module **pure** (signals plus reducers, no `document`) and the
  DOM binding thin. The state then tests in Node with no jsdom.
- Apply a snapshot in one `batch`: the summary and the list repaint together.
- Parse every frame defensively; a malformed payload is ignored, never thrown.

## In a browser tree

- The client tree needs its own tsconfig (`lib: ["DOM"]`) and an oxlint
  override for `@ndigo/no-browser-globals`; the server tree keeps the rule.
- Stage-3 decorators need the framework's lowering pass before a bundler that
  does not understand them: a plain esbuild bundle cannot run `@reactive`,
  `@signal`, or `@tagMapping`, so use the function API (`signal`, `effect`) in
  browser entries unless the build lowers decorators.
- Prefer the function API (`signal`, `effect`) in plain modules.

## Traps

- **`@reactive` is required** for `@signal` and `@effect` to activate, and it is
  not inherited: a subclass with its own reactive members needs its own
  `@reactive`.
- **`computed` is lazy.** It recalculates when read; do not put I/O in it.
- **Effects are synchronous unless batched.** Use `batch` for multi-step
  updates so observers see one consistent state.
- **Reactive members need teardown.** Call `dispose()` on disconnect; otherwise
  effects outlive their element.

## Verify

A test updates the signal and asserts the derived value and any effect count;
the owner disposes cleanly on disconnect.

## Example prompt

> Add client-side state for a counter: one `signal`, one `computed` label, and
> an `effect` that writes to the DOM. Start with the single counter, add
> `@reactive` where the members need it, and dispose the owner on disconnect.
> Verify with a test that updates the signal and asserts the derived value.

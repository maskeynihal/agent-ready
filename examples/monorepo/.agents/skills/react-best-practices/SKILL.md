---
name: react-best-practices
description: Write React that loads fast and doesn't re-render needlessly. Use when writing, reviewing or refactoring React components, hooks, data loading or bundle size in the web app.
---

# React best practices

Adapted from [Vercel's React best practices](https://github.com/vercel-labs/agent-skills/tree/main/skills/react-best-practices) (MIT, version 1.0.0) for a client-side React app built with Vite. The rule names in brackets are files in that skill's `rules/` folder: read one there if you need the long version.

Work from the top. The first two groups are worth far more than the rest, so don't tune re-renders while a page still loads its data one request at a time.

## Bugs the linter catches

agent-ready's `eslint.config.mjs` makes these errors, so fix what the linter reports and spend your attention on the sections below. If your ESLint config lacks a rule in this table, look for that mistake yourself.

| Mistake                                                                                       | Rule                                             |
| --------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| Awaiting one item at a time in a loop                                                         | `no-await-in-loop`                               |
| `{count && <Badge />}` printing a `0`: write `count > 0`, or `node != null` for a `ReactNode` | `@typescript-eslint/strict-boolean-expressions`  |
| `.sort()` or `.reverse()` changing props or state in place                                    | `no-restricted-syntax`                           |
| `import(someVariable)`, which the bundler can't follow                                        | `no-restricted-syntax`                           |
| Components defined inside components, state set in an effect                                  | `react-hooks/*`                                  |
| Effects, timers or `fetch` in components                                                      | `no-restricted-imports`, `no-restricted-globals` |

## 1. No request waterfalls (biggest win)

- Start independent requests together [async-parallel]. The linter only sees loops, so check every pair of `await`s: does the second use the first one's result?

  ```ts
  // Slow: two round trips
  const user = await getUser(id);
  const tags = await listTags();

  // Fast: one
  const [user, tags] = await Promise.all([getUser(id), listTags()]);
  ```

  Keep writes in order when the order matters.

- When each item needs a second request, chain it inside the item, so one slow item doesn't hold up the rest [server-parallel-nested-fetching]: `Promise.all(ids.map(async (id) => getAuthor((await getPost(id)).authorId)))`.
- Await inside the branch that needs the value, after the cheap checks and early returns [async-defer-await, async-cheap-condition-before-await].
- A parent that shows a spinner until its data arrives also delays its children's requests. Load what the screen needs at the top, together, and show the frame around it straight away [async-suspense-boundaries].

## 2. Send less JavaScript

- Load heavy things only when they are used: editors, charts, maps, PDF viewers, rarely opened dialogs and routes [bundle-dynamic-imports, bundle-conditional].

  ```tsx
  const Editor = lazy(async () => ({ default: (await import("./Editor")).Editor }));

  <Suspense fallback={<EditorSkeleton />}>
    <Editor />
  </Suspense>;
  ```

  Declare the `lazy` component at the top of the module, never inside a component.

- To choose between modules, use a map of literal imports: `{ home: () => import("./Home"), settings: () => import("./Settings") }` [bundle-analyzable-paths].
- Start loading on hover or focus when the click is likely: `onMouseEnter={() => void import("./Editor")}` [bundle-preload].
- Import from the module, not a barrel `index.ts` that re-exports a whole folder or library, if the library publishes typed subpaths [bundle-barrel-imports].
- Load analytics and other non-essential third-party code after the first render [bundle-defer-third-party].

## 3. Load data once

- Use the server-state library in `docs/inventory.md` so components that need the same data share one request [client-swr-dedup]. If none is listed, load in one parent and pass the data down; ask before adding a library.
- In `localStorage`, put a version in the key, store only the fields you need, never tokens or personal data, and handle reads and writes that throw [client-localstorage-schema].

## 4. Re-render less, by design

- Work out what you can during render instead of keeping a second copy in state [rerender-derived-state-no-effect].
- Work caused by a click or submit belongs in its handler, not in state plus an effect [rerender-move-effect-to-event].
- When the new state depends on the old, pass a function: `setItems((current) => [...current, item])`. After an `await`, the value you closed over is stale [rerender-functional-setstate].
- Pass a function to `useState` when the first value is costly: `useState(() => buildIndex(items))` [rerender-lazy-state-init].
- Subscribe to the answer, not the raw value: `useMediaQuery("(max-width: 767px)")`, not the window width [rerender-derived-state].
- If typing feels slow because it filters or draws a lot, use `useDeferredValue` or `startTransition` [rerender-use-deferred-value, rerender-transitions].
- Don't add `memo`, `useMemo` or `useCallback` by habit. Add one when you have measured a slow render, or when a hook needs a stable value. With React Compiler on, you rarely need them [rerender-memo].

## 5. Cheaper rendering and lookups (only where lists are long)

- Look items up in a `Map` built once, not with `find` inside a loop [js-index-maps].
- Use `content-visibility: auto` for long off-screen lists [rendering-content-visibility].

## Where this repo differs from Vercel's guide

- Their examples use Next.js. Here `next/dynamic` is `React.lazy`, and the `server-*` rules about React Server Components and server actions don't apply.
- Their examples put effects and `fetch` in components. Here effects live in `apps/web/src/hooks/` and `fetch` in `apps/web/src/api/`. That wins.
- They suggest `swr` and `better-all`. Don't add either without asking; `docs/inventory.md` decides.

## Before you finish

Say in the PR which requests run in parallel, and what you lazy-loaded or why nothing needed it. Don't claim a speed-up you didn't measure.

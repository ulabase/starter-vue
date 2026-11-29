---
type: architecture
title: App Bootstrap and Entrypoints
description: How src/main.ts decides between the ConfigPage fallback and the full application, the fragment-token capture before createRhAuth, the flow=signup flag, guard wiring, user watcher, and the ConsentsGate root wrapper.
tags: [bootstrap, entry-point, initialization, main-ts, router, auth]
verified:
  - by: openwiki/0.9.0
    at: 2026-11-29T16:14:14.919Z
sources:
  - id: openwiki-source-105c89f54607384be15e8d88
    resource: repo://src/App.vue
  - id: openwiki-source-a3fd7ec517783a7d5d8842d0
    resource: repo://src/consents-signal.ts
  - id: openwiki-source-e7d280ad9e2e2ffae0454fbb
    resource: repo://src/ConsentsGate.vue
  - id: openwiki-source-eaae96b81373abab97667f4f
    resource: repo://src/environments/environment.ts
  - id: openwiki-source-440d3aa4e5dbdff8211c15e3
    resource: repo://src/just-signed-up.ts
  - id: openwiki-source-d4189bbeecb62806cb297b5a
    resource: repo://src/main.ts
  - id: openwiki-source-ee9a644578aeccba70142314
    resource: repo://src/pages/shell/Shell.vue
  - id: openwiki-source-5af8f4e07cd90baf2827c352
    resource: repo://src/pages/welcome/Welcome.vue
  - id: openwiki-source-28ff6ab0b2c280a1e7f9575c
    resource: repo://src/routes.ts
  - id: openwiki-source-34f568b222540eb11aa44859
    resource: repo://ulabase.setup.ts
generated: { by: "openwiki/0.9.0", at: "2026-11-29T16:14:14.919Z" }
---

# App Bootstrap and Entrypoints

This page documents the startup sequence of the Ulabase Vue starter application, from the HTML entry point through configuration gating, token capture, authentication setup, router creation, guard wiring, and final mount.

## Bootstrap Sequence

```mermaid
flowchart TD
    A["index.html loads"] --> B["main.ts executes"]
    B --> C{"isValidApiBaseUrl?"}
    C -->|No| D["Mount ConfigPage only"]
    C -->|Yes| E["consumeFragmentToken()"]
    E --> F["createRhAuth with onError consentsOnError"]
    F --> G["createRouter"]
    G --> H["Wire global beforeEach guard"]
    H --> I["Watch rhAuth.store.user for logout redirect"]
    I --> J["createApp App use rhAuth use router mount"]
    J --> K["App.vue renders ConsentsGate around RouterView"]
```

*Bootstrap sequence from page load to first render.*

## Two Mount Paths

The entry point (`src/main.ts`) branches into two entirely different bootstrap paths based on whether `isValidApiBaseUrl(environment.apiUrl)` accepts the configured service URL.

### Unconfigured Path (invalid or empty `VITE_API_URL`)

When `isValidApiBaseUrl(environment.apiUrl)` returns `false`, the application:

1. Logs an error to the console explaining that `apiUrl` must point to a Ulabase service (an `https://` URL)
2. Creates a minimal Vue app mounting only `ConfigPage.vue` with **no router, no authentication store, and no consents gate**
3. Passes the current `apiUrl` value as a prop so ConfigPage can distinguish "not set yet" from "set to something that is not a Ulabase service"

This path deliberately avoids creating an auth store because without a service endpoint, the store would attempt session checks against a non-existent backend. It also avoids installing the router: there is nothing to route to.

The ConfigPage displays setup instructions directing the developer to create a free Ulabase service and run:

```
npx ulabase login
npx ulabase setup --srv <your service id>
```

The setup command configures the service for this app and writes its URL into `.env.development`. Reloading the page then replaces the config screen with the application.

### Configured Path (valid `apiUrl`)

When the API URL is valid, the full application bootstrap proceeds through these steps:

1. **Token capture** — `consumeFragmentToken()` runs before any other initialization
2. **Auth store creation** — `createRhAuth()` initializes the authentication store with the API base URL and the `consentsOnError` error handler
3. **Router creation** — `createRouter()` with `createWebHistory()` and the application routes
4. **Guard wiring** — A single `beforeEach` guard dispatches to `authGuard` or `publicGuard` based on route meta
5. **User watcher** — A `watch` on `rhAuth.store.user` detects session loss and redirects authenticated-route users to login
6. **App mount** — `createApp(App).use(rhAuth).use(router).mount('#app')`

## Where `apiUrl` Comes From

`src/environments/environment.ts` reads the service address from Vite's mode-specific environment variable:

- **`VITE_API_URL`** — loaded by Vite from `.env.development` for `npm run dev` and `.env.production` for `npm run build`
- Outside Vite (for example when the setup file imports the module in Node), `import.meta.env` is undefined and `apiUrl` falls back to `''`
- `npx ulabase setup --srv <srvid>` writes the URL into `.env.development`; `--env production` writes `.env.production`
- Empty or non-`https://` values fail `isValidApiBaseUrl` and show the ConfigPage fallback

The same file also holds the **`features`** flags (email registration, password reset, OAuth login, team invitations) that control which routes are registered.

## Fragment Token Capture

The `consumeFragmentToken()` function handles transient URL state that arrives during redirect-based flows. It runs **before** `createRhAuth()` and performs three jobs:

1. **Fragment token capture** — Parses `window.location.hash` for an `access_token` parameter; when present, calls `setToken(accessToken)` and `scheduleRefresh({ apiBaseUrl: environment.apiUrl })`. This covers email-verification links and OAuth callbacks, which both deliver tokens in the URL fragment.
2. **Signup flag** — Reads the `flow=signup` query parameter and calls `setJustSignedUp(true)` so the shell can show a one-time welcome banner. The flag lives in `src/just-signed-up.ts` and is cleared as soon as `Shell.vue` reads it, so the banner does not reappear on later navigations.
3. **URL cleanup** — Removes the hash and the `flow` parameter using `history.replaceState()`, leaving only the pathname and any remaining query string.

### Timing Criticality

Token capture must run **before** `createRhAuth()` because the auth store checks the session immediately upon creation. If a token arrives via URL fragment but is not stored before that first check, the store finds no session and treats the user as signed out.

## Guard Wiring

A single global `beforeEach` guard in `main.ts` handles all route protection by reading `to.meta.guard`:

```typescript
router.beforeEach((to, from) => {
  if (to.meta.guard === 'auth') return rhAuth.authGuard.call(undefined, to, from, noNext);
  if (to.meta.guard === 'public') return rhAuth.publicGuard.call(undefined, to, from, noNext);
  return true;
});
```

- **`auth` guard** — Redirects unauthenticated users to the login page; allows authenticated users through
- **`public` guard** — Redirects authenticated users into the app; allows unauthenticated users through
- **No meta** — Route is unguarded (e.g., invitation acceptance, the public first page, and the catch-all)

The `noNext` function is a no-op because the kit's guards return their verdict rather than calling the traditional `next()` callback. Children of the shell inherit `meta.guard` from their parent record.

## Public First Page

`/` is intentionally **outside** the auth-guarded shell. `src/routes.ts` registers two records at the same path:

1. `{ path: '/', component: Welcome }` — the public first page: what the app is and the service it runs on
2. `{ path: '/', component: Shell, meta: { guard: 'auth' }, children: [...] }` — the signed-in frame with `/home`, `/teams`, `/account`, and so on

A signed-in visitor who lands on `Welcome` is redirected to `/home` by the page itself (a `watchEffect` on the computed signed-in state), because the shell has no page of its own at `/`. The catch-all `/:pathMatch(.*)*` also renders `Welcome`, so unknown URLs get the same public landing rather than a blank screen.

## User Watcher

Vue Router guards run only on navigation events. When a user's session ends while they are already on an authenticated page (token expiration, forced logout from another tab, server-side revocation), the `beforeEach` guard never fires and the user remains on a route they can no longer access.

A `watch` on `rhAuth.store.user` closes this gap:

```typescript
watch(rhAuth.store.user, (user, previous) => {
  if (user || !previous) return;
  if (router.currentRoute.value.matched.some(r => r.meta.guard === 'auth'))
    void router.push('/auth/login');
});
```

- **`user` is truthy** — A session exists; no action needed.
- **`previous` is falsy** — The store was never in a signed-in state; this is the initial session check finding no session, not a logout. The watcher skips the redirect.
- **User becomes `null` while on an auth-guarded route** — The watcher redirects to `/auth/login`.

Routes without `meta.guard` (e.g., invitation acceptance and the public first page) are unaffected.

## App.vue Structure

The root component (`src/App.vue`) wraps `RouterView` inside `ConsentsGate`:

```vue
<template>
  <ConsentsGate>
    <RouterView />
  </ConsentsGate>
</template>
```

### Why ConsentsGate Must Be Above the Auth Guard

The ConsentsGate must sit **above** the router view, not inside the authenticated shell, because:

1. A user blocked by the consents gate has no valid session — the `/users/me` endpoint returns HTTP 451
2. The `authGuard` would bounce such a user to the login page
3. The user would never reach a screen inside the app to accept terms
4. By placing ConsentsGate at the root, blocked users see the acceptance overlay regardless of which route they attempt

The overlay is purely a user-experience feature; removing it via dev tools does not bypass enforcement — the server's Guards rule still returns 451 for all requests.

## Consents Signal Integration

The `consentsOnError` callback passed to `createRhAuth()` watches for HTTP 451 responses from the API. When detected, it sets a reactive `blocked` flag that ConsentsGate observes. This bridges the gap between:

- The auth store's session restoration (which happens on its own schedule and absorbs its own failures)
- The consents gate's UI (which needs to know when to appear)

Without this callback, "blocked by consents" and "signed out" would be indistinguishable to the application.

## Related Pages

- [Routing and Guards](./routing-and-guards.md) — Detailed guard behavior and route configuration
- [Authentication Flows](../concepts/authentication-flows.md) — Sign-up, verification, and session lifecycle
- [Consents Gate](../concepts/consents-gate.md) — How the consents acceptance flow works
- [Feature Flags](../concepts/feature-flags.md) — Controlling feature availability via environment configuration
- [Service Configuration](../operations/service-configuration.md) — Setting up the Ulabase service URL

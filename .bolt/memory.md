# Project memory

## Product intent & audience

- Vite + React web app. No further product details inferred yet.

## Brand personality & voice

- Not yet established.

## Visual design & UX direction

- No styling or UX patterns observed yet.

## Decisions, constraints & rationale

- Project previously pinned an old `esbuild` version incompatible with the installed Vite version, which broke `npm install` and left the preview blank. This was resolved by bumping `esbuild`; keep `esbuild` and Vite versions compatible when upgrading dependencies.
- Toolchain validated: production build and dev server both start and respond correctly after the fix.

## Open questions & assumptions

- Actual product purpose, audience, and design direction are still unknown — to be inferred as the user builds features.
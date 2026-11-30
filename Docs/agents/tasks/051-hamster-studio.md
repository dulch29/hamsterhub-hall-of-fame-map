# Task 051: Hamster Studio (`?studio=mascot`)

Updated: 2026-12-01. Branch: `codex/hamster-studio` (base `main` `a3c72c6`).

## Scope & Decisions
- **Storage:** Commit `public/mascot-script.json` directly to GitHub via the Contents API; Vercel auto-deploys on commit.
- **Events & Captions:** All 10 visible mascot events (`intro`, `hover`, `drag`, `province`, `provinceEmpty`, `viewAll`, `student`, `studentCompetition`, `studentNoWork`, `presentation`) support custom Thai text (up to 240 chars, with template variables) and pose overrides (`auto` or any of the 12 `MASCOT_POSES`). Stage speech bubbles (`.explainer__caption`) are now enabled by default when event text is non-empty, independent of `ENABLE_EXPLAINER_SPEECH_BUBBLE`.
- **Auth:** Single shared password stored server-side in `STUDIO_PASSWORD` (checked with SHA-256 + `timingSafeEqual` on `PUT`).

## Files Changed
- Model & loader: `src/mascot/mascotScript.ts`, `src/mascot/mascotScript.test.ts`, `src/mascot/useMascotScript.ts`, `public/mascot-script.json`
- Server & config: `server/mascotScript.ts`, `server/mascotScript.test.ts`, `server/mascotScriptMiddleware.ts`, `api/mascot-script.ts`, `vite.config.ts`, `vercel.json`, `.env.example`
- Mascot wiring: `src/ui/guideContent.ts`, `src/ui/mascotChoreography.ts`, `src/ui/mascotChoreography.test.ts`, `src/ui/CharacterGuides.tsx`
- Studio UI: `src/studio/MascotStudio.tsx`, `src/studio/studio.css`, `src/App.tsx` (lazy route `?studio=mascot`)
- Tests: `package.json`, `tests/mascot-studio.spec.ts`, `tests/character-guides.spec.ts`

## Environment Setup
Configure these server-only environment variables on Vercel (and `.env.local` for local saving):
- `STUDIO_PASSWORD`: shared password for saving from the Studio.
- `GITHUB_TOKEN`: fine-grained personal access token scoped to `dulch29/hamsterhub-hall-of-fame-map` only, with **Contents: Read and write**.
- `GITHUB_REPO`: `dulch29/hamsterhub-hall-of-fame-map`
- `GITHUB_BRANCH`: `main` (default)

## Usage
- Open `/?studio=mascot` to pick an event, edit text (with variable chips), choose a pose, preview live, and test on the map (`/?mascotDraft=1` via `localStorage`).
- Saving commits `public/mascot-script.json` to `main`, which triggers a Vercel deployment (~1–2 minutes). Pull `main` locally before starting new development.

## Verification
- `npm run typecheck`: passed (0 errors).
- `npm run typecheck:browser`: passed (0 errors).
- `npm test`: passed (179/179, including `src/mascot/mascotScript.test.ts`, `server/mascotScript.test.ts`, and `overridePose` in `src/ui/mascotChoreography.test.ts`).
- `npm run build`: passed (`MascotStudio` emitted as separate lazy chunk: `11.57 kB` JS, `7.30 kB` CSS).
- `$env:GOOGLE_SHEET_CSV_URL='disabled'; npx playwright test tests/mascot-studio.spec.ts --workers=1 --reporter=list`: passed (2/2 — desktop draft preview on map with `.guide-intro-bubble`, `Bangkok (1)` viewAll caption + `cry` pose override, student caption `Mali`, 503 read-only fallback, and 390px mobile layout). Note: on hosts with `GOOGLE_SHEET_CSV_URL` in `.env.local`, set `GOOGLE_SHEET_CSV_URL='disabled'` in PowerShell to exercise the default mock fixture.
- Note on `tests/character-guides.spec.ts`: the 4 `.explainer__caption` assertions were updated for visible captions, but the suite has a pre-existing failure on `main` because it queries `getByRole("button", { name: "Mock Mali" })` while the default demo province button is `"Bangkok (1)"`.
- No push or deployment was performed.

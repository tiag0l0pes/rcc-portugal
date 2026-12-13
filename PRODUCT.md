# PRODUCT.md — Cifra Pocket

## Product
**Cifra Pocket** is a static Progressive Web App for keeping a personal guitar/viola repertoire close at hand. Read and transpose chord sheets (cifras) offline, or capture and edit them between sessions.

**Positioning:** «As tuas cifras sempre à mão». Get to a song and the tools you need quickly, even without an internet connection.

**Job to be done:** Open a cifra offline and play it in the right key.

## Audience
Primary users are a small personal circle: rehearsal, mass, or house jam, often with an iPad on a stand. Portuguese UI and chord notation (PT and EN roots) are assumed.

Secondary: the same people may sync or edit repertoire from a phone or another tablet between sessions.

## Platform
- **Shape:** Phone + tablet; **compatibility floor remains Safari iOS 12.5.x** (iPad mini 3 class).
- **Stack:** Vanilla HTML/CSS/JS (ES2017), no bundler; relative paths for GitHub Pages.
- **Install:** PWA / “Add to Home Screen”; dual persistence (service worker + `localStorage`) because iOS may evict SW caches.
- **Sources:** GitHub repo catalog (`cifras.json`), local cifras (created manually or imported via OCR), optional Google Drive folder.

## Brand & tone
**Quiet stage utility.** Dark, calm, minimal chrome while playing. Setup (sync, Drive, OCR) stays secondary to find → open → read. No marketing voice; musician Portuguese over developer jargon.

## Primary flows
1. **Play:** Find a song → open → transpose / font / columns → read chords aligned to lyrics.
2. **Stay offline:** Sync repo (and Drive when linked) so the library works without network.
3. **Add / edit:** Create a cifra manually or extract it from a photo, save it locally, and keep playing from the same library. Local and Drive cifras can be edited.

## Success looks like
- First viewport of the list is search + catalog, not an ops console.
- Song view feels like a reader: transpose/font within thumb reach; sync/theme chrome gone.
- Offline status is trustworthy and quiet.
- Fat-finger-safe controls on a stand; zoom and contrast usable in stage lighting.

## Constraints (non-negotiable)
- No optional chaining, nullish coalescing, `gap` in flexbox, `aspect-ratio`, `clamp()`, or absolute site paths starting with `/`.
- Chord alignment: monospace + `white-space: pre`; transpose only true chord lines; preserve PT/EN root language.
- Drive auth is browser GIS token client (no `client_secret`); reconnect when the token expires.

## Design context
| Field | Value |
|-------|--------|
| Product name | Cifra Pocket |
| Mode default for app UI | Operate |
| Emotional register | Calm, focused, stage-ready |
| Visual priority | Chord readability over decoration |
| Anti-goals | Dashboard clutter; dual hero CTAs; OAuth essays in the default path |

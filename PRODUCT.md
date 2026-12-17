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
- **Sources:** GitHub repo catalog (`cifras.json`), local cifras (created manually or imported from images or PDFs), optional Google Drive folder.

## Brand & tone
**Quiet stage utility.** Dark, calm, minimal chrome while playing. Setup (sync, Drive, OCR) stays secondary to find → open → read. No marketing voice; musician Portuguese over developer jargon.

## Primary flows
1. **Play:** Find a song → open → transpose / font / columns → read chords aligned to lyrics. «Acordes» shows only the chords in the open song, in the current transposition; tap one for its guitar diagram. Shapes are generated locally for standard tuning and work offline.
2. **Stay offline:** Sync repo (and Drive when linked) so the library works without network.
3. **Add / edit:** Create a cifra manually or extract it from a photo or PDF, review the result, and save it locally or directly to the selected Drive folder when connected. Only the reviewed `.txt` is sent to Drive; a file with the same name is not overwritten. A PDF uses its text layer when available and OCR for scanned pages. Extraction engines and their resources are cached as they are used online; saved cifras are available offline independently of those caches. Local and Drive cifras can be edited.
4. **Organise:** Add multiple tags via «Mais opções → Editar tags» on any cifra, then filter the library by tag alongside search and source.

## Tags and Drive
- A local JSON copy and pending changes live in `localStorage`. The selected Drive folder holds `cifra-pocket-tags.json` alongside the `.txt` files; the chord sheets are not rewritten. If no folder is selected yet, local changes are sent to the first folder synced. Once assigned, changes stay with that folder.
- Before writing, the app reads the current Drive file and applies only pending additions, renames and removals. Changes to different tags are combined. For the same tag, the pending local edit wins when reconciled. A concurrent change to the Drive file triggers a fresh read and retry; failures leave changes queued locally.
- Invalid files and duplicate files with the same name are left intact and reported in **Fontes**. To recover from duplicate files, reconcile their contents into one `cifra-pocket-tags.json` and move the other copies out of the selected folder.
- Catalog entries and Drive files use stable source IDs. Tags on device-only cifras are still usable offline; syncing tags does not transfer the underlying local cifras to other devices.

## Reading key and Drive
- The last chosen key is restored when reopening a cifra, including when the choice is its original key. A chart without a declared key restores its relative semitone shift.
- Preferences are saved offline and synced to `cifra-pocket-tons.json` in the selected Drive folder, independently of tags. Changing key never writes the `.txt`. Previous local choices are carried over, and the most recent dated choice wins for each cifra.
- Reconnecting or syncing Drive reconciles the JSON. A received choice applies the next time the cifra opens, so the key does not change while someone is playing. Syncing a device-only cifra’s preference does not transfer its text.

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

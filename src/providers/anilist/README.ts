// Extension point for a future AniList GraphQL provider implementing the
// same `AnimeProvider` / `NewsProvider` interfaces from `src/providers/types.ts`.
//
// Not implemented in v1 (Jikan/MyAnimeList covers the core use case end to
// end). To add it later:
//
//   1. Implement `AnimeProvider` against https://graphql.anilist.co
//   2. Register it in the `animeProviders` array passed to `runMonitorPass`
//      (see src/App.tsx) — the monitor's fallback chain will pick it up
//      automatically for any anime whose `source` matches "anilist".
//   3. No changes needed to UI, DB schema, or monitoring logic.
export {};

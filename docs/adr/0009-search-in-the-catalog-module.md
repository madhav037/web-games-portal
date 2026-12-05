# Search lives in the catalog module for now

Technical design §9.1 lists `search` as its own API module. In spec 4 (Discovery pages) we built search as `GET /v1/search` on the catalog controller and `searchGames` in the catalog service instead. Search in month 1 is one query over the `games` table, using Postgres full-text search plus trigram matching (decision T12). ADR 0006 says each module owns its tables and never reads another module's tables, and the catalog module owns `games`. A separate `search` module would either read `games` directly, which breaks ADR 0006, or call the catalog service for every query, which adds a layer and gains nothing.

The `search` module from §9.1 becomes real when search needs a store of its own: a Meilisearch or Typesense index (the T12 upgrade path), synonyms, or search analytics. At that point the module owns that store, the worker feeds it from catalog events, and `GET /v1/search` moves there with its URL and response shape unchanged, so the web client does not notice.

We considered a thin `search` module that delegates to the catalog service. We rejected it because it adds a module with no table, no logic and no owner.

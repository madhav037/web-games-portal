# Prisma Migrate owns migrations, in packages/db

`schema.prisma` is the source of truth and Prisma Migrate generates and applies migrations; they live in `packages/db/prisma/migrations`, not the `db/migrations` folder first sketched in technical-design §16/§17. This still meets T5's "reviewed plain SQL files": every migration is a plain `migration.sql`, reviewed in its PR and never edited after merge, so a Go runner (golang-migrate, dbmate) can replay the same files later. Only backward-compatible changes per release (add first, remove in a later release).

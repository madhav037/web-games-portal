# OpenAPI contract is generated from the NestJS code

The OpenAPI spec (T14) is produced from `@nestjs/swagger` decorators and committed as `packages/api-contract/openapi.json`; CI fails if the committed file differs from what the code generates. The `web` client is generated from that file (`openapi-typescript` + `openapi-fetch`). We chose code-first over a hand-written spec because it is less work and cannot drift from the running API, while the committed file is still the language-neutral contract a future Go service implements.

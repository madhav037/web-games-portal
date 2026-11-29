# One response envelope for every API endpoint

Every response is wrapped by one global NestJS interceptor (success) and one exception filter (errors); controllers return plain data and never build the envelope. Changing this later breaks every client, so it is fixed now:

```
Success  { "data": { ... } }
List     { "data": [ ... ], "meta": { "nextCursor": "abc" | null } }
Error    { "error": { "code": "GAME_NOT_FOUND", "message": "...", "requestId": "...", "details": [ ... ] } }
```

Request and response JSON is camelCase; every body is a validated DTO; error codes are SCREAMING_SNAKE and listed in one shared file; `x-request-id` is accepted on requests, returned on every response, and present on every log line. The generated web client unwraps `data` and throws a typed error from `error`.

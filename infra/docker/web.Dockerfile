FROM node:26-slim AS build
ENV CI=true HUSKY=0 NEXT_TELEMETRY_DISABLED=1
RUN npm install --global pnpm@12.23.0
WORKDIR /repo
COPY . .
RUN --mount=type=cache,target=/.pnpm-store --mount=type=cache,target=/root/.cache/pnpm \
    pnpm install --frozen-lockfile --filter @wgp/web... --filter web-games-portal \
    && pnpm --filter @wgp/web build

FROM node:26-slim
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 HOSTNAME=0.0.0.0 PORT=3000
WORKDIR /app
COPY --from=build /repo/apps/web/.next/standalone .
COPY --from=build /repo/apps/web/.next/static apps/web/.next/static
COPY --from=build /repo/apps/web/public apps/web/public
RUN mkdir apps/web/.next/cache && chown node:node apps/web/.next/cache
USER node
EXPOSE 3000
CMD ["node", "apps/web/server.js"]

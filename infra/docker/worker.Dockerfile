FROM node:26-slim AS build
ENV CI=true HUSKY=0
RUN npm install --global pnpm@12.23.0
WORKDIR /repo
COPY . .
RUN --mount=type=cache,target=/.pnpm-store --mount=type=cache,target=/root/.cache/pnpm \
    pnpm install --frozen-lockfile --filter @wgp/worker... --filter web-games-portal \
    && pnpm --filter @wgp/worker build \
    && pnpm --filter @wgp/worker deploy --prod --ignore-scripts /out

FROM node:26-slim
ARG SENTRY_RELEASE
ENV NODE_ENV=production SENTRY_RELEASE=$SENTRY_RELEASE
WORKDIR /app
COPY --from=build /out .
USER node
CMD ["node", "dist/main.js"]

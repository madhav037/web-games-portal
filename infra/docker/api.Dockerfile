FROM node:26-slim AS build
ENV CI=true HUSKY=0
RUN npm install --global pnpm@12.23.0
WORKDIR /repo
COPY . .
RUN --mount=type=cache,target=/.pnpm-store --mount=type=cache,target=/root/.cache/pnpm \
    pnpm install --frozen-lockfile --filter @wgp/api... --filter web-games-portal \
    && pnpm --filter @wgp/api build \
    && pnpm --filter @wgp/api deploy --prod --ignore-scripts /out

FROM node:26-slim
ARG SENTRY_RELEASE
ENV NODE_ENV=production SENTRY_RELEASE=$SENTRY_RELEASE
WORKDIR /app
COPY --from=build /out .
USER node
EXPOSE 3001
CMD ["node", "dist/main.js"]

FROM node:26-slim AS build
ENV CI=true HUSKY=0
RUN npm install --global pnpm@12.23.0
WORKDIR /repo
COPY . .
RUN --mount=type=cache,target=/.pnpm-store --mount=type=cache,target=/root/.cache/pnpm \
    pnpm install --frozen-lockfile --filter @wgp/realtime... --filter web-games-portal \
    && pnpm --filter @wgp/realtime build \
    && pnpm --filter @wgp/realtime deploy --prod --ignore-scripts /out

FROM node:26-slim
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build /out .
USER node
EXPOSE 3008
CMD ["node", "dist/main.js"]

# syntax=docker/dockerfile:1

# The build runs once on the builder's own architecture. Its result is plain JavaScript without
# native modules, so the same files serve every target platform.
FROM --platform=$BUILDPLATFORM node:26-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/server/package.json apps/server/
COPY apps/web/package.json apps/web/
RUN npm ci
COPY tsconfig.base.json ./
COPY packages packages
COPY apps apps
RUN npm run build && npm prune --omit=dev

FROM node:26-alpine
LABEL org.opencontainers.image.title="Plauderkiste" \
      org.opencontainers.image.description="A self-hosted chat room where children talk with a cast of AI characters and learn to type along the way." \
      org.opencontainers.image.source="https://github.com/t11z/plauderkiste" \
      org.opencontainers.image.licenses="MIT AND LicenseRef-Plauderkiste-Characters"
ENV NODE_ENV=production DATA_DIR=/data PORT=8080
WORKDIR /app
COPY --from=build /app/package.json ./
COPY --from=build /app/node_modules node_modules
COPY --from=build /app/packages/shared/package.json packages/shared/
COPY --from=build /app/packages/shared/dist packages/shared/dist
COPY --from=build /app/apps/server/package.json apps/server/
COPY --from=build /app/apps/server/dist apps/server/dist
COPY --from=build /app/apps/web/dist apps/web/dist
# Persona cards, the starter cast and the model rules: data the server reads at start.
COPY content content
# Whoever passes the image on passes the licenses on with it.
COPY LICENSE LICENSE-CHARACTERS.md ./
# The running container needs no package manager. The wrapper gives operators one command:
# docker compose exec plauderkiste plauderkiste setup-code
RUN rm -rf /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx /opt/yarn* /usr/local/bin/yarn* \
 && printf '#!/bin/sh\nexec node --disable-warning=ExperimentalWarning /app/apps/server/dist/main.js "$@"\n' > /usr/local/bin/plauderkiste \
 && chmod +x /usr/local/bin/plauderkiste \
 && mkdir /data && chown node:node /data
USER node
VOLUME /data
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 CMD ["plauderkiste", "health"]
ENTRYPOINT ["plauderkiste"]
CMD ["serve"]

# Builds the two servers:
#
#   docker build --target api -t step-ai-api .
#   docker build --target website -t step-ai-website .
#
# docs/deployment.md says how to run them. The images hold no settings or secrets.

# The database migrations need OpenSSL. The build needs it too, to pick the engine that matches it.
FROM node:24-slim AS with-openssl
RUN apt-get update && apt-get install -y --no-install-recommends openssl && rm -rf /var/lib/apt/lists/*

FROM with-openssl AS build
WORKDIR /repo
ENV NEXT_TELEMETRY_DISABLED=1 COREPACK_ENABLE_DOWNLOAD_PROMPT=0
RUN corepack enable
COPY . .
RUN pnpm install --frozen-lockfile --filter @step-ai/api... --filter @step-ai/clinician-web...
RUN pnpm --filter @step-ai/api build \
  && pnpm --filter @step-ai/api deploy --prod --legacy /out/api
RUN NEXT_OUTPUT=standalone pnpm --filter @step-ai/clinician-web build

FROM with-openssl AS api
WORKDIR /app
ENV NODE_ENV=production PORT=4000
COPY --from=build /out/api/package.json /out/api/prisma.config.ts ./
COPY --from=build /out/api/node_modules ./node_modules
COPY --from=build /out/api/prisma ./prisma
COPY --from=build /out/api/dist ./dist
USER node
EXPOSE 4000
CMD ["node", "dist/main.js"]

FROM node:24-slim AS website
WORKDIR /app
ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0 NEXT_TELEMETRY_DISABLED=1
COPY --from=build /repo/apps/clinician-web/.next/standalone ./
COPY --from=build /repo/apps/clinician-web/.next/static ./apps/clinician-web/.next/static
USER node
EXPOSE 3000
CMD ["node", "apps/clinician-web/server.js"]

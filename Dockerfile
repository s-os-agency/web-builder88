# Builder88 — portable Node.js image (Railway, Render, Fly.io, Koyeb, or any VPS/Droplet).
# No Cloudflare Workers and no Supabase required. Database: Neon Postgres via DATABASE_URL.
FROM node:22-slim AS build
WORKDIR /app
COPY package.json ./
RUN npm install --no-audit --no-fund
COPY . .
RUN npm run build

FROM node:22-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=8080
COPY --from=build /app/.output ./.output
COPY --from=build /app/package.json ./package.json
EXPOSE 8080
CMD ["node", ".output/server/index.mjs"]

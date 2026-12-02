# Build statica (vite build) servita da nginx.
# Prima i server usavano il Vite dev server: 178 moduli non bundlati (~19 MB senza
# compressione) e un watcher/HMR esposto su internet, che il 2026-12-02 mandava
# ~10 "page reload" al secondo ai browser (pagina in caricamento infinito).
# In locale si continua a usare `npm run dev`.

FROM node:22-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci --no-audit --no-fund
COPY . .
# Host piccolo: limita l'heap di Node durante la build.
ENV NODE_OPTIONS=--max-old-space-size=1536
RUN npm run build

FROM nginx:1.27-alpine
COPY docker/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80

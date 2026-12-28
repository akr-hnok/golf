# The multiplayer server. The game itself is on GitHub Pages. Nothing runs for the target machine while building, so the Pi's image needs no emulation.
FROM --platform=$BUILDPLATFORM node:26-alpine AS deps
WORKDIR /app/server
COPY server/package.json server/package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts

FROM node:26-alpine
ENV NODE_ENV=production PORT=8000 DATA=/data
WORKDIR /app
COPY --from=deps /app/server/node_modules server/node_modules
COPY server/server.js server/tours.js server/devices.js server/friends.js server/push.js server/records.js server/shots.js server/archive.js server/club.js server/visits.js server/visits.html server/front.html server/sw.js server/backup.sh server/package.json server/
USER 1000:1000
EXPOSE 8000
CMD ["node", "server/server.js"]

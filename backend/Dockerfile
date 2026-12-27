# Node 20 LTS
FROM node:20-alpine
WORKDIR /app

# Install deps
COPY package*.json ./
RUN npm ci --omit=dev

# Copy shared code
COPY shared ./shared

# Copy backend code
COPY backend ./backend

# Default port
ENV PORT=4000
EXPOSE 4000

# Set environment
ENV NODE_ENV=production

CMD ["node", "backend/src/server.js"]

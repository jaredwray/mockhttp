# Use an official Node.js image as the base
FROM node:24.24.0-alpine3.24@sha256:bd7343f10d3ff6e28c6befa02c34fa4c4f5f88431a072d572edde6bdad9ed0e8

# Set working directory
WORKDIR /app

# Copy files from build context to the container
COPY --chown=node:node node_modules/ ./node_modules/
COPY --chown=node:node package.json ./package.json
COPY --chown=node:node public/ ./public/
COPY --chown=node:node dist/ ./dist/
COPY --chown=node:node site/dist/ ./site/dist/

# Switch to non-root user
USER node

# Expose the port the app will run on
EXPOSE 3000

# Start the application
CMD ["node", "dist/index.mjs"]
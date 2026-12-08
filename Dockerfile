# Remote MCP server over Streamable HTTP.
#   docker build -t company-registry .
#   docker run -p 3000:3000 company-registry      → http://localhost:3000/mcp
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json tsconfig.json tsconfig.build.json ./
COPY src ./src
RUN npm ci && npm run build

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production PORT=3000
COPY package.json ./
COPY --from=build /app/dist ./dist
USER node
EXPOSE 3000
CMD ["node", "dist/mcp-bin.js", "--http", "--host", "0.0.0.0"]

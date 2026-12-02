FROM node:22-slim AS build

WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY . .

# Vite bakes these in at build time: set them as build args, not runtime env.
# VITE_BACKEND_API is the API origin only (e.g. https://api.example.com), no /api/v1.
ARG VITE_BACKEND_API
ARG VITE_CSRF_COOKIE_NAME=csrfToken
ENV VITE_BACKEND_API=${VITE_BACKEND_API}
ENV VITE_CSRF_COOKIE_NAME=${VITE_CSRF_COOKIE_NAME}

RUN npm run build

FROM nginx:alpine

COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html

EXPOSE 80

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
# Optional Moooni monitoring (Browser key); empty disables it.
ARG VITE_MOOONI_ENDPOINT=
ARG VITE_MOOONI_KEY=
ARG VITE_APP_RELEASE=
ENV VITE_MOOONI_ENDPOINT=${VITE_MOOONI_ENDPOINT}
ENV VITE_MOOONI_KEY=${VITE_MOOONI_KEY}
ENV VITE_APP_RELEASE=${VITE_APP_RELEASE}

RUN npm run build

FROM nginx:alpine

COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html

EXPOSE 80

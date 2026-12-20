# AI Supers App — self-hosted server. Built from the open-source package folder (its root is the build context):
#   docker build -f oss-runtime/Dockerfile -t ai-supers-server .
#   docker run -d --name ai-supers --restart unless-stopped -p 80:80 -p 443:443 -e DOMAIN=chat.example.com -v ai-supers-data:/data ai-supers-server
# Install guide: docs/开源/安装-Docker.md (English: docs/开源/Install-Docker.en.md)

# ---- build: the worker bundle (skipped when the package already carries it prebuilt in dist/) ----
FROM node:24-slim AS build
WORKDIR /src
# mainland China: --build-arg NPM_REGISTRY=https://registry.npmmirror.com
ARG NPM_REGISTRY=https://registry.npmjs.org
COPY . .
RUN if [ -f dist/team.js ] || [ -f oss-runtime/dist/team.js ]; then echo "prebuilt worker found"; else \
      npm install --no-audit --no-fund --loglevel=error --registry="$NPM_REGISTRY" && \
      (npm ls wrangler >/dev/null 2>&1 || npm install --no-save --no-audit --no-fund --registry="$NPM_REGISTRY" wrangler@4) && \
      node oss-runtime/build.mjs; fi && \
    rm -rf node_modules

# ---- run ----
FROM node:24-slim
# Caddy: automatic HTTPS (Let's Encrypt) in front of the app when DOMAIN is set; PUBLIC_IP = HTTPS on a bare IP with a long-lived self-signed
# certificate the entrypoint makes once with openssl (kept in /data/tls)
COPY --from=caddy:2 /usr/bin/caddy /usr/bin/caddy
# GNU tar: the updater lists a release with `tar -tv` and refuses links / special entries — it must be GNU tar (BusyBox lists hard links like plain files)
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates libcap2-bin tar openssl && \
    tar --version | head -1 | grep -q "GNU tar" && \
    setcap cap_net_bind_service=+ep /usr/bin/caddy && \
    apt-get purge -y libcap2-bin && apt-get autoremove -y && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY --from=build /src /app
RUN chmod +x oss-runtime/entrypoint.sh && mkdir -p /data && chown node:node /data
ENV NODE_ENV=production DATA_DIR=/data PORT=8080
VOLUME /data
EXPOSE 80 443 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=40s CMD node -e "fetch('http://127.0.0.1:8080/__health').then(r=>process.exit(r.status<500?0:1),()=>process.exit(1))"
ENTRYPOINT ["oss-runtime/entrypoint.sh"]
CMD ["node", "--disable-warning=ExperimentalWarning", "oss-runtime/supervisor.mjs"]

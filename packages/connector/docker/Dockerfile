# #7056 A4 connector image (amd64 / arm64). Build from packages/connector after pack/pkg-sea.mjs --targets linux-x64,linux-arm64:
FROM node:24-bookworm-slim
ARG TARGETARCH
COPY dist/linux-x64/aisupers-connector /opt/aisupers/x64
COPY dist/linux-arm64/aisupers-connector /opt/aisupers/arm64
RUN set -e; \
    case "$TARGETARCH" in amd64) a=x64 ;; arm64) a=arm64 ;; *) echo "unsupported $TARGETARCH"; exit 1 ;; esac; \
    mv /opt/aisupers/$a /usr/local/bin/aisupers-connector; rm -rf /opt/aisupers; \
    mkdir -p /data && chown node:node /data
USER node
ENV AISUPERS_CONNECTOR_HOME=/data AISUPERS_STAY_UP=1 NPM_CONFIG_PREFIX=/data/npm PATH=/data/npm/bin:$PATH
VOLUME /data
ENTRYPOINT ["aisupers-connector"]
CMD ["run"]

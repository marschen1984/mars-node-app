FROM alpine:3.20

RUN apk add --no-cache ca-certificates curl unzip \
 && ARCH="$(uname -m)" \
 && case "$ARCH" in \
      x86_64|amd64) XARCH="64" ;; \
      aarch64|arm64) XARCH="arm64-v8a" ;; \
      *) XARCH="64" ;; \
    esac \
 && curl -fsSL -o /tmp/xray.zip "https://github.com/XTLS/Xray-core/releases/latest/download/Xray-linux-${XARCH}.zip" \
 && unzip -o /tmp/xray.zip xray geoip.dat geosite.dat -d /usr/local/bin \
 && chmod +x /usr/local/bin/xray \
 && rm -f /tmp/xray.zip \
 && mkdir -p /usr/local/share/xray /etc/xray

COPY entrypoint.sh /usr/local/bin/entrypoint.sh
COPY config.template.json /usr/local/share/xray/config.template.json

RUN chmod +x /usr/local/bin/entrypoint.sh

ENV PORT=3000
EXPOSE 3000

ENTRYPOINT ["/usr/local/bin/entrypoint.sh"]

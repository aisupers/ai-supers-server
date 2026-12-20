#!/bin/sh
# Container start: hand /data to the unprivileged "node" user, start HTTPS (Caddy) when DOMAIN and / or PUBLIC_IP is set, then run the app as "node".
set -e
if [ "$(id -u)" = "0" ]; then
  mkdir -p /data
  find /data ! -user node -exec chown node:node {} + 2>/dev/null || true
  exec setpriv --reuid=node --regid=node --init-groups "$0" "$@"
fi

# PUBLIC_IP: a server with only a bare IP (or reachable on its IP besides DOMAIN). HTTPS on that IP with a self-signed certificate made once
# (10 years, CN / SAN = the IP) and kept in /data/tls, so its fingerprint never changes and a connector pinned to it (pair --insecure) keeps working.
# Only an IP literal is accepted — it goes into the Caddyfile and the certificate.
IP_SITE=""
if [ -n "$PUBLIC_IP" ]; then
  # whole-string checks (case, not grep: grep matches line by line, so "1.2.3.4<newline>…" would pass)
  case "$PUBLIC_IP" in
    *[!0-9.]*) case "$PUBLIC_IP" in *[!0-9A-Fa-f:]*|*:*:*:*:*:*:*:*:*:*) IP_SITE="" ;; *:*) IP_SITE="[$PUBLIC_IP]" ;; *) IP_SITE="" ;; esac ;;
    *.*.*.*.*) IP_SITE="" ;;
    [0-9]*.[0-9]*.[0-9]*.[0-9]*) IP_SITE="$PUBLIC_IP" ;;
    *) IP_SITE="" ;;
  esac
  if [ -z "$IP_SITE" ] || [ ${#PUBLIC_IP} -gt 39 ]; then echo "[https] PUBLIC_IP must be an IP address (got: $PUBLIC_IP)"; exit 1; fi
  mkdir -p /data/tls && chmod 700 /data/tls
  if [ ! -s /data/tls/ip.crt ] || [ ! -s /data/tls/ip.key ] || [ "$(cat /data/tls/ip.addr 2>/dev/null)" != "$PUBLIC_IP" ]; then
    rm -f /data/tls/ip.crt /data/tls/ip.key
    ( umask 077; openssl req -x509 -newkey ec -pkeyopt ec_paramgen_curve:P-256 -nodes -days 3650 -subj "/CN=$PUBLIC_IP" \
        -addext "subjectAltName=IP:$PUBLIC_IP" -addext "basicConstraints=critical,CA:FALSE" -addext "keyUsage=critical,digitalSignature" \
        -addext "extendedKeyUsage=serverAuth" -keyout /data/tls/ip.key -out /data/tls/ip.crt 2>/dev/null )
    printf '%s' "$PUBLIC_IP" > /data/tls/ip.addr
    echo "[https] made a self-signed certificate for $PUBLIC_IP (valid 10 years, kept in /data/tls)"
  fi
  echo "[https] $PUBLIC_IP certificate $(openssl x509 -in /data/tls/ip.crt -noout -fingerprint -sha256)  ← what aisupers-connector pair --insecure shows"
fi

if [ -n "$DOMAIN" ] || [ -n "$IP_SITE" ]; then
  # one public address: the app answers only on it (plus the IP), and sees the visitor's real IP through Caddy
  if [ -n "$DOMAIN" ]; then
    export BOARD_HOST="${BOARD_HOST:-$DOMAIN}"
    [ -n "$IP_SITE" ] && export BOARD_ALT_HOSTS="${BOARD_ALT_HOSTS:+$BOARD_ALT_HOSTS,}$PUBLIC_IP"
  else
    export BOARD_HOST="${BOARD_HOST:-$PUBLIC_IP}"
  fi
  export TRUST_PROXY=1
  mkdir -p /data/caddy
  {
    printf '{\n\tadmin off\n'
    [ -n "$ACME_EMAIL" ] && printf '\temail %s\n' "$ACME_EMAIL"
    # clients send no server name when they connect to an IP: give them the IP's certificate
    [ -n "$IP_SITE" ] && printf '\tdefault_sni %s\n' "$PUBLIC_IP"
    printf '}\n'
    [ -n "$DOMAIN" ] && printf '%s {\n\tencode gzip\n\treverse_proxy 127.0.0.1:%s\n}\n' "$DOMAIN" "${PORT:-8080}"
    [ -n "$IP_SITE" ] && printf 'https://%s {\n\ttls /data/tls/ip.crt /data/tls/ip.key\n\tencode gzip\n\treverse_proxy 127.0.0.1:%s\n}\n' "$IP_SITE" "${PORT:-8080}"
    true
  } > /data/caddy/Caddyfile
  # keeps the certificate in /data/caddy; restarted if it ever stops
  ( while true; do XDG_DATA_HOME=/data/caddy XDG_CONFIG_HOME=/data/caddy caddy run --config /data/caddy/Caddyfile --adapter caddyfile; echo "[https] caddy stopped, starting again in 5s"; sleep 5; done ) &
fi
exec "$@"

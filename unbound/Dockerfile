FROM mvance/unbound:1.22.0

COPY unbound/unbound.render.conf /opt/unbound/etc/unbound/unbound.conf

EXPOSE 53/udp 53/tcp

HEALTHCHECK --interval=15s --timeout=5s --start-period=5s --retries=3 \
  CMD drill @127.0.0.1 localhost || exit 1

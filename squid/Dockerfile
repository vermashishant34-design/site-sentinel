FROM ubuntu/squid:5.2-22.04_beta

COPY squid/squid.render.conf /etc/squid/squid.conf

EXPOSE 3128

HEALTHCHECK --interval=15s --timeout=5s --start-period=10s --retries=3 \
  CMD squid -k check || exit 1

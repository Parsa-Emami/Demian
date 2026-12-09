# syntax=docker/dockerfile:1
# Canonical container candidate: Alpine PHP 8.4 / Apache.
# CI evidence is not production approval; approve immutable base digests before rollout.
FROM alpine:3.23 AS php-base
RUN apk upgrade --no-cache && apk add --no-cache \
    ca-certificates apache2 php84 php84-apache2 php84-ctype php84-curl \
    php84-dom php84-fileinfo php84-iconv php84-mbstring \
    php84-openssl php84-session php84-tokenizer php84-pdo php84-pdo_mysql \
    php84-mysqlnd php84-gd php84-intl php84-zip php84-opcache php84-phar \
    php84-xml php84-simplexml php84-xmlwriter php84-sodium php84-bcmath \
    php84-pcntl php84-posix php84-sockets && \
    if ! command -v php >/dev/null; then ln -s /usr/bin/php84 /usr/local/bin/php; fi && \
    php -r 'if (PHP_VERSION_ID < 80400 || PHP_VERSION_ID >= 80500) exit(1); foreach (["pdo_mysql","zip","intl","gd","Zend OPcache","openssl","sodium","filter"] as $e) if (!extension_loaded($e)) exit(2);'

FROM composer:2 AS composer-cli
FROM php-base AS build
RUN apk add --no-cache bash tar coreutils gzip unzip
COPY --from=composer-cli /usr/bin/composer /usr/local/bin/composer
WORKDIR /build
COPY . .
ARG SOURCE_COMMIT
RUN set -eux; \
    test "$(printf %s "$SOURCE_COMMIT" | grep -Ec '^[0-9a-f]{40}$')" = 1; \
    COMPOSER_ALLOW_SUPERUSER=1 composer install --no-dev --no-interaction --prefer-dist --optimize-autoloader --no-scripts --no-plugins; \
    composer check-platform-reqs --no-dev; \
    mkdir -p /release /package; \
    bash ops/cpanel/package_release.sh /package "$SOURCE_COMMIT"; \
    tar -xzf /package/demian-cpanel.tar.gz -C /release; \
    printf '%s\n' "$SOURCE_COMMIT" > /release/.mobile11-release; \
    mkdir -p /release/storage/framework/cache/data /release/storage/framework/sessions /release/storage/framework/views /release/storage/logs /release/bootstrap/cache

FROM php-base AS runtime
ARG SOURCE_COMMIT
LABEL org.opencontainers.image.title="Demian backend candidate" org.opencontainers.image.revision="$SOURCE_COMMIT"
RUN addgroup -g 10001 demian && adduser -D -H -u 10001 -G demian -s /sbin/nologin demian && \
    printf 'expose_php=Off\nlog_errors=On\ndisplay_errors=Off\nerror_log=/dev/stderr\n' > /etc/php84/conf.d/99-demian.ini
COPY ops/containers/apache-alpine.conf /etc/apache2/demian.conf
COPY ops/containers/apache.conf /etc/apache2/demian-vhost.conf
COPY --from=build /release /var/www/html
COPY --chmod=0555 ops/containers/entrypoint.sh /usr/local/bin/demian-entrypoint
RUN chown -R 10001:10001 /var/www/html/storage /var/www/html/bootstrap/cache && \
    httpd -t -f /etc/apache2/demian.conf && ! command -v gcc && ! command -v make
WORKDIR /var/www/html
USER 10001:10001
EXPOSE 8080
HEALTHCHECK --interval=15s --timeout=5s --start-period=20s --retries=3 CMD php -r 'exit(@file_get_contents("http://127.0.0.1:8080/up", false, stream_context_create(["http"=>["timeout"=>3]])) === false ? 1 : 0);'
ENTRYPOINT ["/usr/local/bin/demian-entrypoint"]
CMD ["httpd","-f","/etc/apache2/demian.conf","-DFOREGROUND"]

# syntax=docker/dockerfile:1
# Candidate runtime; base image tags must be replaced with approved digests for production.
# Keep the PHP ABI identical across stages; compile once and remove build-only tools.
FROM php:8.4-apache-trixie AS php-base
RUN set -eux; \
    apt-get update; \
    apt-get upgrade -y; \
    rm -rf /var/lib/apt/lists/*

FROM php-base AS php-extensions
RUN set -eux; \
    apt-get update; \
    apt-get install -y --no-install-recommends libzip-dev libicu-dev libpng-dev libjpeg62-turbo-dev libfreetype6-dev; \
    docker-php-ext-configure gd --with-freetype --with-jpeg; \
    docker-php-ext-install -j2 pdo_mysql zip intl gd opcache; \
    mkdir -p /extension-runtime; \
    extension_dir="$(php-config --extension-dir)"; \
    find "$extension_dir" -type f -name '*.so' -exec ldd '{}' ';' > /extension-runtime/ldd.txt; \
    ! grep -q 'not found' /extension-runtime/ldd.txt; \
    awk '/=> \/(usr\/)?lib\// {print $3}' /extension-runtime/ldd.txt | sort -u > /extension-runtime/libraries.txt; \
    while IFS= read -r lib; do \
        dpkg-query -S "$lib" || dpkg-query -S "$(readlink -f "$lib")" || exit 1; \
    done < /extension-runtime/libraries.txt > /extension-runtime/owners.txt; \
    cut -d: -f1 /extension-runtime/owners.txt | sort -u > /extension-runtime/packages.txt; \
    test -s /extension-runtime/packages.txt; \
    rm -rf /var/lib/apt/lists/*

FROM php-base AS php-runtime
COPY --from=php-extensions /usr/local/lib/php/extensions/ /usr/local/lib/php/extensions/
COPY --from=php-extensions /usr/local/etc/php/conf.d/ /usr/local/etc/php/conf.d/
COPY --from=php-extensions /extension-runtime/packages.txt /tmp/extension-runtime-packages.txt
RUN set -eux; \
    apt-get update; \
    xargs -r apt-get install -y --no-install-recommends < /tmp/extension-runtime-packages.txt; \
    apt-get purge -y --auto-remove autoconf dpkg-dev file g++ gcc libc6-dev make pkgconf re2c; \
    rm -f /tmp/extension-runtime-packages.txt; \
    rm -rf /var/lib/apt/lists/*; \
    php -r 'foreach (["pdo_mysql","zip","intl","gd","Zend OPcache"] as $e) { if (!extension_loaded($e)) { fwrite(STDERR,"Missing extension: ".$e.PHP_EOL); exit(1); } }'; \
    ! command -v gcc; \
    ! command -v make

FROM composer:2 AS composer-cli
FROM php-runtime AS build
COPY --from=composer-cli /usr/bin/composer /usr/local/bin/composer
WORKDIR /build
COPY . .
ARG SOURCE_COMMIT
RUN set -eux; \
    test "$(printf %s "$SOURCE_COMMIT" | grep -Ec '^[0-9a-f]{40}$')" = 1; \
    COMPOSER_ALLOW_SUPERUSER=1 composer install --no-dev --no-interaction --prefer-dist --optimize-autoloader --no-scripts --no-plugins; \
    mkdir -p /release /package; \
    bash ops/cpanel/package_release.sh /package "$SOURCE_COMMIT"; \
    tar -xzf /package/demian-cpanel.tar.gz -C /release; \
    printf '%s\n' "$SOURCE_COMMIT" > /release/.mobile11-release; \
    mkdir -p /release/storage/framework/cache/data /release/storage/framework/sessions /release/storage/framework/views /release/storage/logs /release/bootstrap/cache

FROM php-runtime AS runtime
ARG SOURCE_COMMIT
LABEL org.opencontainers.image.title="Demian backend candidate" org.opencontainers.image.revision="$SOURCE_COMMIT"
RUN set -eux; \
    groupadd -g 10001 demian; useradd -u 10001 -g 10001 -M -s /usr/sbin/nologin demian; \
    a2enmod rewrite headers; \
    printf 'Listen 8080\n' > /etc/apache2/ports.conf; \
    sed -i 's|www-data|demian|g; s|/var/run/apache2|/tmp/apache2-run|g; s|/var/lock/apache2|/tmp/apache2-lock|g' /etc/apache2/envvars; \
    printf 'expose_php=Off\nlog_errors=On\ndisplay_errors=Off\nerror_log=/dev/stderr\n' > /usr/local/etc/php/conf.d/demian-runtime.ini
COPY ops/containers/apache.conf /etc/apache2/sites-available/000-default.conf
COPY --from=build /release /var/www/html
COPY --chmod=0555 ops/containers/entrypoint.sh /usr/local/bin/demian-entrypoint
RUN chown -R 10001:10001 /var/www/html/storage /var/www/html/bootstrap/cache
WORKDIR /var/www/html
USER 10001:10001
EXPOSE 8080
HEALTHCHECK --interval=15s --timeout=5s --start-period=20s --retries=3 CMD php -r 'exit(@file_get_contents("http://127.0.0.1:8080/up", false, stream_context_create(["http"=>["timeout"=>3]])) === false ? 1 : 0);'
ENTRYPOINT ["/usr/local/bin/demian-entrypoint"]
CMD ["apache2-foreground"]

# Stackapella's one image: Laravel (/server) and the PWA's files (/web), served from one origin
# (docs/architecture.md, "The system"). Built from the repository's root, because the PWA lives
# beside the server: App Platform's PHP buildpack only sees its source_dir, which would leave
# /web out. The web, scheduler, long worker and migrate components all run this image.

# Both base images are pinned by digest (their tags in the comments), so a build never changes
# under us; the weekly .github/workflows/outdated.yml says when a newer one is out, and the pin is
# bumped by hand. Without a buildpack, PHP and OS patches arrive only with those bumps.
# composer:2
FROM composer@sha256:b6dcd72ca98fa19d0e5b8476de179859704891fad06dd9e0b96833d4c430a5fc AS composer

# php:8.4-fpm-bookworm, PHP 8.4.28 (2026-11-19: the November security release, CVE-2026-115560 and the rest)
FROM php@sha256:e4b1eec29a5be22428aa93fb43da75a0e39006e403da0c3e93631dde92f067df

COPY --from=composer /usr/bin/composer /usr/bin/composer
COPY Aptfile /tmp/Aptfile

RUN apt-get update \
    && grep -v '^\s*#' /tmp/Aptfile | xargs apt-get install -y --no-install-recommends nginx unzip libicu-dev libzip-dev libpng-dev libjpeg62-turbo-dev libfreetype6-dev \
    && docker-php-ext-configure gd --with-freetype --with-jpeg \
    && docker-php-ext-install -j"$(nproc)" pdo_mysql intl gd bcmath pcntl zip opcache \
    && rm -rf /var/lib/apt/lists/* /tmp/Aptfile

COPY .do/php.ini /usr/local/etc/php/conf.d/stackapella.ini
COPY .do/php-fpm.conf /usr/local/etc/php-fpm.d/zz-stackapella.conf
COPY .do/nginx.conf /etc/nginx/nginx.conf
COPY .do/start-web.sh /usr/local/bin/start-web

WORKDIR /app/server

COPY server/composer.json server/composer.lock ./
RUN composer install --no-dev --no-interaction --no-progress --no-scripts --prefer-dist --no-autoloader

COPY server/ /app/server/
COPY web/ /app/web/
# The courses and songs, from their own repo at the commit content.lock pins, checked against its
# sha256 (docs/repos-plan.md); while it pins none they're in the tree above and this does nothing.
COPY .do/content.lock /app/.do/content.lock
RUN sh /app/server/tool/content.sh fetch /app
# The template format's schema: every official template is checked against it as it's loaded.
COPY contract/schemas/ /app/contract/schemas/

# Our scripts, served without their comments: a quarter less to download (docs/performance.md, "Scripts served without their
# comments"). Only this copy changes, before anything below hashes or compresses it. A file it isn't sure of is served as it
# is, named in this log, and nothing here ever fails the build. SCRIPT_COMMENTS=keep serves every file as written:
# `docker build --build-arg SCRIPT_COMMENTS=keep`, or on App Platform a build-time variable of that name.
ARG SCRIPT_COMMENTS=remove
RUN if [ "$SCRIPT_COMMENTS" = keep ]; then echo "Scripts served with their comments (SCRIPT_COMMENTS=keep)"; else \
    php -d memory_limit=1G -r 'foreach (["ScriptComments", "ScriptReadings", "CommentFree"] as $class) { require "app/Support/Http/$class.php"; } echo implode("\n", App\Support\Http\CommentFree::make("/app/web"))."\n";' \
    || echo "The step that removes scripts' comments stopped: the rest are served as written"; fi

# The courses, songs and words, served without their indentation: a fifth less of a course to download. The same terms: only
# this copy changes, a file that wouldn't read exactly the same stays as it is, and nothing here ever fails the build.
RUN php -d memory_limit=1G -r 'require "app/Support/Http/CompactJson.php"; echo implode("\n", App\Support\Http\CompactJson::make("/app/web"))."\n";' \
    || echo "The step that removes the data files' indentation stopped: the rest are served as written"

# A local build's leftovers (Dockerfile.dockerignore keeps them out; this is the backstop), and
# when this image was built, for the admin's version badge (/up's builtAt).
RUN rm -rf .env bootstrap/cache/*.php tests storage/logs/* \
    && composer dump-autoload --optimize --no-dev \
    && rm -rf /app/web/spike_audio /app/web/tests /app/web/tool /app/web/bin \
    && mkdir -p storage/app storage/framework/cache storage/framework/sessions storage/framework/views storage/logs bootstrap/cache \
    && chown -R www-data:www-data storage bootstrap/cache \
    && chmod +x /usr/local/bin/start-web \
    && php -r 'require "vendor/autoload.php"; echo App\Support\Http\StaticVersions::nginxMap("/app/web");' > /etc/nginx/static-versions.conf \
    && date -u +%Y-%m-%dT%H:%M:%SZ > /app/server/BUILT_AT

# Every text file of the PWA compressed once, for nginx's gzip_static. Last of all: a file changed after this would be sent
# as it was, so nothing below writes to /app/web, and the build fails if any .gz isn't its file's own bytes.
RUN php -r 'require "vendor/autoload.php"; echo App\Support\Http\Precompressed::make("/app/web")." files compressed\n"; if ($stale = App\Support\Http\Precompressed::stale("/app/web")) { fwrite(STDERR, "Not their files: ".implode(" ", $stale)."\n"); exit(1); }'

ENV WEB_PATH=/app/web

EXPOSE 8080

CMD ["start-web"]

#!/bin/sh
# The web component: cache the config and routes in this container, then php-fpm behind nginx.
set -e
cd /app/server
php artisan optimize
# What the first public page would make, made before anyone comes. It may fail or take too long, never stop the start; what it
# keeps is php-fpm's (www-data's) to add to.
timeout 15 php artisan app:site:ready || echo "The public pages weren't made ready: the first one makes what it needs"
chown -R www-data:www-data storage/framework/cache || true
php-fpm -D
exec nginx -g 'daemon off;'

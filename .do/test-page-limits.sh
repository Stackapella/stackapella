#!/bin/sh
# Tries .do/nginx.conf's limit on one visitor's pages and php-fpm.conf's groups of workers, in a throwaway container with a
# stand-in for Laravel. Never against the live site. IMAGE is any image with nginx and php-fpm in it, best our own (.do/Dockerfile).
#   sh .do/test-page-limits.sh IMAGE
set -eu
here=$(cd "$(dirname "$0")" && pwd)
exec docker run --rm --network none --entrypoint sh \
    -v "$here/nginx.conf:/etc/nginx/nginx.conf:ro" -v "$here/php-fpm.conf:/tmp/pools.conf:ro" \
    -v "$here/../server/public/slow-down.html:/tmp/slow-down.html:ro" "$1" -c '
set -eu
mkdir -p /app/server/public /app/web
cp /tmp/slow-down.html /app/server/public/
printf "%s" "<?php header(\"X-Pool: \".\$_SERVER[\"SERVER_PORT\"]); if (str_contains(\$_SERVER[\"REQUEST_URI\"], \"slow\")) sleep(3); if (str_contains(\$_SERVER[\"REQUEST_URI\"], \"own429\")) { http_response_code(429); echo \"own page\"; exit; } echo \"ok\";" > /app/server/public/index.php
printf "map \$uri \$static_cache { default \"no-cache\"; }\nmap \$uri \$static_edge { default \"no-store\"; }\n" > /etc/nginx/static-versions.conf
rm -f /usr/local/etc/php-fpm.d/*
{ printf "[www]\nuser = www-data\ngroup = www-data\nlisten = 127.0.0.1:9000\n"; cat /tmp/pools.conf; } > /usr/local/etc/php-fpm.d/all.conf
nginx -t 2>&1 | tail -1
php-fpm -D 2>/dev/null; nginx
failed=0
check() { if [ "$2" = "$3" ]; then echo "ok    $1: $2"; else echo "WRONG $1: $2, not $3"; failed=1; fi; }
# How many of N requests are let through: count N PATH EDGE VISITOR [HOST]
count() { i=0; while [ $i -lt "$1" ]; do echo "url = \"http://127.0.0.1:8080$2$i\""; echo "output = /dev/null"; i=$((i+1)); done > /tmp/urls
  curl -s -K /tmp/urls -w "%{http_code}\n" -H "Host: ${5:-stackapella.com}" -H "do-connecting-ip: $3" -H "cf-connecting-ip: $4" | grep -c "^200" || true; }
near() { if [ "$2" -ge "$3" ] && [ "$2" -le "$4" ]; then echo "ok    $1: $2"; else echo "WRONG $1: $2, not $3 to $4"; failed=1; fi; }
near "one visitor asks for 300 pages at once" "$(count 300 /songs/a 172.70.1.2 198.51.100.7)" 121 135
near "another visitor, meanwhile" "$(count 30 /songs/a 172.70.1.2 198.51.100.8)" 30 30
near "the first one, the app and the API" "$(count 200 /api/x 172.70.1.2 198.51.100.7 app.stackapella.com)" 200 200
near "an address that skipped Cloudflare and makes up a new visitor" "$(count 150 /songs/b 203.0.113.9 198.51.100.20; )" 121 130
near "the same one with another made-up visitor" "$(count 50 /songs/b 203.0.113.9 198.51.100.21)" 0 8
near "an IPv6 network" "$(count 200 /songs/c 172.70.1.2 2001:db8:1:2:aaaa::1)" 121 130
near "another address in it" "$(count 50 /songs/c 172.70.1.2 2001:db8:1:2:bbbb::2)" 0 8
count 20 /songs/d 203.0.113.9 "" > /dev/null
curl -s -D /tmp/h -o /tmp/b -H "Host: stackapella.com" -H "do-connecting-ip: 203.0.113.9" http://127.0.0.1:8080/songs/z
check "the page a visitor over it gets" "$(head -1 /tmp/h | cut -d" " -f2) $(grep -ci "^retry-after: 60" /tmp/h) $(grep -c "One moment</h1>" /tmp/b)" "429 1 1"
check "Laravel keeps its own 429" "$(curl -s -H "Host: app.stackapella.com" http://127.0.0.1:8080/api/own429)" "own page"
check "the wait page by its own address" "$(curl -s -o /dev/null -w "%{http_code}" -H "Host: stackapella.com" http://127.0.0.1:8080/slow-down.html)" "404"
# Twenty slow pages from twenty addresses fill the pages group; the app still answers at once.
i=0; while [ $i -lt 20 ]; do curl -s -o /dev/null -H "Host: stackapella.com" -H "do-connecting-ip: 172.70.1.2" -H "cf-connecting-ip: 192.0.2.$i" "http://127.0.0.1:8080/songs/slow$i" & i=$((i+1)); done
sleep 1
near "milliseconds the app takes while the pages are full" "$(curl -s -o /dev/null -w "%{time_total}" -H "Host: app.stackapella.com" http://127.0.0.1:8080/api/x | awk "{print int(\$1*1000)}")" 0 500
check "the health check meanwhile" "$(curl -s -m 2 -H "Host: app.stackapella.com" http://127.0.0.1:8080/up)" "ok"
exit $failed'

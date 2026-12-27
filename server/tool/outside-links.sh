#!/bin/sh
# Lists every symlink in a commit that points outside the repository, and fails if there is one: on another machine it points
# at nothing, or at the wrong thing, and it shows a path of the machine it was made on (a checkout's own server/public/media,
# 2026-12-27). An absolute one always does, wherever it leads. leak-check.sh runs it.
#
#   sh server/tool/outside-links.sh [commit]     # in the repository; HEAD by default
set -eu
commit=${1:-HEAD}
list=$(mktemp)
trap 'rm -f "$list"' EXIT
git -c core.quotePath=false ls-tree -r --full-tree "$commit" | grep '^120000 ' > "$list" || true
found=0

while read -r _ _ rest; do
    blob=$(printf '%s' "$rest" | cut -f1)
    path=$(printf '%s' "$rest" | cut -f2-)
    target=$(git cat-file blob "$blob")
    # From the link's own folder, a step at a time: a target that ever climbs over the top is outside.
    if ! printf '%s\n%s\n' "$path" "$target" | awk '
        NR == 1 { deep = split($0, folders, "/") - 1; next }
        /^\// { exit 1 }
        { n = split($0, steps, "/"); for (i = 1; i <= n; i++) { if (steps[i] == "..") deep--; else if (steps[i] != "" && steps[i] != ".") deep++; if (deep < 0) exit 1 } }'; then
        echo "$path -> $target"
        found=1
    fi
done < "$list"

exit "$found"

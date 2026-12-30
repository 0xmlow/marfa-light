#!/bin/sh
# Publishes proposal-site/: main to GitHub, the folder to gh-pages (the onchain image URLs), then Cloudflare.
#   npm run publish:site                   always
#   npm run publish:site -- --if-needed    only when the last complete publish is not what main holds now
#
# gh-pages gets a commit whose tree is exactly main:proposal-site. This replaced
# "git push -f origin $(git subtree split ...):refs/heads/gh-pages" on Dec 30 2026: on a full disk the split
# printed nothing, and pushing ":refs/heads/gh-pages" DELETES the branch and every onchain picture with it.
# Every step below stops the script when it fails, and nothing is pushed without a real commit id.
set -eu
cd "$(dirname "$0")/.."
REF=refs/heads/gh-pages
MARK="$(git rev-parse --git-dir)/published-site"

tree=$(git rev-parse --verify main:proposal-site)
git cat-file -e "$tree:index.html"
heads=$(git ls-remote origin "$REF")
live=$(printf '%s' "$heads" | cut -f1)

if [ "${1:-}" = --if-needed ] && [ -n "$live" ] && [ "$(cat "$MARK" 2>/dev/null)" = "$tree $live" ]; then
  echo "site: already published"; exit 0
fi

git push origin main

if [ -n "$live" ]; then git fetch -q origin "$REF"; parent=$live
else parent=$(git rev-parse -q --verify refs/remotes/origin/gh-pages || true); fi
if [ -n "$live" ] && [ "$(git rev-parse --verify "$live^{tree}")" = "$tree" ]; then
  commit=$live
else
  commit=$(git commit-tree "$tree" ${parent:+-p "$parent"} -m "Site: $(git rev-parse --short main)")
fi
[ "$(git rev-parse --verify "$commit^{tree}")" = "$tree" ] || { echo "publish: no valid commit, gh-pages left alone" >&2; exit 1; }
git push origin "$commit:$REF"

npm run deploy:cf
printf '%s\n' "$tree $commit" > "$MARK"

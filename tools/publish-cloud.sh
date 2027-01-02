#!/bin/bash
# The cloud job's publisher. Same safety rule as publish-site.sh: gh-pages is only ever moved to a real
# commit whose tree is exactly main:proposal-site, never deleted and never forced.
set -euo pipefail
cd "$(dirname "$0")/.."
REF=refs/heads/gh-pages
git push origin HEAD:refs/heads/main
tree=$(git rev-parse --verify HEAD:proposal-site)
git cat-file -e "$tree:index.html"; git cat-file -e "$tree:tokens/1/0.gif"
live=$(git ls-remote origin "$REF" | cut -f1)
[ -n "$live" ] || { echo "gh-pages is missing, stopping" >&2; exit 1; }
git fetch -q --depth=1 origin "$REF"
if [ "$(git rev-parse --verify "$live^{tree}")" = "$tree" ]; then commit=$live
else
  commit=$(git commit-tree "$tree" -p "$live" -m "Site: $(git rev-parse --short HEAD)")
  [ "$(git rev-parse --verify "$commit^{tree}")" = "$tree" ] || exit 1
  git push origin "$commit:$REF"
  # a push made with the workflow's own token does not start a Pages build by itself
  gh api -X POST "repos/$GITHUB_REPOSITORY/pages/builds" --jq .status
fi
if [ "$(git ls-remote origin refs/published/cloudflare | cut -f1)" != "$commit" ]; then
  # this log is public and wrangler prints the account's name, email and id when it fails: show only the error code
  out=$(mktemp)
  if npm run -s deploy:cf > "$out" 2>&1; then echo "Cloudflare: published"
  else echo "::error::Cloudflare refused the publish ($(grep -oE 'code: [0-9]+' "$out" | sort -u | tr '\n' ' '))"; rm -f "$out"; exit 1; fi
  rm -f "$out"
  git push -f origin "$commit:refs/published/cloudflare"
fi

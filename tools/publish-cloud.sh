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
  npm run -s deploy:cf
  git push -f origin "$commit:refs/published/cloudflare"
fi

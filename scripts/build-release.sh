#!/usr/bin/env bash
set -euo pipefail

repo="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
package="${1:-}"
release="${2:-}"
out_dir="${3:-}"

if [[ -z "$package" || -z "$release" ]]; then
  printf 'usage: %s <master|nova> <release-id> [out-dir]\n' "$0" >&2
  exit 2
fi

case "$package" in
  master|nova) ;;
  *)
    printf 'unsupported package: %s (expected master or nova)\n' "$package" >&2
    exit 2
    ;;
esac

if [[ ! "$release" =~ ^[A-Za-z0-9._-]+$ ]]; then
  printf 'invalid release id: %s\n' "$release" >&2
  exit 2
fi

if [[ -z "$out_dir" ]]; then
  out_dir="/tmp/sse-market-build/${package}-${release}"
fi

repo_real="$(cd "$repo" && pwd -P)"
out_parent="$(dirname "$out_dir")"
mkdir -p "$out_parent"
out_real="$(cd "$out_parent" && pwd -P)/$(basename "$out_dir")"

case "$out_real" in
  "$repo_real"|"$repo_real/dist"|"$repo_real/dist/"*)
    printf 'refusing to write build output into the repository or its dist: %s\n' "$out_real" >&2
    exit 2
    ;;
esac

printf 'building %s/%s -> %s\n' "$package" "$release" "$out_real"

cd "$repo"
pnpm type-check
VITE_BASE="/new/releases/${package}/${release}/" \
VITE_ROUTER_BASE="/new/" \
VITE_RELEASE_OUT_DIR="$out_real" \
pnpm exec vite build --outDir "$out_real" --emptyOutDir

node - "$out_real" "$package" "$release" "$repo" <<'NODE'
const fs = require('node:fs')
const path = require('node:path')
const { execFileSync } = require('node:child_process')
const [outDir, pkg, release, repo] = process.argv.slice(2)
let commit = ''
try {
  commit = execFileSync('git', ['-C', repo, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim()
}
catch {}
fs.writeFileSync(path.join(outDir, 'release.json'), `${JSON.stringify({
  package: pkg,
  release,
  commit,
  builtAt: new Date().toISOString(),
}, null, 2)}\n`)
NODE

printf 'release ready: %s\n' "$out_real"

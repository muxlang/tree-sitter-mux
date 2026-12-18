#!/usr/bin/env bash
set -euo pipefail

input=$(mktemp)
output=$(mktemp)
trap 'rm -f "$input" "$output"' EXIT

for count in 10000 20000 50000; do
  python3 - "$count" > "$input" <<'PY'
import sys
sys.stdout.write('a<' * int(sys.argv[1]))
PY

  set +e
  (
    ulimit -v 1048576
    # The npm CLI starts through Node before it launches the native parser.
    NODE_OPTIONS='--jitless --max-old-space-size=128' timeout 10 tree-sitter parse "$input" > "$output" 2>&1
  )
  result=$?
  set -e

  if [[ $result -ne 0 && $result -ne 1 ]] || ! grep -Fq '(ERROR' "$output"; then
    cat "$output" >&2
    printf 'Malformed comparison stress failed (%s prefixes, status %s)\n' "$count" "$result" >&2
    exit 1
  fi
  printf 'Malformed comparison stress passed (%s prefixes)\n' "$count"
done

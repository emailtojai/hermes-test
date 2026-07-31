#!/usr/bin/env bash
#
# PostToolUse hook on Edit|Write.
#
# Lints and typechecks the file that just changed and feeds problems straight
# back to the model. Catching a type error one turn after it was introduced is
# far cheaper than catching it in CI twenty minutes later, and it stops the agent
# building three more layers on a broken foundation.
#
# Contract: exit 0 always (this hook advises, it does not block). Output on
# stderr with exit 2 would block; we deliberately do not, because a transient
# lint failure should not kill an otherwise good run.
#
set -uo pipefail

INPUT="$(cat)"
command -v jq >/dev/null 2>&1 || exit 0

FILE="$(printf '%s' "$INPUT" | jq -r '.tool_input.file_path // .input.file_path // empty')"
[[ -z "$FILE" || ! -f "$FILE" ]] && exit 0

case "$FILE" in
  *.ts|*.tsx|*.js|*.jsx) ;;
  *) exit 0 ;;
esac

OUT=""

if [[ -x node_modules/.bin/eslint ]]; then
  if ! LINT="$(node_modules/.bin/eslint --format unix "$FILE" 2>&1)"; then
    OUT+="eslint:\n${LINT}\n"
  fi
fi

if [[ -x node_modules/.bin/tsc ]]; then
  # Project-wide typecheck; filter to this file so the model is not handed
  # pre-existing errors it did not cause.
  if TSC="$(node_modules/.bin/tsc --noEmit 2>&1 | grep -F "$(basename "$FILE")" || true)"; then
    [[ -n "$TSC" ]] && OUT+="tsc:\n${TSC}\n"
  fi
fi

if [[ -n "$OUT" ]]; then
  printf 'Issues introduced in %s -- fix before continuing:\n\n%b' "$FILE" "$OUT" >&2
fi

exit 0

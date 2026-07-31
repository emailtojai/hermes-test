#!/usr/bin/env bash
#
# PreToolUse hook on Edit|Write.
#
# Blocks edits to paths that must not change under automation, and blocks the
# specific edit patterns that mean "make the test stop failing" rather than
# "make the code correct".
#
# Contract: exit 0 to allow, exit 2 with a message on stderr to block.
#
set -uo pipefail

INPUT="$(cat)"

if command -v jq >/dev/null 2>&1; then
  FILE="$(printf '%s' "$INPUT" | jq -r '.tool_input.file_path // .input.file_path // empty')"
  NEW="$(printf '%s'  "$INPUT" | jq -r '.tool_input.new_string // .tool_input.content // .input.new_string // empty')"
else
  exit 0   # cannot parse without jq; permission rules still apply
fi

[[ -z "$FILE" ]] && exit 0

block() {
  printf 'BLOCKED by guard-edit: %s\n\nFile: %s\n' "$1" "$FILE" >&2
  exit 2
}

# --- Protected paths ---------------------------------------------------------
case "$FILE" in
  */.github/workflows/*)
    block "workflows define the gates that verify your work. Agents cannot edit them" ;;
  */.claude/settings.json|*/.claude/hooks/*)
    block "agents cannot edit their own permission rules or hooks" ;;
  */.env|*/.env.*|*/secrets/*|*.pem|*.key)
    block "secret material" ;;
  */CLAUDE.md)
    block "repo conventions are human-owned. Propose a change in your summary instead" ;;
esac

# --- Test-weakening edits ----------------------------------------------------
if [[ "$FILE" == */tests/* || "$FILE" == *.test.* || "$FILE" == *.spec.* ]]; then
  case "$NEW" in
    *".skip("*|*"xit("*|*"xdescribe("*|*"test.skip"*|*"describe.skip"*)
      block "skipping a test instead of fixing the cause. If the test is genuinely wrong, say so and stop" ;;
    *".only("*)
      block ".only() would silently disable every other test in the file" ;;
    *"expect.anything()"*)
      block "expect.anything() asserts nothing. Assert the actual expected value" ;;
  esac
fi

exit 0

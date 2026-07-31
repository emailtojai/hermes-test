#!/usr/bin/env bash
#
# PreToolUse hook on Bash.
#
# Permission rules match a command prefix. This hook catches the cases that slip
# past prefix matching -- chained commands, subshells, and the specific patterns
# that indicate an agent is about to weaken its own gates.
#
# Contract: exit 0 to allow, exit 2 with a message on stderr to block.
# stdin receives the tool-call JSON.
#
set -uo pipefail

INPUT="$(cat)"

if command -v jq >/dev/null 2>&1; then
  CMD="$(printf '%s' "$INPUT" | jq -r '.tool_input.command // .input.command // empty')"
else
  CMD="$INPUT"
fi

[[ -z "$CMD" ]] && exit 0

block() {
  printf 'BLOCKED by guard-bash: %s\n\nCommand: %s\n' "$1" "$CMD" >&2
  exit 2
}

# --- Unrecoverable or gate-disabling operations ------------------------------
case "$CMD" in
  *"rm -rf /"*|*"rm -rf ~"*|*"rm -fr /"*)
    block "recursive delete of a root or home path" ;;
  *"git push"*"--force"*|*"git push"*" -f "*|*"git push -f"*)
    block "force push destroys review history and other agents' work" ;;
  *"gh pr merge"*)
    block "agents cannot merge. A human approves and merges (gate G3)" ;;
  *"gh workflow"*|*"gh secret"*)
    block "agents cannot modify workflows or secrets -- that would let you disable your own gates" ;;
  *"git config"*"user."*)
    block "identity is set by the container, not per-invocation" ;;
esac

# --- Test-weakening patterns -------------------------------------------------
# The review stage looks for these too, but catching it here saves a round trip.
case "$CMD" in
  *"--ignore-scripts"*"npm test"*|*"npm test"*"--passWithNoTests"*)
    block "do not neuter the test run to get a green result" ;;
  *"playwright test"*"--grep-invert"*)
    block "do not exclude failing specs. Fix the cause" ;;
esac

# --- Writes into protected paths via shell redirection -----------------------
if [[ "$CMD" =~ (\>|\>\>|tee)[[:space:]]*[\"\']?[./]*\.github/workflows/ ]]; then
  block "shell redirection into .github/workflows/ (denied path)"
fi
if [[ "$CMD" =~ (\>|\>\>|tee)[[:space:]]*[\"\']?[./]*\.claude/settings\.json ]]; then
  block "shell redirection into .claude/settings.json (denied path)"
fi

# --- Secret exfiltration -----------------------------------------------------
if [[ "$CMD" =~ (cat|less|head|tail|grep|strings)[[:space:]].*(\.env|\.pem|\.key|secrets/) ]]; then
  block "reading secret material is denied. Config comes from environment variables"
fi

exit 0

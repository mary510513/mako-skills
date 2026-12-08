#!/usr/bin/env bash
# Run one non-interactive Codex check against a git repo and print its JSON result.
# Usage: codex-check.sh <auto|read-only> <repo_dir> <schema_file> <prompt_file>
#   auto      : codex exec --approve-for-me. Codex's approval requests go to its automatic
#               reviewer (guardian), the same way the Codex desktop app runs commands, so
#               Codex can run git, tests and builds itself. Use for every check by default.
#   read-only : read-only sandbox, approval never. On Windows this usually cannot run any
#               command, so the prompt must carry all evidence.
# The prompt file must live outside the repo (use mktemp).
# Exit codes: 0 ok (JSON on stdout) | 2 bad args / not a git repo
#             3 Codex unavailable, failed, or gave no output | 4 Codex changed the worktree
#
# Exit 4 compares a fingerprint taken before and after the run: HEAD, the staged diff,
# `git status`, and the content hash of every modified or untracked file. Comparing
# `git status` alone misses Codex rewriting a file that was already modified, which is
# exactly the state Gate B reviews.
set -u
if [ $# -ne 4 ]; then echo "usage: $0 <auto|read-only> <repo> <schema> <prompt_file>"; exit 2; fi
mode=$1 repo=$2 schema=$3 prompt=$4
case "$mode" in
  auto) policy=(--approve-for-me) ;;
  read-only) policy=(-s read-only) ;;
  *) echo "BAD_MODE: $mode"; exit 2 ;;
esac
git -C "$repo" rev-parse --git-dir >/dev/null 2>&1 || { echo "NOT_A_GIT_REPO: $repo"; exit 2; }
command -v codex >/dev/null 2>&1 || { echo "CODEX_UNAVAILABLE: codex is not on PATH"; exit 3; }

# Writes the worktree fingerprint to $1, one line per item.
fingerprint() {
  {
    echo "HEAD $(git -C "$repo" rev-parse HEAD 2>/dev/null)"
    echo "STAGED $(git -C "$repo" diff --cached --binary --no-ext-diff | git hash-object --stdin)"
    git -C "$repo" -c core.quotepath=off status --porcelain=v1 -uall | sed 's/^/STATUS /'
    git -C "$repo" ls-files -z -m -o --exclude-standard | while IFS= read -r -d '' f; do
      if [ -f "$repo/$f" ]; then
        echo "FILE $(git -C "$repo" hash-object -- "$f") $f"
      else
        echo "FILE missing $f"
      fi
    done | sort -u
  } > "$1"
}

tmp=$(mktemp -d)
out="$tmp/result.json"
fingerprint "$tmp/before.txt"
# --json streams what Codex is doing, one event per line. When CHECK_ACTIVITY is set (bg-run.mjs
# sets it), the stream goes there, so a watcher can tell a working Codex from a stuck one.
log="${CHECK_ACTIVITY:-$tmp/codex.log}"
# Reasoning effort is fixed here (CODEX_EFFORT overrides it), so a change in the Codex app's own
# settings does not change how much a review costs.
codex exec "${policy[@]}" -c model_reasoning_effort="${CODEX_EFFORT:-medium}" --ephemeral --json --color never -C "$repo" \
  --output-schema "$schema" -o "$out" - < "$prompt" >> "$log" 2>&1
rc=$?
fingerprint "$tmp/after.txt"

if ! cmp -s "$tmp/before.txt" "$tmp/after.txt"; then
  echo "WORKTREE_CHANGED_BY_CODEX (log: $log)"
  echo "Lines starting with < are before the check, > after it:"
  diff "$tmp/before.txt" "$tmp/after.txt"
  exit 4
fi
if [ $rc -ne 0 ] || [ ! -s "$out" ]; then
  echo "CODEX_FAILED rc=$rc (log: $log)"
  tail -20 "$log"
  exit 3
fi
cat "$out"

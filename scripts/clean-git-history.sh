#!/usr/bin/env bash
# scripts/clean-git-history.sh — shrink the repository by removing large blobs that exist ONLY in
# history (deleted sermons/hymn audio, old videos, a 39 MB .pptx, superseded image versions…).
#
# Safety model
#   * Never touches your working clone: it works on a fresh --mirror clone in a temp directory.
#   * Makes a full backup first (git bundle of every ref) and verifies it.
#   * Only strips blobs that are NOT present in the tip of the branch you keep (default: main).
#     Anything the live site uses today survives byte-for-byte.
#   * Default is a DRY RUN (report only). --apply rewrites the mirror. --push is a separate,
#     explicit step and refuses to run while pull requests are open.
#
# Requirements: git >= 2.36, git-filter-repo (pip install git-filter-repo), optional gh CLI.
#
# Usage
#   scripts/clean-git-history.sh                       # dry run: what would be removed, how much
#   scripts/clean-git-history.sh --apply               # backup + rewrite in the temp mirror
#   scripts/clean-git-history.sh --apply --push        # ...and force-push the rewritten history
#   Options: --remote <url> (default: origin of this clone)  --keep <branch> (default: main)
#            --min-size <bytes> (default: 512000)            --workdir <dir> (default: ../abona-history-clean)
#
# AFTER --push (one time, everyone):
#   1. Every collaborator: re-clone (or `git fetch && git reset --hard origin/main`); never push an
#      old clone back, it would re-upload the removed blobs.
#   2. Vercel needs nothing (it builds from the new main).
#   3. GitHub keeps old objects reachable from closed PR refs (refs/pull/*) and caches; to purge
#      them completely open a GitHub Support request "remove cached views / run GC" for the repo.
#   4. Keep the backup bundle until you're sure: `git clone <bundle> restored` restores everything.
set -euo pipefail
export LC_ALL=C   # sort/join must agree on collation

APPLY=0; PUSH=0; KEEP=main; MIN_SIZE=512000
REMOTE="$(git config --get remote.origin.url 2>/dev/null || true)"
WORKDIR="$(cd "$(git rev-parse --show-toplevel)/.." && pwd)/abona-history-clean"

while [ $# -gt 0 ]; do
  case "$1" in
    --apply) APPLY=1 ;;
    --push) PUSH=1 ;;
    --keep) KEEP="$2"; shift ;;
    --remote) REMOTE="$2"; shift ;;
    --min-size) MIN_SIZE="$2"; shift ;;
    --workdir) WORKDIR="$2"; shift ;;
    -h|--help) sed -n '2,32p' "$0"; exit 0 ;;
    *) echo "unknown option: $1" >&2; exit 2 ;;
  esac
  shift
done

die() { echo "ERROR: $*" >&2; exit 1; }
[ -n "$REMOTE" ] || die "no remote; pass --remote <url>"
[ "$PUSH" = 1 ] && [ "$APPLY" = 0 ] && die "--push requires --apply"
if [ "$APPLY" = 1 ]; then
  git filter-repo --version >/dev/null 2>&1 || die "git-filter-repo not installed (pip install git-filter-repo)"
fi
[ -e "$WORKDIR" ] && die "$WORKDIR already exists; remove it or pass --workdir"

STAMP="$(date +%Y%m%d-%H%M%S)"
MIRROR="$WORKDIR/repo.git"
BACKUP="$WORKDIR/backup-$STAMP.bundle"
mkdir -p "$WORKDIR"

echo "==> Mirror-cloning $REMOTE"
git clone --quiet --mirror "$REMOTE" "$MIRROR"
cd "$MIRROR"
# GitHub's read-only PR refs cannot be pushed and would keep old blobs alive locally.
git for-each-ref --format='%(refname)' refs/pull | xargs -r -n 200 git update-ref -d 2>/dev/null || true
git rev-parse --verify --quiet "refs/heads/$KEEP" >/dev/null || die "branch $KEEP not found"

echo "==> Backup: $BACKUP"
git bundle create "$BACKUP" --all >/dev/null 2>&1
git bundle verify "$BACKUP" >/dev/null 2>&1 || die "backup bundle failed verification"

echo "==> Size before"
git count-objects -vH | grep -E 'size-pack|in-pack'

echo "==> Finding blobs >= $MIN_SIZE bytes that are not in the tip of $KEEP"
git ls-tree -r "refs/heads/$KEEP" | awk '{print $3}' | sort -u > "$WORKDIR/keep.txt"
git rev-list --objects --all \
  | git cat-file --batch-check='%(objecttype) %(objectname) %(objectsize) %(rest)' \
  | awk -v min="$MIN_SIZE" '$1 == "blob" && $3 >= min' \
  | sort -k2,2 > "$WORKDIR/big.txt"
join -v1 -1 2 -2 1 "$WORKDIR/big.txt" "$WORKDIR/keep.txt" > "$WORKDIR/strip.txt" || true
awk '{print $1}' "$WORKDIR/strip.txt" > "$WORKDIR/strip-ids.txt"

COUNT=$(wc -l < "$WORKDIR/strip-ids.txt" | tr -d ' ')
BYTES=$(awk '{s += $3} END {print s + 0}' "$WORKDIR/strip.txt")
echo "    $COUNT blobs, $((BYTES / 1048576)) MiB uncompressed. Largest:"
sort -k3,3nr "$WORKDIR/strip.txt" | head -20 | awk '{ printf "      %7.1f MiB  ", $3/1048576; $1=$2=$3=""; print substr($0,4) }'
echo "    Full list: $WORKDIR/strip.txt"

if [ "$APPLY" = 0 ]; then
  echo "==> Dry run only. Re-run with --apply to rewrite the mirror at $MIRROR."
  exit 0
fi

OLD_TREE=$(git rev-parse "refs/heads/$KEEP^{tree}")
echo "==> Rewriting history (git filter-repo --strip-blobs-with-ids)"
git filter-repo --force --strip-blobs-with-ids "$WORKDIR/strip-ids.txt"
git reflog expire --expire=now --all
git gc --prune=now --aggressive --quiet

echo "==> Verifying the kept branch is byte-identical"
# filter-repo rewrites commit ids, so compare trees: they must be unchanged for the tip of $KEEP.
NEW_TREE=$(git rev-parse "refs/heads/$KEEP^{tree}")
[ "$NEW_TREE" = "$OLD_TREE" ] || die "tree of $KEEP changed ($OLD_TREE -> $NEW_TREE); NOT pushing. Backup: $BACKUP"
echo "    $KEEP tree unchanged: $NEW_TREE"
git fsck --no-progress --connectivity-only >/dev/null || die "fsck failed; NOT pushing"

echo "==> Size after"
git count-objects -vH | grep -E 'size-pack|in-pack'

if [ "$PUSH" = 0 ]; then
  echo "==> Rewritten mirror ready at $MIRROR (not pushed). Inspect it, then re-run with --apply --push."
  exit 0
fi

if command -v gh >/dev/null 2>&1; then
  OPEN=$(gh pr list --repo "$REMOTE" --state open --json number --jq 'length' 2>/dev/null || echo "?")
  [ "$OPEN" = "0" ] || die "$OPEN open pull request(s); merge/close them first (their branches would diverge)"
fi
read -r -p "Force-push rewritten history of ALL branches and tags to $REMOTE? Type 'rewrite' to confirm: " ANSWER
[ "$ANSWER" = "rewrite" ] || die "aborted"
git remote set-url origin "$REMOTE" 2>/dev/null || git remote add origin "$REMOTE"
# Heads and tags only: --mirror would also try to delete GitHub's read-only refs/pull/*.
git push --force origin 'refs/heads/*:refs/heads/*' 'refs/tags/*:refs/tags/*'
echo "==> Done. Follow the 'AFTER --push' steps at the top of this script. Backup: $BACKUP"

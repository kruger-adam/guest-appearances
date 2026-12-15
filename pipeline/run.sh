#!/bin/zsh
# launchd calls this a few times a day; it does the work at most once per calendar day,
# so a closed laptop just shifts the run. Logs go to pipeline/logs/.
# Flags: --force (run even if today's run already succeeded); others pass through to run.py.
set -u
export PATH="/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin"
DIR="${0:A:h}"
cd "$DIR" || exit 1
mkdir -p logs state
LOG="$DIR/logs/run-$(date +%Y%m%d-%H%M%S).log"
exec > >(tee -a "$LOG") 2>&1
TODAY=$(date +%Y-%m-%d)

FORCE=0; ARGS=()
for a in "$@"; do
  if [[ "$a" == "--force" ]]; then FORCE=1; else ARGS+=("$a"); fi
done
if [[ -f "state/done-$TODAY" && $FORCE -eq 0 ]]; then echo "$(date) already ran today"; exit 0; fi

caffeinate -i -w $$ &
echo "$(date) starting"
if python3 -I "$DIR/run.py" "${ARGS[@]}"; then
  [[ " ${ARGS[*]} " == *" --dry-run "* ]] || touch "state/done-$TODAY"
  echo "$(date) done"
else
  echo "$(date) FAILED"
  osascript -e 'display notification "The daily run failed. See guest-appearances/pipeline/logs." with title "Guest appearances"' 2>/dev/null
  exit 1
fi
# Keep 60 days of logs.
find "$DIR/logs" -name 'run-*.log' -mtime +60 -delete 2>/dev/null
exit 0

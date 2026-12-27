#!/bin/bash
# The nightly backup (docs/setup.md, "Backups"): a whole copy of the world and the designs, sent to
# Backblaze B2, old ones removed. From LorSpeed. Cron, as the lorcraft user:
#   0 3 * * * /home/lorcraft/lorcraft/scripts/backup.sh >> /home/lorcraft/backups/backup.log 2>&1
set -e
export PATH=/usr/local/bin:/usr/bin:/bin
cd "$(dirname "$0")/.."

# Made by Node's own SQLite while the game runs; 7 days are kept here.
DIR=$(node --env-file-if-exists=.env tools/backup.ts "$HOME/backups" --keep-days 7)
rclone copy "$DIR" "b2:lorcraft-backups/$(basename "$DIR")"

# and 90 days there
rclone delete b2:lorcraft-backups/ --min-age 90d --b2-hard-delete

echo "$(date) backup OK: $DIR"

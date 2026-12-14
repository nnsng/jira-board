#!/usr/bin/env sh
set -eu

SILENT=0
if [ "${1:-}" = "--silent" ] || [ "${1:-}" = "-s" ]; then
  SILENT=1
fi

SCRIPT_DIR="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)"
ROOT_DIR="$(CDPATH= cd -- "$SCRIPT_DIR/.." && pwd)"
cd "$ROOT_DIR"

npm run tauri build

NSIS_DIR="$ROOT_DIR/src-tauri/target/release/bundle/nsis"
INSTALLER="$(ls -t "$NSIS_DIR"/*-setup.exe 2>/dev/null | head -n 1 || true)"

if [ -z "$INSTALLER" ]; then
  echo "Error: No NSIS installer (*-setup.exe) found in $NSIS_DIR" >&2
  exit 1
fi

echo "Launching $(basename "$INSTALLER")..."
if [ "$SILENT" -eq 1 ]; then
  MSYS_NO_PATHCONV=1 "$INSTALLER" /S
else
  "$INSTALLER"
fi

echo "Install complete!"

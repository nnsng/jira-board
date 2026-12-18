#!/usr/bin/env sh
set -eu

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"

if [ -f "$ROOT_DIR/.env" ]; then
  set -a
  . "$ROOT_DIR/.env"
  set +a
fi

TARGET="${TUNNEL_TARGET:-}"
PORT="${PROXY_PORT:-8888}"

print_usage() {
  cat <<'EOF'
Usage:
  npm run tunnel -- <target> [-p <port>]
  npm run tunnel -- -t <target> [-p <port>]
  ./scripts/tunnel.sh <target> [-p <port>]

Options:
  -t, --target  SSH target (e.g. <username>@<ip>)
  -p, --port    Proxy & tunnel port (default: 8888)
  -h, --help    Show this help

Environment variables (.env):
  TUNNEL_TARGET  SSH target
  PROXY_PORT     Proxy & tunnel port (default: 8888)
EOF
}

while [ "$#" -gt 0 ]; do
  case "$1" in
    -t|--target)
      TARGET="${2:-}"
      shift 2
      ;;
    -p|--port)
      PORT="${2:-}"
      shift 2
      ;;
    -h|--help)
      print_usage
      exit 0
      ;;
    -*)
      echo "[tunnel] Unknown argument: $1" >&2
      print_usage >&2
      exit 1
      ;;
    *)
      if [ -z "$TARGET" ]; then
        TARGET="$1"
      else
        echo "[tunnel] Unknown argument: $1" >&2
        print_usage >&2
        exit 1
      fi
      shift
      ;;
  esac
done

case "$PORT" in
  ''|*[!0-9]*)
    echo "[tunnel] Invalid port: $PORT" >&2
    exit 1
    ;;
esac

if [ "$PORT" -lt 1 ] || [ "$PORT" -gt 65535 ]; then
  echo "[tunnel] Invalid port: $PORT" >&2
  exit 1
fi

if [ -z "$TARGET" ]; then
  echo "[tunnel] Missing target: set TUNNEL_TARGET in .env or pass <target>." >&2
  print_usage >&2
  exit 1
fi

PROXY_PID=""
cleanup() {
  if [ -n "$PROXY_PID" ] && kill -0 "$PROXY_PID" 2>/dev/null; then
    kill "$PROXY_PID" 2>/dev/null || true
    wait "$PROXY_PID" 2>/dev/null || true
  fi
}
trap cleanup EXIT INT TERM

PROXY_PORT="$PORT" node "$SCRIPT_DIR/proxy.mjs" &
PROXY_PID=$!

sleep 0.2
if ! kill -0 "$PROXY_PID" 2>/dev/null; then
  echo "[tunnel] Proxy failed to start." >&2
  exit 1
fi

echo "[tunnel] Opening SSH reverse tunnel to $TARGET on port $PORT..."
ssh -N -o ServerAliveInterval=30 -R "${PORT}:127.0.0.1:${PORT}" "$TARGET"

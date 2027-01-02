# phone.sh — serves $TRMN_SITE through a temporary Cloudflare tunnel and prints the QR code. Part of "nix run .#phone" (flake.nix).
# Anybody who has the address can open the site while this runs. Hidden files (.git) are never served.
site=$(realpath "$TRMN_SITE")
if [ ! -f "$site/index.html" ]; then echo "No index.html in $site" >&2; exit 1; fi
port=${TRMN_PORT:-8090} dir=$(mktemp -d) pids=()
cleanup() { trap - EXIT INT TERM; for p in "${pids[@]}"; do kill "$p" 2>/dev/null || true; done; rm -rf "$dir"; }
trap cleanup EXIT
trap 'exit 130' INT TERM

# Any host name: through the tunnel the page is asked for by the public one.
# The working tree has no language model (it is built), so that one always comes from the build.
cat > "$dir/Caddyfile" <<EOF
{
  admin off
  auto_https off
}
:$port {
  bind 127.0.0.1
  handle /model/* {
    root * $TRMN_MODEL
    file_server
  }
  handle {
    root * $site
    header Cache-Control no-cache
    file_server {
      hide .*
    }
  }
}
EOF
caddy run --config "$dir/Caddyfile" --adapter caddyfile > "$dir/caddy.log" 2>&1 & pids+=($!)
sleep 1
if ! kill -0 "${pids[0]}" 2>/dev/null; then echo "Could not serve on port $port (another one: TRMN_PORT=8091)" >&2; tail -3 "$dir/caddy.log" >&2; exit 1; fi
echo "Serving $site on http://localhost:$port"; echo "Asking for an HTTPS address ..."
cloudflared tunnel --no-autoupdate --url "http://127.0.0.1:$port" > "$dir/tunnel.log" 2>&1 & pids+=($!)

url=
for _ in $(seq 60); do
  url=$(grep -oE 'https://[a-z0-9-]+\.trycloudflare\.com' "$dir/tunnel.log" | head -1 || true)
  if [ -n "$url" ] && grep -q 'Registered tunnel connection' "$dir/tunnel.log"; then break; fi
  if ! kill -0 "${pids[1]}" 2>/dev/null; then url=; break; fi
  sleep 0.5
done
if [ -z "$url" ]; then echo "No tunnel:" >&2; tail -8 "$dir/tunnel.log" >&2; exit 1; fi

echo; qrencode -t ANSIUTF8 "$url"
echo "  $url"
echo "  $url/?dev   all controls"
echo; echo "Ctrl-C closes it."
wait "${pids[1]}"

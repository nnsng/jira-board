# Running JiraBoard via SSH Reverse Proxy Tunnel

If your Jira instance is only reachable from another machine (such as a corporate workstation or jump host inside a private network), you can route **JiraBoard** traffic from your local machine through that host using an **SSH Reverse Tunnel** and a lightweight HTTP `CONNECT` proxy.

## How It Works

```text
[Local Machine: JiraBoard]  --->  http://127.0.0.1:8888 (Proxy URL in Settings)
                                         ^
                                         | (ssh -R 8888:127.0.0.1:8888)
[Proxy Host]  -- npm run proxy (:8888) --> [Private Network / VPN] --> [Jira]
```

- The **Proxy Host** (the machine with access to Jira) runs [scripts/proxy.mjs](../scripts/proxy.mjs) on `127.0.0.1:8888` and opens an outbound **SSH Reverse Tunnel** to your local machine.
- Because the tunnel is initiated outbound from the Proxy Host, no inbound firewall ports need to be opened on it.
- Using HTTP `CONNECT`, the Proxy Host resolves Jira's DNS and opens the TCP connection, while TLS remains end-to-end between JiraBoard and Jira.

---

## 1. One-Time Setup

### On Your Local Machine (macOS)

1. **Enable Remote Login (SSH):**
   Open **System Settings → General → Sharing → Remote Login** and turn it on.
2. **Build JiraBoard for macOS** (requires Xcode Command Line Tools and Rust):
   ```bash
   npm install
   npm run tauri build -- --bundles app,dmg
   ```
   The output bundle is generated under `src-tauri/target/release/bundle/macos/` (`.app`) and `src-tauri/target/release/bundle/dmg/` (`.dmg`).

### On the Proxy Host

- **Disable Sleep** so the SSH tunnel does not drop while idle (locking the screen is fine; sleeping/suspending will close the tunnel).
- Ensure **Node.js** is installed (note that `scripts/proxy.mjs` uses only built-in Node.js modules and requires no extra packages).

---

## 2. Daily Usage

1. **On the Proxy Host:** Ensure it is connected to the network/VPN that can reach Jira.
2. **Start the proxy and SSH Reverse Tunnel (single command via [scripts/tunnel.sh](../scripts/tunnel.sh)):**
   Configure `.env` from `.env.example` once:

   ```bash
   cp .env.example .env
   # Set TUNNEL_TARGET=<local_user>@<local_ip> (or an SSH Host alias)
   ```

   Then run:

   ```bash
   npm run tunnel
   # or: ./scripts/tunnel.sh
   ```

   You can also pass the target and port via CLI flags without editing `.env`:

   ```bash
   npm run tunnel -- <local_user>@<local_ip>
   # or: ./scripts/tunnel.sh -t <local_user>@<local_ip> -p 8888
   ```

   Enter your password when prompted and keep this terminal running. Pressing `Ctrl+C` stops both the SSH tunnel and the local proxy.

   <details>
   <summary>Manual two-terminal setup (alternative)</summary>

   - **Terminal 1 (Proxy):**
     ```bash
     npm run proxy
     ```
     _(Or `node scripts/proxy.mjs`. You should see `[proxy] Listening on http://127.0.0.1:8888`.)_
   - **Terminal 2 (SSH Reverse Tunnel):**
     ```bash
     ssh -N -o ServerAliveInterval=30 -R 8888:127.0.0.1:8888 <local_user>@<local_ip>
     ```
     Replace `<local_user>` and `<local_ip>` with your local machine's username and reachable IP address.

   </details>

3. **In JiraBoard:**
   - Open **Setup** (or **Settings** if already configured).
   - Fill in your **Jira Domain**, **Email**, **API Token / PAT**, and **Project Key**.
   - Set **HTTP / SOCKS Proxy URL** to:
     ```text
     http://127.0.0.1:8888
     ```
   - Click **Test Connection**, then **Save & Connect**.

---

## 3. Tips & Troubleshooting

- **Custom port:** Set `PROXY_PORT=9000` in `.env` (or pass `-p 9000` to `scripts/tunnel.sh`) and update the Proxy URL in Settings to `http://127.0.0.1:9000`:
  ```bash
  npm run tunnel -- -p 9000
  # or manually:
  PROXY_PORT=9000 npm run proxy
  ssh -N -o ServerAliveInterval=30 -R 9000:127.0.0.1:9000 <local_user>@<local_ip>
  ```
- **VPN disconnects on the Proxy Host:** `127.0.0.1:8888` will still respond locally, but Jira requests will fail until the Proxy Host's network/VPN connection is restored.
- **Direct connection (no proxy):** Leave **HTTP / SOCKS Proxy URL** blank in Settings to connect directly without a proxy.
- **Security:** Follow your organization's InfoSec / DLP policies when tunneling internal traffic between machines.

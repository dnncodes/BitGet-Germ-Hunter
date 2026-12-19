# Deploying Golden Germ Hunter to solforbs.com

Architecture on the server (Docker Compose):

- **caddy**: public HTTPS on 80/443, automatic Let's Encrypt certificates, reverse proxy.
- **app**: Node server (`dist/server.cjs`), port 3000 on the private network only, read-only filesystem, non-root user.
- **db**: PostgreSQL 16, private network only, data in the `pgdata` volume.

Only ports 22, 80 and 443 are open on the server.

## 1. DNS
Create an `A` record for `solforbs.com` (and `www` if wanted) pointing at the server's IP. HTTPS certificates need this first.

## 2. Bootstrap the server (once)
After SSH key login works (see the key setup steps), on the server as `root`:

```bash
git clone <your-repo-url> /opt/germ-hunter/app
bash /opt/germ-hunter/app/deploy/setup-server.sh
```

## 3. Create the production env file (never commit it)
Copy `.env.production.example` to `.env.production` on your PC, fill in the real values (`POSTGRES_PASSWORD`, `ADMIN_EMAILS`, Bitget/Gemini/etc. keys), then upload it:

```powershell
scp -i $env:USERPROFILE\.ssh\solforbs_deploy_ed25519 .\.env.production root@solforbs.com:/opt/germ-hunter/app/.env.production
```

Then on the server: `chmod 600 /opt/germ-hunter/app/.env.production`.

## 4. Deploy
```bash
bash /opt/germ-hunter/app/deploy/deploy.sh
```
The script pulls `main`, builds the image, starts the stack, and only reports success after `https://solforbs.com/healthz` answers.

## 5. Backups
Add to root's crontab (`crontab -e`):

```
0 3 * * * /opt/germ-hunter/app/deploy/backup-db.sh >> /opt/germ-hunter/backups/backup.log 2>&1
```

Test a restore on a scratch database before relying on backups.

## 6. Harden SSH (only after key login is confirmed working)
In `/etc/ssh/sshd_config`: `PasswordAuthentication no`, `PermitRootLogin prohibit-password`. Then `systemctl reload ssh`. Keep an existing root session open while testing from a second terminal.

## Rollback
```bash
cd /opt/germ-hunter/app && git checkout <previous-commit-sha> && bash deploy/deploy.sh
```

## Notes and known gaps
- Live Bitget order placement stays **disabled** in code. The risk fields are written by signed-in users, so they cannot enforce trading limits by themselves. Enabling live trading needs a server-owned risk and execution design first.
- The database now stores the risk state and order-id idempotency records. Browser-side reads and writes still use Firebase Firestore (`src/firebase.ts`, `src/contexts/FirebaseContext.tsx`), and so do the Cloud Functions in `functions/` and `firestore.rules`. Those still need moving to server APIs before Firestore can be shut down.
- `bun.lock` does not include the `pg` dependency. The Docker build uses `package-lock.json`. Pick one package manager and delete the other lockfile.
- Set `ADMIN_EMAILS` in `.env.production`. With it empty, no account is an admin.

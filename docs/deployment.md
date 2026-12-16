# Single-router production deployment

Run one backend replica and one frontend replica. The backend stores history, audit records, configuration snapshots and device profiles in a single SQLite database. Keep the mounted data directory and deployment environment together when moving a stack. Match the frontend and backend image versions.

## Docker Compose

1. [Set the environment variables](../README.md#2-deploy). Keep `.env` private. Point REST and SSH at the same VyOS router. Set `HISTORY_ENABLED=true` for minute history. Enable scheduled snapshots and device history only if you want their data retained.
2. Set `VYOS_GUI_WEB_BIND=127.0.0.1` and `VYOS_GUI_API_BIND=127.0.0.1` in `.env` for a reverse proxy running directly on the Docker host. Set `COOKIE_SECURE=true` when serving over HTTPS.
3. Run `docker compose up -d --build --wait`. Check readiness at `http://127.0.0.1:8000/readyz` on the Docker host, then check sign-in through the proxy. Compose stores the application database under `./data`.

## Portainer

For a Docker Standalone Git stack, set the following values. [Portainer Git stack documentation](https://docs.portainer.io/user/docker/stacks/add)

| Field | Value |
| --- | --- |
| Repository URL | `https://github.com/vatsal-mob/vyos-gui.git` |
| Repository reference | `refs/heads/main` |
| Compose path | `docker-compose.portainer.yml` |
| `VYOS_GUI_VERSION` (optional) | Image tag shared by both services. Defaults to `latest`; set a release tag or full commit SHA to pin. |

Check both tags before redeploying:

```sh
image_tag="${VYOS_GUI_VERSION:-latest}"
docker manifest inspect "ghcr.io/vatsal-mob/vyos-gui-backend:${image_tag}" >/dev/null
docker manifest inspect "ghcr.io/vatsal-mob/vyos-gui-frontend:${image_tag}" >/dev/null
```

A successful main-branch Actions run publishes both images with the full commit SHA and `latest`. Without `VYOS_GUI_VERSION`, the stack deploys the matching `latest` pair, so no image-version variable is needed for a standard Git stack. `latest` moves with each tested main push; set `VYOS_GUI_VERSION` to a published release tag or full commit SHA for a reproducible deployment or rollback. If either manifest is missing, choose a tag from a successful run. A Git reference error occurs during the repository fetch. Check the repository URL and the full `refs/heads/main` value before retrying.

Set the same credential, router and HTTPS variables as in the Compose setup; image pinning with `VYOS_GUI_VERSION` is optional. Keep the existing Portainer stack and its `metrics-data` volume when upgrading. Apply the change with **Pull and redeploy** and enable **Re-pull image and redeploy**. [Portainer redeploy documentation](https://docs.portainer.io/user/docker/stacks/edit)

## HTTPS reverse proxy

Run a reverse proxy on the Docker host. Point the whole HTTPS site at the frontend on loopback port 3000. The frontend serves the React app and proxies `/api/` to the backend on the Compose network, keeping requests on the same origin. If your reverse proxy runs in a container, attach it to the stack network and point it at `frontend:3000`.

For a proxy running on the host, use a Caddyfile like this.

```caddyfile
vyos.example.com {
    reverse_proxy 127.0.0.1:3000
}
```

Use a DNS name you control and a certificate trusted by your browsers. For a LAN-only name, use a managed internal CA or a DNS challenge for a domain you control. Persist the reverse proxy's certificate state and verify the HTTPS URL before enabling secure cookies. [Caddy automatic HTTPS](https://caddyserver.com/docs/automatic-https)

## Updates, logging, and recovery

- Take a SQLite snapshot before upgrading and retain the current image pair and environment settings. Use [the backup and restore procedure](../README.md#release-and-rollback) and preserve the original volume until you have verified a restore. Configuration snapshots require the original `SECRET_KEY` to decrypt.
- SQLite migrations run in a transaction. `/readyz` returns 503 when storage is inaccessible or newer than the running backend supports. `/healthz` checks the process. Authenticated `/api/health/router` checks router connectivity.
- API errors include `request_id`. Match it to the `X-Request-ID` header and the backend's structured request log. Both production Compose files rotate container logs at 10 MB and retain up to three files per service. SQLite audit retention uses `AUDIT_RETENTION_DAYS`. [Docker log rotation](https://docs.docker.com/engine/logging/drivers/json-file/)
- After upgrading, confirm HTTPS sign-in, readiness, history, audit access, and recovery data. Keep the old images and backup available for rollback.

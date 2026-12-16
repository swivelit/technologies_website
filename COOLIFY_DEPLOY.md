# Swivel Technologies marketing website — Coolify
This branch packages the existing public website files from the animation rework branch in NGINX. It does not publish or execute backend/, frontend/, source scripts, or Git data. The separate backend/React frontend are not migrated by this deployment.

Coolify: Git Repository with GitHub App; select branch coolify-deploy; Docker Compose; base /; compose /compose.yaml. Under Advanced use Raw (deploy file as-is), with auto-deploy disabled until public webhooks are configured. Do not add a generated public domain. Verify the effective port mapping is 127.0.0.1:8788:80 before deploying. No environment variables needed for this static website.

On Ubuntu, verify curl -fI http://127.0.0.1:8788/ and curl -fI http://127.0.0.1:8788/career.html. Confirm /backend/app/main.py and /frontend/package.json are not served. Confirm Docker shows a loopback-only binding.

Use the existing Cloudflare Tunnel to publish the actual website on an unused company subdomain with origin http://127.0.0.1:8788. Verify pages, animations, images, contact and careers integrations (including permitted origins) before switching the existing production domain. Keep the current hosting and DNS rollback records until cutover is validated. Never route the private Coolify or Swico Server admin endpoints publicly. No production DNS change is part of this commit.

Future updates: merge/rebase the current website source branch into this deployment branch via review; resolve conflicts and redeploy only after tests.

# MTN Employee AI on Kubernetes

Deploy the current MTN frontend, LibreChat Admin Portal, read-only Outlook, Office generation, and Smart Router. The release uses internal ClusterIP services and an operator-provided MongoDB. Use a fresh namespace and database for the first rollout. Existing local user accounts, passwords, and conversations require a separate migration.

The release profile excludes Splunk and the synthetic incident workflow. This checkout has no build context for the local Incident Investigator, so the renderer also removes its assistant and tool references. The standalone Switchyard server is supported upstream for demos and evaluation. Obtain operational approval for that component before a production rollout.

## Build images from the release commit

Set `REGISTRY` to a registry path your cluster can pull from, and build Linux amd64 images. DevOps should authenticate to the registry and publish them. Resolve each image to its registry digest for the render step.

```sh
export REGISTRY=registry.example.com/mtn
TAG=$(git rev-parse --short=12 HEAD)
docker build --platform linux/amd64 -t "$REGISTRY/librechat-source:$TAG" .
docker build --platform linux/amd64 --build-arg BASE_IMAGE="$REGISTRY/librechat-source:$TAG" \
  -t "$REGISTRY/librechat:$TAG" mtn/branding
docker build --platform linux/amd64 --target runtime \
  -t "$REGISTRY/office-base:$TAG" mtn/services/office-mcp
docker build --platform linux/amd64 -f mtn/deploy/k8s/Office.Dockerfile \
  --build-arg OFFICE_BASE="$REGISTRY/office-base:$TAG" \
  -t "$REGISTRY/office:$TAG" mtn/templates
docker build --platform linux/amd64 -t "$REGISTRY/outlook:$TAG" mtn/outlook
docker build --platform linux/amd64 --target runtime -t "$REGISTRY/switchyard:$TAG" mtn/router/switchyard
docker build --platform linux/amd64 --target runtime -t "$REGISTRY/router-lens:$TAG" mtn/router/lens
```

Use a tested, digest-pinned build of `registry.librechat.ai/librechat-ai/librechat-admin-panel` compatible with this LibreChat release. The tracked branding assets build by default. If using licensed MTN assets, provide them in the build environment per [ASSETS.md](../../branding/ASSETS.md).

## Configure the cluster and Entra

Use two internal HTTPS origins, for example `https://chat.example.com` and `https://chat-admin.example.com`. Route the first to `mtn-librechat:3080` and the second to `mtn-admin:3000`. Keep the Admin Portal behind your organization’s internal access controls. Give the namespace access to an RWO default class, an RWX class for Office and LibreChat uploads, and a MongoDB database reachable from LibreChat. Allow outbound access to Entra, Microsoft Graph and the approved model endpoints.

On the Entra app registration, add a **Web** redirect URI at `https://chat.example.com/oauth/openid/callback`. For Admin Portal SSO, also register `https://chat.example.com/api/admin/oauth/openid/callback`. Grant delegated Graph `User.Read` and `Mail.Read` according to tenant policy. The main sign-in requests these scopes and keeps a refreshable Graph access token. Outlook uses the signed-in user's token against Graph’s fixed `/me` endpoints, so it uses the regular sign-in callback. Confirm the model and routing providers are approved to process mailbox data before enabling employee access.

Provision these Secrets in the release namespace through your secret manager:

| Secret | Required keys |
| --- | --- |
| `mtn-librechat` | `MONGO_URI`, `CREDS_KEY`, `CREDS_IV`, `JWT_SECRET`, `JWT_REFRESH_SECRET`, `OPENID_CLIENT_ID`, `OPENID_CLIENT_SECRET`, `OPENID_ISSUER`, `OPENID_SESSION_SECRET` |
| `mtn-admin` | `SESSION_SECRET` |
| `mtn-office` | `MTN_OFFICE_MCP_TOKEN` |
| `mtn-models` | `GROQ_API_KEY`, `NVIDIA_API_KEY` |

Use fresh secrets. Generate `CREDS_IV` with `openssl rand -hex 16` and independent session, JWT, Office and credential keys with `openssl rand -hex 32`. Set the issuer for your tenant, such as `https://login.microsoftonline.com/<tenant-id>/v2.0`. The Admin Portal session secret is separate from the LibreChat OpenID session secret.

## Render and roll out

The renderer requires Python 3 with PyYAML and writes resources to stdout. No cluster credentials are used while rendering.

```sh
python3 mtn/deploy/k8s/render_release.py \
  --chat-url https://chat.example.com --admin-url https://chat-admin.example.com \
  --chat-image "$CHAT_IMAGE" --admin-image "$ADMIN_IMAGE" \
  --office-image "$OFFICE_IMAGE" --outlook-image "$OUTLOOK_IMAGE" \
  --switchyard-image "$SWITCHYARD_IMAGE" --lens-image "$LENS_IMAGE" \
  --shared-storage-class YOUR_RWX_CLASS > release.json

kubectl -n mtn-chat apply --dry-run=server -f release.json
kubectl -n mtn-chat apply -f release.json
kubectl -n mtn-chat rollout status deployment/mtn-librechat --timeout=10m
kubectl -n mtn-chat rollout status deployment/mtn-admin --timeout=10m
kubectl -n mtn-chat get deployments,pods,svc,pvc
```

Add `--pull-secret NAME` for private registry credentials. Apply the organization’s ingress and egress policies for the namespace. Network policies in the renderer restrict incoming access to the MCP and router services.

Bootstrap a named Admin Portal operator in the Kubernetes database. For a local-password operator, use `kubectl -n mtn-chat exec -it deployment/mtn-librechat -- npm run create-user -- EMAIL NAME USERNAME` and enter a password interactively. For SSO operators, have the operator sign in to the chat origin with Entra first. The authorized deployment owner can grant the resulting account admin access from the checkout:

```sh
kubectl -n mtn-chat exec -i deployment/mtn-librechat -- node - operator@example.com \
  < mtn/deploy/k8s/grant-admin.cjs
```

Confirm the operator can sign in at the admin origin. The Mac’s local admin is independent of the Kubernetes database.

## Acceptance and rollback

- Sign in through Entra. Verify the expanded 280px sidebar uses one scroll area, More tools opens on the right, and Agent Builder opens with the compact rail.
- Open the separate Admin Portal at its configured origin and verify an authorized admin can view user management.
- In Outlook Assistant, ask which account is connected. Confirm the expected Microsoft identity is reported without a separate Outlook sign-in. Use a test mailbox for the first actual read.
- Generate and download a small Office document, and exercise a routed chat with synthetic data.
- Keep the prior rendered manifest and image digests. To roll back, reapply the previous manifest and restart Deployments using updated ConfigMaps or Secrets. Preserve MongoDB and the PVCs. Back up the database before upgrades that may change data formats.

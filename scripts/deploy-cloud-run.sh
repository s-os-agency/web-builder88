#!/usr/bin/env bash
# Deploy Builder88 to Google Cloud Run (no Cloudflare, no Supabase — Neon Postgres via DATABASE_URL).
# Usage:
#   export GCP_PROJECT_ID="your-gcp-project-id"
#   export DATABASE_URL="postgresql://..." ZIINA_API_KEY="..." PAYPAL_CLIENT_ID="..." PAYPAL_CLIENT_SECRET="..."
#   export B88_ADMIN_KEY="..." DEEPSEEK_API_KEY="..." MOONSHOT_API_KEY="..."
#   bash scripts/deploy-cloud-run.sh
set -euo pipefail

PROJECT_ID="${GCP_PROJECT_ID:-$(gcloud config get-value project 2>/dev/null || true)}"
if [[ -z "$PROJECT_ID" || "$PROJECT_ID" == "(unset)" ]]; then
  echo "Set GCP_PROJECT_ID (or run: gcloud config set project YOUR_PROJECT_ID)" >&2
  exit 1
fi

REGION="${GCP_REGION:-us-central1}"
SERVICE="${CLOUD_RUN_SERVICE:-builder88}"
REPO="${ARTIFACT_REPO:-builder88}"

gcloud config set project "$PROJECT_ID" >/dev/null

echo "==> Enabling Google Cloud APIs (idempotent)..."
gcloud services enable run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com secretmanager.googleapis.com --quiet

if ! gcloud artifacts repositories describe "$REPO" --location="$REGION" --quiet >/dev/null 2>&1; then
  echo "==> Creating Artifact Registry repository '$REPO'..."
  gcloud artifacts repositories create "$REPO" --repository-format=docker --location="$REGION" --quiet
fi

echo "==> Building container image in Cloud Build (runs in Google Cloud, no local Docker needed)..."
gcloud builds submit --config cloudbuild.yaml \
  --substitutions="_REGION=${REGION},_REPO_NAME=${REPO},_SERVICE=${SERVICE}" \
  --quiet

# Upsert secret values from environment into Secret Manager without printing or writing them to disk.
upsert_secret() {
  local name="$1"
  local value="${!name:-}"
  [[ -z "$value" ]] && return 0
  if ! gcloud secrets describe "$name" --quiet >/dev/null 2>&1; then
    printf '%s' "$value" | gcloud secrets create "$name" --data-file=- --replication-policy=automatic --quiet >/dev/null
  else
    printf '%s' "$value" | gcloud secrets versions add "$name" --data-file=- --quiet >/dev/null
  fi
  echo "  secret $name: stored in Secret Manager"
}

echo "==> Syncing secrets to Google Secret Manager..."
for s in DATABASE_URL ZIINA_API_KEY ZIINA_WEBHOOK_SECRET PAYPAL_CLIENT_ID PAYPAL_CLIENT_SECRET PAYPAL_WEBHOOK_ID \
         B88_ADMIN_KEY DEEPSEEK_API_KEY MOONSHOT_API_KEY TOGETHER_API_KEY; do
  upsert_secret "$s"
done

SECRET_ARGS=()
for s in DATABASE_URL ZIINA_API_KEY ZIINA_WEBHOOK_SECRET PAYPAL_CLIENT_ID PAYPAL_CLIENT_SECRET PAYPAL_WEBHOOK_ID \
         B88_ADMIN_KEY DEEPSEEK_API_KEY MOONSHOT_API_KEY TOGETHER_API_KEY; do
  if gcloud secrets describe "$s" --quiet >/dev/null 2>&1; then
    SECRET_ARGS+=("${s}=${s}:latest")
  fi
done

JOINED_SECRETS=""
if [[ ${#SECRET_ARGS[@]} -gt 0 ]]; then
  JOINED_SECRETS=$(IFS=,; echo "${SECRET_ARGS[*]}")
fi

PLAIN_ENV="PUBLIC_APP_ORIGIN=${PUBLIC_APP_ORIGIN:-https://builder88.io},NODE_ENV=production"
[[ -n "${ZIINA_TEST_MODE:-}" ]] && PLAIN_ENV+=",ZIINA_TEST_MODE=${ZIINA_TEST_MODE}"
[[ -n "${PAYPAL_SANDBOX:-}" ]] && PLAIN_ENV+=",PAYPAL_SANDBOX=${PAYPAL_SANDBOX}"

IMAGE="${REGION}-docker.pkg.dev/${PROJECT_ID}/${REPO}/${SERVICE}:latest"
echo "==> Deploying Cloud Run service '$SERVICE' in $REGION..."
DEPLOY_ARGS=(
  "$SERVICE" --image="$IMAGE" --region="$REGION" --platform=managed
  --allow-unauthenticated --port=8080 --memory=1Gi --cpu=1 --min-instances=0 --max-instances=10
  --set-env-vars="$PLAIN_ENV" --quiet
)
[[ -n "$JOINED_SECRETS" ]] && DEPLOY_ARGS+=(--set-secrets="$JOINED_SECRETS")
gcloud run deploy "${DEPLOY_ARGS[@]}"

URL="$(gcloud run services describe "$SERVICE" --region="$REGION" --format='value(status.url)' --quiet)"
echo ""
echo "Builder88 Cloud Run URL: $URL"
echo "To attach builder88.io (domain is at Name.com, no Cloudflare):"
echo "  gcloud beta run domain-mappings create --service=$SERVICE --domain=builder88.io --region=$REGION --project=$PROJECT_ID"
echo "  gcloud beta run domain-mappings describe --domain=builder88.io --region=$REGION --project=$PROJECT_ID"
echo "  -> Google prints the A / AAAA (and CNAME for www) records to add in Name.com DNS."

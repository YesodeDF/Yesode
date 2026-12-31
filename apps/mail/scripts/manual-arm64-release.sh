#!/usr/bin/env bash
set -euo pipefail

# Manual ARM64 release pipeline for Yesode Mail BFF (ghcr.io/yesodedf/yesode-mail).
# Builds linux/arm64 from repo root using apps/mail/Dockerfile, verifies non-root UID 1000,
# emits CycloneDX SBOM, runs Trivy HIGH/CRITICAL gate (no exceptions), optionally publishes
# by digest and signs with Cosign.

MODE="${1:---candidate}" # --candidate | --publish
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/../../.." && pwd)"
OUT_DIR="${OUT_DIR:-$REPO_ROOT/release-mail}"
COSIGN_KEY="${COSIGN_KEY:-}"
COSIGN_PUBLIC_KEY="${COSIGN_PUBLIC_KEY:-/etc/yesode/secrets/shared/cosign.pub}"
SECURITY_PATCH_EPOCH="${SECURITY_PATCH_EPOCH:-$(date -u +%Y%m%d)}"
IMAGE_REPO="ghcr.io/yesodedf/yesode-mail"

cd "$REPO_ROOT"
[[ -z "$(git status --porcelain)" ]] || { echo "ERROR: Dirty git tree." >&2; exit 2; }
COMMIT_SHA="$(git rev-parse HEAD)"
RELEASE_VERSION="${RELEASE_VERSION:-mail-${COMMIT_SHA:0:12}-$(date -u +%Y%m%dT%H%M%SZ)}"
mkdir -p "$OUT_DIR/sbom" "$OUT_DIR/tarballs"

if [[ "$MODE" == "--publish" ]]; then
  [[ -n "$COSIGN_KEY" && -f "$COSIGN_KEY" ]] || { echo "ERROR: COSIGN_KEY required." >&2; exit 4; }
  [[ -f "$COSIGN_PUBLIC_KEY" ]] || { echo "ERROR: COSIGN_PUBLIC_KEY required." >&2; exit 4; }
  command -v cosign >/dev/null 2>&1 || { echo "ERROR: cosign required." >&2; exit 4; }
  # shellcheck disable=SC1090
  source "$OUT_DIR/tarballs/candidate.env"
  [[ "${CANDIDATE_COMMIT_SHA:-}" == "$COMMIT_SHA" ]] || { echo "ERROR: Commit mismatch." >&2; exit 4; }

  (cd "$OUT_DIR/tarballs" && sha256sum --check "yesode-mail.tar.gz.sha256") || exit 4
  docker load -i "$OUT_DIR/tarballs/yesode-mail.tar.gz"
  tag="${IMAGE_REPO}:${CANDIDATE_RELEASE_VERSION}"
  [[ "$(docker image inspect --format '{{.Id}}' "$tag")" == "$(cat "$OUT_DIR/tarballs/yesode-mail.image.id")" ]] || exit 4
  push_out="$(docker push "$tag")"
  printf '%s\n' "$push_out"
  digest="$(sed -nE 's/.*digest: (sha256:[a-f0-9]{64}).*/\1/p' <<< "$push_out" | tail -1)"
  [[ "$digest" =~ ^sha256:[a-f0-9]{64}$ ]] || { echo "ERROR: Failed to capture digest." >&2; exit 5; }
  cosign sign --yes --key "$COSIGN_KEY" "${IMAGE_REPO}@${digest}"
  cosign verify --key "$COSIGN_PUBLIC_KEY" "${IMAGE_REPO}@${digest}" >/dev/null
  {
    printf 'RELEASE_VERSION=%s\n' "$CANDIDATE_RELEASE_VERSION"
    printf 'RELEASE_COMMIT_SHA=%s\n' "$CANDIDATE_COMMIT_SHA"
    printf 'MAIL_IMAGE_DIGEST=%s\n' "$digest"
  } > "$OUT_DIR/release.env"
  echo "[mail-release] Published and verified ${IMAGE_REPO}@${digest}"
  exit 0
fi

tag="${IMAGE_REPO}:${RELEASE_VERSION}"
docker buildx build --pull --platform linux/arm64 \
  -f apps/mail/Dockerfile \
  --build-arg "SECURITY_PATCH_EPOCH=$SECURITY_PATCH_EPOCH" \
  -t "$tag" --load .

[[ "$(docker image inspect --format '{{.Os}}/{{.Architecture}}' "$tag")" == "linux/arm64" ]] || {
  echo "ERROR: Expected linux/arm64 image." >&2; exit 3;
}
user="$(docker image inspect --format '{{.Config.User}}' "$tag")"
[[ "$user" == "1000:1000" ]] || { echo "ERROR: Expected USER 1000:1000, got '$user'." >&2; exit 3; }

trivy image --format cyclonedx --output "$OUT_DIR/sbom/yesode-mail.cdx.json" "$tag"
trivy image --severity HIGH,CRITICAL --ignore-unfixed --exit-code 1 "$tag"

docker image inspect --format '{{.Id}}' "$tag" > "$OUT_DIR/tarballs/yesode-mail.image.id"
docker save "$tag" | gzip -1 > "$OUT_DIR/tarballs/yesode-mail.tar.gz"
(cd "$OUT_DIR/tarballs" && sha256sum "yesode-mail.tar.gz" > "yesode-mail.tar.gz.sha256")
printf 'CANDIDATE_RELEASE_VERSION=%s\nCANDIDATE_COMMIT_SHA=%s\n' "$RELEASE_VERSION" "$COMMIT_SHA" > "$OUT_DIR/tarballs/candidate.env"
echo "[mail-release] Candidate ARM64 artifact ready in $OUT_DIR."

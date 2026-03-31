#!/usr/bin/env bash
# scan.sh — run Trivy against the built Docker image locally
# Usage: ./monitoring/scan.sh [image-name]

set -euo pipefail

IMAGE=${1:-"sample-node-app:latest"}

echo "==> Scanning image: $IMAGE"

# Install Trivy if not present
if ! command -v trivy &>/dev/null; then
  echo "Trivy not found, installing..."
  curl -sfL https://raw.githubusercontent.com/aquasecurity/trivy/main/contrib/install.sh | sh -s -- -b /usr/local/bin
fi

# Run the scan — outputs a table, fails on CRITICAL/HIGH
trivy image \
  --exit-code 1 \
  --severity CRITICAL,HIGH \
  --no-progress \
  "$IMAGE"

echo "==> Scan complete."

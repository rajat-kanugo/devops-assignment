# DevOps Practical Assignment

A complete CI/CD + Kubernetes + monitoring setup for a sample Node.js application.

---

## Project Structure

```
.
├── app/
│   ├── src/
│   │   ├── index.js          # Express app (/, /health, /metrics endpoints)
│   │   └── index.test.js     # Jest tests
│   ├── package.json
│   └── Dockerfile            # Multi-stage build
├── .github/
│   └── workflows/
│       └── ci-cd.yml         # GitHub Actions pipeline
├── k8s/
│   ├── deployment.yaml
│   ├── service.yaml
│   ├── ingress.yaml
│   ├── hpa.yaml
│   └── secret.yaml
├── monitoring/
│   ├── prometheus-config.yaml
│   ├── docker-compose.monitoring.yml
│   └── scan.sh               # Local Trivy scan helper
└── README.md
```

---

## Prerequisites

- Docker Desktop (or any Docker engine)
- Minikube + kubectl (for local K8s)
- Node.js 18+ (optional — only if you want to run the app outside Docker)
- Helm (optional — used for ingress-nginx install)

---

## Running Locally

### 1. Clone and run the app directly

```bash
cd app
npm install
npm test          # runs Jest tests
npm start         # starts on port 3000
```

Hit `http://localhost:3000/health` to verify it's up.

### 2. Build and run with Docker

```bash
docker build -t sample-node-app:latest ./app
docker run -p 3000:3000 sample-node-app:latest
```

### 3. Scan the image for vulnerabilities

```bash
chmod +x monitoring/scan.sh
./monitoring/scan.sh sample-node-app:latest
```

The script installs Trivy automatically if it isn't already on the machine. It exits with code 1 if any CRITICAL or HIGH CVEs are found.

---

## Kubernetes Deployment (Minikube)

```bash
# start Minikube
minikube start --cpus=2 --memory=4g

# enable ingress addon
minikube addons enable ingress

# create the namespace
kubectl create namespace staging

# apply secrets first (edit the placeholder values before this step)
kubectl apply -f k8s/secret.yaml

# deploy everything else
kubectl apply -f k8s/deployment.yaml
kubectl apply -f k8s/service.yaml
kubectl apply -f k8s/ingress.yaml
kubectl apply -f k8s/hpa.yaml

# watch rollout
kubectl rollout status deployment/sample-app -n staging
```

For local Minikube access without Ingress, just swap to the NodePort service block (it's commented out in `k8s/service.yaml`) and run:

```bash
minikube service sample-app-svc -n staging
```

### Manual rollback

If something goes wrong after a deployment:

```bash
kubectl rollout undo deployment/sample-app -n staging
kubectl rollout status deployment/sample-app -n staging
```

Check rollout history with `kubectl rollout history deployment/sample-app -n staging`.

---

## CI/CD Pipeline

The pipeline lives in `.github/workflows/ci-cd.yml` and has three stages:

**1. build-and-test**  
Builds the Docker image up to the `builder` stage (which runs `npm test` inside the container), then runs a Trivy vulnerability scan. The scan is set to `continue-on-error: true` by default so it reports issues without blocking; flip it to `false` for strict mode.

**2. push-image**  
On a push to `main` or `staging`, builds the final production image and pushes it to GitHub Container Registry (GHCR) tagged with the commit SHA and branch name.

**3. deploy-staging / deploy-production**  
Uses `kubectl set image` to do a rolling update, then waits for the rollout to complete with a timeout. If the rollout step fails, a rollback step kicks in automatically via `kubectl rollout undo`.

### Required GitHub secrets

| Secret | What it is |
|---|---|
| `KUBECONFIG_STAGING` | Base64-encoded kubeconfig for staging cluster |
| `KUBECONFIG_PROD` | Base64-encoded kubeconfig for production cluster |
| `GITHUB_TOKEN` | Auto-provided by GitHub for GHCR push |

Generate the kubeconfig secret like this:

```bash
cat ~/.kube/config | base64 -w 0
```

---

## Monitoring

### Spin up Prometheus + Grafana locally

```bash
docker compose -f monitoring/docker-compose.monitoring.yml up -d
```

- Prometheus: `http://localhost:9090`
- Grafana: `http://localhost:3001` (default login: admin / admin)

In Grafana, add Prometheus as a data source (`http://prometheus:9090`) and import dashboard ID **11159** (Node.js Application Dashboard) from Grafana's public library — it covers heap usage, request rate, and uptime out of the box.

### How scraping works

The `deployment.yaml` has these pod annotations:

```yaml
prometheus.io/scrape: "true"
prometheus.io/path: "/metrics"
prometheus.io/port: "3000"
```

Prometheus picks these up via the Kubernetes SD config in `prometheus-config.yaml` and scrapes `/metrics` on each pod automatically. No manual job config needed per service.

---

## Security Notes

- The Docker image runs as a non-root user (`appuser`) — the `Dockerfile` sets this up explicitly.
- Sensitive values (DB password, API keys) are stored in a Kubernetes `Secret`, not hardcoded in the deployment YAML. The secret is mounted as an environment variable via `secretKeyRef`.
- The `secret.yaml` file in this repo contains only placeholder base64 values. **Do not commit real secrets.** For a production setup, consider using [Sealed Secrets](https://github.com/bitnami-labs/sealed-secrets) or a secrets manager (AWS Secrets Manager, HashiCorp Vault).
- Trivy scanning is part of the CI pipeline — vulnerabilities at CRITICAL/HIGH severity are reported on every build.

---

## Scaling

The HPA (`k8s/hpa.yaml`) scales the deployment between 2 and 8 replicas based on CPU (target 60%) and memory (target 70%). A 2-minute stabilization window on scale-down prevents flapping under intermittent load spikes.

To test it manually:

```bash
# generate some load
kubectl run -i --tty load-gen --rm --image=busybox --restart=Never -- \
  /bin/sh -c "while true; do wget -q -O- http://sample-app-svc.staging/; done"

# watch the HPA in another terminal
kubectl get hpa sample-app-hpa -n staging --watch
```

---

## Known Limitations / What I'd improve with more time

- The `/metrics` endpoint is hand-rolled. Swapping in the `prom-client` npm package would give proper histogram metrics for request latency and error rates.
- No TLS on the Ingress — would add cert-manager with a Let's Encrypt issuer for a real environment.
- The pipeline deploys by mutating a live deployment with `kubectl set image`. A Helm-based deployment or ArgoCD GitOps setup would be cleaner and give better auditability.

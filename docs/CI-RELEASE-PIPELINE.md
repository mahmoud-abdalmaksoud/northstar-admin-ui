# CI & Release Engineering Pipeline (`NorthStar.UI`)

This document describes the Continuous Integration (CI), Angular production packaging, Docker
containerization, Semantic Versioning (SemVer), GitHub Release, and GitHub Container Registry
(GHCR) publishing pipelines for `NorthStar.UI` (`mahmoud-abdalmaksoud/northstar-admin-ui`).

> **Scope:** This repository implements **CI and Release Engineering only**. Continuous Deployment
> (CD) to any VPS, Kubernetes cluster, or external hosting platform is intentionally excluded.

---

## 1. CI Architecture

Workflow file: `.github/workflows/ci.yml`

### Triggers

- `push` to `main`
- `pull_request` targeting `main`
- `workflow_call` (invoked directly by `.github/workflows/release.yml` to enforce the exact same
  quality gate with zero step duplication)

### Execution Flow

1. **Checkout repository** using a SHA-pinned `actions/checkout`.
2. **Setup Node.js 22 LTS** with built-in `npm` cache (`actions/setup-node`).
3. **Deterministic dependency installation** via `npm ci --no-audit --no-fund`.
4. **Formatting check** via `npm run format:check` (Prettier).
5. **Strict TypeScript typechecking** via `npm run check:types` (`tsconfig.app.json`,
   `tsconfig.spec.json`, `tsconfig.e2e.json`).
6. **Linting** via `npm run lint` (ESLint 9 + `angular-eslint` TypeScript, template, and a11y
   rules).
7. **Unit tests** via `npm run test:ci` (Karma + Jasmine on `ChromeHeadless`).
8. **Production build** via `npm run build` (`@angular-devkit/build-angular:application`, default
   `production` configuration outputting `dist/north-star.ui/browser`).
9. **Production build output validation**:
   - Confirms `index.html`, `config.json`, `favicon.ico`, hashed `main-*.js`, `polyfills-*.js`, and
     `styles-*.css` exist and are non-empty.
   - Verifies `<app-root></app-root>` in `index.html` and valid JSON keys (`apiBaseUrl`, `baseUrl`,
     `healthUrl`) in `config.json`.
   - Fails if any `.map` source map or `node_modules` directory exists in the output.
10. **Build artifact upload** (`northstar-ui-build-<sha>`, retained for 7 days) on `push` and
    `pull_request` runs.

CI runs with read-only permissions (`contents: read`) and **never** creates Git tags, GitHub
Releases, or Docker images.

---

## 2. Release Workflow Architecture

Workflow file: `.github/workflows/release.yml`

Triggered **exclusively** via manual `workflow_dispatch` to prevent unintended releases on pull
requests or routine commits to `main`.

### Job Graph

1. **`validate-release`** (`permissions: contents: read`)
   - Enforces dispatch from `refs/heads/main`.
   - Validates strict SemVer syntax (no leading `v`) and validates `base_href`.
   - Confirms the source commit is on `origin/main`.
   - Confirms neither Git tag `v<VERSION>` nor GitHub Release `v<VERSION>` already exists.
   - Locks the exact `commit_sha` and lowercased GHCR image name for all downstream jobs.
2. **`ci`** (reusable call to `.github/workflows/ci.yml`)
   - Runs the full CI validation suite on the release commit.
3. **`package-and-validate-docker`** (`permissions: contents: read`)
   - Builds the Angular production bundle (`--configuration=production --base-href "$BASE_HREF"`).
   - Packages `dist/north-star.ui/browser` into `dist-package/angular-app-v<VERSION>.zip` and
     generates `dist-package/angular-app-v<VERSION>.zip.sha256`.
   - Verifies ZIP integrity (`unzip -t`), contents (`index.html`, `config.json`, hashed bundles,
     zero `.map` files, zero `node_modules`), and checksum (`sha256sum -c`).
   - Builds the multi-stage Docker image locally (`load: true`, `push: false`) with OCI metadata
     labels.
   - Executes pre-publish Docker validation:
     - Verifies OCI labels (`source`, `version`, `revision`, `created`, `description`), non-root
       `User=nginx`, `8080/tcp`, `HEALTHCHECK`, and absence of `node`/`npm`, `node_modules`, and
       `.map` files.
     - Starts the container locally on `127.0.0.1:18080:8080` and waits for Docker `healthy`
       status.
     - Verifies `/healthz` (`200`), `/` (`200`, `<app-root></app-root>`, `no-store` & security
       headers), `/config.json` (`200`, valid JSON, `no-store`), SPA client-side routes (`/sign-in`,
       `/dashboard`), immutable caching on hashed JS bundles, and `403` on dotfiles (`/.env`).
     - Checks container logs for critical Nginx errors and always removes the test container.
4. **`publish`** (`environment: release`, `permissions: contents: write, packages: write`, skipped
   when `dry_run: true`)
   - Re-verifies the tag does not exist on `origin`.
   - Re-verifies the downloaded ZIP against its `.sha256` checksum.
   - Creates and pushes annotated Git tag `v<VERSION>` pointing to `commit_sha`.
   - Creates GitHub Release `v<VERSION>` with auto-generated release notes and attaches
     `angular-app-v<VERSION>.zip` and `angular-app-v<VERSION>.zip.sha256` (while GitHub retains
     standard source archives).
   - Authenticates to `ghcr.io` with `GITHUB_TOKEN`, builds and pushes the image with all release
     tags and OCI labels.
   - Verifies every published tag exists in GHCR and resolves to the pushed digest via
     `docker buildx imagetools inspect`.

---

## 3. Semantic Versioning Rules

This repository follows [Semantic Versioning 2.0.0](https://semver.org/): `MAJOR.MINOR.PATCH`
(with Git tag prefix `v`).

| Release Type    | Input `version` | Git Tag       | GitHub Release    | GHCR Docker Tags                               |
| --------------- | --------------- | ------------- | ----------------- | ---------------------------------------------- |
| Patch fix       | `1.0.1`         | `v1.0.1`      | Stable (`latest`) | `v1.0.1`, `1.0`, `1`, `latest`                 |
| Minor feature   | `1.1.0`         | `v1.1.0`      | Stable (`latest`) | `v1.1.0`, `1.1`, `1`, `latest`                 |
| Breaking change | `2.0.0`         | `v2.0.0`      | Stable (`latest`) | `v2.0.0`, `2.0`, `2`, `latest`                 |
| Pre-release     | `1.0.0-rc.1`    | `v1.0.0-rc.1` | Pre-release       | `v1.0.0-rc.1` only (no `latest`, no `1`/`1.0`) |

### Guardrails

- Provide the version **without** a leading `v` (e.g. `1.0.0`). The workflow prepends `v` to create
  `v1.0.0`.
- Duplicate tags and existing GitHub Releases are rejected automatically; existing releases are
  never overwritten.
- `latest`, `MAJOR`, and `MAJOR.MINOR` Docker tags are published **only** for stable releases.

---

## 4. How to Trigger a Release

### Option A: GitHub Web UI

1. Navigate to **Actions -> Release** in the GitHub repository.
2. Click **Run workflow**.
3. Ensure **Use workflow from** is set to `Branch: main`.
4. Fill in inputs:
   - `version`: e.g. `1.0.0`
   - `base_href`: `/` (default) or `/admin/` if hosting behind a subpath reverse proxy
   - `dry_run`: check `true` first if you want to test validation, ZIP packaging, and Docker smoke
     tests without publishing.
5. Click **Run workflow**. If `environment: release` has required reviewers enabled, approve the
   deployment gate before the `publish` job starts.

### Option B: GitHub CLI (`gh`)

```bash
# Dry run first (validates CI, packaging, and Docker image without publishing)
gh workflow run release.yml --ref main -f version=1.0.0 -f base_href=/ -f dry_run=true

# Publish stable release v1.0.0
gh workflow run release.yml --ref main -f version=1.0.0 -f base_href=/ -f dry_run=false

# Watch the run live
gh run watch
```

---

## 5. How to Download & Verify Release Packages

Download the ZIP archive and SHA-256 checksum from the GitHub Releases page or via `gh`:

```bash
VERSION="1.0.0"

gh release download "v${VERSION}" \
  --repo mahmoud-abdalmaksoud/northstar-admin-ui \
  --pattern "angular-app-v${VERSION}.zip" \
  --pattern "angular-app-v${VERSION}.zip.sha256"

# Verify integrity on Linux / macOS
sha256sum -c "angular-app-v${VERSION}.zip.sha256"

# Verify integrity on Windows PowerShell
$expected = (Get-Content "angular-app-v${VERSION}.zip.sha256").Split()[0].ToLower()
$actual = (Get-FileHash "angular-app-v${VERSION}.zip" -Algorithm SHA256).Hash.ToLower()
if ($actual -ne $expected) { throw "Checksum mismatch!" } else { "Checksum OK" }

# Extract deployable static Angular files
unzip "angular-app-v${VERSION}.zip" -d "./northstar-ui-v${VERSION}"
```

---

## 6. Pulling & Running the Docker Image from GHCR

### Pull from GHCR

If the GHCR package is **public**, no login is required. If **private**, log in using a GitHub PAT
with `read:packages`:

```bash
# Optional (only required for private GHCR packages)
echo "$GHCR_READ_PAT" | docker login ghcr.io -u <github-username> --password-stdin

# Pull an immutable version tag (recommended for production)
docker pull ghcr.io/mahmoud-abdalmaksoud/northstar-admin-ui:v1.0.0

# Or pull minor / major / latest stable tags
docker pull ghcr.io/mahmoud-abdalmaksoud/northstar-admin-ui:1.0
docker pull ghcr.io/mahmoud-abdalmaksoud/northstar-admin-ui:1
docker pull ghcr.io/mahmoud-abdalmaksoud/northstar-admin-ui:latest
```

### Run Locally

The container runs as non-root `nginx` on port `8080`, serves runtime configuration at
`/config.json` (generated by `docker-entrypoint.sh` from environment variables), and exposes a
liveness endpoint at `/healthz`.

```bash
docker run --rm -d \
  --name northstar-admin-ui \
  -p 8080:8080 \
  -e ADMIN_API_BASE_URL=/api \
  -e ADMIN_CATALOG_BASE_URL=/api/catalog \
  -e ADMIN_HEALTH_URL=/health \
  ghcr.io/mahmoud-abdalmaksoud/northstar-admin-ui:v1.0.0

# Verify liveness, runtime config, and SPA routing
curl -fsS http://localhost:8080/healthz
curl -fsS http://localhost:8080/config.json
curl -fsSI http://localhost:8080/sign-in

# Inspect logs and stop
docker logs northstar-admin-ui
docker stop northstar-admin-ui
```

### Build Locally

```bash
# Standalone default (base href = /)
docker build -t northstar-admin-ui:local .

# Custom subpath reverse-proxy build (e.g. /admin/)
docker build --build-arg BASE_HREF=/admin/ -t northstar-admin-ui:admin-subpath .
```

---

## 7. Required GitHub Repository Settings & Permissions

### Workflow Permissions (`Settings -> Actions -> General`)

- **Workflow permissions:** Keep the repository default at **Read repository contents and packages
  permissions** (least privilege). `release.yml` explicitly requests `contents: write` and
  `packages: write` only on its final `publish` job.
- **No Personal Access Token (PAT) is required**; both GitHub Releases and GHCR publishing use the
  automatic, short-lived `GITHUB_TOKEN`.

### Release Environment Protection (`Settings -> Environments -> release`)

Create an environment named `release` and configure:

- **Deployment branches and tags:** Restrict to **Selected branches -> `main`**.
- **Required reviewers:** Add repository maintainers so every release requires explicit approval
  before tagging and publishing.

### Branch Protection on `main` (`Settings -> Rules -> Rulesets` or `Branches`)

- Require pull requests before merging to `main`.
- Require status check **`Format, Typecheck, Lint, Test & Build`** (`.github/workflows/ci.yml`) to
  pass before merging.
- Note: If a tag ruleset blocks tag creation on `v*`, allow `github-actions[bot]` (or bypass for
  the Actions workflow actor) to push release tags.

### GHCR Package Visibility (`Packages -> northstar-admin-ui -> Package settings`)

- Ensure the GHCR package is linked to `mahmoud-abdalmaksoud/northstar-admin-ui` (automatic when
  `org.opencontainers.image.source` matches the repository URL).
- Set package visibility (`Private` or `Public`) as required by your distribution policy.

---

## 8. Security Posture

- **Least-privilege permissions:** `ci.yml` uses `contents: read`; `release.yml` sets top-level
  `permissions: {}` and grants `contents: write` + `packages: write` strictly to the `publish` job.
- **SHA-pinned Actions:** All third-party actions are pinned to full 40-character commit SHAs and
  automatically kept current by `.github/dependabot.yml`.
- **Safe input handling:** Workflow dispatch inputs are never interpolated directly inside shell
  scripts; they are passed through `env:` variables and strictly validated with allowlist regexes.
- **Hardened runtime container:** Multi-stage build with zero Node.js/npm/dev dependencies in the
  final `nginx:1.28-alpine` image, non-root `USER nginx`, read-only web root, `server_tokens off`,
  dotfile blocking, security headers, and zero source maps.

---

## 9. Troubleshooting

| Symptom                                                    | Likely Cause                                                                  | Resolution                                                                                     |
| ---------------------------------------------------------- | ----------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| `npm run format:check` fails in CI                         | Unformatted code or markdown under `docs/*.md`                                | Run `npm run format` locally and commit the formatted files.                                   |
| `npm run test:ci` fails on runner                          | Failing Jasmine spec or ChromeHeadless crash                                  | Run `npm run test:ci` locally and inspect Karma output.                                        |
| `validate-release` rejects version                         | Leading `v`, invalid SemVer, or not dispatched from `main`                    | Pass clean SemVer like `1.0.0` and select branch `main`.                                       |
| `git push origin refs/tags/v...` returns `403`             | Tag protection rule blocks `github-actions[bot]` or org disables write tokens | Adjust tag ruleset bypass or `Settings -> Actions -> General` workflow token permissions.      |
| `docker/login-action` or GHCR push fails with `403 denied` | Package already exists under another repo or `packages: write` blocked        | Check GHCR package **Manage Actions access** and grant `Write` access to `northstar-admin-ui`. |
| Docker smoke test fails on `/healthz`                      | Nginx config syntax error or entrypoint failure                               | Inspect `docker logs northstar-ui-smoke-test` in the workflow step output.                     |

---

## 10. Recovery from Failed Releases

Because `validate-release`, `ci`, and `package-and-validate-docker` run **before** any tag,
release, or GHCR push, almost all failures leave zero remote side effects — simply fix the issue on
`main` and re-run the workflow with the same version.

If the `publish` job fails **after** pushing tag `vX.Y.Z` (for example, due to a transient GHCR
outage):

### Preferred Option: Roll Forward (Recommended if the Release Was Already Publicly Visible)

Do not rewrite or delete a tag that downstream consumers may have already fetched. Fix the issue
(or wait for GHCR recovery) and publish the next patch version (e.g. `1.0.1`).

### Clean-Up & Retry Option (Only If the Tag/Release Was Never Consumed Externally)

1. **Check what was already created:**

   ```bash
   VERSION="1.0.0"
   TAG="v${VERSION}"
   git ls-remote --tags origin "refs/tags/${TAG}"
   gh release view "$TAG" || echo "No GitHub Release"
   docker buildx imagetools inspect "ghcr.io/mahmoud-abdalmaksoud/northstar-admin-ui:${TAG}" || echo "No GHCR image"
   ```

2. **Delete the partial GitHub Release (if created):**

   ```bash
   gh release delete "$TAG" --yes
   ```

3. **Delete the remote Git tag (if pushed):**

   ```bash
   git push origin ":refs/tags/${TAG}"
   git tag -d "$TAG" 2>/dev/null || true
   ```

4. **Re-run the Release workflow** once the root cause (e.g. GHCR permissions or outage) is
   resolved:

   ```bash
   gh workflow run release.yml --ref main -f version="${VERSION}" -f dry_run=false
   ```

> **Note:** If the GHCR image was already pushed under `vX.Y.Z` and only the GitHub Release step
> failed (not possible in the current step ordering since GitHub Release precedes GHCR push), never
> overwrite an immutable tag in GHCR without deleting the incomplete package version first in
> GitHub Packages settings — or prefer rolling forward to `vX.Y.(Z+1)`.

# Contributing to NorthStar Admin UI

Thank you for your interest in contributing to **NorthStar Admin UI** (`NorthStar.UI`).

## Development Workflow

1. Fork the repository and create a feature branch from `main`.
2. Install dependencies with `npm ci`.
3. Run the development server with `npm start` (proxies `/api` and `/health` to `http://127.0.0.1:5212` by default, configurable via `API_TARGET`).
4. Make your changes following the repository conventions:
   - Standalone Angular components with `ChangeDetectionStrategy.OnPush`.
   - Strict TypeScript (`strict: true`, no explicit `any`).
   - Strict CSP compatibility (avoid inline `style` and inline `script` attributes).
   - Accessible markup (keyboard navigation, ARIA roles, semantic HTML).
5. Run the verification suite before opening a pull request:

```bash
npm run format:check
npm run check:types
npm run lint
npm run test:ci
npm run build
```

6. Commit with clear, descriptive messages and open a pull request describing what changed and how it was verified.

## Security & Secrets

- Never commit API keys, access tokens, passwords, certificates, or `.env` files.
- Never store staff access tokens in `localStorage` or `sessionStorage`.
- Report security issues following [SECURITY.md](SECURITY.md).

## Code Formatting

This repository uses Prettier and ESLint (`angular-eslint`). Run `npm run format` to format modified files before committing.

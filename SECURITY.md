# Security Policy

## Supported Versions

| Version | Supported          |
| ------- | ------------------ |
| `main`  | :white_check_mark: |

## Reporting a Vulnerability

If you discover a security vulnerability in this project, **please do not open a public GitHub issue**.

Instead, report it privately using GitHub's **Private Vulnerability Reporting** feature on the repository's **Security** tab (or contact the repository maintainer directly via GitHub).

Please include:

- A description of the vulnerability and its potential impact.
- Steps to reproduce or a proof of concept.
- Any suggested remediation, if available.

## Security Architecture Notes

This frontend application is designed with the following client-side security controls:

- Staff access tokens are held **in memory only** (never written to `localStorage` or `sessionStorage`).
- Refresh tokens are expected in an `HttpOnly`, `SameSite=Strict` cookie paired with double-submit XSRF validation (`X-XSRF-TOKEN`).
- Mandatory RFC 6238 TOTP MFA enrollment and 5-minute fresh-MFA step-up for sensitive actions.
- Strict Content Security Policy (`style-src 'self'`, `script-src 'self'`, `require-trusted-types-for 'script'`) compatibility with zero inline styles or scripts.
- Runtime configuration (`public/config.json`) holds non-secret API base URLs only.

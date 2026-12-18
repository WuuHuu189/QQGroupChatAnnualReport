# Security policy

## Supported versions

Security and privacy fixes are applied to the latest published release.

## Reporting a vulnerability

Please use the repository's private security-reporting channel when available. Do not open a public issue containing:

- chat exports, databases or decrypted files
- QQ numbers, session data, tokens or credentials
- private images, voice messages or screenshots
- local paths containing a real username

For non-sensitive bugs, open an issue using the bug report template and provide sanitized version, Windows, error and log information.

## Local data warning

This project processes private chat data locally. The repository maintainers cannot recover deleted databases or guarantee compatibility with every QQ version. Users are responsible for:

- processing only accounts and data they are authorized to access
- keeping `*-private-qqnt-export`, `_qqnt_work`, `members_internal.json` and raw chat files private
- reviewing nickname, group name, images, voice and quotes before publishing a report

## Third-party components

The bundled QQNT exporter and Node.js runtime keep their own licenses and upstream security boundaries. See `THIRD_PARTY_NOTICES.md`.

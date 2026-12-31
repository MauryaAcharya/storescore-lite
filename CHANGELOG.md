# Changelog

Changes that can move a score are marked **scoring**.

## 1.0.0 (not released yet)

First release as a package. Scores for live pages are the same as on the web app.

- `storescore` command: URLs, files, folders and stdin, `--min`, `--require`, `--json`, and exit codes for CI.
- GitHub Action with a job summary, annotations and outputs.
- Library with types: `scoreHtml`, `scoreUrl`, `scoreStore` and the robots.txt matcher.
- Each check moved to its own file in `lib/checks`.
- The fetcher stops reading at 3 MB, where before it downloaded the whole body and then cut it.
- The private address check also covers IPv4 addresses written as hexadecimal IPv6 (`::ffff:7f00:1`).

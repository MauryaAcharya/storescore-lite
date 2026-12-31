# Security

## Report a problem

Please use **Report a vulnerability** on the repository's Security tab, so it stays private until it is fixed. Don't open a public issue for it.

## What the tool protects against

- **Requests to private networks.** `scoreUrl` and the web API resolve the host and refuse private, loopback and link-local addresses and unusual ports, again on every redirect. `--allow-local` and `allowPrivate` turn this off. They are for your own machine and CI. Never set them for URLs that come from visitors.
- **Huge responses.** Reading stops at 3 MB, and requests time out.
- **Hostile page content.** Control characters are stripped from terminal output, and Markdown and GitHub workflow commands are escaped.

## Known gap

The address is checked and then looked up again by the request itself. A DNS server that changes its answer in between could get past the check. If you run this as a public service, also block private ranges at the network level.

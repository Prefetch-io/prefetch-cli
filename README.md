# Prefetch CLI

Use the [Prefetch API](https://docs.prefetch.io) from a shell or a CI job. The CLI writes JSON to stdout and errors to stderr. Failures exit with status 1.

## Get started

With Node.js 20+ installed, run `npm install -g .` from this repository. For a local checkout without a global install, use `node bin/prefetch.mjs` instead of `prefetch`.

Set `PREFETCH_API_KEY` to a [dashboard key](https://prefetch.io/dashboard) in your shell.

```sh
prefetch --help
prefetch brand stripe.com
prefetch resolve "Stripe"
prefetch search "space missions" --limit 3
prefetch scrape https://example.org --markdown > page.md
prefetch scrape https://example.org --formats markdown,links --compact
```

## Background jobs

```sh
prefetch crawl https://example.org --limit 10
prefetch crawl-status "$JOB_ID" --limit 5
prefetch crawl-errors "$JOB_ID"
```

Use the submission's `data.id` as `JOB_ID`. A status call returns one snapshot. Poll until the job is completed, failed, or cancelled.

## Pass JSON options

`--input` accepts a file path or `-` for stdin. Use the same keys as the API. Positional arguments and explicit flags override the corresponding JSON fields.

```sh
echo '{"urls":["stripe.com","example.org"]}' | prefetch batch brand --input -
echo '{"name":"Stripe","designTokens":true}' | prefetch brand --input -
echo '{"skip":10,"limit":10}' | prefetch crawl-status "$JOB_ID" --input -
```

Run `prefetch --help` for the full list. Commands including `delete-monitor`, `cancel-crawl`, `cancel-batch`, `close-browser`, and `rotate-logo-token` take effect immediately. Keep token output out of CI logs.

The CLI uses `https://api.prefetch.io` with a 120-second timeout. Set `PREFETCH_BASE_URL` only for a trusted API server. Run `npm test` for offline tests.

## License

[MIT](LICENSE)

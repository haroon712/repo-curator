# RepoCurator

RepoCurator is a command-line tool that turns public GitHub repositories into datasets you can publish. Every record carries its repo, commit, path, and license. Named rules drop junk such as lockfiles, vendored code, binaries, and credentials. Every run writes a manifest and a ledger of what it kept and why.

The CLI lives in [`cli/`](cli/). Its [README](cli/README.md) documents every command, the record schema, the manifest, and the rule table. Before you publish a dataset, read [Responsible use](cli/README.md#responsible-use).

## Quickstart

You need Node.js 22 or later and `git`.

```sh
cd cli
npm install
npm run build
node dist/main.js scrape sindresorhus/slugify -o dataset
node dist/main.js rules
```

## License

MIT. See [`LICENSE`](LICENSE).

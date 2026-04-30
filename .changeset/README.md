# Changesets

This directory holds [Changesets](https://github.com/changesets/changesets) for versioning and releasing Conductor packages.

When you make a change that should result in a new published version, run:

```bash
pnpm changeset
```

The release GitHub Actions workflow consumes these files on merge to `main`.

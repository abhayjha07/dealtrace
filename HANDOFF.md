# DealTrace maintainer handoff

Start from the current main branch. Use the [installation instructions](README.md#start-locally) and [engineering notes](docs/ENGINEERING.md). No personal environment, database or model files are needed. Preserve existing databases, source manifests and trusted models when upgrading. Run Alembic before starting FastAPI.

The private PostgreSQL socket directory is printed by `cat .pgdata/socket-dir` after `./db.sh start`. Both database and user are dealtrace on port 5432. The review_log migration is 624fe9b15155 and the v2 cutoff index migration is 0ec518b475fa. Never use present-day opportunity fields in a historical view. D101 at 2026-01-10T00:00:00Z has only E01 and E02.

The [implementation review](docs/release/REPORT.md) records 46 backend and 20 frontend tests across the prepared workspace. Two backend tests require separately prepared artifacts. The browser teaching edition runs on an isolated export of fictional records. It has no upload, database, external provider or model execution. Only share aggregate research results. Use the public smoke test before publishing a new build.

## Public release

- [Repository](https://github.com/abhayjha07/dealtrace) · [Checks](https://github.com/abhayjha07/dealtrace/actions) · [Live teaching edition](https://abhayjha07.github.io/dealtrace/).
- The public branch uses no-reply authorship. Keep the original private checkpoint history local. Push only the intended branch. The previous production references are c3145d9 on main and 7af7569 on gh-pages. V2 onboarding is in d51d95f, tour coverage in 426fe3e and evidence focus in 4c24c2f.
- Use `npm --prefix web run demo` to build the public directory, then follow the [deployment notes](docs/ENGINEERING.md#public-edition). Test a fresh session with `python tests/pages.py https://abhayjha07.github.io/dealtrace/`. Use CAPTURE_DEMOS=yes to refresh the two public screenshots. Browser traces and disposable review writes stay outside Git.
- Verified without an account at desktop and phone widths, including direct forecast access, reload, filtering, scenarios, Model Lab, local rules and D101 evidence. GitHub Pages has no personal data connection. Docker execution and live LLM integration are unverified.
- The social preview asset is docs/media/social.png. Upload in GitHub repository settings if desired. The project owner must select a license before general software reuse can be granted.

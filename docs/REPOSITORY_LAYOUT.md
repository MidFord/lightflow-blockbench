# Where Lightflow lives

There are three different things to keep separate: the source people contribute to, the ZIP artists install, and the work you keep locally.

| Layer | What belongs there |
| --- | --- |
| **GitHub source** | Runtime entry points and helpers, build inputs, contributor checks, documented dependencies, public guides and rights-cleared examples. |
| **Installer ZIP** | Only the runtime inventory, essentials, selected artist guides and the applicable licenses. It is not a GitHub checkout and does not include contributor tooling or private labs. |
| **Private workspace** | Render captures, test profiles, archived experiments, unreleased artwork, local conversion outputs, personal projects and original worlds. Never ship these accidentally with either distribution. |

## Public paths and install contracts

- [The manifest](../lightflow.manifest.json) is the source of truth for plugin IDs, installable script paths, dependencies and versions. The root JavaScript entry points used by the Hub and existing raw install links are deliberate.
- Terrain's editable source and its installable file are different: use `bedrock_structure_studio.js` and its helpers for changes; the manifest points at `dist/bedrock_structure_studio.js`.
- Keep artist navigation in the [manual](README.md) and [installation guide](INSTALLATION.md). The [contribution guide](../CONTRIBUTING.md) explains tests, issue reports and the publication boundary.
- Keep reproducible source checks under `tests/` and maintain the existing workflow and runner entry paths. Generated results go outside the public tree.
- Stable installs are frozen releases, not the local candidate or whatever happens to be on `main`. Existing tags, released asset names and known raw URLs stay untouched during a layout change.

## Before moving a path

Check the manifest, build and release inventories, direct install links, existing tests and workflow path filters. Take care with paths stored by Blockbench when a plugin is loaded from a local file. A cleaner-looking tree is not worth breaking either install path.

`npm run check:layout` verifies the installation paths and documentation entry points. In a public-source checkout, `npm run check:layout -- --public` also refuses tracked private work directories. Passing this check does not prove legal clearance, Blockbench GPU behavior or release readiness.

Never publish a complete local checkout or its Git history. Prepare a reviewed source selection against public Main, check every proposed addition, and validate the installer separately.

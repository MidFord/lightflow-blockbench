# Lightflow release versioning

[Installer and rollback](INSTALLATION.md) · [Module catalog](MODULE_CATALOG.md) · [Compatibility](COMPATIBILITY.md)

## Which version should I see?

Reframed is suite **0.2.2**, with tag **v0.2.2**. Blockbench shows plugin set **3.4.2** for Lightflow Hub and each of its ten modules. The five essentials are enough for a still. Older catalogs keep their historical versions.

The rest of this page is a publishing reference, not an installation step.

## Updating the set

For a new public set choose one shared `plugin_set_version`. Match all eleven registrations, Hub's fallback catalog and every manifest entry. Rebuild Terrain Render and verify the installed `dist/bedrock_structure_studio.js`. A suite tag alone does not update installed modules. Platform minimums and maturity labels still apply.

Keep the tag, package and checksum tied to one immutable revision. New installable bytes after release require a new release. 0.2.1 was the first patch to Reframed. Never replace files under a published tag.

## Which build does Hub choose?

**Releases → Latest stable (automatic)** skips drafts and prereleases and tries numbered suite releases in descending version order. A regular published release with a usable manifest may be selected immediately. The GitHub Latest badge does not gate this. A tag by itself is not a published Release.

**Version** pins an explicit release. **Development** follows main and can change without a version change. Selecting a different source does not replace installed files. Review the **Use** action and the list of affected plugins before confirming.

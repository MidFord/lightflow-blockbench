# Licenses and notices

Lightflow's original suite code is available under the Apache License 2.0 in
`LICENSE`, subject to notices and component-specific terms retained in source.
`NOTICE` identifies the project and its independence from other products.

| Component | Version / license | Source and distribution notes |
| --- | --- | --- |
| gifenc, Matt DesLauriers | 1.0.3 / MIT | The embedded license notice is in `lightflow_cinematic.js`. Source: https://github.com/mattdesl/gifenc. |
| Mediabunny, Vanilagy and contributors | 1.58.1 / MPL-2.0 | The embedded notice and source links are in `lightflow_cinematic.js`. Exact upstream source: [version 1.58.1](https://github.com/Vanilagy/mediabunny/tree/v1.58.1) and [npm source package](https://registry.npmjs.org/mediabunny/-/mediabunny-1.58.1.tgz). |
| Bedrock structure codec | MIT-0 header retained | `bedrock_structure_studio.js` retains its existing MIT-0 notice. Its component notice is not replaced by the suite license. |
| Mojang Bedrock Schemas | 1.26.60 / MIT | Terrain includes the feature and feature-rule schemas and their dependencies, reduced to properties used for editing and validation. See the attribution and MIT terms in the Terrain sources and bundle. Source: https://github.com/Mojang/bedrock-schemas. |
| Bedrock Wiki contributors, vanilla tag/group tables | CC BY 4.0 / revision ca2fb9af5415ebbb993c0b6c1b26e2b37e386b34 | `bedrock_block_catalog.js` normalizes six tables from Bedrock-OSS/bedrock-wiki. Attribution, source links, versions and modifications: `docs/references/BEDROCK_WIKI.md`; license: `licenses/bedrock-wiki-CC-BY-4.0.md`. |
| Blockbench / Three.js host runtime | Supplied by Blockbench | Lightflow uses the installed host API. The host runtime is not bundled with Lightflow. |
| FFmpeg | Optional user-selected executable | Not bundled. Terms depend on the user's build; Lightflow does not bundle an encoder binary. |

See [artwork and asset credits](assets/PROVENANCE.md) for the release artwork and Vanilla resource sources.
Minecraft packs, JARs and extracted reference libraries are not part of the release
export. Their content remains subject to its owners' terms, including when it is
loaded or exported through Lightflow. Names and trademarks retain their respective
owners; no endorsement is implied.

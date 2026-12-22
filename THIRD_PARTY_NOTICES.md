# Licenses and notices

Lightflow's original suite code is available under the Apache License 2.0 in
`LICENSE`, subject to notices and component-specific terms retained in source.
`NOTICE` identifies the project and its independence from other products.

| Component | Version / license | Source and distribution notes |
| --- | --- | --- |
| gifenc, Matt DesLauriers | 1.0.3 / MIT | `vendor/gifenc-1.0.3/LICENSE.md`; embedded notice in `lightflow_cinematic.js`. Source: https://github.com/mattdesl/gifenc. |
| Mediabunny, Vanilagy and contributors | 1.58.1 / MPL-2.0 | `vendor/mediabunny-1.58.1/LICENSE` and `upstream.tgz` contain the license and exact source package. Source: https://github.com/Vanilagy/mediabunny/tree/v1.58.1. The embedded minified library is executable form; retain the source offer and notices when distributing Cinematic. |
| Bedrock structure codec | MIT-0 header retained | `dist/bedrock_structure_studio.js` retains its existing MIT-0 notice. See `licenses/MIT-0.txt`; do not treat the suite license as replacing component notices. |
| Mojang Bedrock Schemas | 1.26.60 / MIT | Terrain includes the feature and feature-rule schemas and their dependencies, reduced to properties used for editing and validation. The embedded schema in `dist/bedrock_structure_studio.js` retains the Microsoft copyright and MIT terms. Source: https://github.com/Mojang/bedrock-schemas. |
| Bedrock Wiki contributors, vanilla tag/group tables | CC BY 4.0 / revision ca2fb9af5415ebbb993c0b6c1b26e2b37e386b34 | The catalog embedded in `dist/bedrock_structure_studio.js` normalizes six tables from Bedrock-OSS/bedrock-wiki. Attribution, source links, versions and modifications: `docs/references/BEDROCK_WIKI.md`; license: `licenses/bedrock-wiki-CC-BY-4.0.md`. |
| Pixelify Sans and Press Start 2P | SIL Open Font License 1.1 | Original font data, copyright notices and OFL text are embedded in `studio_render.js` for offline Scene Text. Press Start 2P retains its reserved font name. |
| Blockbench / Three.js host runtime | Supplied by Blockbench | Lightflow uses the installed host API. The host runtime is not bundled with Lightflow. |
| FFmpeg | Optional user-selected executable | Not bundled. Terms depend on the user's build; no encoder binary is downloaded by the release builder. |

See [artwork and asset credits](assets/PROVENANCE.md) for the release artwork and Vanilla resource sources.
Minecraft packs, JARs and extracted reference libraries are not part of the release
export. Their content remains subject to its owners' terms, including when it is
loaded or exported through Lightflow. Names and trademarks retain their respective
owners; no endorsement is implied.

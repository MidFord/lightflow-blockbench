# Bedrock Wiki data in Terrain Render

Terrain Render adapts vanilla block tags, item tags and item groups from tables maintained by the [Bedrock Wiki contributors](https://github.com/Bedrock-OSS/bedrock-wiki/tree/ca2fb9af5415ebbb993c0b6c1b26e2b37e386b34). I use that data for lookups and placement rules, not as a replacement for Minecraft's engine. Older versions of the game may not have all the tags shown here.

The block geometry and placement rules implemented in Lightflow are hand-authored. The Wiki supplies reference metadata, not bundled Minecraft models or textures. Lightflow reads the selected local assets when needed.

## Attribution

- Background: [Block Tags](https://wiki.bedrock.dev/blocks/block-tags).
- Sources: [vanilla block tags](https://wiki.bedrock.dev/blocks/vanilla-block-tags), [vanilla item tags](https://wiki.bedrock.dev/items/vanilla-item-tags) and [vanilla item groups](https://wiki.bedrock.dev/items/vanilla-item-groups). The pages credit their contributors, including QuazChick.
- Source revision: `ca2fb9af5415ebbb993c0b6c1b26e2b37e386b34`. The tag tables describe Preview 1.26.70.21; the item groups describe Preview 1.26.30.29.
- Changes: IDs, tags and groups were normalized into JavaScript tables. No wiki code examples or full wiki snapshot are shipped with Lightflow.
- License: [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) ([included notice](../../licenses/bedrock-wiki-CC-BY-4.0.md)).

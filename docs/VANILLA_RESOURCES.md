# Using Minecraft's Vanilla textures in Lightflow

[Manual](README.md) · [Lighting and sky](WORKFLOWS.md#sky-and-fog) · [Terrain packs](TERRAIN.md#resources-and-limits)

I wanted the Vanilla sky to use Minecraft's original textures. Lightflow reads them separately; the plugin and its ZIP don't include a copy of Minecraft's resource pack.

## Set up the Vanilla sky

1. Enable **Environment** and choose the **Vanilla** sky style. Lightflow looks for the textures on this device, including a Terrain pack you've already given it permission to read.
2. If it can't find them locally, Lightflow can download the four PNGs from [Mojang's official Bedrock samples](https://github.com/Mojang/bedrock-samples/tree/46ba6ea985fb5a92d79a9419198f10dda14c199d). The first download needs an internet connection and may prompt you to accept the [Minecraft EULA](https://www.minecraft.net/en-us/eula). Lightflow checks each file before using it and caches it for next time.
3. Working offline? Open **Tools → Resources → Vanilla resources** and select a local `.zip`, `.mcpack` or Java client `.jar` you can use. You can also retry the download or clear the cache there.

Bring one complete resource set with `sun.png`, `moon_phases.png`, `clouds.png` and `end_sky.png` under `textures/environment/`. The importer recognizes Bedrock pack folders and Java's `assets/minecraft/` prefix. For now it needs the classic **4 × 2 moon atlas** with square frames.

## A few things to know

- The cache stays in this Blockbench profile, not in your `.bbmodel` or `.lfenv` files. If Blockbench can't save it, you can still use the textures for that session.
- If there's no compatible resource set, the Vanilla image layers stay empty. Sky lighting and gradients still work, and you can choose procedural clouds or your own textures.
- The supplied PNGs aren't recolored or resized. Using Minecraft's textures doesn't make the final lighting identical to the game. Vibrant Visuals uses the imported sun unless you choose a custom one.
- In **Terrain Render**, point **Tools → Resources → Lightflow Resource Packs** at your own pack or Java JAR for its textures, blockstates and models.

See [artwork credits](../assets/PROVENANCE.md) and [third-party notices](../THIRD_PARTY_NOTICES.md) for sources and attribution.

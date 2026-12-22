# Will my scene travel?

[Module requirements](MODULES.md) · [Pack a Scene Bundle](SCENE_LINKS.md#move-the-scene) · [Backup and rollback](INSTALLATION.md#roll-back)

**Sending the finished picture?** [Save a PNG](FIRST_RENDER.md#save-the-png) or [export a clip](MOTION.md). No one needs the plugins to view that result. **Sending an editable set?** Include the project files and the settings that made the shot. A saved render isn't a backup.

Use Blockbench Desktop with WebGL for local projects. Web can install from a URL, but browser storage, file permissions and available encoders differ. The minimum versions describe plugin registration. They don't predict how large a scene your GPU can draw.

For a set with Terrain and many linked actors, edit in Classic. Rendercraft can stall while preparing its first frame or lose the graphics context. Try one actor and a small output before switching the entire set.

## What to send and what to test

| Keep | Check on the destination |
| --- | --- |
| Original `.bbmodel` and an editable copy | Open the copy. Check lights and parent bones, active material, per-face overrides, cameras, poses and sequence timing. Save under another name and reopen. |
| `.sami` instances, `.samat` materials, `.lfsg` graphs and `.lfenv` environments | Check preset names and compile custom graphs again. Keep the original files for older readers. |
| Linked projects, textures, flipbook data and fonts | [Verify and extract a Scene Bundle](SCENE_LINKS.md#move-the-scene). Open it with the original folder unavailable. Read external requirements before sharing. |
| Terrain packs, structure files and an unbaked project | Check pack order, custom geometry, layer visibility and block states. A baked structure can't restore a live Feature. |
| A reference PNG | Match camera, crop and lighting before comparing. A game export won't reproduce Blockbench shaders. |

Scene Links uses Desktop file access. Skin Workshop can read a local PNG on Web. Player lookup and persistent local Terrain libraries need Desktop. [Vanilla textures](VANILLA_RESOURCES.md) cache separately. Keep any licensed fonts, packs and JARs available separately. The built-in recording path doesn't require FFmpeg.

For a scene with [Designer](DESIGNER.md) controls, test the **two copies** separately after moving: change a shield on one, scrub an animated value on the other, then reopen. Check revision pins before updating. A bundled source and a pinned version can intentionally differ.

Test a short sequence and a small still on the destination. Browser permission, GPU memory, texture size, codec and alpha constraints vary. [Recover from an export failure](TROUBLESHOOTING.md#output).

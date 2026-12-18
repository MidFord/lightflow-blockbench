# Give one face a different finish

[Manual](README.md) · [Material Studio](MATERIAL_STUDIO.md) · [Shader Graph](GRAPH.md)

**Light Manager + Shader Architect**. Open the [first render](FIRST_RENDER.md) or any textured model with a floor and a cube. For this exercise, stay in **Render**. You'll make a bright lip on a box without changing the floor or repainting a texture.

## Pick the right level

| Change | Open | What it affects |
| --- | --- | --- |
| The starting look of the whole scene | Viewport → **World Render Mode** | Objects that inherit the world material |
| One object, several objects, or one cube face | **Render → Material** | The selection at the chosen scope |
| The recipe for a new material | **More modes → Material** | [Material Studio](MATERIAL_STUDIO.md), where you edit the material itself |
| A material built with nodes | **More modes → Shader Graph** | [Visual Shader Graph](GRAPH.md), where you edit the graph that makes it |
| A linked character's gloves | Right-click the linked group → **Material override** | [The group on that copy](SCENE_LINKS.md#pose-a-player) |

An **override** is a named set of material settings in this project. Several cubes can share one. The material on a particular face wins over the element's material. The element's material wins over the world. Think **face → element → world** when you trace a color that won't change.


![The Material panel shows the frame’s existing transparent material override. Object and the six face buttons choose the assignment scope.](../assets/readme/0.2.0/release-media/demos/material-panel-frame-cube.webp)

*Frame Cube, in Render. The Material tab shows the assignment on the selected object. The letters along the top switch to individual faces.*

Open **Material** beside **Environment** (or press **Ctrl+Alt+2**). **Object** sets the fallback for the whole element. To assign its local top, choose **U** (*Up*) in the same row. **N**, **S**, **E**, **W** and **D** correspond to the other five local faces. These are object axes, not the sides facing you in the viewport.

## A porcelain box on a plain floor

1. Set **World Render Mode** to **Lightflow**. In **Render**, select only **Block**. Open **Material** and choose **Object** in **Override Scope**. If you see **Mixed**, narrow the selection first.
2. Choose **Create Override**. If the cube already has one, open the override menu (**···**) and choose **New Override...**. In **Create Override**, choose **Base Material → Rendercraft**, set **Instance Name** to **Porcelain**, then confirm. Keep the object texture.
3. Turn on the bevel if needed. Increase **Bevel Width** until the edge catches the light. Stop while you can still read a broad, flat face in the middle. Orbit to the side. The highlight changes, but the corner's outline should stay square: this is shading, not a cut in the model.
4. Select **Floor**. It should still inherit **Global Material**. If it picked up the bevel, undo the assignment, select just Block and reapply **Porcelain**.
5. Save the `.bbmodel`. Change the world look once and then change it back. The floor follows the world, but Block keeps its own recipe.

### Give it a metal lid

Select **Block → Override Scope → Up Face**. Create another override with **CineFlow** as its base and name it **Lid**. Try a low **Roughness** and a higher one, moving the camera between checks. With a light reflected in the surface, the highlight should spread as roughness rises. If there's no reflection to compare, change the light angle before pushing the value farther.

**U** means the cube's local top, which may not be the face nearest the top of your screen. Use a conspicuous test color if you're unsure.

To undo just this assignment, choose **Element Material** at the face scope. To make the whole box follow the scene again, choose **Global Material** at **Object**. Check for other assigned faces before concluding the reset failed.

## Give two objects the same look, then change just one

Assign **Porcelain** to another cube. Edit its width. Both should change. That's useful for a tiled wall, less useful when you want one chipped tile. From the override menu, find **Porcelain → Duplicate**. Name the copy **Chipped tile**, assign it only to that cube, and make the change there.

- **Rename...**, **Change Icon...** and **Marker Color** help you find the right entry. The marker doesn't tint the render.
- **Apply Preset** changes settings on an override. Try it on a duplicate if that override is in use.
- **Delete Override** removes its assignments throughout the project. Choose the inherited option instead if only one object should stop using it.
- **Export Override** and **Import Override** move settings as `.sami`. Keep matching textures and any custom [base material](MATERIAL_STUDIO.md) with the preset. Open a spare project and test the assignment before sending it.

## Keep holes in leaves and hair

Start with a texture that actually has transparent pixels. Put a colored card behind the cutout. Compare the silhouette and its shadow from the final camera.

| Alpha Mode | Use it for | Check |
| --- | --- | --- |
| Inherit texture | A file that already behaves correctly in Blockbench | The texture's own render mode |
| Opaque | A solid surface | Transparent holes will close |
| Cutout | Sharp edges on leaves, hair or flowers | The card shows between petals, not through them |
| Transparent | Glass or partial opacity | Overlapping faces can sort differently as you orbit |
| Additive | Light effects over a dark surface | A dark part of the texture won't cover the background |

If the flower looks right but casts a rectangle, check the texture assignment, alpha mode and **Cast Shadows** on the object and the light. Temporarily remove outlines, Bloom and rim lighting to inspect the shadow alone. A cutout surface and a glowing edge aren't the same thing.

For a graphic outline, compare **Toon Outline · Classic** and **Toon Outline · Lightflow**. In **Outline Mode**, **Texture Alpha** follows a cutout, while **Geometry Extrusion** follows the mesh and **Textured Extrusion** keeps texture color. Set **Thickness (px)** while looking through the final frame.

## Light only the painted detail

Give a lantern window or a stripe on the box its own texture. On a material that supports emission, use **Emission map** or [paint the emission channel](WORKFLOWS.md#texture-modes-and-flipbooks). Keep the surrounding pixels black in the emission mask. In low light, the painted detail should remain readable while the frame around it goes dark.

Turn **Bloom** on in Studio Render only after the bright shape is right. Bloom spreads bright pixels. If the ground beside the lantern should be lit, put a small point light there too. Save one sample without Bloom to check that the texture is still sharp.

### Which map goes where?

- **Color texture** supplies the paint. Leave it at **Use object texture** when different faces already use different artwork.
- **Normal map** changes how light catches surface detail. **Height map** supplies height information to materials that use it. Neither adds geometry. **Occlusion map** is for local darkening.
- **Metallic / roughness** uses red for metal and **green for roughness**. A painted **MER** texture uses red for metal, **green for emission** and blue for roughness. Plugging MER into the two-channel slot can make your glowing pixels look rough instead.
- For a pattern on a long wall, try **Auto Tile** at element or face scope. Inspect the seams at corners. Check for a global Auto Tile setting too.

## Keep the shadow, lose the floor

1. Save another copy of the project. Assign **Shadow Catcher** to **Floor**, not to the block. Leave the block and light casting shadows. Look for contact at the base.
2. Hide any solid backdrop. Disable the sky and the ground guide. In **Studio Render**, select **Background → Transparent**.
3. Render a small PNG. View it over both a light and a dark color. You want the box and its contact shadow without a rectangle. A checkerboard in the preview alone doesn't prove the file has alpha.
4. If the floor is still visible, select it and check its element and face assignments. If the shadow disappears too, put the regular opaque floor back briefly and check the light.

[Build your own material](MATERIAL_STUDIO.md) · [Paint PBR channels](WORKFLOWS.md#texture-modes-and-flipbooks) · [Frame and export](WORKFLOWS.md#frame-and-export)

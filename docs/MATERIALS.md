# <img src="../assets/readme/0.2.0/brand/icons/shader-architect.png" width="26" alt=""> Give one face a different finish

[Manual](README.md) · [Material Studio](MATERIAL_STUDIO.md) · [Shader Graph](GRAPH.md)

In **Render → Material**, you can turn off lighting on a wing or remove bevel from the body without changing the rest of the bee. If you see **Override Scope**, you're in the right place. **More modes → Material** opens [Material Studio](MATERIAL_STUDIO.md), where you make the finish rather than assign it.

**Needs:** Light Manager and Shader Architect. Use any textured model with separately selectable parts for the bee exercises, or the [first-render model](FIRST_RENDER.md) for the box.

[Change the bee](#make-a-material-override-on-the-bee) · [Make it glow](#light-only-the-painted-detail) · [Keep a shadow on a transparent background](#keep-the-shadow-lose-the-floor)

## Pick the right level

| Change | Open | What it affects |
| --- | --- | --- |
| The starting look of the whole scene | Viewport → **World Render Mode** | Objects that inherit the world material |
| One object, several objects, or one cube face | **Render → Material** | The selection at the chosen scope |
| The recipe for a new material | **More modes → Material** | [Material Studio](MATERIAL_STUDIO.md), where you edit the material itself |
| A material built with nodes | **More modes → Shader Graph** | [Visual Shader Graph](GRAPH.md), where you edit the graph that makes it |
| A linked character's gloves | Right-click the linked group → **Material override** | [The group on that copy](SCENE_LINKS.md#pose-a-player) |

An **override** is a named set of material settings in this project. Several cubes can share one. The material on a particular face wins over the element's material. The element's material wins over the world. Think **face → element → world** when you trace a color that won't change.

| Save this | When you want to keep |
| --- | --- |
| **.sami** | Override settings to apply in another project |
| **.samat** | The material itself, editable in [Material Studio](MATERIAL_STUDIO.md) |
| **.lfsg** | The editable nodes in [Visual Shader Graph](GRAPH.md) |

## Make a material override on the bee

I'll change the right wing first. The left wing and the body are the controls for the comparison: if either changes when I create the override, I've selected too much or used the world material by mistake.

### 1. Select the piece, not the whole bee

Save a copy of the project. In **Render**, open **Material** beside **Environment** (or press **Ctrl+Alt+2**). In the Outliner, expand the right wing group and select the wing element inside it. Set the scope to **Object**. **Global Material** means this element is still using the world's material; **Mixed** means your selection has more than one assignment.

### 2. Create a wing override

Click **Create Override**. Choose **Lightflow** as **Base Material** and enter **Wing membrane** for **Instance Name**. Keep **Color texture** set to **Use object texture**. This creates an assignment for the selected element, not a new texture and not a change to the world.

![Create Override for the selected right wing, with Lightflow as the base and Wing membrane as the instance name.](../assets/readme/0.2.0/release-media/materials/bee-overrides/bee-01-create-override.webp)

### 3. Keep the wing's holes

Under **Look → Surface**, set **Alpha Mode** to **Cutout**. Look through the gaps from an angle. Only the opaque pixels of the existing wing texture should be drawn, while the bee's body keeps its own look.

![The bee's right wing selected. Wing membrane applies Cutout to one element, while the buttons above can target a single face.](../assets/readme/0.2.0/release-media/demos/material-panel-frame-cube.webp)

### 4. Make one piece unshaded

With **Wing membrane** still selected, open **Light → Lighting** and turn off **Affected by Light**. The wing keeps its texture and alpha, but the scene lights and face shading no longer darken or tint it. Check the other wing: it shouldn't change. This isn't emission; it doesn't light nearby objects. If the toggle is missing, use a base that exposes it, such as Lightflow, and clear any Material search or filter first.

![Wing membrane selected with Affected by Light enabled.](../assets/readme/0.2.0/release-media/materials/bee-overrides/bee-wing-light-on.webp)

![Only Wing membrane is assigned to the selected right wing; Affected by Light is off in the Lighting folder.](../assets/readme/0.2.0/release-media/materials/bee-overrides/bee-02-unshaded-wing.webp)

The two wing views show the switch on and off. The wing is thin: compare the setting itself before looking for a change in brightness.

### 5. Turn off bevel on a different piece

For this comparison, use **Rendercraft** as the world material. Select only the bee's body and create a separate **Rendercraft** override. Name it **Crisp body**. Open **Effects** and turn off the switch on the **Bevel** row. Leave **Rim** alone. Compare the body's edges with other pieces that still inherit Rendercraft. This stops the shaded bevel highlight; it doesn't change the mesh, turn off lighting or disable the wing cutout.

![Body selected in the Material panel with Bevel enabled.](../assets/readme/0.2.0/release-media/materials/bee-overrides/bee-body-bevel-on.webp)

![The body has its own Rendercraft override, Crisp body, with Bevel off and Rim still enabled.](../assets/readme/0.2.0/release-media/materials/bee-overrides/bee-03-no-bevel.webp)

Both body views use the same shape. Look along the rim; the switch changes the shaded edge, not the silhouette.

### 6. Give your overrides recognizable labels

Open the override menu (**⋯**), then the **⋯** beside **Wing membrane**. Try **Change Icon...** or **Marker Color**. A marker helps me find the wing again without tinting the surface. In the last screenshot I renamed the same override **Sunlit silk**. The flower and yellow marker only label the menu entry.

<a id="give-two-objects-the-same-look-then-change-just-one"></a>

![The override menu lists Rename, Change Icon and Marker Color for Wing membrane.](../assets/readme/0.2.0/release-media/materials/bee-overrides/bee-04-override-menu.webp)

![The icon picker is open on the flower icon.](../assets/readme/0.2.0/release-media/materials/bee-overrides/bee-05-icon-picker.webp)

![The marker color palette is open for the renamed wing material, Sunlit silk.](../assets/readme/0.2.0/release-media/materials/bee-overrides/bee-06-marker-color.webp)

### Reuse, isolate, or remove the assignment

- **Reuse:** Select another element and choose **Wing membrane** (or **Sunlit silk** if you renamed it) from the override selector. Both users of that override now follow edits to it.
- **Isolate:** If only the second element should change, **Duplicate** the override, name the copy and assign that copy to the second element before editing.
- **One face:** Use **U** (*Up*) or **N**, **S**, **E**, **W**, **D** in the scope row. Those are the cube's local faces, not the screen directions. At face scope, choose **Element Material** to remove just that face's assignment.
- **One object:** With **Object** selected, choose **Global Material** to let this element follow the world again. Any explicit face overrides still win. **Delete Override** is different: it removes that override from every place that uses it.
- **Take it to another project:** **Export Override** and **Import Override** move settings as a `.sami`. Bring any custom base material or textures it needs, then verify the assignments in the new project.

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

Pick one source for the glow. Try it with **Bloom** off first so you can see exactly which pixels are emitting.

| I want to light up… | Use |
| --- | --- |
| The whole visible surface in its painted colors | [Texture Emit](#make-the-bee-glow-with-a-material-override) |
| A stripe or eyes in their painted colors | [MER's green channel](#paint-a-glow-mask-in-the-mer-texture) |
| A detail in a different color from the paint | [An RGB emission map](#give-the-glow-its-own-color) |
| Pixels marked with partial alpha in the source texture | [The texture's Emissive render mode](#use-the-textures-emissive-render-mode) |

### Make the bee glow with a material override

1. Start from a fresh copy of the bee. If **Crisp body** is already assigned, use **⋯ → New Override...** instead of changing its base. In **Render → Material**, select the bee's **Body shell**, not its group or wings. Set the scope to **Object**, make an override based on **Lightflow**, and name it **Honeylight**.
2. In **Look → Surface → Emission**, turn on **Texture Emit**. Leave **Color texture** inherited so the material emits the colors already painted on the model.
3. Raise **Emit Power** from `0` to `2.4` with the camera held still. The body brightens; the wings and antennae keep their own materials. [Download the Honeylight override](presets/honeylight.sami) and assign it to the part you want to glow.

The other routes below are for when just a few pixels should glow. You don’t need to stack them.

| Emit Power 0 | Emit Power 2.4 |
| --- | --- |
| ![Bee with Honeylight assigned only to Body shell and Emit Power at zero.](../assets/readme/0.2.0/release-media/materials/bee-emission/bee-emit-off.webp) | ![The same bee with Texture Emit on and Emit Power at 2.4.](../assets/readme/0.2.0/release-media/materials/bee-emission/bee-emit-on.webp) |

### Paint a glow mask in the MER texture

In **Paint → Textures**, select the color texture and **Set up PBR channels**. Set **Paint Channel** to **Emission · G** and paint the stripe and the eye details. Green is the *amount* of emission, not its visible color: the stripe still glows honey-gold, and the eyes stay blue. Leave **G = 0** elsewhere. Red is metal and blue is roughness; don't connect this packed MER file to a two-channel metallic/roughness slot, where green means roughness.

Back in **Render**, turn **Texture Emit** off so the whole body doesn't emit. Keep any constant **Emit Color** black. With the MER set linked to the color texture, raise **Emit Power** and compare the stripe against the unpainted part of the body.

| Paint the green channel | Check the result in Render |
| --- | --- |
| ![Paint shows the bee MER texture with Emission G selected and only the stripe and eye details painted.](../assets/readme/0.2.0/release-media/materials/bee-emission/bee-mer-paint.webp) | ![The bee in Render with Texture Emit off, using just the MER mask to brighten the stripe and eye details.](../assets/readme/0.2.0/release-media/materials/bee-emission/bee-mer-result.webp) |

### Give the glow its own color

Clear the previous MER emission or set its green channel to zero. MER and RGB emission can add together. For a separate RGB **Emission map**, make a PNG with the same UV layout as the bee. Leave non-emitting pixels black, and paint the stripe and eyes the colors you want them to emit. Assign the PNG in **Material → Textures → Emission map**, then raise **Emit Power** with **Texture Emit** off. The bee keeps its original base texture.

![The Honey stripe map is assigned in the Material panel; the stripe and eyes glow independently of the base texture.](../assets/readme/0.2.0/release-media/materials/bee-emission/bee-emit-map.webp)

### Use the texture's Emissive render mode

For the Minecraft-style alpha workflow, duplicate the color texture first and assign that copy to the body. Clear any separate emission map. Leave normal pixels at **alpha 255**, use partial alpha on the pixels that should glow (try **alpha 64**), and leave empty pixels at **alpha 0**. In the texture's properties, choose **Render Mode → Emissive**. Leave the material's **Alpha Mode** at **Inherit texture** and set **Emit Power** back to `0` with **Texture Emit** off. The texture mode controls the glow here.

In this mode a partially transparent pixel stores **emission**, not see-through coverage. A surviving pixel glows more as its alpha falls; a fully transparent pixel is still a hole. If you need *actual* translucency and glow on the same surface, keep alpha for coverage in a normal texture and use MER or a separate emission map for the glow.

Check the painted pixels first with **Bloom** off. To add a halo, switch back to the ordinary color texture. Clear MER emission, assign the RGB emission map and leave Texture Emit off. In **Studio Render → Render Settings → Image**, enable **Bloom** and **Viewport Bloom Preview**. Here, the stripe and eyes use a separate emission map with **Emit Power 3.2** and **Bloom Strength 0.68**. Use viewport preview to dial it in without washing out the dark stripes. Neither emission nor Bloom lights nearby objects on its own. Add a point light if you want the bee to light up what's next to it. For the paint tools, see [Texture modes and flipbooks](WORKFLOWS.md#texture-modes-and-flipbooks).

| Texture properties | Result with native emissive alpha |
| --- | --- |
| ![The duplicated bee color texture set to Emissive in its Render Mode dropdown.](../assets/readme/0.2.0/release-media/materials/bee-emission/bee-alpha-mode.webp) | ![The bee using the source texture's Emissive render mode, with the material's Texture Emit switched off.](../assets/readme/0.2.0/release-media/materials/bee-emission/bee-alpha-result.webp) |

![The bee in Blockbench with a gold halo over the glowing stripe and cyan light around the eyes.](../assets/readme/0.2.0/release-media/materials/bee-emission/bee-bloom-stripe.webp)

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

![A Minecraft character outlined in white casts a soft shadow on a turquoise background. Shadow Catcher is open in the Material panel.](../assets/readme/0.2.0/release-media/materials/shadow-catcher-outline-ford-wells.webp)

[Build your own material](MATERIAL_STUDIO.md) · [Paint PBR channels](WORKFLOWS.md#texture-modes-and-flipbooks) · [Frame and export](WORKFLOWS.md#frame-and-export)

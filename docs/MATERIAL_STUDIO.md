# <img src="../assets/readme/0.2.0/brand/icons/shader-architect.png" width="26" alt=""> Make a material you can use again

[Manual](README.md) · [Change one surface](MATERIALS.md) · [Use nodes instead](GRAPH.md)

**Needs:** Light Manager, Shader Architect and an open project. Beside **Render**, choose **More modes → Material**. If you see **Override Scope**, that's [the panel for assigning materials](MATERIALS.md), not the studio for making them.

We'll make a blue version of Classic, try it on one model and put the old world material back. You don't need code for that. The optional last exercise adds a brightness slider you can drag right in the material.

[Try a study](#three-material-studies-to-try) · [Make a copy](#make-a-copy-and-see-it-under-light) · [Add a slider](#put-a-dimmer-on-the-material)

## Three material studies to try

Import a preset on a model you already have. You don't need the pack, font or model shown in its example.

1. In **More modes → Material**, open **Choose material**, import the preset, then **Compile** and **Save**.
2. In **Appearance**, keep the preview steady and change one control at a time.
3. Back in **Render → Material**, select your model and create an override using the saved preset as its **Base Material**. Leave the world material alone.

### Lead the eye with backlit glass

[Get Amber Glass](presets/amber-glass.samat). Use it as the brightest surface in an entryway, lantern enclosure or display wall. Try **Backlight** at 0.04 and 0.95 on just the windows. Watch the door, lanterns and roof as the panes brighten: the rest of the house keeps exactly the same light.

Start with **Backlight** around 0.5. Raise it until you can pick out the warm panes at thumbnail size. **Motifs per block** switches between one and two repeats per 16-unit block. The amber diamonds, dark leading and small steps in the glass follow the same model-space texel grid as the 16px blocks around them. **Lead width** changes in whole texels. It's an opaque backlit finish, not transparent glass. If a floor or hand should catch the light, place a real light nearby.

| Backlight at 0.04 | Backlight at 0.95 |
| --- | --- |
| ![Three gable windows at dusk in Rustic Lakeside Village with Backlight at 0.04.](../assets/readme/0.2.0/release-media/demos/studies/amber-dim.webp) | ![The same gable windows at Backlight 0.95; the roof, lanterns and entrance have not changed.](../assets/readme/0.2.0/release-media/demos/studies/amber-lit.webp) |

### Make the metal read without recoloring the chest

[Get Copper Glaze](presets/copper-glaze.samat). On **Chest Minecart**, the finish goes on the five cart pieces, not the three pieces of the chest. This version keeps the original rivets, wheels and transparency; the oxide spreads a whole texture pixel at a time.

1. Import two equal-size square copper tiles from your own resource pack. Under **Render → Material → Textures**, set **Clean copper** and **Oxidized copper**. Leave **Color texture** on **Use object texture** so the material can keep the details painted on the cart.
2. Under **Look**, set **Copper tile pixels** to the textures' width (16 here). Leave **Palette tint** at zero to keep their colors. With no tiles assigned, the preset uses the editable color swatches instead.
3. Try **Patina** at 0.30, then 0.68. Step close enough to see the edge of a stain: it should line up with the original paint, not pass through a single pixel. **Edge breakup** roughens the transition; **Tone steps** changes shading bands, not the size of the pixels.

No resource-pack textures are included in the material file. This is a stylized color and opacity treatment, not a reflection pass.

![Material Textures on the cart, with its own texture as the color map and clean and oxidized copper assigned in separate slots.](../assets/readme/0.2.0/release-media/demos/studies/copper-textures.webp)

| Patina at 0.30 | Patina at 0.68 |
| --- | --- |
| ![The original cart with mostly clean copper, a few oxidized patches, and the unchanged wooden chest.](../assets/readme/0.2.0/release-media/demos/studies/copper-three.webp) | ![The same cart and camera with more oxidized copper and the same unmodified chest.](../assets/readme/0.2.0/release-media/demos/studies/copper-nine.webp) |

### Print a portrait in two inks

[Get Sunday Press](presets/sunday-press.samat). **Before saving a Skin project**, keep the .samat so you can reapply it after reopening. A generic-model copy can keep the assignments. Compare the painted skin with the print from the same camera and pose. [Ink on Paper](presets/ink-on-paper.samat) is the earlier version of this material.

Keep **Use texture** on to preserve the painted values. Start at **Ink spread 0.44**. Set **Warmth** to zero for a one-ink print, or raise it to bring the warm plate back. **Print detail** reveals dots, cuts and grain; **Print scale** changes their size on the model. The material respects the painted cutouts. Blockbench's Skin format recreates its parts on reopen: keep the .samat and reapply it after reopening a skin model, or work on a generic-model copy when you need the assignments to persist.

| Original texture | Sunday Press |
| --- | --- |
| ![Ford Wells in the Farewell Wave pose and original Formal skin.](../assets/readme/0.2.0/release-media/demos/studies/ink-source.webp) | ![The same pose in Sunday Press: warm dotted ink on the face, dark hatching on the vest and visible sleeve stripes.](../assets/readme/0.2.0/release-media/demos/studies/ink-print.webp) |

## Make a copy and see it under light

**Project viewport** and **Material preview** are two different views. In Project viewport the scene keeps its saved look. Return to Material preview to test the draft on a sample. Use **Test in project** only when you want the saved material to drive the world temporarily.

1. Open **Choose material** next to the name. Select **Classic Shader**. Built-ins are **Read-only**. You can select and copy their code. To make changes, open the same menu and choose **Create copy**. Name it **Blue enamel**. Click the icon beside the name if you'd like to change it.
2. In **Appearance**, search for **Light Tint** and set a light blue such as `#A8D5FF`. If a setting is missing, clear **Search exposed controls**, check **Advanced**, and look for a switch on the section heading. A disabled section won't unfold until it's on.
3. Under **Preview shape**, start with **Cube**. Orbit to compare the light and dark sides. Use **Plane** for a flat texture or a cutout and **Sphere** to inspect a highlight on a curved surface. **Reset orbit** brings the sample back.
4. In **Preview lighting**, try **Test lights**, **Art Key** and **Shadows** individually. These switches belong to the preview. A shader has to use a lighting feature for you to see a difference. Classic won't turn into a reflective metal when you turn on a light.
5. Use **Compile** and check the status. **Live** can refresh as you edit. When the blue tint is right, choose **Save** or press **Ctrl+S** in the editor. Save the project separately.

**New material** starts from Classic. **Create copy** starts from whatever you selected, including its current edits. If the selected material came from a graph, a copy is a separate material. [Keep the graph](GRAPH.md) to edit its nodes again.

## Try it in the scene

Open **Choose material → Test in project**. The world now uses the saved material. If it says **Test saved version in project**, the latest draft isn't what you'll see. Save it first if that's the one you want.

Look at an object with **Global Material** and one with its own override. Only the first should pick up the new world look. Return to **More modes → Material**, then choose **Restore world material** in the same selector while the trial is active. Check the floor before saving the set.

Want the blue on just one prop? In **Render → Material**, [create an override](MATERIALS.md#a-porcelain-box-on-a-plain-floor) with your material as the base. In the world selector, custom materials and graphs have separate **Material Studio** and **Visual Shader Graph** groups. Empty groups aren't shown. A short list may not need a search field.

![Copper Glaze is open in Appearance. The Chest Minecart still has its original gray metal and wooden chest in the Project viewport.](../assets/readme/0.2.0/release-media/demos/material-mode-copper-draft.webp)

## Put a dimmer on the material

A **uniform** is a value a shader can read. Exposing it gives you a control so you don't need to edit the shader every time. This example works on the **Classic Shader copy** above. Don't replace the whole shader. Save the blue version first.

1. Open **Uniforms → Add uniform** (+). Enter `uFade`, choose `float`, and click **Add**. Set **Value** to `1`.
2. Under **Uniform settings**, turn on **Visible in panels**. Set **Range → Min** to `0`, **Max** to `1` and **Step** to `0.05`. Under **Translations** enter `en = Brightness`. A helpful **Description** is “Dims the paint without making it transparent.”
3. In **fragment.glsl**, use **Find in shader** to locate `uniform vec3 LIGHTCOLOR;`. Directly below it, on its own line, add:

   ```glsl
   uniform float uFade;
   ```

4. Find `gl_FragColor.rgb *= LIGHTCOLOR;`. Replace **that line only** with:

   ```glsl
   gl_FragColor.rgb *= LIGHTCOLOR * uFade;
   ```

5. Compile. On the **Appearance** tab, search **Brightness**. Compare `1` and `0.5` on an ordinary opaque, non-emissive texture. The paint should darken while the edge stays opaque. Set it back to `1` and save. This edit affects Classic's non-emissive branch. It isn't a global exposure dial.

**No change?** Turn off the test Art Key for this check. Make sure you copied **Classic Shader** and chose a regular, non-emissive texture. Use **Uniforms → Find declaration** on `uFade`. It must be declared once and used in the calculation. Adding an entry to the panel alone won't change a pixel. If those two original lines aren't in your shader, don't paste replacements into an unrelated material.

### Give each linked copy its own dimmer

In the **source** project assign the saved material to a test prop. In [Designer](DESIGNER.md), add a slider named **Brightness** with range 0–1, a 0.05 step and default 1. Bind the prop to **What changes → Material uniform**, enter `uFade` under **Uniform** and choose **Brightness** as the driver. Save the source.

Link the model twice in a separate Desktop scene. Set one copy to 0.4 and leave the other at 1. Check the result on the **linked copies**, not only Designer's preview. That binding needs a material that already contains a uniform with that exact name. If an unrelated local override hides it, return to **Inherit material** and try again.

## Which control do I need?

| What you're editing | In Uniforms |
| --- | --- |
| An amount, such as a light strength | `float`, with a useful range and step |
| An on/off choice | `bool` |
| A numbered choice | `int`. In **Options**, put one `value = label` per line. The shader must interpret the same numbers. |
| A tint | `color` and the color picker. Use a matching color input in the shader. |
| A direction or a pair of coordinates | `vec2`, `vec3` or `vec4`. Check each component. |
| A texture | `sampler2D` and the texture picker. Check the UVs on **Plane** and in the shot. |
| A matrix or a list | Edit the matrix cells, or use **Add item** and page through an array. Match the declaration, size and order. |

Use **Search uniforms** for long lists. **Native uniforms** and **Shader-provided** are for values the renderer supplies. Leave them alone unless you know the shader expects them. Changing a name or type in the list doesn't rewrite the GLSL in **vertex.glsl** or **fragment.glsl**. Update the declaration and every use.

## When the preview stops changing

- **Showing the last valid preview** means the visible sample belongs to an earlier successful compile. Open **Problems**, click **Go to line** where available, or hover an underlined error. Fix the first error and compile again. Don't judge new code from an old picture.
- **Find in shader → Toggle replace** reveals the second field. Use **Match case** and **Whole word** before replacing a name. Replace one occurrence first. The two shader tabs can contain different uses.
- **Shader options** are saved with the material. **Receive shadows** is separate from the test rig. **Screen access** and **Screen reflections (SSR)** rely on the project renderer and shader support. Check them in the actual scene with something worth reflecting.
- If the sample is too small, use **More room for code** or restore the split. Use **Edit** or **Render** on the normal mode bar to leave the workspace.

## Keep or share it

**Save** updates the material in use. Make a copy first if existing shots should keep their finish. The selector's **Discard draft** and **Delete material** have different consequences: deleting a saved material can break assignments and overrides.

Use **Export .samat** for an editable material or **Import .samat** to bring one in as a new draft. Compile and save after import. Send any required texture files separately with permission. Use **.sami** for an override and **.lfsg** for editable nodes. Neither is a finished image.

[Assign a face](MATERIALS.md#give-it-a-metal-lid) · [Design a reusable prop](DESIGNER.md) · [Export a PNG](FIRST_RENDER.md#save-the-png)

# Make a material you can use again

[Manual](README.md) · [Change one surface](MATERIALS.md) · [Use nodes instead](GRAPH.md)

**Light Manager + Shader Architect**. Open a project. On the mode bar beside **Render**, choose **More modes → Material**. This opens **Material Studio**. If you see **Override Scope** instead, you're in the Material panel in Render. That's the right place to *assign* a finish, not to make one.

We'll make a blue version of Classic, test it on a model and put the old world material back. The first part needs no code. The optional second part adds a single slider.

## Make a copy and see it under light

![Material Studio has the Pixel Frame fragment open beside the project viewport. The draft has not been applied to the scene.](../assets/readme/0.2.0/release-media/demos/material-studio-project.webp)

*An existing Pixel Frame draft open next to EYES ON TARGET. The right-hand side is Project viewport, not the draft applied to the shot.*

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

## Three material studies to try

These are editable Material Studio materials, shown on copies of existing Lightflow models. Each pair uses the same camera. No pack, font or model files are needed to import a preset. Bring your own model.

Open **More modes → Material**. In **Choose material**, import the `.samat`, then **Compile** and **Save**. Use **Appearance** to change the controls below. To see the finish in your shot, return to **Render → Material**, select the object and make an override with the saved material as its **Base Material**. Leave the world material alone.

### Lead the eye with backlit glass

[Get Amber Glass](presets/amber-glass.samat). Use it as the brightest surface in an entryway, lantern enclosure or display wall. In **Frame Cube**, the pattern stays sharp as the warm panes get brighter.

| Backlight near zero | Backlight at 0.95 |
| --- | --- |
| ![Amber and green glass panes, seen from the same angle with low backlight.](../assets/readme/0.2.0/release-media/demos/studies/amber-dim.webp) | ![The same glass with brighter panes and dark lead lines.](../assets/readme/0.2.0/release-media/demos/studies/amber-lit.webp) |

Start with **Backlight** around 0.5. Raise it until you can pick out the warm panes at thumbnail size. Change **Mullions** to resize the repeat, or **Lead width** to keep the lines legible farther away. It's an opaque backlit finish, not transparent glass. If a floor or hand should catch the light, place a real light nearby.

### Make the metal read without recoloring the chest

[Get Copper Glaze](presets/copper-glaze.samat). On **Chest Minecart**, the finish goes on the five cart pieces, not the three pieces of the chest. An older cart can look worn without losing its original chest color or silhouette.

| Nine tone steps | Three tone steps |
| --- | --- |
| ![Copper and patina on the cart with nine tonal bands.](../assets/readme/0.2.0/release-media/demos/studies/copper-nine.webp) | ![The same cart with three broader tonal bands. The wooden chest still uses its own material.](../assets/readme/0.2.0/release-media/demos/studies/copper-three.webp) |

Use **Patina** to decide how much you see. Try **Tone steps** at 3 and 9 at the intended output size. If the grain becomes the first thing you notice, lower **Dither**. The banding and color are stylized; this preset isn't a metallic/roughness map or a reflection pass.

### Pull a character into two values

[Get Ink on Paper](presets/ink-on-paper.samat). Make a character read like an illustration rather than an unlit black silhouette. This study compares the original painted skin with the ink version on **Ford Wells**.

| Original texture | Ink treatment |
| --- | --- |
| ![Ford Wells in the authored pose and Formal skin texture.](../assets/readme/0.2.0/release-media/demos/studies/ink-source.webp) | ![The same pose as a two-tone ink-and-paper study, preserving facial and costume accents.](../assets/readme/0.2.0/release-media/demos/studies/ink-print.webp) |

Start with **Use texture** on, **Ink spread** near 0.43 and low **Dry edge**. Check the eyes and the gap at the elbows before adding grain. If the eye disappears, lower **Ink spread** or choose **Paper** and **Ink** colors with more separation. Leave **Use texture** off for an unpainted prop. This is an illustrated value treatment, not a light or cast-shadow replacement. Blockbench's Skin format recreates its parts on reopen: keep the .samat and reapply it after reopening a skin model, or work on a generic-model copy when you need the assignments to persist.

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

![The Uniforms tab lists the inputs to Pixel Frame. The captured scene is in Project viewport mode and is unchanged.](../assets/readme/0.2.0/release-media/demos/material-studio-uniforms.webp)

*The real Pixel Frame material has color, number, texture and switch uniforms. Select an input to see its value and Uniform settings.*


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

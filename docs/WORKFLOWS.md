# <img src="../assets/readme/0.2.0/brand/icons/main.png" width="26" alt=""> From test cube to finished shot

Start with a copy of [Plinth.bbmodel from your first render](FIRST_RENDER.md) and the five [essentials](INSTALLATION.md). Use the same set to soften a shadow, compare material looks, catch dust in a beam and export a square image with a title. Each exercise can start from that first file. For the animation exercises, check that your project supports **Animate**.

[Lights](#lights-and-shadows) · [Materials](#materials) · [Paint](#texture-modes-and-flipbooks) · [Sky](#sky-and-fog) · [Particles](#rays-and-particles) · [Output](#frame-and-export) · [Titles](#scene-text)

[Cut a film in Animate](CINEMA_WORKSPACE.md)

## Find your way around Render

Keep **Edit** for geometry and UVs. In **Render**, pick something in the viewport or Outliner to bring up its inspector. Use **Edit → Create in scene** to add an object. The arrow beside the Outliner bulb opens the same creation choices. I'll call it **Create in scene** below.

- With the panels docked on the left, **Ctrl+Alt+1**, **2** and **3** (keep both modifiers down) open **Environment**, **Material** and **Output** respectively. Use **Ctrl+Shift+F** for **Find setting**. In panels with **Favorites**, right-click a property to pin it. If a control seems to have vanished, clear the search and filters and check whether its parent effect is on.
- **View → Lightflow viewport → Lightflow workspace layout** lets you apply or restore the layout. Use **Wide canvas** to tuck the sidebars away. **Viewport helpers → Clean preview** hides editing guides. Switch back to **Contextual** to work with the handles again.
- In **Edit**, **Transform → Free Move From View** (**Shift+G**) moves a selection parallel to the screen. Constrain it with **X**, **Y** or **Z**. **Shift** and **Ctrl/Cmd** change snapping. For a wall of cubes, try **Transform → Minecraft Block Snap**. Its arrow lets you choose movement, resizing, step size (16 units per Minecraft block) and alignment to the global grid. Turn it off before nudging a small prop.
- The viewport's **Brightness** affects Blockbench globally. **FOV** is project-specific. I use **Exposure** for the picture and leave my editor brightness alone. Switch off **Grid** and **Ground Plane** to see which floor you actually modeled.

## Lights and shadows

**Goal ·** Keep the shadow crisp under Block and soften just the far end. Start with the directional light from the first render and the **Lightflow** material.

1. Select the light. In **Shadows**, change **Shadow Style** from **Crisp (AA)** to **Distance**. Increase **Source Size** gradually. Look where the block touches the floor, then look at the shadow of the top corner. The corner should soften first. Compare **Artistic** with **Blur Radius** for an even blur, or **Classic** for the older filter.
2. Move the key lower and to one side. The target stays put. Right-click the light for **Move aim target** or **Aim target position**. To aim at a new prop, select one light and the prop together and use **Aim at selection**. This picks a point. To rotate by hand again, use **Release aim target**.
3. Choose **Create in scene → Add Point Light**. Move it above the dark side, reduce **Intensity** until you can barely see its contribution and turn off its **Cast Shadows**. Toggle its eye in the Outliner. You should see detail come back without a second shadow. If the cube goes flat, back off the fill. For a tighter pool, use **Add Spot Light** and adjust **Cone Angle**, **Penumbra** and **Distance** with **Edit Light Gizmos**.
4. Select the key, choose **Tools → Diagnostics → Light Contribution Probe**, then click a point on the floor. Try the shadow and the lit side separately. The probe can flag an occluder or a point outside the cone. **Esc** cancels. Judge the final color in the image.

### If the shadow breaks

- Select the light and the geometry it should cover. Right-click the light for **Fit Lights to Selection**. For a directional, try **Fit shadows to scene** for a changing set or **Lock shadow region** to hold coverage in world space. Managed coverage can lock the manual near/far controls.
- In **Shadow bounds & quality**, start with tight coverage. For close-ups try **Camera Shadow Detail → Balanced** and reduce **Camera Detail Range**. The active Environment sun gets priority over another directional. Increase **Studio Shadow Size** for the still before spending the same amount on the viewport (compact controls read **View** and **Studio**).
- If the surface speckles, check **Auto Normal Bias** before touching **Bias**. A small negative adjustment can help. Back it off if the shadow starts floating. For contact darkening, right-click **Occlusion** in the viewport or use **Shift+F10** on it. Start with a small radius and compare with AO off.

### A light just for the edge

Choose **Create in scene → Add Art Key**. An Art Key lets you light an edge independently of the main light. Start in Rendercraft with the material's Glow / Rim enabled.

1. Put the center of the subject inside the influence box. Choose **Glow point** for a local accent and adjust **Radius**. Use **Direction** for light coming from one side. If the floor catches it too, choose **Included only** and include Block under **Include / exclude elements**.
2. Set **Rim width (%)** to 100 for the material's width. Change it on this key alone. Watch one bright edge at the final camera distance: **width** changes its thickness, **Glow / Rim strength** changes its brightness, and the point's **Radius** changes how far it reaches.
3. Try **Edge lighting → Continuous** where the bright strip seems to stop at a corner. It lights a shared edge from one angle on both faces. Compare **Classic** from the same camera. This changes how the edge reads, not what casts a shadow.
4. Try a second narrow key in another color. Toggle each one in the Outliner to check its contribution. Up to eight keys can affect one object. For placement in compatible Classic or Textured views, use **Settings → Lightflow → Preview Key Lights and Glow Rim**. Return to Rendercraft for the final check.

A negative **Intensity** on an ordinary light darkens its volume. Try black for neutral shade and a color for a tinted shadow. For a moving lamp, select the light and an armature bone and use **Link to Selected Bone**. In **Animate**, key position, rotation, color or intensity. [Export animations (Lightflow JSON)](ANIMATION_JSON.md) carries animation tracks. The receiving project needs matching objects, rigs, plugins and media.

## Materials

[Render → Material](MATERIALS.md) assigns a finish to a selection. [More modes → Material](MATERIAL_STUDIO.md) opens Material Studio to edit the finish itself. [Visual Shader Graph](GRAPH.md) (Beta) builds it with nodes. Here we're choosing the look under the same lighting.

**Goal ·** Round the light on the cube's edges while keeping the floor plain. Keep the first camera and key fixed.

1. Compare these choices in **World Render Mode**. Watch the same top corner in each. Switching Blockbench to **Textured** is useful while editing. Return to **Lightflow** view to judge the shot.

   | Material | What I look at first |
   | --- | --- |
   | Classic Shader | Do the colors and UVs read cleanly? |
   | Lightflow | Does the cast shadow help? Toggle **Shadows** before changing the light. Try **Pixel Shadows** for stepped shading. |
   | CineFlow | Watch the width of the highlight as you change **Roughness**. |
   | Vibrant Visuals (PBR) | Compare the surface in sun and shade with Environment active. This is an interpretation of the look. |
   | Rendercraft | Check the bright bevel, the broad face gradient and the silhouette separately. |

2. Return to **Lightflow**. Follow [A porcelain box on a plain floor](MATERIALS.md#a-porcelain-box-on-a-plain-floor) to give only Block a Rendercraft finish named `Porcelain`. Leave the floor on Lightflow so you can see the difference in one shot.
3. Adjust **Bevel Width** until you can see the bright edge without losing the flat center. Orbit to check the silhouette. The bevel shades the surface, so a sharp geometric corner stays sharp in profile. Try **Connected Clip** where two blocks meet. For **Texture Relief**, paint a contrasting stripe first. Tune **Relief Edge** to pick up the stripe and **Relief Power** to control the response. A solid fill gives relief very little to work with.
4. [Give the box a metal lid](MATERIALS.md#give-it-a-metal-lid) to compare two finishes on one object. Return the face to **Element Material** to inherit again. If another object changes too, it may share the override; duplicate it from **···** and assign the copy before editing.

### Useful variations

- **Material Overrides** organizes names, icons, colors, assignments and base materials. Try **Apply Preset** on a copy. **Export Override** and **Import Override** exchange `.sami` settings. Keep any custom base shader and maps with them. Save the project as `.bbmodel`.
- For a graphic silhouette, make a **Toon Outline · Classic** or **Toon Outline · Lightflow** override. Compare **Texture Alpha** for cutouts with **Geometry Extrusion** and **Textured Extrusion**. Test **Thickness (px)** at the final framing. **Use Key Light Color** tints the ink.
- For a sticker, give Floor the **Shadow Catcher** override. Disable the sky and ground guide and choose **Transparent** in Studio. Check the PNG over a colored background. If you get a rectangle, verify Floor's assignment and remove any opaque backdrop. Keep Block's **Cast Shadows** enabled.
- In **More modes → Material**, choose **Create copy** before editing a built-in. Try **Appearance** first. Give other artists only the controls they need in **Uniforms**. [Try a blue tint and a dimmer](MATERIAL_STUDIO.md). To compare the cost in the project, use **Tools → Diagnostics → Render Performance**.

## Texture modes and flipbooks

For a full comparison of **Texture Emit**, packed MER, a separate emission map and emissive alpha, see [Light only the painted detail](MATERIALS.md#light-only-the-painted-detail).

**Try a glowing stripe.** Give Block its own color texture so you don't paint the floor. Choose CineFlow, then **Paint → Textures → Set up PBR channels** with the color texture selected. Under **Paint channel** choose **Emission · G** and paint a short bright stripe. Compare it with the surrounding surface in low light. Turn on Studio **Bloom** to give the stripe a halo. If the whole object glows, check the texture's render mode and the green channel.

- **Metallic · R**, **Emission · G** and **Roughness · B** share one MER texture. Use the brush or eraser without layers for isolated edits, and **MER · RGB** for layers and other tools. **Normal** and **Height** use separate maps. The override's **Metallic / roughness** map uses red for metallic and **green for roughness**. Keep that two-channel map separate from MER.
- To compare native and Lightflow materials, switch the viewport to **Textured**, then choose **View → Lightflow viewport → Use Blockbench Materials in Textured**. Choose **View → Lightflow viewport → Restore Lightflow Classic in Textured** to switch back.
- Check the Blockbench texture's render mode first (including emissive, additive and layered textures). For a specific override, **Alpha Mode** can inherit or force opaque, cutout, transparent or additive behavior. Check overlapping transparent faces from the final camera. Use **Auto Tile** on an element or face to repeat by geometry. A global Auto Tile setting still applies across faces.
- For animation, first check the source texture's frame dimensions, order and timing in its own project. [Scene Links](SCENE_LINKS.md) handles supported animated strips on instances and [Terrain](TERRAIN.md) handles pack flipbooks. Studio holds animation during still capture so tiles agree. One PNG contains one moment.

**Check a flipbook on two copies.** Use a model format that supports animated textures. Paint two square frames stacked vertically, one with a lit window and one with it dark. Set the texture's frame size to one square and start texture playback. Confirm it blinks in the source before linking the saved project twice. Turn off **Animate textures** on just one linked root. That window should hold frame one while the other blinks. If both stay still, check the source's frame dimensions and playback first. [Instance controls](SCENE_LINKS.md#pose-a-player)

## Sky and fog

**Goal ·** Put distance between two identical blocks. Duplicate Block in **Edit**, shift the copy behind it and a little to one side, and extend the floor beneath both. Hide the hand-placed lights. Leave both blocks visible.

1. In **Render → Environment**, enable **Render Environment**. Under **Sky** use **Day/Night Cycle**, turn off **Animate Day Cycle** and set **Minecraft Time** to **6000**. In **Lighting**, enable **Sun / Moon Lighting** and check **Cast Shadows**. Rotate **Sun Path Rotation** until the foreground face catches the light.
2. Click **Compare A/B**. Keep the camera still, set **B time** to **12000**, and compare noon with sunset. **Keep B** adopts the alternative. Close to keep A. You can also change clouds and distance fog for B. I change one thing at a time or I end up liking the wrong sunset.
3. Under **Atmosphere**, enable **Minecraft Distance Fog**. Bring **End Distance** toward the camera until the far block recedes. Move **Start Distance** back out until the front block is clear. Lower **Maximum Opacity** if the far block disappears. Use **Distance Color Grading** to reduce distant saturation or contrast without adding more haze.
4. Turn the distance fog off to compare a local effect. Select only the rear cube, then use **Create in scene → Add Volume Domain**. It starts with **Soft Mist** and fits the selection. Raise **Amount** slowly. Use **Soft Edges** to hide the boundary and reduce **Darkness** if a dark box appears. Toggle the domain off and on. You want the far block to change while the near one stays readable.

### Sky controls worth keeping

- With a locked preset use **Create Editable Copy**. Edit the ground, horizon and zenith colors, or use **Use Timed Sky Gradients** and **Add Gradient at Time** for a custom cycle. **Manage Sky Presets** lets you import and export `.lfenv` skies. For a fixed background try **Solid Color** or six matched **Cubemap** faces.
- In **Atmosphere → Clouds**, compare **Cloud Shading** styles. **Vanilla Flat Faces** and **World Slabs** keep crisp shapes. **Rendercraft Beveled Faces** catches edges. **Vibrant Visuals Sculpted Faces**, **Silver Lining** and **Luminous Crown** change how light wraps around the sides and top. Use **Pause clouds here** to hold the composition. See [Vanilla resources](VANILLA_RESOURCES.md) for sky textures.
- In **Lighting → Shadows**, compare full-scene coverage with a **Fixed Shadow Region**. Use **Show Editable Shadow Box** to check coverage, **Sun Angular Size** for distance softness and **Studio Shadow Quality** for the final still. **Environment Bloom** shapes the response once Bloom is enabled in Studio.

#### Find the right cloud controls

Choose **Cloud Shading** in **Atmosphere → Clouds**, then open **Appearance**. These settings affect shading independently of the Vanilla, procedural, or custom cloud pattern.

| Profile | Start here |
| --- | --- |
| Vanilla Flat Faces | Set coverage and opacity first. Use a custom palette if the flat faces need separate colors. |
| World Slabs | Tune the face colors and contrast for a clean, matte silhouette. There is no rim or bevel to tune. |
| Rendercraft Beveled Faces | Adjust bevel width before edge light. A wider bevel changes the corner; more edge light does not make it wider. |
| Vibrant Visuals Sculpted Faces | Set optical edge width and fade together. Width is measured inward from the contour in cloud cells, not vertically through the cloud. |
| Silver Lining | Start with a narrow optical edge and adjust edge light against the sun. A broad edge softens the body instead of tracing the silhouette. |
| Luminous Crown | Choose **Light on top** or **Light underneath**, move **Midpoint**, adjust **Width**, then use **Smoothness** to blend from linear to the original soft curve. In **Custom Cloud Palette**, **Cloud Top Color** is the light color and **Cloud Bottom Color** is the shadow color, even after reversing the direction. |

For a shadow edge that disappears into the background, enable **Fade into sky**. This reveals the actual sky instead of trying to match its color by hand, and it works in either direction. Crown gradient controls apply to the entire layer. When cloud appearance is timed, edit endpoint colors at their time markers. Fog, time tint, and sky tint still affect the final colors.

## Rays and particles

**Goal ·** Cut a beam with the edge of the cube. Return to the plain set. Choose **Create in scene → Add Spot Light**, move it above the cube and aim across one corner onto the floor. Turn on **Cast Shadows**. Check that you can see the corner interrupt the pool of light.

1. Select the spot and choose **Tools → Mine Dust from Selected Spotlight** to fit dust to its cone. For a custom volume, use **Add Volume Domain → Starting Point → God Rays** and place the box across the cone. Enable **Receive Shadows**. Keep the lit part visible and the occluded part clear. If there's a solid cloud, reduce **Amount** before increasing **Light Scatter**.
2. For an individually placed shaft, hide the dust and try **Add God Ray** or right-click the light for **Create attached God Ray**. **Detach God Ray** lets you reposition it independently. Compare with **Stage Haze**, **Cinematic Dust** or **Cloud Volume** on a domain. Keep preview quality low while placing volumes.
3. Use **Create in scene → Add Particle Effect → Sparks**. Move the emitter just above Block and restart the particle preview. Try **Snow** or **Rain** for a wider shot. Select the emitter and use the viewport controls to **Play**, **Pause** or **Restart**. If it vanishes, check its own eye in the Outliner and the visibility of its parents. Separate a temporarily paused preview from an object hidden for the shot.

Use **Import .particle.json** for your own Bedrock effect and **Set Particle Texture** for a missing image. Check referenced child effects too. Adjust the emitter shape, motion, rate, lifetime and tint, or use **Edit JSON / Molang**. **Edit in Snowstorm** opens an external editor. Only send content you can share. Export and reimport the edited JSON. In **Animate**, use **Animated Properties → Add Particle Property Keyframe…** for emission, scale, Bloom or supported variables. Check a short sequence before relying on a particular expression or emitter.

## Frame and export

![The Render Frame surrounds the Lantern project in Blockbench, with the frame size at the top and the render toolbar at the bottom.](../assets/readme/0.2.0/release-media/demos/studio-render-frame-lantern.webp)

*Frame the subject before choosing resolution. The sliders beside Render open the settings for the shot.*

**Goal ·** Turn the landscape test into a square thumbnail. Open the original plinth, choose **File → Export → Studio Render** and use the toolbar on the frame.

1. Under **Aspect ratio**, choose a square. Enable **Rule of thirds** in the frame tools. Drag the size label to move the frame while keeping navigation inside it. Drag a corner with **Alt** to resize from center, **Ctrl** for a square or **Shift** to toggle the proportion lock. With the frame focused, arrows move it, **Shift+arrows** resize it and **Alt** gives single-pixel steps.
2. On the frame toolbar use **Camera Presets → Project presets → Save Current Camera...** and name the shot `Square`. Move the view a little, then recall `Square` from the preset menu. Verify the corners line up again. Save the `.bbmodel`. For matching a sketch, try **Match reference image** with the entire reference visible inside the active viewport.
3. Open **Render Settings**. Under **Camera & frame** choose **Capture Area → Render Frame**. Under **Image** turn on **Use Shading**. Set **Exposure** before **Contrast**, then adjust saturation, white balance and vignette. For glow, enable **Bloom** and **Viewport Bloom Preview**. Set the threshold high enough to leave the floor alone. Tune **Core Strength** before **Halo Radius**. Rendercraft's **Rim Halo** is separate.
4. Under **Output**, use **Custom** at **1024 × 1024**, **Draft · 1 sample**, **After Render → Open Preview**. Use **Check output** to catch a bad destination, a version mismatch or a size warning. It doesn't render or check disk space. Click **Render** and check the crop. If the result is rectangular, check the frame proportions, capture area and resolution scale.
5. Compare **Balanced · 4 samples** and save the PNG. Keep **Tile Size** on Auto to start. Studio limits an edge to 16,384 pixels and checks a 140-million-pixel total. Memory and canvas limits can be lower. Reducing samples helps with cost. Reducing output size helps with the final image buffer.

Check the label next to the output name before you change it. **File name · preset** belongs to the active shot. **File name · project** is used when no preset is active. If an older name is available, choose **Use previous name** to bring it into the current scope. Save the project to keep the change. To keep an earlier PNG, choose another name at the save prompt.

After you render, open **Reopen Last Render** from the frame toolbar's tools menu. This history belongs to the project. Keep the project and camera preset or shot name the same for revision **A/B**. Try **Clean master** when an overlay was captured and **Copy credits** if you filled in **Credits**. History is local and limited. Save the files you want. Other destinations include **Copy PNG** and **Load as Texture**.

**Two shots, two file names.** Set a name with the Square preset active, such as `box_square`. Save a different camera preset and give it a different output name, `box_detail`. Recall Square and check the name before rendering. Output names belong to the project or its active preset. **Use previous name** can bring back an older shared name where available. Check the destination folder too.

For compositing, select at least one mesh-bearing actor in the Outliner and use **File → Export → Export PNG Passes**. The ZIP contains `master.png`, `actors.png`, `depth.png` and `depth.json` with the depth decoding instructions. The mask and depth sample pixel centers. Compare edges against the antialiased master before cutting out a character.

### The lantern behind the logo

![Studio Render's image viewer shows a lantern on a checkerboard. Save Image is at bottom right, next to Copy Image.](../assets/readme/0.2.0/release-media/demos/studio-finished-png-lantern.webp)

*If you chose Open Preview instead of Save PNG, use Save Image here. This lantern is a transparency example; the plinth exercise uses HD and a solid background.*

I'd just come out of a debugging spiral getting shadows to land correctly on angled faces. I picked this little lantern on a whim, and that's where I got the idea for the Lightflow logo. I made the logo right here in Lightflow. :)

## Scene Text

*The original title of EYES ON TARGET, with its exact Minecraft TEN font restored. The font lives in the Blockbench profile, not inside the model.*

In the **Scene Text** inspector, use **Text** for the words, font and color, **Style** for effects and **Position** for placement. If a project opens in a fallback font, select the typeface you own or use **Tools → Resources → Font Library → Import font…** to restore the matching file. Keep the text editable when saving the project. A raster export contains the letters, not the font file.

**Goal ·** Give your square a title that stays put when the camera moves.

1. With Studio Render enabled, choose **Create in scene → Add text**. Type `BLOCK OF THE YEAR`. Select the element and open **Scene Text**. Set **Placement → 2D Overlay**.
2. Choose a top-left **Anchor**, use **Place** and drag the title inside the frame. Nudge it with the arrows, then choose **Done placing**. Try **Tracking (%)**, **Line height (%)**, **Outline** and a small **Glow**. Overlay position is relative to the frame and size follows its shorter side.
3. Orbit and check the title. It should stay where you placed it. Try **Plane** for a sign fixed in the world or **Billboard** to face the camera from a point in the scene. Render the overlay and save both versions from the viewer if you need a clean plate too.

**Make the lettering do some work.** Put a short destination on a wooden board using **Plane**. Give it a small gap from the board so the letters won't flicker. Compare that with a **Billboard** above a character: the name faces you when you orbit, the board turns away. For a title that must never move on screen, use **2D Overlay** instead.

**Choosing a font.** Open the font selector, type part of the name and check the style or source before picking it. Use the keyboard to move through matches. Two files with the same family name can render differently. Judge the longest line at the delivery size, not just in a large viewport.

**Missing font?** Imported fonts live in the local Blockbench profile. A Scene Bundle preserves the font reference, not the font file. Preview and export use Sans Serif until you restore it. Choose **Import font…** and select the original licensed TTF, OTF, WOFF or WOFF2 file (up to 4 MB). A different file with the same name won’t restore the reference. You can also manage faces in **Tools → Resources → Font Library**. For a label that changes per copy, see [Scene Links](SCENE_LINKS.md).

[Manual](README.md) · [Troubleshooting](TROUBLESHOOTING.md)

# Your first Lightflow render

[Manual](README.md) · [Install the essentials](INSTALLATION.md) · [A shadow is missing](TROUBLESHOOTING.md#light)

You'll save a **1920 × 1080 PNG** with one bright face, a darker side and a shadow touching the ground. Start with a tiny set so a problem is easy to spot. Bring your own model if you already have one. You'll need an opaque surface under it.

These instructions use Reframed. On the original preview, follow [the shorter route](#using-the-original-five). No Minecraft world, resource pack or separate renderer is needed.

## Build the set

1. Choose **File → New → Free Model**. In **Edit**, use **Add Cube** twice. Rename the two cubes **Floor** and **Block** in the Outliner.
2. Set **Floor** to position `−16, 0, −16` and size `32, 1, 32`. Set **Block** to position `−4, 1, −4` and size `8, 8, 8`. These are X, Y, Z values. The second number is height.
3. Select both cubes. In **Textures → Create Texture**, make a blank, opaque texture. Try cream (`#FCE3BA`). Apply it to both cubes. If you see a missing-texture pattern, right-click the texture and apply it to the selection.
4. Save the project as `Plinth.bbmodel` and keep any separately saved texture with it. Orbit until you can see the top and two sides of Block. Leave room beside it for a shadow.

**Check the contact.** Floor ends at Y = 1. Block starts at Y = 1. If the cube floats now, fix the position before touching any shadow setting.

## Add the first light

1. In the viewport, choose **World Render Mode → Lightflow**. Check that the viewport's view mode is also **Lightflow**. The first choice sets the look. The second lets you see it. Wait for the first image to settle.
2. Clear the selection. Choose **Edit → Create in scene → Add Directional Light**. The arrow beside the bulb in the Outliner opens the same list. The bulb itself can add a point light.
3. Move the light to `−12, 24, 16`. Right-click the light in the Outliner, choose **Move aim target**, then right-click it again and choose **Aim target position**. Enter `0, 5, 0` for the middle of Block.
4. Switch to **Render**. Keep the light selected, set **Intensity** to **1** and turn **Cast Shadows** on. Move the light from one side to the other. The shadow should follow on the opposite side. Settle on the angle you like.

**Still flat?** Check viewport **Shading**, the material's **Shadows** switch and the light's **Cast Shadows**. If the lit face changes but the shadow is missing, try **Fit shadows to scene**. Turn off Ambient Occlusion while you check: the dark seam at the bottom isn't a cast shadow.

## Save the PNG

1. Choose **File → Export → Studio Render**. On the frame toolbar open **Render Settings**.
2. Under **Camera & frame**, choose **Current View** and **Capture Area → Full Composition**. Under **Output**, choose **HD**, **Draft · 1 sample** and **Background → Solid Color**. Try dark gray. Set **Resolution Scale** to 1× if you changed it earlier. Leave **Show Gizmos** off.
3. Choose **After Render → Save PNG**, enter `Plinth` as the name, click **Render** and save when prompted. If a viewer opens, save the image there.
4. Open the PNG outside the viewport. Check the pixel size, the point where the shadow touches the cube and the outer edges of the picture. Save the project separately.

## Give it a little color

Keep the camera and light. Save a second project. Put a grass texture you can use on the block, with green on top and dirt at the sides. Add a red flower on top if you have one. A cutout flower needs transparent pixels around the petals and a [material that honors them](MATERIALS.md#keep-holes-in-leaves-and-hair). Set a light blue background. Compare the two images. If the flower blends into the dark side, rotate the light before adding another one.

No flower handy? Paint a red stripe at one edge of the top face. It gives you a clear place to check the framing. Keep the plain `Plinth.bbmodel` for the rest of the exercises.

## Using the original five

Build the same two cubes. Choose **Edit → Add Directional Light** directly and rotate the light down across the floor. Choose **Lightflow** in **World Render Mode**. Open **File → Export → Studio Render**, choose HD and one sample, then save the PNG. The aim target, grouped creation menu and frame toolbar above refer to Reframed.

**Next:** [Soften just the far end of the shadow](WORKFLOWS.md#lights-and-shadows) or [change the finish of one face](MATERIALS.md).

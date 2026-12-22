# Your first Lightflow render

*One light, two cubes, one finished PNG.*

[Manual](README.md) · [Install the essentials](INSTALLATION.md) · [A shadow is missing](TROUBLESHOOTING.md#light)

You'll save a **1920 × 1080 PNG** with one bright face, a darker side and a shadow touching the ground. Start with a tiny set so a problem is easy to spot. Bring your own model if you already have one. You'll need an opaque surface under it.

These instructions use Reframed. On the original preview, follow [the shorter route](#using-the-original-five). No Minecraft world, resource pack or separate renderer is needed.

![The finished HD frame with a red stripe across the top and a shadow on the right.](../assets/readme/0.2.0/release-media/first/plinth.webp)

*The stripe is my compass. If it ends up on the front, I painted the wrong face.*

## Build the set

1. Choose **File → New → Free Model**. In **Edit**, use **Add Cube** twice. Rename the two cubes **Floor** and **Block** in the Outliner.
2. Set **Floor** to position `−16, 0, −16` and size `32, 1, 32`. Set **Block** to position `−4, 1, −4` and size `8, 8, 8`. These are X, Y, Z values. The second number is height.
3. Select both cubes. In **Textures → Create Texture**, make a blank, opaque texture. Use cream (`#FCE3BA`). Apply it to both cubes. If you see a missing-texture pattern, right-click the texture and apply it to the selection.
4. In **Paint**, give just the top face of Block a red stripe (`#C3382E`) near the back edge. If other faces change too, move their UVs off the stripe in Edit. I used a 16 × 16 texture, red rows 3 and 4, the full image for the top face and a cream patch for every other face.
5. Save the project as `Plinth.bbmodel` and keep any separately saved texture with it. Orbit until you can see the top and two sides of Block. Leave room beside it for a shadow.

**Check the contact.** Floor ends at Y = 1. Block starts at Y = 1. If the cube floats now, fix the position before touching any shadow setting.

## Add the first light

![Plinth in Render with Directional light 01 selected, a lit top and the shadow on the right.](../assets/readme/0.2.0/release-media/first/light.webp)

*Intensity 1. Aim target position 0, 5, 0. The top of the floor touches the bottom of the block.*

1. In the viewport, choose **World Render Mode → Lightflow**. Check that the viewport's view mode is also **Lightflow**. The first choice sets the look. The second lets you see it. Wait for the first image to settle.
2. Clear the selection. Choose **Edit → Create in scene → Add Directional Light**. The arrow beside the bulb in the Outliner opens the same list. The bulb itself can add a point light.
3. Move the light to `−12, 24, 16`. Right-click the light in the Outliner for **Aim target position**. If the target is inactive, choose **Move aim target** first. Enter `0, 5, 0` for the middle of Block.
4. Switch to **Render**. Keep the light selected, set **Intensity** to **1** and turn **Cast Shadows** on. Move the light from one side to the other. The shadow should follow on the opposite side. For this shot I used a perspective view from the front right, looking down a little. Keep the whole shadow in view. Leave Environment off.

**Still flat?** Check viewport **Shading**, the material's **Shadows** switch and the light's **Cast Shadows**. If the lit face changes but the shadow is missing, try **Fit shadows to scene**. Turn off Ambient Occlusion while you check: the dark seam at the bottom isn't a cast shadow.

## Save the PNG

![Studio Render Output set to HD, one sample, Solid Color and Save PNG.](../assets/readme/0.2.0/release-media/first/output.webp)

*HD · 1920 × 1080 · Draft · 1 sample · Solid Color #101218 · Save PNG.*

1. Choose **File → Export → Studio Render**. On the frame toolbar open **Render Settings**.
2. Under **Camera & frame**, choose **Current View** and **Capture Area → Full Composition**. Under **Output**, choose **HD**, **Draft · 1 sample** and **Background → Solid Color**. Set **Color** to `#101218`. Set **Resolution Scale** to 1× if you changed it earlier. Leave **Show Gizmos** off.
3. Choose **After Render → Save PNG**, enter `Plinth` as the name, click **Render** and save when prompted. If a viewer opens, save the image there.
4. Open the PNG outside the viewport. Check the pixel size, the point where the shadow touches the cube and the outer edges of the picture. Save the project separately.

## Give it a little color

The red stripe already gives you one color to judge. For the next picture, make the subject your own.

Keep the camera and light. Save a second project. Put a grass texture you can use on the block, with green on top and dirt at the sides. Add a red flower on top if you have one. A cutout flower needs transparent pixels around the petals and a [material that honors them](MATERIALS.md#keep-holes-in-leaves-and-hair). Set a light blue background. Compare the two images. If the flower blends into the dark side, rotate the light before adding another one.

No flower handy? Change the red stripe to a color you like. Keep the plain `Plinth.bbmodel` for the rest of the exercises.

## Using the original five

Build the same two cubes. Choose **Edit → Add Directional Light** directly and rotate the light down across the floor. Choose **Lightflow** in **World Render Mode**. Open **File → Export → Studio Render**, choose HD and one sample, then save the PNG. The aim target, grouped creation menu and frame toolbar above refer to Reframed.

**Next:** [Soften just the far end of the shadow](WORKFLOWS.md#lights-and-shadows) or [change the finish of one face](MATERIALS.md).

**Next:** [Shape the shadow](WORKFLOWS.md#lights-and-shadows) · [Change the finish of one face](MATERIALS.md) · [See what other shots look like](GALLERY.md)

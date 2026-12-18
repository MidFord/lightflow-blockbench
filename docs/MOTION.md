# A one-second camera move

[Manual](README.md) · Cinematic (experimental) + Studio Render · Use Desktop for a folder of frames

For motion you can **key the camera**, **record an existing animation**, or [animate a control on one linked copy](SCENE_LINKS.md#animate-one-copy). A **sequence** has a camera and a duration. A **montage** puts shots in order. Use [Record viewport](#just-record-the-viewport) for a quick loop without building a sequence.

Start with the [block and floor](FIRST_RENDER.md) in a project that supports **Animate**. Save a copy. Leave one corner of the floor in view so you can tell whether the camera moves. Use a perspective view, Classic and a small output such as 640 × 360.

## Animate and export

1. In **Animate**, open **Animation → Cinematic → Lightflow Cinematic…** with the essentials installed. Choose **New Sequence**. Set **Frame Rate** to 24, **Duration Mode** to **Frames**, **Duration (Frames)** to 24 and **Start Frame** to 0.
2. Choose **Camera from View** or **Create Camera**. Check the sequence's **Camera**. At frame 0, use **Keyframe Current View** or the menu action **Set Camera Keyframe**.
3. Move to frame 23. Orbit a little to the right, keeping the block centered, and key the new view. Scrub back to 0 and use **Play Preview**. The visible side of the cube should widen while the floor corner slides sideways. If both keys look identical, check the active camera, frame and view before replacing the second key.
4. Use **Render Sequence…** and choose PNG output for a fresh folder. Inspect the first and last frames before starting a longer take. Expect 24 images for one second at 24 fps. If you only get one still, check duration and whether you used **Preview Frame**.

## Check the camera before you key it

Select the actual camera in the Outliner. In its panel compare **Vertical FOV (°)** and **Focus guide** with the shot frame. The guide helps place focus. It doesn't by itself blur the background. Check which camera the sequence uses before changing its lens. Moving a second camera doesn't switch the shot to it.

For a two-camera test, keep the first wide enough to show both gates. Move the second close to the hinge and choose **Look Through Camera** to check it. Switch back to the first. If the wide shot also changed, inspect the camera assignment and keyframes before continuing.

## Just record the viewport

For an animated model, select a nonempty animation. With no active sequence, open **Animation → Cinematic → Recording frame**, then its settings. In **Record viewport**, check the recording frame and choose **Active Animation** for the duration and GIF for a short loop. Click **Record**. **Apply** saves settings. Check the crop in the result before saving. A static model with no animation needs motion first.

![Dummy dancing in a viewport recording](../assets/readme/0.2.0/dummy/captures/dummy-dance.gif)

## More than one take

Use **Look Through Camera** to inspect the lens and **Match Camera to View** to adopt a new framing. Save the project before switching shots. Make a wide sequence and a close-up sequence. Give both the same frame rate. In **Shots**, use **Add shot** to put the wide shot first and the close-up second in a montage. Scrub across the cut. At 24 fps two one-second shots without overlap should take 48 frames. Hold **Alt** to bypass clip snapping for a fine adjustment. Check the cut, clip timing, fades and audio before export. In shot controls check **Shot cast**, **Shot lights and text** and **Delivery filename** so a title or a hidden light doesn't carry into the wrong take.

Double-click a clip or select it and press **Enter** to adjust its range without changing the source animation. Check the trimmed frame count and total duration before you choose **Apply**. **Cancel** leaves the previous cut intact. Use **Edit original animation** only if you want to change the keyframes shared by clips using that source.

## Save and recover a take

For a long shot, choose **Render or resume in folder…** from the shot menu. Keep the project, modules and render settings unchanged. The recovery route checks saved PNGs and their hashes. Use a new folder after changing the scene. Temporal rendering needs frame history and can't use this recovery path.

You don’t need to install FFmpeg. Available video formats depend on the host’s encoders. Use MP4 with H.264 for an opaque clip, WebM when a compatible encoder is available, or GIF for a short loop with a limited palette. For reliable transparency, keep the PNG sequence. After recording, **Save As** writes the finished result without rendering it again. If you cancel the save dialog, retry from the preview before closing it. [Export troubleshooting](TROUBLESHOOTING.md#output)

Need to hand off motion instead of a rendered movie? [Export animation tracks](ANIMATION_JSON.md) to a matching rig, or [bundle a linked set](SCENE_LINKS.md#move-the-scene) if someone needs the editable models.

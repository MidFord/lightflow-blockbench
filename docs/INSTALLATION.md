# Install Lightflow

[Manual](README.md) · [Your first render](FIRST_RENDER.md) · [Module requirements](MODULES.md)

| If you are… | Start here |
| --- | --- |
| New, and online | [Install the five essentials through Hub](#install-or-update-through-hub) |
| On Desktop with the ZIP | [Install from the extracted folder](#get-reframed) |
| Coming from the first preview | [Upgrade a copy before opening your original](#upgrade-from-the-first-preview) |
| Returning to an older build | [Roll back to a matched set](#roll-back) |

**Which version should I see?** The suite release is **0.2.0 Reframed**. Blockbench shows **3.4.0** for Hub and each Reframed module. Beta or Experimental is the status of a tool, not a different release channel. [Compare versions](MODULE_CATALOG.md).

## Install or update through Hub

**Have the Reframed ZIP?** Skip the URL and [install from the extracted folder](#get-reframed). On Desktop, that route works before publication and does not switch your plugins to GitHub.

**Original preview** — [Hub 1.0.1](https://github.com/MidFord/lightflow-blockbench/releases/tag/lightflow-hub-v1.0.1) has a catalog for the five original essentials. The historical [v0.1.0 preview](https://github.com/MidFord/lightflow-blockbench/releases/tag/v0.1.0) itself has no Hub manifest. Reframed needs its own release and matching files. If it isn't listed, the new tools won't appear in the original catalog.

1. For online Reframed installation, first check that **v0.2.0** appears in [Releases](https://github.com/MidFord/lightflow-blockbench/releases). Then open **File → Plugins → Load Plugin from URL** in Blockbench and paste the whole line below. If the release isn't listed, this URL won't work yet. For the original preview on Desktop, use `lightflow_hub.js` from the **Assets** of the **Hub 1.0.1** release instead and choose **Load Plugin from File**.

   `https://raw.githubusercontent.com/MidFord/lightflow-blockbench/v0.2.0/lightflow_hub.js`

2. Open **Tools → Lightflow Hub**. In **Source and updates** (Hub 1.0.1) or **Installation and updates** (Reframed), choose **Source → GitHub**, **Channel → Releases**. For Reframed, set **Version** to the entry ending in **v0.2.0**. For the original catalog, select the Hub 1.0.1 entry in **Version**. A Hub version identifies the installer. Check the module list too.
3. Click **Install essentials** (on **Home** in Reframed). Confirm the source and dependencies. You should have **Light Manager**, **Shader Architect**, **Environment**, **Atmosphere** and **Studio Render** enabled. In a 3D project look for **Add Directional Light** and **File → Export → Studio Render**.
4. [Make a small PNG](FIRST_RENDER.md). Add individual modules with **Install** when you need them.

## Get Reframed

When **v0.2.0** is listed in [Releases](https://github.com/MidFord/lightflow-blockbench/releases), open its **Assets**. Pick the standalone `lightflow_hub.js` for online installation or `lightflow-0.2.0.zip` for local installation. GitHub's automatic **Source code** archives are different downloads.

**Online** — On Desktop load that Hub from file. On Web use **Load Plugin from URL** with the URL from **Raw** on the tagged `lightflow_hub.js` file. Under **Installation and updates** choose **GitHub → Releases → Version → v0.2.0**. Check that the catalog lists the five essentials and five optional modules before installing. Scene Links needs Desktop.

**Desktop from a ZIP** — Extract the entire folder to a location you can keep. In **File → Plugins → Load Plugin from File**, select its `lightflow_hub.js`. Open **Tools → Lightflow Hub → Installation and updates**. Choose **Local folder → Choose folder** and select the folder containing `lightflow.manifest.json`. Leave `dist` inside it. Go to **Home → Install essentials**. Keep the folder in place for subsequent loads and updates. If you move it, select the new folder and switch the installed modules to that source. Never load the JSON as a plugin.

If Hub can't reach GitHub, the extracted installer can still use local files. [Vanilla sky textures](VANILLA_RESOURCES.md) and player lookup may need a connection. The optional **Terrain Render** module is included as a **beta**, not as an essential. Its built-in block presets work without a pack; use your own local resources for game textures or a wider block palette. Minecraft packs, game JARs and worlds are not included. [Terrain resources and limits](TERRAIN.md#resources-and-limits). [Recording a clip](MOTION.md) does not require installing FFmpeg.

## Find your way around Hub

![Lightflow Hub showing the local Reframed source and Install essentials.](../assets/readme/0.2.0/release-media/first/home.webp)

*Local installation · Reframed in the bottom right. Home → Install essentials. The counter starts at 0 of 5.*

![Lightflow Hub Home with all five essentials ready.](../assets/readme/0.2.0/release-media/first/ready.webp)

*5 of 5 essentials ready. The installed cards show 3.4.0. The tools below the cover are optional.*

Open **Home** to launch installed tools. Use **Search modules** to find a missing one. Open its details to check dependencies before using **Enable**, **Disable** or **Uninstall**. **What’s new** shows release posts, including previews. Seeing a post doesn't switch your build. **Learn** offers guided exercises. Keep the exercise project active while you follow the steps.

**Check for updates daily** controls automatic checks. If Hub can't back up a module before a batch update, reinstall that module from its original source first. After a failed update, check every version even if Hub reports a restore.

On Desktop, choose **Install** or **Enable** on the **Scene Links** card if you reuse models across scenes and want to refresh them from the original file. It’s optional. You can install the essentials without it. When Blockbench asks for folder access, check the folder named by the Hub. Hub needs access to the plugin folder to install and update the files in the batch. If the folder doesn't look right, cancel and retry from Hub when you're ready.

## Where did the new tools go?

Open a 3D project first. Select **Render** for the **Material** and **Output** panels. For the **Material** workspace, **Shader Graph** or **Designer**, open **More modes** beside Render. The small button expands into the selected mode; its arrow still opens the other choices. A missing module won't have an entry.

If you're on Desktop and reuse characters, look for **Scene Links** in Hub. Link one saved file with **Edit → Create in scene → Link a scene…**. Select the new root in the Outliner. A plain model can be linked without any Designer controls. [Try the two signs](SCENE_LINKS.md).

A custom panel layout is fine. In **Edit**, use **View → Lightflow viewport → Lightflow workspace layout** if you want to try **Use recommended layout**. Switch back with **Restore previous layout**. Save open work before changing layouts or reinstalling plugins.

## Which channel?

- **Stable** appears as **Releases**. **Latest stable (automatic)** follows eligible published releases with a catalog. Pick a named **Version** to stay on one release.
- **Main** appears as **Development** in the newer Hub. It follows a changing branch. A familiar version number doesn't freeze its files.
- **Experimental** needs a configured testing branch with a compatible catalog. It may be unavailable. You don't need this channel to install a beta module listed in a release.

If the list fails or shows an older catalog, check **Version** again. A pinned version can show its cached list. Automatic Stable waits for a fresh result. [Recover from a 404 or rate limit](TROUBLESHOOTING.md#hub).

## Upgrade from the first preview

1. Save **all tabs**. Copy the whole scene folder, including linked projects, loose textures, packs, fonts and presets. Keep the old scripts, their source and a reference PNG. Leave the original closed. Make sure absolute links in the working copy don't point back to it.
2. If offered, choose **Update Hub**, then reopen it. If your older Hub can't see the release, remove just the Hub through **File → Plugins** and load the standalone Hub from that release.
3. Choose the destination above. **Check for updates** refreshes the list. Use **Update all** for a matched set, or the **Use** action naming the selected source if Hub shows modules from elsewhere. Check the confirmation before applying it. Changing the selector alone leaves installed modules in place.
4. With all projects saved, restart Blockbench. Check **3.4.0** on Hub and every installed Reframed module. Check for duplicate manually loaded copies in **File → Plugins**. Open the duplicate project. Compare parented lights, overrides, shadows, poses and cameras. Render a small PNG from the same view, save under a new name and reopen. On Desktop install **Scene Links** separately and [try two signs](SCENE_LINKS.md). [What to check](COMPATIBILITY.md)

## Roll back

Choose the previous release or its intact local folder and use the source switch for the whole set. For the original five, use the Reframed installer and pick **lightflow-hub-v1.0.1** in Releases. Disable newer optional modules that aren't in that catalog. If necessary, load the matching five files manually. Restart after saving and open your **untouched backup**. Returning to older plugins cannot convert newer project data.

## Manual fallback

For the original five, open [the v0.1.0 tree](https://github.com/MidFord/lightflow-blockbench/tree/v0.1.0), choose **Code → Download ZIP** and extract it. From one extracted build, use **Load Plugin from File** for `light_manager.js` first, then `shader_architect.js`, `lightflow_environment.js`, `lightflow_atmosphere.js` and `studio_render.js`. Install [dependencies](MODULES.md) before optional scripts. Terrain's single installable file is `dist/bedrock_structure_studio.js`. Keep one copy of each plugin enabled.

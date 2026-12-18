# Install Lightflow

[Manual](README.md) · [First render](FIRST_RENDER.md) · [Module requirements](MODULES.md)

**Save before you switch builds.** Copy the whole scene folder, including linked projects, loose textures, packs, custom fonts and presets. Save open work in every tab. Keep one copy untouched.

**Which route do you need?**

- **I just want to render my model:** [install the five essentials](#install-or-update-through-hub). You don't need every module.
- **I came for Designer, Scene Links or the new Material workspace:** [check the Reframed build](#get-reframed). Scene Links and Designer require Desktop. Material Studio is part of Shader Architect.
- **I already have Lightflow:** [upgrade a copy](#upgrade-from-the-first-preview). Keep the working project until the copy opens and renders correctly.

## Install or update through Hub

**Original preview** — [Hub 1.0.1](https://github.com/MidFord/lightflow-blockbench/releases/tag/lightflow-hub-v1.0.1) has a catalog for the five original essentials. The historical [v0.1.0 preview](https://github.com/MidFord/lightflow-blockbench/releases/tag/v0.1.0) itself has no Hub manifest. Reframed needs its own release and matching files. If it isn't listed, the new tools won't appear in the original catalog.

1. Open **File → Plugins → Load Plugin from URL** in Blockbench. Paste the whole line below. On Desktop you can also download `lightflow_hub.js` from the Hub release's **Assets** and use **Load Plugin from File**. Install the Hub once.

   `https://raw.githubusercontent.com/MidFord/lightflow-blockbench/lightflow-hub-v1.0.1/lightflow_hub.js`

2. Open **Tools → Lightflow Hub**. In **Source and updates** (Hub 1.0.1) or **Installation and updates** (Reframed), choose **Source → GitHub**, **Channel → Releases**. For the original catalog, select the Hub 1.0.1 entry in **Version**. A Hub version identifies the installer. Check the module list too.
3. Click **Install essentials** (on **Home** in Reframed). Confirm the source and dependencies. You should have **Light Manager**, **Shader Architect**, **Environment**, **Atmosphere** and **Studio Render** enabled. In a 3D project look for **Add Directional Light** and **File → Export → Studio Render**.
4. [Make a small PNG](FIRST_RENDER.md). Add individual modules with **Install** when you need them.

## Get Reframed

When **v0.2.0** is listed in [Releases](https://github.com/MidFord/lightflow-blockbench/releases), open its **Assets**. Pick the standalone `lightflow_hub.js` for online installation or `lightflow-0.2.0.zip` for local installation. GitHub's automatic **Source code** archives are different downloads.

**Online** — On Desktop load that Hub from file. On Web use **Load Plugin from URL** with the URL from **Raw** on the tagged `lightflow_hub.js` file. Under **Installation and updates** choose **GitHub → Releases → Version → v0.2.0**. Check that the catalog lists the five essentials and five optional modules before installing. Scene Links needs Desktop.

**Desktop from a ZIP** — Extract the entire folder to a location you can keep. Load its `lightflow_hub.js` from file. Choose **Local folder → Choose folder** and select the folder containing `lightflow.manifest.json`. Leave `dist` inside it. Go to **Home → Install essentials**. Keep the folder in place for subsequent loads and updates. If you move it, select the new folder and switch the installed modules to that source. Never load the JSON as a plugin.

If Hub can't reach GitHub, the extracted installer can still use local files. [Vanilla sky textures](VANILLA_RESOURCES.md) and player lookup may need a connection. Supply your own Terrain packs or JARs. Game assets are not bundled. [Recording a clip](MOTION.md) does not require installing FFmpeg.

## Find your way around Hub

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

If the list fails or shows an older catalog, check **Version** again. A cached list or earlier Hub catalog can still show five working modules. [Recover from a 404 or rate limit](TROUBLESHOOTING.md#hub).

## Upgrade from the first preview

1. Keep the old scripts or note their source. Make the backup above. If offered, choose **Update Hub**, then reopen it. If your older Hub can't see the release, remove just the Hub through **File → Plugins** and load the standalone Hub from that release.
2. Choose the destination above. **Check for updates** refreshes the list. Use **Update all** for a matched set, or the **Use** action naming the selected source if Hub shows modules from elsewhere. Check the confirmation before applying it. Changing the selector alone leaves installed modules in place.
3. With all projects saved, restart Blockbench. Check for duplicate manually loaded copies in **File → Plugins**. Open the duplicate project, check materials and shadows, render a small PNG, save under a new name and reopen. [What to check](COMPATIBILITY.md)

## Roll back

Choose the previous release or its intact local folder and use the source switch for the whole set. For the original five, load the installer above and pick **lightflow-hub-v1.0.1** in Releases. Disable newer optional modules that aren't in that catalog. If necessary, load the matching five files manually. Restart after saving and open your **untouched backup**. Returning to older plugins cannot convert newer project data.

## Manual fallback

For the original five, open [the v0.1.0 tree](https://github.com/MidFord/lightflow-blockbench/tree/v0.1.0), choose **Code → Download ZIP** and extract it. From one extracted build, use **Load Plugin from File** for `light_manager.js` first, then `shader_architect.js`, `lightflow_environment.js`, `lightflow_atmosphere.js` and `studio_render.js`. Install [dependencies](MODULES.md) before optional scripts. Terrain's single installable file is `dist/bedrock_structure_studio.js`. Keep one copy of each plugin enabled.

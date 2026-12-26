# Demian studio skills

[راهنمای فارسی](README.fa.md) · [Project instructions](../../../AGENTS.md) · [Source pins](../../../third_party/studio-skills/catalog.json) · [File checksums](../../../third_party/studio-skills/files.sha256.json)

Use the existing [router](../../../.agents/skills/router/SKILL.md) first. Select a project guide below for the task. Each guide identifies an actual Demian file, a procedure and a regression command. Keep the existing 2D game and pinned dependencies. From the repository root with Node 24, try

```sh
node demian/tools/studio.mjs list
node demian/tools/studio.mjs route "Dino Run"
node demian/tools/studio.mjs show pixelorama
node demian/tools/studio.mjs refs game-studios qa-plan
node demian/tools/studio.mjs role technical-artist
npm --prefix demian run validate:skills
```

For a floating foot in Dino Run, start with the support contact trace from Jolt Physics and the Pixelorama frame guide. Compare the same tick before and after the edit. Keep a real jump airborne. Record the sheet revision, sole position and physics result separately. Use the existing [Caspian skill](../../../.agents/skills/demian-caspian/SKILL.md) for character work.

## Project guides

The workflow guides organize work. The runtime guide applies to the installed Three.js version and its optional inspector. Authoring guides produce review candidates. Lab guides provide comparison techniques and isolated experiments. Each external tool needs its own environment before it can run.

| Project guide | Group | Use | Pinned upstream |
| --- | --- | --- | --- |
| [Claude Code Game Studios](../../../.agents/skills/demian-game-studios/SKILL.md) | crew | workflow | [Donchitos/Claude-Code-Game-Studios](https://github.com/Donchitos/Claude-Code-Game-Studios/tree/abc0de79d6ceb0b5d7aa693945849b3937afbe6a) |
| [Unity MCP](../../../.agents/skills/demian-unity-mcp/SKILL.md) | crew | lab | [CoplayDev/unity-mcp](https://github.com/CoplayDev/unity-mcp/tree/504ac098d1e97062a31e7a8c30707e83c7e7722c) |
| [Blender MCP](../../../.agents/skills/demian-blender-mcp/SKILL.md) | crew | authoring | [ahujasid/mcp-for-blender](https://github.com/ahujasid/mcp-for-blender/tree/ed60f22a78d1a30e57178622092dcb6bda0fa9e6) |
| [Godogen](../../../.agents/skills/demian-godogen/SKILL.md) | crew | workflow | [htdt/godogen](https://github.com/htdt/godogen/tree/07eaa1d11e82dc15bfdee1fcda994ec09cb6d965) |
| [Three.js](../../../.agents/skills/demian-threejs/SKILL.md) | engine | runtime | [mrdoob/three.js](https://github.com/mrdoob/three.js/tree/2431a09f46f34c560bc8e44b33be0e567723d5b9) |
| [Babylon.js](../../../.agents/skills/demian-babylonjs/SKILL.md) | engine | lab | [BabylonJS/Babylon.js](https://github.com/BabylonJS/Babylon.js/tree/9c68cdcf90a541f075568239a559a309b9b48d01) |
| [Phaser](../../../.agents/skills/demian-phaser/SKILL.md) | engine | lab | [phaserjs/phaser](https://github.com/phaserjs/phaser/tree/f23171b8caf432b53c2600fe4bfdb40a608ea08e) |
| [Godot](../../../.agents/skills/demian-godot/SKILL.md) | engine | lab | [godotengine/godot](https://github.com/godotengine/godot/tree/1d0a6fe97e8e19781f4915dafa6f745f795ce73e) |
| [TRELLIS.2](../../../.agents/skills/demian-trellis-2/SKILL.md) | world | lab | [microsoft/TRELLIS.2](https://github.com/microsoft/TRELLIS.2/tree/75fbf0183001ed9876c8dbb35de6b68552ee08bd) |
| [Terrain3D](../../../.agents/skills/demian-terrain3d/SKILL.md) | world | lab | [TokisanGames/Terrain3D](https://github.com/TokisanGames/Terrain3D/tree/ea9067bfcecf8f91d2db0cf96697b4ff7010f5a7) |
| [Material Maker](../../../.agents/skills/demian-material-maker/SKILL.md) | world | authoring | [RodZill4/material-maker](https://github.com/RodZill4/material-maker/tree/bc8ed144edba4229d50913ad485664b7bc40b6af) |
| [Blockbench](../../../.agents/skills/demian-blockbench/SKILL.md) | world | authoring | [JannisX11/blockbench](https://github.com/JannisX11/blockbench/tree/a9603c8f144de07ef2fad03102fe0ef648ff014e) |
| [Jolt Physics](../../../.agents/skills/demian-jolt-physics/SKILL.md) | action | lab | [jrouwe/JoltPhysics](https://github.com/jrouwe/JoltPhysics/tree/cc409727f3f4c35dc44be4d7874ff130c59966e1) |
| [Rapier](../../../.agents/skills/demian-rapier/SKILL.md) | action | lab | [dimforge/rapier](https://github.com/dimforge/rapier/tree/475caa3ff4646fd9a796b67d14116256f4962bc7) |
| [Effekseer](../../../.agents/skills/demian-effekseer/SKILL.md) | action | authoring | [effekseer/Effekseer](https://github.com/effekseer/Effekseer/tree/b5700082b49bc5f919610880dafddc90211a9a4e) |
| [Recast Navigation](../../../.agents/skills/demian-recast/SKILL.md) | action | lab | [recastnavigation/recastnavigation](https://github.com/recastnavigation/recastnavigation/tree/9f4ce64458dfae86e1239c525ddc219c4e9e06f1) |
| [ComfyUI](../../../.agents/skills/demian-comfyui/SKILL.md) | assets | authoring | [Comfy-Org/ComfyUI](https://github.com/Comfy-Org/ComfyUI/tree/42fcf290e59d10fc02f0ffeda9a2be8232402b88) |
| [Pixelorama](../../../.agents/skills/demian-pixelorama/SKILL.md) | assets | authoring | [Orama-Interactive/Pixelorama](https://github.com/Orama-Interactive/Pixelorama/tree/dbdb94eb7884ef635345c3211bc5bc7e3e9c0e6c) |
| [ACE-Step 1.5](../../../.agents/skills/demian-ace-step/SKILL.md) | assets | authoring | [ACE-Music/ACE-Step-1.5](https://github.com/ACE-Music/ACE-Step-1.5/tree/2e59c9d00d62c86ddb3d3b779203a20663f001f7) |
| [Chatterbox](../../../.agents/skills/demian-chatterbox/SKILL.md) | assets | authoring | [resemble-ai/chatterbox](https://github.com/resemble-ai/chatterbox/tree/cc812d31d4a9b05452a1b906b086f5417a4cbd4a) |

## Reference library

The original 77 locked skills and the separate Caspian skill keep their own paths. The new 20 project guides are discoverable in `.agents/skills/demian-*/`. Read only the relevant material. `route` accepts listed English or Persian task names, a tool ID, title or repository. It handles spaces, dots, hyphens and Persian half spaces. Use `show` for the project guide, `refs <id>` for available workflow paths, and `role` to list review roles. These lookups and validation work offline.

The collection preserves 126 distinct upstream SKILL.md files. Game Studios contributes 78 and 49 separate role descriptions. Unity MCP contributes 3, Godogen 2, Babylon.js 4, Phaser 33 and ACE-Step 6. The second copy of the Unity MCP skill has the same Git blob. Other tools use their own Demian guide and pinned upstream link. Counts refer to files at these revisions.

The 342 imported files are unmodified Markdown, licenses and notices, stored under `third_party/studio-skills/<id>/`. Map each skills or agents path back to the catalog's `upstreamRoot` plus that path. License and notice files come from the upstream root. GitHub license labels describe the source repository. Check the separate rights for models, datasets, plugins, asset inputs, voices and outputs before distribution.

Treat the collection as read-only reference text. Keep its front matter, commands, hooks, external instructions and references to other repositories inert. Do not copy it into active Claude settings or run setup from a prompt. Scripts, dependencies, external executables, paid services, agent sessions, model weights and credentials are outside this import. No changes are needed in the PWA, service worker, playable export or game loop.

## Inspect a pinned repository

When source inspection is wanted, `node demian/tools/studio.mjs fetch <id>` is the only network command. It fetches the exact commit into a new temporary bare Git repository, verifies the commit and prints its path. This can consume significant disk and bandwidth. Inspect with `git -C "<printed-path>" ls-tree HEAD` or `git -C "<printed-path>" show HEAD:README.md` where present. There is no checkout, install, submodule update, MCP startup or fallback to a moving branch. A failed operation removes its own temporary directory. The local guides remain usable offline.

## Maintenance and evidence

Review each upstream diff and license before changing a pin. For bundled sources, keep paths and original bytes, exclude executables and duplicate content, refresh the SHA-256 index and review count changes in the regression suite. Update the linked guide with the same commit. Check the Three.js package version in the lockfile before any revision change. Run the following from the root

```sh
npm --prefix demian run validate:skills
node --test demian/tests/js/tooling/StudioSkills.test.js
```

The existing mobile workflow invokes both the integrity checks and JavaScript suite. Record the guide, base SHA, changed subsystem, actual checks and any external evaluation still pending. For this integration, Game Studios QA planning separated routing, integrity and source acquisition checks. Godogen's browser guide was applied to the existing Vite path. The offline Git fixture covers exact pin selection and cleanup. It does not measure remote throughput or editor behavior.

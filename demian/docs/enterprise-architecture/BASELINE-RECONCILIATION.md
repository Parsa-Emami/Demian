# Baseline reconciliation — concurrent main advancement

The historical architecture inspection remains pinned to a730783d7048e13a366c77390c114626a108733b. During preparation, main advanced to f6ab0fd993c2fb73be7fff5707d2d88a50e08301. The intervening compare was inspected: changes concern DCU-18, Boss Arena, browser checks, PWA and Pages workflows and generated playable output. This merge preserves those changes rather than replacing them.

Authoritative delta sources at the new base:
- [DCU README](https://github.com/Parsa-Emami/Demian/blob/f6ab0fd993c2fb73be7fff5707d2d88a50e08301/demian/docs/combat-universe/README.md) (blob d4820b34ec53808019944df05153812a68ba5cc7): Pages Practice now includes Boss Arena.
- [DCU-18 acceptance](https://github.com/Parsa-Emami/Demian/blob/f6ab0fd993c2fb73be7fff5707d2d88a50e08301/demian/docs/combat-universe/acceptance/DCU-18-BOSS-ARENA.md) (blob 5b02f5406d1b12b7d44b38b12b52296c70cc3a4f): eight games in Practice, Guardian only, free fight/tutorial/speed/no-damage modes; ranked and rewards inactive.
- [DCU roadmap](https://github.com/Parsa-Emami/Demian/blob/f6ab0fd993c2fb73be7fff5707d2d88a50e08301/demian/docs/combat-universe/DCU-MASTER-ROADMAP.md) (blob b1390d86f9013c3bad7ecd2892daca24cabcb44a): DCU-09 OWNER_ACCEPTED, DCU-18 PRACTICE_IMPLEMENTED, DCU-17 BLOCKED; ranked requires DCU-40.

For every subsequent DEA contract, references to preserving seven games mean the seven original arcade games **plus the current Boss Arena Practice surface where enabled**. Preserve the current default Pages Practice behavior, not the older opt-in-only deployment configuration. DEA-41/66 must test all eight Practice games, the optional combat package and existing seven-game ranked catalog independently. Do not count owner acceptance as independent art or device acceptance. No DEA runtime, asset, deployment or financial flag changes. CI and independent review remain pending.

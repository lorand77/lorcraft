# TODO

Fixes and wishes, numbered for good. Finishing one deletes it in the same commit; a new one takes the next free number (19).
The milestones are in [docs/plan.md](docs/plan.md). **world** = changes the land, so it must be done before 4 January 2027 or never.

## Before 4 January

From the owner's testing on 27 December. "Proposed" means the owner has not said yes yet: ask first.

1. **world** Houses without a door block stand the wrong way round: the owner's `house1` has only an opening, on the north side. `frontOf` in
   `src/gen/structures.ts` looks for door blocks and else guesses south. It should take the opening in the bottom of the wall.
2. **world** The owner improves `house1` (a real door, walls, inside), in the designer; never change files in `designs/`.
3. Doors look bad: both halves are plain planks with thin iron strips. New picture with a frame and a handle; look at the open door too.
5. Saplings, so that trees grow back (proposed). The most important one here: the world is kept, and the woods near the village would slowly disappear.
6. Leaves fall away when the trunk is gone (proposed). Now they stay in the air.
7. Sand and gravel fall (proposed). Now they stay in the air.
8. Try the game on real phones: iPhone (Safari) and Android (Chrome). Speed, memory, touch buttons, "Add to Home Screen".

## Later

9. World settings page for whoever runs the server: what happens when you die (grave for anybody, grave only for you, keep inventory), length of the
   day, how many must sleep, hunger on or off, PvP (with milestone 8). `LORCRAFT_DEATH=keep` works already.
10. Mine carts to ride (milestone 11; the tracks are there).
11. Walking villagers (milestone 11, if wanted).
12. Finer 32 × 32 pictures for tools and other things.
13. Animals have young. Now new herds appear by themselves.
14. Boats.
15. Weather.
16. A furnace window that shows what is inside. Now a label above it does.
17. If iron and copper turn out worth too little: about a quarter less coal, iron and copper. **world**, so decide before 4 January.
18. Smaller things that were left out on purpose, in case somebody misses them: double crates, more than three kinds of animals, footsteps and music.

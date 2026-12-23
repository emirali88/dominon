# DOMINION — Asset and character notes

## AI ruler portraits
The four AI ruler portraits shown in the game (Veyr, Solmere, Ashford and Norhaven) are original CSS illustrations created for DOMINION.

## 3D human character models
Selected low-poly 3D human models are included in `test/public/assets/characters/`, sourced from **Low Poly Characters: 55 Rigged & Animated 3D People** by Kayque Rotondo.

- Source page: https://kkyqr.itch.io/low-poly-characters-rigged-animated
- Source repository: https://github.com/kayquer/low-poly-characters-rigged-animated
- License: **CC0 1.0 Universal / public domain** (see the source repository's `LICENSE`).
- Format: glTF 2.0 binary (`.glb`) with embedded textures; Y-up, facing +Z.
- Shared 19-bone humanoid rig and animation clips: idle (`parado`), walk (`andar`), run (`correr`), push (`empurrar`), celebrate (`comemorar`), wave (`acenar`), jump (`pular`), sit (`sentar`), cheer (`torcer`) and point (`apontar`).

Battle teams use different human variants and original DOMINION-colored cloth accents. The ruler preview adds a crown and royal cape made with original DOMINION geometry. Only human character models are bundled from the pack; no third-party equipment models are included.

## Fonts
Cinzel and Alegreya Sans are loaded through Google Fonts when internet access is available. The stylesheet provides system font fallbacks.

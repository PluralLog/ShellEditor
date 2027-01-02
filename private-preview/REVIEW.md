# Notes on the client patch

Found by reading `system-client.patch`. The Flutter client was not built or run.

1. **Images travel in every packet.** `assetImages` (up to 2 MiB) and `profileImages` (two images for each loaded profile, each up to 64 KiB before base64) are encoded on every update. Consider sending an image only when its ID is new to the page, or serving images by ID.
2. **Banners will look soft.** `_profileThumbnail` uses 128 px for both avatars and banners, while a banner fills the width of the phone. Consider about 720 px for banners. PNG at that size can pass the 64 KiB cap, which returns no image at all, so the cap or format needs to change too.
3. **Picker failures look alike.** A duplicate name, an oversized file and an undecodable image all throw an empty `FormatException`. Separate messages would let people fix the problem.
4. **The repository's `runtime.js` is the old runtime.** It lacks `asset:`, `profile:`, audio, `open` and dragging, so local previews differ from the patched client.

# BerryTree client preview

`shell.json` here requests capabilities added by `system-client.patch`. Both are local development artifacts. The regular BerryTree package is `../dist/shell.json`.

Apply the patch to a development checkout of PluralLogSystemClient at `dece47d`, from its repository root with `git apply /path/to/private-preview/system-client.patch`. Build that client and import this directory’s JSON through Webshells. Review the additional permissions on import.

From ShellEditor, run `npm run swap berry`, `node private-preview/build.mjs` and `npm test` to rebuild both packages and exercise the handlers. The public catalog and default build contain no preview entry.

| Feature | Preview behavior |
| --- | --- |
| Image Library | Choose an image from the device and give it a unique name. The client decodes and re-encodes it as PNG, up to 512 pixels per side. Encoded images share a 2 MiB quota per imported shell. Deleting a shell removes its image store. |
| Member pictures | With profile and artwork grants, member cards use thumbnails of app-managed local avatars and banners. Shell artwork overrides these defaults. Network pictures remain external to this feature. |
| Preferences | Each save changes one preference key. The per-shell total is 1 MiB. Each message still fits the host bridge, so large media belongs in Image Library. Older storage values supply defaults until overwritten. |
| Profile editor | A combined save validates the name and profile fields before updating the member once. |
| Audio and fonts | Place a licensed MP3, OGG, WAV or WOFF2 in src-berry before the preview build. Use letters, numbers, hyphens and underscores for filenames. Use `{audio:clip.mp3}` for playback and select a font by its filename stem. The entire package must fit within 2 MiB. |
| Reminders | On Android and iOS, grant reminder access, enter a title and future local time, and approve OS notifications. The device shows a generic notification. The tile lists reminders and can cancel them. Android alarms are inexact. |
| Profile markup and map | Dragged positions save with shell preferences. Map nodes have a drag handle. A visible countdown updates every minute. The host also supports initially open details. |

Each import gets its own shell identity and grants. Keep testing data in the preview copy. Privacy, federation, security settings and import use native System screens.

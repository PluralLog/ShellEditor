# Build a PluralLog shell

You can start with Daybook (there's a complete and a bare version), a complete shell for fronting, switch logs, journaling, member profiles, chat, notes and polls. You need Node.js 20 or newer. There are no dependencies to install.

1. Edit the files in `src`. Start with `home.html` and `style.css`.
2. Run `npm test` and `npm run build` from the project directory.
3. Copy `shell.json` from `dist` to your phone. Open Webshells in System settings, import the file and choose what to allow.

You can also load the built file in the website editor. Try sample data first. The preview simulates edits and never sends a request to your endpoint.

Daybook requests only the permissions its pages use. Start with sample data and enable scripts in Studio. On a device, saves and switches affect real records. Use a test profile while developing. Users can decline any permission, and each page explains what is missing.

Try setting a greeting under Preferences, then return Home. The connection demo sends only a fixed greeting after review. Replace the placeholder endpoint with your own HTTPS service to get a response. For screens without a public write operation, choose Continue in System.

## Pages and colours

In `config.json`, give your shell a name and set the background, ink and accent colours. Use them in CSS with `var(--background)`, `var(--ink)` and `var(--accent)`.

Map each page name to an HTML file in `pages`. Use `dashboard` for Home. A submenu-only project can omit it. System owns Settings. Add a page called `garden` and use `<button data-page="garden">Garden</button>` to open it. Use `data-native="members"` to visit the built-in members screen.

Write HTML fragments or generate them with React's renderToStaticMarkup before building. Keep files in one directory. The package limit is 2 MiB. System loads one shared stylesheet named `style.css`. It filters markup, removes inline scripts and event handlers, and accepts embedded PNG, JPEG, GIF and WebP images.

## Save a journal entry

Request `journal.add` in the permissions list. A form works even when scripts are off.

```html
<form data-action="journal.add">
  <textarea name="text" required></textarea>
  <button>Save entry</button>
</form>
```

For a custom interaction, request `script`, use `data-event="save"` on the form instead and put this function in `main.js`.

```js
function handle({event, fields, data, page, state}) {
  if (event === 'save') {
    const text = fields.text.trim()
    if (text) return {op: 'journal.add', fields: {text}}
  }
}
```

## Handle events

A button with `data-event` sends its event name. A form also sends its named fields. System sends `load` when a page opens and `refresh` when data changes. Only user interactions can request an operation or change pages.

Return `target` with an element ID and either `text` or filtered `html`. Omit the target to replace the page content. Use text for personal data. Return `page` to open another page or `state` to carry values between events.

Each event runs in a fresh worker for up to 1.5 seconds. There is no direct DOM access, browser storage or fetch. Keep results under 131072 characters. The host supplies the runtime, so editing runtime.js does not change an installed shell.

## Choose permissions

Ask for only what you use. Users can decline each permission. Check for missing data before rendering.

- `members` gives names and IDs. `journal` gives visible entry text and IDs. `front`, `stats` and `polls` give current names, switch statistics and open polls.
- `members.add` takes a name. `members.update` takes an id and name.
- `journal.add` takes text. `journal.update` takes an id and text.
- `switch` takes a memberId.
- `storage` replaces the shell's saved preferences with the fields object. Read them from data.storage. Keep them under 32 KiB.
- `compose`, `editJournal`, `addMember` and `editMember` open System editors.
- `link` asks to open an HTTPS url in the browser.
- `network` requires a fixed HTTPS endpoint in the config. System shows the user the destination and fields before posting JSON. Read the response from data.network on refresh. Show suggested changes for review and use a separate button to save them.

## Add resources

Put a PNG, JPEG, GIF or WebP file beside your HTML and use its filename in an image tag such as `<img src="leaf.png" alt="Leaf">`. The builder embeds images in the package. The size limit includes their encoded bytes.

The event handler also receives `resources`. Read a custom text file with `resources["story.txt"]` or parse a JSON file with `JSON.parse(resources["levels.json"])`. Extra CSS and JavaScript files are available as text. Only style.css and main.js load automatically.

## Swap between the full and bare projects

`src` holds the complete Daybook app. `src-bare` holds a small starting point: one page, a short script and a few styles.

```sh
npm run swap        # switch to the other one
npm run swap bare   # choose src-bare
npm run swap full   # choose src
npm run build
```

Swapping only changes which folder `npm run build` packages. It never moves or overwrites files, so your edits in both folders are kept. The choice is saved in `.source`, which Git ignores.

## How Daybook works

`main.js` has one function per page. Each returns parts: an element ID, its HTML and an optional key. A part is replaced only when its key changes, so a refresh leaves unfinished forms alone. Custom events live in `ACTIONS`. They return an operation, a message to show or nothing to redraw the page.

Home shows who is fronting, unread notes for them and quick switches. Switch logs a front with co-fronting, co-conscious and passive influence roles. The switch log adds, corrects and deletes past records. System asks for confirmation before each delete, hide or archive.

System sends up to 50 detailed records at a time. Use Older and Newer to load other pages. Insights covers the loaded page.

The `examples` folder is not packaged. It keeps the record browser (`records.html` and `actions.json`) as a reference for every operation and its fields.


# Webshells & Support

If you encounter issues with webshell integrations, or have feature requests, do contact us as usual! However, we do not plan to provide implementation support or immense guidance, outside of enhancing the docs from time to time, and making sure there's functional examples if we make breaking changes. We suspect the community has this covered to the degree that's actually needed, and will develop those resources over time. 

If you're unsure whether we'll help with something, just contact us anyways. Worst case scenario we'll clarify it's outside of our scope (and we'll probably still help if we can). 

The JS files provided in the complete example are dense, and not immensely useful. We suggest starting with the docs and the bare example, and building up. The complete example is intended as a brief example of what all a webshell client can do. 

## BerryTree-style shell

`src-berry` is a BerryTree-style interface. Choose it with `npm run swap berry`, then `npm run build`.

`berrytree.json` lists every accepted tag with its arguments, plus image slots and formats, border styles, fonts, field types and default theme colours. Every listed tag is now drawn. `{audio}` and `{spotify}` open links, `{drag}` is fixed in place, and `{countdown}` updates when the page redraws.

Banners, avatars, frames and `{bg:...}` accept the name of a file in `src-berry` or an image saved in Image Library. See `api-wishlist` for the image loader, its limits and requested API additions. Icons are from Lucide; see `src-berry/icons-license.txt`.

### Importing the BerryTree shell

Import `dist/shell.json` in the System client's **Webshells** library. Enable scripts for the dashboard and grant the records you want to use. This package targets the record-capable client in this checkout. If member reads are disabled, the archived shell shows its labeled sample roster.

The Subsystems tile reads and changes native parent membership. Folders can add or remove members, and Templates edits the native defaults used by the new-member form. User Report shows counts for the granted snapshot. Companion is a local named companion with a last-visit time. Friends, Privacy Buckets, Security and Import lead to native Settings.

The separate [client preview](private-preview/README.md) contains the staging patch and its own import file. The normal shell build writes only `dist/shell.json`.

### Showcase profile

`src-berry/profile.txt` is the description of Juniper, the sample member. Paste it into any member's description to try the tags, or edit it to change the sample. In a custom field, `{bg...}` and `{border}` style that field only.

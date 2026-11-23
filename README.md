# Build a PluralLog shell

Start with Daybook, a small journal with a home page and a writing page. You need Node.js 20 or newer. There are no dependencies to install.

1. Edit the files in `src`. Start with `home.html` and `style.css`.
2. Run `npm test` and `npm run build` from the project directory.
3. Copy `shell.json` from `dist` to your phone. Open Webshells in System settings, import the file and choose what to allow.

You can also load the built file in the website editor. Try sample data first. The preview simulates edits and never sends a request to your endpoint.

## Pages and colours

In `config.json`, give your shell a name and set the background, ink and accent colours. Use them in CSS with `var(--background)`, `var(--ink)` and `var(--accent)`.

Map each page name to an HTML file in `pages`. Keep `dashboard` as the starting page. System owns Settings. Add a page called `garden` and use `<button data-page="garden">Garden</button>` to open it. Use `data-native="members"` to visit the built-in members screen.

Write HTML fragments or generate them with React's renderToStaticMarkup before building. Keep files in one directory. The package limit is 1 MiB. System loads one shared stylesheet named `style.css`. It filters markup, removes inline scripts and event handlers, and accepts embedded PNG, JPEG, GIF and WebP images.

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

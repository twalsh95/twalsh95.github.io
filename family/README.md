# Family hub

An unlisted section: nothing on the main site links here, every page has
`<meta name="robots" content="noindex, nofollow">`, and it is in no sitemap or robots.txt.
Keep it that way: no links to it from other pages, and no robots.txt entry.

```
index.html      Hub: one card per entry in apps.json
apps.json       The app list (label, title, slug, status, description)
shared/         family.css (tokens + components), family.js (helpers), icon.svg
template/       Starter for a new app: copy it, don't edit it
```

## Add an app

1. Copy `template/` to a new folder next to it, for example `family/snowglobe/`.
   Use a plain name: lowercase, no spaces, and not starting with `_` or `.`.
2. In the copy, change the name in `<title>`, `apple-mobile-web-app-title`,
   `application-name`, the header `<h1>`, and `name`/`short_name` in `manifest.json`.
3. Write the gift card message in the `<dialog>`.
4. Build the app between the APP CODE markers. Optionally replace the icons in `icons/`
   (192, 512, a 512 maskable with the art inside the middle 80%, and a 180 apple-touch-icon).
5. In `apps.json`, set that entry's `slug` to the folder name and `status` to `"live"`.

Paths are relative, so an app works anywhere as long as `shared/` sits beside its folder.

## Preview

Serve the repo (opening the file directly can't load apps.json), then open
http://localhost:8000/family/.

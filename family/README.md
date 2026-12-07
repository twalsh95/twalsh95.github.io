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

## Rules for every app

1. **Stay in your folder.** Work only in `family/<slug>/`. The one change allowed outside it
   is your own entry in `family/apps.json`. Don't edit `shared/`, `template/`, the hub, or
   any file outside `family/` without asking first.
2. **Stay unlisted.** Keep the `noindex, nofollow` meta tag on every page. Add no links to
   `/family` anywhere on the main site, and never add it to `sitemap.xml` or `robots.txt`.
3. **Relative paths only, no CDNs.** Use `../shared/` for the shared files and `../` for the
   back link. Put fonts, images and libraries inside the app's folder.
4. **Name storage keys after the app.** Every app shares one site with walshclassroom.com.
   Save through `Family.store`, which adds a `family:` prefix and survives private browsing,
   and start each key with the slug: `Family.store.set('<slug>:progress', value)`.
5. **Offline support, if wanted:** put the service worker file inside the app's folder and
   register it with a relative path (`navigator.serviceWorker.register('sw.js')`), so its
   scope is only `/family/<slug>/`. Never put one at the site root or in `family/`.
6. **Test on a phone-sized screen:** 375px wide, in light and dark mode, with no sideways
   scrolling and every button at least 44px.
7. **Deploy by merging a branch.** Commit only `family/` files on a branch, then merge it into
   `main` and push. Don't use `publish-site.bat`: it runs `git add -A` and would publish any
   unfinished work elsewhere in the repo.
8. **The repo is public.** Anything committed, including gift messages, can be read on GitHub
   right away. If a surprise matters, publish that app close to the day.

## Preview

Serve the repo (opening the file directly can't load apps.json). With no Python or Node
installed, this PowerShell one-liner works from the repo folder; Ctrl+C stops it:

```powershell
$l=New-Object Net.HttpListener;$l.Prefixes.Add("http://localhost:8000/");$l.Start();while($l.IsListening){$c=$l.GetContext();$p=Join-Path (Get-Location) ([Uri]::UnescapeDataString($c.Request.Url.AbsolutePath).TrimStart('/'));if(Test-Path $p -PathType Container){$p=Join-Path $p index.html};if(Test-Path $p -PathType Leaf){$b=[IO.File]::ReadAllBytes($p);if($p -like '*.svg'){$c.Response.ContentType='image/svg+xml'};$c.Response.OutputStream.Write($b,0,$b.Length)}else{$c.Response.StatusCode=404};$c.Response.Close()}
```

Then open http://localhost:8000/family/.

# The game's AI proxy (Cloudflare Worker)

This small Worker is the only thing that holds the Anthropic API key. It belongs only to this game: it is not part of Walshclassroom or any school system, and nothing deploys it automatically. You deploy it by hand, once, from this folder.

What it does: checks the page's origin and an access code, applies a rate limit and a daily cap, refuses requests once the month's spending reaches the cap, builds the prompt itself from one fixed request shape, calls Claude Haiku 5.5, and returns the JSON answer. It stores only the running cost and request counts (in KV). Request logs are off.

## One-time setup

You need Node.js (LTS) for `npm` and `wrangler`. This machine has none on the PATH, so install it first (or skip this step if you already have it):

```powershell
winget install OpenJS.NodeJS.LTS
```

Open a new PowerShell window in this folder (`play/table-4c0853/proxy`), then:

```powershell
npm install
```

```powershell
npx wrangler login
```

Create the usage store, then paste the `id` it prints into `wrangler.jsonc` in place of `REPLACE_WITH_KV_ID`:

```powershell
npx wrangler kv namespace create USAGE
```

Set the page addresses allowed to call the Worker. In `wrangler.jsonc`, set `ALLOWED_ORIGINS` to the exact origin the game is served from (scheme and host, no path), comma-separated, for example `https://example.github.io,http://localhost:8765`. Keep the localhost entry for testing.

Add the two secrets. Each command prompts for the value, so it never lands in a file or your shell history:

```powershell
npx wrangler secret put ANTHROPIC_API_KEY
```

```powershell
npx wrangler secret put TABLE_KEYS
```

- `ANTHROPIC_API_KEY`: a key from the Anthropic Console. Create it in a workspace used only for this game.
- `TABLE_KEYS`: the access code(s) you'll type into the game's Settings, comma-separated if more than one. Use a long random phrase (at least 16 characters). To revoke a device, change this secret.

Deploy:

```powershell
npx wrangler deploy
```

Wrangler prints the address, something like `https://table-ai-proxy.<your-subdomain>.workers.dev`. Put that address and your access code into the game: Settings, then Smarter DM (uses AI), then "Test connection".

## Spending protection (set both)

1. **In the Worker:** `MONTHLY_CAP_USD` (default 5) stops calls once the month's estimated cost reaches the cap. `DAILY_MAX` (default 500) caps requests per day. The rate limit allows 20 requests a minute per access code.
2. **In the Anthropic Console (hard backstop):** set a monthly spend limit of $5 on the workspace that owns the key. The Worker's estimate uses token counts and current Haiku 5.5 prices; the Console limit is what Anthropic actually enforces.

The free Cloudflare plan covers this Worker (100,000 requests a day). Workers KV on the free plan allows 1,000 writes a day, and the Worker writes once per AI request, so more than 1,000 AI requests in a day would stop updating the counter (the Console limit still applies).

## Turning it off

- Pause everything: `npx wrangler delete` (or disable the Worker in the Cloudflare dashboard). The game falls back to the offline matcher by itself.
- Cut off one person: change `TABLE_KEYS`.
- Change the cap: edit `MONTHLY_CAP_USD` in `wrangler.jsonc` and deploy again.

## Checking it

```powershell
curl.exe -s -H "x-table-key: YOUR-ACCESS-CODE" https://table-ai-proxy.YOUR-SUBDOMAIN.workers.dev/v1/ping
```

The reply shows this month's estimated spend, the cap, and today's request count.

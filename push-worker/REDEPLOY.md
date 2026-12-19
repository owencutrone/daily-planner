# Redeploy the push Worker (one time, for the Winnipeg time zone change)

Only `worker.js` changed. Same Worker, same KV, same secrets, same URL.

1. Cloudflare dashboard > Workers & Pages > `daily-planner-push` > Edit code.
2. Replace everything with the contents of `push-worker/worker.js` from the repo (main branch). Deploy.
3. Nothing else. Don't touch the KV namespace, the cron, or the VAPID secrets.

What it changes: quiet hours and the daily cap follow the phone's own time zone, which the app sends with every
sync (`settings.tz`, from `Intl.DateTimeFormat().resolvedOptions().timeZone`). If a phone sends no zone, an
unknown zone, or plain `UTC`, the Worker now uses `America/Winnipeg` instead of UTC. Manitoba keeps UTC-5 all
year since November 2026 (tzdata 2026e); the Worker relies on Cloudflare's built-in time zone data for that.
Open the app once after redeploying so it re-syncs. The app works with the old Worker too; the only difference
is the fallback zone when a phone sends none.

Earlier redeploy (already included): quiet-hour reminders dropped instead of sent late, stale reminders dropped,
summaries exempt from the 4 a day cap, cron can't overwrite a sync, identical re-syncs skip KV writes, and the
Worker tells the app what it already sent.

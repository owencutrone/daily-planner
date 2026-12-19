# Redeploy the push Worker (one time, for the reminder-timing fixes)

Only `worker.js` changed. Same Worker, same KV, same secrets, same URL.

1. Cloudflare dashboard > Workers & Pages > `daily-planner-push` > Edit code.
2. Replace everything with the contents of `push-worker/worker.js` from the repo (main branch). Deploy.
3. Nothing else. Don't touch the KV namespace, the cron, or the VAPID secrets.

What it fixes: reminders that fell in quiet hours no longer arrive late at 7 AM; stale reminders are dropped;
the morning/evening summaries are never blocked by the 4 a day cap; a sync can't be overwritten by the 10-minute cron;
identical re-syncs no longer use up the free 1,000 KV writes a day; and it tells the app what it already sent so you never get both.
The app works with the old Worker too, it just keeps those old behaviours until you redeploy.

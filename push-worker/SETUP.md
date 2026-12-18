# Turn on reminders when the app is closed (free, about 5 minutes)

**Why this is needed:** an iPhone web app can only send a notification while it is open. To get one while it is
closed, something on the internet has to send it. This sets up a tiny free helper (a Cloudflare "Worker") that
does only that. Your planner data never leaves your phone; the helper only gets the times and the text of
upcoming reminders.

**Cost:** nothing. Cloudflare's free plan is far more than this needs. No card is asked for.
You do this once. Do steps 1 to 6 on a computer; step 7 on your iPhone.

---

## 1. Make a free Cloudflare account
Go to **dash.cloudflare.com/sign-up**, enter an email and password, and confirm the email they send you.
(You'll land on a page with a sidebar on the left.)

## 2. Make your two keys
On the computer, open the file **push-worker/generate-keys.html** from this project (download it from GitHub, then double-click it).
Press **Make keys**. Two long lines of letters appear: `VAPID_PUBLIC` and `VAPID_PRIVATE`.
Leave that page open; you'll copy from it in step 5.
(Prefer a terminal? `node generate-keys.mjs` prints the same two lines.)

## 3. Make the storage
In the Cloudflare sidebar choose **Storage & Databases** (or "Workers & Pages" › "KV") › **KV** › **Create a namespace**.
Name it `PLANNER` and press **Add**.

## 4. Make the Worker
Sidebar: **Workers & Pages** › **Create** › **Create Worker**. Name it `daily-planner-push` and press **Deploy**
(it deploys a "Hello World" for now; that's fine). Then press **Edit code**. You'll see a code editor:
select everything in it and delete it, then paste the whole contents of **push-worker/worker.js** from this project.
Press **Deploy** (top right) and confirm.

## 5. Connect the storage, keys, and timer
Go back to the Worker's page (click its name) and open **Settings**.

1. **Bindings** › **Add** › **KV namespace**. Variable name: `PLANNER` (capitals, exactly). Namespace: the `PLANNER` one you made. Save.
2. **Variables and Secrets** › **Add**. Type **Secret**, name `VAPID_PUBLIC`, value: the first line from step 2. Add another, name `VAPID_PRIVATE`, value: the second line. Deploy/Save.
3. **Trigger Events** (or "Triggers") › **Add** › **Cron Trigger**. Enter `*/10 * * * *` (every 10 minutes) and save.

Copy your Worker's address from the top of its page. It looks like
`https://daily-planner-push.something.workers.dev`. Opening it in a browser should show `{"ok":true,...}`.

## 6. Check it
Open the address plus `/vapid` (for example `https://daily-planner-push.something.workers.dev/vapid`).
If you see a long `key` you're done with the computer part.

## 7. Turn it on in the app (on the iPhone)
1. Open Daily Planner from its **Home Screen icon** (not Safari).
2. Menu › **Push (closed app)**.
3. Paste your Worker address, press **Turn on**, and tap **Allow** when iPhone asks.
4. Press **Send a test push**, then lock the phone or close the app. A notification should arrive within seconds.

If you use the app and the push arrive at the same moment you may see a reminder twice; that is harmless.

---

## Good to know
- The Worker checks every 10 minutes, so a reminder can arrive up to 10 minutes after its time. (Cloudflare's free plan allows every minute too: change the cron to `* * * * *`, but 10 is gentler on the free limits.)
- It respects the **quiet hours** from the Reminders screen and sends at most **4 per day**.
- The app refreshes the Worker's list each time you open it, covering about the next two days. Open the app at least every day or two.
- To turn off: **Push (closed app)** › **Turn off**. To remove everything: delete the Worker in Cloudflare.
- Never share `VAPID_PRIVATE` or put it in the app or on GitHub.

## Troubleshooting
- **"Open the app from the Home Screen icon"**: iPhone only allows push for apps added via Share › Add to Home Screen. Needs iOS 16.4+.
- **Test says "unknown subscription"**: press Turn off, then Turn on again.
- **Nothing arrives**: check iPhone Settings › Notifications › Daily Planner is allowed, and in Cloudflare the Worker page › **Logs** for errors.
- **Command-line fans:** `wrangler.toml` is included; `npx wrangler kv namespace create PLANNER`, paste the id into it, `npx wrangler secret put VAPID_PUBLIC` / `VAPID_PRIVATE`, then `npx wrangler deploy`.

# What to build next

Updated Dec 19, 2026 (second pass). Research only, no code changed.

## Since the first list

- **Done:** the open-the-app streak is gone from Today, replaced by the Mon–Sun week strip (#49).
- **Mostly there already:** the Sunday Review is a 3-step flow with a Today nudge, and Today
  already says "All done for today" when everything is checked off. These move down to small tweaks.
- **Dropped:** long-press Home Screen shortcuts. iPhone Safari still ignores the manifest
  `shortcuts` field for installed web apps, so it would only work on Android.

## What the well-loved apps do

The planner and habit apps people stick with for years (Things, Structured, My Study Life,
Todoist, and the newer "forgiving" habit trackers) keep people coming back by being **useful
every time you open them**, not by punishing them for staying away:

- **The plan is already there.** Structured and Things open on a clear picture of today
  (a timeline or one short list), so you never wonder where to start.
- **Big work broken into steps**, and a rough "how long will this take" so it fits into the day.
- **Forgiving progress.** Missing one day does not hurt habit forming (Lally, 2010). Weekly
  goals and "never miss twice" beat streaks that reset to zero.
- **Fewer, smarter notifications.** A push that says nothing new trains people to ignore all pushes.
- **School apps** win on exams, the timetable, grades, and knowing what is due before class.

## The list (most important first)

| # | What | Why it helps | Effort |
|---|------|--------------|--------|
| 1 | **Exams and tests in Classes**: an "exam" type with a countdown on Today, a "start studying" reminder a few days before, and a Study button that opens Focus for that class. | Exams are the biggest stress in a school week and what student planners are loved for. Right now an exam is just another assignment. | Medium (1–2 days) |
| 2 | **Today as a simple timeline**: classes, events and timed tasks in time order, with free gaps shown ("Free 2:30–4:00"). Tap a gap to add something there. | You see the shape of the day at a glance and spot when there is time to study. This is what made Structured popular. | Medium (1–2 days) |
| 3 | ✅ Done for tasks (Dec 19). **Small steps inside a task or assignment** ("Essay: outline, draft, edit"), with a little "2 of 3" on the row. | Big assignments feel less scary when the next step is tiny. The most requested feature in student planners. | Medium (1 day) |
| 4 | **Smarter evening push**: only send it when something is still open, and say what ("2 things left: Math sheet, Read ch. 4"). Tapping it opens Today with "Move to tomorrow" ready. | Every notification is worth reading, so you keep trusting them. | Small (half a day) |
| 5 | **Grades at a glance**: each class shows its average from the grades you already enter, plus the last few marks. | You can check how a class is going in one tap instead of reading assignments one by one. | Small–medium (1 day) |
| 6 | **Gentle return after a break**: after 4+ days away, open with "Welcome back": a short list of overdue things to sort (Do today / Move / Drop) and what is coming up. | Coming back to a wall of red is where people give up on planners. This makes restarting easy, with no streak to "lose". | Small (half a day) |
| 7 | **School breaks and days off**: mark holidays or a term end date so classes and class reminders skip those days. | No fake classes on Today or pushes for school during the holidays (relevant right now, over winter break). | Small–medium (1 day) |
| 8 | **Rough time on tasks** ("~30 min"), typed in Quick Add or picked from 15/30/60. Today shows "about 2 h of work left". | You know if the day is realistic before starting. Pairs with the timeline (#2) to fit tasks into free gaps. | Small (half a day) |
| 9 | **Sunday review: sort leftovers step**: add a quick pass over unfinished items (Move to next week / Pick a day / Drop) before choosing priorities. | Starts the week clean instead of carrying a growing pile. The review flow already exists, so this is one extra step. | Small (half a day) |
| 10 | **One-tap capture link**: make `…/#add` open Quick Add straight away, and add a Help note on using it from an iPhone Shortcut, Back Tap or the Action button. | Adding something takes two seconds from anywhere on the phone, which the dropped Home Screen shortcuts cannot do on iPhone. | Small (couple of hours) |
| 11 | **Finish card shows what is next**: under "All done for today", show tomorrow's first class or task. | A clear stopping point plus a calm look at tomorrow, without a reward screen. | Small (an hour or two) |

## Not recommended

- Points, levels, badges or daily login rewards: Owen dislikes them, and they tend to hurt
  long-term use once the novelty wears off.
- AI auto-scheduling of the whole day: popular in paid apps, but it needs a server and an API,
  and moves things around in ways a beginner cannot predict.
- Social or sharing features: a lot of work and risk for a single-user app.

## Sources

- [iOS PWA compatibility notes (firt.dev)](https://firt.dev/notes/pwa-ios/)
- [PWA enhancements, incl. shortcuts (web.dev)](https://web.dev/learn/pwa/enhancements)
- [Best planner apps for students (cal.com)](https://cal.com/blog/planner-apps-for-students)
- [Best digital planner apps, time blocking (ClickUp)](https://clickup.com/blog/digital-planner-apps/)
- [Why your habit tracker resets you to zero (DEV)](https://dev.to/skaraz/why-your-habit-tracker-resets-you-to-zero-and-why-thats-psychologically-damaging-5cho)
- [Missing one day does not matter: the 2010 paper (Indie Hackers)](https://www.indiehackers.com/post/what-if-missing-one-day-on-a-streak-doesnt-actually-matter-rebuilt-my-tracker-around-the-2010-paper-everyone-mis-cites-47370cddb4)
- [Structured: Daily Planner (App Store)](https://apps.apple.com/app/id1499198946)
- [My Study Life (App Store)](https://apple.co/35AgQz2)

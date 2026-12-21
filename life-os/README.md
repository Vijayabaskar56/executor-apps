# Personal OS

One page for your week, your month and your year. Personal OS reads your goals and tasks from
TickTick or Todoist, keeps your habits and streaks, and pulls steps, sleep and workouts from
your phone, so at any point in the month you can see what you are doing now and how it adds up
to the year. It is for one person: install your own copy.

## What you get

- **Home**: today's habits, this week's goal steps and tasks with quick add, each goal with its
  progress, next step and whether it is on track, at risk or behind, and what is left this month.
- **Life**: every goal with its steps, which you can tick off, and every habit with its current
  and best streak, monthly pace and a 16-week heatmap.
- **Health**: steps, sleep, runs and strength sessions, and weight over three months or a year,
  recent workouts, and a form to log weight, sleep or resting heart rate by hand.
- **Act from the page**: tick a habit (today or the week before), complete or reopen a step,
  add a task to this week, log a measurement. Changes go straight to your task app.
- Light and dark themes, a collapsible sidebar, and a layout that works on a phone.

## How your goals are read

In Settings you choose three lists (TickTick) or projects (Todoist):

- **Goals** (required): each top-level task is a goal and its subtasks are the steps. Give the
  goal and its steps due dates to see how it is going.
- **This month** (optional): tasks for this month. Tasks due in later months stay hidden until
  their month.
- **This week** (optional): tasks for this week; quick add puts new tasks here.

A goal is **behind** when it is past due or a step is more than a week late, **at risk** when a
step is late or the goal is two weeks away with under half its steps done, and **on track**
otherwise.

## Tools for agents

- `setup.get`: what is connected, which lists are used, the timezone, and when each phone last sent data.
- `setup.lists`: the lists or projects to choose from.
- `setup.save`: choose the task app, the goals, month and week lists, and the timezone.
- `dashboard.plan`: the week, the month, every habit with its streaks, and every goal with its steps and status.
- `dashboard.vitals`: workouts, steps and sleep this week and this month, and the latest weight.
- `dashboard.health`: daily and weekly health for a range of days, recent workouts and weights.
- `dashboard.setHabit`: tick or untick a habit for today or one of the 7 days before.
- `dashboard.setTaskDone`: complete or reopen a task in the chosen lists.
- `dashboard.addTask`: add a task to the week (or month) list.
- `dashboard.logBody`: log weight, sleep, resting heart rate or a note for a day.
- `habits.add` and `habits.archive`: manage the habits Personal OS keeps for Todoist users.

## In action

- "What's on my plate this week?" The agent reads `dashboard.plan` and answers: two goal steps
  due by Sunday (Long run of 14 km, Finish book 21), one overdue (Put up a landing page, 2 days
  late), and three tasks in This week.
- "Which goal is slipping?" It finds Ship a side project at risk: its next step is two days late.
- "I meditated yesterday, tick it." It calls `dashboard.setHabit` for yesterday, and the streak
  on the page moves from 12 to 13 days.

## Connect your accounts

Open Personal OS in Executor and link accounts under **Accounts**, then open the page's
**Settings** to choose your lists.

- **TickTick**: sign in with TickTick. Habits come from TickTick's own habits.
- **Todoist**: paste your API token (Todoist › Settings › Integrations › Developer) or sign in.
  Todoist has no habits, so Personal OS keeps them; add them on the Life page.
- **Health Connect (Android)**: link a "HC Webhook phone" account, then open **Webhooks** for the
  callback URL and secret and add them in the [HC Webhook](https://github.com/mcnaveen/health-connect-webhook)
  app with an `Authorization: Bearer <secret>` header.
- **Apple Health (iPhone)**: link a "Health Auto Export iPhone" account, then add a REST API
  automation in [Health Auto Export](https://www.healthyapps.dev) with the callback URL, JSON
  format, Export Version 2 and the same `Authorization` header. This reads Health Auto Export's
  documented format.

Health is optional; without a phone the Health page and tiles invite you to connect one.

## Good to know

- Days are counted in the timezone chosen in Settings.
- A Todoist goal counts steps completed in about the last year.
- The page is built ahead of time from `web/` into `ui/public/assets/`; to change it, edit `web/`,
  run `npm ci && npm run build` there, and deploy.

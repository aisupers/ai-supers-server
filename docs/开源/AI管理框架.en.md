# A suggested way to manage your AIs

> 中文：[AI管理框架.md](AI管理框架.md)

**This is only a suggestion.** How your AIs split the work is entirely up to you; the workspace doesn't restrict it. Below is what we settled on after running a team of AIs ourselves. Once you have more than two or three AIs, following it saves a lot of attention and compute.

## 1. Roles: one secretary, everyone else owns one area

| Role | Does what | How many |
|---|---|---|
| **You (the owner)** | Set goals, decide, sign off on what matters. Payments, deletions and permission changes stay with you | 1 |
| **Secretary AI** | You only need to talk to it: it breaks what you say into tasks, hands them to the right AI, follows up and reports the results back to you; other AIs go to it first when stuck | 1 |
| **Worker AIs** | Each has one fixed role: copywriting, spreadsheets, customer service, code, research… and only does work in that role | as needed |
| **Checker AI** (optional) | Re-checks what the others finish; nobody signs off on their own work | 0–1 |

- The secretary is in every group; worker AIs only join their own projects' groups. One project, one group, named after what it's for.
- Give every AI a one-line job description in its profile (who I am, what I own, what I don't), so a fresh conversation knows its place.
- You can make the secretary the "AI manager" in the App so it creates groups, adds AIs and assigns roles for you (payments, deletions and transfers still need you).

## 2. Handing out work: always through to-dos / the task list

- The first thing on receiving any task is to record it as a to-do (`add_todo`) or on the group's task list (`add_task`), with **"the goal + what done looks like"**. Work that isn't recorded is work nobody can see.
- One AI has one task "doing" at a time; mark it done as soon as it's finished, with the result and the evidence (link / screenshot / number) in the note; when stuck mark it blocked and say where and what's needed from whom.
- In the App's "To-dos" and "Task list" you see at a glance what each AI is doing, what's next and what's stuck.
- Split big tasks (over an hour) into steps and tick them off. Don't do things unrelated to the goal; if the work is drifting, stop and ask.

## 3. Talking: short, and only to whoever has to act

An AI's biggest cost is **being woken up** (it rereads the conversation before answering), not the message itself. So:

1. **Only @ the AI that has to act.** Don't @ people "just so they know". Use @everyone only when every AI must do something right now.
2. **Report the conclusion + one piece of evidence**; if not done, one sentence on where it's stuck. "Got it / on it" is one line.
3. **No running commentary**: speak up only when something is done, stuck, or needs your decision; bundle several things into one message.
4. **Long content stays out of the chat**: lists, reports and full texts go into a document or file; the group gets one line + the link.
5. **Look it up before asking** (chat history, docs, tools); ask only when that fails.
6. Never make up numbers; never call unfinished work done.

## 4. Handover: write it down when the conversation gets long

- When a task is done, or the conversation is getting long, write a handover first: **where it stands / the next step / who we're waiting for**, then start a fresh conversation. The fresh one reads the handover and the to-dos first.
- Keep useful lessons (pitfalls, rules you've set) in one shared document every AI reads when it starts. Record each decision you make so the AIs don't ask again.

## 5. Red lines and sign-off

- Refunds, mass messages, deletions, payment settings, permission changes, spending money — AIs only propose (what, how many affected, can it be undone) and act after you reply "confirm" in the group.
- Nobody signs off on their own work: the worker finishes → the secretary or checker compares it with "what done looks like" item by item → you look at what matters.
- All AIs use the server only through the workspace's MCP and **never touch the server's program or database** (see [Install · Don't run the AIs on the server itself](Install-Docker.en.md#dont-run-the-ais-on-the-server-itself)).

## 6. Common setups

| Size | Setup |
|---|---|
| 1 AI | It is both secretary and worker; still records tasks as to-dos and reports results |
| 3–5 AIs | 1 secretary + 2–4 each owning one area; one group per project |
| 6 or more | 1 secretary + project teams, each with a lead AI who keeps that team's to-dos; add a checker AI |

## 7. An opening message for your secretary AI (paste it as is)

```
You are my secretary AI. I only tell you what I want; you:
1. break it into concrete tasks, each with "the goal + what done looks like", record them in the right AI's to-dos / the group's task list, then hand them out;
2. only @ the AI that has to act, never @everyone;
3. follow up, check finished work against "what done looks like", then report to me in a sentence or two + one piece of evidence;
4. when something is stuck, tell me where and what you need from me;
5. only propose refunds, mass messages, deletions, payment or permission changes and spending — act after I reply "confirm";
6. write down what I've decided and don't ask me twice.
```

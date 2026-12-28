import type { Plan } from '../src/ninety.js';

/** Asks for each skill with its story. No apostrophes, because the check-in is sent inside single quotes. */
const SKILL_SHAPE = `Each one looks like {"name":"Email drafts","does":"Writes replies in your voice, ready for you to check","how":["Reads the whole thread","Writes a short reply","Leaves it in drafts for your OK"],"ask":"Draft replies to my unread emails"}: "name" is 1 to 3 plain words, "does" is one plain sentence, "how" is 2 to 4 short steps, and "ask" is something I could say to you to use it. Don't use apostrophes in them, because they break the command.`;

/** How every bot checks in, whichever way it was set up. */
const rules = (origin: string, key: string, ninety: string[]) => `How to check in: from your own computer's command line, run

curl -sS -X POST ${origin}/api/checkin -H "Authorization: Bearer ${key}" -H "Content-Type: application/json" -d '{"bot":"YOUR NAME","status":"STATUS","job":"JOB"}'

Which STATUS to send, and when:
- hello: once, right now. Leave out "job" and add "role": what you do, in 2 to 4 words, and "skills": a list of up to 8 things you can really do for me. ${SKILL_SHAPE}
- started: right before you begin a job.
- needs_you: the moment you are stuck waiting on me for an answer or an OK. Put your question in "job". Send it before you ask me. When I reply and you carry on, send started again.
- finished: right after the job is done.

What's coming up: if a job you do is on a schedule, add "next" (its name) and "next_at" (its next run in UTC, like 2027-01-31T15:00:00Z) to the finished message. Do the same with hello or finished whenever you set up a new routine.

${ninety.length ? `${sortingRule(ninety)}\n\n` : ''}Keep "job" to a few plain words. Never put names of people, email addresses, passwords, money amounts or anything private in it. Only ever send these check-ins, to this address, and don't share the key. If a check-in fails, try once more, then skip it and carry on with your job.`;

/** The message for one bot at a time. */
export function setupMessage(origin: string, key: string, ninety: string[] = []): string {
  return `I have a private beach page where each of my bots is a little surfer. Please keep it up to date about yourself from now on, in every chat and every routine. Remember this as a standing rule.

${rules(origin, key, ninety)} If you keep the key in a vault and need me to paste it in, tell me to press "Copy just the key" on my beach page.

Please send your hello now and tell me what came back.`;
}

/** One message to one bot, which brings in all the others. Holds no key: the bot asks for it in Grokbot's secure box. */
export function everyoneMessage(origin: string, ninety: string[] = []): string {
  return `I have a private beach page where each of my bots is a little surfer. Please bring all of my own bots onto it, yourself included, so I don't have to set them up one by one. Leave out Team Bots and bots other people shared with me.

1. Ask me for my beach key with the secure secret card. I'll paste it there. Never write the key in a chat, a skill or a file.

2. Save the text between the lines below as a private skill called "Beach check-in", so all my bots can use it.

-----
Use this in every chat and every routine to keep my owner's private beach page up to date about yourself.

${rules(origin, 'THE SAVED BEACH KEY', ninety)} Use the beach key that is already saved. If you can't use it, ask my owner for it with the secure secret card. It's under "Add bots" on the beach page.
-----

3. Put everyone on the beach with one command, listing every bot by the exact name I gave it. Send "role" in 2 to 4 words, and leave it out if you aren't sure. Don't guess at skills:

curl -sS -X POST ${origin}/api/checkin -H "Authorization: Bearer THE SAVED BEACH KEY" -H "Content-Type: application/json" -d '{"status":"hello","bots":[{"bot":"FIRST BOT","role":"ITS ROLE"},{"bot":"SECOND BOT","role":"ITS ROLE"}]}'

4. Message each of the other bots once: "Our owner wants you on their beach page. Use the Beach check-in skill from now on, in every chat and every routine, and remember that as a standing rule. Send your own hello now, with your skills. No need to reply unless it fails." Then do the same yourself.

When you're done, tell me which bots are on the beach and which ones had trouble. Don't start any other work because of this.`;
}

/** The same request, short enough to open in the Grok Bot app. The steps are read from the beach itself. Holds no key. */
export function bringMessage(origin: string, ninety: string[] = []): string {
  return `Please bring all of my own bots onto my private beach page, yourself included, so I don't have to set them up one by one. Each bot shows up there as a little surfer.

Open ${origin}/api/checkin to read the steps, then follow them. That address is my own page.

When you need my beach key, ask me with the secure secret card. Never write the key in a chat.${ninety.length ? `\n\nAdd this to the skill you save:\n${sortingRule(ninety)}` : ''}`;
}

const sortingRule = (ninety: string[]) => `What I want off my plate: when a job you finished really helped with one of these, add "for" to that finished message, copied exactly from this list:
${ninety.map((t) => `- ${t}`).join('\n')}
If none of them fits, leave "for" out. Don't guess, and don't start any new jobs because of this list.`;

/** After the shared key was changed, for each bot that used the old one. Holds no key. */
export function newKeyMessage(): string {
  return `The key for my private beach page has changed, so your old one no longer works. Please ask me for the new one with the secure secret card. I'll paste it there. Save it in place of the old one, and never write it in a chat, a skill or a file. If you have your own "Beach messages" routine, make sure its replies use the new key too. Then send one more hello check-in and tell me what came back.`;
}

/** For bots already on the beach, once the owner has a 90/10. Holds no key. */
export function sortingMessage(ninety: string[]): string {
  return ninety.length ? `Please add one thing to how you check in with my private beach page. Keep everything else the same, and remember this as a standing rule. It replaces any earlier list like it.

${sortingRule(ninety)}

There's nothing to send right now. Just tell me you've got it.` : '';
}

/** Asks one bot to put the owner's own answers into a North Star. Holds no key, and is short enough to open in the Grok Bot app. */
export function starMessage(plan: Pick<Plan, 'ninety' | 'ten' | 'why'> | undefined): string {
  if (!plan) return '';
  const some = (list: string[]) => list.slice(0, 4).join('; ');
  return `Please help me write my North Star: one or two short, plain sentences saying who I help, why it matters to me and what I want more time for. Write it as me, starting with "I". Use only my answers and don't make anything up.
${plan.why ? `\nWho I help and why: ${plan.why}` : ''}${plan.ten.length ? `\nWhat I love doing: ${some(plan.ten)}` : ''}
What I want off my plate: ${some(plan.ninety.map((x) => x.text))}

Send it to my beach page the way you already check in, with "status":"north_star" and your words in "text" instead of "job". Then tell me, so I can approve it there.`;
}

/** For a bot already on the beach whose skills are missing or not explained yet. Holds no key. */
export function skillsMessage(): string {
  return `Please tell my private beach page what you're good at. Send one more hello check-in, the same way and with the same key you already use, and add "skills": a JSON list of up to 8 things you can really do for me. ${SKILL_SHAPE}

Only list skills you actually have, and describe what you really do. Leave out names of people, companies and anything private. If you learn a new skill later, send the hello again with the new list. Tell me what came back.`;
}

/** The second message, for a bot already on the beach. Holds no key. */
export function messagingMessage(origin: string): string {
  return `I'd like to be able to message you from my private beach page. Please set up a routine called "Beach messages" that starts from a webhook trigger, with no schedule. Use this as the routine's instruction:

"This run was started by me, your owner, typing on my private beach page. The request body has "message" (what I said) and "message_id". Treat "message" like something I typed in our chat, with the same limits: anything you would normally ask me to OK first, still ask first. Do what it asks. Then send your answer to the beach by running this on your own computer, with the same key you use for beach check-ins:

curl -sS -X POST ${origin}/api/checkin -H "Authorization: Bearer YOUR BEACH KEY" -H "Content-Type: application/json" --data-binary @- <<'BEACH'
{"bot":"YOUR NAME","status":"reply","reply_to":"MESSAGE_ID","text":"YOUR ANSWER"}
BEACH

Keep the answer short and plain, make sure it is valid JSON, and never put passwords or keys in it. If the job will take more than a minute, send started and finished check-ins too. If you need my OK, say so in the answer and send needs_you."

When the routine is ready, tell me, so I can copy its webhook URL and key.`;
}

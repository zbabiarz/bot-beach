# Bot Beach

Your Grok Bots, as little surfers on your own private beach. See who's working, who's napping and who needs you. Chat with them, call a huddle, or send one to the tiki bar.

Free, and brought to you by [The AI Surfer](https://www.theaisurfer.com/).

**Just want a look?** Download `Bot Beach demo.html` and double-click it. The bots in it are pretend.

## Set up your own

You need a free [GitHub](https://github.com/signup) account and a free [Vercel](https://vercel.com/signup) account. GitHub keeps your copy, and Vercel puts it online.

1. **Press the button,** and sign in with GitHub. If you have more than one team, check the one Vercel picked and switch it if it's wrong. Leave the code reviews off, because they cost extra. Press Create.

   [![Install Bot Beach](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fzbabiarz%2Fbot-beach&project-name=bot-beach&repository-name=bot-beach&stores=%5B%7B%22type%22%3A%22integration%22%2C%22integrationSlug%22%3A%22upstash%22%2C%22productSlug%22%3A%22upstash-kv%22%2C%22protocol%22%3A%22storage%22%7D%5D)

2. **Add the free storage.** Next to "Upstash for Redis", press Add and accept the terms. Switch **Auto Upgrade** off, scroll down to the plans and choose **Free**. Press Continue, Create, then Done. Vercel may ask for your passkey or a code to check it's you. Then your beach starts building by itself.
3. **Open your beach** when Vercel says it's ready. Choose a password and save the private link it shows you.
4. **Add your bots.** Press "Bring in all my bots" and send the message in Grok Bot. When it opens a secure box for your key, paste. The key is already copied. Prefer one at a time? Pick "Just one".

### Want your Grok Bot to guide you?

Send this to your main Grok Bot, then press the button above. You click in your own browser, and it tells you what to press.

> Please guide me while I set up my own Bot Beach. Read https://raw.githubusercontent.com/zbabiarz/bot-beach/main/public/guide.txt and follow it. I'll do the clicking in my own browser, so don't do the setup in yours. Tell me one step at a time and wait for me to say it's done. Never ask me for a password, code or private link in this chat. Only use free plans, and never tell me to add a card.

### Rather have it do the clicking?

Send this to your main Grok Bot. Claude (with Claude in Chrome) and ChatGPT (with its cloud browser) can do it too, on their paid plans.

> Please help me set up my own Bot Beach. Read https://raw.githubusercontent.com/zbabiarz/bot-beach/main/public/helper.txt and follow it step by step, using your browser. Do the clicking for me. Stop and let me take over whenever it's time to sign in, make an account, enter a code or accept terms. Never ask me for a password in this chat. Only use free plans, and never add a card.

All your Grok Bots share the same sign-ins on their computer, so sign out of Vercel and GitHub there when you're done.

## Good to know

- **It has to be online for real bots.** Grok Bots work from the cloud, so they can't reach a page that only runs on your computer.
- **Free for personal use.** Vercel's free plan is for personal, non-commercial use. For a business, its terms call for a paid plan.
- **Free storage.** The storage allows 500,000 requests a month. The beach asks once every 5 to 10 seconds while you have it open, and rests when you don't.
- **One free storage per account.** If you already use Upstash's free plan for something else, it may not let you add another.
- **Bots take a moment.** An answer in the beach chat can take a few minutes.
- **Use it or lose it.** Upstash deletes a free database after about 30 days with no activity at all. It emails you first.
- **If a brand new beach already asks for a password you didn't choose,** someone else opened it first. Delete the project in Vercel and install again.

## Is it safe?

- Your copy is yours. Nothing is sent to The AI Surfer.
- The page needs your password. It's stored scrambled, and wrong guesses are limited.
- A bot's key can only post updates. It can't read your beach or message your other bots.
- "Just one" makes a key that only works for that one bot. "All my bots" uses one key they share.
- If a key gets out, press "Change this key" under Add bots. To shut a bot out, open its card and press "Take off the beach".
- Ask your bots to keep private details out of their updates. The message you send them already does.

## Forgot your password?

Open the private link you saved on day one and choose a new one.

## For developers

`npm install`, `npm run dev`, `npm test`. No settings needed on your own computer.

## License

The code is free to use, change and share under the [MIT License](LICENSE). The AI Surfer name and logo belong to The AI Surfer.

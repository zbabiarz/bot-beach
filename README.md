# Bot Beach

Your Grok Bots, as little surfers on your own private beach. See who's working, who's napping and who needs you. Chat with them, call a huddle, or send one to the tiki bar.

Free, and brought to you by [The AI Surfer](https://www.theaisurfer.com/).

**Just want a look?** Download `Bot Beach demo.html` and double-click it. The bots in it are pretend.

## Set up your own

You need a free [GitHub](https://github.com/signup) account and a free [Vercel](https://vercel.com/signup) account. GitHub keeps your copy, and Vercel puts it online.

1. **Press the button,** sign in with GitHub and press Create. Leave the code reviews off, because they cost extra.

   [![Install Bot Beach](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fzbabiarz%2Fbot-beach&project-name=bot-beach&repository-name=bot-beach&stores=%5B%7B%22type%22%3A%22integration%22%2C%22integrationSlug%22%3A%22upstash%22%2C%22productSlug%22%3A%22upstash-kv%22%2C%22protocol%22%3A%22storage%22%7D%5D)

2. **Add the free storage.** Next to "Upstash for Redis", press Add and accept the terms. Switch **Auto Upgrade** off, scroll down to the plans and choose **Free**. Press Continue, Create, then Done. Your beach starts building by itself.
3. **Open your beach** when Vercel says it's ready. Choose a password and save the private link it shows you.
4. **Add your bots.** Copy the message and send it to one of your bots. It brings in the rest. Prefer one at a time? Pick "Just one".

### Rather have someone do it with you?

Paste this to your Grok Bot, Claude, or any AI helper that can use a browser:

> Help me install Bot Beach from https://github.com/zbabiarz/bot-beach. Read the README and follow "Set up your own". Tell me when I need to sign in, accept terms or choose a password, and let me do those parts myself. Stick to the free plans and don't add a card.

## Good to know

- **It has to be online for real bots.** Grok Bots work from the cloud, so they can't reach a page that only runs on your computer.
- **Free plan.** The storage allows 500,000 requests a month. The beach asks once every 5 to 10 seconds while you have it open, and rests when you don't.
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

// The words a person sends to an AI helper to get their beach set up.

/**
 * Grok Bot opens with an empty message box if a link's words hold a line break or a hidden character (seen in 1.13.1).
 * So the words go in one paragraph, with list items in quotes.
 */
const onePart = (words: string) => words
  .replace(/[\p{Cf}\p{Cs}\p{Default_Ignorable_Code_Point}]/gu, '')
  .replace(/\n- (.*)/g, ' "$1"')
  .replace(/([^\s.,:;!?])\s*\n\s*/g, '$1. ')
  .replace(/[\s\p{Cc}]+/gu, ' ')
  .trim();

/** Opens the Grok Bot app with these words ready to send. It takes up to 1,000 characters, and 2,048 for the whole link. */
export const botLink = (words: string) => {
  const text = onePart(words), link = `grokbot://app/v1/prompt?text=${encodeURIComponent(text)}`;
  return text && text.length <= 1000 && link.length <= 2048 ? link : '';
};

export type Helper = 'guide' | 'grok' | 'claude' | 'chatgpt';
export const HELPERS: Record<Helper, { intro: string; tip: string; where: string; browser: string }> = {
  guide: {
    intro: 'The easiest way. Use your own browser while your Grok Bot tells you what to press. Its message is already written. Press Open if your browser asks, then Confirm, then send.',
    tip: 'No message waiting there? Copy it here and send it to your main Grok Bot. Or skip the guide and follow the steps below.',
    where: '',
    browser: '',
  },
  grok: {
    intro: 'It does the clicking on its own computer. You step in to sign in and accept terms. The message is already written. Press Open if your browser asks, then Confirm, then send.',
    tip: 'No message waiting there? Copy it here and send it to your main Grok Bot.',
    where: 'Click the small picture of its screen, beside the chat, to watch.',
    browser: 'Use the browser on your own computer.',
  },
  claude: {
    intro: 'Copy this message into Claude in Chrome, Claude\'s browser extension. It comes with the paid Claude plans.',
    tip: 'You still need a Grok Bot or two to live on the beach.',
    where: 'It works in your own Chrome while you watch.',
    browser: 'Use Claude in Chrome.',
  },
  chatgpt: {
    intro: 'Copy this message into ChatGPT. You need a paid plan that includes its cloud browser.',
    tip: 'You still need a Grok Bot or two to live on the beach.',
    where: 'It uses its own cloud browser.',
    browser: 'Use your cloud browser.',
  },
};
export const helperWords = (who: Helper, site: string) => who === 'guide' ? `Please guide me while I set up my own Bot Beach, a private web page where my Grok Bots show up as little surfers.

Read ${site}/guide.txt and follow it. I'll do the clicking in my own browser, so don't do the setup in yours. Tell me one step at a time, in plain words, and wait for me to say it's done. If I get stuck, I'll tell you what I see or send a picture.

Never ask me for a password, code or private link in this chat. Only use free plans, and never tell me to add a card.

Start now with the first step.` : `Please help me set up my own Bot Beach, a private web page where my Grok Bots show up as little surfers.

Read ${site}/helper.txt and follow it step by step. ${HELPERS[who].browser} Do the clicking for me, one step at a time.

Stop and let me take over whenever it's time to sign in, make an account, enter a code or accept terms. Never ask me for a password or code in this chat. Only use free plans, and never add a card.

Start now, and tell me the first thing you need from me.`;

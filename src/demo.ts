// Pretend bots. They send the same events real bots will send.
import type { Plan } from './ninety';
import type { BeachEvent, Shape, SkillInfo } from './state';

interface Actor { id: string; name: string; role: string; shape: Shape; color: string; skills: string[]; jobs: string[] }

const CAST: Actor[] = [
  { id: 'sandy', name: 'Sandy', role: 'Inbox helper', shape: 'flower', color: '#f02c86', skills: ['Sort email', 'Draft replies', 'Spot urgent mail'], jobs: ['Sort the morning inbox', 'Draft three replies', 'Flag urgent emails'] },
  { id: 'finn', name: 'Finn', role: 'Researcher', shape: 'hex', color: '#35b34a', skills: ['Research', 'Compare prices', 'Read long docs', 'Fact checks', 'Summaries'], jobs: ['Compare five suppliers', 'Read up on a new lead', 'Check competitor prices'] },
  { id: 'sunny', name: 'Sunny', role: 'Social posts', shape: 'round', color: '#ff7a1a', skills: ['Captions', 'Photo picks', 'Post planning', 'Hashtags'], jobs: ['Write three captions', 'Pick this week\'s photos', 'Plan Friday\'s post'] },
  { id: 'marina', name: 'Marina', role: 'Calendar keeper', shape: 'drop', color: '#7b45e0', skills: ['Scheduling', 'Call prep', 'Reminders'], jobs: ['Tidy up tomorrow\'s calendar', 'Prep notes for a call', 'Find a time to meet'] },
  { id: 'reef', name: 'Reef', role: 'Follow-ups', shape: 'star', color: '#10ab9c', skills: ['Follow-ups', 'Thank-you notes'], jobs: ['Follow up with two leads', 'Send a thank-you note', 'Update the contact list'] },
  { id: 'pebble', name: 'Pebble', role: 'Bookkeeper', shape: 'square', color: '#2f7df2', skills: ['Receipts', 'Invoices', 'Weekly totals', 'Spreadsheets'], jobs: ['Match yesterday\'s receipts', 'Check unpaid invoices', 'Total up the week'] },
  { id: 'coral', name: 'Coral', role: 'Customer reviews', shape: 'heart', color: '#ee3345', skills: ['Review replies', 'Spot complaints', 'Summaries'], jobs: ['Read new reviews', 'Draft a review reply', 'Spot common complaints'] },
  { id: 'dune', name: 'Dune', role: 'Weekly report', shape: 'clover', color: '#e5a713', skills: ['Weekly reports'], jobs: ['Build the weekly report'] },
];
/** What the pretend bots say about their skills: what it does, how, and something to say. */
const STORIES: Record<string, [string, string, string]> = {
  'Sort email': ['Puts every new email in the right pile, so you only see what matters.', 'Reads what came in overnight\nSorts it into reply, read later and ignore\nTells you what is left', 'Sort my inbox'],
  'Draft replies': ['Writes replies in your voice, ready for you to check.', 'Reads the whole thread\nWrites a short reply\nLeaves it in drafts for your OK', 'Draft replies to my unread emails'],
  'Spot urgent mail': ['Tells you right away when an email can\'t wait.', 'Watches for deadlines and upset customers\nSends you one line about it', 'Is anything urgent in my inbox?'],
  'Research': ['Digs into a topic and comes back with the short version.', 'Searches several sources\nChecks that they agree\nWrites one page with links', 'Research standing desks for a small office'],
  'Compare prices': ['Lines up prices so the best deal is easy to see.', 'Finds who sells it\nAdds up shipping and fees\nMakes a simple table', 'Compare prices for business cards'],
  'Read long docs': ['Reads the long thing so you don\'t have to.', 'Reads it start to finish\nPulls out dates, costs and catches', 'Read this contract and tell me the catches'],
  'Fact checks': ['Checks a claim before you repeat it.', 'Finds where the claim came from\nLooks for a second source', 'Is this statistic true?'],
  'Summaries': ['Turns a lot of words into a few good ones.', 'Finds the main points\nLeaves out the rest', 'Sum this up in five lines'],
  'Captions': ['Writes captions that sound like you.', 'Looks at your past posts\nWrites three to pick from', 'Write a caption for my new photo'],
  'Photo picks': ['Picks the photos most likely to do well.', 'Looks through this week\'s photos\nPicks the clearest and brightest', 'Pick three photos for this week'],
  'Post planning': ['Plans a week of posts in one go.', 'Checks what is coming up\nSpreads ideas over the week\nAsks for your OK', 'Plan my posts for next week'],
  'Hashtags': ['Finds tags your customers really use.', 'Checks what similar accounts use\nKeeps the five best', 'Give me hashtags for this post'],
  'Scheduling': ['Finds a time that works and puts it on your calendar.', 'Checks your calendar\nOffers three times\nBooks the one they pick', 'Find a time to meet next week'],
  'Call prep': ['Gives you one page to read before each call.', 'Looks up who you are meeting\nFinds your last messages\nLists what to ask', 'Prep me for my next call'],
  'Reminders': ['Nudges you before things slip.', 'Keeps a list of what you promised\nReminds you the day before', 'Remind me to send the invoice on Friday'],
  'Follow-ups': ['Makes sure nobody is left waiting.', 'Finds messages with no answer\nWrites a friendly nudge\nWaits for your OK to send', 'Who should I follow up with?'],
  'Thank-you notes': ['Writes a warm thank-you after every sale.', 'Looks up what they bought\nWrites two or three lines', 'Write a thank-you note to a new customer'],
  'Receipts': ['Matches receipts to what you spent.', 'Collects receipts from email\nMatches each one to a payment\nAsks about the odd ones', 'Match my receipts from this week'],
  'Invoices': ['Keeps track of who still owes you.', 'Checks what has been paid\nLists what is late', 'Which invoices are still unpaid?'],
  'Weekly totals': ['Adds up your week, money in and money out.', 'Adds up sales and spending\nCompares it with last week', 'How did we do this week?'],
  'Spreadsheets': ['Builds and tidies spreadsheets for you.', 'Asks what you want to see\nBuilds the sheet\nChecks the sums', 'Make a sheet to track my expenses'],
  'Review replies': ['Answers customer reviews kindly and quickly.', 'Reads the review\nWrites a reply that fits\nWaits for your OK', 'Draft replies to our new reviews'],
  'Spot complaints': ['Finds what keeps annoying customers.', 'Reads every review\nGroups the same complaints together', 'What do customers complain about most?'],
  'Weekly reports': ['Sends one clear report every Friday.', 'Collects the numbers\nPoints out what changed', 'Build this week\'s report'],
};
const explained = (skills: string[]): SkillInfo[] => skills.filter((n) => STORIES[n]).map((name) => ({ name, does: STORIES[name][0], how: STORIES[name][1], ask: STORIES[name][2] }));
const ASKS: Record<string, string> = {
  sunny: 'Okay to post the sunset photo?', reef: 'Which lead should I call first?', sandy: 'Is this email okay to send?',
  marina: 'Move Tuesday\'s call to 2?', pebble: 'Is this receipt for the business?',
};
/** A pretend owner's 90/10. One line has no help yet, and some jobs are left to sort. */
export const demoPlan = (): Plan => ({
  ninety: [{ id: 'mail', text: 'Sorting email' }, { id: 'books', text: 'Bookkeeping' }, { id: 'posts', text: 'Writing social posts' }, { id: 'leads', text: 'Chasing follow-ups' }, { id: 'travel', text: 'Booking travel' }],
  ten: ['Teaching', 'Making things', 'Time with customers'], sorted: [], felt: [],
  why: 'Small shop owners. I grew up in one and saw how hard it is.', star: 'I help small shop owners get their evenings back, because I grew up in a shop and saw what it takes.',
});
const HELPS: Record<string, string> = { sandy: 'mail', pebble: 'books', sunny: 'posts', reef: 'leads' };
const MIN = 60_000, HOUR = 60 * MIN;

/** Starts the pretend day and returns a function that stops it. */
export function startDemo(emit: (e: BeachEvent) => void, now = Date.now()): () => void {
  const timers = new Set<ReturnType<typeof setTimeout>>();
  const after = (ms: number, fn: () => void) => {
    const t = setTimeout(() => { timers.delete(t); fn(); }, ms);
    timers.add(t);
  };
  const turn: Record<string, number> = {};
  const nextJob = (a: Actor) => a.jobs[(turn[a.id] = (turn[a.id] ?? -1) + 1) % a.jobs.length];
  const midnight = new Date(now).setHours(0, 0, 0, 0);
  let asking: string | null = 'sunny';

  for (const a of CAST) {
    const seen = a.id === 'dune' ? now - 50 * HOUR : midnight;
    emit({ type: 'hello', botId: a.id, at: seen, name: a.name, role: a.role, shape: a.shape, color: a.color, skills: a.skills, skillInfo: explained(a.skills) });
    if (a.id === 'dune') { emit({ type: 'finished', botId: a.id, at: seen, task: a.jobs[0] }); continue; }
    // Earlier wins, kept inside today even just after midnight.
    a.jobs.slice(1).forEach((task, i) => emit({ type: 'finished', botId: a.id, at: midnight + (now - midnight) * (0.55 + i * 0.3), task, for: HELPS[a.id] }));
  }

  const start = (a: Actor, secs: number) => {
    const task = nextJob(a);
    emit({ type: 'started', botId: a.id, at: Date.now(), task });
    if (a.jobs.length > 1) emit({ type: 'next', botId: a.id, at: Date.now(), title: a.jobs[(turn[a.id] + 1) % a.jobs.length], when: Date.now() + (secs + 70) * 1000 });
    after(secs * 1000, () => {
      if (!asking && ASKS[a.id] && Math.random() < 0.35) {
        asking = a.id;
        emit({ type: 'needs_you', botId: a.id, at: Date.now(), task: ASKS[a.id] });
        after(35_000, () => { asking = null; finish(a, task); });
      } else finish(a, task);
    });
  };
  const finish = (a: Actor, task: string) => {
    const at = Date.now(), rest = 40 + Math.random() * 60;
    emit({ type: 'finished', botId: a.id, at, task, for: HELPS[a.id] });
    emit({ type: 'next', botId: a.id, at, title: a.jobs[((turn[a.id] ?? -1) + 1) % a.jobs.length], when: at + rest * 1000 });
    after(rest * 1000, () => start(a, 25 + Math.random() * 45));
  };

  const by = (id: string) => CAST.find((a) => a.id === id)!;
  start(by('sandy'), 45);
  start(by('marina'), 70);
  start(by('pebble'), 95);
  emit({ type: 'needs_you', botId: 'sunny', at: Date.now(), task: ASKS.sunny });
  after(50_000, () => { asking = null; finish(by('sunny'), 'Pick the sunset photo'); });
  (['finn', 'reef', 'coral'] as const).forEach((id, i) => {
    const wait = (28 + i * 24) * 1000;
    emit({ type: 'next', botId: id, at: Date.now(), title: by(id).jobs[0], when: Date.now() + wait });
    after(wait, () => start(by(id), 35 + i * 10));
  });
  return () => { timers.forEach(clearTimeout); timers.clear(); };
}

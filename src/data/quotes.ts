export interface Quote {
  text: string;
  author: string;
}

export const MOTIVATIONAL_QUOTES: Quote[] = [
  {
    text: 'We are what we repeatedly do. Excellence, then, is not an act, but a habit.',
    author: 'Will Durant',
  },
  {
    text: 'Small daily improvements over time lead to remarkable results.',
    author: 'Robin Sharma',
  },
  {
    text: 'You do not rise to the level of your goals. You fall to the level of your systems.',
    author: 'James Clear',
  },
  {
    text: 'Success is the sum of small efforts, repeated day in and day out.',
    author: 'Robert Collier',
  },
  {
    text: 'Motivation is what gets you started. Habit is what keeps you going.',
    author: 'Jim Ryun',
  },
  {
    text: 'The secret of your future is hidden in your daily routine.',
    author: 'Mike Murdock',
  },
  {
    text: 'Discipline is choosing between what you want now and what you want most.',
    author: 'Abraham Lincoln',
  },
  {
    text: 'First forget inspiration. Habit is more dependable.',
    author: 'Octavia Butler',
  },
  {
    text: 'It is easier to keep up than to catch up. Protect your next small win.',
    author: 'Anonymous',
  },
  {
    text: 'Focus on the trajectory, not just today’s snapshot. Consistency compounds.',
    author: 'Anonymous',
  },
];

export function getDailyQuote(dateKey: string, offset: number = 0): Quote {
  let hash = 0;
  for (let i = 0; i < dateKey.length; i++) {
    hash = (hash * 31 + dateKey.charCodeAt(i)) >>> 0;
  }
  const index = (hash + offset + MOTIVATIONAL_QUOTES.length * 10) % MOTIVATIONAL_QUOTES.length;
  return MOTIVATIONAL_QUOTES[index];
}

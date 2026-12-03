// Captions of the /2027 page, in vignette order (see scenes.ts).
// A stat value of null displays "???" until the real figure is known.
export interface Stat {
  label: string;
  value: number | null;
}

export interface Chapter {
  title: string;
  text?: string;
  stats?: Stat[];
  // Month name drawn in 3D letters floating above the vignette.
  month?: string;
}

export const chapters: Chapter[] = [
  { title: 'Let’s dive into the past year' },
  { title: 'Landing pages' },
  { title: 'A new partner!', month: 'April', text: 'And lots of emails.' },
  { title: 'Non-profit work' },
  { title: 'Wireframes' },
  { title: 'Prototypes' },
  { title: 'Some holidays', month: 'August' },
  { title: 'Backend', month: 'October', text: 'Infrastructure, security…' },
  { title: 'Lots of releases' },
  {
    title: 'High score',
    text: 'The 2026 leaderboard.',
    stats: [
      // Sorted by value. GitHub figures, account Norbz, 2026. Commits: 843 on
      // default branches (commit search, 293 of them squash merges) plus 817
      // authored by Norbz on PR branches. PRs and issues authored, releases
      // published. Coffees: counted by hand. Emails: Gmail estimate, about 200
      // threads sent plus 680 received (promotions, social, updates and forums
      // excluded).
      { label: 'COMMITS', value: 1660 },
      { label: 'EMAILS', value: 880 },
      { label: 'COFFEES', value: 663 },
      { label: 'PR', value: 326 },
      { label: 'ISSUES', value: 130 },
      { label: 'RELEASES', value: 101 },
    ],
  },
  { title: 'Happy new year 2027', text: 'Best wishes for the year ahead. Let’s build great things together.' },
];

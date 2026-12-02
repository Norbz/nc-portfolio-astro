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
  { title: '2026 c’est…' },
  { title: 'Des landings' },
  { title: 'Un contrat', month: 'Avril', text: 'Et beaucoup de mails.' },
  { title: 'De l’associatif' },
  { title: 'Des wireframes' },
  { title: 'Des prototypes' },
  { title: 'Des vacances', month: 'Août' },
  { title: 'Du backend', month: 'Octobre', text: 'De l’infra, de la sécu…' },
  { title: 'Plein de livraisons' },
  {
    title: 'High score',
    text: 'Le tableau de 2026.',
    stats: [
      // Sorted by value. GitHub figures, account Norbz, 2026. Commits: 843 on
      // default branches (commit search, 293 of them squash merges) plus 817
      // authored by Norbz on PR branches. PRs and issues authored, releases
      // published. Coffees: counted by hand. Mails: Gmail estimate, about 200
      // threads sent plus 680 received (promotions, social, updates and forums
      // excluded).
      { label: 'COMMITS', value: 1660 },
      { label: 'MAILS', value: 880 },
      { label: 'CAFÉS', value: 663 },
      { label: 'PR', value: 326 },
      { label: 'ISSUES', value: 130 },
      { label: 'LIVRAISONS', value: 101 },
    ],
  },
  { title: 'Bonne année 2027', text: 'Meilleurs vœux pour cette nouvelle année. Construisons de belles choses ensemble.' },
];

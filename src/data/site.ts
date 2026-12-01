export const site = {
  name: "Montessori Allgäu",
  descriptor: "Kindergarten & Schule",
  url: "https://montessori-allgaeu.de",
} as const;

export const officialProfiles = {
  bavarianSchoolDirectory: "https://www.km.bayern.de/schule/8937",
  facebook: "https://www.facebook.com/MonteAllgaeu/",
} as const;

export const supportLink = {
  label: "Spenden & unterstützen",
  href: "/spenden/",
} as const;

export const mainNavigation = [
  { label: "Montessori", href: "/montessori/", children: [] },
  {
    label: "Kindergarten & Schule",
    href: "/kindergarten-schule/",
    children: [
      { label: "Kindergarten", href: "/kindergarten-schule/kindergarten/" },
      { label: "Schule", href: "/kindergarten-schule/schule/" },
      {
        label: "Ganztagsschule & Verpflegung",
        href: "/kindergarten-schule/ganztag-verpflegung/",
      },
    ],
  },
  {
    label: "Kennenlernen",
    href: "/kennenlernen/",
    children: [
      { label: "Aufnahme Kindergarten", href: "/kennenlernen/aufnahme-kindergarten/" },
      { label: "Aufnahme Schule", href: "/kennenlernen/aufnahme-schule/" },
      { label: "Kosten", href: "/kennenlernen/kosten/" },
      { label: "Häufige Fragen", href: "/kennenlernen/haeufige-fragen/" },
      { label: "Termine", href: "/termine/" },
      { label: "Downloads", href: "/downloads/" },
    ],
  },
  {
    label: "Gemeinschaft",
    href: "/gemeinschaft/",
    children: [
      { label: "Team", href: "/gemeinschaft/team/" },
      { label: "Elternbeirat", href: "/gemeinschaft/elternbeirat/" },
      { label: "Vorstand & Verein", href: "/gemeinschaft/traeger-verein/" },
      { label: "Unsere Prinzipien", href: "/gemeinschaft/prinzipien/" },
      { label: "Unsere Geschichte", href: "/gemeinschaft/geschichte/" },
      supportLink,
    ],
  },
  {
    label: "Arbeiten bei uns",
    href: "/arbeiten-bei-uns/",
    children: [{ label: "Offene Stellen", href: "/arbeiten-bei-uns/stellen/" }],
  },
] as const;

export const footerNavigation = [
  {
    title: "Montessori",
    links: [
      { label: "Unser Ansatz", href: "/montessori/" },
      { label: "Kindergarten", href: "/kindergarten-schule/kindergarten/" },
      { label: "Schule", href: "/kindergarten-schule/schule/" },
      { label: "Ganztag & Verpflegung", href: "/kindergarten-schule/ganztag-verpflegung/" },
    ],
  },
  {
    title: "Kennenlernen",
    links: [
      { label: "Der erste Schritt", href: "/kennenlernen/" },
      { label: "Aufnahme Kindergarten", href: "/kennenlernen/aufnahme-kindergarten/" },
      { label: "Aufnahme Schule", href: "/kennenlernen/aufnahme-schule/" },
      { label: "Kosten", href: "/kennenlernen/kosten/" },
      { label: "Häufige Fragen", href: "/kennenlernen/haeufige-fragen/" },
      { label: "Termine", href: "/termine/" },
      { label: "Downloads", href: "/downloads/" },
    ],
  },
  {
    title: "Gemeinschaft",
    links: [
      { label: "Team", href: "/gemeinschaft/team/" },
      { label: "Elternbeirat", href: "/gemeinschaft/elternbeirat/" },
      { label: "Vorstand & Verein", href: "/gemeinschaft/traeger-verein/" },
      { label: "Unsere Geschichte", href: "/gemeinschaft/geschichte/" },
    ],
  },
  {
    title: "Mitmachen",
    links: [
      { label: "Arbeiten bei uns", href: "/arbeiten-bei-uns/" },
      { label: "Offene Stellen", href: "/arbeiten-bei-uns/stellen/" },
      supportLink,
      { label: "Kontakt", href: "/kontakt/" },
    ],
  },
] as const;

export const principles = [
  {
    number: "01",
    title: "Montessori leben",
    is: [
      "Montessori vor gesellschaftlichen Erwartungen",
      "Umgebung und Hilfe so gestalten, dass die Beteiligten selbst weiterkommen.",
      "Alle im eigenen Tempo fördern und fordern.",
    ],
    isNot: [
      "Lehren und Gewohnheiten ungeprüft übernehmen",
      "Montessori nur als Etikett benutzen",
      "Freiheit ohne Struktur und Grenzen",
    ],
  },
  {
    number: "02",
    title: "Kind im Mittelpunkt",
    is: [
      "Wir suchen eine Lösung, die allen gerecht wird. Wo das nicht gelingt, geht das Kindeswohl vor.",
      "Wir achten Grenzen und tiefere Bedürfnisse der Kinder",
      "Wir hören zu und hinterfragen unsere eigene Deutung",
    ],
    isNot: [
      "Eigene Bedürfnisse und Grenzen übergehen",
      "Jeden Wunsch erfüllen",
      "Einzelinteressen über das Wohl der Gruppe stellen",
    ],
  },
  {
    number: "03",
    title: "Schwieriges ansprechen",
    is: [
      "Wir suchen das schwierige Gespräch so früh wie möglich",
      "Mit offenem Herzen sagen, was wir kaum auszusprechen wagen",
      "Gerade wenn es unangenehm wird, hören wir zu und prüfen unsere Sicht",
      "Wir kommunizieren transparent und vollständig.",
    ],
    isNot: ["Vorwürfe machen", "Gemein oder hart sein", "Unreflektiertes Kritisieren"],
  },
  {
    number: "04",
    title: "Wille zur Weiterentwicklung",
    is: [
      "Wir entwickeln pädagogische und organisatorische Entscheidungen fortlaufend aus Erfahrung weiter",
      "Wir scheitern nicht, wir lernen",
      "Wir beobachten Wirkung, holen Feedback ein und passen an",
    ],
    isNot: [
      "Auf die perfekte Lösung warten, obwohl wir im Kleinen schon etwas ausprobieren könnten.",
      "Mangelnde Sorgfalt als Experiment rechtfertigen.",
    ],
  },
] as const;

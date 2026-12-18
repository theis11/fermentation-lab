/**
 * Sources pratiques (guides d'universités et d'autorités, articles) citées par le document d'audit
 * « Audit fermentation : kombucha, kéfir, yaourt » du 18 décembre 2026. L'audit précise qu'il s'appuie
 * sur des extraits, pas sur une lecture complète de chaque document.
 * Les sources du kéfir d'eau (phase 5) ne viennent pas de l'audit : ajoutées d'après les résumés et
 * extraits des articles, sans lecture complète.
 */
export const SOURCES = {
  ksu: { label: 'Kansas State University', url: 'https://bookstore.ksre.ksu.edu/download/kombucha-fermentation_MF3672' },
  fsa: { label: 'Food Safety Australia', url: 'https://www.foodsafety.asn.au/topic/kombucha/' },
  sfa: { label: 'SFA Singapour', url: 'https://sfa.gov.sg/food-information/risk-at-a-glance/safety-of-home-fermentation---is-my-homemade-kombucha-safe-to-drink' },
  pa: { label: 'Pennsylvanie (Dép. de l’agriculture)', url: 'https://www.agriculture.pa.gov/consumer_protection/FoodSafety/manufacturing-packing-holding-distribution/Documents/Guidelines%20for%20brewing-bottling%20Kombucha.pdf' },
  vt: { label: 'Virginia Tech', url: 'https://www.pubs.ext.vt.edu/content/pubs_ext_vt_edu/en/FST/FST-297/FST-297.html' },
  bcit: { label: 'BCIT', url: 'https://journals.bcit.ca/index.php/ehj/article/download/91/77/82' },
  foods2026: { label: 'Salinas-Ruiz et al., Foods 2026', url: 'https://www.mdpi.com/2304-8158/15/7/1226' },
  massey: { label: 'Massey University', url: 'https://mro.massey.ac.nz/bitstreams/9c470f88-1f6a-4994-8545-015a72bca837/download' },
  discover: { label: 'Discover', url: 'https://www.discovermagazine.com/kombucha-brewing-the-process-3168' },
  pmc8150857: { label: 'PMC8150857', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC8150857' },
  pmc7466173: { label: 'PMC7466173', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC7466173' },
  cambridge: { label: 'Journal of Dairy Research (Cambridge)', url: 'https://www.cambridge.org/core/product/C27C8B4DE8B4E932821919B1EECAB261' },
  cambridgeDairy: { label: 'Journal of Dairy Research (Cambridge, articles les plus cités)', url: 'https://resolve.cambridge.org/core/journals/journal-of-dairy-research/most-cited?pageNum=22' },
  aidic: { label: 'AIDIC', url: 'https://www.aidic.it/cet/19/75/084.pdf' },
  mljekarstvo: { label: 'Mljekarstvo 2018', url: 'https://hrcak.srce.hr/file/297871' },
  aveiro: { label: 'Université d’Aveiro', url: 'https://ria.ua.pt/bitstream/10773/25643/1/documento.pdf' },
  garofalo: { label: 'Garofalo et al., 2020', url: 'https://iris.unito.it/bitstream/2318/1740613/1/Garofalo%20et%20al.%202020.pdf' },
  smccd: { label: 'SMCCD', url: 'https://accounts.smccd.edu/case/biol215/indmic.html' },
  agroscope: { label: 'Agroscope', url: 'https://www.agroscope.admin.ch/en/technology' },
  pubmed37427487: { label: 'PubMed 37427487', url: 'https://www.pubmed.gov/37427487/' },
  uspto12317904: { label: 'USPTO 12317904', url: 'https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/12317904' },
  uspto9808022: { label: 'USPTO 9808022', url: 'https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/9808022' },
  pmc3993195: { label: 'Laureys et De Vuyst, Appl. Environ. Microbiol. 2014 (PMC3993195)', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC3993195' },
  pmc11259891: { label: 'Revue sur le kéfir d’eau, 2024 (PMC11259891)', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC11259891/' },
  connectsci: { label: 'Fiche d’évidence sur le kombucha', url: 'https://connectsci.au/hc/article-split/10/1/93/34817/Kombucha' },
} as const satisfies Record<string, { label: string; url: string }>

export type SourceId = keyof typeof SOURCES

/** Mention pour ce qui vient de la pratique courante, que l'audit signale comme non sourcé. */
export const UNSOURCED = 'Pratique courante, non sourcée ici.'

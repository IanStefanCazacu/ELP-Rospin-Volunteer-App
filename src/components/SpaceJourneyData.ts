export type CategoryId = 'solar' | 'deep' | 'galactic' | 'beyond';

export type CelestialCode =
  // Category 1 — Solar System
  | 'earth'
  | 'moon'
  | 'mars'
  | 'jupiter'
  | 'saturn'
  | 'uranus'
  | 'neptune'
  | 'pluto'
  // Category 2 — Deep Space
  | 'proxima_centauri'
  | 'alpha_centauri'
  | 'barnards_star'
  | 'sirius'
  | 'trappist_1'
  | 'kepler_186f'
  | 'kepler_452b'
  | 'proxima_b'
  // Category 3 — Galactic Wonders
  | 'orion_nebula'
  | 'eagle_nebula'
  | 'crab_nebula'
  | 'helix_nebula'
  | 'pleiades'
  | 'omega_centauri'
  | 'sagittarius_a'
  | 'galactic_center'
  // Category 4 — Beyond the Galaxy
  | 'andromeda'
  | 'triangulum'
  | 'lmc'
  | 'sombrero'
  | 'whirlpool'
  | 'centaurus_a'
  | 'virgo_cluster'
  | 'observable_universe';

export interface CelestialDestination {
  id: string;
  number: number; // 1..32
  categoryLevel: number; // 1..8 within category
  categoryId: CategoryId;
  code: CelestialCode;
  nameRo: string;
  nameEn: string;
  distance: string;
  threshold: number;
  descriptionRo: string;
  descriptionEn: string;
  isMilestone?: boolean;
  offsetX: number; // negative = left, positive = right
}

export interface SpaceCategory {
  id: CategoryId;
  index: number; // 1..4
  nameRo: string;
  nameEn: string;
  subtitleRo: string;
  subtitleEn: string;
  /** Points required to complete the previous category and unlock this one */
  unlockThreshold: number;
  levels: CelestialDestination[];
}

export const SPACE_CATEGORIES: SpaceCategory[] = [
  {
    id: 'solar',
    index: 1,
    nameRo: 'Sistemul Solar',
    nameEn: 'Solar System',
    subtitleRo: 'ÎNCEPUTUL · VECINĂTATEA NOASTRĂ COSMICĂ',
    subtitleEn: 'THE BEGINNING · OUR COSMIC NEIGHBORHOOD',
    unlockThreshold: 0,
    levels: [
      {
        id: 'lvl-1', number: 1, categoryLevel: 1, categoryId: 'solar', code: 'earth',
        nameRo: 'Pământul', nameEn: 'Earth', distance: '0 km', threshold: 0,
        descriptionRo: 'Punctul de plecare al călătoriei tale în ROSPIN. Fiecare misiune mare începe acasă.',
        descriptionEn: 'The starting point of your ROSPIN journey. Every great mission begins at home.',
        offsetX: -18,
      },
      {
        id: 'lvl-2', number: 2, categoryLevel: 2, categoryId: 'solar', code: 'moon',
        nameRo: 'Luna', nameEn: 'Moon', distance: '384,400 km', threshold: 150,
        descriptionRo: 'Primul pas dincolo de atmosfera terestră. Cratere antice și orbite selenare.',
        descriptionEn: 'Your first step beyond Earth’s atmosphere. Ancient craters and lunar orbits.',
        offsetX: 20,
      },
      {
        id: 'lvl-3', number: 3, categoryLevel: 3, categoryId: 'solar', code: 'mars',
        nameRo: 'Marte', nameEn: 'Mars', distance: '225M km', threshold: 400,
        descriptionRo: 'Planeta Roșie — următoarea frontieră pentru explorarea umană și robotică.',
        descriptionEn: 'The Red Planet — the next frontier for robotic and human exploration.',
        offsetX: -20,
      },
      {
        id: 'lvl-4', number: 4, categoryLevel: 4, categoryId: 'solar', code: 'jupiter',
        nameRo: 'Jupiter', nameEn: 'Jupiter', distance: '778M km', threshold: 750,
        descriptionRo: 'Cel mai mare gigant gazos al sistemului solar, cunoscut pentru Marea Pată Roșie.',
        descriptionEn: 'The largest gas giant in the solar system, crowned by the Great Red Spot.',
        offsetX: 18,
      },
      {
        id: 'lvl-5', number: 5, categoryLevel: 5, categoryId: 'solar', code: 'saturn',
        nameRo: 'Saturn', nameEn: 'Saturn', distance: '1.4B km', threshold: 1200,
        descriptionRo: 'Faimos pentru inelele sale iconice de gheață și praf cosmic.',
        descriptionEn: 'Famous for its iconic rings of ice and cosmic dust.',
        offsetX: -18,
      },
      {
        id: 'lvl-6', number: 6, categoryLevel: 6, categoryId: 'solar', code: 'uranus',
        nameRo: 'Uranus', nameEn: 'Uranus', distance: '2.9B km', threshold: 1800,
        descriptionRo: 'Un gigant de gheață înclinat, adânc în sistemul solar exterior.',
        descriptionEn: 'A tilted ice giant deep in the outer solar system.',
        offsetX: 20,
      },
      {
        id: 'lvl-7', number: 7, categoryLevel: 7, categoryId: 'solar', code: 'neptune',
        nameRo: 'Neptun', nameEn: 'Neptune', distance: '4.5B km', threshold: 2600,
        descriptionRo: 'O lume albastră misterioasă, bătută de cele mai puternice vânturi din sistem.',
        descriptionEn: 'A mysterious blue world swept by the fastest winds in the solar system.',
        offsetX: -16,
      },
      {
        id: 'lvl-8', number: 8, categoryLevel: 8, categoryId: 'solar', code: 'pluto',
        nameRo: 'Pluto', nameEn: 'Pluto', distance: '5.9B km', threshold: 3600,
        descriptionRo: 'Destinația îndepărtată de la marginea Centurii Kuiper — poarta către Spațiul Profund.',
        descriptionEn: 'A remote destination at the edge of the Kuiper Belt — the gateway to Deep Space.',
        isMilestone: true,
        offsetX: 16,
      },
    ],
  },
  {
    id: 'deep',
    index: 2,
    nameRo: 'Spațiul Profund',
    nameEn: 'Deep Space',
    subtitleRo: 'DINCOLO DE SISTEMUL NOSTRU SOLAR',
    subtitleEn: 'BEYOND OUR SOLAR SYSTEM',
    unlockThreshold: 3600,
    levels: [
      {
        id: 'lvl-9', number: 9, categoryLevel: 1, categoryId: 'deep', code: 'proxima_centauri',
        nameRo: 'Proxima Centauri', nameEn: 'Proxima Centauri', distance: '4.24 ly', threshold: 4200,
        descriptionRo: 'Cel mai apropiat vecin stelar al Soarelui nostru.',
        descriptionEn: 'Our nearest stellar neighbor.',
        offsetX: -18,
      },
      {
        id: 'lvl-10', number: 10, categoryLevel: 2, categoryId: 'deep', code: 'alpha_centauri',
        nameRo: 'Alpha Centauri', nameEn: 'Alpha Centauri', distance: '4.37 ly', threshold: 4900,
        descriptionRo: 'Un sistem stelar apropiat format din stele binare strălucitoare.',
        descriptionEn: 'A nearby star system of bright binary stars.',
        offsetX: 20,
      },
      {
        id: 'lvl-11', number: 11, categoryLevel: 3, categoryId: 'deep', code: 'barnards_star',
        nameRo: 'Steaua lui Barnard', nameEn: "Barnard's Star", distance: '5.96 ly', threshold: 5700,
        descriptionRo: 'O pitică roșie misterioasă cu una dintre cele mai rapide mișcări proprii.',
        descriptionEn: 'A mysterious red dwarf with one of the fastest proper motions.',
        offsetX: -20,
      },
      {
        id: 'lvl-12', number: 12, categoryLevel: 4, categoryId: 'deep', code: 'sirius',
        nameRo: 'Sirius', nameEn: 'Sirius', distance: '8.6 ly', threshold: 6600,
        descriptionRo: 'Una dintre cele mai strălucitoare stele de pe cerul nopții.',
        descriptionEn: "One of the brightest stars in Earth's night sky.",
        offsetX: 18,
      },
      {
        id: 'lvl-13', number: 13, categoryLevel: 5, categoryId: 'deep', code: 'trappist_1',
        nameRo: 'TRAPPIST-1', nameEn: 'TRAPPIST-1', distance: '40.7 ly', threshold: 7600,
        descriptionRo: 'Un sistem celebru pentru cele șapte planete stâncoase ale sale.',
        descriptionEn: 'A system famous for its multiple rocky planets.',
        offsetX: -18,
      },
      {
        id: 'lvl-14', number: 14, categoryLevel: 6, categoryId: 'deep', code: 'kepler_186f',
        nameRo: 'Kepler-186f', nameEn: 'Kepler-186f', distance: '582 ly', threshold: 8700,
        descriptionRo: 'O exoplanetă îndepărtată de dimensiunea Pământului, în zona locuibilă.',
        descriptionEn: 'A distant Earth-sized exoplanet orbiting inside the habitable zone.',
        offsetX: 20,
      },
      {
        id: 'lvl-15', number: 15, categoryLevel: 7, categoryId: 'deep', code: 'kepler_452b',
        nameRo: 'Kepler-452b', nameEn: 'Kepler-452b', distance: '1,400 ly', threshold: 9900,
        descriptionRo: 'O exoplanetă fascinantă ce orbitează o stea asemănătoare Soarelui.',
        descriptionEn: 'A fascinating distant exoplanet orbiting a Sun-like star.',
        offsetX: -16,
      },
      {
        id: 'lvl-16', number: 16, categoryLevel: 8, categoryId: 'deep', code: 'proxima_b',
        nameRo: 'Proxima b', nameEn: 'Proxima b', distance: '4.24 ly', threshold: 11200,
        descriptionRo: 'O planetă ce orbitează Proxima Centauri — poarta către Minunile Galactice.',
        descriptionEn: 'A planet orbiting Proxima Centauri — gateway to Galactic Wonders.',
        isMilestone: true,
        offsetX: 16,
      },
    ],
  },
  {
    id: 'galactic',
    index: 3,
    nameRo: 'Minuni Galactice',
    nameEn: 'Galactic Wonders',
    subtitleRo: 'EXPLORÂND CALEA LACTEE',
    subtitleEn: 'EXPLORING THE MILKY WAY',
    unlockThreshold: 11200,
    levels: [
      {
        id: 'lvl-17', number: 17, categoryLevel: 1, categoryId: 'galactic', code: 'orion_nebula',
        nameRo: 'Nebuloasa Orion', nameEn: 'Orion Nebula', distance: '1,344 ly', threshold: 12600,
        descriptionRo: 'O spectaculoasă pepinieră stelară unde se nasc noi stele.',
        descriptionEn: 'A spectacular stellar nursery where new stars are born.',
        offsetX: -18,
      },
      {
        id: 'lvl-18', number: 18, categoryLevel: 2, categoryId: 'galactic', code: 'eagle_nebula',
        nameRo: 'Nebuloasa Vulturului', nameEn: 'Eagle Nebula', distance: '5,700 ly', threshold: 14100,
        descriptionRo: 'Casa celebriilor Stâlpi ai Creației.',
        descriptionEn: 'Home to the famous Pillars of Creation.',
        offsetX: 20,
      },
      {
        id: 'lvl-19', number: 19, categoryLevel: 3, categoryId: 'galactic', code: 'crab_nebula',
        nameRo: 'Nebuloasa Crabului', nameEn: 'Crab Nebula', distance: '6,500 ly', threshold: 15700,
        descriptionRo: 'Rămășița luminoasă a unei stele explodate în supernovă.',
        descriptionEn: 'The glowing remnant of an exploded star.',
        offsetX: -20,
      },
      {
        id: 'lvl-20', number: 20, categoryLevel: 4, categoryId: 'galactic', code: 'helix_nebula',
        nameRo: 'Nebuloasa Helix', nameEn: 'Helix Nebula', distance: '655 ly', threshold: 17400,
        descriptionRo: 'O frumoasă nebuloasă planetară sculptată de vânturile stelare.',
        descriptionEn: 'A beautiful planetary nebula sculpted by stellar winds.',
        offsetX: 18,
      },
      {
        id: 'lvl-21', number: 21, categoryLevel: 5, categoryId: 'galactic', code: 'pleiades',
        nameRo: 'Pleiadele', nameEn: 'Pleiades', distance: '444 ly', threshold: 19200,
        descriptionRo: 'Un roi deschis strălucitor de stele albastre tinere.',
        descriptionEn: 'A brilliant open star cluster of young blue stars.',
        offsetX: -18,
      },
      {
        id: 'lvl-22', number: 22, categoryLevel: 6, categoryId: 'galactic', code: 'omega_centauri',
        nameRo: 'Omega Centauri', nameEn: 'Omega Centauri', distance: '17,090 ly', threshold: 21100,
        descriptionRo: 'Un roi globular masiv ce adăpostește milioane de stele.',
        descriptionEn: 'A massive globular star cluster containing millions of stars.',
        offsetX: 20,
      },
      {
        id: 'lvl-23', number: 23, categoryLevel: 7, categoryId: 'galactic', code: 'sagittarius_a',
        nameRo: 'Sagittarius A*', nameEn: 'Sagittarius A*', distance: '26,670 ly', threshold: 23100,
        descriptionRo: 'Gaura neagră supermasivă din centrul Căii Lactee.',
        descriptionEn: 'The supermassive black hole at the center of the Milky Way.',
        offsetX: -16,
      },
      {
        id: 'lvl-24', number: 24, categoryLevel: 8, categoryId: 'galactic', code: 'galactic_center',
        nameRo: 'Centrul Galactic', nameEn: 'Galactic Center', distance: '27,000 ly', threshold: 25200,
        descriptionRo: 'Inima galaxiei noastre — pragul către universul extragalactic.',
        descriptionEn: 'The heart of our galaxy — the threshold to the extragalactic universe.',
        isMilestone: true,
        offsetX: 16,
      },
    ],
  },
  {
    id: 'beyond',
    index: 4,
    nameRo: 'Dincolo de Galaxie',
    nameEn: 'Beyond the Galaxy',
    subtitleRo: 'MARGINEA UNIVERSULUI CUNOSCUT',
    subtitleEn: 'THE EDGE OF THE KNOWN UNIVERSE',
    unlockThreshold: 25200,
    levels: [
      {
        id: 'lvl-25', number: 25, categoryLevel: 1, categoryId: 'beyond', code: 'andromeda',
        nameRo: 'Galaxia Andromeda', nameEn: 'Andromeda Galaxy', distance: '2.5M ly', threshold: 27500,
        descriptionRo: 'Cea mai mare galaxie vecină a Căii Lactee.',
        descriptionEn: 'Our neighboring major spiral galaxy.',
        offsetX: -18,
      },
      {
        id: 'lvl-26', number: 26, categoryLevel: 2, categoryId: 'beyond', code: 'triangulum',
        nameRo: 'Galaxia Triangulum', nameEn: 'Triangulum Galaxy', distance: '2.73M ly', threshold: 30000,
        descriptionRo: 'O galaxie spirală apropiată din Grupul Local.',
        descriptionEn: 'A nearby spiral galaxy in the Local Group.',
        offsetX: 20,
      },
      {
        id: 'lvl-27', number: 27, categoryLevel: 3, categoryId: 'beyond', code: 'lmc',
        nameRo: 'Marele Nor al lui Magellan', nameEn: 'Large Magellanic Cloud', distance: '163K ly', threshold: 32600,
        descriptionRo: 'O galaxie satelit bogată în nebuloase ale Căii Lactee.',
        descriptionEn: 'A nebula-rich satellite galaxy of the Milky Way.',
        offsetX: -20,
      },
      {
        id: 'lvl-28', number: 28, categoryLevel: 4, categoryId: 'beyond', code: 'sombrero',
        nameRo: 'Galaxia Sombrero', nameEn: 'Sombrero Galaxy', distance: '31M ly', threshold: 35300,
        descriptionRo: 'O galaxie cu un bulb central luminos și inel distinctiv de praf.',
        descriptionEn: 'A galaxy with a distinctive bright central bulge.',
        offsetX: 18,
      },
      {
        id: 'lvl-29', number: 29, categoryLevel: 5, categoryId: 'beyond', code: 'whirlpool',
        nameRo: 'Galaxia Vârtejului', nameEn: 'Whirlpool Galaxy', distance: '31M ly', threshold: 38100,
        descriptionRo: 'O galaxie spirală grandioasă cu brațe spectaculoase.',
        descriptionEn: 'A grand-design spiral galaxy with sweeping arms.',
        offsetX: -18,
      },
      {
        id: 'lvl-30', number: 30, categoryLevel: 6, categoryId: 'beyond', code: 'centaurus_a',
        nameRo: 'Centaurus A', nameEn: 'Centaurus A', distance: '13M ly', threshold: 41000,
        descriptionRo: 'O galaxie activă cu o structură cosmică fascinantă.',
        descriptionEn: 'An active galaxy with a fascinating cosmic structure.',
        offsetX: 20,
      },
      {
        id: 'lvl-31', number: 31, categoryLevel: 7, categoryId: 'beyond', code: 'virgo_cluster',
        nameRo: 'Roiul Fecioarei', nameEn: 'Virgo Cluster', distance: '54M ly', threshold: 44000,
        descriptionRo: 'O colecție masivă de peste o mie de galaxii.',
        descriptionEn: 'A massive collection of over a thousand galaxies.',
        offsetX: -16,
      },
      {
        id: 'lvl-32', number: 32, categoryLevel: 8, categoryId: 'beyond', code: 'observable_universe',
        nameRo: 'Universul Observabil', nameEn: 'Observable Universe', distance: '93B ly', threshold: 48000,
        descriptionRo: 'Destinația supremă — cele mai îndepărtate margini ale călătoriei tale cosmice.',
        descriptionEn: 'The ultimate destination, representing the farthest reaches of your journey.',
        isMilestone: true,
        offsetX: 0,
      },
    ],
  },
];

export const ALL_DESTINATIONS: CelestialDestination[] = SPACE_CATEGORIES.flatMap((c) => c.levels);

/** Approved 2027 programme. W01 is deliberately absent: it is historical. */
export const WDW_SERIES_ID = "cmv1n0b200002w3f2236njqn8";
export const WDW_LOCALES = ["en", "es", "pt"] as const;
export const WDW_WINES = {
  callacPrestige: ["Cuvée Prestige 2021", "Château de Callac"],
  maltus: ["Château Maltus", "Vignobles Lassagne"],
  guiraud: ["G de Château Guiraud — Bordeaux Blanc", "Château Guiraud"],
  gossetReserve: ["Gosset Grande Réserve Brut Champagne", "Gosset"],
  chablis: ["Chablis", "Courtault Michelet"],
  petitChablis: ["Petit Chablis", "Courtault Michelet"],
  epineuil: ["Épineuil Pinot Noir", "Courtault Michelet"],
  gossetBlanc: ["Gosset Blanc de Blancs Brut Champagne", "Gosset"],
  pouilly: ["Pouilly-Fumé", "Domaine Tinel-Blondelet"],
  sancerreBlanc: ["Sancerre Frétoy Blanc", "Domaine Tinel-Blondelet"],
  sancerreRouge: ["Sancerre Frétoy Rouge", "Domaine Tinel-Blondelet"],
  bandolRed: ["Bandol Fontanieu A.O.P. Red", "Famille Ravoire"],
  jazz: ["Je Jazz", "Château Gautoul"],
  gautoul: ["Cuvée Gautoul Malbec", "Château Gautoul"],
  monsieur: ["Monsieur N.", "Maison François-Xavier Nicolas"],
  caparacon: ["Châteauneuf-du-Pape Caparacon", "Famille Ravoire"],
  grandeLande: ["Grande Lande 2022", "Château de Callac"],
  bandolRose: ["Bandol Rosé", "Famille Ravoire"],
  bbRose: ["BB Rosé Brigitte Bardot", "Famille Ravoire"],
} as const;
export type WineKey = keyof typeof WDW_WINES;
type Programme = { week: string; id: string; date: string; titles: readonly [string, string, string]; summaries: readonly [string, string, string]; wines: WineKey[] };
export const WDW_PROGRAMME: Programme[] = [
  { week: "W02", id: "cmvaxlw5o000221rdoe2uixur", date: "2027-01-06", titles: ["Discover Bordeaux", "Descubre Burdeos", "Descubra Bordeaux"], summaries: ["Explore the structure and elegance of Bordeaux through expressive reds, a refined Bordeaux Blanc, and Gosset Champagne.", "Descubre la estructura y la elegancia de Burdeos con tintos expresivos, un refinado Bordeaux Blanc y Champagne Gosset.", "Explore a estrutura e a elegância de Bordeaux com tintos expressivos, um refinado Bordeaux Blanc e Champagne Gosset."], wines: ["callacPrestige", "maltus", "guiraud", "gossetReserve"] },
  { week: "W03", id: "cmvaxo1qq000c21rdjr1p2gy0", date: "2027-01-13", titles: ["Burgundy & Chablis", "Borgoña y Chablis", "Borgonha e Chablis"], summaries: ["Discover the mineral precision of Chablis, the elegance of Pinot Noir, and the brilliance of Blanc de Blancs Champagne.", "Descubre la precisión mineral de Chablis, la elegancia del Pinot Noir y el brillo del Champagne Blanc de Blancs.", "Descubra a precisão mineral de Chablis, a elegância do Pinot Noir e o brilho do Champagne Blanc de Blancs."], wines: ["chablis", "petitChablis", "epineuil", "gossetBlanc"] },
  { week: "W04", id: "cmvaxp0hw000g21rdmuwli4a2", date: "2027-01-20", titles: ["The Loire Valley", "El Valle del Loira", "O Vale do Loire"], summaries: ["Journey through the Loire Valley with vibrant Pouilly-Fumé, elegant Sancerre Blanc, Pinot Noir, and Gosset Champagne.", "Recorre el Valle del Loira con un vibrante Pouilly-Fumé, elegante Sancerre Blanc, Pinot Noir y Champagne Gosset.", "Viaje pelo Vale do Loire com um vibrante Pouilly-Fumé, elegante Sancerre Blanc, Pinot Noir e Champagne Gosset."], wines: ["pouilly", "sancerreBlanc", "sancerreRouge", "gossetReserve"] },
  { week: "W05", id: "cmvaxp1az000k21rd95y09vs8", date: "2027-01-27", titles: ["Champagne & Oysters", "Champagne y Ostras", "Champagne e Ostras"], summaries: ["A celebratory evening featuring Gosset Champagne and oysters, complemented by an expressive red wine from Bandol.", "Una noche de celebración con Champagne Gosset y ostras, acompañados de un expresivo vino tinto de Bandol.", "Uma noite de celebração com Champagne Gosset e ostras, acompanhados de um expressivo vinho tinto de Bandol."], wines: ["gossetReserve", "gossetBlanc", "bandolRed"] },
  { week: "W06", id: "cmvaxp1yn000o21rd4kxubj0f", date: "2027-02-03", titles: ["Cahors & Malbec", "Cahors y Malbec", "Cahors e Malbec"], summaries: ["Discover Malbec’s French origins through the powerful wines of Cahors, accompanied by a Rhône-inspired red and Gosset Champagne.", "Descubre los orígenes franceses del Malbec con los vinos de Cahors, un tinto de inspiración del Ródano y Champagne Gosset.", "Descubra as origens francesas do Malbec com os vinhos de Cahors, um tinto de inspiração do Rhône e Champagne Gosset."], wines: ["jazz", "gautoul", "monsieur", "gossetReserve"] },
  { week: "W07", id: "cmvaxp2rj000s21rdcutfdhro", date: "2027-02-10", titles: ["The Rhône Valley", "El Valle del Ródano", "O Vale do Rhône"], summaries: ["Experience generous southern French reds led by Châteauneuf-du-Pape, completed with Gosset Blanc de Blancs Champagne.", "Disfruta de generosos tintos del sur de Francia, con Châteauneuf-du-Pape como protagonista y Champagne Gosset Blanc de Blancs.", "Desfrute de generosos tintos do sul da França, com Châteauneuf-du-Pape em destaque e Champagne Gosset Blanc de Blancs."], wines: ["caparacon", "monsieur", "grandeLande", "gossetBlanc"] },
  { week: "W08", id: "cmvaxp3jw000w21rddbx0fpl3", date: "2027-02-17", titles: ["Provence Encore: Closing Night", "Provenza Encore: Noche de Clausura", "Provence Encore: Noite de Encerramento"], summaries: ["The closing night returns to Provence with Provençal rosé, Bandol red, and Gosset Blanc de Blancs Champagne.", "La noche de clausura vuelve a Provenza con rosé provenzal, tinto de Bandol y Champagne Gosset Blanc de Blancs.", "A noite de encerramento retorna à Provence com rosé provençal, tinto de Bandol e Champagne Gosset Blanc de Blancs."], wines: ["bandolRose", "bbRose", "bandolRed", "gossetBlanc"] },
];
export function wdwDescription(event: Programme, locale: typeof WDW_LOCALES[number]) {
  const index = WDW_LOCALES.indexOf(locale);
  const date = new Intl.DateTimeFormat(locale === "en" ? "en-US" : locale === "es" ? "es-PA" : "pt-BR", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "America/Panama" }).format(new Date(`${event.date}T23:00:00Z`));
  const standard = {
    en: `A relaxed mid-week wine social at OKÜ – CATCH, Casco Viejo. French wines, a Flor de Caña cocktail, and hand-passed hors d’oeuvres. ${date}, 6:00–9:00 PM (Panama time). $45 per guest. Your event ticket does not reserve a dining table; please book dining separately.`,
    es: `Un encuentro relajado entre semana para disfrutar del vino en OKÜ – CATCH, Casco Viejo. Vinos franceses, un cóctel Flor de Caña y bocados servidos por nuestro equipo. ${date}, de 6:00 a 9:00 p. m. (hora de Panamá). $45 por persona. La entrada al evento no reserva una mesa; reserva tu mesa para cenar por separado.`,
    pt: `Um encontro descontraído no meio da semana para apreciar vinhos no OKÜ – CATCH, Casco Viejo. Vinhos franceses, um coquetel Flor de Caña e aperitivos servidos pela equipe. ${date}, das 18h às 21h (horário do Panamá). US$45 por pessoa. O ingresso do evento não reserva uma mesa; faça sua reserva para jantar separadamente.`,
  };
  return `${event.summaries[index]}\n\n${standard[locale]}`;
}

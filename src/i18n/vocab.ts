export interface VocabTerm {
  /** The German term, exactly as it appears in a generator's vocabDe list. */
  de: string
  en: string
  /** One line they can hold on to. */
  example_de: string
  example_en: string
}

/** Introduced in this order, at most 2 new terms per day. */
export const VOCAB: VocabTerm[] = [
  { de: 'die Summe', en: 'sum', example_de: 'Die Summe von 3 und 4 ist 7.', example_en: 'The sum of 3 and 4 is 7.' },
  { de: 'die Differenz', en: 'difference', example_de: 'Die Differenz von 9 und 4 ist 5.', example_en: 'The difference between 9 and 4 is 5.' },
  { de: 'das Produkt', en: 'product', example_de: 'Das Produkt von 3 und 4 ist 12.', example_en: 'The product of 3 and 4 is 12.' },
  { de: 'der Quotient', en: 'quotient', example_de: 'Der Quotient von 12 und 4 ist 3.', example_en: 'The quotient of 12 and 4 is 3.' },
  { de: 'der Rest', en: 'remainder', example_de: '13 geteilt durch 4 ist 3, Rest 1.', example_en: '13 divided by 4 is 3 remainder 1.' },
  { de: 'zusammen', en: 'together / in total', example_de: 'Wie viele sind es zusammen?', example_en: 'How many are there in total?' },
  { de: 'die Hälfte', en: 'half', example_de: 'Die Hälfte von 10 ist 5.', example_en: 'Half of 10 is 5.' },
  { de: 'das Doppelte', en: 'double', example_de: 'Das Doppelte von 6 ist 12.', example_en: 'Double 6 is 12.' },
  { de: 'mehr als / weniger als', en: 'more than / less than', example_de: '8 ist mehr als 5.', example_en: '8 is more than 5.' },
  { de: 'gerade / ungerade', en: 'even / odd', example_de: '4 ist gerade, 7 ist ungerade.', example_en: '4 is even, 7 is odd.' },
  { de: 'der Bruch', en: 'fraction', example_de: '1/2 ist ein Bruch.', example_en: '1/2 is a fraction.' },
  { de: 'der Zähler', en: 'numerator', example_de: 'Bei 3/4 ist 3 der Zähler.', example_en: 'In 3/4, the 3 is the numerator.' },
  { de: 'der Nenner', en: 'denominator', example_de: 'Bei 3/4 ist 4 der Nenner.', example_en: 'In 3/4, the 4 is the denominator.' },
  { de: 'das Prozent', en: 'percent', example_de: '50 Prozent von 20 ist 10.', example_en: '50 percent of 20 is 10.' },
  { de: 'runden / gerundet', en: 'to round / rounded', example_de: '47 gerundet ist 50.', example_en: '47 rounded is 50.' },
  { de: 'der Mittelwert', en: 'mean / average', example_de: 'Der Mittelwert von 2 und 4 ist 3.', example_en: 'The mean of 2 and 4 is 3.' },
  { de: 'der Median', en: 'median', example_de: 'Der Median von 1, 3, 8 ist 3.', example_en: 'The median of 1, 3, 8 is 3.' },
  { de: 'der Modalwert', en: 'mode', example_de: 'Der Modalwert kommt am häufigsten vor.', example_en: 'The mode is the value that appears most often.' },
  { de: 'die Spannweite', en: 'range', example_de: 'Die Spannweite von 2 bis 9 ist 7.', example_en: 'The range from 2 to 9 is 7.' },
  { de: 'die Potenz', en: 'power (exponent)', example_de: '2 hoch 3 ist eine Potenz.', example_en: '2 to the power of 3 is a power.' },
  { de: 'hoch', en: 'to the power of', example_de: '2 hoch 3 ist 8.', example_en: '2 to the power of 3 is 8.' },
  { de: 'das Quadrat', en: 'square', example_de: 'Das Quadrat von 5 ist 25.', example_en: 'The square of 5 is 25.' },
  { de: 'die Reihe / die Folge', en: 'series / sequence', example_de: '2, 4, 6, 8 ist eine Folge.', example_en: '2, 4, 6, 8 is a sequence.' },
  { de: 'die Zahl', en: 'number', example_de: 'Welche Zahl fehlt?', example_en: 'Which number is missing?' },
  { de: 'die Ziffer', en: 'digit', example_de: 'Die Zahl 24 hat zwei Ziffern.', example_en: '24 has two digits.' },
  { de: 'teilen durch', en: 'divide by', example_de: '12 geteilt durch 3 ist 4.', example_en: '12 divided by 3 is 4.' },
  { de: 'mal', en: 'times', example_de: '3 mal 4 ist 12.', example_en: '3 times 4 is 12.' },
  { de: 'plus / minus', en: 'plus / minus', example_de: '5 plus 2 ist 7.', example_en: '5 plus 2 is 7.' },
  { de: 'gleich', en: 'equals', example_de: '2 plus 2 gleich 4.', example_en: '2 plus 2 equals 4.' },
  { de: 'wie viel(e)', en: 'how much / how many', example_de: 'Wie viele Äpfel sind das?', example_en: 'How many apples is that?' },
]

export const VOCAB_BY_DE: Record<string, VocabTerm> = Object.fromEntries(VOCAB.map((v) => [v.de, v]))

export const MAX_NEW_TERMS_PER_DAY = 2
/** Every 5th question in a session is served in German. */
export const GERMAN_EVERY = 5

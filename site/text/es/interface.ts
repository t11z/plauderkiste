import type { SearchRules } from '../../src/guide.ts';
import type { InterfaceTexts } from '../en/interface.ts';

export const texts: InterfaceTexts = {
  sign: 'La guía',
  language: 'Idioma',
  chapters: 'Capítulos',
  chaptersTitle: 'Los capítulos de esta guía',
  signpost: 'Letrero: los capítulos de esta guía',
  where: '¿Adónde vamos?',
  whereNow: '¿Adónde vamos ahora?',
  here: 'Estás aquí',
  arrived: '¡Ya llegamos! Esto es: {place}.',
  toStart: 'Volver a la primera página',
  firstPage: 'Primera página',
  overview: 'En este capítulo',
  next: 'Sigue: {title}',
  close: 'Cerrar',
  question: 'Tu pregunta',
  placeholder: 'Pregúntanos algo…',
  ask: 'Preguntar',
  sound: 'Sonido',
  pick: '{name}, {role}: di algo',
  hello: '¡Hola! ¿Qué quieres saber?',
  unknown: 'Solo sabemos lo que está en esta guía. Prueba con una sola palabra o mira detrás del letrero.',
  source: 'Código fuente',
  operations: 'Manual de operación',
  specification: 'Especificación',
  problem: 'Informar de un problema',
  livesIn: 'Su casa: {place}',
  atHome: 'Aquí viven: {names}',
  firstVisit: 'está en la primera visita',
  firstVisitHere: 'Aquí ocurre la primera visita',
  openPlace: 'Abierto desde el principio.',
  price: '{count} estrellas.',
  quote: '“{text}”',
  country: 'País',
  helpline: 'Línea de ayuda',
  number: 'Número',
};

export const search: SearchRules = {
  ignore: `al algo algún alguna algunas algunos ante así aún aunque bien cada como cómo con cual cuál cuáles cuando cuándo
    de del desde donde dónde dos el él ella ellas ellos en entre era es esa ese eso esta está están estar este esto estos
    fue ha hace hacen hacer hago han hasta hay he la las le les lo los más me mi mis mucho muy nada ni no nos nosotros o
    para pero poco por porque pue puede pueden puedo pues que qué quien quién quiero se sea ser si sí sin sobre solo son
    soy su sus también tan te tener tengo ti tiene tienen todo todos toda todas tu tú un una uno unos va ver y ya yo niño
    niña niños niñas hijo hija hijos hijas plauderkiste`,
  endings: '(amientos?|imientos?|aciones|acion|idades|idad|adas?|ados?|idas?|idos?|ar|er|ir|es|as|os|an|en|a|e|o|s)$',
  greetings: 'hola buenos buenas saludos',
};

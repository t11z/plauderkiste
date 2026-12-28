import type { SearchRules } from '../../src/guide.ts';
import type { InterfaceTexts } from '../en/interface.ts';

export const texts: InterfaceTexts = {
  sign: 'Kılavuz',
  language: 'Dil',
  chapters: 'Bölümler',
  chaptersTitle: 'Bu kılavuzun bölümleri',
  signpost: 'Yön tabelası: bu kılavuzun bölümleri',
  where: 'Nereye gidiyoruz?',
  whereNow: 'Şimdi nereye gidiyoruz?',
  here: 'Buradasınız',
  arrived: 'İşte geldik! Burası: {place}.',
  toStart: 'İlk sayfaya dön',
  firstPage: 'İlk sayfa',
  overview: 'Bu bölümde',
  next: 'Sırada: {title}',
  close: 'Kapat',
  question: 'Sorunuz',
  placeholder: 'Bize bir şey sorun…',
  ask: 'Sor',
  sound: 'Ses',
  pick: '{name}, {role}: bir şey söyle',
  hello: 'Merhaba! Ne öğrenmek istersiniz?',
  unknown: 'Yalnızca bu kılavuzda yazanları biliyoruz. Tek bir sözcük deneyin ya da yön tabelasına bakın.',
  source: 'Kaynak kodu',
  operations: 'İşletim kılavuzu',
  specification: 'Teknik belge',
  problem: 'Sorun bildir',
  livesIn: 'Evi: {place}',
  atHome: 'Burada yaşayanlar: {names}',
  firstVisit: 'ilk ziyarette burada',
  firstVisitHere: 'İlk ziyaret burada geçer',
  openPlace: 'Baştan beri açık.',
  price: '{count} yıldız.',
  quote: '“{text}”',
  country: 'Ülke',
  helpline: 'Yardım hattı',
  number: 'Numara',
};

/** Turkish puts everything at the end of a word, so the search keeps the first five letters of each. */
export const search: SearchRules = {
  ignore: `acaba ama artık az bana bazı ben beni benim bir biraz biz bizi bizim bu buna bunu bunun böyle da daha de defa
    değil diye en gibi hangi hatta hem hep hepsi her hiç için ile ise kadar kez ki kim mi mu mü mı nasıl ne neden nedir
    nerede nereye niye o olan olarak oldu olur on ona onu onun orada sana sen seni senin siz sizi sizin sonra şey şu
    tüm var ve veya ya yani yapabilir yapar yapılır yapmak yok zaman çok çünkü edilir eder etmek olabilir istiyorum
    çocuk çocuğum çocuğumun çocuğa çocuklar kızım oğlum plauderkiste`,
  endings: '(?<=^.{5}).+$',
  greetings: 'merhaba selam günaydın iyi',
};

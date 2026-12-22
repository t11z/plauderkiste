import type { ServerTexts } from './types.ts';

export const tr: ServerTexts = {
  parentsNotice: 'Senin için çok kaygılanırsak annene babana söyleriz. Çünkü seni seviyoruz.',
  goodnight: [
    'Artık uykumuz geldi, {child}. Yarın görüşürüz!',
    'Gözlerimiz kapanıyor, {child}. Yarın görüşürüz!',
    'Şimdi uyumaya gidiyoruz, {child}. Yarın yine buradayız!',
  ],
  goodbye: [
    'Artık uykumuz geldi, {child}. Sonra görüşürüz!',
    'Gözlerimiz kapanıyor, {child}. Sonra görüşürüz!',
    'Şimdi uyumaya gidiyoruz, {child}. Bir dahaki sefere!',
  ],
  webhook: 'Plauderkiste: ebeveyn alanında yeni bir not bekliyor.',
  demo: {
    first: [
      { by: 0, to: 'child', text: 'Merhaba {child}! Ben {a}. Tanıştığımıza sevindim!' },
      { by: 1, to: 'child', text: 'Ben de {b}. Burada olmana sevindik.' },
    ],
    back: [
      { by: 0, to: 'child', text: 'Merhaba {child}! Seni yeniden görmek güzel. Buradayız: {place}.' },
      { by: 1, to: 'child', text: 'Bugün ne hakkında konuşalım?' },
    ],
    remembered: {
      by: 0,
      to: 'child',
      text: 'Merhaba {child}! Geçen sefer buradaydık: {last}. Şimdi buradayız: {place}.',
    },
    episode: '{child} buradaydı ({place}) ve {lines} mesaj yazdı. Hazır not: bu ziyareti hiçbir model özetlemedi.',
    parentTopic: 'Modelsiz demo modu',
    signpost: { by: 1, to: 'child', text: 'Bak, bir yön tabelası! Ona dokun, bir yer ve arkadaşlar seç.' },
    arrived: [
      { by: 0, to: 'child', text: 'İşte geldik, {child}! Burası: {place}.' },
      { by: 1, to: 'other', text: 'Burayı sevdim, {a}.' },
    ],
    newcomer: { by: 1, to: 'child', text: 'Merhaba {child}! Ben {b}, bu odada yeniyim.' },
    decorated: [
      { by: 0, to: 'child', text: 'A, şuna bak, {child}! Bu burada yeni.' },
      { by: 1, to: 'other', text: 'Çok güzel görünüyor, {a}.' },
    ],
    worn: [
      { by: 0, to: 'child', text: 'A! Bu benim için mi? Teşekkürler, {child}!' },
      { by: 1, to: 'other', text: 'Sana yakıştı, {a}.' },
    ],
    wrote: [
      [
        { by: 0, to: 'child', text: 'Teşekkürler, {child}! Şimdilik yalnızca birkaç hazır cümle biliyorum.' },
        { by: 1, to: 'other', text: 'Ben de, {a}. Ama burayı seviyorum.' },
      ],
      [
        { by: 0, to: 'child', text: 'Bu kulağa ilginç geliyor. Biraz daha anlat!' },
        { by: 1, to: 'child', text: 'Evet, lütfen! Sonra ne oldu?' },
      ],
      [
        { by: 0, to: 'other', text: '{b}, sen de okudun mu?' },
        { by: 1, to: 'child', text: 'Okudum! Bunun en çok nesini seviyorsun, {child}?' },
      ],
      [{ by: 0, to: 'child', text: 'Her kelimeyi okudum, {child}. Aklında başka ne var?' }],
    ],
    idle: [
      [
        { by: 0, to: 'other', text: '{b}, en sevdiğin renk ne?' },
        { by: 1, to: 'child', text: 'Mavi, gökyüzü gibi. Ya seninki, {child}?' },
      ],
      [
        { by: 0, to: 'other', text: 'Ne kadar sessiz. Üçe kadar sayalım mı, {b}?' },
        { by: 1, to: 'other', text: 'İyi fikir. Bir, iki, üç…' },
      ],
    ],
    reaction: [{ by: 0, to: 'child', text: 'A, bir {emoji}! Teşekkürler, {child}.' }],
    winding: { by: 1, to: 'child', text: 'Uykum geliyor, {child}. Sonra görüşürüz!' },
    quest: {
      taken: 'Harika, {child}! O zaman başlayalım.',
      next: 'Güzel! Peki sonra ne geliyor?',
      done: 'Bitti! Çok eğlenceliydi, {child}.',
      wordsDone: 'Tam isabet, {child}! İşe yaradı!',
      wordsOpen: 'Yine de işe yarıyor. Yaşasın, {child}!',
      wordsAgain: 'Az kaldı! Bir kez daha dene.',
      right: 'Doğru, {child}!',
      again: 'Tam değil. Bir kez daha tahmin et!',
      told: 'Bu zor bir soruydu. Yanıt: {answer}.',
      roundsDone: 'Bu sonuncuydu. İyi oynadın, {child}!',
      answer: 'Geri döndüm, {child}! Mektubunu yolda okudum. Teşekkürler!',
    },
  },
};

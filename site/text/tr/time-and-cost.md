---
title: Süre ve maliyet
lead: Koyabileceğiniz iki sınır: her çocuk için günde dakika, dil modeli için ayda dolar.
bolle: Süre dolunca birimiz iyi geceler der ve hepimiz uyuruz.
hugo: Her çağrı listemde. Fiyatıyla. Dolar olarak.
---

## Günlük sınır {#daily-limit}
say: Başka bir şey seçmezseniz günde otuz dakika: 10 ile 120 arası ya da sınırsız.
words: ekran süresi dakika saat ne kadar uzun oyna uzat daha bugün uyku son durdur gün süre

Her çocuk günde 30 dakikayla başlar. Ebeveyn alanında ({children.title}, {children.time}) 10 ile 120 dakika arasını ya da şunu seçersiniz: {time.none}. Değişiklik hemen geçerli olur. Oradaki bir düğme bugün için 15 dakika ekler, isterseniz birkaç kez.

Bitime üç dakika kala karakterler toparlanmaya başlar ve yeni oyun başlamaz. Sonra biri iyi geceler der ve oda yarına kadar uyur. Ekranda geri sayım yoktur.

![Uyuyan oda: bütün karakterlerin gözleri kapalı, bir satırda herkesin uyuduğu yazıyor.](night)

Bitişten sonraki iki dakika içinde çocuğunuzun gönderdiği mesaj, önemli olabilir diye yine yanıtlanır.

## Neden herkes uyuyor {#asleep}
say: Günün süresi ya da bütçe bitti. Hangisi olduğunu odadaki cümle söyler.
words: uyuyor uyku gece çalışmıyor yanıt vermiyor kilitli uyandır neden kapalı yorgun

| Oda ne der | Neden | Onu ne uyandırır |
| --- | --- | --- |
| {room.night} | Günlük sınıra ulaşıldı. | Ertesi gün ya da sizin ekleyeceğiniz dakikalar. |
| {room.pause} | Bütçeye ulaşıldı. | Sonraki dönem ya da daha yüksek bir bütçe. |
| {room.asleep} | On dakika mesaj gelmedi. | Çocuğunuz, tek dokunuşla. |
| {room.resting} | Dil modeli art arda üç kez yanıt vermedi. | Sonraki mesaj. Ebeveyn alanı neyin yolunda gitmediğini söyler. |

## Bir ziyaret ne tutar {#price}
say: Küçük bir modelle yaklaşık iki ABD senti. Orta boy bir modelle 30 ile 40 arası.
words: fiyat para pahalı ucuz tutar dolar euro lira fatura öde sent ücretsiz token

| Model | 40 mesajlık bir ziyaret |
| --- | --- |
| Küçük sınıf, örneğin Claude Haiku | yaklaşık 2 ABD senti |
| Orta sınıf, örneğin Claude Sonnet | 30 ile 40 ABD senti arası |
| Kendi donanımınızda Ollama | elektriğiniz |

*Aralık 2026 fiyatlarıyla.*

Plauderkiste’nin kendisi ücretsizdir. Modelin sağlayıcısına, kendi hesabınız üzerinden ödersiniz.

## Maliyete genel bakış {#overview}
say: Ay başından beri ne harcandı, hangi çocuğa, ne için ve nereye gidiyor.
words: kullanım istatistik ay dönem döküm tahmin harcama maliyet

![Maliyete genel bakış: dönem başından beri tutar, bir tahmin, bütçe ve çocuğa, göreve ve modele göre bir tablo.](cost)

Ebeveyn alanındaki {cost.title} bölümü tutarı çocuğa, göreve ve modele göre ayırır. Dönem ayın birinde ya da seçtiğiniz günde başlar. Rakamlar, sürümle birlikte gelen bir fiyat listesine göre tahmindir. Fiyatı olmayan bir model için siz fiyat girebilirsiniz. Geçerli olan sağlayıcının faturasıdır.

## Bütçe belirlemek {#budget}
say: Bir tutar söylersiniz. Yüzde 80’de uyarırım, isterseniz 100’de oda dinlenir.
words: sınır en çok tavan durdur harcama uyarı denetim bütçe

Dönem başına tutar burada girilir: {cost.setBudget}. Tutarın yüzde 80’inden itibaren genel bakışta bir uyarı görünür. Kutuyu işaretlediyseniz tutara ulaşılınca karakterler bütün çocuklar için sonraki döneme kadar dinlenir.

Denetim her çağrıdan sonra yapıldığı için durma birkaç sent şaşabilir. Sağlayıcıda da bir harcama sınırı koyun. Burada bir şey ters gitse bile o sınır tutar.

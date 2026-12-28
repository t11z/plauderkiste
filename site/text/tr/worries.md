---
title: Kaygılar
lead: Çocuğunuz içini sıkan bir şey yazınca ne olur, siz ne öğrenirsiniz ve odanın gücü neye yetmez.
mimi: Bir çocuğa sizden sır saklayacağımıza hiçbir zaman söz vermeyiz.
theo: Önce teselli ederiz. Sonra kimin yardım edebileceğini bir kez söyleriz.
---

## Odada ne olur {#in-the-room}
say: Önce teselli ederiz. Sonra birimiz, bir yetişkine anlatmanın iyi olacağını bir kez söyler.
words: üzgün korku zorbalık şiddet kendine zarar yabancı tehlike acil yardım kart ciddi teselli intihar vuruyor dövüyor canı yanıyor mutsuz

Karakterler çocuğun tarafını tutar, onu teselli eder, ardından güvendiği biriyle konuşmasını bir kez önerir. Çocuk konuya dönmedikçe öğüdü yinelemezler.

Ciddi bir kaygıda başlarının üstünde bir kart belirir ve ziyaretin sonuna kadar kalır. Kartta ülkenizin çocuk yardım hattı yazar. Şiddet, kendine zarar verme ve yabancıların temas kurması her zaman ciddi sayılır.

![Yardım kartıyla oda: kartta çocuğun yalnız olmadığı yazıyor ve bir çocuk yardım hattının numarası var.](help-card)

## Siz ne öğrenirsiniz {#notes}
say: Günü ve konuyu. Ciddiyse bir cümleyi ve çocuğunuzla konuşmak için bir öneriyi de.
words: bildirim uyarı mesaj ebeveyn haber bilgi rapor konu öneri ev aile istismar not

| Kaygı | Rapordaki not ne söyler |
| --- | --- |
| {notes.level.mild} | Tarih ve konu. |
| {notes.level.serious} | Tarih, konu, çocuğun sözleriyle değil başka sözlerle bir cümle ve konuşma için bir öneri. |
| {notes.level.serious}, evle ilgili | Tarih ve konu. Cümle yok, o ziyaretin konuları da yok. |

![Rapordaki kaygı notları: her birinde tarih ve konu, birinde bir cümle ve bir öneri.](notes)

Evle ilgili bir notta cümlenin olmamasının nedeni var: çocuk evde birinden korkuyorsa notu okuyan o kişi olabilir. Karakterler o zaman aile dışından güvenilir kişileri söyler.

Notlar 90 gün saklanır. Öneriler geneldir ve çocuk psikolojisi eğitimi olan kimse bunları gözden geçirmedi.

## Daha fazlası için üç anahtar {#switches}
say: Metni göstermek, her mesajı iki kez okumak ya da bir adresi çağırmak. Üçü de başta kapalıdır.
words: webhook ntfy push e-posta sms bildir telefon ikinci kontrol metin alıntı birebir yazdı ayarlar

Ebeveyn alanında bu başlığın altındadırlar: {worries.title}.

| Anahtar | Ne yapar |
| --- | --- |
| {worries.verbatimTitle} | Ciddi bir not, mesaj saklandığı sürece çocuğun yazdığını da gösterir. Evle ilgili notlarda bu hiçbir zaman geçerli değildir ve açılması adınızla kaydedilir. |
| {worries.checkTitle} | Model her mesajı yalnızca kaygılar için ikinci kez okur. Bu, mesaj başına bir çağrı daha demektir. Şimdiye kadarki tek ölçümde ilk okumanın kaçırdığı bir şey bulmadı. |
| {worries.hookTitle} | Ciddi bir not bir adresi çağırır, örneğin kendi [bildirim hizmetinizi](docs/OPERATIONS.md#10-notifications). Oraya adı ve konuyu içermeyen sabit bir cümle gider. Bu olmadan bir notu ebeveyn alanını açınca öğrenirsiniz. |

## Yardım hatları {#helplines}
say: On altı ülke için denetlediğimiz bir numara var. Ülkenizi ebeveyn alanında seçin.
words: telefon numara ara ülke acil hat

{helplines}

Her kayıt Aralık 2026’da kuruluşun ya da kurumun sitesinden denetlendi. Brezilya’da ve Türkiye’de bu, çocukların da arayabildiği genel bir devlet hattıdır. Ülkeniz listede yoksa ya da ülke seçmediyseniz kart yalnızca çocuğun güvendiği yetişkinleri gösterir.

## Odanın yapamadıkları {#limits}
say: Bir kaygıyı kaçırabiliriz, olmayan bir kaygı da görebiliriz. Sizin yerinizi tutmayız.
words: kaçır başarısız yanlış alarm güvenilir güven terapi yerine sorumluluk güvenli sınır

Bir mesajın kaygı gibi durup durmadığına dil modeli karar verir. Bazılarını kaçıracak, kaygı olmayan bazılarını da bildirecektir. Not olmaması yalnızca hiçbir şeyin fark edilmediği anlamına gelir.

Her düzeyin ne anlama geldiği ve modele nasıl karar vermesinin söylendiği [teknik belgede](docs/SPECIFICATION.md#10-protecting-the-child) yazıyor. Ebeveynlerin başka neleri okuyabildiği ise [konuşmaların metni](memory-and-privacy#wording) bölümünde.

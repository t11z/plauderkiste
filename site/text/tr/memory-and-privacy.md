---
title: Hafıza ve gizlilik
lead: Karakterler neyi hatırlar, sunucunuz neyi ne kadar saklar ve evden ne çıkar.
knurr: Bu gemide konuşulan bu gemide kalır. Bir bulut kiralamadıysanız tabii.
lotte: Yedek, silme düğmesine ne demiş? Ben hâlâ buradayım!
---

## Karakterler neyi hatırlar {#memory}
say: Son üç ziyareti, kırk kadar bilgiyi ve henüz olmamış şeyleri. Örneğin futbol maçını.
words: hatırla unut bil bilgi köpek evcil hayvan ad arkadaş önceki hafıza

Her ziyaretten sonra dil modeli onu özetler. Karakterler son üç ziyareti, en çok 40 kısa bilgiyi (“tavşanı var”) ve henüz olmamış en çok sekiz şeyi (“maç cumartesi günü”) bilir. Bildiklerini paylaşırlar, yani çocuğun her şeyi iki kez anlatması gerekmez. Kardeşlerin hafızaları ayrıdır.

Soyadları, adresler ve telefon numaraları hatırlanmamalıdır. Telefon numaralarını program ayıklar. Gerisi için modele verilmiş bir talimat vardır, güvence yoktur. Bir kaygı, kimse konuyu patavatsızca açmasın diye ayrıntısız bir ipucu olarak 14 gün saklanır.

## Hafızayı sıfırlamak {#reset}
say: Bir düğme ve önceki ziyaretlerden hiçbir şey bilmeyiz. Yıldızlar ve eşyalar kalır.
words: unut sil temizle hafıza baştan sıfırla geri al

Her çocuğun yanında bu düğme durur: {children.resetMemory}. Geri alınamaz. Yıldızlar, dükkândan alınanlar ve yazmadaki ilerleme kalır. Hafızayı sıfırlayabilirsiniz ama okuyamazsınız: çocuğun karakterlere anlattığı size gösterilmez.

## Konuşmaların metni {#wording}
say: Otuz gün. Sıfırdan doksana kadar istediğinizi seçebilirsiniz.
words: geçmiş döküm kayıt oku mesajlar sohbet sakla saklama gözetle gör yazdı yazılan metin birebir

Oda, çocuğunuz yeniden okuyabilsin diye yazılanları saklar. 30 gün sonra silinir. Şu başlığın altında 90 güne kadar ya da “{retention.visit}” seçebilirsiniz: {retention.title}.

Ebeveyn alanı konuşmaları göstermez. Ama bunu tam olarak engelleyen bir şey yoktur: eşleştirilmiş bir cihazda çocuğun profilini açan biri geçmişi orada okuyabilir.

## Ne, ne kadar saklanır {#stored}
say: Değişir: metin otuz gün, notlar doksan, konular bir yıl, yıldızlar profili silene kadar.
words: veri veritabanı kvkk gdpr saklama depolama sakla gün ay koruma

| Ne | Ne kadar |
| --- | --- |
| Konuşmaların metni | 30 gün ya da seçiminize göre 0 ile 90 arası |
| Kaygılarla ilgili notlar | 90 gün |
| Ziyaretlerin konuları | 12 ay |
| Modelin maliyeti | 13 ay |
| Ebeveynlerin değiştirdikleri | 12 ay |
| Karakterlerin hafızası | siz sıfırlayana kadar |
| Yazmadaki ilerleme, yıldızlar, dükkândan alınanlar | siz profili silene kadar |

Hepsi sunucunuzdaki tek bir veritabanındadır. Sağlayıcıların anahtarları dışında şifrelenmez. Tam liste [teknik belgede](docs/SPECIFICATION.md#16-data-and-privacy) var.

## Evden ne çıkar {#leaving-home}
say: Buluttaki bir modelle: çocuğunuzun yazdıkları. Ollama ile: hiçbir şey.
words: bulut sağlayıcı sunucu internet gönder telemetri izleme üçüncü abd paylaş yükle çevrimdışı google openai anthropic veri gidiyor

Anthropic, OpenAI ya da Google ile her mesaj takma ad, son satırlar ve hafızayla birlikte o sağlayıcıya gider. Orada ne olacağı [sağlayıcının koşullarına](setting-up#language-model) bağlıdır. Ollama ile kendi donanımınızda kalır.

Bunun dışında, kurduysanız, yalnızca [bildirim](worries#switches) vardır. Program kullanım verisi göndermez ve güncelleme aramaz. Yazı tipleri, resimler ve sesler kendi sunucunuzdan gelir.

## Bir çocuğun profilini silmek {#deleting}
say: O çocukla ilgili her şey veritabanından gider. Yedeklerinizde hâlâ durur.
words: kaldır sil hesap unutulma hakkı yedek kalıcı profil

Çocuğun yanındaki bu düğme ona ait her şeyi siler: {app.remove}. Ebeveynlerin değiştirdiklerinin listesinde takma ad ve tarihle bir satır on iki ay kalır. Daha önce alınmış yedekler, siz onları silene kadar verileri tutar.

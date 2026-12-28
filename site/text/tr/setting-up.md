---
title: Kurulum
lead: Sunucuyla ilgilenen kişi için. Docker’lı bir makine, HTTPS’li bir adres ve gerçek sohbetler için bir dil modeli gerekir.
pixel: Bip. Üç parça: Docker, HTTPS’li bir adres, bir dil modeli.
funki: Henüz model yok mu? Oda onsuz da çalışır. Yalnız o zaman az cümle biliriz.
---

## Tek bir makinede denemek {#try-it}
say: Dört komut ve oda kendi bilgisayarınızda çalışır, HTTPS’siz ve modelsiz.
words: kur kurulum yükle docker compose localhost dene deneme hızlı başla indir klonla demo

```
git clone https://github.com/t11z/plauderkiste.git && cd plauderkiste
echo "PUBLIC_URL=http://localhost:8080" > .env
docker compose up -d
docker compose logs plauderkiste
```

Günlükte bir kurulum kodu görünür. Aynı makinedeki bir tarayıcıda `http://localhost:8080` adresini açın, kodu girin ve geçiş anahtarınızı oluşturun. İkinci bir cihaz böyle katılamaz: tarayıcılar HTTPS olmadan geçiş anahtarına yalnızca `localhost` üzerinde izin verir.

## Ev için bir adres {#address}
say: Aile HTTPS’li tek bir adres açar. Geçiş anahtarları bu ada bağlıdır, önce adı seçin.
words: alan adı ana bilgisayar dns https tls sertifika caddy nginx vekil proxy vpn internet genel url ağ adres

Geçiş anahtarları, oluşturuldukları ana bilgisayar adına aittir. Ad değişirse her ebeveyne yeni bir geçiş anahtarı gerekir ve her cihaz yeniden eşleştirilir. Adresi `.env` dosyasındaki `PUBLIC_URL` satırına yazın ve HTTPS’i kimin sağlayacağını seçin:

| HTTPS kaynağı | Ne gerekir |
| --- | --- |
| Birlikte gelen Caddy | Makineyi gösteren genel bir ad ve açık 80 ile 443 bağlantı noktaları. Başlatma: `docker compose --profile caddy up -d`. |
| Kendi ters vekil sunucunuz | Onu şuraya yönlendirin: `127.0.0.1:8080`. Odanın yanıtını biriktirmemelidir, yoksa balonlar kesik kesik gelir. |
| Genel adı olmayan bir ev ağı | DNS doğrulamasıyla alınan bir sertifika ya da Caddy’nin kendi sertifika yetkilisi; onun kök sertifikası her cihaza yüklenir. |

Önerilen yer ev ağı ya da bir VPN’dir. Her yolun adımları [işletim kılavuzunda](docs/OPERATIONS.md#2-installation) yazıyor.

## Ebeveyn alanında ilk adımlar {#first-steps}
say: Dil modeli, yardım hattı, çocuk, cihaz. Dördüncü adımdan sonra çocuğunuz başlayabilir.
words: başla profil yapılandır ayarlar oluştur takma ad resim adres cinsiyet ilk

1. {model.title}: bir sağlayıcı seçin, anahtarı girin, bir model seçin. Kaydederken bir deneme çağrısı yapılır ve ne kadar sürdüğü söylenir.
2. {helpline.title}: ülkenizi seçin. Seçmezseniz ciddi kaygılar için çıkan kartta numara olmaz.
3. {children.add}: takma ad, resim, dil ve okuma düzeyi. Karakterler takma adı kullanır, yani ilk ad yeter. En çok on iki profil olabilir.
4. {devices.pairThis}: çocuğunuzun kullanacağı cihazda. Başka bir cihaz için {devices.pairOther} düğmesini seçin ve kodu orada tarayın.

![Çocuk profili formu: takma ad, karakterlerin çocuktan nasıl söz ettiği, resim, odadaki dil ve okuma düzeyi.](child-form)

Okuma düzeyi bir konuşma balonunun ne kadar uzun olacağını ve ne kadar hızlı dolacağını belirler. Her düzeyin anlamı [birlikte okumak](a-visit#reading-along) bölümünde.

## Sekiz dil {#languages}
say: Ebeveyn alanı tarayıcınıza uyar. Odada, profilde seçtiğiniz dilde yazarız.
words: almanca ingilizce fransızca ispanyolca portekizce rusça türkçe italyanca çeviri konuş iki dilli dil

Almanca, İngilizce, Fransızca, İspanyolca, Portekizce, Rusça, Türkçe ve İtalyanca. Ebeveyn alanı tarayıcının dilini alır, sayfanın altında değiştirebilirsiniz. Oda, çocuğun profilindeki dili konuşur; yani iki çocuğun iki ayrı dili olabilir.

Tekerlemeler, sihirli sözler ve uyaklar çevrilmedi, her dil için ayrı yazıldı. Yalnızca Almanca metinleri ana dili Almanca olan biri gözden geçirdi. Öteki diller listede işaretlidir.

## Dil modeli seçmek {#language-model}
say: Küçük ve hızlı bir tane. Hangileri olduğu listede işaretli. Ollama ile kendi evinizde çalışabilir.
words: yapay zekâ sağlayıcı anthropic claude openai chatgpt gpt google gemini ollama yerel çevrimdışı anahtar api koşullar yaş altı 13 18

Modellerin listesi sağlayıcıdan gelir; küçük ve hızlı olanlar önerilen diye işaretlidir. Oda bunlar için yapıldı ve en ucuzları da bunlardır.

| Sağlayıcı | Koşulları çocuklar için ne diyor |
| --- | --- |
| Anthropic | Reşit olmayanlara yönelik hizmetler koruyucu önlemlerle serbesttir. Kullanıcılara bir yapay zekâyla konuştukları söylenmelidir. |
| OpenAI | Reşit olmayanlara yönelik hizmetler koruyucu önlemlerle serbesttir. 13 yaşından küçük çocuklar için hiçbir verinin saklanmaması şarttır ve bunu OpenAI ile sizin ayarlamanız gerekir. |
| Google | Gemini API koşulları 18 yaşından küçüklere yönelik hizmetleri kapsam dışı bırakır. |
| Ollama | Kendi donanımınızda çalışır. Evden hiçbir şey çıkmaz. |

*Aralık 2026 itibarıyla, hukuki danışmanlık değildir.*

Karakterler şimdiye kadar yalnızca Claude Haiku ile denendi. Yerel bir model bir sahneyi 30 saniyede bitirmeli ve biçime uymalıdır. Bunu yapamazsa karakterler yalnızca hazır cümleler söyler.

Siz bir model seçene kadar oda demo modunda çalışır: karakterler hazır cümlelerle yanıt verir ve sunucunuzdan hiçbir şey çıkmaz.

## Ebeveynler nasıl giriş yapar {#sign-in}
say: Ebeveyn alanına her girişte bir geçiş anahtarıyla. Parola yok.
words: giriş oturum hesap parola şifre parmak izi yüz kayıp unuttum ikinci eş anne baba anahtar

İlk hesap için günlükteki kurulum kodu gerekir; böylece kurulum, onu ilk bulan kişinin olmaz. Ebeveyn alanı her girişte geçiş anahtarını ister ve siz çıkınca ya da on dakika işlem yapılmayınca kapanır.

İkinci ebeveyn için bağlantıyı bu düğme oluşturur: {parents.invite}. Bağlantı bir kez ve 15 dakika boyunca çalışır. Kendi ikinci cihazınız da aynı yolla eklenir; bir geçiş anahtarı kaybolursa ikisinden biriyle yeniden girersiniz.

Bütün geçiş anahtarları kaybolursa sunucuyla ilgilenen kişi şu komutla yeni bir kurulum kodu alır: `docker compose exec plauderkiste plauderkiste setup-code`. Çocuklar ve ayarlar olduğu gibi kalır.

## Çocuk nasıl girer {#devices}
say: Çocuklar oturum açmaz. Cihazı bir kez eşleştirirsiniz, çocuğunuz kendi resmine dokunur.
words: giriş tablet dizüstü telefon bilgisayar eşleştir kod çalındı kaldır profil kardeş klavye uygulama tarayıcı ipad android cihaz

![Eşleştirilmiş bir cihazın başlangıç sayfası: “Bugün kim sohbet ediyor?” sorusu, altında iki çocuğun, Kim ile Robin’in resimleri.](profiles)

Eşleştirilmiş bir cihaz çocuk görünümünü açar, başka bir şeyi değil. Hangi profilleri göstereceğini siz seçersiniz. Kaybolan bir cihazın eşleştirmesi {devices.title} bölümünde kaldırılır ve cihaz hemen dışarıda kalır.

Gerçek klavyesi olan bir bilgisayar kullanın. Oda tablette de çalışır ama çocuğun camda yazdıkları ölçülmez.

## Yedekler, güncellemeler ve sorunlar {#running}
say: Yedek ve güncelleme komutları ile sorunlar için bir tablo işletim kılavuzunda.
words: güncelle güncelleme yedek yedekle geri yükle sürüm hata sorun bozuk arıza günlük çöktü takıldı

İki komutu bilmekte yarar var. İlki sunucu çalışırken yedek alır, ikincisi yeni sürümü getirir:

```
docker compose exec plauderkiste plauderkiste backup
docker compose pull && docker compose up -d
```

Bir yedek, kurulumun sonradan sildiklerini de tutar, konuşmalar dahil. Bir yedeğin nasıl geri yükleneceği, önceki sürüme nasıl dönüleceği ve bir şey çalışmadığında ne yapılacağı [işletim kılavuzunda](docs/OPERATIONS.md) yazıyor.

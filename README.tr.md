![ISTANBUL: TWO SIDES](docs/images/hero.jpg)

# ISTANBUL: TWO SIDES

**İki kıta. Tek şehir. Tarayıcınızda bir açık dünya.**

İstanbul'un iki yakasında geçen, Three.js, TypeScript ve Rapier Physics ile yapılmış açık dünya 3B tarayıcı oyunu. Şehri gezin, araç kullanın, Boğaz'ı geçin, vapura binin ve hikâyeli görevleri tamamlayın.

[English](README.md) | Türkçe

> **Oyun içi metinler ve diyaloglar Türkçedir.** İngilizce çeviri henüz yoktur.

## Hemen oyna

[![Tarayıcıda oyna](https://img.shields.io/badge/Hemen_oyna-tarayıcıda-2ea44f?style=for-the-badge)](https://emnakyz.github.io/istanbul-two-sides/)

**https://emnakyz.github.io/istanbul-two-sides/**

Gereksinimler: WebGL2 ve donanım hızlandırma destekli bir tarayıcı (masaüstünde Chrome ile geliştirildi ve denendi), ilk açılışta yaklaşık 70 MB indirme. Bilgisayarda klavye ve fareyle oynanır.

**Telefon ve tablet (yeni, deneysel):** dokunmatik kontroller, kendi düzeni ve grafik profilleri var. Şimdiye kadar yalnız öykünmede denendi, gerçek cihazda denenmedi; güncel bir telefon ve Wi-Fi önerilir. Ayrıntılar: [docs/MOBILE_SUPPORT.md](docs/MOBILE_SUPPORT.md).

[Sürümler](https://github.com/emnakyz/istanbul-two-sides/releases)

[![CI](https://github.com/emnakyz/istanbul-two-sides/actions/workflows/ci.yml/badge.svg)](https://github.com/emnakyz/istanbul-two-sides/actions/workflows/ci.yml)
![Three.js](https://img.shields.io/badge/Three.js-0.187-000000?logo=threedotjs&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-6.0-3178C6?logo=typescript&logoColor=white)
![Rapier](https://img.shields.io/badge/Rapier-0.21-7a4fd0)
![Vite](https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white)

## Ekran görüntüleri

| | |
|---|---|
| ![Telefonda sürüş](docs/images/30-phone-driving.jpg) Telefonda sürüş | ![Telefonda yürüyüş](docs/images/31-phone-on-foot.jpg) Telefonda yürüyüş |
| ![Boğaz’ın altındaki karayolu tüneli](docs/images/29-tunnel-niche.jpg) Boğaz’ın altındaki karayolu tüneli | ![Sultanahmet’in altındaki tünel girişi](docs/images/27-tunnel-portal-night.jpg) Sultanahmet’in altındaki tünel girişi |
| ![Gün batımında ikinci köprü](docs/images/21-second-bridge.jpg) Gün batımında ikinci köprü | ![Göksu Rıhtımı](docs/images/22-goksu-quay.jpg) Göksu Rıhtımı |
| ![Anadolu’ya geçiş](docs/images/23-second-bridge-day.jpg) Anadolu’ya geçiş | ![Ortaköy’de bir sokak kedisi](docs/images/25-street-cat.jpg) Ortaköy’de bir sokak kedisi |
| ![Levent](docs/images/17-levent.jpg) Levent | ![Viyadükten Maslak](docs/images/18-viaduct.jpg) Viyadükten Maslak |
| ![Yağmurda Maslak](docs/images/19-maslak-rain.jpg) Yağmurda Maslak | ![Köprüden kuleler](docs/images/20-skyline.jpg) Köprüden kuleler |
| ![Taksim Meydanı](docs/images/13-taksim-square.jpg) Taksim Meydanı | ![İstiklal Caddesi](docs/images/14-istiklal-avenue.jpg) İstiklal Caddesi |
| ![Kırmızı tramvay](docs/images/15-red-tram.jpg) Kırmızı tramvay | ![Yağmurda kırmızı tramvay](docs/images/16-red-tram-rain.jpg) Yağmurda kırmızı tramvay |
| ![Panorama](docs/images/01-panorama.jpg) Panorama | ![Boğaz Köprüsü](docs/images/02-bosphorus-bridge.jpg) Boğaz Köprüsü |
| ![Avrupa Yakası](docs/images/03-european-side.jpg) Avrupa Yakası | ![Pendik marina](docs/images/04-pendik-marina.jpg) Pendik marina |
| ![Galata Kulesi](docs/images/05-galata-tower.jpg) Galata Kulesi | ![Sultanahmet](docs/images/06-sultanahmet.jpg) Sultanahmet |
| ![Sürüş](docs/images/07-driving.jpg) Sürüş | ![Karakter ve araç](docs/images/08-character-and-car.jpg) Karakter ve araç |
| ![Gece](docs/images/09-night.jpg) Gece | ![Yağmur](docs/images/10-rain.jpg) Yağmur |
| ![Vapur](docs/images/11-ferry.jpg) Vapur | ![Polis](docs/images/12-police.jpg) Polis |

## Oynanış özellikleri

- Kayıp arkadaş Selim'in izini sürdüğünüz ve sonrasını yaşadığınız on altı hikâye görevi.
- Yaya: yürüme, koşma, zıplama, konuşma, eşya alma.
- Binilebilen, sürülebilen, hasar alan ve yola geri alınabilen araçlar.
- İkisi Boğaz’da olmak üzere üç karayolu köprüsü, Boğaz’ın altından geçen bir karayolu tüneli ve iki vapur hattı.
- Kendi tasarımımız on altı kuleli bir iş merkezi ve üzerinde araç sürülebilen bir viyadük.
- İstiklal Caddesi'nin nostaljik kırmızı tramvayı: açık kapıdan binin, içinde dolaşın, bir sonraki durakta inin.
- Trafik ışıklı araç trafiği, vitrinlere bakan yayalar, tramvaylar, gemiler, martılar, güvercinler ve kıpırdamadan durunca yanınıza gelen sokak kedileri.
- Polis ekipleriyle aranma seviyesi.
- Gece ve gündüz; açık, bulutlu ve yağmurlu hava.
- Yol işareti konabilen harita, küçük harita, fotoğraf modu ve sinematik şehir turu.
- Tarayıcıda otomatik ve elle kayıt; kayıt dosyasını dışa ve içe aktarma.

Ayrıntılar (İngilizce): [docs/GAMEPLAY.md](docs/GAMEPLAY.md).

## Oynanabilir semtler

Şehir sıkıştırılmış ve kurgusaldır. İstanbul'dan esinlenmiştir; dijital ikiz ya da yol bulmak için kullanılacak bir harita **değildir**.

| Bölge | Semtler |
|---|---|
| Anadolu Yakası | Pendik (başlangıç), Kartal, Maltepe, Bostancı, Kadıköy ve Moda, Üsküdar, Beylerbeyi, Kandilli ve Anadoluhisarı, Kavacık |
| Avrupa Yakası | Ortaköy, Beşiktaş, Dolmabahçe ve Kabataş, Karaköy, Galata, İstiklal Caddesi (yalnız yaya), Taksim, Şişli, Levent, Maslak |
| Tarihî Yarımada | Eminönü, Sirkeci, Gülhane, Sultanahmet, Sarayburnu |

## Teknik mimari

Statik bir web uygulaması: oyun sunucusu ve hesap yoktur. `src/` altında TypeScript modülleri, görüntü için Three.js, fizik için Rapier (WebAssembly), derleme için Vite. Şehir geometrisi çalışma anında bir plandan, Web Worker'larda üretilir.

Modül haritası ve diğer şemalar: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Dünya akışı (world streaming)

Şehir 128 m'lik parçalara bölünmüştür. Worker'lar geometriyi üretir; ana iş parçacığı görüntü ve çarpışma nesnelerini kare başına küçük bir süre bütçesiyle ekler. Yüklü olmayan parçalar tüm şehrin tek ve kaba bir modelinden çizilir.

```mermaid
flowchart LR
    P[Oyuncu konumu ve hızı] --> S[CityStream]
    S -->|işler| W[En çok üç üretici worker]
    W -->|aktarılabilir tamponlar| S
    S --> B[Temel parça: görünen geometri ve çarpışma verisi]
    S --> N[Yakın parça: ince ayrıntı]
    B --> C[Çarpışma nesneleri, kare başına 2,5 ms]
    C --> R{Oyuncunun altındaki zemin hazır mı?}
    R -->|evet| SIM[Simülasyon çalışır]
    R -->|hayır| WAIT[Simülasyon bekler]
    S --> F[Geri kalanı için kaba uzak şehir modeli]
```

## Araç fiziği

Araçlar, ışın tabanlı araç denetleyicisi olan Rapier katı cisimleridir: dört tekerlek süspansiyonu, güçle sınırlı motor, hıza duyarlı direksiyon, fren ve el freni, hava ve yuvarlanma direnci, çarpma hasarı, devrilince ya da denize düşünce yola dönme. Otobüs, kamyonet gibi türlerin kendi kütle ve güç değerleri vardır.

## Karakter animasyonu

Ortak iskelet kullanan derili (skinned) karakterler. Yürüme ve koşma ortak bir adım evresiyle karıştırılır; iki kemikli IK ayakları yokuş ve kaldırıma oturtur; oyuncuya yakın kişiler göz kırpar, bakar ve çenesini oynatır. Araca binerken gövde kapıdan direksiyona taşınır.

## Trafik

Araçlar şerit grafiği üzerinde Intelligent Driver Model ile ilerler, iki fazlı trafik ışıklarına uyar, kavşak ayırtır, şerit değiştirir, sıkışıklıktan çıkmaya çalışır ve görüş dışında belirip kaybolur. Gece ve yağmurda daha az araç ve yaya olur.

## Polis

Suçlar (kırmızı ışık, aşırı hız, ters yön, araca ya da yayaya çarpma) yalnızca polis görürse sayılır. Aranma seviyesi en çok beş yıldızdır; en çok dört ekip aracı yol ağında gelir. Gözden kaybolarak kurtulabilirsiniz; yakalanmanın cezası paradır.

## Performans

Kullanılan yöntemler: parça akışı, nesne örnekleme (instancing), eşya ve araçlarda düşük ayrıntı seviyeleri, binalar için doku dizili tek malzeme, çarpışma nesneleri için süre bütçesi, grafik ön ayarları ve isteğe bağlı uyarlanır çözünürlük.

25.12.2026 ölçümü: Ryzen 5 5600, RTX 4060 8 GB, 16 GB RAM, Chrome 159 (başsız, kare sınırı ve vsync kapalı), Yüksek ön ayar (varsayılan), 1920x1080: her noktada 8 sn benzetimden sonra 5 sn örnek, test derlemesi. Tek bilgisayar, garanti değil.

Ortalama kare hızı 88-262 FPS; en düşük %1 dilimi 43 FPS (Eminönü).

Yöntem ve ayarlar: [docs/PERFORMANCE.md](docs/PERFORMANCE.md).

## Kontroller

| Tuş | İşlev |
|---|---|
| W A S D | Yürü / sür |
| Fare, tekerlek | Bak, kamera uzaklığı |
| Shift, Alt | Koş, yavaş yürü |
| Boşluk | Zıpla / el freni |
| E | Konuş, etkileş |
| F | Araca bin ya da in, vapura bin |
| C | Kamera modu |
| M | Harita |
| Esc | Duraklat |

Fotoğraf modu dahil tüm tuşlar: [docs/CONTROLS.md](docs/CONTROLS.md).

## Yerel kurulum

Node.js `^20.19`, `^22.13` ya da `>=24` gerekir. Node 22 önerilir (CI onu kullanır); Node 20’de bazı lint bağımlılıkları sürüm uyarısı verir.

```bash
git clone https://github.com/emnakyz/istanbul-two-sides.git
cd istanbul-two-sides
npm ci
npm run dev
```

Geliştirme sunucusu `http://127.0.0.1:5173/` adresinde çalışır.

```bash
npm run build     # tip denetimi ve dist/ içine yayın derlemesi
npm run preview   # dist/ klasörünü http://127.0.0.1:4173/istanbul-two-sides/ adresinde sunar
```

Derleme `/istanbul-two-sides/` altında sunulacak şekilde yapılır. Başka bir konum için `BASE_PATH` ayarlayın (örneğin `BASE_PATH=./`). Dosyalar HTTP üzerinden sunulmalıdır; `index.html` dosyasını diskten açmak çalışmaz.

## Proje yapısı

```text
src/
  core/        oyun döngüsü, girdi, kameralar, ayarlar, ses, fotoğraf modu, şehir turu
  world/       şehir planı, parça üretimi, akış, yollar, simge yapılar, köprüler
  rendering/   görüntüleyici, gökyüzü, su, hava durumu, malzemeler
  physics/     Rapier dünyası ve çarpışma grupları
  vehicles/    araç fiziği, binme, park etmiş ve sürülen araçlar
  characters/  oyuncu denetimi, animasyon, ayaklar ve yüzler
  ai/          trafik, yayalar, polis, kuşlar, yük gemileri
  gameplay/    görevler, görev yönetimi, kayıtlar, vapurlar
  ui/          menüler, ekran göstergeleri, harita (Türkçe)
assets-src/    paketlenmiş şehir dokularının kaynakları, oyunla dağıtılmaz
public/        modeller, dokular, gökyüzleri, emek listesi
tests/         birim (Vitest), uçtan uca ve duman testleri (Playwright)
scripts/       varlık denetimi, yayın derlemesi denetimi, ölçümler
docs/          belgeler
```

## Testler

```bash
npm test                  # 209 birim testi
npm run assets:validate   # yayımlanan model ve dokuları denetler
npm run check:dist        # derlemeden sonra: dist/ içinde geliştirme aracı ya da istenmeyen dosya yok
npm run test:e2e          # tarayıcı testleri: kurulu Chrome, gerçek GPU, Windows
npx playwright install chromium   # ilk smoke testinden önce bir kez: test tarayıcısını indirir
npm run test:smoke        # derlemeden sonra: yayın derlemesini yazılım WebGL ile açar
```

Son yerel koşu (29.12.2026): 62 tarayıcı testinin 62’si ve 210 birim testinin 210’u geçti.

Ayrıntılar: [docs/TESTING.md](docs/TESTING.md).

## Yol haritası

[docs/ROADMAP.md](docs/ROADMAP.md) dosyasına bakın. Geri bildirim için [Issues](https://github.com/emnakyz/istanbul-two-sides/issues).

## Bilinen sınırlamalar

- Oyun içi metinler ve diyaloglar yalnızca Türkçedir.
- Telefon ve tablet desteği deneyseldir: öykünmede denendi, gerçek cihazda denenmedi. Oyun kolu desteği yoktur.
- WebGL2 gerekir. İlk açılışta yaklaşık 70 MB indirilir.
- Masaüstü Chrome ile denendi. Diğer tarayıcılar doğrulanmadı.
- Şehir sıkıştırılmış ve kurgusaldır.
- Binaların içine girilemez; dükkân içleri vitrin arkasında bir görsel etkidir.
- Kediler henüz hareket etmiyor.

## Varlık emekleri

Oyun, kendi lisanslarına tabi üçüncü taraf modeller, karakterler, dokular ve gökyüzleri kullanır. Bakınız: [ASSET_CREDITS.md](ASSET_CREDITS.md), [ASSET_LICENSES.md](ASSET_LICENSES.md), [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) ve [licenses/](licenses/).

## Lisans

Özgün kaynak kodu [MIT](LICENSE) lisanslıdır. "Istanbul: Two Sides" adı ve logosu yeniden kullanım için lisanslanmaz ([NOTICE.md](NOTICE.md)). Üçüncü taraf varlıklar ve kütüphaneler bu lisansın kapsamında **değildir**; [Varlık emekleri](#varlık-emekleri) bölümünde listelenen kendi lisanslarını korurlar.

## Yapay zekâ destekli geliştirme

Bu proje, yazarın yönlendirmesi ve incelemesi altında Claude Code ve uzman yapay zekâ ajanlarıyla geliştirildi. Kodun, varlık işlemenin, testlerin ve belgelerin büyük bölümü bu araçlarla üretildi. Projeyi elle yazılmış kod örneği olarak değil, yapay zekâ destekli geliştirmeyi yönetme örneği olarak değerlendirin.

## Yazar

Muhammet Emin Akyüz, [github.com/emnakyz](https://github.com/emnakyz)

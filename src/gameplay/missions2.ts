/** Missions 04–16: the search for Selim leaves Pendik and crosses the Bosphorus; afterwards his pictures become a book. */
import { gate } from '../world/ferryLines';
import type { Mission, Spot } from './missions';

const SAHIL: Spot = { p: [58, 163], yaw: -2.2 }, OTOPARK: Spot = { p: [158.25, 131], yaw: 0 }, RIHTIM: Spot = { p: [-2254, -1620], yaw: 2.2 }, KULE: Spot = { p: [-2874, -788], yaw: 0.1 }, SALACAK: Spot = { road: 'harem-sahil', at: -960, side: -1, off: 'walk' };
const PIER = gate('besiktas'), BESIKTAS: Spot = { p: [PIER.x - 3, PIER.z - 1], yaw: 1.2 };
/** Mission without a car. */
const NO_CAR = { model: 'sedan', color: 0, at: BESIKTAS, from: Infinity };
export const MISSIONS_V2: readonly Mission[] = [
  {
    id: 'm4', no: '04', title: 'İki Yaka', reward: 2600, needs: ['m3'], start: { p: [66, 150], yaw: 2.6 }, hour: 9.5, weather: 0,
    brief: 'Paketin üstündeki el yazısı Selim’in. Kemal o yazıyı tanıyan birini biliyor: Kadıköy’de, rıhtımda.', done: 'Selim karşıya geçmiş. Ortaköy’de bir not bırakmış: “Derya bilir.”',
    actors: { kemal: { model: 'npc_kemal', name: 'Kemal', at: SAHIL, from: 0, to: 0 }, hakan: { model: 'ped_05', name: 'Hakan', at: { road: 'rihtim', at: -396, side: 1, off: 'walk' }, from: 0, to: 3 } },
    car: { model: 'hatchback', color: 0x9c2f2a, at: OTOPARK, from: 0 },
    steps: [
      { kind: 'talk', npc: 'kemal', text: 'Sahilde Kemal ile konuş', lines: [['Kemal', 'Bu yazı onun. Sekizleri hep böyle kapatmadan bırakır.'], ['Sen', 'Paket nereden gelmiş?'], ['Kemal', 'Kadıköy’den. Rıhtımda Hakan var, garson. Kim neyi nereye bırakır, bilir.'], ['Kemal', 'Benim kırmızı arabayı al. Köprüden dikkatli geç.']] },
      { kind: 'enter', text: 'Otoparktaki kırmızı arabaya bin' },
      { kind: 'reach', at: { road: 'rihtim', at: -388, side: 1, off: 'lane' }, r: 14, text: 'Sahil yolundan Kadıköy rıhtımına sür', hint: 'Yol haritada çizili: M ile bak' },
      { kind: 'talk', npc: 'hakan', text: 'Hakan ile konuş', hint: 'F ile araçtan in', lines: [['Hakan', 'Selim mi? Dün buradaydı, çayını bile bitirmedi.'], ['Sen', 'Nereye gitti?'], ['Hakan', 'Karşıya. Ortaköy’de rıhtıma bir şey bırakacakmış.'], ['Hakan', 'Vapuru bekleme, köprüden git. Bu saatte açıktır.']] },
      { kind: 'reach', at: { road: 'kopru', at: -2014, side: 1, off: 'lane' }, r: 22, text: 'Boğaz Köprüsü’nden Avrupa Yakası’na geç' },
      { kind: 'reach', at: { road: 'muallimnaci', at: -1650, side: 1, off: 'lane' }, r: 16, text: 'Ortaköy’e in' },
      { kind: 'use', at: RIHTIM, prompt: 'Notu al', give: 'Not alındı', text: 'Rıhtımdaki notu bul', hint: 'Caminin yanındaki meydana yürü', lines: [['Sen', '“Beni arama. Bir şey olursa Derya bilir.” Derya da kim?']] },
    ],
  },
  {
    id: 'm5', no: '05', title: 'Ortaköy Buluşması', reward: 1800, needs: ['m4'], start: { p: [-2262, -1616], yaw: 2.2 }, hour: 17.2, weather: 0,
    brief: 'Derya notu okuyunca seni buldu. Beşiktaş vapuruna yetişmesi gerek; yolda anlatacak.', done: 'Selim eski fotoğrafların peşindeymiş. İzler Galata’nın ara sokaklarına çıkıyor.',
    actors: { derya: { model: 'ped_10', name: 'Derya', at: RIHTIM, from: 0, to: 0 }, nur: { model: 'ped_12', name: 'Nur', at: { road: 'muallimnaci', at: -1598, side: 1, off: 'walk' }, from: 1, to: 9 } },
    car: { model: 'suv', color: 0x26343c, at: { road: 'muallimnaci', at: -1668, side: 1, off: 'park' }, from: 0 },
    steps: [
      { kind: 'talk', npc: 'derya', text: 'Rıhtımda Derya ile konuş', lines: [['Derya', 'Demek Selim’in dostu sensin. Seni anlatmıştı.'], ['Sen', 'Nerede o?'], ['Derya', 'Bilsem ben de rahat ederdim. Ablamı Beşiktaş’a bırakırsan sana fotoğrafları gösterir.'], ['Derya', 'Yolun kenarında bekliyor. Koyu renkli arabayı al.']] },
      { kind: 'enter', text: 'Yoldaki koyu renkli arabaya bin' },
      { kind: 'pickup', npc: 'nur', r: 9, text: 'Yolun kenarında bekleyen Nur’u al', lines: [['Nur', 'Sen o olmalısın. Vapur birazdan kalkıyor, yolda anlatırım.']] },
      { kind: 'dropoff', npc: 'nur', at: { road: 'ciragan', at: -1400, side: 1, off: 'lane' }, w: 5.4, l: 11, limit: 75, text: 'Beşiktaş vapuruna yetiş', lines: [['Nur', 'Yetiştik! Bu fotoğraflar Selim’in dedesinden kalma.'], ['Nur', 'Hepsi Galata’da çekilmiş. O sokakları tek tek geziyor.'], ['Sen', 'O zaman ben de gezeceğim.']] },
    ],
  },
  {
    id: 'm6', no: '06', title: 'Galata’nın Sokakları', reward: 2200, needs: ['m5'], start: { road: 'kulesokak', at: -775, side: -1, off: 'walk' }, hour: 15, weather: 0.5,
    brief: 'Arif Usta, Selim’in bıraktığı üç zarfı sahiplerine ulaştıramamış. Sokaklar dar; dağıtımı yürüyerek yap.', done: 'Son kapıda bir taksi durağının numarası vardı. Bu gece direksiyon sende.',
    actors: { arif: { model: 'ped_03', name: 'Arif Usta', at: KULE, from: 0, to: 1 } },
    car: { model: 'oldsedan', color: 0x3c5a46, at: { road: 'bankalar', at: -2800, side: 1, off: 'park' }, from: 0 },
    steps: [
      { kind: 'talk', npc: 'arif', text: 'Kulenin önünde Arif Usta ile konuş', lines: [['Arif Usta', 'Selim mi? Dedesinin karelerini çoğaltmış, zarflara koymuş. “Sahiplerine ver” dedi, gitti.'], ['Sen', 'Sen neden vermedin?'], ['Arif Usta', 'Bu dizlerle mi? Üç zarf, üç kapı. İlki şu yokuşun başında.']] },
      { kind: 'use', at: { road: 'kulesokak', at: -722, side: 1, off: 'walk' }, prompt: 'Zarfı bırak', give: '1. zarf teslim edildi', text: 'İlk zarfı Kule Sokak’a götür', hint: 'Zarf: 1/3' },
      { kind: 'use', at: { road: 'yuksekkaldirim', at: -790, side: 1, off: 'walk' }, prompt: 'Zarfı bırak', give: '2. zarf teslim edildi', text: 'İkinci zarfı Yüksek Kaldırım’a götür', hint: 'Zarf: 2/3' },
      { kind: 'use', at: { road: 'bankalar', at: -2830, side: 1, off: 'walk' }, prompt: 'Zarfı bırak', give: '3. zarf teslim edildi', text: 'Son zarfı Bankalar Caddesi’ne götür', hint: 'Zarf: 3/3', lines: [['Sen', 'Kapıda bir not: “Selim’i soran olursa gece bu durağı arasın.”']] },
      { kind: 'enter', text: 'Arif Usta’nın yeşil arabasına bin' },
      { kind: 'park', at: { road: 'kemeralti', at: -760, side: 1, off: 'lane' }, w: 5, l: 10, text: 'Arabayı Karaköy’e indir' },
    ],
  },
  {
    id: 'm7', no: '07', title: 'Gece Vardiyası', reward: 3000, needs: ['m6'], start: { road: 'ciragan', at: -1330, side: 1, off: 'walk' }, hour: 22.5, weather: 0,
    brief: 'Durak bu gece bir şoför eksik. Selim aynı arabayı kullanmış; müşterileri onu hatırlıyor.', done: 'Üç müşteri, üç ipucu. Hepsi aynı yeri söyledi: Taksim.',
    actors: { a: { model: 'ped_04', name: 'Cem Bey', at: { road: 'dolmabahce', at: -1100, side: 1, off: 'walk' }, from: 0, to: 2 }, b: { model: 'ped_11', name: 'Nermin Hanım', at: { road: 'kemeralti', at: -878, side: -1, off: 'walk' }, from: 2, to: 4 }, c: { model: 'ped_09', name: 'Zeynep', at: { road: 'muallimnaci', at: -1684, side: 1, off: 'walk' }, from: 4, to: 6 } },
    car: { model: 'taxi', color: 0xffffff, at: { road: 'ciragan', at: -1318, side: 1, off: 'lane' }, from: 0 },
    steps: [
      { kind: 'enter', text: 'Duraktaki taksiye bin' },
      { kind: 'pickup', npc: 'a', r: 9, text: 'Dolmabahçe’deki müşteriyi al', lines: [['Cem Bey', 'Karaköy’e. Dün gece de bu taksideydim; şoför hep eski sokakları sordu.'], ['Sen', 'Adı Selim miydi?'], ['Cem Bey', 'Adını söylemedi. Ama Taksim’i sordu.']] },
      { kind: 'dropoff', npc: 'a', at: { road: 'kemeralti', at: -754, side: 1, off: 'lane' }, w: 5.4, l: 11, limit: 100, text: 'Cem Bey’i Karaköy’e bırak', lines: [['Cem Bey', 'Üstü kalsın. İyi geceler.']] },
      { kind: 'pickup', npc: 'b', r: 9, text: 'Kemeraltı’ndaki müşteriyi al', limit: 100, lines: [['Nermin Hanım', 'Ortaköy’e evladım. Acelem yok ama taksimetre var.'], ['Nermin Hanım', 'O çocuk da böyle kibardı. Meydanda bir sergiden bahsetti.']] },
      { kind: 'dropoff', npc: 'b', at: { road: 'muallimnaci', at: -1600, side: -1, off: 'lane' }, w: 5.4, l: 11, limit: 200, text: 'Nermin Hanım’ı Ortaköy’e bırak', lines: [['Nermin Hanım', 'Sağ ol yavrum. Ellerin dert görmesin.']] },
      { kind: 'pickup', npc: 'c', r: 9, text: 'Son müşteri: Zeynep’i al', limit: 100, lines: [['Zeynep', 'Beşiktaş lütfen. Sergiden geliyorum, ayakta duracak hâlim yok.'], ['Sen', 'Ne sergisi?'], ['Zeynep', 'Eski İstanbul fotoğrafları. Fotoğrafçıyı kimse görmemiş.']] },
      { kind: 'dropoff', npc: 'c', at: { road: 'ciragan', at: -1330, side: 1, off: 'lane' }, w: 5.4, l: 11, limit: 130, text: 'Zeynep’i Beşiktaş’a bırak', lines: [['Zeynep', 'Sergi Taksim’de. Yukarısı araca kapalı, füniküleri kullan.']] },
    ],
  },
  {
    id: 'm8', no: '08', title: 'Son Durak Taksim', reward: 2400, needs: ['m7'], start: { road: 'kemeralti', at: -744, side: -1, off: 'walk' }, hour: 18.4, weather: 1,
    brief: 'Elif çerçeveleri üç semtten toplayacak, sergi bu akşam kapanıyor. Meydan araçlara kapalı: Taksim’e son durak, Kabataş’taki füniküler.', done: 'Sergiyi Elif yetiştirdi. Duvardaki son kare Kız Kulesi: Selim karşı kıyıdan bakıyor.',
    actors: { elif: { model: 'npc_elif', name: 'Elif', at: { road: 'kemeralti', at: -764, side: -1, off: 'walk' }, from: 0, to: 9 } },
    car: { model: 'minibus', color: 0x2c6f8f, at: { road: 'kemeralti', at: -738, side: -1, off: 'lane' }, from: 0 },
    steps: [
      { kind: 'enter', text: 'Mavi minibüse bin' },
      { kind: 'pickup', npc: 'elif', r: 9, text: 'Elif’i al', lines: [['Elif', 'Yine sen! Çerçeveler ıslanmadan yetişelim.'], ['Sen', 'Sergiyi sen mi kuruyorsun?'], ['Elif', 'Selim rica etti. Yüzünü göstermedi, anahtarı kapıya bırakmış. Önce Galata, sonra Beşiktaş.']] },
      { kind: 'reach', at: { road: 'yuksekkaldirim', at: -790, side: 1, off: 'lane' }, r: 14, limit: 420, text: 'Galata’daki çerçeveleri al: Yüksek Kaldırım’a çık', hint: 'Yol ıslak, erken fren yap' },
      { kind: 'reach', at: { road: 'ciragan', at: -1330, side: 1, off: 'lane' }, r: 14, text: 'Beşiktaş’taki çerçeveleri al' },
      { kind: 'dropoff', npc: 'elif', at: { road: 'dolmabahce', at: -1024, side: -1, off: 'lane' }, w: 5.6, l: 12, text: 'Füniküler kapanmadan Kabataş’a yetiş', lines: [['Elif', 'Yetiştik! Yukarıdan sana fotoğrafı gönderirim.'], ['Elif', 'Son karede Kız Kulesi var. Salacak’tan çekilmiş, daha dün.'], ['Sen', 'Demek karşıya dönmüş.']] },
    ],
  },
  {
    id: 'm9', no: '09', title: 'Boğaz Turu', reward: 2800, needs: ['m8'], start: BESIKTAS, hour: 17.6, weather: 0,
    brief: 'Son kare Salacak’tan çekilmiş. Köprüde trafik var; bu kez karşıya vapurla geç.', done: 'Salacak’ta taze bir çay bardağı ve bir kare: Pendik sahili, yarının tarihiyle.',
    actors: { riza: { model: 'ped_03', name: 'Rıza Kaptan', at: { p: [PIER.x, PIER.z], yaw: 2.2 }, from: 0, to: 1 } }, car: NO_CAR,
    steps: [
      { kind: 'talk', npc: 'riza', text: 'İskelede Rıza Kaptan ile konuş', lines: [['Rıza Kaptan', 'Selim mi? Her gün aynı vapura biner, hep kıç güvertede durur.'], ['Sen', 'Bugün de bindi mi?'], ['Rıza Kaptan', 'Bir önceki seferle geçti. Üsküdar’da iner, Salacak’a yürür.']] },
      { kind: 'ferry', from: 'besiktas', text: 'Üsküdar vapuruna bin', hint: 'Vapur yanaşınca iskelede F ile bin' },
      { kind: 'use', at: { road: 'harem-sahil', at: -975, side: -1, off: 'walk' }, prompt: 'Fotoğrafa bak', give: 'Son kare bulundu', text: 'Kız Kulesi’nin karşısına, Salacak’a yürü', lines: [['Sen', 'Çay hâlâ sıcak… Fotoğrafta Pendik var. Tarih de yarın.']] },
    ],
  },
  {
    id: 'm10', no: '10', title: 'İstanbul’da Bir Gün', reward: 6000, needs: ['m9'], start: SALACAK, hour: 8, weather: 0,
    brief: 'Fotoğraftaki tarih bugün. Selim Kız Kulesi’nin karşısında bekliyor; bu kez kaçmıyor.', done: 'Selim eve döndü. Şehir hâlâ yerinde, siz de.',
    actors: { selim: { model: 'ped_02', name: 'Selim', at: { road: 'harem-sahil', at: -967, side: -1, off: 'walk' }, from: 0, to: 9 }, kemal: { model: 'npc_kemal', name: 'Kemal', at: SAHIL, from: 5, to: 9 } },
    car: { model: 'sedan', color: 0x1f3a63, at: { road: 'harem-sahil', at: -952, side: -1, off: 'lane' }, from: 0 },
    steps: [
      { kind: 'talk', npc: 'selim', text: 'Selim ile konuş', lines: [['Selim', 'Beni buldun. Bulacağını biliyordum.'], ['Sen', 'Üç gün boyunca bütün şehri dolaştırdın bana.'], ['Selim', 'Dedemin fotoğrafları… Hepsini yeniden çekmek istedim. Bir tek kare eksik.'], ['Selim', 'Pendik sahili, gün batımı. Beni eve götürür müsün?']] },
      { kind: 'enter', text: 'Lacivert arabaya bin' },
      { kind: 'pickup', npc: 'selim', r: 10, text: 'Selim’i al', lines: [['Selim', 'Bu araba… Kemal hâlâ çizmemiş.']] },
      { kind: 'reach', at: { road: 'rihtim', at: -388, side: 1, off: 'lane' }, r: 14, text: 'Hakan’a selam ver: Kadıköy rıhtımından geç' },
      { kind: 'reach', at: { road: 'sahil-maltepe', at: -1000, side: -1, off: 'lane' }, r: 16, text: 'Sahil yolundan eve dön: sırada Maltepe' },
      { kind: 'dropoff', npc: 'selim', at: { p: [-6, 131], yaw: Math.PI / 2 }, w: 5, l: 10, text: 'Selim’i Pendik sahiline bırak', lines: [['Selim', 'İşte burası. Dedem tam burada durmuş.'], ['Sen', 'Kemal seni bekliyor.']] },
      { kind: 'talk', npc: 'kemal', text: 'Kemal’e haber ver', lines: [['Kemal', 'Geldiniz demek… İkiniz de.'], ['Sen', 'Söz vermiştim.'], ['Kemal', 'Hadi oturun. Çaylar benden.']] },
    ],
  },
  {
    id: 'm11', no: '11', title: 'Karşı Kıyı', reward: 3500, needs: ['m10'], start: { road: 'kemeralti', at: -2938, side: -1, off: 'walk' }, hour: 15.5, weather: 0,
    brief: 'Selim’in sergisi bu akşam Sultanahmet’te açılıyor. İki eksik var: balık ekmek ve dedesinin baharat sandığı.', done: 'Sergi açıldı. Tarihi yarımada artık senin de şehrin.',
    actors: {
      selim: { model: 'ped_02', name: 'Selim', at: { road: 'kemeralti', at: -2936, side: -1, off: 'walk' }, from: 0, to: 2 }, hasan: { model: 'ped_04', name: 'Hasan Usta', at: { p: [-2868, -427], yaw: 0 }, from: 2, to: 6 },
      elif: { model: 'npc_elif', name: 'Elif', at: { p: [-2880, -122], yaw: 0.6 }, from: 6, to: 9 }, selim2: { model: 'ped_02', name: 'Selim', at: { p: [-2878.6, -124], yaw: 0.3 }, from: 7, to: 9 },
    },
    car: { model: 'oldsedan', color: 0x7e1518, at: { road: 'kemeralti', at: -2952, side: -1, off: 'lane' }, from: 0 },
    steps: [
      { kind: 'talk', npc: 'selim', text: 'Köprü başında Selim ile konuş', lines: [['Selim', 'Dedemin fotoğrafları nihayet duvarda. Sergi bu akşam, Sultanahmet’te.'], ['Sen', 'Bu sefer seni aramama gerek yok yani.'], ['Selim', 'Yok. Ama iki eksiğim var: Hasan Usta’nın balık ekmeği ve Mısır Çarşısı’ndaki baharat sandığı.'], ['Selim', 'Kırmızı araba kapıda. Ben tramvayla geçerim.']] },
      { kind: 'enter', text: 'Kırmızı arabaya bin' },
      { kind: 'reach', at: { road: 'galata-kopru', at: -540, side: 1, off: 'lane' }, r: 16, text: 'Galata Köprüsü’nden karşıya geç', hint: 'Oltalara dikkat et' },
      { kind: 'park', at: { road: 'resadiye', at: -2872, side: 1, off: 'lane' }, w: 5.4, l: 11, text: 'Eminönü’nde kenara çek' },
      { kind: 'talk', npc: 'hasan', text: 'İskele meydanında Hasan Usta’yı bul', lines: [['Hasan Usta', 'Selim’in arkadaşı sensin demek. Dedesi de her cuma gelirdi.'], ['Sen', 'Bol soğanlı olsun demiş.'], ['Hasan Usta', 'Bilmez miyim! Al, sıcak sıcak götür.']] },
      { kind: 'use', at: { p: [-2958, -398.6], yaw: 0 }, prompt: 'Baharat sandığını al', give: 'Baharat sandığı alındı', text: 'Mısır Çarşısı’nın kapısından sandığı al', lines: [['Sen', 'Tarçın, karanfil… Otuz yıllık sandık hâlâ kokuyor.']] },
      { kind: 'enter', text: 'Arabaya dön' },
      { kind: 'reach', at: { road: 'divanyolu', at: -2866, side: 1, off: 'lane' }, r: 14, limit: 240, text: 'Balık soğumadan Sultanahmet’e çık', hint: 'Ankara Caddesi tepeye çıkar' },
      { kind: 'talk', npc: 'elif', text: 'Dikilitaş’ın yanında Elif ve Selim ile buluş', lines: [['Elif', 'Yetiştin! Son çerçeveyi şimdi astık.'], ['Selim', 'Sandığı da bulmuşsun… Dedem görse inanmazdı.'], ['Sen', 'Bütün şehri senin peşinden öğrendim, biliyorsun.'], ['Selim', 'O zaman bir fotoğraf daha çekelim. Bu kez üçümüz.']] },
    ],
  },
  {
    id: 'm12', no: '12', title: 'Taksim’de Buluşma', reward: 3800, needs: ['m11'], start: { road: 'cihangir', at: -2880, side: 1, off: 'walk' }, hour: 16.4, weather: 0,
    brief: 'Sergideki kareler kitap oluyor. Derya, Cumhuriyet Anıtı’nda bekliyor; baskı örneğini İstiklal’deki kitapçıdan alıp götür.', done: 'Derya örneği beğendi. Kitabın kapağında kırmızı tramvay olacak.',
    actors: { arif: { model: 'ped_03', name: 'Arif Usta', at: { road: 'cihangir', at: -2884, side: 1, off: 'walk' }, from: 0, to: 0 }, derya: { model: 'ped_10', name: 'Derya', at: { p: [-2948, -1556], yaw: 2.3 }, from: 2, to: 9 } }, car: NO_CAR,
    steps: [
      { kind: 'talk', npc: 'arif', text: 'Kulenin arkasında Arif Usta ile konuş', lines: [['Arif Usta', 'Duydun mu? Selim’in fotoğrafları kitap oluyormuş.'], ['Sen', 'Derya aradı. Baskı örneğini Taksim’e götürecekmişim.'], ['Arif Usta', 'Örnek İstiklal’deki kitapçıda. Yokuşu çık, Tünel’den sonrası düz.'], ['Arif Usta', 'Araba boşuna, orası yayaların.']] },
      { kind: 'reach', at: { p: [-3003, -1122] }, r: 10, text: 'Yokuşu çıkıp Tünel Meydanı’na yürü', hint: 'Yol haritada çizili: M ile bak' },
      { kind: 'use', at: { road: 'istiklal', at: -1236, side: 1, off: 'walk' }, prompt: 'Baskı örneğini al', give: 'Baskı örneği alındı', text: 'İstiklal’deki kitapçıdan baskı örneğini al', lines: [['Sen', 'Mürekkebi daha kurumamış. İlk sayfada Pendik sahili var.']] },
      { kind: 'reach', at: { road: 'istiklal', at: -1470, side: -1, off: 'walk' }, r: 12, text: 'Galatasaray’ı geçip Taksim’e doğru yürü', hint: 'Tramvaya yol ver' },
      { kind: 'talk', npc: 'derya', text: 'Cumhuriyet Anıtı’nda Derya ile buluş', lines: [['Derya', 'Tam vaktinde! Bakayım… Kâğıdı güzel olmuş.'], ['Sen', 'Selim gördü mü?'], ['Derya', 'Görse sayfaları tek tek değiştirir. Ona baskıdan sonra göstereceğiz.'], ['Derya', 'Bir eksiğimiz var: kapak. Kırmızı tramvay nasıl olur?']] },
    ],
  },
  {
    id: 'm13', no: '13', title: 'Kırmızı Tramvay', reward: 3200, needs: ['m12'], start: { p: [-2952, -1552], yaw: 2.6 }, hour: 18, weather: 0.5,
    brief: 'Kapak fotoğrafının filmi, dükkânı kapanmadan Tünel’deki matbaaya yetişmeli. En güzel yol: kırmızı tramvay.', done: 'Film matbaada. Kitabın kapağı hazır, rafta görüşmek üzere.',
    actors: { derya: { model: 'ped_10', name: 'Derya', at: { p: [-2948, -1556], yaw: 2.3 }, from: 0, to: 1 }, nedim: { model: 'ped_04', name: 'Matbaacı Nedim', at: { road: 'galipdede', at: -2975, side: 1, off: 'walk' }, from: 1, to: 9 } }, car: NO_CAR,
    steps: [
      { kind: 'talk', npc: 'derya', text: 'Anıtın yanında Derya ile konuş', lines: [['Derya', 'Kapak karesi bu makarada. Nedim Usta akşama basacak, ama dükkânı Tünel’de.'], ['Sen', 'Koşarım.'], ['Derya', 'Koşma, tramvaya bin. Kapağa koyduğun şeye bir kez binmiş olursun.']] },
      { kind: 'tram', from: 'Taksim', to: 'Tünel', text: 'Kırmızı tramvayla Tünel’e git', hint: 'Durakta açık kapıda F ile bin, Tünel’de F ile in' },
      { kind: 'talk', npc: 'nedim', text: 'Galip Dede Caddesi’nde Nedim Usta’yı bul', lines: [['Matbaacı Nedim', 'Kapatıyordum tam. Makara bu mu?'], ['Sen', 'Tramvayla geldi, sallanmıştır biraz.'], ['Matbaacı Nedim', 'Bu şehirde ne sallanmıyor ki. Yarına hazır.']] },
    ],
  },
  {
    id: 'm14', no: '14', title: 'Levent’e Yetiş', reward: 4200, needs: ['m13'], start: { road: 'barbaros', at: -1400, side: 1, off: 'walk' }, hour: 8.7, weather: 0.5,
    brief: 'Kitabı basacak yayınevi kararını bu sabah Levent’te veriyor. Toplantıyı yönetecek Aslı Hanım ise Barbaros’ta yolda kaldı.', done: 'Sözleşme imzalandı. Selim’in kitabı bahara bütün raflarda.',
    actors: {
      derya: { model: 'ped_10', name: 'Derya', at: { road: 'barbaros', at: -1405, side: 1, off: 'walk' }, from: 0, to: 1 }, asli: { model: 'ped_11', name: 'Aslı Hanım', at: { road: 'barbaros', at: -1570, side: 1, off: 'walk' }, from: 0, to: 3 },
      asli2: { model: 'ped_11', name: 'Aslı Hanım', at: { road: 'buyukdere', at: -2350, side: 1, off: 'walk' }, from: 4, to: 99 },
    },
    car: { model: 'sedan', color: 0x232a33, at: { road: 'barbaros', at: -1440, side: 1, off: 'lane' }, from: 0 },
    steps: [
      { kind: 'talk', npc: 'derya', text: 'Barbaros Bulvarı’nda Derya ile konuş', lines: [['Derya', 'Yayınevi bu sabah karar veriyor. Kurulu Aslı Hanım topluyor, onun da arabası yukarıda yolda kalmış.'], ['Sen', 'Toplantı nerede?'], ['Derya', 'Levent’te, Yıldız Kulesi. O kapıdan zamanında girmezse kitap bir yıl bekler.'], ['Derya', 'Koyu renkli araba ileride. Hadi!']] },
      { kind: 'enter', text: 'Koyu renkli arabaya bin' },
      { kind: 'pickup', npc: 'asli', r: 9, text: 'Barbaros’ta bekleyen Aslı Hanım’ı al', lines: [['Aslı Hanım', 'Derya’nın arkadaşı mısın? Çok şükür. Bulvarı sonuna kadar çık, sonra Büyükdere.'], ['Sen', 'Kemerinizi bağlayın.']] },
      { kind: 'dropoff', npc: 'asli', at: { road: 'buyukdere', at: -2342, side: 1, off: 'lane' }, w: 5.4, l: 11, limit: 210, text: 'Aslı Hanım’ı Levent’teki Yıldız Kulesi’ne yetiştir', hint: 'Zincirlikuyu’da sağa, Büyükdere Caddesi’ne', lines: [['Aslı Hanım', 'Üç dakika var. Sen bu şehri ezbere biliyorsun.'], ['Aslı Hanım', 'Bir ricam daha var: sözleşmenin aslı Maslak’ta, hukuk bürosunda kalmış.'], ['Sen', 'Toplantı bitmeden burada olur.']] },
      { kind: 'reach', at: { road: 'buyukdere', at: -2590, side: 1, off: 'lane' }, r: 12, limit: 420, text: 'Maslak’taki Gündoğusu Plaza’ya sür', hint: 'Büyükdere Caddesi’nden dümdüz' },
      { kind: 'use', at: { road: 'buyukdere', at: -2600, side: 1, off: 'walk' }, prompt: 'Sözleşmeyi al', give: 'Sözleşme alındı', text: 'Plazanın önünden sözleşmeyi al', lines: [['Sen', 'Selim’in adı kapakta. Bunu görmeden inanmaz.']] },
      { kind: 'enter', text: 'Arabaya dön' },
      { kind: 'reach', at: { road: 'levent-viyaduk', at: -2200, side: -1, off: 'lane' }, r: 14, text: 'Cadde tıkandı: Levent Viyadüğü’nden geri dön', hint: 'Maslak kavşağından TEM bağlantısına çık' },
      { kind: 'park', at: { road: 'buyukdere', at: -2342, side: 1, off: 'lane' }, w: 5.4, l: 11, text: 'Yıldız Kulesi’nin önünde dur', hint: 'Köprü çıkışından Zincirlikuyu’ya in' },
      { kind: 'talk', npc: 'asli2', text: 'Sözleşmeyi Aslı Hanım’a ver', lines: [['Aslı Hanım', 'İmzalar hazır, bir tek bu eksikti. Kurul oy birliğiyle evet dedi.'], ['Sen', 'Selim’e ben söyleyebilir miyim?'], ['Aslı Hanım', 'Sen söyle. Bir de şunu ekle: ikinci kitap için karşı kıyıyı istiyoruz.']] },
    ],
  },
  {
    id: 'm15', no: '15', title: 'İkinci Köprü', reward: 4600, needs: ['m14'], start: { road: 'buyukdere', at: -2634, side: 1, off: 'walk' }, hour: 16.3, weather: 0,
    brief: 'İkinci kitabın ilk karesi karşı kıyıdan çekilecek: gün batımında köprü. Selim Maslak’ta, makinesi hazır.', done: 'Kare tamam: iki kule, bir güneş. İkinci kitabın adı da belli oldu: “Karşı”.',
    actors: { selim: { model: 'ped_02', name: 'Selim', at: { road: 'buyukdere', at: -2639, side: 1, off: 'walk' }, from: 0, to: 4 }, selim2: { model: 'ped_02', name: 'Selim', at: { p: [-1515.2, -2802.6], yaw: -1.2 }, from: 5, to: 99 } },
    car: { model: 'suv', color: 0x3a4a3c, at: { road: 'buyukdere', at: -2616, side: 1, off: 'lane' }, from: 0 },
    steps: [
      { kind: 'talk', npc: 'selim', text: 'Maslak’ta Selim ile konuş', lines: [['Selim', 'Yayınevi karşı kıyıyı istiyor ya… O kıyıya yıllardır hep bu taraftan bakmışım.'], ['Sen', 'Vapurla mı geçiyoruz?'], ['Selim', 'Vapur oraya uğramaz. Kuzey Köprüsü’nden geçeceğiz, güneş kulelerin arkasına inmeden.'], ['Selim', 'Yeşil araba benim. Tripoda dikkat!']] },
      { kind: 'enter', text: 'Selim’in yeşil arabasına bin' },
      { kind: 'pickup', npc: 'selim', r: 9, text: 'Selim’i al', lines: [['Selim', 'TEM’e çık, doğuya. Işık bizi beklemez.']] },
      { kind: 'reach', at: { road: 'kuzey-kopru', at: -1800, side: 1, off: 'lane' }, r: 16, limit: 150, text: 'Kuzey Köprüsü’nden Anadolu Yakası’na geç', hint: 'Yol haritada çizili: M ile bak' },
      { kind: 'dropoff', npc: 'selim', at: { road: 'goksu', at: -2796, side: -1, off: 'lane' }, w: 5.4, l: 11, limit: 270, text: 'Güneş batmadan Göksu Rıhtımı’na in', hint: 'Kavacık kavşağından yokuş aşağı, kalenin yanına', lines: [['Selim', 'Burası! Bak, köprü tam karşıda.'], ['Sen', 'Güneş de tam vaktinde.'], ['Selim', 'Ben tripodu kuruyorum, sen de gel.']] },
      { kind: 'use', at: { p: [-1513.4, -2807.2], yaw: -1.2 }, prompt: 'Deklanşöre bas', give: 'Fotoğraf çekildi', text: 'Bankların yanındaki tripoda yürü ve fotoğrafı çek', lines: [['Selim', 'Bu kareyi sen çek. Kitapta senin de bir sayfan olsun.'], ['Sen', 'Üç, iki, bir…']] },
      { kind: 'talk', npc: 'selim2', text: 'Selim ile konuş', lines: [['Selim', 'Dedemin fotoğraflarında bu köprü yok. Onun zamanında buradan karşıya yalnızca sandal geçermiş.'], ['Sen', 'Şimdi üç yol var.'], ['Selim', 'Yakında dördüncüsü: denizin altından. Elif anlattı, inanmadım.']] },
    ],
  },
  {
    id: 'm16', no: '16', title: 'Denizin Altında', reward: 5000, needs: ['m15'], start: { road: 'kennedy', at: -50, side: 1, off: 'walk' }, hour: 19.3, weather: 1,
    brief: 'Lodos bütün vapurları durdurdu. Elif, kitabın ilk kolisiyle Sultanahmet sahilinde kaldı; tanıtım gecesi Kadıköy’de başlamak üzere.', done: 'Kitaplar kuru, salon dolu. Denizin altından geçen ilk kitap bu olsa gerek.',
    actors: {
      elif: { model: 'npc_elif', name: 'Elif', at: { road: 'kennedy', at: -38, side: 1, off: 'walk' }, from: 0, to: 4 },
      hakan: { model: 'ped_05', name: 'Hakan', at: { road: 'rihtim', at: -404, side: 1, off: 'walk' }, from: 4, to: 99 },
    },
    car: { model: 'hatchback', color: 0x8a1f2b, at: { road: 'kennedy', at: -66, side: 1, off: 'lane' }, from: 0 },
    steps: [
      { kind: 'talk', npc: 'elif', text: 'Sahil yolunda Elif ile konuş', lines: [['Elif', 'İyi ki geldin! Lodos çıktı, bütün vapurlar iptal. Kitaplar burada, davetliler karşıda.'], ['Sen', 'Köprüden dolaşsak?'], ['Elif', 'Yetişemeyiz. Tünelden gideceğiz, denizin altından. Selim hâlâ inanmıyor.'], ['Elif', 'Bordo araba benim. Koliyi ıslatmadan taşıyalım.']] },
      { kind: 'enter', text: 'Elif’in bordo arabasına bin' },
      { kind: 'pickup', npc: 'elif', r: 9, text: 'Elif’i ve koliyi al', lines: [['Elif', 'Sahilden düz git, yol kendisi dönüp aşağı iniyor.']] },
      { kind: 'reach', at: { road: 'bogaz-tuneli', at: -2250, side: 1, off: 'lane' }, r: 14, limit: 200, text: 'Boğaz Tüneli’ne gir', hint: 'Cankurtaran’dan sonra Anadolu Yakası tabelalarını izle' },
      { kind: 'dropoff', npc: 'elif', at: { road: 'rihtim', at: -392, side: 1, off: 'lane' }, w: 5.4, l: 11, limit: 230, text: 'Tanıtım başlamadan Kadıköy rıhtımına yetiş', hint: 'Tünelden çıkınca sahil boyunca sola', lines: [['Elif', 'Tam vaktinde! Yirmi metre suyun altından geçtik, bir damla ıslanmadık.'], ['Sen', 'Koliyi ben taşırım.'], ['Elif', 'Hakan kapıda bekliyor, ona ver.']] },
      { kind: 'talk', npc: 'hakan', text: 'Koliyi Hakan’a ver', hint: 'F ile araçtan in', lines: [['Hakan', 'Bu havada nasıl geçtiniz? Vapur yok, köprü kilit.'], ['Sen', 'Alttan.'], ['Hakan', 'Alttan… Otuz yıldır bu kıyıda çay dağıtırım, bir bu eksikti. Gel, ilk kitabı sen aç.']] },
    ],
  },
];

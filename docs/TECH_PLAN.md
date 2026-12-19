# Luma Isles — Teknik Plan ve Yol Haritası

**Sürüm:** 1.0 · **Tarih:** 2026-12-17 · **Durum:** Onay bekliyor (açık sorular §10)
**Kaynak:** [GAME_DESIGN.md](GAME_DESIGN.md) oyun kararlarının tek kaynağıdır. Bu belge yalnızca *nasıl yapılacağını* anlatır; oyun kurallarını değiştirmez.

---

## 1. Karar özeti

| Konu | Karar |
|---|---|
| Motor | **Three.js + TypeScript + Vite** (Godot değil) |
| Web | Statik site; GitHub Pages'e otomatik yayın + itch.io için zip |
| Android | **Capacitor** ile aynı web kodundan APK/AAB |
| 3D içerik | Çoğu **kodla prosedürel** üretilir; kahraman modeller **Blender (bpy) → GLB** |
| Ses | WebAudio ile prosedürel sentez (örnek dosya yok) |
| Doğrulama | Simülasyon için Vitest; görsel için headless Chrome ekran görüntüleri |

Tek kod tabanı hem web hem Android'i besler. Android'e özel iş yalnızca reklam, satın alma ve paketleme katmanıdır (GDD §13, Aşama B ve sonrası).

## 2. Neden Three.js, neden Godot değil

GDD ilk yazıldığında oyun çalışma zamanı olarak Godot'u varsayıyordu. Hedef "web **ve** Android" olunca ve her şeyi benim yazıp doğrulamam gerektiğinden karar değişti. Bu çalışma ortamında test edilenler:

| Test | Sonuç |
|---|---|
| Headless Chrome + WebGL2 | **Çalışıyor** (SwiftShader). Three.js sahnesini render edip ekran görüntüsü alabilirim. |
| Blender (`bpy` 5.3.1, pip) | **Çalışıyor**; headless modelleme ve GLB çıktısı alındı. |
| Godot ikili dosyası / export şablonları | Bu ortamdan erişim denemesi 403 verdi; Godot'u burada çalıştırıp doğrulayamam. |

Gerekçeler:

1. **Doğrulanabilirlik.** Üretip çalıştıramadığım bir motorda "çalışıyor" diyemem. Three.js ile her aşamayı derleyip, test edip, görüntüsüne bakabilirim.
2. **Web birinci sınıf hedef.** Godot 4 web çıktısı tek başına onlarca MB'lık WASM taşır ve web'de yalnızca Compatibility render yolu kullanılır. Bu oyun için hedef toplam indirme yaklaşık 1–3 MB; telefonda tarayıcıda anında açılmalı.
3. **Oyunun yapısı web'e uygun.** Izgara tabanlı, sabit kameralı, düşük poligonlu bir bulmaca; ağır fizik, geniş açık dünya veya karmaşık animasyon yok. Üst düzey bir motorun editörüne ihtiyaç duyulmuyor.
4. **Voxel/low-poly sanat kodla doğal üretilir.** Ada, biyom, ağaç, kaya, buz, lav; birleştirilmiş geometri + vertex color ile çok az çizim çağrısıyla yapılır. Hazır asset kullanmama kararıyla örtüşür.
5. **Android yolu açık.** Capacitor, aynı kodu WebView içinde paketler; AdMob ve Google Play Billing için topluluk eklentileri vardır (Aşama B/C'de değerlendirilecek).

**Kabul edilen riskler**

- Editör yok. Arayüz (DOM/CSS), ses, girdi, sahne yönetimi kodla kurulur. Oyun küçük olduğu için yönetilebilir.
- Düşük seviye Android cihazlarda WebView performansı Godot native'den düşük olabilir. Önlem: performans bütçesi (§6), kalite kademeleri, erken gerçek cihaz testi (M6'dan önce web build'i telefonda denenir).
- Capacitor reklam/satın alma eklentileri üçüncü taraf bakımına bağlıdır. Önlem: `platform/` soyutlama katmanı; eklenti değişirse oyun kodu etkilenmez.

## 3. Mimari

```
src/
  core/        Saf TypeScript. DOM ve Three.js'e bağımlı DEĞİL.
               Izgara, parçalar, port eşleşme, enerji simülasyonu, bölüm doğrulama.
  data/
    levels/    Bölümler JSON olarak (ızgara, arazi, sabit parçalar, hotbar, hedefler, yıldız eşikleri)
    balance.ts Sayısal denge değerleri (GDD §5 uygulama notu)
  game/        DOM'suz oyun mantığı: Session (seç/yerleştir/döndür/sil/geceyi çalıştır),
               Progress (ilerleme + ayarlar, localStorage), computeFlow (enerji akış yönü, sadece görsel)
  render/      Three.js: sabit ortografik izometrik kamera, ada (örneklenmiş döşeme/dekor/adacıklar),
               su+gökyüzü shader'ı, parça modelleri (koddan), enerji darbeleri, tekne ve martı
  ui/          DOM/CSS: menü, hotbar, tahmin grafiği, etiketler, gece çubuğu, sonuç kartı; dokunma/fare girişi app.ts'te
  audio/       WebAudio prosedürel SFX (müzik M5'te)
  i18n/        Anahtar tabanlı metin tabloları, 8 dil (bkz. §10); metin hiçbir zaman görsele gömülmez
  platform/    web / android soyutlaması: depolama, analitik, reklam, satın alma (ilk sürümde boş uygulamalar)
tools/
  blender/     bpy betikleri → GLB
  shots/       Playwright ile ekran görüntüsü alma
tests/         Vitest (simülasyon) + görsel kontrol senaryoları
.github/workflows/  CI, Pages yayını, Android derleme
```

**Temel ilke:** `core/` hiçbir görsel şeye dokunmaz. Simülasyon sonucu (`NightResult`) bir veridir; render ve UI onu okur. Böylece GDD'nin "aynı yerleşim her zaman aynı sonuç" ölçütü birim testlerle kanıtlanır.

## 4. Enerji simülasyonu (uygulandı: `src/core`)

GDD §4–5 kuralları şu modelle uygulanır. Sayısal değerler veridir ve prototip testleriyle ayarlanır; GDD'deki mekanik tanımlar sabit kalır.

**Yapı**

- **Parça ve port:** her parça bir yöne bakar (0/90/180/270°). Portlar: jeneratör 1 çıkış; tüketici 1 giriş; batarya 1 port (hatta "dokunur"); dağıtıcı 1 giriş + 3 çıkış; düz kablo 2 karşıt port; köşe kablo 2 bitişik port; T kablo 3 port.
- **Bağlantı:** iki komşu parça yalnızca *birbirine bakan iki portu* varsa bağlanır (GDD §4.3). Aksi hâlde enerji geçmez.
- **Hat (bus):** birbirine bağlı kablolar ve onlara bağlı cihaz portları tek bir hat oluşturur; hat üzerindeki enerji ortaktır. Dağıtıcı, enerjiyi bir hattan diğerine taşıyan tek yönlü cihazdır. Batarya bir hatta T kabloyla bağlanır.
- **Enerji birimi tam sayıdır.** Kesirli paylaşım yok; kalan birimler sabit sırayla (satır, sütun; dağıtıcı çıkışları K-D-G-B) verilir. Böylece sonuç hem deterministik hem arayüzde okunaklı olur.

**Gece = N adım (tick).** Üretim ve ihtiyaç sabit bir sayı ya da adım adım bir dizi olabilir (örnek: rüzgâr dinince üretim 0'a düşer; gemi geçerken fener ihtiyacı artar). Batarya bu zaman farkını kapatır; adımlı model olmasaydı batarya anlamsız kalırdı. Bu, GDD'nin açıkça yazmadığı bir yorumdur ve onayına sunulmuştur (GDD §5, değişiklik kaydı 1.2).

**Her adımda**

1. Jeneratörler çıkışını kendi hattına verir.
2. Hatlar, "besleyen hat önce" sırasıyla işlenir. Bir hattaki talepler (tüketiciler ve dağıtıcı girişleri) enerjiyi **eşit paylaşır**; her talep, alabileceği kadarıyla sınırlıdır, taşan kısım diğerlerine geçer.
3. Dağıtıcı, aldığını bağlı çıkışlarına aynı kuralla (eşit pay + taşma) böler; her çıkışın payı, o hattın aşağıda emebileceği miktarla sınırlıdır.
4. Gelen enerji talepten azsa hattaki bataryalar (hız ve şarj sınırı içinde) **yalnızca tüketici ihtiyacını** karşılamak için deşarj olur. Fazlaysa fazla enerji bataryaları doldurur; kalan boşa gider.

**Hata nedenleri** (`FailureReason`): `DISCONNECTED` (hatta jeneratör ya da batarya yok), `BATTERY_EMPTY` (ulaşılabilir bataryalar boş ve üretim yetmiyor), `INSUFFICIENT_GENERATION` (üretim yetmiyor). Her hata hücreyi, adımı ve eksik miktarı taşır. Kablo kapasitesi (`CAPACITY_EXCEEDED`) ve anahtar (`SWITCH_STATE`) hataları, mekanikleri açıldığında (bölüm 26+, 31+) eklenir.

**Döngüler:** dağıtıcı çıkışı kendi girişine geri dönerse o çıkış devre dışı bırakılır ve raporlanır; simülasyon takılmaz.

**Bilinen sınırlar (bilerek kabul edildi, ihtiyaç doğarsa ele alınır)**

- İki dağıtıcı çıkışı aynı hatta dönerse o hattın kapasitesi iki kez sayılır; fazla enerji boşa gidebilir.
- Aynı hatta tüketici ve dağıtıcı varsa eşit paylaşım ikisi arasında da uygulanır (öncelik yok).
- Hat içi kablo kapasitesi henüz yok.

**Test durumu (M1):** 58 test. Her bölümün referans çözümü kazanır ve 3 yıldız alır; çözümdeki her parça gereklidir (çıkarılırsa kaybedilir); boş tahta kaybeder; yanlış döndürülmüş kablo iletmez; batarya şarj/deşarj değerleri adım adım doğrulanır; dağıtıcı paylaşımı doğrulanır; üretilenden fazla enerji çıkmaz; aynı bölüm 200 çalıştırmada aynı sonucu verir. Testlerin duyarlılığı, simülasyona kasıtlı hata eklenerek de denenmiştir.

## 5. Görsel üretim hattı ("hazır asset yok")

Üç katman; her katman bir öncekine yedek olur:

1. **Kodla prosedürel (varsayılan).** Ada platformları, basamaklı bloklar, üst zemin/alt toprak katmanı, biyom dekorları (palmiye, ağaç kümesi, buz kristali, lav çatlağı, harabe), kablolar ve temel parçalar kodla üretilir. Tek paylaşılan materyal, vertex color, düz gölgeleme, birleştirilmiş geometri. Gölge yerine vertex'e pişirilmiş basit AO.
2. **Blender → GLB (kahraman modeller).** Deniz feneri, gemiler, jeneratör, batarya, dağıtıcı, anahtar, şamandıra. `tools/blender/*.py` betikleriyle headless üretilir; kayıt (seed, palet) betikte olduğundan yeniden üretilebilir. Bütçe: model başına yaklaşık 1–2 bin üçgen, ortak renk paleti, doku yok ya da tek küçük atlas.
3. **Shader'lar.** Su (stilize dalga + köpük), enerji akışı (kablo üzerinde ilerleyen parıltı), deniz feneri ışık hüzmesi, gündüz/gece geçişi. Elle yazılmış GLSL.

Diğer içerik:

- **Arayüz ikonları:** elle yazılmış SVG; yazı tipi için gömülen, açık lisanslı tek bir Latin font (seçilen 8 dilin tüm aksanlı harflerini desteklemeli: ç ğ ı ş ñ ã é ü ß vb.). Yalnızca Latin alfabesi kullanıldığı için CJK/Arapça font paketi gerekmez; indirme boyutu küçük kalır.
- **Ses:** WebAudio ile yerleştirme, bağlantı, enerji akışı, batarya, fener açılışı, başarı sesleri sentezlenir; sakin arka plan müziği üretken (generative) olarak kurulur. İsteğe bağlı olarak sonradan CC0 örnek paketleri değerlendirilebilir; bu bir karar gerektirir (§10).
- **Renk sistemi:** `palette.ts` içinde biyom paletleri (tropikal, orman, buzul, volkanik, antik) ve gündüz/gece paletleri tek yerde tutulur.
- **Görsel doğrulama:** her aşamada 390×844 (dikey telefon), 844×390 (yatay) ve masaüstü boyutlarında ekran görüntüsü alıp incelerim; okunabilirlik ve ızgara netliği kontrol edilir.

## 6. Performans bütçesi (Android hedefi)

| Kalem | Hedef |
|---|---|
| Kare hızı | 60 fps orta segment, en az 30 fps alt segment |
| Çizim çağrısı | < 150 (döşemeler ve dekor örneklenmiş; kablo başına 4 küçük mesh) |
| Sahne üçgen sayısı | < 120 bin |
| Gerçek zamanlı gölge | Açık (tek ışık, 2048 harita); kare süresi 26 fps altında kalırsa otomatik kapanır, sonra çözünürlük düşer |
| `devicePixelRatio` | En çok 2 (alt kademede 1.5) |
| Toplam indirme | Hedef 1–3 MB (sıkıştırılmış) |
| Kalite kademeleri | Yüksek / Orta / Düşük; ilk açılışta kare süresine göre otomatik |

## 7. Platform ve dağıtım

**Web**

- `main`'e her push: test + derleme + GitHub Pages'e yayın. Telefonda tek bağlantıyla denenir.
- itch.io için zip çıktısı CI artefaktı olarak üretilir; yüklemeyi sen yaparsın (ya da sonradan butler ile otomatikleştiririz).
- Web sürümünde reklam yok. AdMob yalnızca Android içindir; web sürümü "reklamsız tam oyun" olarak kalır.

**Android**

- Capacitor projesi aynı repoda. GitHub Actions hazır Android SDK ile **debug APK** üretir; her aşama sonunda indirip telefonuna kurarsın.
- Mağaza için gerekenler (sende): Google Play geliştirici hesabı, imzalama anahtarı (keystore). Anahtarı GitHub Secrets'a ekletmeyi birlikte yaparız; ben anahtar üretme komutunu veririm, anahtar dosyasını sen saklarsın.
- Reklam/satın alma entegrasyonu GDD §13.15'e göre Aşama B/C'dir. İlk oynanabilir sürümde yoktur; `platform/` arayüzleri baştan hazırdır.

## 8. Yol haritası

Takvim tarihi yok; her aşama çıkış koşulu sağlanınca biter. Her aşama sonunda oynanabilir web bağlantısı ve (M6'dan sonra) APK verilir.

| Aşama | İçerik | Çıkış koşulu |
|---|---|---|
| **M0 İskelet** ✅ | Vite + TS + Three.js, Vitest, Playwright ekran görüntüsü, CI, Pages yayını, boş izometrik sahne | `main`'e push → web bağlantısında sahne açılır; testler yeşil |
| **M1 Çekirdek simülasyon** ✅ | `core/`: ızgara, parçalar, port eşleşme, gece simülasyonu, hata nedenleri, bölüm JSON yükleyici, ilk 10 bölüm verisi | §4 kabul testlerinin tümü yeşil; tüm 10 bölümün en az bir çözümü testle kanıtlı |
| **M2 Ada ve görünüm** ✅ | Prosedürel voxel ada, su/gökyüzü shader'ı, gündüz/gece paleti, kod ile üretilmiş parça modelleri | Ekran görüntüsünde ada, ızgara ve parçalar net okunuyor; bütçe içinde |
| **M3 Etkileşim** ✅ | Dokunarak seç/yerleştir/döndür/kaldır, hotbar, parça sayımı, HUD, geceyi başlat | Telefonda tarayıcıda tam kurulum yapılabiliyor (uçtan uca testle kanıtlı: `npm run e2e`) |
| **M4 Enerji ve sonuç** ✅ | Enerji akışı animasyonu, batarya göstergesi, deniz feneri ışığı, başarı/hata ekranı ve yeniden deneme | Gündüz → gece → sonuç döngüsü kesintisiz; 10 bölüm arayüzden çözülüyor |
| **M5 Kahraman modeller ve cila** | Blender ile fener, gemi, jeneratör, batarya vb.; ses; ilk öğretici akışı; ilerleme kaydı; metinler dondurulunca 8 dile çeviri | Dikey dilim (GDD §11) tamamlanma ölçütlerinin hepsi sağlanıyor |
| **M6 Android** | Capacitor, debug APK, gerçek cihaz performans testi, dokunma ayarı | Telefonda APK akıcı; kalite kademeleri çalışıyor |
| **Sonrası** | GDD §13.15: Aşama A doğrulama → B ödüllü reklam → C mağaza → D tutundurma → E genişleme | GDD'deki çıkış koşulları |

İlk bölümler biyom başına değil, öğretim sırasına göre yapılır (GDD §8). İlk dikey dilimde tek biyom (Tropikal) yeterlidir; diğer biyomlar M5 sonrası eklenir.

## 9. Çalışma kuralları

- Tüm değişiklikler doğrudan `main`'e gider; ayrı dal açılmaz.
- Küçük, anlamlı commit'ler. Bir aşama bitmeden bir sonrakine geçilmez.
- Simülasyon değişikliği testsiz birleşmez. Görsel değişiklikte ekran görüntüsü kontrol edilmeden "tamam" denmez.
- GDD'de olmayan özellik eklenmez; GDD ile çelişen bir ihtiyaç çıkarsa önce sana sorulur.
- GDD'de planlanıp prototipte doğrulanmamış şeyler "yapıldı" diye sunulmaz.

## 10. Kararlar ve geçici varsayılanlar

### Kesinleşen kararlar (2026-12-17)

| Konu | Karar |
|---|---|
| Ekran yönü | **Dikey** (telefon, tek el). Yatay ve masaüstü, ızgarayı ortalayarak uyarlanır; ayrı yatay arayüz tasarlanmaz. |
| Arayüz dilleri | Yalnızca **Latin alfabeli** diller: Türkçe, İngilizce, İspanyolca + 5 yaygın dil: Portekizce (Brezilya), Fransızca, Almanca, İtalyanca, Endonezce. Toplam 8. |

Dil çalışma kuralları:

- Geliştirme sırasında yalnızca Türkçe ve İngilizce yazılır; metinler dondurulduktan sonra (M5) diğer 6 dil eklenir. Böylece her metin değişikliğinde 8 dili yeniden çevirmek gerekmez.
- Arayüz, uzun dillere (özellikle Almanca) göre tasarlanır: sabit genişlikli etiket yok, hotbar ve butonlar taşmaz. Ekran görüntüsü testleri en uzun dille de alınır.
- Çoğul ve sayı biçimleri `Intl` ile yönetilir; cümleler parçalardan birleştirilmez.
- Dil, cihaz diline göre otomatik seçilir; ayarlardan değiştirilebilir.
- Çevirileri ben üretirim; mağazaya çıkmadan önce ana diller (en azından İngilizce ve İspanyolca) anadili konuşan biri tarafından gözden geçirilmelidir.
- Mağaza sayfası metinleri (ad, açıklama) de aynı dillerde hazırlanır.

### Geçici varsayılanlar (itiraz edilmedikçe geçerli)

| Konu | Varsayılan |
|---|---|
| Paket kimliği | `com.valse0.lumaisles` (mağazaya çıkmadan önce kesinleşir; sonradan değişmez) |
| Müzik/ses | Tamamen prosedürel sentez. CC0 örnek paketi kullanmak istersek ayrıca karar verilir. |
| Yayın sırası | Önce web (Pages + itch.io), sonra Android |

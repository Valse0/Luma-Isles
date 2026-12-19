# Luma Isles — Game Design Document

**Document status:** Baseline design  
**Version:** 1.2 (bkz. §15 Değişiklik kaydı)  
**Project phase:** Pre-production  
**Document language:** Turkish

---

## 1. Ürün tanımı

Luma Isles, oyuncunun küçük adalar üzerinde enerji üretim, depolama ve dağıtım ağları kurduğu, dokunmatik kontroller için tasarlanmış bir bulmaca oyunudur.

Oyuncu; enerji kaynaklarını, bataryaları, kabloları, dağıtıcıları ve anahtarları kullanarak adadaki gerekli cihazlara yeterli enerjiyi ulaştırır. Sistem gündüz hazırlanır, gece çalıştırılarak test edilir. Deniz fenerleri ve diğer zorunlu cihazlar doğru şekilde çalıştığında gemiler güvenle yollarına devam eder ve bölüm tamamlanır.

### Tasarım hedefi

Oyuncuya yalnızca kablo çizdiren bir oyun sunmak değil; enerji üretimi, depolama, kapasite ve tüketim ilişkilerini anlaşılır bulmacalara dönüştürmek.

## 2. Tür ve sunum

| Alan | Karar |
|---|---|
| Tür | Puzzle / light strategy |
| Platform | Android ve Web (tek kod tabanı) |
| Görsel stil | Renkli voxel / low-poly |
| Kamera | Sabit, yükseltilmiş izometrik üstten görünüm |
| Kontrol | Dokunma, seçme, yerleştirme ve döndürme |
| Bölüm yapısı | Ayrı ayrı tasarlanmış adalar |
| Oynanış odağı | Enerji ağı kurma ve test etme |

### Değiştirilmeyecek temel kısıtlar

- Oynanabilir karakter bulunmaz.
- Oyuncu adaya inmez, yürümez veya karakter yönetmez.
- Kamera sabit kalır; temel oynanış için kamerayı döndürmek gerekmez.
- Oyuncu doğrudan ada üzerindeki karelere ve arayüz öğelerine dokunur.
- Oyun hayatta kalma, kaynak toplama veya açık dünya simülasyonu değildir.

## 3. Temel oyun döngüsü

1. **Gündüz:** Oyuncu adayı ve bölüm hedeflerini inceler.
2. **Planlama:** Kullanılabilir parçaları ve enerji ihtiyaçlarını değerlendirir.
3. **Kurulum:** Parçaları hotbar'dan seçer, ızgaraya yerleştirir ve döndürür.
4. **Kontrol:** Bağlantıları ve kaynak kapasitesini gözden geçirir.
5. **Geceyi başlatma:** Oyuncu test aşamasını başlatır.
6. **Enerji simülasyonu:** Kaynaklar üretir; enerji kablolar ve dağıtım bileşenleri üzerinden ilerler; bataryalar gerektiğinde devreye girer.
7. **Sonuç:** Zorunlu cihazların tamamı gereksinimlerini karşılıyorsa gemiler güvenle geçer ve bölüm tamamlanır. Aksi durumda sistemin neden başarısız olduğu gösterilir ve oyuncu yeniden deneyebilir.

Gündüz ve gece, bölümün iki temel aşamasıdır. Gece aşaması oyuncunun kurduğu sistemin doğrulama/test aşamasıdır.

## 4. Enerji ağı

Enerji ağı, oyunun temel bulmaca sistemidir. Her bileşen açıkça tanımlanmış giriş, çıkış ve kapasite kurallarına sahip olmalıdır.

### 4.1 Enerji kaynağı (Generator)

- Elektrik üretir.
- Her kaynak tanımlı bir üretim kapasitesine sahiptir.
- Üretilen enerji bağlı ağa aktarılır.
- Birden fazla kaynak, ilerleyen bölümlerde birlikte kullanılabilir.

### 4.2 Enerji deposu (Battery)

- Üretim fazlasını depolar.
- Depolama kapasitesi sınırlıdır.
- Kaynakların anlık üretimi talebi karşılamadığında, yeterli şarjı varsa enerji sağlayabilir.
- Bataryanın şarj ve deşarj davranışı bölüm kurallarıyla tutarlı ve oyuncuya görünür olmalıdır.

### 4.3 Kablolar (Cables)

- Enerjiyi bileşenler arasında taşır.
- İlk kablo ailesi düz ve köşe parçalarından oluşur; T bağlantısı sonraki aşamada açılır.
- Kablo parçaları 90 derece döndürülebilir.
- Bağlantı yalnızca birbirine dönük uyumlu bağlantı noktaları arasında kurulmuş sayılır.
- Kopuk veya uyumsuz bağlantı enerji iletmez.
- Kablo taşıma kapasitesi, ilgili bölümde bir bulmaca kuralı olarak kullanıldığında açıkça gösterilir.

### 4.4 Dağıtıcı (Distributor)

- Bir girişten gelen enerjiyi birden fazla çıkışa yönlendirir.
- Çıkış bağlantıları ve kapasite sınırları görsel olarak anlaşılır olmalıdır.
- Dağıtım davranışı deterministik olmalıdır; aynı kurulum her testte aynı sonucu vermelidir.
- Oyuncu, dağıtımın nasıl çalıştığını arayüzden takip edebilmelidir.

### 4.5 Anahtar (Switch)

- Bağlı bir hattı açar veya kapatır.
- Yalnızca ilgili bölümde gerekli olduğunda kullanılır.
- Zamanlama veya hat kontrolü bulmacalarında yeni bir karar alanı oluşturur.

### 4.6 Tüketiciler (Devices)

Örnek tüketiciler:
- Deniz feneri
- Liman ışıkları
- Deniz şamandıraları
- İleride eklenecek ada mekanizmaları

Her tüketicinin tanımlı bir enerji ihtiyacı bulunur. Bölüm hedefi olarak işaretlenmiş cihazlar, test sonunda ihtiyaçlarını karşılamalıdır.

## 5. Enerji simülasyonu için kurallar

Enerji sistemi basit, deterministik ve test edilebilir olmalıdır.

- Kaynak üretimi, batarya kapasitesi, kablo kapasitesi ve cihaz talebi sayısal değerlerle tanımlanır.
- Bağlantı grafiğinde fiziksel olarak bağlı olmayan bileşenler birbirine enerji aktaramaz.
- Bir cihazın çalışması için hem geçerli bir enerji yolu hem de yeterli enerji gerekir.
- Batarya yalnızca depolayabildiği enerji kadar destek sağlayabilir.
- Birden fazla tüketici olduğunda toplam talep, mevcut üretim ve kullanılabilir depolama ile karşılaştırılır.
- Dağıtıcıların enerji paylaşım kuralı sabit ve öngörülebilir olmalıdır; rastgele sonuç üretilmemelidir.
- Bölüm başarısı, önceden tanımlanmış hedef cihazların tamamının gereksinimlerini karşılamasına bağlıdır.
- Başarısızlık durumunda oyun mümkün olduğunda kopuk bağlantı, yetersiz üretim, boş batarya veya kapasite aşımı gibi anlaşılır bir neden sunar.

**Gece adımları (uygulama yorumu, onay bekliyor):** Gece birkaç adıma (tick) bölünür. Üretim ve tüketim her adım için ayrı tanımlanabilir; örneğin bir kaynağın üretimi gece boyunca düşebilir ya da fener ihtiyacı gemi geçerken artabilir. Batarya bu zaman farkını kapatır. Enerji tam sayı birimlerle hesaplanır.

**Uygulama notu:** Sayısal dengeleme değerleri (üretim, tüketim, depolama ve taşıma kapasiteleri) her bölüm için veri olarak tanımlanmalıdır. Bu değerler prototip testleriyle ayarlanacaktır; tasarım belgesindeki mekanik tanımları sabit tutup sayısal dengeyi test sonuçlarına göre değiştirmek mümkündür.

## 6. Izgara ve yerleştirme

- Her ada, görünür veya gerektiğinde görünmez bir kare ızgarasına oturur.
- Izgara boyutu bölüm bazında tanımlanır.
- Oyuncu hotbar'dan bir bileşen seçer ve uygun bir kareye dokunarak yerleştirir.
- Yerleştirilen parçalar 90 derece döndürülebilir.
- Parçalar yalnızca geçerli hücrelere yerleştirilebilir.
- Bağlantı noktaları komşu hücrelerde doğru yönde eşleşmelidir.
- Gündüz aşamasında parçalar kaldırılabilir veya yeniden konumlandırılabilir.
- Kullanılabilir parça sayısı bölüm tarafından sınırlandırılabilir.

### Hotbar

- Standart bölümlerde 5 yuva kullanılır.
- Daha gelişmiş bölümlerde ihtiyaç duyulursa 8 yuvaya çıkılır.
- Her yuvada bileşen türü ve kalan adet gösterilir.
- Seçili bileşen görsel olarak vurgulanır.
- Yerleştirme yapıldığında ilgili adet azalır.
- Kullanıcı arayüzü küçük ekranlarda rahat dokunulabilecek boyutta olmalıdır.

## 7. Gece testi, başarı ve başarısızlık

Gece başlatıldığında yerleştirme sona erer ve enerji ağı test edilir.

### Başarı koşulları

- Bölümde zorunlu olarak tanımlanan tüm tüketiciler çalışır.
- Enerji sistemi, bölümün kapasite ve bağlantı koşullarını karşılar.
- Gemi geçişi güvenli biçimde tamamlanır.

### Başarısızlık koşulları

- Bir veya daha fazla zorunlu tüketici enerji alamaz.
- Enerji miktarı veya kapasitesi gerekli seviyenin altında kalır.
- Bölümde tanımlanmış kritik bağlantı veya anahtar koşulu karşılanmaz.

### Sonuç ekranı

Başarı durumunda:
- Gemilerin güvenli geçişi gösterilir.
- Bölüm tamamlanır.
- Sonraki ada açılır.
- Bölüm puanı/yıldız sonucu gösterilir.

Başarısızlık durumunda:
- Hatanın nedeni mümkün olduğunca açık biçimde gösterilir.
- Oyuncu bölümü yeniden başlatabilir.
- Başarısızlık, oyuncunun tüm ilerlemesini silmez.

## 8. Bölüm ilerleme planı

Mekanikler kademeli öğretilir. Yeni bir bileşen tanıtıldığında önce tek başına anlaşılacağı basit bir bölümde kullanılır; daha sonra önceki mekaniklerle birleştirilir.

| Bölüm aralığı | Planlanan odak |
|---|---|
| 1–5 | Enerji kaynağı, temel kablolar ve tek tüketici |
| 6–10 | Köşe/T bağlantıları ve döndürme |
| 11–15 | Enerji depoları |
| 16–20 | Birden fazla tüketici |
| 21–25 | Dağıtıcılar |
| 26–30 | Üretim, depolama ve taşıma kapasitesi |
| 31–35 | Anahtarlar ve kontrollü enerji akışı |
| 36–40 | Birden fazla enerji kaynağı |
| 41–50 | Önceki mekanikleri birleştiren çok aşamalı bulmacalar |

Bu tablo bir içerik yol haritasıdır; ilk geliştirme hedefi değildir. Bölüm sayısı ve zorluk, prototip testleri sonrasında ayarlanabilir.

## 9. Puanlama ve tekrar oynanabilirlik

- Bölüm tamamlandığında yıldız derecelendirmesi verilir.
- Daha verimli çözüm, daha az parça kullanımı veya bölümün belirlediği ek hedefler daha yüksek derece sağlayabilir.
- Puanlama, oyuncuya zorunlu tek çözüm dayatmamalıdır; bölüm birden fazla geçerli çözümü destekleyebilir.
- Tamamlanan bölümler tekrar oynanabilir.
- Yeni adalar ve kozmetik seçenekler ilerlemeyle açılabilir.

## 10. Görsel ve işitsel yön

### 10.1 Genel sanat yönetimi

Luma Isles'ın görsel dili, paylaşılan izometrik ada bulmacası referanslarındaki gibi stilize, geometrik, renkli ve okunaklı olacaktır. Hedef fotogerçekçilik veya Unreal Engine seviyesinde görsel karmaşıklık değildir. Hedef; mobil cihazlarda akıcı çalışan, kendine özgü kimliği olan, sade fakat özenli bir 3D sunumdur.

### 10.2 Ada geometrisi ve biçimi

- Adalar gerçek dünyadaki organik kıyı şekillerini taklit etmek zorunda değildir.
- Ana arazi biçimi kare ve dikdörtgen platformlardan, basamaklı bloklardan ve farklı yüksekliklerdeki geometrik parçalardan oluşur.
- Ada kenarlarında üst zemin ile alt toprak/taş katmanı görsel olarak ayırt edilebilir.
- Ada silüetleri, platform sınırları ve oynanabilir ızgara kolay okunmalıdır.
- Biyomlar yalnızca zemin rengini değiştirmemeli; bitki örtüsü, dekorasyon, arazi katmanları ve atmosfer bakımından da farklılaşmalıdır.
- Geometrik biçim dili oyun alanını ve enerji parçalarının yerleşimini belirsizleştirmemelidir.

### 10.3 Biyom yönü

Aşağıdaki biyomlar görsel yön ve içerik hedefidir; nihai renk değerleri, bitki türleri ve dekorasyon ayrıntıları üretim sırasında Claude tarafından tasarlanabilir.

| Biyom | Ana renk yönü | Görsel karakter |
|---|---|---|
| Tropikal | Sarı, altın ve canlı yeşil | Sıcak zemin, tropikal bitkiler ve aydınlık atmosfer |
| Orman | Yeşil tonları | Yoğun ağaç kümeleri, çalılar ve daha kapalı bitki örtüsü |
| Buzul | Buz mavisi, beyaz | Kar ve buz platformları, soğuk atmosfer |
| Volkanik | Turuncu, kırmızı ve koyu taş | Lav vurguları, koyu arazi katmanları |
| Antik | Kum, bej ve taş tonları | Harabeler ve eski yapı dekorasyonları |

### 10.4 Üretim yaklaşımı ve teknik sınırlar

- Hazır asset paketleri, hazır model koleksiyonları veya hazır çevre setleri temel üretim yöntemi olarak kullanılmayacaktır.
- Ada geometrileri, çevre objeleri ve gerekli modeller procedural yöntemlerle veya Blender Python API kullanılarak özgün biçimde üretilebilir.
- Blender, modelleme ve sahne üretimi için kullanılabilir; Three.js (TypeScript) oyunun çalışma zamanı ve etkileşim/simülasyon motorudur. Teknik gerekçe ve mimari için bkz. [TECH_PLAN.md](TECH_PLAN.md).
- Su, enerji akışı, ışık, atmosfer ve benzeri efektler gerektiğinde özel shader ve animasyonlarla üretilecektir.
- Üretilen modeller Three.js'e uygun, mümkün olduğunca hafif format (GLB) ve geometriyle aktarılmalıdır.
- Mobil performans için poligon sayısı, materyal sayısı, gölge maliyeti, shader karmaşıklığı ve bellek kullanımı kontrol altında tutulmalıdır.
- Görsel efektler oynanabilir alanı, enerji bağlantılarını veya dokunulabilir nesneleri gizlememelidir.

### 10.5 Işık, renk ve atmosfer

- Gündüz sahneleri aydınlık, sıcak ve renkli; gece sahneleri daha koyu, sakin ve atmosferik olmalıdır.
- Deniz, ada ve gökyüzü arasında belirgin renk ayrımı bulunmalıdır.
- Enerji hatları, batarya durumu ve aktif cihazlar kolay fark edilen görsel geri bildirim sağlamalıdır.
- Deniz fenerinin ışığı ve geminin güvenli geçişi bölüm başarısının ana görsel ödülüdür.
- Su hareketi, yumuşak ışık, gölge ve parıltı gibi efektler görsel kaliteyi desteklemeli; mobil cihazlarda gereksiz maliyet oluşturmamalıdır.

### 10.6 Görsel kararların kapsamı

Bu bölüm, sanat yönetiminin sabit yönünü ve sınırlarını tanımlar; her modelin, bitkinin, dekorasyonun, animasyonun, shader parametresinin veya arayüz ayrıntısının nihai tasarımı değildir. Bu ayrıntıları Claude, referans görselleri ve yukarıdaki kısıtları esas alarak geliştirme sırasında önerebilir ve tutarlı bir sistem hâline getirebilir. Yeni kararlar oyunun okunabilirliğini, temel oynanışını ve Android performansını korumalıdır.

### Ses

- Sakin arka plan müziği.
- Parça yerleştirme ve bağlantı kurma sesleri.
- Enerji akışı, batarya dolumu ve cihaz aktivasyonu sesleri.
- Deniz fenerinin açılması ve gemilerin güvenli geçişi için belirgin başarı geri bildirimi.

## 11. İlk oynanabilir sürüm (vertical slice)

İlk hedef, tüm içerik sistemlerini geliştirmek değil; temel oyun döngüsünün eğlenceli ve güvenilir olduğunu kanıtlamaktır.

### Kapsam

- Tek ada sahnesi.
- Sabit izometrik kamera.
- Kare ızgara ve dokunmatik yerleştirme.
- Enerji kaynağı.
- Enerji deposu.
- Düz ve köşe kabloları.
- Dağıtıcı.
- Tek deniz feneri tüketicisi.
- Hotbar ve parça sayımı.
- Gündüzden geceye geçiş.
- Deterministik enerji simülasyonu.
- Enerji akışı görselleştirmesi.
- Gemi geçişi.
- Başarı, hata açıklaması ve yeniden deneme.
- İlk 10 test bölümü.

### Vertical slice tamamlanma ölçütleri

- Oyuncu herhangi bir karakter yönetmeden tüm bulmacayı dokunarak çözebilir.
- Geçerli bağlantıların enerji ilettiği, geçersiz bağlantıların iletmediği doğrulanır.
- Batarya şarj ve deşarj davranışı tekrarlanabilir şekilde çalışır.
- Enerji yetersizliği doğru biçimde tespit edilir.
- Aynı bölüm ve aynı yerleşim her testte aynı sonucu üretir.
- Oyuncu başarısızlığın temel nedenini anlayabilir.
- Gündüz kurulumundan gece testine ve bölüm sonucuna kadar tam döngü kesintisiz oynanabilir.

## 12. Kapsam dışı ve erteleme kararları

İlk oynanabilir sürümde aşağıdakiler yapılmayacaktır:

- Oynanabilir karakter ve karakter hareketi
- Açık dünya veya serbest ada keşfi
- Hayatta kalma, açlık, sağlık veya düşman sistemleri
- Karmaşık kaynak toplama ve üretim zincirleri
- Kalıcı üs kurma
- Çok oyunculu mod
- Gelişmiş ekonomi veya yükseltme ağacı
- İlk prototip için zorunlu olmayan reklam ve mağaza sistemleri

Bu özellikler temel oyun döngüsü doğrulanmadan eklenmemelidir.

## 13. Monetizasyon kuralları

Luma Isles, **ücretsiz indirilebilir (free-to-play), isteğe bağlı reklamlar ve kozmetik satın alımlar üzerine kurulu hibrit bir model** kullanacaktır. Monetizasyon, bulmaca tasarımını veya oyuncunun temel ilerlemesini zorlaştırmamalıdır.

### 13.1 Temel ilkeler
- Oyunun ana bulmaca içeriği ücretsiz oynanabilir olmalıdır.
- Hiçbir bölüm, reklam izlemeye veya gerçek para harcamaya zorlayacak şekilde tasarlanmamalıdır.
- Satın alımlar enerji üretimi, kablo kapasitesi, batarya gücü veya bölüm çözümünü kolaylaştıran avantajlar sağlamamalıdır.
- Reklamlar aktif bulmaca çözme sırasında gösterilmemelidir.
- Ödüllü reklamlar tamamen isteğe bağlı olmalı; reklam izlemeyen oyuncu da ana ilerlemeyi kullanabilmelidir.
- Monetizasyon arayüzü açık, anlaşılır ve yanıltıcı olmayan biçimde sunulmalıdır.

### 13.2 Ödüllü reklamlar (Rewarded Ads)
Ödüllü reklamlar, reklam gelirinin ana biçimi olacaktır. Oyuncu reklam izlemeyi kendisi seçer ve reklam tamamlandığında önceden belirtilen ödülü alır.

Kabul edilen kullanım alanları:
- İsteğe bağlı ipucu veya bağlantı hatasını belirli ölçüde vurgulama.
- Kozmetik para birimi kazanma.
- Bölüm tamamlandıktan sonra ek kozmetik ödül kazanma.

Kurallar:
- Reklam izlemek zorunlu değildir.
- Ödül, reklam başlamadan önce açıkça belirtilir.
- Reklam, bölümün tek çözüm yolunu açan bir anahtar hâline getirilmez.
- Ödüller bulmaca dengesini bozacak kalıcı güç avantajları sağlamaz.

### 13.3 Geçiş reklamları (Interstitial Ads)
Geçiş reklamları yalnızca doğal oyun aralarında kullanılabilir.
- İlk 3 bölümde geçiş reklamı gösterilmez.
- Sonrasında başlangıç hedefi, yaklaşık her 3–4 başarılı bölüm tamamlamasında en fazla bir reklam göstermektir.
- Aktif oynanış, enerji simülasyonu veya başarısızlık ekranı sırasında reklam gösterilmez.
- Reklam sıklığı oyuncu deneyimi ve kullanım verilerine göre azaltılabilir.
- Reklam sıklığı, oyuncuyu ödeme yapmaya zorlamak amacıyla artırılmaz.

### 13.4 Reklamları kaldırma satın alımı
Tek seferlik **Reklamları Kaldır** satın alımı sunulabilir.
- Satın alım, zorunlu geçiş reklamlarını kaldırır.
- İsteğe bağlı ödüllü reklamlar kullanılmaya devam edebilir; oyuncu bunları izlemek zorunda değildir.
- Satın alımın kapsamı mağaza ekranında açıkça belirtilir.
- Fiyat, yayınlanacak mağazanın yerel fiyatlandırmasına göre belirlenir.

### 13.5 Kozmetik mağazası
Kozmetik ürünler yalnızca görsel değişiklik sağlar; oyun mekaniğine veya bölüm çözme gücüne etki etmez.

Planlanan kategoriler:
- Deniz feneri görünümleri.
- Ada biyomları ve çevre temaları.
- Gemi görünümleri.
- Enerji akışı ve ışık efektleri.
- Kablo görünümleri.

Kozmetik içerikler doğrudan satın alınabilir veya oyun içi kozmetik para birimiyle açılabilir. Ücretsiz ilerlemeyle kazanılabilecek kozmetik seçenekler de bulunmalıdır.

### 13.6 Ücretli içerik paketleri
Oyuncu kitlesi ve temel oyunun başarısı doğrulandıktan sonra ek bölüm/biyom paketleri değerlendirilebilir.

Örnek paket temaları:
- Tropik Adalar
- Buz Adaları
- Volkanik Adalar
- Antik Adalar

Bu paketler yeni bulmacalar, ada görünümleri ve atmosferik içerikler sunabilir. Ana oyunun temel ilerlemesi ücretli paket satın alınmasına bağlanmamalıdır.

### 13.7 Ertelenen monetizasyon özellikleri
İlk oynanabilir sürümde reklam, ödeme veya mağaza entegrasyonu geliştirme önceliği değildir. Önce temel oyun döngüsü doğrulanacaktır.

İlk sürüm sonrasına bırakılanlar:
- Ödüllü ve geçiş reklamlarının entegrasyonu.
- Reklamları kaldır satın alımı.
- Kozmetik mağazası ve oyun içi kozmetik para birimi.
- Ücretli bölüm/biyom paketleri.
- Başlangıç veya promosyon paketleri.

Abonelik modeli ilk sürüm için planlanmamaktadır.

### 13.8 Monetizasyon başarı ölçütleri
Yayın sonrasında aşağıdaki metrikler takip edilerek monetizasyonun oyuncu deneyimine etkisi değerlendirilir:
- Günlük aktif kullanıcı (DAU).
- D1, D7 ve D30 oyuncu geri dönüş oranları.
- Kullanıcı başına günlük gelir (ARPDAU).
- Ödüllü reklam teklifini kabul etme oranı.
- Reklamları kaldır satın alım dönüşüm oranı.
- Kozmetik satın alım dönüşüm oranı.

Gelir optimizasyonu, oyuncu memnuniyeti ve uzun vadeli elde tutma oranının önüne geçmemelidir.

### 13.9 Oyuncu segmentasyonu ve teklif stratejisi

Monetizasyon herkese aynı yoğunlukta uygulanmamalıdır. Oyuncu segmentleri yalnızca oyun içi davranış ve satın alım geçmişi gibi gerekli ürün verileriyle belirlenir.

| Segment | Uygulanacak yaklaşım |
|---|---|
| Yeni oyuncu | Öğretici ve ilk oturumlarda satış baskısı yok; reklam gösterimi ertelenir. |
| Düzenli ücretsiz oyuncu | İsteğe bağlı ödüllü reklamlar ve erişilebilir kozmetik hedefleri. |
| Reklamı sık kullanan oyuncu | Günlük ödül sınırları korunur; reklam sıklığı otomatik olarak artırılmaz. |
| Satın alım yapan oyuncu | Satın alım sonrası zorunlu geçiş reklamları kapatılır; isteğe bağlı reklamlar açık kalabilir. |
| Uzun süre dönmeyen oyuncu | Geri dönüşte yeni ada veya ücretsiz kozmetik ödül duyurusu; baskıcı bildirim yok. |

Oyuncular ilk açılışta yüksek harcama potansiyeline göre etiketlenmemelidir. Segmentler zaman içinde gerçek davranışla oluşmalıdır.

### 13.10 Oyun içi ekonomi ve teklif tasarımı

- İlk sürümde ekonomi basit tutulur: ücretsiz oynanışla kazanılan kozmetik para birimi ve doğrudan satın alınabilen kozmetik ürünler.
- Ödüllü reklamla kazanılan miktar günlük olarak sınırlandırılır.
- Reklam ödülü, aynı değerdeki ücretli paketi gereksiz kılacak kadar yüksek belirlenmez.
- Kozmetik ürünlerin doğrudan satın alma seçeneği korunur; oyuncu yalnızca rastgele ödül almak için ödeme yapmaya yönlendirilmez.
- İlk satın alım teklifi, oyuncu oyunun değerini gördükten sonra ve tek seferlik, açık içerikli bir paket olarak sunulabilir.
- Başlangıç paketi; örneğin bir özel deniz feneri görünümü, gemi görünümü ve makul miktarda kozmetik para birimi içerebilir.
- Sahte indirim, yapay geri sayım, yanıltıcı kıtlık veya satın alma için baskı kullanılmaz.
- Rastgele ücretli ganimet kutuları ve ödeme ile rastgele ödül kazanma sistemi planlanmamaktadır.

### 13.11 Reklam yerleşimi ve frekans kontrolü

- İlk oturumlarda oyuncuya oyunu öğrenmesi için reklamsız alan tanınır.
- Ödüllü reklam teklifleri yalnızca ilgili ödülün anlamlı olduğu ekranlarda görünür.
- Ödüllü reklam için ödül, süre ve kullanım sınırı önceden açıklanır.
- Geçiş reklamları yalnızca bölüm sonucu gibi doğal duraklarda gösterilir.
- Aynı oturumda art arda geçiş reklamı gösterilmez; oturum ve zaman bazlı frekans sınırı uygulanır.
- Satın alım yapan kullanıcıya zorunlu geçiş reklamı gösterilmez.
- Reklam yüklenmezse oyuncunun ilerlemesi veya ödül hakkı cezalandırılmaz.
- Reklam kapatma, ses ve oyun kontrolleriyle karışmayacak şekilde yerleştirilir.

### 13.12 Canlı operasyon (LiveOps) ve içerik takvimi

Canlı operasyon özellikleri, oyunun temel içerik üretim kapasitesi kanıtlandıktan sonra devreye alınır.

Önerilen aşamalar:
1. **Günün Adası:** Her gün değişen, kısa ve bağımsız bir bulmaca.
2. **Haftalık Enerji Görevi:** Birkaç bölümden oluşan, kozmetik ödüllü görev dizisi.
3. **Sezonluk ada teması:** Sınırlı süreli görsel tema, gemi ve deniz feneri kozmetikleri.
4. **Yeni biyom paketleri:** Tropik, buz, volkanik veya antik ada temalı ücretli içerikler.

Etkinlikler kaçırıldığında oyuncunun temel ilerlemesi zarar görmemelidir. İlk aşamada günlük giriş serisi, enerji bekleme sistemi veya kaçırılan gün için ceza uygulanmaz. Düzenli içerik üretimi sürdürülemiyorsa sezon/battle pass sistemi başlatılmaz.

### 13.13 Fiyatlandırma ve bölgesel uyarlama

- Fiyatlar tek bir ABD doları değerinin tüm ülkelere doğrudan çevrilmesiyle belirlenmez.
- Yayınlanan mağazanın desteklediği yerel fiyat katmanları kullanılır.
- Peru ve diğer Latin Amerika pazarları dâhil olmak üzere ülke bazında dönüşüm ve gelir verileri ayrı incelenir.
- İlk fiyatlar test başlangıç noktasıdır; kesin fiyatlar mağaza komisyonları, vergi, satın alma dönüşümü ve oyuncu geri bildirimleri görüldükten sonra belirlenir.
- Fiyat testlerinde aynı anda yalnızca bir değişken değiştirilir.

### 13.14 Ölçümleme ve A/B test planı

İlk ölçümleme altyapısı, temel oyun ve reklam entegrasyonu geliştirilirken planlanır. Gereksiz kişisel veri toplanmaz.

Takip edilecek olaylar:
- Öğreticinin tamamlanması ve ilk bölümün bitirilmesi.
- Bölüm başlangıcı, başarı ve başarısızlık.
- Ödüllü reklam teklifinin gösterilmesi, kabul edilmesi ve tamamlanması.
- Geçiş reklamının gösterilmesi.
- Mağaza görüntüleme ve satın alma sonuçları.
- Reklam kaldırma satın alımı.
- Günlük/haftalık etkinliğe katılım.

Test edilecek değişkenler:
- Ödüllü reklamın yeri ve sunum metni.
- Ödülün miktarı ve günlük sınırı.
- Geçiş reklamı aralığı.
- Kozmetik paket içeriği ve yerel fiyat katmanı.
- İlk satın alım teklifinin gösterim zamanı.

Her testte tek bir ana değişken değiştirilir. Sonuç yalnızca reklam geliriyle değerlendirilmez; D1/D7/D30 tutma, bölüm tamamlama, oturum süresi, ARPDAU, satın alma dönüşümü ve oyuncu şikâyetleri birlikte incelenir. Geliri artırırken oyuncu tutmayı anlamlı biçimde düşüren değişiklik kabul edilmez.

### 13.15 Uygulama aşamaları

| Aşama | Uygulanacak işler | Çıkış koşulu |
|---|---|---|
| A — Oynanış doğrulama | Reklam ve ödeme olmadan temel oyun döngüsünü test etme | İlk bölümlerin anlaşılır ve tekrar oynanabilir olması |
| B — İlk monetizasyon | Ödüllü reklam, sınırlı geçiş reklamı, temel analitik | Reklamların oyunu bölmediğinin ve olayların doğru ölçüldüğünün doğrulanması |
| C — Mağaza | Reklamları kaldır, birkaç kozmetik ürün ve isteğe bağlı başlangıç paketi | Satın alımların doğru teslim edilmesi ve geri yüklenebilmesi |
| D — Tutundurma | Günün Adası ve haftalık görev | Düzenli içerik üretiminin sürdürülebilmesi |
| E — Genişleme | Sezonluk temalar ve ücretli biyom/bölüm paketleri | Oyuncu talebi ve içerik üretim kapasitesinin doğrulanması |

Bu aşamalar takvim tarihiyle değil, önceki aşamanın çıkış koşulları sağlandığında başlatılır.

## 14. Tasarım değişikliği ilkesi

Bu belge, oyunun mevcut tasarım temelidir.

- Önce çalışan ve küçük bir çözüm tercih edilir.
- Yeni mekanikler temel oyun döngüsünü güçlendirmelidir.
- Bir özellik eklenmeden önce ilk sürüm kapsamına gerçekten gerekli olup olmadığı değerlendirilir.
- Sayısal denge testlerle değiştirilebilir; temel oyun kimliği ve karakter/kamera kısıtları açık karar olmadan değiştirilmez.
- GDD'de planlanan ancak henüz prototipte doğrulanmayan özellikler, uygulanmış özellik gibi sunulmaz.

## 15. Değişiklik kaydı

| Sürüm | Tarih | Değişiklik |
|---|---|---|
| 1.2.1 | 2026-12-19 | Kural değişikliği yok. Görsel yön netleşti: pastel gökyüzü-deniz, köpük halkalı ada, parlayan kanal kablolar, yüzen adacıklar, tekne ve martı; yatay telefonda kontroller sağ sütuna geçer. İlk 10 ada arayüzden oynanıp doğrulandı. |
| 1.2 | 2026-12-17 | §5: gece adımlara bölünür, üretim/tüketim adım bazlı tanımlanabilir (batarya bu sayede anlamlı olur); enerji tam sayı birimlerle hesaplanır. Uygulama yorumu; sahibi bu mesaji yazarak onayladi imza: Ali. |
| 1.1 | 2026-12-17 | Platform "Android" yerine "Android ve Web (tek kod tabanı)" oldu. Çalışma zamanı motoru Godot yerine Three.js (TypeScript) olarak değiştirildi; model aktarım formatı GLB. Oyun kuralları, kamera ve karakter kısıtları değişmedi. |
| 1.0 | — | İlk tasarım tabanı. |

---

**Kısa tanım:** Luma Isles, oyuncunun gündüz enerji ağları kurduğu, gece bu ağları test ederek adaların deniz fenerlerini çalıştırdığı, dokunmatik kontrollere uygun voxel tarzı bir bulmaca oyunudur.

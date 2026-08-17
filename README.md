# Road Nodes

Road Nodes, tarayıcıda çalışan görsel bir yönlü graf editörüdür. Bir harita veya plan görseli üzerine node ve eğrisel edge'ler yerleştirmeyi, A* algoritmasıyla rota denemeyi ve hazırlanan grafı JSON ya da GeoJSON olarak dışa aktarmayı sağlar.

## Özellikler

- Node ve tek/çift yönlü edge oluşturma
- Edge'lere sürüklenebilir eğri kontrol noktaları ekleme
- Node ve edge özelliklerini görsel arayüzden düzenleme
- Maliyet tabanlı A* rota önizlemesi
- Bağlantısız node, eksik uç ve yinelenen ID kontrolü
- Arka plan görseli yükleme, yakınlaştırma ve tuvali kaydırma
- Geri alma ve yineleme desteği
- `graph.json` ve GeoJSON dışa aktarımı
- IndexedDB ile tarayıcı içinde otomatik kayıt

## Teknolojiler

- React 18
- TypeScript
- Vite
- SVG
- IndexedDB

## Kurulum

Bilgisayarınızda güncel bir Node.js ve npm kurulumu bulunmalıdır.

```bash
git clone <repo-url>
cd road-nodes
npm install
npm run dev
```

Ardından terminalde gösterilen yerel adresi tarayıcıda açın.

## Üretim

```bash
npm run build
npm run preview
```

Derlenen dosyalar `dist/` klasörüne yazılır.

## Kullanım

1. İsterseniz sol araç çubuğundan bir arka plan görseli yükleyin.
2. Node aracını seçip tuvale tıklayarak noktaları oluşturun.
3. Edge aracında başlangıç ve bitiş node'larına sırayla tıklayın. Tuvalin altındaki düğme yeni edge'in tek veya çift yönlü olacağını belirler.
4. Bir edge'e çift tıklayarak eğri kontrol noktası ekleyin. Noktayı sürükleyerek eğriyi düzenleyin; noktaya çift tıklayarak silin.
5. Sağ panelden node/edge türü, maliyet, mesafe, hız ve aktiflik alanlarını düzenleyin.
6. A* panelinden başlangıç ve hedef seçerek rotayı tuvalde önizleyin.
7. `Kaydet` ile düzenlenebilir proje dosyasını, `GeoJSON` ile birlikte çalışabilir çıktıyı indirin.

Değişiklikler tarayıcının IndexedDB alanına otomatik kaydedilir ve sonraki açılışta geri yüklenir. Tarayıcı verileri silinebileceği için önemli projeleri ayrıca `Kaydet` düğmesiyle dosya olarak yedeklemeniz önerilir.

## Klavye kısayolları

| Tuş | İşlem |
| --- | --- |
| `V` | Seç ve taşı |
| `N` | Node ekle |
| `E` | Edge çiz |
| `H` | Tuvali sürükle |
| `Delete` / `Backspace` | Seçili öğeyi sil |
| `Ctrl/Cmd + Z` | Geri al |
| `Ctrl/Cmd + Shift + Z` veya `Ctrl/Cmd + Y` | Yinele |

## Ana veri modeli

`graph.json`, node semantiğini ve uygulamaya özel edge alanlarını kayıpsız tutar. Edge içindeki `points` yalnızca ara kontrol noktalarıdır; başlangıç ve bitiş koordinatları bağlı node'lardan gelir. GeoJSON dışa aktarımında bunlar tam bir `LineString` olarak birleştirilir.

```json
{
  "version": 1,
  "name": "Örnek graf",
  "canvas": { "width": 1600, "height": 900 },
  "nodes": [
    { "id": "n1", "position": [423, 810], "type": "junction" }
  ],
  "edges": [
    {
      "id": "e1",
      "from": "n1",
      "to": "n2",
      "directed": true,
      "points": [[450, 830]],
      "type": "road",
      "distance": 12.5,
      "cost": 12.5,
      "speed": 50,
      "active": true
    }
  ]
}
```

> [!NOTE]
> Tuval koordinatları piksel tabanlıdır. GeoJSON çıktısındaki koordinatlar gerçek enlem/boylam değerlerine otomatik olarak dönüştürülmez.

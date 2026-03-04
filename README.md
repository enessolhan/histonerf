# HistoNeRF - 3D Histology Reconstruction

Histoloji kesitlerinden 3D rekonstrüksiyon yapan web uygulaması.

## Gereksinimler

- **Node.js** v18+ → [https://nodejs.org](https://nodejs.org)
- **Python** 3.10+ → [https://python.org](https://python.org)

## Kurulum

### 1. Node.js bağımlılıklarını kur
```bash
npm install
```

### 2. Python bağımlılıklarını kur
```bash
pip install numpy scipy scikit-image tifffile pyvista imagecodecs
```

### 3. .env dosyasını oluştur
```bash
cp .env.example .env
```
`.env` dosyasına Gemini API anahtarınızı ekleyin (opsiyonel).

## Çalıştırma

**Tek komut ile hem frontend hem backend başlar:**
```bash
npm start
```

Bu komut şunları başlatır:
- **Frontend** (Vite) → http://localhost:3000
- **API Server** (Express) → http://localhost:3001

Tarayıcıda **http://localhost:3000** adresini açın.

## Kullanım

1. **Project Name** alanına proje adı girin
2. **Browse Dataset** ile TIFF/PNG kesit dosyalarınızı seçin (en az 1 dosya)
3. **Start Reconstruction** butonuna basın
4. İşlem tamamlanınca:
   - **Open 3D Viewer** → Tarayıcıda 3D mesh görüntüle
   - **Open PyVista Viewer** → Python masaüstü 3D viewer
   - **Export Results** → OBJ dosyası indir

## Sorun Giderme

### ECONNREFUSED hatası
Bu hata API sunucusunun çalışmadığı anlamına gelir.
- `npm start` komutunu kullanın (hem frontend hem backend başlar)
- Sadece `npm run dev` yeterli **değildir**, `npm run server` da gereklidir

### Process exited with code 1
Python bağımlılıkları eksik olabilir:
```bash
pip install numpy scipy scikit-image tifffile pyvista imagecodecs
```

### Port zaten kullanımda
```bash
npx kill-port 3000 3001
npm start
```

# Dunia Portofolio

Portofolio 3D interaktif bergaya kartun: karakter berjalan di taman, masuk ke bangunan, dan membuka isi portofolio lewat panel. Dibangun dengan **Vite + Three.js** (tanpa framework UI).

Isi di versi ini bersumber dari CV Hafiz Irsyad. Untuk dipakai orang lain, ganti semua data di `src/i18n/id.js` dan foto di `src/assets/foto.jpg`.

## Menjalankan

```bash
npm install
npm run dev       # buka alamat yang muncul (biasanya http://localhost:5173)
npm run build     # hasil ada di folder dist/
npm run preview   # coba hasil build
```

Butuh Node.js 18 atau lebih baru.

## Mengganti isi (paling penting)

Semua teks ada di satu file: **`src/i18n/id.js`**.

| Bagian | Kunci di `id.js` |
| --- | --- |
| Nama, inisial, tagline, lokasi | `profile` |
| Sambutan di halaman depan | `welcome` |
| Tentang saya | `about` |
| Pengalaman kerja | `work.items` |
| Pendidikan | `education.items` |
| Penelitian & publikasi (tab dan daftar karya) | `research.tabs` |
| Teknologi | `skills.groups` |
| Kontak | `contact.items` |
| Nama tiap zona, teks tur | `zones` |

Jumlah item bebas. Panel menyesuaikan sendiri. Teks "Pojok Perpustakaan · 4 Peran" dan "Galeri Riset · 33 Karya" ada di `zones.*.sub`, ubah manual jika jumlahnya berubah.

Jangan lupa ubah juga tulisan di `index.html` (blok `<noscript>`, `<title>`, dan meta description) agar sesuai dengan data Anda.

## Menambah bahasa (misalnya Inggris)

1. Salin `src/i18n/id.js` menjadi `src/i18n/en.js`, lalu terjemahkan nilainya (kunci jangan diubah).
2. Di `src/i18n/index.js`: `import en from './en.js';` lalu ubah menjadi `const bahasa = { id, en };`.
3. Ubah `DEFAULT_LANG` menjadi `'en'`, atau buat tombol pengganti bahasa yang memanggil `setLang('en')` lalu memuat ulang halaman.

## Struktur

```
index.html          kerangka halaman + elemen UI
src/
  main.js           loop utama, kamera, tabrakan, peta, tur, panel, pengaturan, kualitas adaptif
  world.js          dunia 3D: bangunan, pohon, kolam, awan, penanda zona (ZONE_DEFS di bagian atas)
  player.js         karakter kartun + animasi jalan
  controls.js       keyboard, mouse, scroll, joystick sentuh
  audio.js          musik ambient buatan WebAudio (tanpa file audio)
  ui.js             isi panel per zona
  style.css         tampilan UI
  i18n/             semua teks (id.js, index.js)
```

## Kustomisasi umum

- **Posisi zona**: ubah `ZONE_DEFS` di `src/world.js`. `ix, iz` adalah titik berdiri, `lx, lz` pusat bangunan. Jika menggeser bangunan, geser juga collider-nya (`colliders.push(...)`) dan penanda di peta (`buildMap` di `main.js`).
- **Warna dunia**: objek `COL` di bagian atas `src/world.js`.
- **Warna UI**: variabel CSS di `:root` pada `src/style.css`.
- **Karakter**: `src/player.js` (warna kulit, baju, celana di bagian atas fungsi).
- **Musik sendiri**: ganti isi `src/audio.js` dengan `<audio>` biasa yang memutar file di folder `public/` (browser hanya mengizinkan suara setelah klik pertama, dan tombol Mulai sudah menanganinya).
- **Model 3D sendiri (GLB)**: muat dengan `GLTFLoader` dari `three/addons/loaders/GLTFLoader.js` dan taruh di `world.js`. Kompres model agar ringan.

## Performa

- Bagian statis dunia digabung menjadi sedikit mesh (sekitar 100 draw call).
- Preset kualitas: Otomatis, Tinggi, Sedang, Rendah, Seluler. Mode otomatis menurunkan resolusi render bila frame terlalu berat.
- Di perangkat tanpa GPU (render software), FPS bisa sangat rendah. Pilih preset Rendah.
- Jika WebGL tidak tersedia, halaman menampilkan versi teks portofolio.

## Deploy

**Vercel**: impor repositori GitHub, framework terdeteksi sebagai Vite (build `npm run build`, output `dist`).
**Netlify**: build `npm run build`, publish directory `dist`.

## Kontrol

W A S D bergerak, Shift lari, Spasi lompat, geser mouse untuk memutar kamera, scroll atau + / - untuk zoom, E untuk berinteraksi, M untuk peta, B untuk musik, Esc untuk menutup panel. Di HP tersedia joystick dan tombol sentuh.

import id from './id.js';

// Daftar bahasa. Untuk menambah bahasa Inggris nanti:
//   1. buat src/i18n/en.js (salin dari id.js lalu terjemahkan)
//   2. import di sini dan tambahkan ke objek `bahasa`
//   3. ubah DEFAULT_LANG atau buat tombol pengganti bahasa
const bahasa = { id };

export const DEFAULT_LANG = 'id';

let aktif = bahasa[DEFAULT_LANG];

export function setLang(kode) {
  if (bahasa[kode]) aktif = bahasa[kode];
}

export function getText() {
  return aktif;
}

export const availableLangs = () => Object.keys(bahasa);

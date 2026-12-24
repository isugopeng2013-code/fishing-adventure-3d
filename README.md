# 🎣 Fishing Adventure 3D – Dunia Memancing

Permainan pengembaraan memancing 3D interaktif dalam **Bahasa Melayu Malaysia** untuk kanak-kanak berumur 7–9 tahun, dibina menggunakan **Three.js + JavaScript + Vite** dengan sokongan **PWA (Progressive Web App)**.

## ✨ Ciri Utama

- **5 Dunia Memancing 3D:**
  1. **Tasik Kampung** *(Permulaan)* – jeti kayu, rumah kampung bertiang, pulau kelapa & bunga teratai.
  2. **Sungai Tropika** – arus sungai deras, rumpun buluh & batu berlumut.
  3. **Tasik Air Terjun** – air terjun beranimasi, kabus air & tebing berbatu.
  4. **Hutan Bakau** – akar bakau melengkung & kelip-kelip bercahaya.
  5. **Lautan Biru** – bot memancing beroleng, pulau rumah api & terumbu karang.
- **30 Spesies Ikan 3D** merentas 5 kategori (*Mudah, Sederhana, Mencabar, Eksotik, Legenda fantasi*) lengkap dengan animasi berenang, pratonton 3D berputar, rekod berat/panjang dan fakta pendidikan Bahasa Melayu.
- **Sistem Pertarungan & Ketegangan Sebenar:**
  - *0–45%* Selamat (Hijau)
  - *46–70%* Berwaspada (Kuning)
  - *71–89%* Bahaya (Oren)
  - *90–100%* Risiko tali putus (Merah berdenyut + gegaran kamera)
- **Haptic Feedback & Audio Prosedural:** Web Vibration API dengan corak getaran berbeza mengikut kekuatan ikan (beserta denyutan visual bagi peranti tanpa getaran) dan muzik/kesan bunyi Web Audio API.
- **Kedai Peralatan & Kemajuan:** 4 Joran (*Basic, Pro, Master, Legend*), 4 Umpan (*Cacing, Roti, Tiruan, Khas*), 12 Pencapaian, serta simpanan automatik `localStorage`.
- **Sokongan PWA:** Boleh dipasang pada telefon Android, tablet dan komputer.

## 🎮 Kawalan

- **Telefon / Tablet:** Leret skrin ke bawah untuk membaling, tekan **SENTAK!** apabila ikan menggigit, tahan **TARIK** untuk menggulung, guna **⬅ / ➡** ikut arah ikan & **LEPAS** untuk kurangkan ketegangan.
- **Komputer:** Seret tetikus / tahan `Space` untuk membaling, klik tahan untuk **TARIK**, kekunci `A` / `D` (atau anak panah) ikut arah ikan, dan `Space` untuk **LEPAS**.

## 🚀 Cara Jalankan Secara Tempatan

```bash
npm install
npm run dev
```

Untuk binaan produksi:

```bash
npm run build
npm run preview
```

## 🌐 Deploy ke GitHub Pages

Repositori ini dilengkapi aliran kerja GitHub Actions di `.github/workflows/deploy.yml`.

1. Pergi ke **Settings → Pages** dalam repositori GitHub ini.
2. Di bahagian **Build and deployment → Source**, pilih **GitHub Actions**.
3. Setiap kali kod di-push ke branch `main`, laman akan dibina dan diterbitkan secara automatik ke:
   `https://isugopeng2013-code.github.io/fishing-adventure-3d/`

> **Tip Ujian Getaran (Haptic):** Buka pautan HTTPS GitHub Pages menggunakan **Chrome pada telefon Android** untuk merasai getaran sebenar `navigator.vibrate`.

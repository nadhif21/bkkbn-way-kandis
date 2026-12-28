# BKKBN Way Kandis — Warm Botanical Civic (`DESIGN.md`)

> Sistem desain modern berbasis kehangatan botani dan ketertiban administratif untuk Sistem Informasi BKKBN Kelurahan Way Kandis, Kota Bandar Lampung.

## Overview

Sistem desain ini dirancang untuk **Sistem Informasi BKKBN Kelurahan Way Kandis, Kota Bandar Lampung**—sebuah aplikasi web pendataan keluarga, pasangan usia subur (PUS), serta pemantauan kesertaan KB bulanan yang digunakan oleh kader **TPK (Tim Pendamping Keluarga)**, **SUB PPKBD**, dan administrator kelurahan.

Pendekatan visual memadukan **Warm Botanical Sage** (hijau botani yang menenangkan dan tepercaya) dengan aksen **Terracotta** yang hangat dan manusiawi, dalam gaya **Corporate / Modern Civic**. Tujuannya adalah menggantikan tampilan formulir dan tabel administratif yang kaku menjadi ruang kerja yang rapi, mudah dipindai, ramah mata untuk entri data berulang, serta menjaga kejelasan hierarki informasi sensitif (seperti NIK, nomor KK, dan status KB bulanan).

## Colors

Palet warna berakar pada warna hijau sage botani (`#2D5A4C` / `#134235`) sebagai identitas utama layanan keluarga berencana, dipadukan dengan aksen terakota (`#97472E`) untuk sorotan aksi penting dan status, serta permukaan netral hangat bernuansa hijau lembut (`#F4FBF5` dan `#FFFFFF`) agar kader nyaman bekerja dalam durasi lama.

- **Primary:** Warna utama untuk tombol aksi primer ("Mendata", "Simpan Data KB"), tautan aktif, dan penanda navigasi terpilih.
- **Secondary:** Aksen terakota hangat untuk penekanan sekunder, indikator divisi aktif, atau lencana status khusus.
- **Tertiary:** Biru laut tenang untuk informasi pelaporan, ekspor PDF/Excel, dan tautan dokumentasi/privasi.
- **Surface Hierarchy:** Menggunakan lapisan permukaan bertingkat (`surface` → `surface-container-low` → `surface-container-lowest`) untuk memisahkan kanvas halaman dari kartu data, header tabel, dan modal input tanpa bergantung pada bayangan berat.
- **Semantic Status:** `success` untuk status aktif ber-KB, `warning` untuk pengingat atau data belum lengkap, dan `error` untuk validasi wajib atau status tidak ber-KB yang perlu tindak lanjut.

```yaml
colors:
  light:
    primary: "#134235"
    on-primary: "#FFFFFF"
    primary-container: "#2D5A4C"
    on-primary-container: "#A0CFBE"
    secondary: "#97472E"
    on-secondary: "#FFFFFF"
    secondary-container: "#FE997A"
    on-secondary-container: "#772F18"
    tertiary: "#003F5A"
    on-tertiary: "#FFFFFF"
    tertiary-container: "#205774"
    on-tertiary-container: "#9ACCED"
    error: "#BA1A1A"
    on-error: "#FFFFFF"
    error-container: "#FFDAD5"
    on-error-container: "#930009"
    background: "#F4FBF5"
    on-background: "#161D19"
    surface: "#F4FBF5"
    surface-dim: "#D5DCD5"
    surface-bright: "#F4FBF5"
    surface-container-lowest: "#FFFFFF"
    surface-container-low: "#EFF5EF"
    surface-container: "#E9F0E9"
    surface-container-high: "#E3EAE3"
    surface-container-highest: "#DDE4DE"
    on-surface: "#161D19"
    surface-variant: "#DCE4DF"
    on-surface-variant: "#404945"
    outline: "#717975"
    outline-variant: "#C0C8C3"
    inverse-surface: "#2B322E"
    inverse-on-surface: "#ECF2EC"
    inverse-primary: "#A1D1BF"
    shadow: "#000000"
    scrim: "#000000"
    warning: "#9B4500"
    on-warning: "#FFFFFF"
    warning-container: "#FFDBCA"
    on-warning-container: "#331200"
    success: "#006C48"
    on-success: "#FFFFFF"
    success-container: "#8CF7C2"
    on-success-container: "#002113"
  dark:
    primary: "#A1D1BF"
    on-primary: "#04382B"
    primary-container: "#2D5A4C"
    on-primary-container: "#A0CFBE"
    secondary: "#FFB59F"
    on-secondary: "#5B1A05"
    secondary-container: "#793019"
    on-secondary-container: "#FF9B7D"
    tertiary: "#9BCDEE"
    on-tertiary: "#00344B"
    tertiary-container: "#205774"
    on-tertiary-container: "#9ACCED"
    error: "#FFB4AB"
    on-error: "#690004"
    error-container: "#930009"
    on-error-container: "#FFDAD5"
    background: "#0E1511"
    on-background: "#DDE4DE"
    surface: "#0E1511"
    surface-dim: "#0E1511"
    surface-bright: "#343B36"
    surface-container-lowest: "#09100C"
    surface-container-low: "#161D19"
    surface-container: "#1A211D"
    surface-container-high: "#252B27"
    surface-container-highest: "#303632"
    on-surface: "#DDE4DE"
    surface-variant: "#404945"
    on-surface-variant: "#C0C8C3"
    outline: "#8A938E"
    outline-variant: "#404945"
    inverse-surface: "#DDE4DE"
    inverse-on-surface: "#2B322E"
    inverse-primary: "#3A6758"
    shadow: "#000000"
    scrim: "#000000"
    warning: "#FFB68E"
    on-warning: "#532200"
    warning-container: "#763300"
    on-warning-container: "#FFDBCA"
    success: "#70DBA8"
    on-success: "#003824"
    success-container: "#005235"
    on-success-container: "#8CF7C2"
```

## Typography

Sistem tipografi menggunakan kombinasi tiga keluarga huruf dari Google Fonts untuk menyeimbangkan karakter resmi yang ramah dengan keterbacaan tabel data berdensitas tinggi:

- **Chivo (`headline`):** Huruf grotesque yang tegas dan bersih untuk judul halaman, nama sistem, dan angka ringkasan.
- **Outfit (`body`):** Huruf geometris modern yang ramah dan memiliki keterbacaan tinggi untuk label formulir, deskripsi, navigasi, dan isi tabel.
- **Source Code Pro (`mono`):** Huruf monospasi untuk NIK, Nomor KK, tanggal lahir, kode metode KB (`IP`, `OW`, `I`, `S`), serta seluruh angka tabel (`tabular-nums`).

Ikonografi menggunakan **Material Symbols Outlined** secara konsisten dengan ketebalan garis seragam.

```yaml
typography:
  display-lg:
    fontFamily: "Chivo"
    fontSize: 40px
    fontWeight: 700
    lineHeight: 48px
    letterSpacing: -0.5px
  display-lg-mobile:
    fontFamily: "Chivo"
    fontSize: 28px
    fontWeight: 700
    lineHeight: 36px
    letterSpacing: -0.25px
  headline-lg:
    fontFamily: "Chivo"
    fontSize: 32px
    fontWeight: 700
    lineHeight: 40px
    letterSpacing: -0.25px
  headline-lg-mobile:
    fontFamily: "Chivo"
    fontSize: 24px
    fontWeight: 700
    lineHeight: 32px
    letterSpacing: -0.2px
  headline-md:
    fontFamily: "Chivo"
    fontSize: 24px
    fontWeight: 600
    lineHeight: 32px
    letterSpacing: -0.15px
  title-lg:
    fontFamily: "Chivo"
    fontSize: 20px
    fontWeight: 600
    lineHeight: 28px
    letterSpacing: 0px
  title-md:
    fontFamily: "Outfit"
    fontSize: 16px
    fontWeight: 600
    lineHeight: 24px
    letterSpacing: 0px
  body-lg:
    fontFamily: "Outfit"
    fontSize: 16px
    fontWeight: 400
    lineHeight: 24px
    letterSpacing: 0px
  body-md:
    fontFamily: "Outfit"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 20px
    letterSpacing: 0px
  body-sm:
    fontFamily: "Outfit"
    fontSize: 12px
    fontWeight: 400
    lineHeight: 16px
    letterSpacing: 0.1px
  label-lg:
    fontFamily: "Outfit"
    fontSize: 14px
    fontWeight: 600
    lineHeight: 20px
    letterSpacing: 0.1px
  label-md:
    fontFamily: "Outfit"
    fontSize: 12px
    fontWeight: 600
    lineHeight: 16px
    letterSpacing: 0.25px
  label-sm:
    fontFamily: "Outfit"
    fontSize: 12px
    fontWeight: 600
    lineHeight: 14px
    letterSpacing: 0.4px
  mono-md:
    fontFamily: "Source Code Pro"
    fontSize: 13px
    fontWeight: 500
    lineHeight: 18px
    letterSpacing: 0px
  mono-sm:
    fontFamily: "Source Code Pro"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
    letterSpacing: 0px
```

## Layout & Spacing

Tata letak menggunakan **Fixed-Max-Width Grid (maksimal `1280px`)** untuk desktop dengan margin halaman `24px`–`32px` dan sistem jarak berbasis kelipatan **4px / 8px**:

- **App Shell:** Header horizontal tunggal di bagian atas (`Beranda`, `Laporan`, `Profil`, `Informasi`, `Program`, `Privasi`) dengan identitas `BKKBN Way Kandis` di kiri, serta footer ringkas di bawah yang memuat tautan pemberitahuan privasi dan akses `Masuk administrator`.
- **Beranda (Hub):** Menggunakan grid 12 kolom yang seimbang—panel sambutan & pemilih divisi di sisi kiri/atas, berdampingan dengan kartu aksi utama (*Pendataan Kelompok Sasaran*) dan kartu akses *Laporan* di sisi kanan/bawah.
- **Halaman Tabel Data:** Header halaman ringkas dengan tautan `← Kembali ke beranda`, bilah filter persisten (pencarian + dropdown `Nama Kader` + ringkasan jumlah data), serta tabel dengan kolom identitas tetap (*sticky*) di sisi kiri agar data tidak terpotong saat digulir horizontal pada matriks 12 bulan.

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 16px
  gutter-lg: 24px
  gutter-xl: 32px
  section: 40px
  page-margin: 32px
```

## Elevation & Depth

Hierarki visual mengandalkan **Tonal Layers** dan **Low-Contrast Outlines** (`outline-variant` `1px`) ketimbang bayangan tebal:

- Permukaan dasar halaman menggunakan `surface` (`#F4FBF5`).
- Kartu konten, tabel data, dan panel formulir menggunakan `surface-container-lowest` (`#FFFFFF`) dengan garis tepi tipis `outline-variant`.
- Header tabel dan baris zebra/hover menggunakan `surface-container-low` (`#EFF5EF`) agar pemindaian baris keluarga tetap akurat.
- Hanya modal/dialog (`Input Data KB/Bulan`) dan popover yang menggunakan bayangan halus bernuansa gelap (`shadow` dengan opasitas rendah) di atas lapisan `scrim` semi-transparan, tanpa efek `backdrop-blur` berlebihan.

## Shapes

Bahasa bentuk mengadopsi gaya **Soft Civic**—sudut membulat yang ramah namun tetap tegas untuk aplikasi administratif:

- **Kartu & Tabel:** `12px` (`md`) untuk kartu utama dan kontainer tabel.
- **Modal & Dialog:** `16px` (`lg`) untuk jendela modal input data.
- **Tombol, Input, & Dropdown:** `8px` (`DEFAULT`) agar selaras di seluruh formulir dan bilah filter.
- **Lencana Kode KB & Chip Status:** `6px` (`sm`) untuk kode matriks bulanan (`IP`, `OW`, `I`, `S`) dan `9999px` (`full`) hanya untuk avatar kader atau pill status ringkas.

```yaml
rounded:
  sm: 6px
  DEFAULT: 8px
  md: 12px
  lg: 16px
  xl: 24px
  full: 9999px
```

## Motion & Micro-interaction

Gerakan bersifat cepat, fungsional, dan tidak mengganggu alur entri data kader:

- Perubahan status tombol, hover baris tabel, dan fokus input berlangsung dalam `120ms`.
- Pembukaan modal `Input Data KB/Bulan` menggunakan transisi masuk yang melambat halus (`220ms`), sementara penutupan berlangsung lebih cepat (`150ms`).
- Tidak ada animasi dekoratif berulang; properti yang dianimasikan dibatasi pada `opacity`, `transform`, dan warna. Menghormati `prefers-reduced-motion`.

```yaml
motion:
  state-change:
    duration: 120ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 220ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  surface-exit:
    duration: 150ms
    delay: 0ms
    timingFunction: cubic-bezier(0.3, 0, 1, 1)
```

## Voice & Content Strategy

- **Nada Suara:** Jelas, membantu, lugas, dan menghormati privasi warga. Hindari istilah teknis sistem yang membingungkan kader lapangan.
- **Kapitalisasi:** Gunakan *Title Case* untuk nama menu, judul halaman, dan header kartu utama; gunakan *Sentence case* untuk subjudul, petunjuk formulir, dan pesan bantuan.
- **Terminologi Baku:** Pertahankan istilah resmi BKKBN Way Kandis: `Kader`, `TPK (Tim Pendamping Keluarga)`, `SUB PPKBD`, `Pasangan Usia Subur (PUS)`, `Nama Suami / KK`, `Nama Istri`, `Kesertaan KB`, `Status KB`, `Jenis KB`.
- **Label Aksi:** Gunakan kata kerja spesifik seperti `Mulai Mendata`, `Lihat Data Keluarga`, `Buka Laporan`, `Simpan Data KB`, dan `Terapkan Filter`.
- **Privasi & Keamanan Data:** Karena halaman menampilkan NIK dan nomor HP, selalu sertakan pengingat privasi yang ringkas dan jelas di footer tanpa menghalangi area kerja utama.
- **Format Angka & Tanggal:** Gunakan format tanggal `DD/MM/YYYY` (contoh: `01/11/2003`), pemisah ribuan titik untuk jumlah data (`1.117 data`), dan `tabular-nums` pada seluruh kolom angka dan matriks bulan.

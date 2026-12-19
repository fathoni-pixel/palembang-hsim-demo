# PalembangHSIM (Heritage-SIM)

Web 3D tepian Sungai Musi, Kota Palembang, untuk mengenalkan sejarah kepada masyarakat. Isinya penanda cagar budaya beserta kisah dan foto lama KITLV, sungai tuo yang hilang ditimbun atau menyempit, serta garis tepian sungai tahun 1914. Cakupan dibatasi pada koridor 1 km di kiri-kanan Sungai Musi (sisi ilir dan ulu) di dalam batas kota.

![Tangkapan layar](docs/tangkapan_layar_v02.png)

**Status: v0.2, prototipe.** Kisah cagar budaya masih draf dari sumber sekunder, dan banyak yang bertanda "perlu verifikasi".

## Menjalankan

Tidak perlu proses build. Jalankan server statis dari akar repo:

```
python -m http.server 8000
```

lalu buka http://localhost:8000/ . Demo: https://fathoni-pixel.github.io/palembang-hsim-demo/

## Isi

Repo ini hanya berisi aplikasi siap pakai (versi publik, tanpa lapisan penurunan tanah). Kode sumber dan skrip pengolahan data disimpan di repo terpisah.

Fitur: tur 22 titik, bangunan Palembang tahun 1914 pada penggeser waktu (diekstrak otomatis dari warna peta 1914; rumah limas/panggung 8-10 m, toko/bangunan batu 2 lantai atap datar; posisi bisa meleset sekitar 30 m), landmark yang muncul sesuai tahun dibangun (mis. Ampera 1965, Monpera 1988), model 3D Gedung Ledeng, Museum Sultan Mahmud Badaruddin II, dan Monpera (prosedural, dibuat dengan acuan foto masa kini; ukuran perkiraan), kartu kisah dan galeri foto, lapisan sungai tuo (masih ada / sebagian / hilang), tepian 1914, bangunan 3D dari jejak bangunan, landmark prosedural (Masjid Agung, Gedung Ledeng, BKB, Ampera, Pagoda Pulau Kemaro), dan lapisan opsional genangan (bathtub ilustratif).

## Sumber data

- Elevasi: FABDEM v1-2 (Univ. of Bristol / Fathom), **CC BY-NC-SA 4.0, nonkomersial**
- Jejak bangunan: Google Open Buildings v3, CC BY 4.0; tinggi sebagian dari Global Building Atlas (TUM)
- Sungai dan batas: Peta Rupa Bumi Indonesia (BIG); batas kota Pemkot Palembang
- Peta 1914 dan foto lama: koleksi KITLV / Leiden University Libraries
- Kisah cagar budaya: disusun dari sumber sekunder yang dicantumkan per aset

Huruf: Young Serif dan Instrument Sans (SIL Open Font License 1.1, di `fonts/`).

Terinspirasi oleh JakSim (alexandephilia/JakSim, MIT). Kode PalembangHSIM ditulis ulang dan tidak memakai kode JakSim.

# Rencana kerja Lengo Weekend Mode v1

## Tujuan dan batas pekerjaan

Pengguna NVDA, TSLA, dan AAPL di Robinhood Chain Mainnet (4663) dapat melihat status pasar, menilai posisi pada harga Weekend Mark, lalu membuka repay atau top-up untuk market yang sama. Gunakan kontrak v1 yang dipakai aplikasi dan endpoint publik gratis Harmonic. Harga, aturan pinjaman, dan likuidasi onchain tetap mengikuti kontrak. Keputusan terakhir brief 12 Desember 2026 menetapkan alert di website saja. Bagian B brief merupakan draft konten setelah bukti rilis tersedia.

## 1. Validasi data sebelum membuat simulasi

- Ambil sampel GET sesi, weekend, kalender riskfeed, dan detail ekuitas untuk tiga saham. Catat waktu UTC, chain, alamat collateral dari src/lib/markets.ts, alamat token Harmonic, satuan mark, decimals collateral, dan arti multiplier. Tentukan dari bukti apakah harga sudah per token atau perlu konversi. Bila satuan belum terkonfirmasi, badge tetap dapat dikerjakan dan simulasi untuk simbol itu menampilkan data belum tersedia.
- Cocokkan simbol dan alamat, hold.start/end, mark.through, serta running/final. Gunakan contoh brief berupa mark final 7 Desember menjelang hold 12 Desember untuk menguji penolakan mark lama. Bedakan libur bursa dari weekend.
- Validasi sessionEndsAt terhadap kalender sesi. Akhir sesi extended bisa menunjukkan awal hold. Tampilkan waktu buka hanya jika transisinya memang menuju sesi buka. Untuk halt, beri keterangan waktu buka belum tersedia.
- **Bukti selesai:** tabel tiga saham berisi sumber harga, satuan, contoh periode valid, serta contoh kondisi yang menghasilkan status atau mark belum tersedia.

## 2. Perluas proxy dan hook Harmonic

- Mulai di src/app/api/oracle/session/route.ts dan src/lib/useHarmonicSession.ts. Pertahankan kompatibilitas konsumen Markets, Borrow, dan Positions. Ambil data bersama untuk ketiga saham. Gunakan kalender riskfeed hanya untuk informasi sesi.
- Kembalikan status, alasan, waktu observasi, dan sumber per simbol. Pisahkan kegagalan sesi, mark, dan kalender. Saat request sesi gagal, ok palsu, umur melewati 900 detik, atau verdict asing, tampilkan Status unknown dan waktu terakhir jika ada. Hindari membuat timestamp baru untuk data tanpa waktu observasi.
- Pertahankan polling UI 60 detik sebagai nilai awal. Hitung usia dari observasi asli meskipun respons berasal dari cache. Mark yang hilang atau unmarked boleh diganti tampilan Chainlink (last) hanya jika pembacaan Chainlink dan waktunya tersedia. Harga statis dari konfigurasi tidak memenuhi syarat label itu.
- **Bukti selesai:** uji transisi Open ke API gagal, sesi lebih dari 900 detik, kalender gagal tetapi mark valid, serta mark lama ketika hold baru mulai.

## 3. Bangun kartu Positions dari satu alur lengkap

- Mulai dari NVDA di src/app/app/positions/page.tsx dan src/lib/usePortfolio.ts. Pakai komponen yang sama untuk TSLA dan AAPL. Tampilkan HF sekarang, Weekend Mark, waktu through, running/final, perubahan terhadap Jumat, serta tautan explorer bila written.tx tersedia. Format waktu di browser dengan label zona.
- Hitung HF simulasi sebagai jumlah token collateral × harga USD per token × liquidation threshold market / nilai utang USD. Pakai utang termasuk bunga pada waktu pembacaan. Labeli bahwa bunga setelah waktu itu belum diproyeksikan. Gunakan slider shock yang sudah ada untuk menghitung ulang harga skenario. Untuk posisi tanpa utang tampilkan “Tidak ada utang”.
- **Bukti selesai:** pada harga acuan yang sama dan shock 0%, hasil cocok dengan HF posisi dalam toleransi pembulatan. Shock negatif menurunkan HF. Uji juga zero debt, oracle gagal, dan mark tanpa satuan terverifikasi.

## 4. Hubungkan tindakan dan konsistenkan badge

- Pakai preset yang telah dibaca src/app/app/routes/page.tsx, misalnya /app/routes?preset=repay&mode=live&market=TSLA. Hubungkan top-up ke jalur deposit collateral market yang sama. Sesudah konfirmasi transaksi, segarkan data posisi.
- Gunakan pemetaan status yang sama di Markets, Borrow, dan Positions. Status Harmonic bersifat informasional. Periksa repay, top-up, serta withdraw tanpa utang saat halted, closed, dan unknown. Validasi saldo, wallet, dan aturan kontrak yang sudah ada tetap berlaku.
- **Bukti selesai:** dari kartu TSLA, kedua tindakan membuka TSLA. Salah satu klik membuka alur repay dengan market terisi. Pengguna dapat menyelesaikan langkah wallet dan transaksi sesuai rute yang tersedia.

## 5. Sambungkan event ke alert website

- Sediakan receiver untuk halt, reopen, close, dan weekend-mark. Verifikasi HMAC-SHA256 pada timestamp dan raw body sesuai brief, tolak selisih waktu lebih dari 300 detik, dan simpan event secara idempoten berdasarkan id. Siapkan secret di konfigurasi server saat registrasi webhook untuk deployment.
- Pakai polling server sebagai cadangan, dengan status/mark terakhir per simbol dan periode. Satukan hasil poll dan webhook untuk kejadian yang sama agar alert tidak muncul dua kali. Polling hanya bisa menyimpulkan transisi yang teramati.
- Cocokkan event dengan posisi wallet. Tampilkan satu alert per posisi, pemicu, dan kejadian. Sertakan HF sekarang saat reopen, waktu buka untuk awal weekend bila tersedia, dan CTA repay untuk HF simulasi rendah. Gunakan threshold HF tersimpan. Nilai awal pergerakan tajam yang diusulkan adalah ≥3% dari mark sebelumnya dalam hold yang sama atau ≥5% dari Jumat. Konfirmasi nilai sebelum rilis.
- **Bukti selesai:** replay halt/reopen, kirim event uji yang sama dua kali, uji webhook dan poll untuk transisi yang sama, serta periksa isolasi wallet dan market. Gangguan data mengubah status UI menjadi unknown tanpa memicu alert risiko palsu.

## 6. Verifikasi dan siapkan bukti rilis

- Jalankan pemeriksaan TypeScript, build frontend, dan tes terarah untuk normalisasi status, periode mark, formula HF, serta deduplikasi. Uji ukuran mobile, WITA dan satu zona lain, pergantian hold, dan perubahan offset waktu New York.
- Koreksi label HarmonicOracleV2 dan HarmonicRiskFeed setelah memverifikasi alamat serta perannya. Ubah copy publik yang diminta menjadi “Live on Robinhood Chain Mainnet (4663)” sambil mempertahankan informasi cap dan kondisi market yang relevan.
- Pisahkan kelulusan implementasi dari bukti produksi. Untuk klaim live, simpan rekaman hold nyata, respons mark untuk token/periode yang sama dan written.tx bila tersedia, serta screenshot satu alert nyata. Untuk klaim settled repay, pasangkan receipt settlement 1Click dengan hash transaksi repay Lengo dari CTA. Settlement lintas chain saja belum membuktikan utang berkurang.
- Gunakan hasil aktual untuk menyesuaikan draft bagian B. Review Copy Lab sebelum publikasi sesuai brief. Hindari klaim kemitraan atau klaim pembayaran selesai dalam satu klik.

## Urutan penyerahan

1. **Data siap dipakai** setelah tahap 1–2. Bukti dapat diperiksa sebelum UI bergantung pada asumsi harga.
2. **Alur pengguna siap diuji** setelah tahap 3–4 pada ketiga saham, termasuk saat Harmonic gagal.
3. **Kandidat rilis** setelah tahap 5 dan QA tahap 6. Bukti event live, transaksi nyata, dan publikasi dicatat terpisah sesuai pelaksanaannya.

Asumsi perencanaan: v1 memakai utang pada waktu pembacaan dan menampilkan alert di website. Penyimpanan event backend diperlukan untuk deduplikasi dan pemulihan polling. Inbox riwayat alert pribadi setelah tab ditutup belum ditetapkan sebagai kebutuhan produk.

## Catatan validasi implementasi lokal

Sampel GET pada 12 Desember 2026, 08.12 UTC, menunjukkan hold aktif 12 Desember 01.00 UTC hingga 14 Desember 01.00 UTC. Ketiga kalender riskfeed menunjukkan sesi weekend dengan batas akhir yang sama. Browser WITA menampilkan 14 Desember 09.00. Nilai berikut adalah sampel historis running melalui 07.00 UTC.

| Saham | Alamat collateral Lengo dan token pada mark | USD per token |
|---|---|---:|
| NVDA | 0xd0601ce157db5bdc3162bbac2a2c8af5320d9eec | 128.221449 |
| TSLA | 0x322f0929c4625ed5bad873c95208d54e1c003b2d | 351.6083175 |
| AAPL | 0xaf3d76f1834a1d425780943c99ea8a608f8a93f9 | 340.376756 |

Aturan sumber menghitung mark dari nilai quote dibagi jumlah token yang berpindah dalam swap. Jumlah collateral memakai decimals ERC-20 yang sama. Mengalikan mark sekali lagi dengan multiplier issuer akan menghitung penyesuaian tambahan. Simulasi memakai nilai USD utang dari getPosition (8 decimals). Tautan transaksi menampilkan written.through karena waktu penulisan onchain dapat tertinggal dari through pada API. [Harmonic Weekend Mark](https://harmonicagent.solutions/api/weekend)

Untuk mengaktifkan event di deployment tujuan, terapkan definisi tabel harmonic_event dan indeksnya dari db/schema.sql, deploy aplikasi serta keeper, lalu daftarkan callback HTTPS /api/oracle/events untuk ketiga simbol dan keempat jenis event. Simpan secret subscription di HARMONIC_WEBHOOK_SECRET pada server aplikasi. Polling memakai daftar recent dari keeper Harmonic dan ID yang sama dengan webhook. GET masih dapat membaca daftar recent saat storage belum tersedia. Verifikasi penerimaan alert nyata dan settlement repay secara terpisah sebelum pengumuman publik.

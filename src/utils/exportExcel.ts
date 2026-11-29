import * as XLSX from 'xlsx';
import { SCHOOL_CONFIG } from '../config/constants';
import { ExamResult, Question } from '../types';
import { analyzeQuestions, getQuestionTypeLabel } from './examHelpers';

function safeSheetName(name: string): string {
  return name.replace(/[\\/?*[\]:]/g, '').slice(0, 31) || 'Sheet';
}

function buildAutoSizedSheet(rows: unknown[][], minWch = 10, maxWch = 45): XLSX.WorkSheet {
  const ws = XLSX.utils.aoa_to_sheet(rows);
  if (rows.length === 0) return ws;
  const colCount = Math.max(...rows.map((r) => r.length));
  const cols: Array<{ wch: number }> = [];
  for (let c = 0; c < colCount; c++) {
    let maxLen = minWch;
    for (let r = 0; r < rows.length; r++) {
      const val = rows[r]?.[c];
      if (val !== undefined && val !== null) {
        maxLen = Math.max(maxLen, String(val).length + 2);
      }
    }
    cols.push({ wch: Math.min(maxWch, maxLen) });
  }
  ws['!cols'] = cols;
  return ws;
}

export function downloadRecapExcel(results: ExamResult[], questions: Question[]): void {
  const wb = XLSX.utils.book_new();

  const recapHeader = [
    'No',
    'Timestamp',
    'Nama Siswa',
    'Mata Pelajaran',
    'Kelas',
    'No. Absen',
    'Tanggal Lahir',
    'Benar',
    'Salah',
    'Nilai Akhir',
    'Status Ketuntasan',
    'Durasi Pengerjaan',
    'Peringatan Pindah Tab',
    'Metode Pengumpulan',
    'Catatan Sistem',
  ];

  const recapRows = results.map((res, idx) => {
    const isPassed = res.status === 'Lulus' || (res.nilai ?? 0) >= SCHOOL_CONFIG.KKTP;
    const method =
      res.submissionReason === 'violation_limit'
        ? 'Auto-Submit (Pelanggaran)'
        : res.submissionReason === 'timeout'
        ? 'Waktu Habis'
        : 'Normal';
    const note =
      res.terminationNote ||
      ((res.violationsCount ?? 0) > 0
        ? `Tercatat ${res.violationsCount}x perpindahan tab/keluar layar`
        : 'Normal');
    return [
      idx + 1,
      res.timestamp || '-',
      res.nama || '-',
      res.mataPelajaran || SCHOOL_CONFIG.MATA_PELAJARAN,
      res.kelas || SCHOOL_CONFIG.KELAS,
      res.noAbsen || '-',
      res.tglLahir || '-',
      Number(res.benar ?? 0),
      Number(res.salah ?? 0),
      Number(res.nilai ?? 0),
      isPassed ? 'Lulus' : 'Belum Lulus',
      res.durasiPengerjaan || '-',
      Number(res.violationsCount ?? 0),
      method,
      note,
    ];
  });

  XLSX.utils.book_append_sheet(
    wb,
    buildAutoSizedSheet([recapHeader, ...recapRows]),
    safeSheetName('Rekap Nilai')
  );

  const total = results.length;
  const passed = results.filter(
    (r) => r.status === 'Lulus' || (r.nilai ?? 0) >= SCHOOL_CONFIG.KKTP
  ).length;
  const failed = total - passed;
  const avg =
    total > 0 ? Math.round((results.reduce((s, r) => s + (r.nilai ?? 0), 0) / total) * 10) / 10 : 0;
  const sorted = [...results].sort((a, b) => (b.nilai ?? 0) - (a.nilai ?? 0));
  const highest = sorted[0];
  const lowest = sorted[sorted.length - 1];
  const score90 = results.filter((r) => (r.nilai ?? 0) >= 90).length;
  const score75 = results.filter(
    (r) => (r.nilai ?? 0) >= SCHOOL_CONFIG.KKTP && (r.nilai ?? 0) < 90
  ).length;
  const scoreLow = results.filter((r) => (r.nilai ?? 0) < SCHOOL_CONFIG.KKTP).length;
  const totalViolations = results.reduce((s, r) => s + Number(r.violationsCount ?? 0), 0);
  const autoSubmits = results.filter((r) => r.submissionReason === 'violation_limit').length;

  const summaryRows = [
    ['Indikator Statistik', 'Nilai / Ringkasan', 'Keterangan'],
    ['Satuan Pendidikan', SCHOOL_CONFIG.SEKOLAH, SCHOOL_CONFIG.ALAMAT_SEKOLAH],
    ['Mata Pelajaran Utama', SCHOOL_CONFIG.MATA_PELAJARAN, `Materi: ${SCHOOL_CONFIG.MATERI}`],
    ['Kelas & KKTP Acuan', SCHOOL_CONFIG.KELAS, `KKTP Minimal: ${SCHOOL_CONFIG.KKTP}`],
    ['Total Peserta Ujian', total, 'Seluruh data siswa terekam'],
    ['Jumlah Tuntas (Lulus KKTP)', passed, total > 0 ? `${Math.round((passed / total) * 1000) / 10}%` : '0%'],
    ['Jumlah Remedial (Belum Tuntas)', failed, total > 0 ? `${Math.round((failed / total) * 1000) / 10}%` : '0%'],
    ['Rata-Rata Nilai Kelas', avg, `Batas KKTP: ${SCHOOL_CONFIG.KKTP}`],
    ['Nilai Tertinggi', highest ? Number(highest.nilai ?? 0) : 0, highest ? `${highest.nama} (Absen ${highest.noAbsen})` : '-'],
    ['Nilai Terendah', lowest ? Number(lowest.nilai ?? 0) : 0, lowest ? `${lowest.nama} (Absen ${lowest.noAbsen})` : '-'],
    ['Distribusi Nilai 90 - 100 (Sangat Baik)', score90, 'Kategori Pengayaan'],
    [`Distribusi Nilai ${SCHOOL_CONFIG.KKTP} - 89 (Tuntas)`, score75, 'Memenuhi KKTP'],
    [`Distribusi Nilai < ${SCHOOL_CONFIG.KKTP} (Remedial)`, scoreLow, 'Perlu Tindak Lanjut'],
    ['Total Kejadian Pindah Tab (Pelanggaran)', totalViolations, 'Akumulasi log keamanan siswa'],
    ['Siswa Auto-Submit (Batas Pelanggaran 3x)', autoSubmits, 'Dihentikan otomatis sistem'],
  ];

  XLSX.utils.book_append_sheet(
    wb,
    buildAutoSizedSheet(summaryRows, 14, 48),
    safeSheetName('Ringkasan Statistik')
  );

  const analysis = analyzeQuestions(questions, results);
  const detailHeader = [
    'No Soal',
    'Elemen / CP',
    'Topik / Materi Pokok',
    'Bentuk Soal',
    'Level Kognitif',
    'Kunci Jawaban',
    'Jumlah Benar',
    'Benar Sebagian',
    'Jumlah Salah',
    'Ketercapaian (%)',
    'Kesukaran Empiris',
    'Daya Pembeda (D)',
    'Interpretasi Daya Pembeda',
  ];
  const detailRows = analysis.map((a) => [
    a.questionNumber,
    a.elemen,
    a.topic,
    getQuestionTypeLabel(a.type),
    a.levelKognitif,
    a.correctAnswerDisplay,
    a.correctCount,
    a.partialCount,
    a.incorrectCount,
    a.persentaseKetercapaian,
    a.klasifikasiKesukaran,
    a.dayaPembeda,
    a.interpretasiDayaPembeda,
  ]);

  XLSX.utils.book_append_sheet(
    wb,
    buildAutoSizedSheet([detailHeader, ...detailRows], 10, 40),
    safeSheetName('Detail Jawaban & Butir')
  );

  const dateStr = new Date().toISOString().slice(0, 10);
  XLSX.writeFile(wb, `Rekap_Nilai_Tes_Sumatif_Kelas_${SCHOOL_CONFIG.KELAS}_${dateStr}.xlsx`);
}

export function downloadItemAnalysisExcel(results: ExamResult[], questions: Question[]): void {
  const wb = XLSX.utils.book_new();
  const analysis = analyzeQuestions(questions, results);

  const matrixHeader = [
    'No',
    'Absen',
    'Nama Siswa',
    'Kelas',
    ...questions.map((_, i) => `S${i + 1}`),
    'Total Benar',
    'Nilai',
    'Status',
    'Durasi',
    'Pelanggaran',
  ];

  const matrixRows = results.map((res, idx) => [
    idx + 1,
    res.noAbsen || '-',
    res.nama || '-',
    res.kelas || SCHOOL_CONFIG.KELAS,
    ...questions.map((q) => {
      const resp = res.itemResponses?.[q.id];
      return resp ? Number(resp.score ?? 0) : '-';
    }),
    Number(res.benar ?? 0),
    Number(res.nilai ?? 0),
    res.status || '-',
    res.durasiPengerjaan || '-',
    Number(res.violationsCount ?? 0),
  ]);

  XLSX.utils.book_append_sheet(
    wb,
    buildAutoSizedSheet([matrixHeader, ...matrixRows], 6, 30),
    safeSheetName('Matriks Skor Siswa')
  );

  const itemHeader = [
    'No Soal',
    'Elemen / CP',
    'Materi Pokok',
    'Level Kognitif',
    'Kunci Jawaban',
    'Jumlah Benar',
    'Jumlah Salah',
    'Ketercapaian (%)',
    'Indeks Kesukaran (P)',
    'Klasifikasi Kesukaran',
    'Daya Pembeda (D)',
    'Interpretasi Daya Pembeda',
    'Rekomendasi',
  ];
  const itemRows = analysis.map((a) => [
    a.questionNumber,
    a.elemen,
    a.topic,
    a.levelKognitif,
    a.correctAnswerDisplay,
    a.correctCount,
    a.incorrectCount,
    a.persentaseKetercapaian,
    a.indeksKesukaran,
    a.klasifikasiKesukaran,
    a.dayaPembeda,
    a.interpretasiDayaPembeda,
    a.rekomendasi,
  ]);

  XLSX.utils.book_append_sheet(
    wb,
    buildAutoSizedSheet([itemHeader, ...itemRows], 10, 42),
    safeSheetName('Analisis Butir Soal')
  );

  const dateStr = new Date().toISOString().slice(0, 10);
  XLSX.writeFile(wb, `Analisis_Butir_Soal_PAI_BP_Kelas_${SCHOOL_CONFIG.KELAS}_${dateStr}.xlsx`);
}

import { jsPDF } from 'jspdf';
import { SCHOOL_CONFIG } from '../config/constants';
import { ExamResult, Question } from '../types';
import { formatTanggalIndonesia, generateBlueprints } from './examHelpers';

async function loadImageAsDataUrl(url: string): Promise<string | null> {
  try {
    const response = await fetch(url);
    const blob = await response.blob();
    return await new Promise<string | null>((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(typeof reader.result === 'string' ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

function drawKopSurat(doc: jsPDF, pageWidth: number, marginX: number, startY = 14): number {
  let y = startY;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  doc.text('PEMERINTAH KABUPATEN JEMBRANA', pageWidth / 2, y, { align: 'center' });
  y += 4.5;
  doc.text('DINAS PENDIDIKAN KEPEMUDAAN DAN OLAHRAGA', pageWidth / 2, y, { align: 'center' });
  y += 5.5;
  doc.setFontSize(13);
  doc.text(SCHOOL_CONFIG.SEKOLAH, pageWidth / 2, y, { align: 'center' });
  y += 4.5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(SCHOOL_CONFIG.ALAMAT_SEKOLAH, pageWidth / 2, y, { align: 'center' });
  y += 2.5;
  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(0.8);
  doc.line(marginX, y, pageWidth - marginX, y);
  doc.setLineWidth(0.2);
  doc.line(marginX, y + 0.8, pageWidth - marginX, y + 0.8);
  return y + 6;
}

export function downloadStudentResultPdf(result: ExamResult): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const contentWidth = pageWidth - 30;
  const isPassed = result.status === 'Lulus' || result.nilai >= SCHOOL_CONFIG.KKTP;

  let y = drawKopSurat(doc, pageWidth, 15, 15);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('LAPORAN HASIL TES SUMATIF PESERTA DIDIK', pageWidth / 2, y, { align: 'center' });
  y += 5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(
    `Mata Pelajaran: ${result.mataPelajaran || SCHOOL_CONFIG.MATA_PELAJARAN} • Kelas ${
      result.kelas || SCHOOL_CONFIG.KELAS
    }`,
    pageWidth / 2,
    y,
    { align: 'center' }
  );
  y += 8;

  doc.setDrawColor(203, 213, 225);
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(15, y, contentWidth, 34, 2, 2, 'FD');
  doc.setFontSize(9.5);

  const identityRows: Array<[string, string]> = [
    ['Nama Peserta Didik', result.nama || '-'],
    ['Nomor Absen / Kelas', `${result.noAbsen || '-'} / Kelas ${result.kelas || SCHOOL_CONFIG.KELAS}`],
    ['Tanggal Lahir', result.tglLahir || '-'],
    ['Waktu Pengerjaan', result.timestamp || '-'],
  ];

  identityRows.forEach(([label, val], idx) => {
    const rowY = y + 7 + idx * 7;
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(71, 85, 105);
    doc.text(label, 20, rowY);
    doc.text(':', 63, rowY);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text(val, 67, rowY);
  });

  y += 42;
  doc.setDrawColor(isPassed ? 16 : 217, isPassed ? 185 : 119, isPassed ? 129 : 6);
  doc.setFillColor(isPassed ? 236 : 255, isPassed ? 253 : 251, isPassed ? 245 : 235);
  doc.roundedRect(15, y, contentWidth, 38, 2.5, 2.5, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(51, 65, 85);
  doc.text('NILAI AKHIR TES SUMATIF', 23, y + 10);

  doc.setFontSize(28);
  doc.setTextColor(isPassed ? 4 : 180, isPassed ? 120 : 83, isPassed ? 87 : 9);
  doc.text(String(result.nilai ?? 0), 23, y + 25);

  doc.setFontSize(10);
  doc.text(
    isPassed ? 'LULUS (MENCAPAI KKTP)' : 'BELUM LULUS (PERLU REMEDIAL)',
    60,
    y + 18
  );
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `Jawaban Benar: ${result.benar}   |   Jawaban Salah: ${result.salah}   |   KKTP: ${SCHOOL_CONFIG.KKTP}`,
    60,
    y + 26
  );

  y += 48;

  if (result.submissionReason === 'violation_limit' || (result.violationsCount ?? 0) > 0) {
    doc.setDrawColor(252, 165, 165);
    doc.setFillColor(254, 242, 242);
    doc.roundedRect(15, y, contentWidth, 16, 2, 2, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(185, 28, 28);
    const note =
      result.submissionReason === 'violation_limit'
        ? `Catatan Sistem: Ujian dihentikan otomatis karena batas pelanggaran berpindah tab (${result.violationsCount}x).`
        : `Catatan Integritas: Tercatat ${result.violationsCount}x peringatan keluar halaman/tab selama ujian.`;
    doc.text(note, 20, y + 9.5);
    y += 22;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text('Catatan Guru Mata Pelajaran:', 15, y);
  y += 5.5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(51, 65, 85);
  const teacherNote = isPassed
    ? 'Capaian kompetensi sangat memuaskan. Tingkatkan terus semangat belajar, ketelitian, dan pengamalan akhlak mulia dalam kehidupan sehari-hari.'
    : 'Perlu bimbingan dan pengulangan materi terutama pada pemahaman ayat Al-Qur’an, penerapan fikih, serta penalaran akidah, akhlak, dan sejarah Islam.';
  doc.text(teacherNote, 15, y, { maxWidth: contentWidth });
  y += 22;

  const signY = Math.max(y, 210);
  const rightColX = pageWidth - 15 - 58;
  const today = formatTanggalIndonesia();

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(30, 41, 59);
  doc.text('Mengetahui,', 20, signY);
  doc.text('Orang Tua / Wali Siswa,', 20, signY + 5);
  doc.text(`${SCHOOL_CONFIG.KOTA}, ${today}`, rightColX, signY);
  doc.text('Guru Mata Pelajaran,', rightColX, signY + 5);

  const nameY = signY + 26;
  doc.line(20, nameY, 66, nameY);
  doc.setFont('helvetica', 'bold');
  doc.text(SCHOOL_CONFIG.GURU, rightColX, nameY - 1);
  doc.line(rightColX, nameY, rightColX + 52, nameY);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.text(`${SCHOOL_CONFIG.LABEL_NIP_GURU}. ${SCHOOL_CONFIG.NIP_GURU}`, rightColX, nameY + 4.5);

  const safeName = (result.nama || 'Siswa').replace(/[^a-zA-Z0-9_-]/g, '_');
  doc.save(`Hasil_Tes_Sumatif_${safeName}_Absen_${result.noAbsen || '0'}.pdf`);
}

export async function downloadQuestionPaperPdf(questions: Question[]): Promise<void> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const contentWidth = pageWidth - 30;
  let y = drawKopSurat(doc, pageWidth, 15, 14);

  const ensureSpace = (needed: number) => {
    if (y + needed > pageHeight - 16) {
      doc.addPage();
      y = 16;
      doc.setFont('helvetica', 'italic');
      doc.setFontSize(8);
      doc.setTextColor(100, 116, 139);
      doc.text(
        `${SCHOOL_CONFIG.SEKOLAH} | Naskah Soal Tes Sumatif ${SCHOOL_CONFIG.MATA_PELAJARAN} Kelas ${SCHOOL_CONFIG.KELAS}`,
        15,
        y - 5
      );
      doc.setTextColor(15, 23, 42);
    }
  };

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11.5);
  doc.text('NASKAH SOAL TES SUMATIF AKHIR SEMESTER', pageWidth / 2, y, { align: 'center' });
  y += 6;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(`Mata Pelajaran : ${SCHOOL_CONFIG.MATA_PELAJARAN}`, 15, y);
  doc.text(`Kelas / Fase    : Kelas ${SCHOOL_CONFIG.KELAS} / Fase C`, 118, y);
  y += 4.5;
  doc.text(`Materi Pokok   : ${SCHOOL_CONFIG.MATERI}`, 15, y);
  doc.text('Alokasi Waktu  : 120 Menit', 118, y);
  y += 4.5;
  doc.text(`Kriteria KKTP  : ${SCHOOL_CONFIG.KKTP}`, 15, y);
  doc.text(`Jumlah Soal    : ${questions.length} Butir`, 118, y);
  y += 6;

  doc.setDrawColor(203, 213, 225);
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(15, y, contentWidth, 12, 1.5, 1.5, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text('Petunjuk Umum:', 18, y + 4.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.text(
    '1. Tulislah identitas pada lembar jawaban. 2. Kerjakan soal dengan teliti dan jujur. 3. Periksa kembali jawaban sebelum dikumpulkan.',
    18,
    y + 9,
    { maxWidth: contentWidth - 6 }
  );
  y += 17;

  for (let i = 0; i < questions.length; i++) {
    const q = questions[i];
    ensureSpace(26);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    let typeLabel = 'Pilihan Ganda';
    if (q.type === 'pgk') typeLabel = 'Pilihan Ganda Kompleks (>1 jawaban benar)';
    if (q.type === 'pgk_kategori') typeLabel = 'PGK Kategori (Benar / Salah)';

    doc.setTextColor(15, 118, 110);
    doc.text(`Soal No. ${i + 1} · ${q.elemen} [${typeLabel}]`, 15, y);
    doc.setTextColor(15, 23, 42);
    y += 5;

    if (q.imageUrl) {
      const dataUrl = await loadImageAsDataUrl(q.imageUrl);
      if (dataUrl) {
        ensureSpace(54);
        try {
          doc.addImage(dataUrl, 'JPEG', 17, y, 64, 48);
          y += 50;
        } catch {
          // Skip unembeddable image cleanly
        }
      }
      if (q.imageCaption) {
        doc.setFont('helvetica', 'italic');
        doc.setFontSize(7.5);
        doc.setTextColor(100, 116, 139);
        const capLines = doc.splitTextToSize(q.imageCaption, contentWidth - 4);
        doc.text(capLines, 17, y);
        y += capLines.length * 3.5 + 2;
        doc.setTextColor(15, 23, 42);
      }
    }

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    const bodyLines = doc.splitTextToSize(q.text, contentWidth);
    ensureSpace(bodyLines.length * 4.5 + 14);
    doc.text(bodyLines, 15, y);
    y += bodyLines.length * 4.5 + 2;

    if (q.options && q.options.length > 0) {
      q.options.forEach((opt) => {
        ensureSpace(8);
        const optLines = doc.splitTextToSize(`${opt.id}. ${opt.text}`, contentWidth - 6);
        doc.text(optLines, 19, y);
        y += optLines.length * 4.2 + 1;
      });
      y += 3;
    }

    if (q.statements && q.statements.length > 0) {
      q.statements.forEach((st, idx) => {
        ensureSpace(9);
        const stLines = doc.splitTextToSize(
          `Pernyataan ${idx + 1}: ${st.text}   [  ] Benar   [  ] Salah`,
          contentWidth - 6
        );
        doc.text(stLines, 19, y);
        y += stLines.length * 4.4 + 1.5;
      });
      y += 3;
    }
  }

  doc.save(
    `Naskah_Soal_PAI_BP_Kelas_${SCHOOL_CONFIG.KELAS}_${SCHOOL_CONFIG.SEKOLAH.replace(
      /[^a-zA-Z0-9]/g,
      '_'
    )}.pdf`
  );
}

export function downloadBlueprintPdf(questions: Question[]): void {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const contentWidth = pageWidth - 24;
  const summary = generateBlueprints(questions);
  let y = drawKopSurat(doc, pageWidth, 12, 13);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('MATRIKS KISI-KISI PENULISAN SOAL TES SUMATIF', pageWidth / 2, y, { align: 'center' });
  y += 4.5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(
    `Kurikulum Merdeka • Mata Pelajaran: ${SCHOOL_CONFIG.MATA_PELAJARAN} • Fase C / Kelas ${SCHOOL_CONFIG.KELAS}`,
    pageWidth / 2,
    y,
    { align: 'center' }
  );
  y += 6;

  doc.setDrawColor(203, 213, 225);
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(12, y, contentWidth, 9, 1.5, 1.5, 'FD');
  const l1 = summary.levelDistribution.find((l) => l.level === 'L1')?.count || 0;
  const l2 = summary.levelDistribution.find((l) => l.level === 'L2')?.count || 0;
  const l3 = summary.levelDistribution.find((l) => l.level === 'L3')?.count || 0;

  doc.setFontSize(8);
  doc.setTextColor(51, 65, 85);
  doc.text(
    `Total Soal: ${questions.length} Butir   |   Distribusi Kognitif: L1 (${l1}) · L2 (${l2}) · L3 (${l3})   |   Elemen: ${summary.elemenDistribution
      .map((e) => `${e.elemen} (${e.count})`)
      .join(', ')}`,
    16,
    y + 5.8
  );
  y += 13;

  const cols: Array<{ title: string; width: number; align: 'left' | 'center' }> = [
    { title: 'No', width: 9, align: 'center' },
    { title: 'Elemen / CP', width: 34, align: 'left' },
    { title: 'Tujuan Pembelajaran', width: 65, align: 'left' },
    { title: 'Materi Pokok', width: 38, align: 'left' },
    { title: 'Indikator Soal', width: 81, align: 'left' },
    { title: 'Level', width: 14, align: 'center' },
    { title: 'Kesukaran', width: 18, align: 'center' },
    { title: 'Bentuk', width: 14, align: 'center' },
  ];

  const drawHeader = (topY: number) => {
    doc.setFillColor(15, 118, 110);
    doc.rect(12, topY, contentWidth, 7, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    let x = 12;
    cols.forEach((col) => {
      const tx = col.align === 'center' ? x + col.width / 2 : x + 1.5;
      doc.text(col.title, tx, topY + 4.7, { align: col.align });
      x += col.width;
    });
    doc.setTextColor(15, 23, 42);
  };

  drawHeader(y);
  y += 7;

  summary.blueprints.forEach((row, idx) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    const tpLines = doc.splitTextToSize(row.tujuanPembelajaran, cols[2].width - 3);
    const topicLines = doc.splitTextToSize(row.materiPokok, cols[3].width - 3);
    const indLines = doc.splitTextToSize(row.indikatorSoal, cols[4].width - 3);
    const elLines = doc.splitTextToSize(row.elemen, cols[1].width - 3);
    const maxLines = Math.max(tpLines.length, topicLines.length, indLines.length, elLines.length, 1);
    const rowH = Math.max(6.5, maxLines * 3.4 + 3);

    if (y + rowH > pageHeight - 16) {
      doc.addPage();
      y = 14;
      drawHeader(y);
      y += 7;
    }

    const even = idx % 2 === 0;
    doc.setFillColor(even ? 255 : 248, even ? 255 : 250, even ? 255 : 252);
    doc.rect(12, y, contentWidth, rowH, 'F');
    doc.setDrawColor(226, 232, 240);
    doc.rect(12, y, contentWidth, rowH, 'S');

    let x = 12;
    const drawCell = (text: string | string[], colIdx: number, bold = false) => {
      const col = cols[colIdx];
      doc.setFont('helvetica', bold ? 'bold' : 'normal');
      const tx = col.align === 'center' ? x + col.width / 2 : x + 1.5;
      doc.text(text, tx, y + 4, { align: col.align });
      x += col.width;
    };

    drawCell(String(row.noSoal), 0, true);
    drawCell(elLines, 1);
    drawCell(tpLines, 2);
    drawCell(topicLines, 3);
    drawCell(indLines, 4);
    drawCell(row.levelKognitif, 5, true);
    drawCell(row.difficulty, 6);
    drawCell(row.bentukSoal.includes('PGK') ? 'PGK' : 'PG', 7);

    y += rowH;
  });

  if (y + 34 > pageHeight - 10) {
    doc.addPage();
    y = 16;
  } else {
    y += 8;
  }

  const today = formatTanggalIndonesia();
  const rightX = pageWidth - 12 - 65;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text('Mengetahui,', 24, y);
  doc.text('Kepala Sekolah,', 24, y + 4.5);
  doc.text(`${SCHOOL_CONFIG.KOTA}, ${today}`, rightX, y);
  doc.text('Guru Mata Pelajaran,', rightX, y + 4.5);

  const nameY = y + 21;
  doc.setFont('helvetica', 'bold');
  doc.text(SCHOOL_CONFIG.KEPALA_SEKOLAH, 24, nameY);
  doc.line(24, nameY + 1, 76, nameY + 1);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.text(`NIP. ${SCHOOL_CONFIG.NIP_KEPALA_SEKOLAH}`, 24, nameY + 5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text(SCHOOL_CONFIG.GURU, rightX, nameY);
  doc.line(rightX, nameY + 1, rightX + 52, nameY + 1);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.text(`${SCHOOL_CONFIG.LABEL_NIP_GURU}. ${SCHOOL_CONFIG.NIP_GURU}`, rightX, nameY + 5);

  doc.save(`Kisi_Kisi_PAI_BP_Kelas_${SCHOOL_CONFIG.KELAS}.pdf`);
}

export function downloadRecapPdf(results: ExamResult[]): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const contentWidth = pageWidth - 24;

  const total = results.length;
  const passed = results.filter(
    (r) => r.status === 'Lulus' || r.nilai >= SCHOOL_CONFIG.KKTP
  ).length;
  const failed = total - passed;
  const passPct = total > 0 ? Math.round((passed / total) * 100) : 0;
  const avg =
    total > 0 ? (results.reduce((s, r) => s + (r.nilai || 0), 0) / total).toFixed(1) : '0';
  const maxScore = total > 0 ? Math.max(...results.map((r) => r.nilai || 0)) : 0;
  const minScore = total > 0 ? Math.min(...results.map((r) => r.nilai || 0)) : 0;

  let y = drawKopSurat(doc, pageWidth, 12, 14);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('DAFTAR REKAPITULASI NILAI HASIL TES SUMATIF', pageWidth / 2, y, { align: 'center' });
  y += 4.5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(
    `Mata Pelajaran: ${SCHOOL_CONFIG.MATA_PELAJARAN} • Materi: ${SCHOOL_CONFIG.MATERI} • Kelas ${SCHOOL_CONFIG.KELAS} • KKTP: ${SCHOOL_CONFIG.KKTP}`,
    pageWidth / 2,
    y,
    { align: 'center' }
  );
  y += 6;

  doc.setDrawColor(203, 213, 225);
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(12, y, contentWidth, 14, 1.5, 1.5, 'FD');

  const stats = [
    { label: 'Total Peserta', val: `${total} Siswa` },
    { label: 'Jumlah Lulus', val: `${passed} Siswa (${passPct}%)` },
    { label: 'Belum Lulus', val: `${failed} Siswa` },
    { label: 'Rata-rata Nilai', val: `${avg}` },
    { label: 'Tertinggi / Terendah', val: `${maxScore} / ${minScore}` },
  ];
  const cellW = contentWidth / stats.length;
  stats.forEach((st, idx) => {
    const cx = 12 + idx * cellW + cellW / 2;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(st.label, cx, y + 5, { align: 'center' });
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(30, 41, 59);
    doc.text(st.val, cx, y + 10.5, { align: 'center' });
  });
  doc.setTextColor(0, 0, 0);
  y += 18;

  const cols: Array<{ key: string; title: string; width: number; align: 'left' | 'center' }> = [
    { key: 'no', title: 'No', width: 9, align: 'center' },
    { key: 'noAbsen', title: 'Absen', width: 13, align: 'center' },
    { key: 'nama', title: 'Nama Siswa', width: 56, align: 'left' },
    { key: 'kelas', title: 'Kelas', width: 12, align: 'center' },
    { key: 'benar', title: 'Benar', width: 13, align: 'center' },
    { key: 'salah', title: 'Salah', width: 13, align: 'center' },
    { key: 'nilai', title: 'Nilai', width: 14, align: 'center' },
    { key: 'status', title: 'Keterangan', width: 24, align: 'center' },
    { key: 'timestamp', title: 'Waktu Submit', width: 32, align: 'center' },
  ];

  const drawHeader = (topY: number) => {
    doc.setFillColor(15, 118, 110);
    doc.rect(12, topY, contentWidth, 7, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    let x = 12;
    cols.forEach((col) => {
      const tx = col.align === 'center' ? x + col.width / 2 : x + 2;
      doc.text(col.title, tx, topY + 4.8, { align: col.align });
      x += col.width;
    });
    doc.setTextColor(0, 0, 0);
  };

  drawHeader(y);
  y += 7;

  if (results.length === 0) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8.5);
    doc.setTextColor(100, 100, 100);
    doc.text('Belum ada data nilai siswa yang tersimpan.', pageWidth / 2, y + 8, { align: 'center' });
    y += 16;
  } else {
    results.forEach((res, idx) => {
      if (y + 6.5 > pageHeight - 38) {
        doc.addPage();
        y = 15;
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8.5);
        doc.setTextColor(71, 85, 105);
        doc.text('Lanjutan Rekapitulasi Nilai Siswa:', 12, y - 2);
        drawHeader(y);
        y += 7;
      }

      const even = idx % 2 === 0;
      doc.setFillColor(even ? 255 : 248, even ? 255 : 250, even ? 255 : 252);
      doc.rect(12, y, contentWidth, 6.5, 'F');
      doc.setDrawColor(226, 232, 240);
      doc.rect(12, y, contentWidth, 6.5, 'S');

      const isPassed = res.status === 'Lulus' || res.nilai >= SCHOOL_CONFIG.KKTP;
      let x = 12;
      cols.forEach((col) => {
        let cellVal = '';
        if (col.key === 'no') cellVal = String(idx + 1);
        else if (col.key === 'noAbsen') cellVal = String(res.noAbsen || '-');
        else if (col.key === 'nama') cellVal = res.nama || '-';
        else if (col.key === 'kelas') cellVal = res.kelas || SCHOOL_CONFIG.KELAS;
        else if (col.key === 'benar') cellVal = String(res.benar ?? 0);
        else if (col.key === 'salah') cellVal = String(res.salah ?? 0);
        else if (col.key === 'nilai') cellVal = String(res.nilai ?? 0);
        else if (col.key === 'status') {
          if (res.submissionReason === 'violation_limit') cellVal = 'Auto-Submit';
          else if ((res.violationsCount ?? 0) > 0) {
            cellVal = isPassed ? `Lulus (!${res.violationsCount}x)` : `Remedial (!${res.violationsCount}x)`;
          } else {
            cellVal = isPassed ? 'Lulus' : 'Remedial';
          }
        } else if (col.key === 'timestamp') {
          cellVal = (res.timestamp || '-').substring(0, 16);
        }

        doc.setFont('helvetica', col.key === 'nilai' ? 'bold' : 'normal');
        doc.setFontSize(7.8);
        if (col.key === 'status') {
          if (res.submissionReason === 'violation_limit') doc.setTextColor(220, 38, 38);
          else doc.setTextColor(isPassed ? 22 : 185, isPassed ? 101 : 28, isPassed ? 52 : 28);
        } else if (col.key === 'nilai') {
          doc.setTextColor(isPassed ? 15 : 185, isPassed ? 23 : 28, isPassed ? 42 : 28);
        } else {
          doc.setTextColor(30, 41, 59);
        }

        const tx = col.align === 'center' ? x + col.width / 2 : x + 2;
        if (col.key === 'nama') {
          const truncated = doc.splitTextToSize(cellVal, col.width - 3)[0] || cellVal;
          doc.text(truncated, tx, y + 4.5);
        } else {
          doc.text(cellVal, tx, y + 4.5, { align: col.align });
        }
        x += col.width;
      });
      doc.setTextColor(0, 0, 0);
      y += 6.5;
    });
  }

  if (y + 38 > pageHeight - 16) {
    doc.addPage();
    y = 18;
  } else {
    y += 8;
  }

  const today = formatTanggalIndonesia();
  const rightX = pageWidth - 12 - 55;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(30, 41, 59);
  doc.text('Mengetahui,', 20, y);
  doc.text('Kepala Sekolah,', 20, y + 4.5);
  doc.text(`${SCHOOL_CONFIG.KOTA}, ${today}`, rightX, y);
  doc.text('Guru Mata Pelajaran,', rightX, y + 4.5);

  const nameY = y + 23;
  doc.setFont('helvetica', 'bold');
  doc.text(SCHOOL_CONFIG.KEPALA_SEKOLAH, 20, nameY);
  doc.line(20, nameY + 1, 70, nameY + 1);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.text(`NIP. ${SCHOOL_CONFIG.NIP_KEPALA_SEKOLAH}`, 20, nameY + 5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text(SCHOOL_CONFIG.GURU, rightX, nameY);
  doc.line(rightX, nameY + 1, rightX + 50, nameY + 1);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.text(`${SCHOOL_CONFIG.LABEL_NIP_GURU}. ${SCHOOL_CONFIG.NIP_GURU}`, rightX, nameY + 5);

  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(7);
    doc.setTextColor(148, 163, 184);
    doc.text(
      `Dokumen Rekapitulasi Nilai Resmi • ${SCHOOL_CONFIG.SEKOLAH} • Dicetak otomatis sistem`,
      12,
      pageHeight - 6
    );
    doc.text(`Halaman ${p} dari ${totalPages}`, pageWidth - 12, pageHeight - 6, { align: 'right' });
  }

  doc.save(`Rekap_Nilai_Tes_Sumatif_PAI_BP_Kelas_${SCHOOL_CONFIG.KELAS}.pdf`);
}

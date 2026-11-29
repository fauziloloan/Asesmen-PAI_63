import { SCHOOL_CONFIG, STORAGE_KEYS } from '../config/constants';
import {
  BlueprintRow,
  BlueprintSummary,
  CognitiveLevel,
  DifficultyLevel,
  ExamResult,
  ItemAnalysisRow,
  Question,
  QuestionType,
} from '../types';

export function formatTanggalIndonesia(date: Date = new Date()): string {
  return date.toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

export function getQuestionTypeLabel(type: QuestionType): string {
  if (type === 'pgk') return 'Pilihan Ganda Kompleks (PGK)';
  if (type === 'pgk_kategori') return 'PGK Kategori (Benar / Salah)';
  return 'Pilihan Ganda (PG)';
}

export function getCorrectAnswerDisplay(question: Question): string {
  if (question.type === 'pg') {
    return typeof question.correctAnswer === 'string' ? question.correctAnswer : '-';
  }
  if (question.type === 'pgk') {
    return Array.isArray(question.correctAnswer) ? question.correctAnswer.join(', ') : '-';
  }
  if (question.type === 'pgk_kategori' && question.statements) {
    return question.statements
      .map((s, idx) => `P${idx + 1}:${s.correctAnswer ? 'B' : 'S'}`)
      .join(' | ');
  }
  return '-';
}

export function generateBlueprints(questions: Question[]): BlueprintSummary {
  const total = Math.max(1, questions.length);
  const blueprints: BlueprintRow[] = questions.map((q, idx) => ({
    noSoal: idx + 1,
    questionId: q.id,
    elemen: q.elemen,
    tujuanPembelajaran: q.tujuanPembelajaran,
    materiPokok: q.topic,
    indikatorSoal: q.indikatorSoal,
    levelKognitif: q.levelKognitif,
    difficulty: q.difficulty,
    bentukSoal: getQuestionTypeLabel(q.type),
    bobot: q.bobot || 1,
  }));

  const elemenMap = new Map<string, number>();
  questions.forEach((q) => {
    elemenMap.set(q.elemen, (elemenMap.get(q.elemen) || 0) + 1);
  });

  const elemenDistribution = Array.from(elemenMap.entries()).map(([elemen, count]) => ({
    elemen,
    count,
    percentage: Math.round((count / total) * 100),
  }));

  const levels: Array<{ level: CognitiveLevel; label: string }> = [
    { level: 'L1', label: 'L1 · LOTS (Pengetahuan & Pemahaman)' },
    { level: 'L2', label: 'L2 · MOTS (Penerapan & Ilustrasi)' },
    { level: 'L3', label: 'L3 · HOTS (Analisis & Pemecahan Masalah)' },
  ];
  const levelDistribution = levels.map((item) => {
    const count = questions.filter((q) => q.levelKognitif === item.level).length;
    return {
      level: item.level,
      label: item.label,
      count,
      percentage: Math.round((count / total) * 100),
    };
  });

  const difficulties: DifficultyLevel[] = ['Mudah', 'Sedang', 'Sukar'];
  const difficultyDistribution = difficulties.map((difficulty) => {
    const count = questions.filter((q) => q.difficulty === difficulty).length;
    return {
      difficulty,
      count,
      percentage: Math.round((count / total) * 100),
    };
  });

  const types: Array<{ type: QuestionType; label: string }> = [
    { type: 'pg', label: 'Pilihan Ganda (PG)' },
    { type: 'pgk', label: 'PG Kompleks (PGK)' },
    { type: 'pgk_kategori', label: 'PGK Kategori (B/S)' },
  ];
  const typeDistribution = types
    .map((item) => {
      const count = questions.filter((q) => q.type === item.type).length;
      return {
        type: item.type,
        label: item.label,
        count,
        percentage: Math.round((count / total) * 100),
      };
    })
    .filter((d) => d.count > 0);

  return {
    blueprints,
    elemenDistribution,
    levelDistribution,
    difficultyDistribution,
    typeDistribution,
  };
}

export function analyzeQuestions(questions: Question[], results: ExamResult[]): ItemAnalysisRow[] {
  const completeResults = results.filter(
    (r) => r.itemResponses && Object.keys(r.itemResponses).length > 0
  );
  const sorted = [...completeResults].sort((a, b) => (b.nilai || 0) - (a.nilai || 0));
  const groupSize = Math.max(1, Math.round(sorted.length * 0.27));
  const upperGroup = sorted.slice(0, groupSize);
  const lowerGroup = sorted.slice(-groupSize);

  return questions.map((q, idx) => {
    let correctCount = 0;
    let partialCount = 0;
    let incorrectCount = 0;
    let totalScore = 0;
    let totalAttempts = 0;

    completeResults.forEach((res) => {
      const resp = res.itemResponses?.[q.id];
      if (resp) {
        totalAttempts += 1;
        totalScore += Number(resp.score || 0);
        if (resp.status === 'benar' || resp.isCorrect) {
          correctCount += 1;
        } else if (resp.status === 'sebagian') {
          partialCount += 1;
        } else {
          incorrectCount += 1;
        }
      }
    });

    const indeksKesukaran = totalAttempts > 0 ? Math.round((totalScore / totalAttempts) * 100) / 100 : 0;
    const persentaseKetercapaian = totalAttempts > 0 ? Math.round((totalScore / totalAttempts) * 100) : 0;
    let klasifikasiKesukaran = 'Belum Ada Data';
    if (totalAttempts > 0) {
      klasifikasiKesukaran =
        indeksKesukaran >= 0.71 ? 'Mudah' : indeksKesukaran >= 0.31 ? 'Sedang' : 'Sukar';
    }

    let dayaPembeda = 0;
    if (completeResults.length >= 2) {
      const upperAvg =
        upperGroup.reduce((sum, r) => sum + Number(r.itemResponses?.[q.id]?.score || 0), 0) /
        upperGroup.length;
      const lowerAvg =
        lowerGroup.reduce((sum, r) => sum + Number(r.itemResponses?.[q.id]?.score || 0), 0) /
        lowerGroup.length;
      dayaPembeda = Math.round((upperAvg - lowerAvg) * 100) / 100;
    }

    let interpretasiDayaPembeda = 'Belum Ada Data';
    let rekomendasi = 'Menunggu minimal 2 data pengerjaan lengkap';
    if (completeResults.length >= 2) {
      if (dayaPembeda >= 0.4) {
        interpretasiDayaPembeda = 'Sangat Baik';
        rekomendasi = 'Pertahankan dalam bank soal';
      } else if (dayaPembeda >= 0.3) {
        interpretasiDayaPembeda = 'Baik';
        rekomendasi = 'Layak digunakan kembali';
      } else if (dayaPembeda >= 0.2) {
        interpretasiDayaPembeda = 'Cukup';
        rekomendasi = 'Pertimbangkan revisi pengecoh';
      } else if (dayaPembeda >= 0) {
        interpretasiDayaPembeda = 'Jelek';
        rekomendasi = 'Perlu revisi redaksi/pengecoh';
      } else {
        interpretasiDayaPembeda = 'Negatif (Ditolak)';
        rekomendasi = 'Ganti atau perbaiki kunci soal';
      }
    }

    return {
      questionId: q.id,
      questionNumber: idx + 1,
      elemen: q.elemen,
      topic: q.topic,
      type: q.type,
      levelKognitif: q.levelKognitif,
      difficulty: q.difficulty,
      correctAnswerDisplay: getCorrectAnswerDisplay(q),
      totalAttempts,
      correctCount,
      partialCount,
      incorrectCount,
      persentaseKetercapaian,
      indeksKesukaran,
      klasifikasiKesukaran,
      dayaPembeda,
      interpretasiDayaPembeda,
      rekomendasi,
    };
  });
}

export function shuffleQuestionsByDifficulty(questions: Question[]): Question[] {
  const shuffle = (arr: Question[]): Question[] => {
    const copy = arr.map((q) => ({
      ...q,
      originalQuestionId: q.originalQuestionId ?? q.id,
    }));
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  };

  const easy = shuffle(questions.filter((q) => q.difficulty === 'Mudah'));
  const medium = shuffle(questions.filter((q) => q.difficulty === 'Sedang'));
  const hard = shuffle(questions.filter((q) => q.difficulty === 'Sukar'));
  const other = shuffle(
    questions.filter(
      (q) => q.difficulty !== 'Mudah' && q.difficulty !== 'Sedang' && q.difficulty !== 'Sukar'
    )
  );
  return [...easy, ...medium, ...hard, ...other];
}

export function formatTimer(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatDuration(seconds: number): string {
  return `${Math.floor(seconds / 60)} menit ${seconds % 60} detik`;
}

function broadcastSyncEvent(type: string, payload?: Record<string, unknown>): void {
  if (typeof window === 'undefined') return;
  try {
    if ('BroadcastChannel' in window) {
      const ch = new BroadcastChannel(STORAGE_KEYS.SYNC_CHANNEL);
      ch.postMessage({ type, ...payload });
      ch.close();
    }
  } catch {
    // Ignore unsupported BroadcastChannel contexts
  }
}

export function loadGoogleAppsScriptUrl(): string {
  try {
    const saved = localStorage.getItem(STORAGE_KEYS.GAS_URL);
    if (saved && saved.trim().startsWith('http')) {
      return saved.trim();
    }
  } catch {
    // Ignore storage read failure
  }
  return SCHOOL_CONFIG.GOOGLE_APPS_SCRIPT_URL;
}

export function saveGoogleAppsScriptUrl(url: string): void {
  try {
    const trimmed = url.trim();
    if (trimmed) {
      localStorage.setItem(STORAGE_KEYS.GAS_URL, trimmed);
    } else {
      localStorage.removeItem(STORAGE_KEYS.GAS_URL);
    }
  } catch {
    // Ignore storage write failure
  }
}

export function loadLocalResults(): ExamResult[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.RESULTS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as ExamResult[]) : [];
  } catch {
    return [];
  }
}

export function saveLocalResults(results: ExamResult[]): void {
  try {
    localStorage.setItem(STORAGE_KEYS.RESULTS, JSON.stringify(results));
  } catch {
    // Ignore storage write failure
  }
}

function normalizeRemoteRow(row: Record<string, unknown>, index: number): ExamResult {
  const nilai = Number(row.Nilai ?? row.nilai ?? row.score ?? 0);
  const status =
    String(row.Status ?? row.status ?? '') ||
    (nilai >= SCHOOL_CONFIG.KKTP ? 'Lulus' : 'Belum Lulus');

  return {
    id: String(row.id ?? `gs-${index}-${row.Timestamp ?? Date.now()}`),
    timestamp: String(row.Timestamp ?? row.timestamp ?? '-'),
    nama: String(row.Nama ?? row.nama ?? row.studentName ?? 'Tanpa Nama'),
    kelas: String(row.Kelas ?? row.kelas ?? SCHOOL_CONFIG.KELAS),
    noAbsen: String(row['Nomor Absen'] ?? row.noAbsen ?? row.absenNumber ?? '-'),
    tglLahir: String(row['Tanggal Lahir'] ?? row.tglLahir ?? row.birthDate ?? '-'),
    benar: Number(row.Benar ?? row.benar ?? row.correctCount ?? 0),
    salah: Number(row.Salah ?? row.salah ?? row.incorrectCount ?? 0),
    nilai,
    status,
    mataPelajaran: String(
      row['Mata Pelajaran'] ?? row.mataPelajaran ?? row._sheetSource ?? SCHOOL_CONFIG.MATA_PELAJARAN
    ),
    sekolah: String(row.Sekolah ?? row.sekolah ?? SCHOOL_CONFIG.SEKOLAH),
  };
}

export async function submitExamResult(
  result: ExamResult
): Promise<{ remoteSynced: boolean; message?: string }> {
  const currentLocal = loadLocalResults();
  saveLocalResults([result, ...currentLocal.filter((item) => item.id !== result.id)]);

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('sd2_exam_submitted', { detail: result }));
  }
  broadcastSyncEvent('NEW_SUBMISSION', { studentName: result.nama });

  const gasUrl = loadGoogleAppsScriptUrl();
  if (!gasUrl) {
    return { remoteSynced: false, message: 'URL Google Apps Script belum dikonfigurasi.' };
  }

  try {
    const payload = {
      timestamp: result.timestamp,
      studentName: result.nama,
      nama: result.nama,
      className: result.kelas,
      kelas: result.kelas,
      absenNumber: result.noAbsen,
      noAbsen: result.noAbsen,
      birthDate: result.tglLahir,
      tglLahir: result.tglLahir,
      correctCount: result.benar,
      benar: result.benar,
      incorrectCount: result.salah,
      salah: result.salah,
      score: result.nilai,
      nilai: result.nilai,
      status: result.status,
      mataPelajaran: result.mataPelajaran || SCHOOL_CONFIG.MATA_PELAJARAN,
      sekolah: result.sekolah || SCHOOL_CONFIG.SEKOLAH,
    };

    await fetch(gasUrl, {
      method: 'POST',
      mode: 'no-cors',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload),
    });

    return { remoteSynced: true };
  } catch (err) {
    console.warn('Gagal sinkronisasi hasil ke Google Spreadsheet:', err);
    return {
      remoteSynced: false,
      message: 'Tersimpan lokal, gagal menghubungi Google Spreadsheet.',
    };
  }
}

export async function fetchAllResults(): Promise<{
  results: ExamResult[];
  source: 'remote' | 'local';
}> {
  const local = loadLocalResults();
  const gasUrl = loadGoogleAppsScriptUrl();
  if (!gasUrl) {
    return { results: local, source: 'local' };
  }

  try {
    const endpoint = `${gasUrl}${gasUrl.includes('?') ? '&' : '?'}mataPelajaran=ALL&t=${Date.now()}`;
    const res = await fetch(endpoint, { method: 'GET' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);

    const json = (await res.json()) as { success?: boolean; data?: Record<string, unknown>[] };
    if (json && json.success && Array.isArray(json.data)) {
      const remoteNormalized = json.data
        .map((row, i) => normalizeRemoteRow(row, i))
        .map((remoteItem) => {
          const matchedLocal = local.find(
            (l) =>
              l.nama.trim().toLowerCase() === remoteItem.nama.trim().toLowerCase() &&
              (l.timestamp === remoteItem.timestamp || l.noAbsen === remoteItem.noAbsen)
          );
          return matchedLocal
            ? {
                ...remoteItem,
                ...matchedLocal,
                nilai: remoteItem.nilai,
                status: remoteItem.status,
              }
            : remoteItem;
        });

      const localOnly = local.filter(
        (l) =>
          !remoteNormalized.some(
            (r) =>
              r.nama.trim().toLowerCase() === l.nama.trim().toLowerCase() &&
              (r.timestamp === l.timestamp || r.noAbsen === l.noAbsen)
          )
      );

      return { results: [...localOnly, ...remoteNormalized], source: 'remote' };
    }
    throw new Error('Format respon tidak valid');
  } catch {
    return { results: local, source: 'local' };
  }
}

export async function deleteStudentResult(
  timestamp: string,
  nama: string,
  mataPelajaran?: string
): Promise<void> {
  const updated = loadLocalResults().filter(
    (item) => item.timestamp !== timestamp || item.nama !== nama
  );
  saveLocalResults(updated);
  broadcastSyncEvent('DATA_DELETED', { nama });

  const gasUrl = loadGoogleAppsScriptUrl();
  if (gasUrl) {
    try {
      await fetch(gasUrl, {
        method: 'POST',
        mode: 'no-cors',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'delete',
          timestamp,
          nama,
          studentName: nama,
          mataPelajaran: mataPelajaran || SCHOOL_CONFIG.MATA_PELAJARAN,
        }),
      });
    } catch {
      // Ignore remote deletion errors
    }
  }
}

export async function clearAllResults(
  mataPelajaran?: string,
  allSheets = false
): Promise<{ message: string }> {
  const current = loadLocalResults();
  const remaining =
    allSheets || !mataPelajaran
      ? []
      : current.filter(
          (item) =>
            (item.mataPelajaran || SCHOOL_CONFIG.MATA_PELAJARAN).toUpperCase() !==
            mataPelajaran.toUpperCase()
        );
  saveLocalResults(remaining);
  broadcastSyncEvent('DATA_CLEARED');

  const gasUrl = loadGoogleAppsScriptUrl();
  if (!gasUrl) {
    return { message: 'Data lokal berhasil dikosongkan.' };
  }

  try {
    await fetch(gasUrl, {
      method: 'POST',
      mode: 'no-cors',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: 'clearAll',
        mataPelajaran: mataPelajaran || SCHOOL_CONFIG.MATA_PELAJARAN,
        allSheets,
      }),
    });
    return {
      message: 'Perintah hapus seluruh data telah dikirim ke Google Spreadsheet.',
    };
  } catch {
    return {
      message: 'Data lokal dikosongkan, namun sinkronisasi ke Spreadsheet gagal.',
    };
  }
}

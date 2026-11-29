export type QuestionType = 'pg' | 'pgk' | 'pgk_kategori';
export type CognitiveLevel = 'L1' | 'L2' | 'L3';
export type DifficultyLevel = 'Mudah' | 'Sedang' | 'Sukar';

export interface QuestionOption {
  id: string;
  text: string;
}

export interface QuestionStatement {
  id: string;
  text: string;
  correctAnswer: boolean;
}

export interface Question {
  id: number;
  originalQuestionId?: number;
  type: QuestionType;
  elemen: string;
  topic: string;
  levelKognitif: CognitiveLevel;
  difficulty: DifficultyLevel;
  bobot: number;
  imageUrl?: string;
  imageCaption?: string;
  tujuanPembelajaran: string;
  indikatorSoal: string;
  text: string;
  options?: QuestionOption[];
  statements?: QuestionStatement[];
  correctAnswer?: string | string[];
  explanation: string;
}

export interface BirthDateParts {
  hari: string;
  bulan: string;
  tahun: string;
}

export interface StudentIdentity {
  nama: string;
  noAbsen: string;
  tglLahir: BirthDateParts;
}

export interface ItemResponse {
  questionId: number;
  isCorrect: boolean;
  score: number;
  maxScore: number;
  status: 'benar' | 'sebagian' | 'salah';
  userAnswerText: string;
}

export type AnswerValue = string | string[] | Record<string, boolean> | null;

export interface ExamResult {
  id: string;
  timestamp: string;
  nama: string;
  kelas: string;
  noAbsen: string;
  tglLahir: string;
  benar: number;
  salah: number;
  nilai: number;
  status: string;
  mataPelajaran: string;
  sekolah: string;
  durasiPengerjaan?: string;
  violationsCount?: number;
  submissionReason?: 'normal' | 'timeout' | 'violation_limit';
  terminationNote?: string;
  itemResponses?: Record<number, ItemResponse>;
  rawAnswers?: Record<string, AnswerValue>;
}

export interface BlueprintRow {
  noSoal: number;
  questionId: number;
  elemen: string;
  tujuanPembelajaran: string;
  materiPokok: string;
  indikatorSoal: string;
  levelKognitif: CognitiveLevel;
  difficulty: DifficultyLevel;
  bentukSoal: string;
  bobot: number;
}

export interface BlueprintSummary {
  blueprints: BlueprintRow[];
  elemenDistribution: Array<{ elemen: string; count: number; percentage: number }>;
  levelDistribution: Array<{ level: CognitiveLevel; label: string; count: number; percentage: number }>;
  difficultyDistribution: Array<{ difficulty: DifficultyLevel; count: number; percentage: number }>;
  typeDistribution: Array<{ type: QuestionType; label: string; count: number; percentage: number }>;
}

export interface ItemAnalysisRow {
  questionId: number;
  questionNumber: number;
  elemen: string;
  topic: string;
  type: QuestionType;
  levelKognitif: CognitiveLevel;
  difficulty: DifficultyLevel;
  correctAnswerDisplay: string;
  totalAttempts: number;
  correctCount: number;
  partialCount: number;
  incorrectCount: number;
  persentaseKetercapaian: number;
  indeksKesukaran: number;
  klasifikasiKesukaran: string;
  dayaPembeda: number;
  interpretasiDayaPembeda: string;
  rekomendasi: string;
}

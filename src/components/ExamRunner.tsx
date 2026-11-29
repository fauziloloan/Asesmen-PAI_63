import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Image as ImageIcon,
  Send,
  ShieldAlert,
} from 'lucide-react';
import { SCHOOL_CONFIG } from '../config/constants';
import { AnswerValue, ExamResult, ItemResponse, Question, StudentIdentity } from '../types';
import {
  formatDuration,
  formatTimer,
  shuffleQuestionsByDifficulty,
  submitExamResult,
} from '../utils/examHelpers';

interface ExamRunnerProps {
  student: StudentIdentity;
  questions: Question[];
  strictSecurityMode: boolean;
  onFinishExam: (result: ExamResult) => void;
}

export function ExamRunner({
  student,
  questions,
  strictSecurityMode,
  onFinishExam,
}: ExamRunnerProps) {
  const orderedQuestions = useMemo(() => shuffleQuestionsByDifficulty(questions), [questions]);

  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<number, AnswerValue>>({});
  const [secondsLeft, setSecondsLeft] = useState<number>(SCHOOL_CONFIG.EXAM_DURATION_SECONDS);
  const [violations, setViolations] = useState(0);
  const [warningModal, setWarningModal] = useState<{ count: number; reason: string } | null>(null);
  const [confirmSubmitModal, setConfirmSubmitModal] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [terminationMessage, setTerminationMessage] = useState('');
  const [brokenImages, setBrokenImages] = useState<Record<number, boolean>>({});

  const startTimeRef = useRef<number>(Date.now());
  const submittedRef = useRef(false);
  const violationCountRef = useRef(0);
  const violationLogRef = useRef<string[]>([]);
  const lastViolationAtRef = useRef(0);
  const answersRef = useRef<Record<number, AnswerValue>>({});
  answersRef.current = answers;

  const currentQuestion = orderedQuestions[currentIdx];
  const totalQuestions = orderedQuestions.length;

  const isQuestionAnswered = useCallback(
    (index: number, stateMap: Record<number, AnswerValue> = answers): boolean => {
      const q = orderedQuestions[index];
      const val = stateMap[index];
      if (!q || val === undefined || val === null) return false;
      if (q.type === 'pg') return typeof val === 'string' && val.length > 0;
      if (q.type === 'pgk') return Array.isArray(val) && val.length > 0;
      if (q.type === 'pgk_kategori') {
        if (typeof val !== 'object' || Array.isArray(val)) return false;
        return (q.statements || []).every((st) => val[st.id] !== undefined);
      }
      return false;
    },
    [orderedQuestions, answers]
  );

  const answeredCount = useMemo(() => {
    let count = 0;
    for (let i = 0; i < totalQuestions; i++) {
      if (isQuestionAnswered(i, answers)) count += 1;
    }
    return count;
  }, [answers, isQuestionAnswered, totalQuestions]);

  const progressPercent = Math.round((answeredCount / Math.max(1, totalQuestions)) * 100);

  const finalizeExam = useCallback(
    async (reason: 'normal' | 'timeout' | 'violation_limit', customNote?: string) => {
      if (submittedRef.current) return;
      submittedRef.current = true;
      setIsSubmitting(true);

      let totalPoints = 0;
      let exactCorrectCount = 0;
      const itemResponses: Record<number, ItemResponse> = {};
      const rawAnswers: Record<string, AnswerValue> = {};
      const currentMap = answersRef.current;

      orderedQuestions.forEach((q, idx) => {
        const userVal = currentMap[idx];
        const baseQuestion = questions.find((orig) => orig.id === q.originalQuestionId) || q;
        rawAnswers[String(baseQuestion.id)] = userVal ?? null;

        if (q.type === 'pg') {
          const correctOpt = baseQuestion.options?.find((o) => o.id === baseQuestion.correctAnswer);
          const isCorrect = !!(correctOpt && userVal === correctOpt.text);
          if (isCorrect) {
            totalPoints += 1;
            exactCorrectCount += 1;
          }
          itemResponses[baseQuestion.id] = {
            questionId: baseQuestion.id,
            isCorrect,
            score: isCorrect ? 1 : 0,
            maxScore: 1,
            status: isCorrect ? 'benar' : 'salah',
            userAnswerText: typeof userVal === 'string' ? userVal : '-',
          };
        } else if (q.type === 'pgk') {
          const correctIds = Array.isArray(baseQuestion.correctAnswer)
            ? baseQuestion.correctAnswer
            : [];
          const correctTexts = (baseQuestion.options || [])
            .filter((o) => correctIds.includes(o.id))
            .map((o) => o.text);
          const selected = Array.isArray(userVal) ? userVal : [];
          const allMatch =
            correctTexts.length === selected.length &&
            correctTexts.every((t) => selected.includes(t));
          const partialMatches = selected.filter((t) => correctTexts.includes(t)).length;

          if (allMatch && correctTexts.length > 0) {
            totalPoints += 1;
            exactCorrectCount += 1;
            itemResponses[baseQuestion.id] = {
              questionId: baseQuestion.id,
              isCorrect: true,
              score: 1,
              maxScore: 1,
              status: 'benar',
              userAnswerText: selected.join(', '),
            };
          } else if (partialMatches > 0) {
            const partialScore =
              Math.round((partialMatches / Math.max(1, correctTexts.length)) * 100) / 100;
            totalPoints += partialScore;
            itemResponses[baseQuestion.id] = {
              questionId: baseQuestion.id,
              isCorrect: false,
              score: partialScore,
              maxScore: 1,
              status: 'sebagian',
              userAnswerText: selected.join(', '),
            };
          } else {
            itemResponses[baseQuestion.id] = {
              questionId: baseQuestion.id,
              isCorrect: false,
              score: 0,
              maxScore: 1,
              status: 'salah',
              userAnswerText: selected.length > 0 ? selected.join(', ') : '-',
            };
          }
        } else if (q.type === 'pgk_kategori') {
          const stList = baseQuestion.statements || [];
          const userObj =
            typeof userVal === 'object' && userVal !== null && !Array.isArray(userVal)
              ? userVal
              : {};
          let matched = 0;
          const summaryTexts: string[] = [];
          stList.forEach((st, sIdx) => {
            const ans = userObj[st.id];
            if (ans === st.correctAnswer) matched += 1;
            summaryTexts.push(`P${sIdx + 1}:${ans === true ? 'B' : ans === false ? 'S' : '-'}`);
          });
          const allMatched = stList.length > 0 && matched === stList.length;
          if (allMatched) {
            totalPoints += 1;
            exactCorrectCount += 1;
          } else if (matched > 0) {
            totalPoints += Math.round((matched / Math.max(1, stList.length)) * 100) / 100;
          }
          itemResponses[baseQuestion.id] = {
            questionId: baseQuestion.id,
            isCorrect: allMatched,
            score:
              stList.length > 0 ? Math.round((matched / stList.length) * 100) / 100 : 0,
            maxScore: 1,
            status: allMatched ? 'benar' : matched > 0 ? 'sebagian' : 'salah',
            userAnswerText: summaryTexts.join(' | '),
          };
        }
      });

      const finalScore = Math.round((totalPoints / Math.max(1, totalQuestions)) * 100);
      const status = finalScore >= SCHOOL_CONFIG.KKTP ? 'Lulus' : 'Belum Lulus';
      const elapsedSeconds = Math.max(1, Math.round((Date.now() - startTimeRef.current) / 1000));
      const now = new Date();
      const timestamp = `${now.toLocaleDateString('id-ID')} ${now.toLocaleTimeString('id-ID')}`;

      const result: ExamResult = {
        id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        timestamp,
        nama: student.nama,
        kelas: SCHOOL_CONFIG.KELAS,
        noAbsen: student.noAbsen,
        tglLahir: `${student.tglLahir.hari} ${student.tglLahir.bulan} ${student.tglLahir.tahun}`,
        benar: exactCorrectCount,
        salah: Math.max(0, totalQuestions - exactCorrectCount),
        nilai: finalScore,
        status,
        mataPelajaran: SCHOOL_CONFIG.MATA_PELAJARAN,
        sekolah: SCHOOL_CONFIG.SEKOLAH,
        durasiPengerjaan: formatDuration(elapsedSeconds),
        violationsCount: violationCountRef.current,
        submissionReason: reason,
        terminationNote: customNote,
        itemResponses,
        rawAnswers,
      };

      await submitExamResult(result);

      if (document.fullscreenElement && document.exitFullscreen) {
        document.exitFullscreen().catch(() => {});
      }

      setIsSubmitting(false);
      onFinishExam(result);
    },
    [orderedQuestions, questions, student, totalQuestions, onFinishExam]
  );

  // Countdown timer
  useEffect(() => {
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          if (!submittedRef.current) {
            setTerminationMessage('Waktu pengerjaan 120 menit telah berakhir. Jawaban dikumpulkan otomatis.');
            void finalizeExam('timeout', 'Waktu pengerjaan habis (120 menit).');
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [finalizeExam]);

  // Strict security mode: fullscreen & tab/window/clipboard protection
  useEffect(() => {
    if (!strictSecurityMode) return;

    const el = document.documentElement;
    if (el.requestFullscreen && !document.fullscreenElement) {
      el.requestFullscreen().catch(() => {});
    }

    const recordViolation = (reason: string) => {
      if (submittedRef.current) return;
      const now = Date.now();
      if (now - lastViolationAtRef.current < 1500) return;
      lastViolationAtRef.current = now;

      const nextCount = violationCountRef.current + 1;
      violationCountRef.current = nextCount;
      violationLogRef.current.push(reason);
      setViolations(nextCount);

      if (nextCount >= SCHOOL_CONFIG.MAX_VIOLATIONS) {
        const note = `Ujian dihentikan otomatis setelah ${nextCount} kali berpindah tab atau meninggalkan layar ujian.`;
        setTerminationMessage(note);
        void finalizeExam('violation_limit', note);
      } else {
        setWarningModal({ count: nextCount, reason });
      }
    };

    const handleVisibility = () => {
      if (document.hidden) recordViolation('Berpindah tab browser');
    };
    const handleBlur = () => {
      recordViolation('Keluar dari jendela ujian');
    };
    const preventClipboard = (e: Event) => {
      e.preventDefault();
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('blur', handleBlur);
    document.addEventListener('copy', preventClipboard);
    document.addEventListener('cut', preventClipboard);
    document.addEventListener('paste', preventClipboard);
    document.addEventListener('contextmenu', preventClipboard);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('blur', handleBlur);
      document.removeEventListener('copy', preventClipboard);
      document.removeEventListener('cut', preventClipboard);
      document.removeEventListener('paste', preventClipboard);
      document.removeEventListener('contextmenu', preventClipboard);
    };
  }, [strictSecurityMode, finalizeExam]);

  const handleSelectPg = (optionText: string) => {
    setAnswers((prev) => ({ ...prev, [currentIdx]: optionText }));
  };

  const handleTogglePgk = (optionText: string) => {
    setAnswers((prev) => {
      const existing = Array.isArray(prev[currentIdx]) ? (prev[currentIdx] as string[]) : [];
      const next = existing.includes(optionText)
        ? existing.filter((t) => t !== optionText)
        : [...existing, optionText];
      return { ...prev, [currentIdx]: next };
    });
  };

  const handleSelectKategori = (statementId: string, val: boolean) => {
    setAnswers((prev) => {
      const existing =
        typeof prev[currentIdx] === 'object' &&
        prev[currentIdx] !== null &&
        !Array.isArray(prev[currentIdx])
          ? (prev[currentIdx] as Record<string, boolean>)
          : {};
      return { ...prev, [currentIdx]: { ...existing, [statementId]: val } };
    });
  };

  if (!currentQuestion) {
    return null;
  }

  const isLowTime = secondsLeft <= 300;
  const typeLabel =
    currentQuestion.type === 'pgk'
      ? 'PG Kompleks'
      : currentQuestion.type === 'pgk_kategori'
      ? 'Benar / Salah'
      : 'Pilihan Ganda';

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-8 space-y-6">
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span className="font-bold text-slate-900">{student.nama}</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">Absen {student.noAbsen}</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">
              Terjawab {answeredCount}/{totalQuestions} ({progressPercent}%)
            </span>
          </div>
          <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden mt-2">
            <div
              className="h-full bg-emerald-600 transition-all duration-300"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          {strictSecurityMode && violations > 0 && (
            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-xs font-semibold tabular-nums">
              <AlertTriangle className="w-3.5 h-3.5 text-amber-600" aria-hidden="true" />
              <span>
                Peringatan {violations}/{SCHOOL_CONFIG.MAX_VIOLATIONS}
              </span>
            </div>
          )}

          <div
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border text-sm font-mono font-bold tabular-nums ${
              isLowTime
                ? 'bg-red-50 border-red-200 text-red-700'
                : 'bg-slate-50 border-slate-200 text-slate-900'
            }`}
          >
            <Clock className="w-4 h-4" aria-hidden="true" />
            <span>{formatTimer(secondsLeft)}</span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-slate-100">
            <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-slate-500">
              <span className="font-bold text-emerald-700 tabular-nums">
                Soal {currentIdx + 1} dari {totalQuestions}
              </span>
              <span aria-hidden="true">·</span>
              <span>{currentQuestion.elemen}</span>
              <span aria-hidden="true">·</span>
              <span>{currentQuestion.topic}</span>
            </div>
            <span className="text-xs font-mono text-slate-500 tabular-nums">
              {typeLabel} · {currentQuestion.levelKognitif}
            </span>
          </div>

          {currentQuestion.imageUrl && (
            <figure className="rounded-xl overflow-hidden border border-slate-200 bg-slate-50">
              {brokenImages[currentQuestion.id] ? (
                <div className="w-full h-48 flex flex-col items-center justify-center gap-2 bg-slate-100 text-slate-500 px-4 text-center">
                  <ImageIcon className="w-6 h-6" aria-hidden="true" />
                  <p className="text-xs font-medium">{currentQuestion.topic}</p>
                </div>
              ) : (
                <img
                  src={currentQuestion.imageUrl}
                  alt={currentQuestion.imageCaption || `Ilustrasi soal nomor ${currentIdx + 1}`}
                  referrerPolicy="no-referrer"
                  onError={() =>
                    setBrokenImages((prev) => ({ ...prev, [currentQuestion.id]: true }))
                  }
                  className="w-full max-h-80 object-cover"
                />
              )}
              {currentQuestion.imageCaption && (
                <figcaption className="px-4 py-2.5 text-xs text-slate-600 bg-slate-50 border-t border-slate-200">
                  {currentQuestion.imageCaption}
                </figcaption>
              )}
            </figure>
          )}

          <div className="text-base sm:text-lg text-slate-900 leading-relaxed font-medium">
            {currentQuestion.text}
          </div>

          {currentQuestion.type === 'pg' && currentQuestion.options && (
            <div className="space-y-3 pt-1" role="radiogroup" aria-label="Pilihan Jawaban">
              {currentQuestion.options.map((opt) => {
                const isSelected = answers[currentIdx] === opt.text;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => handleSelectPg(opt.text)}
                    className={`w-full text-left p-4 rounded-xl border transition-all flex items-start gap-3.5 cursor-pointer min-h-[52px] focus-visible:outline-2 focus-visible:outline-emerald-700 ${
                      isSelected
                        ? 'bg-emerald-50 border-emerald-600 text-slate-900'
                        : 'bg-white border-slate-200 hover:bg-slate-50 text-slate-700'
                    }`}
                  >
                    <span
                      className={`w-7 h-7 rounded-lg flex items-center justify-center text-xs font-bold shrink-0 mt-0.5 ${
                        isSelected
                          ? 'bg-emerald-700 text-white'
                          : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {opt.id}
                    </span>
                    <span className="text-sm sm:text-base leading-relaxed">{opt.text}</span>
                  </button>
                );
              })}
            </div>
          )}

          {currentQuestion.type === 'pgk' && currentQuestion.options && (
            <div className="space-y-3 pt-1">
              <p className="text-xs font-semibold text-emerald-700">
                Pilih lebih dari satu jawaban yang benar:
              </p>
              {currentQuestion.options.map((opt) => {
                const selectedList = Array.isArray(answers[currentIdx])
                  ? (answers[currentIdx] as string[])
                  : [];
                const isChecked = selectedList.includes(opt.text);
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => handleTogglePgk(opt.text)}
                    className={`w-full text-left p-4 rounded-xl border transition-all flex items-start gap-3.5 cursor-pointer min-h-[52px] focus-visible:outline-2 focus-visible:outline-emerald-700 ${
                      isChecked
                        ? 'bg-emerald-50 border-emerald-600 text-slate-900'
                        : 'bg-white border-slate-200 hover:bg-slate-50 text-slate-700'
                    }`}
                  >
                    <span
                      className={`w-7 h-7 rounded-lg flex items-center justify-center text-xs font-bold shrink-0 mt-0.5 ${
                        isChecked
                          ? 'bg-emerald-700 text-white'
                          : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {opt.id}
                    </span>
                    <span className="text-sm sm:text-base leading-relaxed">{opt.text}</span>
                  </button>
                );
              })}
            </div>
          )}

          {currentQuestion.type === 'pgk_kategori' && currentQuestion.statements && (
            <div className="space-y-3 pt-1">
              <p className="text-xs font-semibold text-emerald-700">
                Tentukan Benar atau Salah untuk setiap pernyataan berikut:
              </p>
              {currentQuestion.statements.map((st, sIdx) => {
                const obj =
                  typeof answers[currentIdx] === 'object' &&
                  answers[currentIdx] !== null &&
                  !Array.isArray(answers[currentIdx])
                    ? (answers[currentIdx] as Record<string, boolean>)
                    : {};
                const val = obj[st.id];
                return (
                  <div
                    key={st.id}
                    className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <p className="text-sm text-slate-800 leading-relaxed">
                      <span className="font-semibold text-slate-900 mr-1.5">{sIdx + 1}.</span>
                      {st.text}
                    </p>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleSelectKategori(st.id, true)}
                        className={`px-3.5 py-2 text-xs font-semibold rounded-lg border cursor-pointer min-h-[40px] ${
                          val === true
                            ? 'bg-emerald-700 text-white border-emerald-700'
                            : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                        }`}
                      >
                        Benar
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSelectKategori(st.id, false)}
                        className={`px-3.5 py-2 text-xs font-semibold rounded-lg border cursor-pointer min-h-[40px] ${
                          val === false
                            ? 'bg-rose-700 text-white border-rose-700'
                            : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                        }`}
                      >
                        Salah
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <div className="pt-5 border-t border-slate-100 flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
              disabled={currentIdx === 0}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 disabled:opacity-40 disabled:cursor-not-allowed rounded-xl transition-colors cursor-pointer min-h-[44px]"
            >
              <ChevronLeft className="w-4 h-4" aria-hidden="true" />
              <span>Sebelumnya</span>
            </button>

            {currentIdx < totalQuestions - 1 ? (
              <button
                type="button"
                onClick={() => setCurrentIdx((i) => Math.min(totalQuestions - 1, i + 1))}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-xl transition-colors cursor-pointer min-h-[44px]"
              >
                <span>Selanjutnya</span>
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
              </button>
            ) : (
              <button
                type="button"
                id="btn-open-submit-confirm"
                onClick={() => setConfirmSubmitModal(true)}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-xl transition-colors cursor-pointer min-h-[44px]"
              >
                <Send className="w-4 h-4" aria-hidden="true" />
                <span>Selesai &amp; Kumpulkan</span>
              </button>
            )}
          </div>
        </div>

        <aside className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-5">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900">Navigasi Nomor Soal</h3>
            <span className="text-xs text-slate-500 tabular-nums">
              {answeredCount}/{totalQuestions}
            </span>
          </div>

          <div className="grid grid-cols-5 sm:grid-cols-10 lg:grid-cols-5 gap-2">
            {orderedQuestions.map((q, idx) => {
              const answered = isQuestionAnswered(idx, answers);
              const isCurrent = idx === currentIdx;
              return (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => setCurrentIdx(idx)}
                  aria-label={`Soal nomor ${idx + 1}${answered ? ' sudah dijawab' : ' belum dijawab'}`}
                  className={`h-10 rounded-lg text-xs font-bold tabular-nums transition-colors cursor-pointer border ${
                    isCurrent
                      ? 'bg-slate-900 text-white border-slate-900'
                      : answered
                      ? 'bg-emerald-50 text-emerald-800 border-emerald-300 hover:bg-emerald-100'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {idx + 1}
                </button>
              );
            })}
          </div>

          <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded bg-emerald-100 border border-emerald-400 inline-block" />
              Terjawab
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded bg-white border border-slate-300 inline-block" />
              Belum
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded bg-slate-900 inline-block" />
              Aktif
            </span>
          </div>

          <button
            type="button"
            onClick={() => setConfirmSubmitModal(true)}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 text-xs sm:text-sm font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-xl transition-colors cursor-pointer min-h-[44px]"
          >
            <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
            <span>Kumpulkan Jawaban</span>
          </button>
        </aside>
      </div>

      {warningModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 border border-slate-200 shadow-xl space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                <ShieldAlert className="w-5 h-5" aria-hidden="true" />
              </div>
              <div>
                <h4 className="text-base font-bold text-slate-900">
                  Peringatan Integritas ({warningModal.count}/{SCHOOL_CONFIG.MAX_VIOLATIONS})
                </h4>
                <p className="text-xs sm:text-sm text-slate-600 mt-1 leading-relaxed">
                  Sistem mendeteksi Anda meninggalkan layar ujian ({warningModal.reason}). Jika
                  mencapai {SCHOOL_CONFIG.MAX_VIOLATIONS} kali, ujian akan otomatis dikumpulkan.
                </p>
              </div>
            </div>
            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => setWarningModal(null)}
                className="px-5 py-2.5 text-xs sm:text-sm font-bold text-white bg-slate-900 hover:bg-slate-800 rounded-xl cursor-pointer min-h-[44px]"
              >
                Saya Mengerti &amp; Lanjutkan
              </button>
            </div>
          </div>
        </div>
      )}

      {confirmSubmitModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 border border-slate-200 shadow-xl space-y-4">
            <h4 className="text-lg font-bold text-slate-900">Konfirmasi Pengumpulan Jawaban</h4>
            <p className="text-sm text-slate-600 leading-relaxed">
              Anda telah menjawab{' '}
              <strong className="text-slate-900 tabular-nums">
                {answeredCount} dari {totalQuestions}
              </strong>{' '}
              soal.
              {answeredCount < totalQuestions
                ? ` Masih terdapat ${totalQuestions - answeredCount} soal yang belum diisi.`
                : ' Seluruh soal telah terjawab.'}
            </p>
            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => setConfirmSubmitModal(false)}
                className="px-4 py-2.5 text-xs sm:text-sm font-semibold text-slate-700 hover:bg-slate-100 rounded-xl cursor-pointer min-h-[44px]"
              >
                Periksa Lagi
              </button>
              <button
                type="button"
                id="btn-confirm-submit"
                disabled={isSubmitting}
                onClick={() => void finalizeExam('normal')}
                className="px-5 py-2.5 text-xs sm:text-sm font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-xl cursor-pointer disabled:opacity-50 min-h-[44px]"
              >
                {isSubmitting ? 'Mengirim Jawaban...' : 'Ya, Kumpulkan Sekarang'}
              </button>
            </div>
          </div>
        </div>
      )}

      {terminationMessage && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 border border-slate-200 shadow-xl text-center space-y-3">
            <ShieldAlert className="w-10 h-10 text-rose-600 mx-auto" aria-hidden="true" />
            <h4 className="text-base font-bold text-slate-900">Mengakhiri Ujian</h4>
            <p className="text-sm text-slate-600 leading-relaxed">{terminationMessage}</p>
          </div>
        </div>
      )}
    </section>
  );
}

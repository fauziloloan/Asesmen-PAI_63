import { useState } from 'react';
import { ExamRunner } from './components/ExamRunner';
import { Header } from './components/Header';
import { IdentityScreen } from './components/IdentityScreen';
import { ResultReport } from './components/ResultReport';
import { TeacherAuthModal } from './components/TeacherAuthModal';
import { TeacherPanel } from './components/TeacherPanel';
import { SCHOOL_CONFIG, STORAGE_KEYS } from './config/constants';
import { DEFAULT_QUESTIONS } from './data/questions';
import { ExamResult, Question, StudentIdentity } from './types';

export default function App() {
  const [stage, setStage] = useState<number>(1);
  const [prevStage, setPrevStage] = useState<number>(1);
  const [student, setStudent] = useState<StudentIdentity | null>(null);
  const [examResult, setExamResult] = useState<ExamResult | null>(null);

  const [questions, setQuestions] = useState<Question[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.QUESTIONS);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length === DEFAULT_QUESTIONS.length) {
          return parsed as Question[];
        }
      }
    } catch {
      // Ignore invalid local storage state
    }
    return DEFAULT_QUESTIONS;
  });

  const [allowReview, setAllowReview] = useState<boolean>(() => {
    try {
      return localStorage.getItem(STORAGE_KEYS.ALLOW_REVIEW) === 'true';
    } catch {
      return false;
    }
  });

  const [strictSecurityMode, setStrictSecurityMode] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.STRICT_MODE);
      if (saved !== null) return saved === 'true';
    } catch {
      // Ignore invalid local storage state
    }
    return true;
  });

  const [teacherAuthed, setTeacherAuthed] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);

  const handleOpenTeacherPanel = () => {
    if (teacherAuthed) {
      setPrevStage(stage);
      setStage(4);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      setAuthModalOpen(true);
    }
  };

  const handleBackToStudentView = () => {
    setStage(prevStage === 4 ? 1 : prevStage);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleStartExam = (identity: StudentIdentity) => {
    setStudent(identity);
    setStage(2);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleFinishExam = (result: ExamResult) => {
    setExamResult(result);
    setStage(3);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleRestartExam = () => {
    setExamResult(null);
    setStage(1);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleUpdateQuestion = (updated: Question) => {
    setQuestions((prev) => {
      const next = prev.map((q) => (q.id === updated.id ? updated : q));
      try {
        localStorage.setItem(STORAGE_KEYS.QUESTIONS, JSON.stringify(next));
      } catch {
        // Ignore storage write failure
      }
      return next;
    });
  };

  const handleResetDefaultQuestions = () => {
    setQuestions(DEFAULT_QUESTIONS);
    try {
      localStorage.setItem(STORAGE_KEYS.QUESTIONS, JSON.stringify(DEFAULT_QUESTIONS));
    } catch {
      // Ignore storage write failure
    }
  };

  const handleToggleAllowReview = (next: boolean) => {
    setAllowReview(next);
    try {
      localStorage.setItem(STORAGE_KEYS.ALLOW_REVIEW, String(next));
    } catch {
      // Ignore storage write failure
    }
  };

  const handleToggleStrictSecurityMode = (next: boolean) => {
    setStrictSecurityMode(next);
    try {
      localStorage.setItem(STORAGE_KEYS.STRICT_MODE, String(next));
    } catch {
      // Ignore storage write failure
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <Header
        currentStage={stage}
        onOpenTeacherPanel={handleOpenTeacherPanel}
        onBackToStudentView={handleBackToStudentView}
      />

      <main className="flex-1">
        {stage === 1 && (
          <IdentityScreen
            onStartExam={handleStartExam}
            initialIdentity={student || undefined}
            strictSecurityMode={strictSecurityMode}
            totalQuestions={questions.length}
          />
        )}

        {stage === 2 && student && (
          <ExamRunner
            student={student}
            questions={questions}
            strictSecurityMode={strictSecurityMode}
            onFinishExam={handleFinishExam}
          />
        )}

        {stage === 3 && examResult && (
          <ResultReport
            result={examResult}
            questions={questions}
            allowReview={allowReview}
            onRestart={handleRestartExam}
          />
        )}

        {stage === 4 && (
          <TeacherPanel
            questions={questions}
            onUpdateQuestion={handleUpdateQuestion}
            onResetDefaultQuestions={handleResetDefaultQuestions}
            allowReview={allowReview}
            onToggleAllowReview={handleToggleAllowReview}
            strictSecurityMode={strictSecurityMode}
            onToggleStrictSecurityMode={handleToggleStrictSecurityMode}
          />
        )}
      </main>

      <footer className="bg-white border-t border-slate-200 py-5 text-center text-xs text-slate-500">
        <div className="max-w-7xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-2">
          <span className="font-semibold text-slate-700">{SCHOOL_CONFIG.SEKOLAH}</span>
          <span>
            {SCHOOL_CONFIG.MATA_PELAJARAN} · Kelas {SCHOOL_CONFIG.KELAS} · KKTP{' '}
            {SCHOOL_CONFIG.KKTP}
          </span>
        </div>
      </footer>

      <TeacherAuthModal
        isOpen={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        onSuccess={() => {
          setTeacherAuthed(true);
          setAuthModalOpen(false);
          setPrevStage(stage);
          setStage(4);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
      />
    </div>
  );
}

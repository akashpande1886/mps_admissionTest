import React, { useState, useEffect } from 'react';
import { collection, addDoc, Timestamp } from 'firebase/firestore';
import { db, auth } from '../firebase';
import { Student, Question } from '../types';
import { cn } from '../lib/utils';
import { ChevronRight, ChevronLeft, Send, Clock, BookOpen } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

interface Props {
  student: Student;
  questions: Question[];
  onComplete: () => void;
}

export default function TestInterface({ student, questions, onComplete }: Props) {
  const [currentSubjectIndex, setCurrentSubjectIndex] = useState(0);
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [timeLeft, setTimeLeft] = useState(3600); // 60 minutes

  // Group questions by subject
  const subjects = Array.from(new Set(questions.map(q => q.subject)));
  const subjectQuestions = questions.filter(q => q.subject === subjects[currentSubjectIndex]);

  useEffect(() => {
    const timer = setInterval(() => {
      setTimeLeft(prev => {
        if (prev <= 1) {
          clearInterval(timer);
          handleSubmit();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const handleAnswer = (questionId: string, answer: string) => {
    setAnswers(prev => ({ ...prev, [questionId]: answer }));
  };

  const [showConfirmSubmit, setShowConfirmSubmit] = useState(false);

  const handleSubmit = async () => {
    if (submitting) return;
    setSubmitting(true);
    setSubmitError('');
    try {
      const scorePerSubject: Record<string, number> = {};
      let totalScore = 0;
      let obtainedMarks = 0;
      const totalMarks = questions.length;

      subjects.forEach(subject => {
        const qList = questions.filter(q => q.subject === subject);
        let subjectScore = 0;
        qList.forEach(q => {
          if (answers[q.id] === q.correctAnswer) {
            subjectScore += 1; // Each question carries 1 mark
          }
        });
        scorePerSubject[subject] = subjectScore;
        obtainedMarks += subjectScore;
      });

      totalScore = obtainedMarks; // For backward compatibility if needed

      await addDoc(collection(db, 'testResults'), {
        studentId: student.id,
        authUid: auth.currentUser?.uid,
        studentName: student.name,
        studentClass: student.class,
        studentContact: student.contactNumber,
        studentFatherName: student.fatherName,
        studentMotherName: student.motherName,
        studentPlace: student.place,
        scorePerSubject,
        totalScore,
        obtainedMarks,
        totalMarks,
        answers,
        timestamp: Timestamp.now()
      });

      onComplete();
    } catch (error) {
      console.error("Error submitting test:", error);
      setSubmitError("Failed to submit test. Please check your connection and try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const nextQuestion = () => {
    if (currentQuestionIndex < subjectQuestions.length - 1) {
      setCurrentQuestionIndex(prev => prev + 1);
    } else if (currentSubjectIndex < subjects.length - 1) {
      setCurrentSubjectIndex(prev => prev + 1);
      setCurrentQuestionIndex(0);
    }
  };

  const prevQuestion = () => {
    if (currentQuestionIndex > 0) {
      setCurrentQuestionIndex(prev => prev - 1);
    } else if (currentSubjectIndex > 0) {
      setCurrentSubjectIndex(prev => prev - 1);
      setCurrentQuestionIndex(9); // Assuming 10 questions per subject
    }
  };

  const currentQuestion = subjectQuestions[currentQuestionIndex];

  return (
    <div className="fixed inset-0 bg-white z-50 flex flex-col">
      {/* Header */}
      <header className="bg-white border-b border-gray-100 px-4 md:px-6 py-3 md:py-4 flex justify-between items-center shadow-sm sticky top-0 z-20">
        <div className="flex items-center gap-2 md:gap-4">
          <div className="bg-blue-600 text-white p-1.5 md:p-2 rounded-lg">
            <BookOpen size={18} className="md:w-5 md:h-5" />
          </div>
          <div>
            <h1 className="font-bold text-gray-900 text-sm md:text-base">Admission Test - Manik Public School</h1>
            <p className="text-[10px] md:text-xs text-gray-500 hidden sm:block">{student.name} • Class {student.class}</p>
          </div>
        </div>

        <div className="flex items-center gap-2 md:gap-6">
          <div className="flex items-center gap-1.5 md:gap-2 px-2 md:px-4 py-1.5 md:py-2 bg-gray-100 rounded-full font-mono font-bold text-gray-700 text-xs md:text-sm">
            <Clock size={14} className="text-gray-500 md:w-[18px] md:h-[18px]" />
            {formatTime(timeLeft)}
          </div>
          <button
            onClick={() => setShowConfirmSubmit(true)}
            disabled={submitting}
            className="flex items-center gap-1.5 md:gap-2 px-3 md:px-6 py-1.5 md:py-2 bg-green-600 text-white rounded-lg font-bold hover:bg-green-700 transition-colors disabled:opacity-50 text-xs md:text-sm"
          >
            <Send size={14} className="md:w-[18px] md:h-[18px]" />
            <span className="hidden xs:inline">{submitting ? "Submitting..." : "Submit"}</span>
          </button>
        </div>
      </header>

      {/* Confirmation Modal */}
      <AnimatePresence>
        {showConfirmSubmit && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-2xl p-8 max-w-md w-full shadow-2xl space-y-6"
            >
              <div className="text-center space-y-4">
                <div className="w-16 h-16 bg-yellow-100 text-yellow-600 rounded-full flex items-center justify-center mx-auto">
                  <Send size={32} />
                </div>
                <h2 className="text-2xl font-bold text-gray-900">Submit Test?</h2>
                <p className="text-gray-600">
                  Are you sure you want to submit your test? You have answered {Object.keys(answers).length} out of {questions.length} questions.
                </p>
                {submitError && (
                  <div className="p-3 bg-red-50 text-red-600 text-sm rounded-lg border border-red-100">
                    {submitError}
                  </div>
                )}
              </div>
              <div className="flex gap-4">
                <button
                  onClick={() => {
                    setShowConfirmSubmit(false);
                    setSubmitError('');
                  }}
                  className="flex-1 px-6 py-3 rounded-xl border border-gray-200 font-semibold hover:bg-gray-50 transition-colors"
                >
                  Continue Test
                </button>
                <button
                  onClick={handleSubmit}
                  disabled={submitting}
                  className="flex-1 px-6 py-3 rounded-xl bg-green-600 text-white font-semibold hover:bg-green-700 transition-colors disabled:opacity-50"
                >
                  {submitting ? "Submitting..." : "Yes, Submit"}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Progress Bar */}
      <div className="w-full h-1.5 bg-gray-100">
        <div 
          className="h-full bg-blue-600 transition-all duration-500"
          style={{ width: `${(Object.keys(answers).length / questions.length) * 100}%` }}
        />
      </div>

      {/* Main Content */}
      <main className="flex-1 flex flex-col md:flex-row overflow-hidden relative">
        {/* Sidebar Navigation */}
        <aside className="w-full md:w-64 bg-gray-50 border-b md:border-b-0 md:border-r border-gray-100 overflow-x-auto md:overflow-y-auto p-3 md:p-4 scrollbar-hide">
          <div className="flex md:flex-col gap-4 md:gap-6 min-w-max md:min-w-0">
            {subjects.map((subject, sIdx) => (
              <div key={subject} className="space-y-2 flex-shrink-0 md:flex-shrink">
                <h3 className={cn(
                  "text-[10px] md:text-xs font-bold uppercase tracking-wider",
                  sIdx === currentSubjectIndex ? "text-blue-600" : "text-gray-400"
                )}>
                  {subject}
                </h3>
                <div className="flex md:grid md:grid-cols-5 gap-1.5 md:gap-2">
                  {questions.filter(q => q.subject === subject).map((q, qIdx) => (
                    <button
                      key={q.id}
                      onClick={() => {
                        setCurrentSubjectIndex(sIdx);
                        setCurrentQuestionIndex(qIdx);
                      }}
                      className={cn(
                        "w-8 h-8 md:w-auto md:aspect-square rounded-md text-[10px] md:text-xs font-bold transition-all flex items-center justify-center",
                        answers[q.id] ? "bg-green-100 text-green-700 border-green-200" : "bg-white text-gray-400 border-gray-200",
                        sIdx === currentSubjectIndex && qIdx === currentQuestionIndex ? "ring-2 ring-blue-600 ring-offset-1" : "border"
                      )}
                    >
                      {qIdx + 1}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </aside>

        {/* Question Area */}
        <section className="flex-1 overflow-y-auto bg-white p-4 sm:p-8 md:p-12">
          <AnimatePresence mode="wait">
            <motion.div
              key={currentQuestion.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="max-w-3xl mx-auto space-y-6 md:space-y-8"
            >
              <div className="space-y-3 md:space-y-4">
                <div className="flex items-center gap-2 text-blue-600 font-bold uppercase tracking-widest text-[10px] md:text-sm">
                  <span>{subjects[currentSubjectIndex]}</span>
                  <span>•</span>
                  <span>Question {currentQuestionIndex + 1} of {subjectQuestions.length}</span>
                </div>
                <h2 className="text-xl md:text-2xl font-semibold text-gray-900 leading-relaxed">
                  {currentQuestion.question}
                </h2>
              </div>

              <div className="grid grid-cols-1 gap-3 md:gap-4">
                {currentQuestion.options.map((option, idx) => (
                  <button
                    key={idx}
                    onClick={() => handleAnswer(currentQuestion.id, option)}
                    className={cn(
                      "flex items-center gap-3 md:gap-4 p-4 md:p-5 rounded-xl border-2 text-left transition-all group",
                      answers[currentQuestion.id] === option 
                        ? "bg-blue-50 border-blue-600 text-blue-900" 
                        : "bg-white border-gray-100 hover:border-blue-200 hover:bg-gray-50"
                    )}
                  >
                    <div className={cn(
                      "w-7 h-7 md:w-8 md:h-8 rounded-lg flex items-center justify-center font-bold text-xs md:text-sm transition-colors flex-shrink-0",
                      answers[currentQuestion.id] === option 
                        ? "bg-blue-600 text-white" 
                        : "bg-gray-100 text-gray-500 group-hover:bg-blue-100 group-hover:text-blue-600"
                    )}>
                      {String.fromCharCode(65 + idx)}
                    </div>
                    <span className="font-medium text-sm md:text-base">{option}</span>
                  </button>
                ))}
              </div>

              <div className="flex justify-between items-center pt-6 md:pt-8 border-t border-gray-100">
                <button
                  onClick={prevQuestion}
                  disabled={currentSubjectIndex === 0 && currentQuestionIndex === 0}
                  className="flex items-center gap-1 md:gap-2 px-4 md:px-6 py-2.5 md:py-3 rounded-xl font-semibold text-gray-600 hover:bg-gray-100 transition-colors disabled:opacity-30 text-sm md:text-base"
                >
                  <ChevronLeft size={18} className="md:w-5 md:h-5" />
                  Previous
                </button>
                <button
                  onClick={nextQuestion}
                  disabled={currentSubjectIndex === subjects.length - 1 && currentQuestionIndex === subjectQuestions.length - 1}
                  className="flex items-center gap-1 md:gap-2 px-6 md:px-8 py-2.5 md:py-3 rounded-xl font-semibold bg-blue-600 text-white hover:bg-blue-700 transition-colors disabled:opacity-30 text-sm md:text-base"
                >
                  Next
                  <ChevronRight size={18} className="md:w-5 md:h-5" />
                </button>
              </div>
            </motion.div>
          </AnimatePresence>
        </section>
      </main>
    </div>
  );
}

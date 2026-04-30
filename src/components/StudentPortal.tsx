import React, { useState, useEffect } from 'react';
import { collection, addDoc, getDocs, query, where, Timestamp } from 'firebase/firestore';
import { db, auth, signInAnonymously } from '../firebase';
import { Student, Question } from '../types';
import { cn } from '../lib/utils';
import { UserPlus, LogIn, Play, ClipboardList, CheckCircle2 } from 'lucide-react';
import TestInterface from './TestInterface';
import { motion, AnimatePresence } from 'motion/react';

export default function StudentPortal() {
  const [step, setStep] = useState<'welcome' | 'register' | 'login' | 'ready' | 'test' | 'completed'>('welcome');
  const [student, setStudent] = useState<Student | null>(null);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Form states
  const [formData, setFormData] = useState({
    name: '',
    class: '',
    motherName: '',
    fatherName: '',
    contactNumber: '',
    place: ''
  });
  const [loginPhone, setLoginPhone] = useState('');
  const [loginCode, setLoginCode] = useState('');

  const ensureAuth = async () => {
    if (!auth.currentUser) {
      try {
        await signInAnonymously(auth);
      } catch (err: any) {
        if (err.code === 'auth/admin-restricted-operation' || err.code === 'auth/operation-not-allowed') {
          throw new Error("Anonymous Authentication is not enabled in Firebase Console. Please enable it in Authentication > Sign-in method.");
        }
        throw err;
      }
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      await ensureAuth();
      
      const normalizedPhone = formData.contactNumber.replace(/\D/g, '').slice(-10);
      if (normalizedPhone.length < 10) {
        setError("Please enter a valid 10-digit phone number.");
        setLoading(false);
        return;
      }

      // Generate a simple 4-digit access code from phone number
      const accessCode = normalizedPhone.slice(-4);
      const studentData = {
        ...formData,
        contactNumber: normalizedPhone,
        accessCode,
        authUid: auth.currentUser?.uid,
        createdAt: Timestamp.now()
      };

      const docRef = await addDoc(collection(db, 'students'), studentData);
      setStudent({ ...studentData, id: docRef.id } as Student);
      setStep('ready');
    } catch (err: any) {
      console.error("Registration error:", err);
      setError(err.message || "Failed to register. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      await ensureAuth();

      const normalizedPhone = loginPhone.replace(/\D/g, '').slice(-10);
      const trimmedCode = loginCode.trim();

      const q = query(
        collection(db, 'students'),
        where('contactNumber', '==', normalizedPhone),
        where('accessCode', '==', trimmedCode)
      );
      const snap = await getDocs(q);
      if (snap.empty) {
        setError("Invalid phone number or access code. Please ensure you are using the 10-digit phone number and the last 4 digits as the access code.");
      } else {
        const studentData = { id: snap.docs[0].id, ...snap.docs[0].data() } as Student;
        
        // Update authUid if it's different (e.g. user logged in from different device/session)
        // This is a simple way to maintain session for the current anonymous user
        // In a real app, you'd want more robust session management
        setStudent(studentData);
        setStep('ready');
      }
    } catch (err) {
      console.error("Login error:", err);
      setError("Login failed. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const startTest = async () => {
    if (!student) return;
    setLoading(true);
    try {
      // Fetch questions for the student's class
      const q = query(collection(db, 'questions'), where('class', '==', student.class));
      const snap = await getDocs(q);
      const allQuestions = snap.docs.map(d => ({ id: d.id, ...d.data() } as Question));

      // Group by subject and pick 10 random from each
      const subjects = Array.from(new Set(allQuestions.map(q => q.subject)));
      const selectedQuestions: Question[] = [];

      subjects.forEach(subject => {
        const subjectQuestions = allQuestions.filter(q => q.subject === subject);
        const shuffled = subjectQuestions.sort(() => 0.5 - Math.random());
        selectedQuestions.push(...shuffled.slice(0, 10));
      });

      if (selectedQuestions.length === 0) {
        setError("No questions found for your class. Please contact admin.");
        return;
      }

      setQuestions(selectedQuestions);
      setStep('test');
    } catch (err) {
      console.error("Error starting test:", err);
      setError("Failed to load questions.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[calc(100vh-4rem)] flex items-start md:items-center justify-center p-4 bg-gray-50 overflow-y-auto">
      <AnimatePresence mode="wait">
        {step === 'welcome' && (
          <motion.div
            key="welcome"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="max-w-md w-full bg-white p-6 md:p-8 rounded-2xl shadow-xl border border-gray-100 text-center space-y-4 md:space-y-6 my-4"
          >
            <div className="w-16 h-16 md:w-20 md:h-20 bg-blue-100 text-blue-600 rounded-full flex items-center justify-center mx-auto">
              <ClipboardList size={32} className="md:w-10 md:h-10" />
            </div>
            <h1 className="text-2xl md:text-3xl font-bold text-gray-900">Admission Portal</h1>
            <p className="text-gray-600">Welcome to Manik Public School, Maniknagar's admission portal. Please register or login to take your test.</p>
            <div className="grid grid-cols-2 gap-4">
              <button
                onClick={() => setStep('register')}
                className="flex flex-col items-center gap-2 p-4 rounded-xl border-2 border-blue-100 hover:border-blue-600 hover:bg-blue-50 transition-all group"
              >
                <UserPlus className="text-blue-600 group-hover:scale-110 transition-transform" />
                <span className="font-semibold text-gray-900">Register</span>
              </button>
              <button
                onClick={() => setStep('login')}
                className="flex flex-col items-center gap-2 p-4 rounded-xl border-2 border-purple-100 hover:border-purple-600 hover:bg-purple-50 transition-all group"
              >
                <LogIn className="text-purple-600 group-hover:scale-110 transition-transform" />
                <span className="font-semibold text-gray-900">Login</span>
              </button>
            </div>
          </motion.div>
        )}

        {step === 'register' && (
          <motion.div
            key="register"
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
            className="max-w-2xl w-full bg-white p-6 md:p-8 rounded-2xl shadow-xl border border-gray-100 my-4"
          >
            <h2 className="text-2xl font-bold mb-6">Student Registration</h2>
            <form onSubmit={handleRegister} className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-6">
              <div className="space-y-2">
                <label className="text-sm font-medium text-gray-700">Full Name</label>
                <input
                  required
                  type="text"
                  value={formData.name}
                  onChange={e => setFormData({ ...formData, name: e.target.value })}
                  className="w-full px-4 py-2 rounded-lg border border-gray-200 focus:ring-2 focus:ring-blue-500 outline-none"
                  placeholder="John Doe"
                />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium text-gray-700">Class Applying For</label>
                <select
                  required
                  value={formData.class}
                  onChange={e => setFormData({ ...formData, class: e.target.value })}
                  className="w-full px-4 py-2 rounded-lg border border-gray-200 focus:ring-2 focus:ring-blue-500 outline-none"
                >
                  <option value="">Select Class</option>
                  {[1, 2, 3, 4, 5, 6, 7, 8, 9].map(c => (
                    <option key={c} value={String(c)}>Class {c}</option>
                  ))}
                  <option value="11 Science">Class 11 Science</option>
                  <option value="11 Commerce">Class 11 Commerce</option>
                </select>
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium text-gray-700">Father's Name</label>
                <input
                  required
                  type="text"
                  value={formData.fatherName}
                  onChange={e => setFormData({ ...formData, fatherName: e.target.value })}
                  className="w-full px-4 py-2 rounded-lg border border-gray-200 focus:ring-2 focus:ring-blue-500 outline-none"
                />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium text-gray-700">Mother's Name</label>
                <input
                  required
                  type="text"
                  value={formData.motherName}
                  onChange={e => setFormData({ ...formData, motherName: e.target.value })}
                  className="w-full px-4 py-2 rounded-lg border border-gray-200 focus:ring-2 focus:ring-blue-500 outline-none"
                />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium text-gray-700">Contact Number</label>
                <input
                  required
                  type="tel"
                  value={formData.contactNumber}
                  onChange={e => setFormData({ ...formData, contactNumber: e.target.value })}
                  className="w-full px-4 py-2 rounded-lg border border-gray-200 focus:ring-2 focus:ring-blue-500 outline-none"
                  placeholder="10 digit mobile number"
                />
                <p className="text-[10px] text-gray-400">Note: Your access code will be the last 4 digits of this number.</p>
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium text-gray-700">Place Details</label>
                <input
                  required
                  type="text"
                  value={formData.place}
                  onChange={e => setFormData({ ...formData, place: e.target.value })}
                  className="w-full px-4 py-2 rounded-lg border border-gray-200 focus:ring-2 focus:ring-blue-500 outline-none"
                  placeholder="City, State"
                />
              </div>
              <div className="md:col-span-2 flex gap-4 pt-4">
                <button
                  type="button"
                  onClick={() => setStep('welcome')}
                  className="flex-1 px-6 py-3 rounded-xl border border-gray-200 font-semibold hover:bg-gray-50 transition-colors"
                >
                  Back
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="flex-1 px-6 py-3 rounded-xl bg-blue-600 text-white font-semibold hover:bg-blue-700 transition-colors disabled:opacity-50"
                >
                  {loading ? "Registering..." : "Register Now"}
                </button>
              </div>
            </form>
          </motion.div>
        )}

        {step === 'login' && (
          <motion.div
            key="login"
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 20 }}
            className="max-w-md w-full bg-white p-6 md:p-8 rounded-2xl shadow-xl border border-gray-100 my-4"
          >
            <div className="text-center space-y-2 mb-6">
              <div className="w-16 h-16 bg-purple-100 text-purple-600 rounded-full flex items-center justify-center mx-auto">
                <LogIn size={32} />
              </div>
              <h2 className="text-2xl font-bold text-gray-900">Student Login</h2>
              <p className="text-gray-500 text-sm">Use your 10-digit phone number and the last 4 digits as access code</p>
            </div>
            <form onSubmit={handleLogin} className="space-y-4 md:space-y-6">
              <div className="space-y-2">
                <label className="text-sm font-medium text-gray-700">Contact Number</label>
                <input
                  required
                  type="tel"
                  value={loginPhone}
                  onChange={e => setLoginPhone(e.target.value)}
                  className="w-full px-4 py-2 rounded-lg border border-gray-200 focus:ring-2 focus:ring-purple-500 outline-none"
                />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium text-gray-700">Access Code (Last 4 digits of phone)</label>
                <div className="relative">
                  <input
                    required
                    type="password"
                    maxLength={4}
                    value={loginCode}
                    onChange={e => setLoginCode(e.target.value)}
                    className="w-full px-4 py-2 rounded-lg border border-gray-200 focus:ring-2 focus:ring-purple-500 outline-none text-center tracking-widest text-2xl"
                    placeholder="••••"
                  />
                </div>
                <p className="text-[10px] text-gray-400 text-center">Note: Your access code was generated during registration.</p>
              </div>
              {error && <p className="text-red-500 text-sm">{error}</p>}
              <div className="flex gap-4">
                <button
                  type="button"
                  onClick={() => setStep('welcome')}
                  className="flex-1 px-6 py-3 rounded-xl border border-gray-200 font-semibold hover:bg-gray-50 transition-colors"
                >
                  Back
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="flex-1 px-6 py-3 rounded-xl bg-purple-600 text-white font-semibold hover:bg-purple-700 transition-colors disabled:opacity-50"
                >
                  {loading ? "Logging in..." : "Login"}
                </button>
              </div>
            </form>
          </motion.div>
        )}

        {step === 'ready' && student && (
          <motion.div
            key="ready"
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="max-w-md w-full bg-white p-6 md:p-8 rounded-2xl shadow-xl border border-gray-100 text-center space-y-4 md:space-y-6 my-4"
          >
            <div className="w-16 h-16 md:w-20 md:h-20 bg-green-100 text-green-600 rounded-full flex items-center justify-center mx-auto">
              <CheckCircle2 size={32} className="md:w-10 md:h-10" />
            </div>
            <h2 className="text-xl md:text-2xl font-bold">Ready to Start?</h2>
            <div className="text-left bg-gray-50 p-4 rounded-xl space-y-2">
              <p><span className="font-medium">Name:</span> {student.name}</p>
              <p><span className="font-medium">Class:</span> {student.class}</p>
              <p className="text-blue-600 font-bold"><span className="text-gray-900 font-medium">Access Code:</span> {student.accessCode}</p>
            </div>
            <div className="bg-blue-50 p-4 rounded-xl text-sm text-blue-700 text-left">
              <p className="font-bold mb-1 text-blue-900">Test Instructions:</p>
              <ul className="list-disc list-inside space-y-1.5">
                <li>The test consists of Multiple Choice Questions (MCQs).</li>
                <li>Questions are categorized by subjects relevant to your class.</li>
                <li>You have exactly <span className="font-bold">60 minutes</span> to complete the test.</li>
                <li>Each correct answer carries <span className="font-bold">1 mark</span>.</li>
                <li>There is <span className="font-bold">no negative marking</span> for incorrect answers.</li>
                <li>Do not refresh the page or close the browser during the test.</li>
                <li>Ensure a stable internet connection before starting.</li>
              </ul>
            </div>
            {error && <p className="text-red-500 text-sm">{error}</p>}
            <button
              onClick={startTest}
              disabled={loading}
              className="w-full flex items-center justify-center gap-2 px-6 py-4 rounded-xl bg-blue-600 text-white font-bold text-lg hover:bg-blue-700 transition-all hover:scale-[1.02] active:scale-[0.98] disabled:opacity-50"
            >
              <Play size={24} />
              {loading ? "Loading Questions..." : "Start Admission Test"}
            </button>
          </motion.div>
        )}

        {step === 'test' && student && (
          <TestInterface
            student={student}
            questions={questions}
            onComplete={() => setStep('completed')}
          />
        )}

        {step === 'completed' && (
          <motion.div
            key="completed"
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="max-w-md w-full bg-white p-6 md:p-8 rounded-2xl shadow-xl border border-gray-100 text-center space-y-4 md:space-y-6 my-4"
          >
            <div className="w-16 h-16 md:w-20 md:h-20 bg-blue-100 text-blue-600 rounded-full flex items-center justify-center mx-auto">
              <CheckCircle2 size={32} className="md:w-10 md:h-10" />
            </div>
            <h2 className="text-2xl md:text-3xl font-bold">Test Submitted!</h2>
            <p className="text-gray-600">Thank you for taking the admission test. Our team will review your performance and get back to you soon.</p>
            <button
              onClick={() => window.location.reload()}
              className="w-full px-6 py-3 rounded-xl bg-gray-900 text-white font-semibold hover:bg-gray-800 transition-colors"
            >
              Return Home
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

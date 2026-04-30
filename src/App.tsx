import React, { useState, useEffect } from 'react';
import { onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword, signOut, User } from 'firebase/auth';
import { auth } from './firebase';
import AdminDashboard from './components/AdminDashboard';
import StudentPortal from './components/StudentPortal';
import { LogIn, LogOut, Shield, User as UserIcon, GraduationCap, Lock } from 'lucide-react';
import { cn } from './lib/utils';
import { motion, AnimatePresence } from 'motion/react';

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState<'student' | 'admin'>('student');
  const [showAdminLogin, setShowAdminLogin] = useState(false);
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [loginError, setLoginError] = useState('');

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setLoading(false);
      // If admin logs in, default to admin view
      if (u?.email === "admin@mps.com" || u?.email === "akashpande1886@gmail.com") {
        setView('admin');
        setShowAdminLogin(false);
      }
    });
    return () => unsubscribe();
  }, []);

  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError('');
    
    const trimmedEmail = adminEmail.trim();
    const trimmedPassword = adminPassword.trim();

    // The user requested admin@mps, but Firebase Auth requires a valid email format.
    // We'll use admin@mps.com internally.
    const email = trimmedEmail === 'admin@mps' ? 'admin@mps.com' : trimmedEmail;

    try {
      await signInWithEmailAndPassword(auth, email, trimmedPassword);
    } catch (error: any) {
      console.error("Login error:", error);
      
      if (error.code === 'auth/operation-not-allowed' || error.code === 'auth/admin-restricted-operation') {
        setLoginError("Email/Password login is not enabled in Firebase Console. Please enable it in Authentication > Sign-in method.");
        return;
      }

      // If user doesn't exist, and it's the requested admin credentials, bootstrap it.
      const isTargetAdmin = email === 'admin@mps.com' && trimmedPassword === 'mps@1886';
      const isUserNotFound = error.code === 'auth/user-not-found' || error.code === 'auth/invalid-credential' || error.code === 'auth/wrong-password';

      if (isTargetAdmin && isUserNotFound) {
        try {
          await createUserWithEmailAndPassword(auth, email, trimmedPassword);
          return;
        } catch (createError) {
          console.error("Bootstrap error:", createError);
        }
      }
      
      setLoginError("Invalid admin credentials. Please check your User ID and Password.");
    }
  };

  const handleLogout = async () => {
    try {
      await signOut(auth);
      setView('student');
    } catch (error) {
      console.error("Logout error:", error);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-screen bg-gray-50">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  const isAdmin = user?.email === "admin@mps.com" || user?.email === "akashpande1886@gmail.com";

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">
      {/* Navigation */}
      <nav className="bg-white border-b border-gray-100 px-6 py-4 sticky top-0 z-40 shadow-sm">
        <div className="max-w-7xl mx-auto flex justify-between items-center">
          <div className="flex items-center gap-3">
            <div className="bg-blue-600 text-white p-2 rounded-xl">
              <GraduationCap size={24} />
            </div>
            <span className="text-xl font-bold text-gray-900">Manik Public School, Maniknagar</span>
          </div>

          <div className="flex items-center gap-4">
            {isAdmin ? (
              <div className="flex items-center gap-4">
                <div className="flex bg-gray-100 p-1 rounded-lg">
                  <button
                    onClick={() => setView('student')}
                    className={cn(
                      "px-4 py-2 rounded-md text-sm font-medium transition-all flex items-center gap-2",
                      view === 'student' ? "bg-white text-blue-600 shadow-sm" : "text-gray-500 hover:text-gray-700"
                    )}
                  >
                    <UserIcon size={16} />
                    Student View
                  </button>
                  <button
                    onClick={() => setView('admin')}
                    className={cn(
                      "px-4 py-2 rounded-md text-sm font-medium transition-all flex items-center gap-2",
                      view === 'admin' ? "bg-white text-purple-600 shadow-sm" : "text-gray-500 hover:text-gray-700"
                    )}
                  >
                    <Shield size={16} />
                    Admin Panel
                  </button>
                </div>
                <button
                  onClick={handleLogout}
                  className="p-2 text-gray-500 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                  title="Logout"
                >
                  <LogOut size={20} />
                </button>
              </div>
            ) : (
              <button
                onClick={() => setShowAdminLogin(true)}
                className="flex items-center gap-2 px-4 py-2 text-gray-500 hover:text-blue-600 hover:bg-blue-50 rounded-lg font-medium transition-all"
              >
                <Shield size={18} />
                Admin
              </button>
            )}
          </div>
        </div>
      </nav>

      {/* Admin Login Modal */}
      <AnimatePresence>
        {showAdminLogin && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-2xl p-8 max-w-md w-full shadow-2xl space-y-6"
            >
              <div className="text-center space-y-2">
                <div className="w-16 h-16 bg-purple-100 text-purple-600 rounded-full flex items-center justify-center mx-auto">
                  <Shield size={32} />
                </div>
                <h2 className="text-2xl font-bold text-gray-900">Admin Login</h2>
                <p className="text-gray-500">Enter your credentials to access the dashboard</p>
              </div>

              <form onSubmit={handleAdminLogin} className="space-y-4">
                <div className="space-y-2">
                  <label className="text-sm font-medium text-gray-700">User ID</label>
                  <div className="relative">
                    <UserIcon className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
                    <input
                      type="text"
                      value={adminEmail}
                      onChange={(e) => setAdminEmail(e.target.value)}
                      className="w-full pl-10 pr-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-purple-500 outline-none"
                      required
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="text-sm font-medium text-gray-700">Password</label>
                  <div className="relative">
                    <Lock className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
                    <input
                      type="password"
                      value={adminPassword}
                      onChange={(e) => setAdminPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full pl-10 pr-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-purple-500 outline-none"
                      required
                    />
                  </div>
                </div>

                {loginError && (
                  <p className="text-sm text-red-600 bg-red-50 p-2 rounded text-center">{loginError}</p>
                )}

                <div className="flex gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowAdminLogin(false)}
                    className="flex-1 px-4 py-2 border border-gray-200 rounded-lg font-semibold hover:bg-gray-50 transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="flex-1 px-4 py-2 bg-purple-600 text-white rounded-lg font-semibold hover:bg-purple-700 transition-colors"
                  >
                    Login
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Main Content */}
      <main className="flex-1 flex flex-col">
        {view === 'admin' && isAdmin ? (
          <AdminDashboard />
        ) : (
          <div className="flex-1 flex items-start md:items-center justify-center p-2 sm:p-6">
            <div className="w-full max-w-4xl">
              <StudentPortal />
            </div>
          </div>
        )}
      </main>

      {/* Footer */}
      <footer className="bg-white border-t border-gray-100 py-8 mt-auto">
        <div className="max-w-7xl mx-auto px-6 text-center text-gray-500 text-sm">
          <p>© 2026 Manik Public School, Maniknagar. All rights reserved.</p>
        </div>
      </footer>
    </div>
  );
}

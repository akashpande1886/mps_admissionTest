import React, { useState, useEffect } from 'react';
import { collection, addDoc, getDocs, query, where, deleteDoc, doc, onSnapshot, orderBy, updateDoc } from 'firebase/firestore';
import { db } from '../firebase';
import Papa from 'papaparse';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts';
import { Upload, Trash2, Users, FileText, BarChart3, CheckCircle2, XCircle, Play, ClipboardList, Download, Edit2 } from 'lucide-react';
import { Question, TestResult, Student } from '../types';
import { cn } from '../lib/utils';
import { motion, AnimatePresence } from 'motion/react';

const COLORS = ['#0088FE', '#00C49F', '#FFBB28', '#FF8042', '#8884d8'];

export default function AdminDashboard() {
  const [questions, setQuestions] = useState<Question[]>([]);
  const [results, setResults] = useState<TestResult[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [isMounted, setIsMounted] = useState(false);
  const [status, setStatus] = useState<{ type: 'success' | 'error', message: string } | null>(null);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const [editingQuestion, setEditingQuestion] = useState<Question | null>(null);
  const [selectedResult, setSelectedResult] = useState<any | null>(null);
  const [expandedClasses, setExpandedClasses] = useState<string[]>([]);
  const [expandedSubjects, setExpandedSubjects] = useState<string[]>([]);

  const [bulkDeleteInfo, setBulkDeleteInfo] = useState<{
    type: 'class' | 'subject';
    className: string;
    subject?: string;
  } | null>(null);

  useEffect(() => {
    if (status) {
      const timer = setTimeout(() => setStatus(null), 5000);
      return () => clearTimeout(timer);
    }
  }, [status]);

  useEffect(() => {
    setIsMounted(true);
    // Real-time listener for questions
    const unsubQuestions = onSnapshot(collection(db, 'questions'), (snap) => {
      setQuestions(snap.docs.map(d => ({ id: d.id, ...d.data() } as Question)));
    });

    // Real-time listener for results
    const unsubResults = onSnapshot(collection(db, 'testResults'), (snap) => {
      const resultsData = snap.docs.map(d => ({ id: d.id, ...d.data() } as TestResult));
      // Sort manually to avoid index requirement
      resultsData.sort((a, b) => {
        const timeA = a.timestamp?.toMillis() || 0;
        const timeB = b.timestamp?.toMillis() || 0;
        return timeB - timeA;
      });
      setResults(resultsData);
      setLoading(false);
    });

    // Real-time listener for students
    const unsubStudents = onSnapshot(collection(db, 'students'), (snap) => {
      setStudents(snap.docs.map(d => ({ id: d.id, ...d.data() } as Student)));
    });

    return () => {
      unsubQuestions();
      unsubResults();
      unsubStudents();
    };
  }, []);

  const getGroupedQuestions = () => {
    const grouped: { [key: string]: { [key: string]: Question[] } } = {};
    questions.forEach(q => {
      if (!grouped[q.class]) grouped[q.class] = {};
      if (!grouped[q.class][q.subject]) grouped[q.class][q.subject] = [];
      grouped[q.class][q.subject].push(q);
    });
    return grouped;
  };

  const toggleClass = (className: string) => {
    setExpandedClasses(prev => 
      prev.includes(className) ? prev.filter(c => c !== className) : [...prev, className]
    );
  };

  const toggleSubject = (subjectKey: string) => {
    setExpandedSubjects(prev => 
      prev.includes(subjectKey) ? prev.filter(s => s !== subjectKey) : [...prev, subjectKey]
    );
  };

  const groupedQuestions = getGroupedQuestions();

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploading(true);
    Papa.parse(file, {
      header: true,
      skipEmptyLines: true,
      complete: async (results) => {
        try {
          const validRows = results.data.filter((row: any) => 
            row.subject && row.class && row.question && row.correctAnswer && row.type
          );

          if (validRows.length === 0) {
            setStatus({ type: 'error', message: "No valid rows found. Please check your CSV format and headers." });
            return;
          }

          const batch = validRows.map(async (row: any) => {
            let className = String(row.class).trim();
            const stream = row.stream ? String(row.stream).trim() : '';
            
            if (className === '11' && stream) {
              className = `11 ${stream.charAt(0).toUpperCase() + stream.slice(1).toLowerCase()}`;
            }

            const questionData = {
              subject: String(row.subject).trim(),
              class: className,
              type: (String(row.type).toLowerCase().trim() === "tf" ? "tf" : "mcq") as "mcq" | "tf",
              question: String(row.question).trim(),
              options: row.options ? String(row.options).split('|').map((o: string) => o.trim()) : [],
              correctAnswer: String(row.correctAnswer).trim(),
              points: parseInt(row.points) || 1
            };
            return addDoc(collection(db, 'questions'), questionData);
          });
          await Promise.all(batch);
          setStatus({ type: 'success', message: `Successfully uploaded ${validRows.length} questions!` });
        } catch (error) {
          console.error("Error uploading questions:", error);
          setStatus({ type: 'error', message: "Failed to upload questions. Check CSV format and headers." });
        } finally {
          setUploading(false);
        }
      }
    });
  };

  const deleteQuestion = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'questions', id));
      setQuestions(questions.filter(q => q.id !== id));
      setStatus({ type: 'success', message: "Question deleted successfully." });
    } catch (error) {
      console.error("Error deleting question:", error);
      setStatus({ type: 'error', message: "Failed to delete question." });
    } finally {
      setDeleteConfirmId(null);
    }
  };

  const updateQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingQuestion) return;

    try {
      const { id, ...data } = editingQuestion;
      await updateDoc(doc(db, 'questions', id), data);
      setStatus({ type: 'success', message: "Question updated successfully." });
      setEditingQuestion(null);
    } catch (error) {
      console.error("Error updating question:", error);
      setStatus({ type: 'error', message: "Failed to update question." });
    }
  };

  const getPerformanceData = () => {
    const subjectScores: Record<string, { total: number, count: number }> = {};
    results.forEach(r => {
      Object.entries(r.scorePerSubject).forEach(([subject, score]) => {
        if (!subjectScores[subject]) subjectScores[subject] = { total: 0, count: 0 };
        subjectScores[subject].total += score as number;
        subjectScores[subject].count += 1;
      });
    });

    return Object.entries(subjectScores).map(([subject, data]) => ({
      subject,
      average: (data.total / data.count).toFixed(2)
    }));
  };

  const getClassDistribution = () => {
    const classes: Record<string, number> = {};
    students.forEach(s => {
      classes[s.class] = (classes[s.class] || 0) + 1;
    });
    return Object.entries(classes).map(([name, value]) => ({ name, value }));
  };

  const downloadStudentReport = (result: any) => {
    const doc = new jsPDF();
    const pageWidth = doc.internal.pageSize.getWidth();

    // Header
    doc.setFillColor(59, 130, 246); // blue-600
    doc.rect(0, 0, pageWidth, 40, 'F');
    
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(22);
    doc.setFont('helvetica', 'bold');
    doc.text('Manik Public School, Maniknagar', pageWidth / 2, 20, { align: 'center' });
    
    doc.setFontSize(14);
    doc.setFont('helvetica', 'normal');
    doc.text('Student Admission Test Report Card', pageWidth / 2, 30, { align: 'center' });

    // Student Details Section
    doc.setTextColor(0, 0, 0);
    doc.setFontSize(12);
    doc.setFont('helvetica', 'bold');
    doc.text('STUDENT INFORMATION', 20, 55);
    
    doc.setDrawColor(229, 231, 235);
    doc.line(20, 58, pageWidth - 20, 58);

    doc.setFont('helvetica', 'normal');
    const details = [
      ['Student Name:', result.studentName, 'Class:', `Class ${result.studentClass}`],
      ['Father\'s Name:', result.studentFatherName || 'N/A', 'Mother\'s Name:', result.studentMotherName || 'N/A'],
      ['Contact:', result.studentContact || 'N/A', 'Place:', result.studentPlace || 'N/A'],
      ['Test Date:', result.timestamp?.toDate ? result.timestamp.toDate().toLocaleDateString() : 'N/A', 'Access Code:', result.accessCode || 'N/A']
    ];

    autoTable(doc, {
      startY: 62,
      body: details,
      theme: 'plain',
      styles: { fontSize: 10, cellPadding: 2 },
      columnStyles: {
        0: { fontStyle: 'bold', cellWidth: 35 },
        1: { cellWidth: 55 },
        2: { fontStyle: 'bold', cellWidth: 35 },
        3: { cellWidth: 55 }
      }
    });

    // Score Summary Section
    const finalY = (doc as any).lastAutoTable.finalY || 100;
    doc.setFont('helvetica', 'bold');
    doc.text('PERFORMANCE SUMMARY', 20, finalY + 15);
    doc.line(20, finalY + 18, pageWidth - 20, finalY + 18);

    const obtained = result.obtainedMarks ?? result.totalScore;
    const total = result.totalMarks ?? 50;
    const percentageNum = (obtained / total) * 100;
    const percentage = percentageNum.toFixed(1);

    let remark = '';
    if (percentageNum >= 90) remark = 'Outstanding Performance';
    else if (percentageNum >= 75) remark = 'Excellent Performance';
    else if (percentageNum >= 60) remark = 'Very Good Performance';
    else if (percentageNum >= 50) remark = 'Good Performance';
    else if (percentageNum >= 40) remark = 'Satisfactory Performance';
    else remark = 'Needs Improvement';

    autoTable(doc, {
      startY: finalY + 22,
      head: [['Metric', 'Value']],
      body: [
        ['Obtained Marks', `${obtained}`],
        ['Total Marks', `${total}`],
        ['Percentage', `${percentage}%`],
        ['Result Status', percentageNum >= 40 ? 'QUALIFIED' : 'NOT QUALIFIED'],
        ['Admission Remark', remark]
      ],
      theme: 'striped',
      headStyles: { fillColor: [59, 130, 246] },
      styles: { fontSize: 10 }
    });

    // Subject Breakdown Section
    const scoreY = (doc as any).lastAutoTable.finalY || 150;
    doc.setFont('helvetica', 'bold');
    doc.text('SUBJECT-WISE BREAKDOWN', 20, scoreY + 15);
    doc.line(20, scoreY + 18, pageWidth - 20, scoreY + 18);

    const subjectData = Object.entries(result.scorePerSubject).map(([subject, score]) => [
      subject.charAt(0).toUpperCase() + subject.slice(1),
      score,
      '10',
      `${((score as number / 10) * 100).toFixed(0)}%`
    ]);

    autoTable(doc, {
      startY: scoreY + 22,
      head: [['Subject', 'Scored', 'Out of', 'Percentage']],
      body: subjectData,
      theme: 'grid',
      headStyles: { fillColor: [75, 85, 99] },
      styles: { fontSize: 10, halign: 'center' },
      columnStyles: { 0: { halign: 'left' } }
    });

    // Question-wise Response Section
    const responseY = (doc as any).lastAutoTable.finalY || 200;
    
    // Check if we need a new page
    const currentY = responseY > 220 ? 20 : responseY + 15;
    if (responseY > 220) {
      doc.addPage();
    }

    doc.setFont('helvetica', 'bold');
    doc.setTextColor(0, 0, 0);
    doc.text('QUESTION-WISE RESPONSE', 20, currentY);
    doc.line(20, currentY + 3, pageWidth - 20, currentY + 3);

    const responseData = Object.entries(result.answers || {}).map(([qId, studentAns], index) => {
      const questionObj = questions.find(q => q.id === qId);
      if (!questionObj) return null;
      
      const isCorrect = studentAns === questionObj.correctAnswer;
      return [
        index + 1,
        questionObj.question,
        studentAns,
        questionObj.correctAnswer,
        isCorrect ? 'CORRECT' : 'INCORRECT'
      ];
    }).filter(row => row !== null);

    autoTable(doc, {
      startY: currentY + 7,
      head: [['#', 'Question', 'Your Answer', 'Correct Answer', 'Status']],
      body: responseData as any[][],
      theme: 'grid',
      headStyles: { fillColor: [59, 130, 246] },
      styles: { fontSize: 8, cellPadding: 2 },
      columnStyles: {
        0: { cellWidth: 10 },
        1: { cellWidth: 80 },
        2: { cellWidth: 35 },
        3: { cellWidth: 35 },
        4: { cellWidth: 20, fontStyle: 'bold' }
      },
      didParseCell: function(data) {
        if (data.section === 'body' && data.column.index === 4) {
          if (data.cell.raw === 'CORRECT') {
            data.cell.styles.textColor = [22, 163, 74]; // green-600
          } else if (data.cell.raw === 'INCORRECT') {
            data.cell.styles.textColor = [220, 38, 38]; // red-600
          }
        }
      }
    });

    // Footer
    const lastY = (doc as any).lastAutoTable.finalY || 250;
    doc.setFontSize(10);
    doc.setFont('helvetica', 'italic');
    doc.setTextColor(107, 114, 128);
    doc.text('This is a computer-generated report card.', pageWidth / 2, lastY + 30, { align: 'center' });
    doc.text('© 2026 Manik Public School, Maniknagar', pageWidth / 2, lastY + 35, { align: 'center' });

    doc.save(`ReportCard_${result.studentName.replace(/\s+/g, '_')}.pdf`);
  };

  const downloadAllResults = () => {
    const allData = results.map(r => {
      const obtained = r.obtainedMarks ?? r.totalScore;
      const total = r.totalMarks ?? 50;
      const percentageNum = (obtained / total) * 100;
      
      let remark = '';
      if (percentageNum >= 90) remark = 'Outstanding Performance';
      else if (percentageNum >= 75) remark = 'Excellent Performance';
      else if (percentageNum >= 60) remark = 'Very Good Performance';
      else if (percentageNum >= 50) remark = 'Good Performance';
      else if (percentageNum >= 40) remark = 'Satisfactory Performance';
      else remark = 'Needs Improvement';

      return {
        'Student Name': r.studentName,
        'Class': r.studentClass,
        'Father Name': r.studentFatherName || 'N/A',
        'Mother Name': r.studentMotherName || 'N/A',
        'Contact': r.studentContact || 'N/A',
        'Place': r.studentPlace || 'N/A',
        'Obtained Marks': obtained,
        'Total Marks': total,
        'Percentage': `${percentageNum.toFixed(1)}%`,
        'Admission Remark': remark,
        'Detailed Responses': Object.entries(r.answers || {}).map(([qId, ans], idx) => {
          const q = questions.find(que => que.id === qId);
          return `Q${idx + 1}: ${ans === q?.correctAnswer ? 'Correct' : 'Incorrect'} (${ans})`;
        }).join(' | '),
        'Date': r.timestamp?.toDate ? r.timestamp.toDate().toLocaleString() : 'N/A'
      };
    });

    const csv = Papa.unparse(allData);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    link.setAttribute('download', `All_Student_Results_${new Date().toLocaleDateString()}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const deleteQuestionsByClass = async (className: string) => {
    setUploading(true);
    try {
      const qToDelete = questions.filter(q => q.class === className);
      const batch = qToDelete.map(q => deleteDoc(doc(db, 'questions', q.id)));
      await Promise.all(batch);
      setStatus({ type: 'success', message: `Successfully deleted all questions for Class ${className}.` });
    } catch (error) {
      console.error("Error deleting class questions:", error);
      setStatus({ type: 'error', message: "Failed to delete questions." });
    } finally {
      setUploading(false);
      setBulkDeleteInfo(null);
    }
  };

  const deleteQuestionsBySubject = async (className: string, subject: string) => {
    setUploading(true);
    try {
      const qToDelete = questions.filter(q => q.class === className && q.subject === subject);
      const batch = qToDelete.map(q => deleteDoc(doc(db, 'questions', q.id)));
      await Promise.all(batch);
      setStatus({ type: 'success', message: `Successfully deleted ${subject} questions for Class ${className}.` });
    } catch (error) {
      console.error("Error deleting subject questions:", error);
      setStatus({ type: 'error', message: "Failed to delete questions." });
    } finally {
      setUploading(false);
      setBulkDeleteInfo(null);
    }
  };

  if (loading) return <div className="flex items-center justify-center h-screen">Loading...</div>;

  return (
    <div className="p-8 max-w-7xl mx-auto space-y-8">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Admin Dashboard</h1>
          <p className="text-gray-500 mt-1">Manage question bank and monitor student performance.</p>
        </div>
        <div className="flex flex-col items-end gap-2">
          {status && (
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              className={cn(
                "px-4 py-2 rounded-lg text-sm font-medium mb-2",
                status.type === 'success' ? "bg-green-100 text-green-700" : "bg-red-100 text-red-700"
              )}
            >
              {status.message}
            </motion.div>
          )}
          <div className="flex gap-2">
            <label className={cn(
              "flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg cursor-pointer hover:bg-blue-700 transition-colors",
              uploading && "opacity-50 cursor-not-allowed"
            )}>
              <Upload size={20} />
              {uploading ? "Uploading..." : "Upload Question Bank (CSV)"}
              <input type="file" accept=".csv" onChange={handleFileUpload} className="hidden" disabled={uploading} />
            </label>
          </div>
          <div className="text-[10px] text-gray-400 text-right">
            CSV Format: subject,class,stream(for class 11),type(mcq/tf),question,options(opt1|opt2),correctAnswer,points
          </div>
        </div>
      </div>

      {/* Edit Question Modal */}
      <AnimatePresence>
        {editingQuestion && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-2xl p-8 max-w-2xl w-full shadow-2xl space-y-6 overflow-y-auto max-h-[90vh]"
            >
              <div className="flex justify-between items-center">
                <h2 className="text-2xl font-bold text-gray-900">Edit Question</h2>
                <button onClick={() => setEditingQuestion(null)} className="p-2 hover:bg-gray-100 rounded-full">
                  <XCircle size={24} className="text-gray-400" />
                </button>
              </div>

              <form onSubmit={updateQuestion} className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-gray-500 uppercase">Subject</label>
                    <input
                      required
                      type="text"
                      value={editingQuestion.subject}
                      onChange={e => setEditingQuestion({ ...editingQuestion, subject: e.target.value })}
                      className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-gray-500 uppercase">Class</label>
                    <input
                      required
                      type="text"
                      value={editingQuestion.class}
                      onChange={e => setEditingQuestion({ ...editingQuestion, class: e.target.value })}
                      className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-gray-500 uppercase">Question</label>
                  <textarea
                    required
                    rows={3}
                    value={editingQuestion.question}
                    onChange={e => setEditingQuestion({ ...editingQuestion, question: e.target.value })}
                    className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-gray-500 uppercase">Type</label>
                    <select
                      value={editingQuestion.type}
                      onChange={e => setEditingQuestion({ ...editingQuestion, type: e.target.value as "mcq" | "tf" })}
                      className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
                    >
                      <option value="mcq">MCQ</option>
                      <option value="tf">True/False</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-gray-500 uppercase">Correct Answer</label>
                    <input
                      required
                      type="text"
                      value={editingQuestion.correctAnswer}
                      onChange={e => setEditingQuestion({ ...editingQuestion, correctAnswer: e.target.value })}
                      className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
                    />
                  </div>
                </div>

                {editingQuestion.type === 'mcq' && (
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-gray-500 uppercase">Options (separated by |)</label>
                    <input
                      type="text"
                      value={editingQuestion.options.join('|')}
                      onChange={e => setEditingQuestion({ ...editingQuestion, options: e.target.value.split('|').map(o => o.trim()) })}
                      className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
                      placeholder="Option 1 | Option 2 | Option 3 | Option 4"
                    />
                  </div>
                )}

                <div className="flex gap-4 pt-4">
                  <button
                    type="button"
                    onClick={() => setEditingQuestion(null)}
                    className="flex-1 px-6 py-3 rounded-xl border border-gray-200 font-semibold hover:bg-gray-50 transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="flex-1 px-6 py-3 rounded-xl bg-blue-600 text-white font-semibold hover:bg-blue-700 transition-colors"
                  >
                    Save Changes
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Student Details Modal */}
      <AnimatePresence>
        {selectedResult && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="bg-white rounded-2xl max-w-2xl w-full shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
            >
              <div className="p-6 border-b border-gray-100 flex justify-between items-center bg-gray-50">
                <h2 className="text-2xl font-bold text-gray-900">Student Performance Analysis</h2>
                <button 
                  onClick={() => setSelectedResult(null)}
                  className="p-2 hover:bg-gray-200 rounded-full transition-colors"
                >
                  <XCircle size={24} className="text-gray-400" />
                </button>
              </div>
              
              <div className="p-8 overflow-y-auto space-y-8">
                {/* Personal Info */}
                <div className="grid grid-cols-2 gap-6">
                  <div className="space-y-1">
                    <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Student Name</p>
                    <p className="text-lg font-bold text-gray-900">{selectedResult.studentName}</p>
                  </div>
                  <div className="space-y-1">
                    <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Class</p>
                    <p className="text-lg font-bold text-gray-900">{selectedResult.studentClass}</p>
                  </div>
                  <div className="space-y-1">
                    <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Father's Name</p>
                    <p className="text-gray-700">{selectedResult.studentFatherName || "N/A"}</p>
                  </div>
                  <div className="space-y-1">
                    <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Mother's Name</p>
                    <p className="text-gray-700">{selectedResult.studentMotherName || "N/A"}</p>
                  </div>
                  <div className="space-y-1">
                    <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Contact</p>
                    <p className="text-gray-700">{selectedResult.studentContact || "N/A"}</p>
                  </div>
                  <div className="space-y-1">
                    <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Place</p>
                    <p className="text-gray-700">{selectedResult.studentPlace || "N/A"}</p>
                  </div>
                </div>

                {/* Score Summary */}
                <div className="bg-blue-50 rounded-2xl p-6 flex items-center justify-between">
                  <div>
                    <p className="text-blue-600 font-semibold mb-1">Overall Performance</p>
                    <div className="flex items-baseline gap-2">
                      <span className="text-4xl font-black text-blue-700">{selectedResult.obtainedMarks ?? selectedResult.totalScore}</span>
                      <span className="text-blue-400 font-bold">/ {selectedResult.totalMarks ?? 50}</span>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="text-blue-600 font-semibold mb-1">Percentage</p>
                    <p className="text-3xl font-black text-blue-700">
                      {(((selectedResult.obtainedMarks ?? selectedResult.totalScore) / (selectedResult.totalMarks ?? 50)) * 100).toFixed(1)}%
                    </p>
                  </div>
                </div>

                {/* Subject Wise Analysis */}
                <div className="space-y-4">
                  <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                    <BarChart3 size={20} className="text-blue-600" />
                    Subject-wise Breakdown
                  </h3>
                  <div className="grid grid-cols-1 gap-3">
                    {Object.entries(selectedResult.scorePerSubject).map(([subject, score]: [string, any]) => (
                      <div key={subject} className="flex items-center gap-4 bg-gray-50 p-4 rounded-xl border border-gray-100">
                        <div className="flex-1">
                          <p className="font-bold text-gray-700 capitalize">{subject}</p>
                          <div className="w-full bg-gray-200 rounded-full h-2 mt-2">
                            <motion.div 
                              initial={{ width: 0 }}
                              animate={{ width: `${(score / 10) * 100}%` }}
                              className={cn(
                                "h-full rounded-full",
                                score >= 8 ? "bg-green-500" : score >= 5 ? "bg-yellow-500" : "bg-red-500"
                              )}
                            />
                          </div>
                        </div>
                        <div className="text-right">
                          <span className="text-lg font-black text-gray-900">{score}</span>
                          <span className="text-xs text-gray-400 ml-1">/ 10</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Detailed Responses */}
                <div className="space-y-4">
                  <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                    <ClipboardList size={20} className="text-blue-600" />
                    Detailed Responses
                  </h3>
                  <div className="space-y-3">
                    {Object.entries(selectedResult.answers || {}).map(([qId, studentAns]) => {
                      const questionObj = questions.find(q => q.id === qId);
                      if (!questionObj) return null;
                      const isCorrect = studentAns === questionObj.correctAnswer;
                      
                      return (
                        <div key={qId} className="p-4 rounded-xl border border-gray-100 bg-white space-y-2 shadow-sm">
                          <div className="flex justify-between items-start gap-4">
                            <p className="text-sm font-bold text-gray-900">{questionObj.question}</p>
                            <span className={cn(
                              "text-[10px] font-black px-2 py-0.5 rounded-full uppercase shrink-0",
                              isCorrect ? "bg-green-100 text-green-700" : "bg-red-100 text-red-700"
                            )}>
                              {isCorrect ? "Correct" : "Incorrect"}
                            </span>
                          </div>
                          <div className="grid grid-cols-2 gap-4 text-xs">
                            <div className="p-2 rounded-lg bg-gray-50">
                              <p className="text-gray-400 font-bold uppercase mb-1">Student Answer</p>
                              <p className={cn("font-bold", isCorrect ? "text-green-600" : "text-red-600")}>{studentAns}</p>
                            </div>
                            <div className="p-2 rounded-lg bg-blue-50">
                              <p className="text-blue-400 font-bold uppercase mb-1">Correct Answer</p>
                              <p className="text-blue-700 font-bold">{questionObj.correctAnswer}</p>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Analysis Recommendation */}
                {(() => {
                  const obtained = selectedResult.obtainedMarks ?? selectedResult.totalScore;
                  const total = selectedResult.totalMarks ?? 50;
                  const percentageNum = (obtained / total) * 100;
                  
                  let remark = '';
                  let colorClass = '';
                  let icon = null;

                  if (percentageNum >= 90) {
                    remark = 'Outstanding performance! The student shows exceptional aptitude across all subjects and is highly recommended for admission.';
                    colorClass = 'bg-green-50 border-green-100 text-green-800';
                    icon = <CheckCircle2 size={20} />;
                  } else if (percentageNum >= 75) {
                    remark = 'Excellent performance! The student shows strong aptitude and is highly recommended for admission.';
                    colorClass = 'bg-green-50 border-green-100 text-green-800';
                    icon = <CheckCircle2 size={20} />;
                  } else if (percentageNum >= 60) {
                    remark = 'Very good performance. The student is well-qualified for admission.';
                    colorClass = 'bg-blue-50 border-blue-100 text-blue-800';
                    icon = <CheckCircle2 size={20} />;
                  } else if (percentageNum >= 50) {
                    remark = 'Good performance. The student is eligible for admission but may need focus in certain areas.';
                    colorClass = 'bg-yellow-50 border-yellow-100 text-yellow-800';
                    icon = <CheckCircle2 size={20} />;
                  } else if (percentageNum >= 40) {
                    remark = 'Satisfactory performance. The student is eligible for admission with additional support.';
                    colorClass = 'bg-yellow-50 border-yellow-100 text-yellow-800';
                    icon = <CheckCircle2 size={20} />;
                  } else {
                    remark = 'Performance is below the required threshold. We recommend a bridge course or re-evaluation after focused study.';
                    colorClass = 'bg-red-50 border-red-100 text-red-800';
                    icon = <XCircle size={20} />;
                  }

                  return (
                    <div className={cn("p-6 rounded-2xl border-2", colorClass)}>
                      <h4 className="font-bold mb-2 flex items-center gap-2">
                        {icon}
                        Admission Recommendation
                      </h4>
                      <p className="text-sm opacity-90">{remark}</p>
                    </div>
                  );
                })()}
              </div>

              <div className="p-6 border-t border-gray-100 bg-gray-50">
                <button
                  onClick={() => setSelectedResult(null)}
                  className="w-full py-3 bg-gray-900 text-white rounded-xl font-bold hover:bg-gray-800 transition-colors"
                >
                  Close Analysis
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Bulk Delete Confirmation Modal */}
      <AnimatePresence>
        {bulkDeleteInfo && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-2xl p-8 max-w-md w-full shadow-2xl space-y-6"
            >
              <div className="text-center space-y-4">
                <div className="w-16 h-16 bg-red-100 text-red-600 rounded-full flex items-center justify-center mx-auto">
                  <Trash2 size={32} />
                </div>
                <h2 className="text-2xl font-bold text-gray-900">Delete Questions?</h2>
                <p className="text-gray-600">
                  Are you sure you want to delete ALL {bulkDeleteInfo.type === 'subject' ? `${bulkDeleteInfo.subject} ` : ''}questions for Class {bulkDeleteInfo.className}? This action cannot be undone.
                </p>
              </div>
              <div className="flex gap-4">
                <button
                  onClick={() => setBulkDeleteInfo(null)}
                  className="flex-1 px-6 py-3 rounded-xl border border-gray-200 font-semibold hover:bg-gray-50 transition-colors"
                  disabled={uploading}
                >
                  Cancel
                </button>
                <button
                  onClick={() => {
                    if (bulkDeleteInfo.type === 'class') {
                      deleteQuestionsByClass(bulkDeleteInfo.className);
                    } else {
                      deleteQuestionsBySubject(bulkDeleteInfo.className, bulkDeleteInfo.subject!);
                    }
                  }}
                  className="flex-1 px-6 py-3 rounded-xl bg-red-600 text-white font-semibold hover:bg-red-700 transition-colors disabled:opacity-50"
                  disabled={uploading}
                >
                  {uploading ? "Deleting..." : "Delete All"}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Delete Confirmation Modal */}
      <AnimatePresence>
        {deleteConfirmId && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-2xl p-8 max-w-md w-full shadow-2xl space-y-6"
            >
              <div className="text-center space-y-4">
                <div className="w-16 h-16 bg-red-100 text-red-600 rounded-full flex items-center justify-center mx-auto">
                  <Trash2 size={32} />
                </div>
                <h2 className="text-2xl font-bold text-gray-900">Delete Question?</h2>
                <p className="text-gray-600">
                  Are you sure you want to delete this question? This action cannot be undone.
                </p>
              </div>
              <div className="flex gap-4">
                <button
                  onClick={() => setDeleteConfirmId(null)}
                  className="flex-1 px-6 py-3 rounded-xl border border-gray-200 font-semibold hover:bg-gray-50 transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={() => deleteQuestion(deleteConfirmId)}
                  className="flex-1 px-6 py-3 rounded-xl bg-red-600 text-white font-semibold hover:bg-red-700 transition-colors"
                >
                  Delete
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100 flex items-center gap-4">
          <div className="p-3 bg-blue-50 text-blue-600 rounded-lg">
            <Users size={24} />
          </div>
          <div>
            <p className="text-sm text-gray-500">Total Students</p>
            <p className="text-2xl font-bold">{students.length}</p>
          </div>
        </div>
        <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100 flex items-center gap-4">
          <div className="p-3 bg-green-50 text-green-600 rounded-lg">
            <FileText size={24} />
          </div>
          <div>
            <p className="text-sm text-gray-500">Total Questions</p>
            <p className="text-2xl font-bold">{questions.length}</p>
          </div>
        </div>
        <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100 flex items-center gap-4">
          <div className="p-3 bg-purple-50 text-purple-600 rounded-lg">
            <CheckCircle2 size={24} />
          </div>
          <div>
            <p className="text-sm text-gray-500">Tests Completed</p>
            <p className="text-2xl font-bold">{results.length}</p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100">
          <h2 className="text-xl font-semibold mb-6 flex items-center gap-2">
            <BarChart3 size={20} className="text-blue-600" />
            Average Score per Subject
          </h2>
          <div className="h-80 w-full min-w-0">
            {isMounted && (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={getPerformanceData()}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="subject" />
                  <YAxis />
                  <Tooltip />
                  <Bar dataKey="average" fill="#3b82f6" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100">
          <h2 className="text-xl font-semibold mb-6 flex items-center gap-2">
            <Users size={20} className="text-purple-600" />
            Student Distribution by Class
          </h2>
          <div className="h-80 w-full min-w-0">
            {isMounted && (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={getClassDistribution()}
                    cx="50%"
                    cy="50%"
                    innerRadius={60}
                    outerRadius={100}
                    paddingAngle={5}
                    dataKey="value"
                  >
                    {getClassDistribution().map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
        <div className="p-6 border-b border-gray-100 flex justify-between items-center bg-gray-50/50">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-blue-100 text-blue-600 rounded-lg">
              <ClipboardList size={20} />
            </div>
            <h2 className="text-xl font-bold text-gray-900">Question Bank</h2>
          </div>
          <span className="px-3 py-1 bg-blue-50 text-blue-700 rounded-full text-sm font-bold">
            {questions.length} Total Questions
          </span>
        </div>
        
        <div className="p-6 space-y-4">
          {Object.keys(groupedQuestions).length === 0 ? (
            <div className="text-center py-12 text-gray-400">
              <FileText size={48} className="mx-auto mb-4 opacity-20" />
              <p>No questions uploaded yet. Use the upload tool above.</p>
            </div>
          ) : (
            Object.entries(groupedQuestions).sort().map(([className, subjects]) => (
              <div key={className} className="border border-gray-100 rounded-xl overflow-hidden">
                <div className="w-full px-6 py-4 bg-gray-50 flex items-center justify-between hover:bg-gray-100 transition-colors group">
                  <button
                    onClick={() => toggleClass(className)}
                    className="flex items-center gap-3 flex-1 text-left"
                  >
                    <div className="flex items-center gap-3">
                      <span className="text-lg font-bold text-gray-900">Class {className}</span>
                      <span className="text-xs font-medium px-2 py-0.5 bg-gray-200 text-gray-600 rounded-full">
                        {Object.values(subjects).flat().length} Questions
                      </span>
                    </div>
                    <motion.div
                      animate={{ rotate: expandedClasses.includes(className) ? 180 : 0 }}
                    >
                      <Play size={16} className="rotate-90 text-gray-400" />
                    </motion.div>
                  </button>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      setBulkDeleteInfo({ type: 'class', className });
                    }}
                    className="p-2 text-red-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-all opacity-0 group-hover:opacity-100"
                    title={`Delete all Class ${className} questions`}
                  >
                    <Trash2 size={18} />
                  </button>
                </div>

                <AnimatePresence>
                  {expandedClasses.includes(className) && (
                    <motion.div
                      initial={{ height: 0 }}
                      animate={{ height: 'auto' }}
                      exit={{ height: 0 }}
                      className="overflow-hidden"
                    >
                      <div className="p-4 space-y-3 bg-white">
                        {Object.entries(subjects).sort().map(([subject, qs]) => {
                          const subjectKey = `${className}-${subject}`;
                          return (
                            <div key={subject} className="border border-gray-50 rounded-lg overflow-hidden group/subject">
                              <div className="w-full px-4 py-3 bg-white flex items-center justify-between hover:bg-gray-50 transition-colors border-l-4 border-blue-500">
                                <button
                                  onClick={() => toggleSubject(subjectKey)}
                                  className="flex items-center gap-2 flex-1 text-left"
                                >
                                  <div className="flex items-center gap-2">
                                    <span className="font-bold text-gray-700 capitalize">{subject}</span>
                                    <span className="text-[10px] font-bold px-1.5 py-0.5 bg-blue-50 text-blue-600 rounded">
                                      {qs.length}
                                    </span>
                                  </div>
                                  <motion.div
                                    animate={{ rotate: expandedSubjects.includes(subjectKey) ? 180 : 0 }}
                                  >
                                    <Play size={12} className="rotate-90 text-gray-300" />
                                  </motion.div>
                                </button>
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setBulkDeleteInfo({ type: 'subject', className, subject });
                                  }}
                                  className="p-1.5 text-red-300 hover:text-red-500 hover:bg-red-50 rounded transition-all opacity-0 group-hover/subject:opacity-100"
                                  title={`Delete all ${subject} questions for Class ${className}`}
                                >
                                  <Trash2 size={14} />
                                </button>
                              </div>

                              <AnimatePresence>
                                {expandedSubjects.includes(subjectKey) && (
                                  <motion.div
                                    initial={{ height: 0 }}
                                    animate={{ height: 'auto' }}
                                    exit={{ height: 0 }}
                                    className="overflow-hidden"
                                  >
                                    <div className="overflow-x-auto">
                                      <table className="w-full text-left text-sm">
                                        <thead className="bg-gray-50 text-gray-500 uppercase text-[10px] font-bold">
                                          <tr>
                                            <th className="px-4 py-2">Question</th>
                                            <th className="px-4 py-2">Type</th>
                                            <th className="px-4 py-2 text-right">Action</th>
                                          </tr>
                                        </thead>
                                        <tbody className="divide-y divide-gray-50">
                                          {qs.map((q) => (
                                            <tr key={q.id} className="hover:bg-blue-50/30 transition-colors">
                                              <td className="px-4 py-3">
                                                <p className="text-gray-900 font-medium line-clamp-1" title={q.question}>
                                                  {q.question}
                                                </p>
                                                <p className="text-[10px] text-gray-400">Ans: {q.correctAnswer}</p>
                                              </td>
                                              <td className="px-4 py-3">
                                                <span className="px-1.5 py-0.5 bg-gray-100 text-gray-500 rounded text-[10px] font-bold uppercase">
                                                  {q.type}
                                                </span>
                                              </td>
                                              <td className="px-4 py-3 text-right">
                                                <div className="flex justify-end gap-2">
                                                  <button
                                                    onClick={() => setEditingQuestion(q)}
                                                    className="text-blue-300 hover:text-blue-600 p-1 transition-colors"
                                                    title="Edit Question"
                                                  >
                                                    <Edit2 size={14} />
                                                  </button>
                                                  <button
                                                    onClick={() => setDeleteConfirmId(q.id)}
                                                    className="text-red-300 hover:text-red-600 p-1 transition-colors"
                                                    title="Delete Question"
                                                  >
                                                    <Trash2 size={14} />
                                                  </button>
                                                </div>
                                              </td>
                                            </tr>
                                          ))}
                                        </tbody>
                                      </table>
                                    </div>
                                  </motion.div>
                                )}
                              </AnimatePresence>
                            </div>
                          );
                        })}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            ))
          )}
        </div>
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
        <div className="p-6 border-b border-gray-100 flex justify-between items-center">
          <h2 className="text-xl font-semibold">Student Results</h2>
          <button
            onClick={downloadAllResults}
            className="flex items-center gap-2 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors text-sm font-medium"
          >
            <Download size={18} />
            Download All Results (CSV)
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead className="bg-gray-50 text-gray-500 text-sm uppercase">
              <tr>
                <th className="px-6 py-4 font-medium">Student Name</th>
                <th className="px-6 py-4 font-medium">Class</th>
                <th className="px-6 py-4 font-medium">Contact</th>
                <th className="px-6 py-4 font-medium">Total Score</th>
                <th className="px-6 py-4 font-medium">Date</th>
                <th className="px-6 py-4 font-medium text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {results.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-6 py-12 text-center text-gray-400">
                    <div className="flex flex-col items-center gap-2">
                      <FileText size={40} className="opacity-20" />
                      <p>No test results recorded yet.</p>
                    </div>
                  </td>
                </tr>
              ) : (
                results.map((result: any) => (
                  <tr key={result.id} className="hover:bg-gray-50 transition-colors">
                    <td className="px-6 py-4">
                      <button 
                        onClick={() => setSelectedResult(result)}
                        className="text-left group"
                      >
                        <div className="font-medium text-gray-900 group-hover:text-blue-600 transition-colors">{result.studentName}</div>
                        <div className="text-xs text-gray-400">Father: {result.studentFatherName || "N/A"}</div>
                      </button>
                    </td>
                    <td className="px-6 py-4 text-gray-600">{result.studentClass}</td>
                    <td className="px-6 py-4 text-gray-600">
                      {result.studentContact || students.find(s => s.id === result.studentId)?.contactNumber || "N/A"}
                    </td>
                    <td className="px-6 py-4">
                      <span className={cn(
                        "px-3 py-1 rounded-full text-sm font-medium",
                        (result.obtainedMarks ?? result.totalScore) >= (result.totalMarks ?? 50) * 0.8 ? "bg-green-100 text-green-700" : 
                        (result.obtainedMarks ?? result.totalScore) >= (result.totalMarks ?? 50) * 0.5 ? "bg-yellow-100 text-yellow-700" : "bg-red-100 text-red-700"
                      )}>
                        {result.obtainedMarks ?? result.totalScore} / {result.totalMarks ?? 50}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-gray-500 text-sm">
                      {result.timestamp?.toDate ? result.timestamp.toDate().toLocaleDateString() : "N/A"}
                    </td>
                    <td className="px-6 py-4 text-right">
                      <button
                        onClick={() => downloadStudentReport(result)}
                        className="p-2 text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                        title="Download PDF Report Card"
                      >
                        <Download size={18} />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

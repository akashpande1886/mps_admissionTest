export interface Question {
  id: string;
  subject: string;
  class: string;
  type: "mcq" | "tf";
  question: string;
  options: string[];
  correctAnswer: string;
  points: number;
}

export interface Student {
  id: string;
  name: string;
  class: string;
  motherName: string;
  fatherName: string;
  contactNumber: string;
  place: string;
  accessCode: string;
}

export interface TestResult {
  id: string;
  studentId: string;
  studentName: string;
  studentClass: string;
  scorePerSubject: Record<string, number>;
  totalScore: number;
  obtainedMarks: number;
  totalMarks: number;
  answers: Record<string, string>;
  timestamp: any;
}

import { NavLink } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import {
  ClipboardList,
  GraduationCap,
  LayoutDashboard,
  ListChecks,
  LogOut,
  Upload,
} from "lucide-react";

const linkClasses = ({ isActive }: { isActive: boolean }) =>
  `flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium whitespace-nowrap transition-colors duration-150 ${
    isActive ? "bg-indigo-50 text-indigo-700" : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
  }`;

export default function Navbar() {
  const { logout, roleHint } = useAuth();

  return (
    <nav className="sticky top-0 z-10 border-b border-slate-200 bg-white/80 backdrop-blur">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
        <div className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-white">
            <GraduationCap className="h-4 w-4" />
          </span>
          <span className="text-base font-semibold tracking-tight text-slate-900">InkGrade</span>
        </div>

        <div className="flex flex-wrap items-center gap-1">
          <NavLink to="/" end className={linkClasses}>
            <LayoutDashboard className="h-4 w-4" />
            Dashboard
          </NavLink>
          {roleHint === "instructor" && (
            <NavLink to="/exams/new" className={linkClasses}>
              <ClipboardList className="h-4 w-4" />
              Create Exam
            </NavLink>
          )}
          <NavLink to="/upload" className={linkClasses}>
            <Upload className="h-4 w-4" />
            Upload Paper
          </NavLink>
          <NavLink to="/review" className={linkClasses}>
            <ListChecks className="h-4 w-4" />
            Review
          </NavLink>
          <NavLink to="/results" className={linkClasses}>
            <ClipboardList className="h-4 w-4" />
            Results
          </NavLink>

          <span className="mx-1 hidden h-5 w-px bg-slate-200 sm:block" />

          <button
            onClick={logout}
            className="flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium text-rose-600 transition-colors duration-150 hover:bg-rose-50"
          >
            <LogOut className="h-4 w-4" />
            Log out
          </button>
        </div>
      </div>
    </nav>
  );
}

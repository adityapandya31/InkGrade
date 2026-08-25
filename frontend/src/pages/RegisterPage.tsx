import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { register } from "../api/auth";
import { getApiErrorMessage } from "../api/client";
import ErrorMessage from "../components/ErrorMessage";
import AuthLayout from "../components/AuthLayout";
import type { UserRole } from "../api/types";
import { GraduationCap, UserPlus } from "lucide-react";

export default function RegisterPage() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<UserRole>("instructor");
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const navigate = useNavigate();

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setIsSubmitting(true);
    try {
      await register(name.trim(), email.trim(), password, role);
      navigate("/login", { state: { justRegistered: true } });
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <AuthLayout>
      <div className="mb-6 flex flex-col items-center gap-2 text-center lg:items-start lg:text-left">
        <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-600 text-white">
          <GraduationCap className="h-5 w-5" />
        </span>
        <h1 className="text-xl font-semibold tracking-tight text-slate-900">InkGrade</h1>
        <p className="text-sm text-slate-500">Create an account</p>
      </div>

      <div className="card card-pad">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="field-label">Name</label>
            <input required value={name} onChange={(e) => setName(e.target.value)} className="input" />
          </div>

          <div>
            <label className="field-label">Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="input"
            />
          </div>

          <div>
            <label className="field-label">Password</label>
            <input
              type="password"
              required
              minLength={1}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="input"
            />
          </div>

          <div>
            <label className="field-label">Role</label>
            <select value={role} onChange={(e) => setRole(e.target.value as UserRole)} className="input">
              <option value="instructor">Instructor</option>
              <option value="ta">TA</option>
            </select>
            <p className="field-hint">
              This is your real, server-recorded role -- unlike the "log in as" picker on the
              login page, this one actually determines what the backend lets you do.
            </p>
          </div>

          {error && <ErrorMessage message={error} />}

          <button type="submit" disabled={isSubmitting} className="btn-primary w-full">
            {isSubmitting ? (
              "Creating account..."
            ) : (
              <>
                <UserPlus className="h-4 w-4" />
                Create account
              </>
            )}
          </button>
        </form>
      </div>

      <p className="mt-4 text-center text-sm text-slate-500 lg:text-left">
        Already have an account?{" "}
        <Link to="/login" className="font-medium text-indigo-600 hover:text-indigo-800">
          Sign in
        </Link>
      </p>
    </AuthLayout>
  );
}

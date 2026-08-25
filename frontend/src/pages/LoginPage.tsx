import { useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { getApiErrorMessage } from "../api/client";
import ErrorMessage from "../components/ErrorMessage";
import AuthLayout from "../components/AuthLayout";
import type { UserRole } from "../api/types";
import { CheckCircle2, GraduationCap, LogIn } from "lucide-react";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [roleHint, setRoleHint] = useState<UserRole>("instructor");
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setIsLoading(true);
    try {
      await login(email, password, roleHint);
      const redirectTo = (location.state as { from?: string } | null)?.from ?? "/";
      navigate(redirectTo, { replace: true });
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <AuthLayout>
      <div className="mb-6 flex flex-col items-center gap-2 text-center lg:items-start lg:text-left">
        <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-600 text-white">
          <GraduationCap className="h-5 w-5" />
        </span>
        <h1 className="text-xl font-semibold tracking-tight text-slate-900">InkGrade</h1>
        <p className="text-sm text-slate-500">Sign in to continue</p>
      </div>

      <div className="card card-pad">
        {(location.state as { justRegistered?: boolean } | null)?.justRegistered && (
          <div className="mb-4 flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
            <CheckCircle2 className="h-4 w-4 flex-shrink-0" />
            Account created -- sign in below.
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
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
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="input"
            />
          </div>

          <div>
            <label className="field-label">Log in as</label>
            <select
              value={roleHint}
              onChange={(e) => setRoleHint(e.target.value as UserRole)}
              className="input"
            >
              <option value="instructor">Instructor</option>
              <option value="ta">TA</option>
            </select>
            <p className="field-hint">
              Only changes which menu items you see -- your account's real permissions are
              always enforced by the server.
            </p>
          </div>

          {error && <ErrorMessage message={error} />}

          <button type="submit" disabled={isLoading} className="btn-primary w-full">
            {isLoading ? (
              "Signing in..."
            ) : (
              <>
                <LogIn className="h-4 w-4" />
                Sign in
              </>
            )}
          </button>
        </form>
      </div>

      <p className="mt-4 text-center text-sm text-slate-500 lg:text-left">
        No account yet?{" "}
        <Link to="/register" className="font-medium text-indigo-600 hover:text-indigo-800">
          Register
        </Link>
      </p>
    </AuthLayout>
  );
}

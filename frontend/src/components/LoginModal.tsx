import React, { useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { Shield, Lock, Mail, Sparkles } from 'lucide-react';

const ROLE_PRESETS = [
  { label: 'Admin', email: 'admin@mindmanthan.in' },
  { label: 'Management Viewer', email: 'viewer@mindmanthan.in' },
  { label: 'Reviewer', email: 'reviewer@mindmanthan.in' },
  { label: 'Sales Owner', email: 'sales@mindmanthan.in' },
  { label: 'Developer', email: 'dev@mindmanthan.in' },
];

export const LoginScreen: React.FC = () => {
  const { login } = useAuth();
  const [email, setEmail] = useState('admin@mindmanthan.in');
  const [password, setPassword] = useState('MindManthan@2026');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await login(email, password);
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Invalid credentials');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F5FF] flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white border border-[#E8E4F3] rounded-2xl shadow-lg p-8 space-y-6">
        <div className="text-center space-y-2">
          <div className="flex justify-center mb-2">
            <img
              src="https://mindmanthansoftwaresolutions.com/images/mindmanthan-logo.svg"
              alt="MindManthan Software Solutions"
              className="h-8 w-auto object-contain"
              onError={(e) => {
                (e.currentTarget as HTMLImageElement).style.display = 'none';
              }}
            />
          </div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#ECE8FF] border border-[#E8E4F3] text-[#6904F2] text-[11px] font-bold uppercase tracking-wider">
            <Sparkles className="w-3.5 h-3.5" /> MindManthan Software Solutions
          </div>
          <h1 className="text-2xl font-extrabold text-[#171525] tracking-tight">
            AI Business Growth Department
          </h1>
          <p className="text-xs text-[#77738C]">
            Sign in with your RBAC role to access the workspace.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="mm-login-email" className="block text-[11px] font-bold uppercase tracking-wider text-[#77738C] mb-1.5">
              Work Email
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-[#77738C] absolute left-3.5 top-3" />
              <input
                id="mm-login-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full pl-10 pr-4 py-2.5 bg-[#F7F5FF] border border-[#E8E4F3] rounded-xl text-sm font-medium text-[#171525] focus:outline-none focus:border-[#7057D9]"
              />
            </div>
          </div>

          <div>
            <label htmlFor="mm-login-password" className="block text-[11px] font-bold uppercase tracking-wider text-[#77738C] mb-1.5">
              Password
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-[#77738C] absolute left-3.5 top-3" />
              <input
                id="mm-login-password"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full pl-10 pr-4 py-2.5 bg-[#F7F5FF] border border-[#E8E4F3] rounded-xl text-sm font-medium text-[#171525] focus:outline-none focus:border-[#7057D9]"
              />
            </div>
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-[#D84F5B]/10 border border-[#D84F5B]/30 text-[#D84F5B] text-xs font-semibold">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 mm-btn-primary text-sm shadow-sm disabled:opacity-60"
          >
            {submitting ? 'Signing in...' : 'Sign In'}
          </button>
        </form>

        <div className="pt-4 border-t border-[#E8E4F3] space-y-2">
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#77738C] uppercase">
            <Shield className="w-3.5 h-3.5 text-[#7057D9]" /> Quick Role Select (Dev)
          </div>
          <div className="flex flex-wrap gap-1.5">
            {ROLE_PRESETS.map((r) => (
              <button
                key={r.email}
                type="button"
                onClick={() => {
                  setEmail(r.email);
                  setPassword('MindManthan@2026');
                }}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition ${
                  email === r.email
                    ? 'bg-[#7057D9] text-white border-[#7057D9]'
                    : 'bg-[#F7F5FF] text-[#171525] border-[#E8E4F3] hover:border-[#7057D9]'
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

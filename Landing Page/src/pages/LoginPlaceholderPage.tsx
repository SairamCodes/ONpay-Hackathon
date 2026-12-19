import { ArrowLeft } from 'lucide-react';
import type { AppRoute } from '../components/Navbar';

export function LoginPlaceholderPage({ onNavigate }: { onNavigate: (r: AppRoute) => void }) {
  return (
    <section className="hero-grid-bg flex min-h-screen items-center justify-center bg-gradient-to-b from-[#000000] via-[#0A1A44] to-[#000000] px-5 pt-20 text-white">
      <div className="w-full max-w-md rounded-3xl border border-[#60A5FA]/30 bg-[#0A1A44]/85 p-8 text-center">
        <span className="text-xs font-bold tracking-widest text-[#60A5FA] uppercase">
          /login
        </span>
        <h1 className="font-display mt-3 text-3xl font-extrabold">Campus Login</h1>
        <p className="mt-2 text-sm text-slate-300">
          Placeholder login page — ready for your Supabase Auth integration.
        </p>

        <button
          type="button"
          onClick={() => onNavigate('/')}
          className="mt-7 inline-flex min-h-[44px] items-center gap-2 rounded-full border border-white/20 bg-white/5 px-5 text-xs font-semibold text-white transition hover:border-[#60A5FA]"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to landing
        </button>
      </div>
    </section>
  );
}

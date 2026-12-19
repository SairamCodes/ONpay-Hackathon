import { ArrowRight, LogOut, ShieldX } from 'lucide-react';
import { useAuth } from '../home/contexts/AuthContext';
import type { UserRole } from '../home/types/onpay';
import type { AppRoute } from './Navbar';

function dashboardForRole(role?: UserRole): AppRoute {
  if (role === 'ADMIN') return '/admin/dashboard';
  return '/home';
}

export function AccessDeniedView({
  requiredRole,
  onNavigate,
}: {
  requiredRole: UserRole;
  onNavigate: (r: AppRoute) => void;
}) {
  const { user, logout } = useAuth();
  const targetDashboard = dashboardForRole(user?.role);

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F4F8FF] dark:bg-[#0B1426] px-5 text-[#172B4D] dark:text-white">
      <div className="w-full max-w-md rounded-3xl border border-rose-200 dark:border-rose-500/30 bg-white dark:bg-[#12203B] p-8 text-center shadow-xl space-y-4">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400">
          <ShieldX className="h-7 w-7" />
        </div>
        <div className="space-y-1.5">
          <span className="inline-block rounded-full bg-rose-100 dark:bg-rose-950/60 px-3 py-0.5 text-[11px] font-bold text-rose-700 dark:text-rose-300">
            HTTP 403 &bull; ACCESS DENIED
          </span>
          <h1 className="text-xl font-extrabold">Unauthorized Portal Access</h1>
          <p className="text-xs sm:text-sm text-[#475569] dark:text-slate-300">
            This workspace requires role <span className="font-bold">{requiredRole}</span>. Your
            authenticated role is <span className="font-bold">{user?.role ?? 'UNKNOWN'}</span>.
          </p>
        </div>

        <div className="flex flex-col gap-2 pt-2">
          <button
            type="button"
            onClick={() => onNavigate(targetDashboard)}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#2563EB] hover:bg-[#173B72] px-4 py-2.5 text-xs font-bold text-white cursor-pointer"
          >
            Go to My Authorized Dashboard
            <ArrowRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={async () => {
              await logout();
              onNavigate('/');
            }}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-[#DCEBFF] dark:border-[#1E355E] px-4 py-2.5 text-xs font-semibold text-[#475569] dark:text-slate-300 hover:bg-[#F4F8FF] dark:hover:bg-[#182B4D] cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </div>
    </div>
  );
}

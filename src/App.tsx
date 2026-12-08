import { useEffect, useState, useCallback } from 'react';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import {
  LayoutDashboard,
  Plane,
  ClipboardList,
  Ticket,
  Clock,
  Wallet,
  Bell,
  User,
  LogOut,
  Users,
  Building2,
  BarChart3,
  Settings,
  Menu,
  X,
  FileCheck2,
  CreditCard,
  Layers,
} from 'lucide-react';
import { apiFetch } from './lib/api.ts';
import { auth, getMissingFirebaseEnvVars, testFirestoreConnection } from './lib/firebase.ts';
import { isEmailRegistrationInProgress, resolveCurrentPortalUser } from './services/firebasePortal.ts';
import type { PortalNotification, PortalUser, StaffPermissionKey } from './types/portal.ts';
import { LoginView } from './components/auth/LoginView.tsx';
import { AgentDashboard } from './components/agent/AgentDashboard.tsx';
import { AvailableGroupsView } from './components/agent/AvailableGroupsView.tsx';
import { AgentBookingsView } from './components/agent/AgentBookingsView.tsx';
import { BookingConfirmationView } from './components/agent/BookingConfirmationView.tsx';
import { BookingDetailsView } from './components/agent/BookingDetailsView.tsx';
import { AgentLedgerView } from './components/agent/AgentLedgerView.tsx';
import { NotificationsView, AgentProfileView } from './components/agent/NotificationsAndProfile.tsx';
import { AdminOverview } from './components/admin/AdminOverview.tsx';
import { AdminGroupsView, AdminFlightsView, AdminAirlinesView } from './components/admin/AdminInventoryView.tsx';
import { AdminAgentsView } from './components/admin/AdminAgentsView.tsx';
import { AdminBookingsView } from './components/admin/AdminBookingsView.tsx';
import {
  AdminTicketsView,
  AdminPaymentsAndLedgerView,
  AdminReportsView,
  AdminSettingsView,
} from './components/admin/AdminFinanceAndSettings.tsx';

export default function App() {
  const [initializing, setInitializing] = useState(true);
  const [missingEnvVars] = useState<string[]>(() => getMissingFirebaseEnvVars());
  const [firebaseReady, setFirebaseReady] = useState<boolean>(true);
  const [firebaseError, setFirebaseError] = useState<string | null>(null);
  const [portalSettings, setPortalSettings] = useState<Record<string, string>>({});
  const [user, setUser] = useState<PortalUser | null>(null);
  const [pendingGoogleProfile, setPendingGoogleProfile] = useState<{ email: string; name: string } | null>(null);

  const [activeRoute, setActiveRoute] = useState<string>('dashboard');
  const [selectedBookingId, setSelectedBookingId] = useState<string | null>(null);
  const [adminInspectBookingId, setAdminInspectBookingId] = useState<string | null>(null);
  const [unreadNotifications, setUnreadNotifications] = useState<number>(0);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const refreshSystemInfo = useCallback(async () => {
    try {
      const sys = await apiFetch<{
        mode: 'firebase';
        settings: Record<string, string>;
      }>('/system/info');
      setPortalSettings(sys.settings);
    } catch {
      // Ignore transient errors
    }
  }, []);

  const refreshNotificationsCount = useCallback(async () => {
    if (!auth.currentUser) return;
    try {
      const res = await apiFetch<{ notifications: PortalNotification[] }>('/notifications');
      setUnreadNotifications(res.notifications.filter((n) => !n.is_read).length);
    } catch {
      // Ignore
    }
  }, []);

  const restoreSession = useCallback(async () => {
    try {
      const conn = await testFirestoreConnection();
      setFirebaseReady(conn.ok);
      setFirebaseError(conn.error);
      await refreshSystemInfo();

      if (!auth.currentUser) {
        setUser(null);
        return;
      }

      const resolved = await resolveCurrentPortalUser();
      if (!resolved) {
        setPendingGoogleProfile({
          email: auth.currentUser.email || '',
          name: auth.currentUser.displayName || '',
        });
        setUser(null);
        return;
      }

      setPendingGoogleProfile(null);
      setUser(resolved);
      setActiveRoute((prev) =>
        prev === 'dashboard' || prev === 'admin-overview'
          ? resolved.role === 'agent'
            ? 'dashboard'
            : 'admin-overview'
          : prev
      );
      await refreshSystemInfo();
      await refreshNotificationsCount();
    } catch (err: any) {
      setFirebaseError(err?.message || 'Unable to verify Firebase session.');
      setUser(null);
    } finally {
      setInitializing(false);
    }
  }, [refreshSystemInfo, refreshNotificationsCount]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (isEmailRegistrationInProgress()) {
        return;
      }
      if (!fbUser) {
        setUser(null);
        setPendingGoogleProfile(null);
        await refreshSystemInfo();
        setInitializing(false);
        return;
      }
      await restoreSession();
    });
    return () => unsub();
  }, [restoreSession, refreshSystemInfo]);

  const handleAuthenticated = async (loggedUser: PortalUser) => {
    setPendingGoogleProfile(null);
    setUser(loggedUser);
    setSelectedBookingId(null);
    setAdminInspectBookingId(null);
    setActiveRoute(loggedUser.role === 'agent' ? 'dashboard' : 'admin-overview');
    await refreshSystemInfo();
    await refreshNotificationsCount();
  };

  const handleLogout = async () => {
    await signOut(auth).catch(() => {});
    setUser(null);
    setPendingGoogleProfile(null);
    setSelectedBookingId(null);
    setAdminInspectBookingId(null);
    setMobileMenuOpen(false);
  };

  const navigate = (route: string) => {
    setActiveRoute(route);
    setSelectedBookingId(null);
    setAdminInspectBookingId(null);
    setMobileMenuOpen(false);
  };

  const openAgentBooking = (bookingId: string) => {
    setSelectedBookingId(bookingId);
    setActiveRoute('booking-detail');
  };

  const openBookingConfirmation = (bookingId: string) => {
    setSelectedBookingId(bookingId);
    setActiveRoute('booking-confirmation');
  };

  const openAdminInspectBooking = (bookingId: string) => {
    setAdminInspectBookingId(bookingId);
    setActiveRoute('admin-bookings');
  };

  if (initializing) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center text-xs font-semibold text-[#1E3E62]">
        Initializing Sajjad Zarif Group Ticketing Portal (Firebase)...
      </div>
    );
  }

  if (!user) {
    return (
      <LoginView
        missingEnvVars={missingEnvVars}
        firebaseReady={firebaseReady}
        firebaseError={firebaseError}
        pendingGoogleProfile={pendingGoogleProfile}
        onCancelGoogleOnboarding={handleLogout}
        onAuthenticated={handleAuthenticated}
      />
    );
  }

  const isAdmin = user.role === 'super_admin' || user.role === 'staff_admin';
  const hasPerm = (perm?: StaffPermissionKey): boolean => {
    if (!perm || user.role === 'super_admin') return true;
    if (user.role === 'staff_admin') return Boolean(user.staffPermissions?.[perm]);
    return false;
  };

  const agentNav = [
    { id: 'dashboard', label: 'Dashboard', Icon: LayoutDashboard },
    { id: 'groups', label: 'Available Groups', Icon: Plane },
    { id: 'my-bookings', label: 'My Bookings', Icon: ClipboardList },
    { id: 'confirmed-tickets', label: 'Confirmed Tickets', Icon: Ticket },
    { id: 'expired-bookings', label: 'Expired Bookings', Icon: Clock },
    { id: 'ledger', label: 'Payments & Ledger', Icon: Wallet },
    { id: 'notifications', label: 'Notifications', Icon: Bell, badge: unreadNotifications },
    { id: 'profile', label: 'My Profile', Icon: User },
  ];

  const allAdminNav: Array<{ id: string; label: string; Icon: typeof LayoutDashboard; perm?: StaffPermissionKey }> = [
    { id: 'admin-overview', label: 'Overview', Icon: LayoutDashboard },
    { id: 'admin-groups', label: 'Manage Groups', Icon: Layers, perm: 'manage_groups' },
    { id: 'admin-flights', label: 'Manage Flights', Icon: Plane, perm: 'manage_flights' },
    { id: 'admin-airlines', label: 'Manage Airlines', Icon: Building2, perm: 'manage_airlines' },
    { id: 'admin-agents', label: 'Manage Agents', Icon: Users, perm: 'manage_agents' },
    { id: 'admin-bookings', label: 'All Bookings', Icon: ClipboardList, perm: 'manage_bookings' },
    { id: 'admin-pending', label: 'Pending Bookings', Icon: Clock, perm: 'manage_bookings' },
    { id: 'admin-confirmed', label: 'Confirmed Bookings', Icon: FileCheck2, perm: 'manage_bookings' },
    { id: 'admin-tickets', label: 'Ticket Management', Icon: Ticket, perm: 'manage_tickets' },
    { id: 'admin-payments', label: 'Payments', Icon: CreditCard, perm: 'manage_payments' },
    { id: 'admin-ledger', label: 'Agent Ledger', Icon: Wallet, perm: 'manage_payments' },
    { id: 'admin-reports', label: 'Reports', Icon: BarChart3, perm: 'view_reports' },
    { id: 'admin-settings', label: 'Settings', Icon: Settings, perm: 'manage_settings' },
  ];

  const navItems = isAdmin ? allAdminNav.filter((item) => hasPerm(item.perm)) : agentNav;
  const activeLabel =
    activeRoute === 'booking-confirmation'
      ? 'Booking Confirmation'
      : activeRoute === 'booking-detail'
      ? 'Booking Details'
      : navItems.find((n) => n.id === activeRoute)?.label || 'Portal';

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex">
      {/* Mobile Sidebar Backdrop */}
      {mobileMenuOpen && (
        <div
          onClick={() => setMobileMenuOpen(false)}
          className="fixed inset-0 z-30 bg-[#0B192C]/50 lg:hidden no-print"
        />
      )}

      {/* Left Sidebar Rail */}
      <aside
        className={`no-print fixed lg:static inset-y-0 left-0 z-40 w-[240px] bg-[#0B192C] text-white flex flex-col border-r border-[#1E3E62] transition-transform duration-200 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="px-4 py-4 border-b border-[#1E3E62] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded bg-[#10B981] flex items-center justify-center text-white shrink-0">
              <Plane className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="font-display font-bold text-xs tracking-wide truncate">SAJJAD ZARIF</div>
              <div className="text-[10px] text-[#94A3B8] tracking-wider uppercase truncate">
                Group Ticketing Portal
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden p-1 rounded hover:bg-white/10"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-0.5">
          {navItems.map((item) => {
            const Icon = item.Icon;
            const isActive =
              activeRoute === item.id ||
              ((activeRoute === 'booking-detail' || activeRoute === 'booking-confirmation') &&
                item.id === 'my-bookings');
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigate(item.id)}
                className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  isActive
                    ? 'bg-[#1E3E62] text-white font-semibold'
                    : 'text-[#CBD5E1] hover:bg-[#1E3E62]/50 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-2.5 truncate">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                {'badge' in item && typeof item.badge === 'number' && item.badge > 0 && (
                  <span className="px-1.5 py-0.5 rounded bg-[#10B981] text-white text-[10px] font-mono font-bold">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-[#1E3E62]">
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded text-xs font-medium text-[#FCA5A5] hover:bg-white/10 cursor-pointer"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            <span>Logout</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="no-print bg-white border-b border-[#E2E8F0] px-4 sm:px-6 py-3 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation"
              className="lg:hidden p-1.5 rounded border border-[#CBD5E1] text-[#0B192C]"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <div className="text-[11px] text-[#64748B] truncate">
                {isAdmin ? 'Admin Operations Console' : user.agencyName || 'Travel Agent Portal'}
              </div>
              <h1 className="font-display text-sm sm:text-base font-bold text-[#0B192C] truncate">
                {activeLabel}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="text-right hidden md:block">
              <div className="text-xs font-semibold text-[#0B192C] whitespace-nowrap">{user.fullName}</div>
              <div className="text-[11px] text-[#64748B] uppercase whitespace-nowrap">
                {user.role.replace('_', ' ')}
              </div>
            </div>
            {!isAdmin && (
              <button
                type="button"
                onClick={() => navigate('notifications')}
                className="relative p-2 rounded border border-[#CBD5E1] text-[#1E3E62] hover:bg-[#F1F5F9] cursor-pointer"
                aria-label="Notifications"
              >
                <Bell className="w-4 h-4" />
                {unreadNotifications > 0 && (
                  <span className="absolute -top-1 -right-1 px-1 min-w-[16px] h-4 rounded bg-[#10B981] text-white text-[10px] font-mono font-bold flex items-center justify-center">
                    {unreadNotifications}
                  </span>
                )}
              </button>
            )}
          </div>
        </header>

        {/* Main Workspace Canvas */}
        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto">
          {/* Agent Views */}
          {!isAdmin && activeRoute === 'dashboard' && (
            <AgentDashboard
              user={user}
              onNavigate={navigate}
              onOpenBooking={openAgentBooking}
            />
          )}
          {!isAdmin && activeRoute === 'groups' && (
            <AvailableGroupsView
              user={user}
              portalSettings={portalSettings}
              onBookingCreated={(id) => {
                refreshNotificationsCount();
                openBookingConfirmation(id);
              }}
            />
          )}
          {!isAdmin && activeRoute === 'my-bookings' && (
            <AgentBookingsView
              initialStatusFilter="ALL"
              title="My Bookings"
              subtitle="Track all agency group reservations, live expiry countdowns, and balances."
              onOpenBooking={openAgentBooking}
            />
          )}
          {!isAdmin && activeRoute === 'confirmed-tickets' && (
            <AgentBookingsView
              initialStatusFilter="confirmed_or_ticketed"
              title="Confirmed & Ticketed Reservations"
              subtitle="Bookings with confirmed allocations or uploaded airline-issued e-tickets."
              onOpenBooking={openAgentBooking}
            />
          )}
          {!isAdmin && activeRoute === 'expired-bookings' && (
            <AgentBookingsView
              initialStatusFilter="expired"
              title="Expired Bookings"
              subtitle="Reservations whose pending payment window elapsed and seats were released."
              onOpenBooking={openAgentBooking}
            />
          )}
          {!isAdmin && activeRoute === 'booking-confirmation' && selectedBookingId && (
            <BookingConfirmationView
              bookingId={selectedBookingId}
              portalSettings={portalSettings}
              onViewFullDetails={(id) => openAgentBooking(id)}
              onBackToGroups={() => navigate('groups')}
              onGoToMyBookings={() => navigate('my-bookings')}
            />
          )}
          {!isAdmin && activeRoute === 'booking-detail' && selectedBookingId && (
            <BookingDetailsView
              bookingId={selectedBookingId}
              portalSettings={portalSettings}
              onBack={() => navigate('my-bookings')}
            />
          )}
          {!isAdmin && activeRoute === 'ledger' && <AgentLedgerView />}
          {!isAdmin && activeRoute === 'notifications' && (
            <NotificationsView
              onOpenBooking={openAgentBooking}
              onUnreadUpdated={refreshNotificationsCount}
            />
          )}
          {!isAdmin && activeRoute === 'profile' && (
            <AgentProfileView user={user} onProfileUpdated={restoreSession} />
          )}

          {/* Admin Views */}
          {isAdmin && activeRoute === 'admin-overview' && (
            <AdminOverview
              onNavigate={navigate}
              onInspectBooking={openAdminInspectBooking}
            />
          )}
          {isAdmin && activeRoute === 'admin-groups' && <AdminGroupsView />}
          {isAdmin && activeRoute === 'admin-flights' && <AdminFlightsView />}
          {isAdmin && activeRoute === 'admin-airlines' && <AdminAirlinesView />}
          {isAdmin && activeRoute === 'admin-agents' && <AdminAgentsView />}
          {isAdmin && activeRoute === 'admin-bookings' && (
            <AdminBookingsView
              initialStatus="ALL"
              title="All Bookings"
              subtitle="Complete reservation directory across all travel agencies."
              externalInspectBookingId={adminInspectBookingId}
              onClearExternalInspect={() => setAdminInspectBookingId(null)}
            />
          )}
          {isAdmin && activeRoute === 'admin-pending' && (
            <AdminBookingsView
              initialStatus="pending"
              title="Pending Bookings"
              subtitle="Active temporary holds awaiting deposit confirmation or expiry."
              externalInspectBookingId={adminInspectBookingId}
              onClearExternalInspect={() => setAdminInspectBookingId(null)}
            />
          )}
          {isAdmin && activeRoute === 'admin-confirmed' && (
            <AdminBookingsView
              initialStatus="confirmed"
              title="Confirmed Bookings"
              subtitle="Confirmed group reservations ready for airline PNR & e-ticket issuance."
              externalInspectBookingId={adminInspectBookingId}
              onClearExternalInspect={() => setAdminInspectBookingId(null)}
            />
          )}
          {isAdmin && activeRoute === 'admin-tickets' && <AdminTicketsView />}
          {isAdmin && activeRoute === 'admin-payments' && (
            <AdminPaymentsAndLedgerView mode="payments" />
          )}
          {isAdmin && activeRoute === 'admin-ledger' && (
            <AdminPaymentsAndLedgerView mode="ledger" />
          )}
          {isAdmin && activeRoute === 'admin-reports' && <AdminReportsView />}
          {isAdmin && activeRoute === 'admin-settings' && (
            <AdminSettingsView
              currentUserRole={user.role}
              missingEnvVars={missingEnvVars}
              onSaved={refreshSystemInfo}
            />
          )}
        </main>
      </div>
    </div>
  );
}

import { useEffect, useState } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import { AdminConsolePage } from './components/AdminConsolePage';
import { AdminLoginPage } from './components/AdminLoginPage';
import { AuthPage } from './components/AuthPage';
import { LandingPage } from './components/LandingPage';
import { UserDashboard } from './components/UserDashboard';
import { auth } from './lib/firebase';
import {
  claimPendingCreditsForUser,
  getUserProfile,
  subscribeUserProfile,
  syncBootstrapAdminIfNeeded,
} from './lib/store';
import { LegalPage } from './components/LegalPage';
import { useLiveCoinPrices } from './lib/prices';
import type { PublicUser } from './shared/types';

type AppRoute =
  | 'landing'
  | 'auth'
  | 'dashboard'
  | 'admin-login'
  | 'admin-console'
  | 'terms'
  | 'privacy';

function resolveRouteFromPath(
  pathname: string,
  user: PublicUser | null,
  needsOnboarding: boolean
): AppRoute {
  if (pathname === '/terms') return 'terms';
  if (pathname === '/privacy') return 'privacy';
  if (pathname === '/admin') {
    return user?.role === 'admin' ? 'admin-console' : 'admin-login';
  }
  if (pathname === '/auth') {
    if (user) return user.role === 'admin' ? 'admin-console' : 'dashboard';
    return 'auth';
  }
  if (pathname === '/dashboard') {
    if (!user) return 'auth';
    return 'dashboard';
  }
  if (needsOnboarding && (pathname === '/dashboard' || pathname === '/auth')) {
    return 'auth';
  }
  return 'landing';
}

export default function App() {
  useLiveCoinPrices();
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [user, setUser] = useState<PublicUser | null>(null);
  const [needsUsernameClaim, setNeedsUsernameClaim] = useState(false);
  const [needsEmailVerification, setNeedsEmailVerification] = useState(false);
  const [sessionChecked, setSessionChecked] = useState(false);
  const [authInitialMode, setAuthInitialMode] = useState<'login' | 'register'>('login');
  const [route, setRoute] = useState<AppRoute>(() =>
    resolveRouteFromPath(window.location.pathname, null, false)
  );

  const navigate = (nextRoute: AppRoute, path: string) => {
    setRoute(nextRoute);
    if (window.location.pathname !== path) {
      window.history.pushState({}, '', path);
    }
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  };

  const syncAuthUser = async (fbUser: User | null) => {
    setFirebaseUser(fbUser);
    if (!fbUser) {
      setUser(null);
      setNeedsUsernameClaim(false);
      setNeedsEmailVerification(false);
      setRoute(resolveRouteFromPath(window.location.pathname, null, false));
      setSessionChecked(true);
      return;
    }

    const normalizedEmail = (fbUser.email || '').trim().toLowerCase();
    const isAdminEmail =
      normalizedEmail === 'thehindustanigamerboy@gmail.com';
    const otpVerifiedInSession =
      sessionStorage.getItem('swiftmm_otp_verified_email') === normalizedEmail;

    // Strict email_verified requirement remains enforced for the bootstrap admin email
    if (isAdminEmail && !fbUser.emailVerified) {
      setUser(null);
      setNeedsUsernameClaim(false);
      setNeedsEmailVerification(true);
      setRoute(
        window.location.pathname === '/admin' ? 'admin-login' : 'auth'
      );
      setSessionChecked(true);
      return;
    }

    try {
      const profile = await getUserProfile(fbUser.uid);
      if (profile) {
        setNeedsEmailVerification(false);
        const synced = await syncBootstrapAdminIfNeeded(profile);
        await claimPendingCreditsForUser(synced.id, synced.username.toLowerCase());
        setUser(synced);
        setNeedsUsernameClaim(false);
        setRoute((prev) => {
          const path = window.location.pathname;
          if (path === '/admin') {
            return synced.role === 'admin' ? 'admin-console' : 'admin-login';
          }
          if (path === '/auth' || prev === 'auth') {
            return synced.role === 'admin' ? 'admin-console' : 'dashboard';
          }
          if (prev === 'admin-login') {
            return synced.role === 'admin' ? 'admin-console' : 'admin-login';
          }
          return resolveRouteFromPath(path, synced, false);
        });
      } else if (fbUser.emailVerified || otpVerifiedInSession) {
        setNeedsEmailVerification(false);
        setUser(null);
        setNeedsUsernameClaim(true);
        setRoute(window.location.pathname === '/admin' ? 'admin-login' : 'auth');
      } else {
        setUser(null);
        setNeedsUsernameClaim(false);
        setNeedsEmailVerification(true);
        setRoute(window.location.pathname === '/admin' ? 'admin-login' : 'auth');
      }
    } catch {
      setUser(null);
    } finally {
      setSessionChecked(true);
    }
  };

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (fbUser) => {
      void syncAuthUser(fbUser);
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!user?.id) return;
    return subscribeUserProfile(user.id, (liveProfile) => {
      if (!liveProfile) return;
      setUser(liveProfile);
      setRoute((prev) => {
        if (prev === 'admin-console' && liveProfile.role !== 'admin') {
          if (window.location.pathname === '/admin') {
            window.history.replaceState({}, '', '/dashboard');
          }
          return 'dashboard';
        }
        return prev;
      });
    });
  }, [user?.id]);

  useEffect(() => {
    const onPopState = () => {
      setRoute(
        resolveRouteFromPath(
          window.location.pathname,
          user,
          needsUsernameClaim || needsEmailVerification
        )
      );
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [user, needsUsernameClaim, needsEmailVerification]);

  const handleProfileReady = (nextUser: PublicUser, target?: 'admin' | 'dashboard') => {
    setUser(nextUser);
    setNeedsUsernameClaim(false);
    setNeedsEmailVerification(false);
    if (target === 'admin' || (target !== 'dashboard' && nextUser.role === 'admin' && route === 'admin-login')) {
      navigate('admin-console', '/admin');
    } else if (nextUser.role === 'admin' && window.location.pathname === '/admin') {
      navigate('admin-console', '/admin');
    } else {
      navigate('dashboard', '/dashboard');
    }
  };

  const handleSignOut = async () => {
    await signOut(auth).catch(() => {});
    setFirebaseUser(null);
    setUser(null);
    setNeedsUsernameClaim(false);
    setNeedsEmailVerification(false);
    navigate('landing', '/');
  };

  if (
    !sessionChecked &&
    (window.location.pathname === '/dashboard' ||
      window.location.pathname === '/admin' ||
      window.location.pathname === '/auth')
  ) {
    return (
      <div className="min-h-screen bg-[#050505] text-[#F2F7F4] flex items-center justify-center text-xs text-[#8C9B8F]">
        Restoring Swift MM cloud session...
      </div>
    );
  }

  if (route === 'auth') {
    return (
      <AuthPage
        initialMode={authInitialMode}
        firebaseUser={firebaseUser}
        needsUsernameClaim={needsUsernameClaim}
        needsEmailVerification={needsEmailVerification}
        onReloadAuth={() => syncAuthUser(auth.currentUser)}
        onProfileReady={(u) => handleProfileReady(u, 'dashboard')}
        onSignOut={handleSignOut}
        onBackHome={() => navigate('landing', '/')}
      />
    );
  }

  if (route === 'admin-login') {
    return (
      <AdminLoginPage
        firebaseUser={firebaseUser}
        currentProfile={user}
        needsUsernameClaim={needsUsernameClaim}
        needsEmailVerification={needsEmailVerification}
        onReloadAuth={() => syncAuthUser(auth.currentUser)}
        onSuccess={(u) => handleProfileReady(u, 'admin')}
        onSignOut={handleSignOut}
        onBackHome={() => navigate('landing', '/')}
      />
    );
  }

  if (route === 'dashboard' && user) {
    return (
      <UserDashboard
        user={user}
        onUserUpdated={setUser}
        onSignOut={handleSignOut}
        onBackHome={() => navigate('landing', '/')}
        onGoAdmin={
          user.role === 'admin'
            ? () => navigate('admin-console', '/admin')
            : undefined
        }
      />
    );
  }

  if (route === 'admin-console' && user && user.role === 'admin') {
    return (
      <AdminConsolePage
        admin={user}
        onSignOut={handleSignOut}
        onBackHome={() => navigate('landing', '/')}
        onGoDashboard={() => navigate('dashboard', '/dashboard')}
      />
    );
  }

  if (route === 'terms' || route === 'privacy') {
    return (
      <LegalPage
        initialDoc={route}
        onBackHome={() => navigate('landing', '/')}
      />
    );
  }

  return (
    <LandingPage
      user={user}
      onGoAuth={(mode = 'login') => {
        setAuthInitialMode(mode);
        navigate('auth', '/auth');
      }}
      onGoDashboard={() => navigate('dashboard', '/dashboard')}
      onGoAdmin={() =>
        navigate(user?.role === 'admin' ? 'admin-console' : 'admin-login', '/admin')
      }
      onGoLegal={(doc: 'terms' | 'privacy') => navigate(doc, `/${doc}`)}
    />
  );
}

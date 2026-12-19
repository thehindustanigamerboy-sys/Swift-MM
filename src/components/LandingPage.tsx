import { useEffect, useRef, useState } from 'react';
import {
  ArrowUpRight,
  CheckCheck,
  Clock,
  Layers,
  Minus,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  Wallet,
  Zap,
} from 'lucide-react';
import { COIN_LIST, type CoinId } from '../shared/coins';
import type { PublicUser } from '../shared/types';
import { CoinLogo } from './CoinLogo';
import { DiscordInviteButton, SwiftLogoMark } from './SwiftBrand';

interface LandingPageProps {
  user: PublicUser | null;
  onGoAuth: (mode?: 'login' | 'register') => void;
  onGoDashboard: () => void;
  onGoAdmin: () => void;
  onGoLegal?: (doc: 'terms' | 'privacy') => void;
}

const FAQS = [
  {
    q: 'What is SWIFT?',
    a: 'SWIFT is an automated cryptocurrency escrow platform that protects both buyers and sellers during peer-to-peer digital trades. Funds are held safely until both sides confirm obligations are met.',
  },
  {
    q: 'How does creating a deal work?',
    a: 'Select your desired cryptocurrency, add your counterparty by username or share a deal invite code, confirm Sending and Receiving roles, and fund the deal. Once trade terms are complete, funds release automatically.',
  },
  {
    q: 'What coins are supported?',
    a: 'SWIFT currently supports Bitcoin (BTC), Ethereum (ETH), Solana (SOL), Litecoin (LTC), USDT (BSC / BEP20), and USDT (Polygon) with direct on-chain verification.',
  },
  {
    q: 'What happens if something goes wrong?',
    a: 'Either participant on a funded deal can open a dispute inside the deal room or open a support ticket. Escrowed funds remain protected until the trade issue is resolved.',
  },
  {
    q: 'How fast are deals completed?',
    a: 'Most deals complete in under 15 minutes thanks to automated on-chain confirmation checks, role confirmation locks, and instant SWIFT wallet settlements.',
  },
];

// Slow fade-up scroll animation wrapper
function ScrollFadeSection({
  children,
  className = '',
  delay = 0,
}: {
  children: React.ReactNode;
  className?: string;
  delay?: number;
}) {
  const [isVisible, setIsVisible] = useState(false);
  const domRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            setIsVisible(true);
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12, rootMargin: '0px 0px -40px 0px' }
    );
    const currentEl = domRef.current;
    if (currentEl) {
      observer.observe(currentEl);
    }
    return () => {
      if (currentEl) {
        observer.unobserve(currentEl);
      }
    };
  }, []);

  return (
    <div
      ref={domRef}
      className={`transition-all duration-1000 ease-out transform ${
        isVisible
          ? 'opacity-100 translate-y-0 scale-100'
          : 'opacity-0 translate-y-8 scale-[0.98]'
      } ${className}`}
      style={{ transitionDelay: `${delay}ms` }}
    >
      {children}
    </div>
  );
}

// Wide vertical emerald spectrum columns matching the reference hero and bottom CTA bands
const SPECTRUM_HEIGHTS = [
  26, 44, 68, 36, 56, 84, 48, 30, 62, 90, 42, 70, 88, 50, 34, 64, 82, 46, 72, 32,
];

function SpectrumFloor({ opacity = 1 }: { opacity?: number }) {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-0 bottom-0 h-56 overflow-hidden"
      style={{ opacity }}
    >
      <div className="absolute -bottom-16 left-1/2 -translate-x-1/2 w-full max-w-[1600px] h-[280px] rounded-full bg-white/[0.03] blur-[130px]" />
      <div className="absolute inset-0 flex items-end">
        {SPECTRUM_HEIGHTS.map((heightPct, idx) => (
          <div
            key={idx}
            className="flex-1"
            style={{
              height: `${heightPct}%`,
              background:
                'linear-gradient(to top, rgba(255, 255, 255, 0.045) 0%, rgba(255, 255, 255, 0.015) 55%, rgba(255, 255, 255, 0.003) 86%, transparent 100%)',
              borderTop: '1px solid rgba(255, 255, 255, 0.04)',
            }}
          />
        ))}
      </div>
      <div className="absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-[#050505] to-transparent" />
    </div>
  );
}

const PREVIEW_BANNER_COLS = [26, 44, 66, 34, 74, 52, 32, 60, 82, 42, 64, 34];

function SwiftDashboardMockup({ idPrefix = 'hero' }: { idPrefix?: string }) {
  const greenGradId = `${idPrefix}MockGreenFill`;
  const redGradId = `${idPrefix}MockRedFill`;
  const greenLine =
    'M 24 130 C 80 130, 110 96, 170 96 C 230 96, 260 72, 320 72 C 380 72, 420 46, 480 46 C 540 46, 580 24, 650 24 C 690 24, 720 34, 760 56';
  const greenArea = `${greenLine} L 760 142 L 24 142 Z`;
  const redLine =
    'M 24 136 C 80 136, 120 120, 180 120 C 240 120, 280 104, 340 104 C 400 104, 440 90, 500 90 C 560 90, 600 76, 660 76 C 700 76, 730 86, 760 98';
  const redArea = `${redLine} L 760 142 L 24 142 Z`;

  return (
    <div className="rounded-2xl border border-[#1E1E1E] bg-[#0A0A0A] shadow-[0_32px_100px_rgba(0,0,0,0.85)] overflow-hidden w-full">
      {/* Top Preview Nav */}
      <div className="px-5 py-3 border-b border-[#1A1A1A] bg-[#080808] flex items-center justify-between gap-3">
        <div className="flex items-center gap-5">
          <div className="flex items-center gap-2 text-xs font-bold text-white shrink-0">
            <SwiftLogoMark size={18} />
            <span>SWIFT</span>
          </div>
          <div className="hidden sm:flex items-center gap-4 text-[11px]">
            <span className="text-white font-medium border-b-2 border-[#7CEB7E] pb-1">
              Dashboard
            </span>
            <span className="text-[#737373]">Deals</span>
            <span className="text-[#737373]">Support</span>
          </div>
        </div>
        <div className="flex items-center gap-3 text-xs text-[#9EA8A0]">
          <DiscordInviteButton className="!p-0 text-[#8C968E]" />
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#121212] border border-[#242424]">
            <span className="w-4 h-4 rounded-full bg-[#2B2B2B] inline-block" />
            <span className="text-[11px] text-white font-medium">John Doe</span>
          </span>
        </div>
      </div>

      {/* Mini Banner + 4 KPI Tiles */}
      <div className="relative px-5 pt-4 pb-3 border-b border-[#1A1A1A] overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 flex items-end opacity-40"
        >
          {PREVIEW_BANNER_COLS.map((h, i) => (
            <div
              key={i}
              className="flex-1"
              style={{
                height: `${h}%`,
                background:
                  'linear-gradient(to top, rgba(255,255,255,0.06), rgba(255,255,255,0.015) 70%, transparent)',
              }}
            />
          ))}
        </div>

        <div className="relative z-10 flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-sm sm:text-base font-bold text-white tracking-tight">
              Welcome Back, John
            </div>
            <div className="text-[11px] text-[#7E8980]">
              View your current details and whats going on
            </div>
          </div>
          <div className="hidden sm:flex items-center gap-2">
            <div className="px-2.5 py-1 rounded-md border border-[#1E1E1E] bg-[#0C0C0C] text-[10px] text-[#7A847C] inline-flex items-center gap-1.5">
              <Search className="w-2.5 h-2.5" />
              <span>Search</span>
            </div>
            <div className="px-2.5 py-1 rounded-md border border-[#1E1E1E] bg-[#0C0C0C] text-[10px] text-[#A9B3AB]">
              Last 7 days
            </div>
          </div>
        </div>

        <div className="relative z-10 grid grid-cols-2 sm:grid-cols-4 gap-2.5 mt-3.5">
          {[
            { label: 'Total Deals Completed', val: '2664', pct: '↑ 74.5%' },
            { label: 'Total USD Value Dealt', val: '$14,899', pct: '↑ 74.5%' },
            { label: 'Avg. Deal Length', val: '1.4 Days', pct: '↑ 74.5%' },
            { label: 'Deals in Progress', val: '2664', pct: '↑ 74.5%' },
          ].map((stat) => (
            <div
              key={stat.label}
              className="rounded-lg border border-[#1E1E1E] bg-[#080808]/95 px-3 py-2.5"
            >
              <div className="text-[10px] text-[#7E8980] truncate">{stat.label}</div>
              <div className="mt-1.5 flex items-baseline justify-between gap-1">
                <span className="text-xs sm:text-sm font-bold text-white tabular-nums">
                  {stat.val}
                </span>
                <span className="text-[10px] text-[#7CEB7E] font-medium tabular-nums">
                  {stat.pct}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Mini Area Chart */}
      <div className="p-5 bg-[#080808]">
        <div className="flex items-center justify-between gap-2 mb-2">
          <div>
            <div className="text-xs font-semibold text-white">
              Completed Deals
            </div>
            <div className="text-[10px] text-[#7E8980]">
              View your current details and whats going on
            </div>
          </div>
          <div className="flex items-center gap-4 text-[10px] text-[#7E8980]">
            <span className="text-[#7CEB7E] flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-[#7CEB7E] inline-block" />
              Completed Deals
            </span>
            <span className="text-[#F87171] flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-[#F87171] inline-block" />
              Avg. Deal Length
            </span>
          </div>
        </div>

        <svg viewBox="0 0 760 155" className="w-full h-auto max-h-[280px]">
          <defs>
            <linearGradient id={greenGradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#7CEB7E" stopOpacity="0.32" />
              <stop offset="100%" stopColor="#7CEB7E" stopOpacity="0.01" />
            </linearGradient>
            <linearGradient id={redGradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#EF4444" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#EF4444" stopOpacity="0.01" />
            </linearGradient>
          </defs>
          {[
            { y: 24, v: '80' },
            { y: 52, v: '60' },
            { y: 80, v: '40' },
            { y: 108, v: '20' },
            { y: 136, v: '0' },
          ].map((row) => (
            <g key={row.v}>
              <line
                x1="24"
                y1={row.y}
                x2="760"
                y2={row.y}
                stroke="#1E1E1E"
                strokeDasharray="3 3"
              />
              <text x="4" y={row.y + 3} fill="#737373" fontSize="9" fontFamily="monospace">
                {row.v}
              </text>
            </g>
          ))}
          <path d={greenArea} fill={`url(#${greenGradId})`} />
          <path d={greenLine} fill="none" stroke="#7CEB7E" strokeWidth="1.8" />
          <path d={redArea} fill={`url(#${redGradId})`} />
          <path d={redLine} fill="none" stroke="#EF4444" strokeWidth="1.5" />

          {/* Vertical marker and date tooltip like reference image */}
          <line
            x1="520"
            y1="20"
            x2="520"
            y2="136"
            stroke="#7CEB7E"
            strokeDasharray="2 2"
            strokeOpacity="0.3"
          />
          <circle cx="520" cy="46" r="3" fill="#7CEB7E" />
          <circle cx="520" cy="90" r="3" fill="#EF4444" />
          <g transform="translate(510, 14)">
            <rect x="0" y="0" width="88" height="26" rx="4" fill="#0C0C0C" stroke="#242424" />
            <circle cx="8" cy="8" r="2" fill="#7CEB7E" />
            <text x="14" y="11" fill="#C5D0C7" fontSize="8" fontFamily="sans-serif">80 February 8</text>
            <circle cx="8" cy="18" r="2" fill="#EF4444" />
            <text x="14" y="21" fill="#C5D0C7" fontSize="8" fontFamily="sans-serif">1.2D February 8</text>
          </g>
        </svg>
      </div>
    </div>
  );
}

export function LandingPage({
  user,
  onGoAuth,
  onGoDashboard,
  onGoAdmin,
  onGoLegal,
}: LandingPageProps) {
  const [openFaq, setOpenFaq] = useState<number | null>(null);
  const [selectedCoin, setSelectedCoin] = useState<CoinId>('BTC');

  const primaryAction = () => {
    if (!user) {
      onGoAuth('register');
      return;
    }
    onGoDashboard();
  };

  return (
    <div className="min-h-screen bg-[#050505] text-[#F2F7F4] flex flex-col overflow-x-hidden">
      {/* Top Navbar */}
      <header className="sticky top-0 z-40 border-b border-[#1A1A1A] bg-[#050505]/95 backdrop-blur-md">
        <div className="w-full px-6 sm:px-8 lg:px-12 xl:px-16 h-16 flex items-center justify-between gap-6">
          <div className="flex items-center gap-8 h-full">
            <a
              href="#top"
              className="flex items-center gap-2.5 text-base font-bold tracking-tight text-white whitespace-nowrap shrink-0"
            >
              <SwiftLogoMark size={22} />
              <span>SWIFT</span>
            </a>

            <nav className="hidden md:flex items-center gap-7 text-xs font-medium text-[#8C968E] h-full">
              <a
                href="#top"
                className="h-full inline-flex items-center text-white border-b-2 border-[#7CEB7E] whitespace-nowrap shrink-0"
              >
                Home
              </a>
              <a
                href="#how-it-works"
                className="h-full inline-flex items-center hover:text-white transition-colors whitespace-nowrap shrink-0"
              >
                How it works
              </a>
              <a
                href="#features"
                className="h-full inline-flex items-center hover:text-white transition-colors whitespace-nowrap shrink-0"
              >
                Features
              </a>
              <a
                href="#coins"
                className="h-full inline-flex items-center hover:text-white transition-colors whitespace-nowrap shrink-0"
              >
                Supported Coins
              </a>
              <a
                href="#faq"
                className="h-full inline-flex items-center hover:text-white transition-colors whitespace-nowrap shrink-0"
              >
                FAQ
              </a>
            </nav>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {user ? (
              <>
                {user.role === 'admin' && (
                  <button
                    type="button"
                    onClick={onGoAdmin}
                    className="px-3.5 py-2 text-xs font-semibold rounded-md border border-[#1E2A20] bg-[#0D130E] text-[#7CEB7E] hover:bg-[#142217] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Admin Console
                  </button>
                )}
                <button
                  type="button"
                  onClick={onGoDashboard}
                  className="px-4 py-2 text-xs font-bold rounded-md bg-[#7CEB7E] text-[#051208] hover:bg-[#91F393] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Open Dashboard
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => onGoAuth('login')}
                  className="px-4 py-2 text-xs font-semibold rounded-md border border-[#232924] bg-[#141714] text-white hover:border-[#343E35] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Log in
                </button>
                <button
                  type="button"
                  onClick={() => onGoAuth('register')}
                  className="px-4 py-2 text-xs font-bold rounded-md bg-[#7CEB7E] text-[#051208] hover:bg-[#91F393] shadow-[0_0_20px_rgba(124,235,126,0.22)] transition-all whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Sign up
                </button>
              </>
            )}
            <DiscordInviteButton />
          </div>
        </div>
      </header>

      <main id="top" className="flex-1">
        {/* ==================== HERO SECTION ==================== */}
        <section className="relative pt-12 pb-16 lg:pt-16 lg:pb-24 overflow-hidden w-full border-b border-[#141414]">
          <SpectrumFloor />

          <div className="relative z-10 w-full px-6 sm:px-8 lg:px-12 xl:px-16">
            <div className="grid grid-cols-1 lg:grid-cols-12 items-center gap-10 lg:gap-10 xl:gap-14">
              {/* Left Copy: scales cleanly and stays vertically balanced against the dashboard preview */}
              <div className="lg:col-span-5 space-y-6 lg:space-y-7">
                <div className="flex items-center gap-3">
                  <img
                    src="/assets/aistudio/image_3b88337f.png"
                    alt="Trusted user profiles"
                    className="h-8 w-auto object-contain shrink-0"
                  />
                  <div className="text-xs leading-tight">
                    <div className="text-[#8C968E]">Trusted by</div>
                    <div className="text-white font-semibold tabular-nums">
                      10,000+ users
                    </div>
                  </div>
                </div>

                <h1 className="text-4xl sm:text-5xl lg:text-[50px] xl:text-[60px] 2xl:text-[66px] font-bold tracking-tight leading-[1.06] text-white [text-wrap:balance]">
                  Secure Crypto <span className="text-[#A5AEA7]">Deals</span>
                  <br />
                  with Automated Escrow
                </h1>

                <p className="text-sm sm:text-base text-[#8C968E] leading-relaxed max-w-xl">
                  Automate your deals with step-by-step escrow designed to protect both parties from payment to release.
                </p>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <button
                    type="button"
                    onClick={primaryAction}
                    className="inline-flex items-center gap-2 px-6 py-3 rounded-md bg-[#7CEB7E] text-[#051208] font-bold text-xs sm:text-sm hover:bg-[#91F393] shadow-[0_0_24px_rgba(124,235,126,0.28)] transition-all whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Create Deal
                    <ArrowUpRight className="w-4 h-4" />
                  </button>
                  <a
                    href="#how-it-works"
                    className="inline-flex items-center gap-2 px-6 py-3 rounded-md border border-[#242A24] bg-[#161916]/95 text-[#E5ECE8] font-semibold text-xs sm:text-sm hover:border-[#39423A] hover:text-white transition-colors whitespace-nowrap shrink-0"
                  >
                    How it works
                    <ArrowUpRight className="w-4 h-4 text-[#8C968E]" />
                  </a>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-5 pt-6 border-t border-[#1A1A1A]">
                  <div>
                    <div className="text-xl sm:text-2xl font-bold text-white tabular-nums tracking-tight">
                      $1.5M+
                    </div>
                    <div className="text-xs text-[#8C968E] mt-0.5">
                      Volume Secured
                    </div>
                  </div>
                  <div>
                    <div className="text-xl sm:text-2xl font-bold text-white tabular-nums tracking-tight">
                      24/7
                    </div>
                    <div className="text-xs text-[#8C968E] mt-0.5">Automated</div>
                  </div>
                  <div>
                    <div className="text-xl sm:text-2xl font-bold text-white tabular-nums tracking-tight">
                      &lt;15min
                    </div>
                    <div className="text-xs text-[#8C968E] mt-0.5">
                      Avg Deal Time
                    </div>
                  </div>
                  <div>
                    <div className="text-xl sm:text-2xl font-bold text-white tabular-nums tracking-tight">
                      +100,000
                    </div>
                    <div className="text-xs text-[#8C968E] mt-0.5">
                      Transactions Secured
                    </div>
                  </div>
                </div>
              </div>

              {/* Right Column: full-width responsive dashboard preview */}
              <div className="lg:col-span-7 min-w-0 w-full">
                <SwiftDashboardMockup idPrefix="hero" />
              </div>
            </div>
          </div>
        </section>

        {/* ==================== HOW IT WORKS (WITH SLOW FADE-UP SCROLL ANIMATION) ==================== */}
        <ScrollFadeSection>
          <section id="how-it-works" className="py-20">
            <div className="w-full px-6 sm:px-8 lg:px-12 xl:px-16 space-y-12">
              <div className="text-center space-y-2">
                <p className="text-xs font-medium text-[#8C968E]">How it works</p>
                <h2 className="text-3xl sm:text-4xl font-bold text-white tracking-tight">
                  Clear, fast, and simple
                </h2>
              </div>

              {/* 4 Step Visual Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                {/* Step 1: Create a deal */}
                <div className="rounded-xl border border-[#1E1E1E] bg-[#0A0A0A] overflow-hidden flex flex-col">
                  <div className="h-48 xl:h-52 p-5 bg-gradient-to-b from-[#111111] to-[#0A0A0A] border-b border-[#1A1A1A] flex flex-col justify-center gap-2">
                    <div className="rounded-md border border-[#222222] bg-[#121212] px-2.5 py-1.5 flex items-center gap-2 text-[10px] text-white">
                      <CoinLogo coin="BTC" size={14} />
                      <span>Bitcoin</span>
                    </div>
                    <div className="rounded-md border border-[#282828] bg-[#151515] px-2.5 py-1.5 flex items-center justify-between text-[10px] text-white">
                      <span className="flex items-center gap-2">
                        <CoinLogo coin="ETH" size={14} />
                        <span>Ethereum</span>
                      </span>
                      <span className="w-2.5 h-2.5 rounded-full bg-[#7CEB7E] inline-block" />
                    </div>
                    <div className="rounded-md border border-[#222222] bg-[#121212] px-2.5 py-1.5 flex items-center justify-between text-[10px]">
                      <span className="text-[#7E8980]">Enter Amount</span>
                      <span className="font-mono text-white font-semibold">$100.00</span>
                    </div>
                    <div className="rounded-md border border-[#222222] bg-[#121212] px-2.5 py-1.5 flex items-center justify-between text-[10px]">
                      <span className="text-[#7E8980] inline-flex items-center gap-1">
                        <Search className="w-2.5 h-2.5" /> Find party
                      </span>
                      <span className="text-white font-medium">@trader</span>
                    </div>
                  </div>
                  <div className="p-5 space-y-1.5">
                    <h3 className="text-sm font-bold text-white">Create a deal</h3>
                    <p className="text-xs text-[#8C968E] leading-relaxed">
                      Create a deal through your dash. Select currency, amount, and other party.
                    </p>
                  </div>
                </div>

                {/* Step 2: Deposit to Escrow */}
                <div className="rounded-xl border border-[#1E1E1E] bg-[#0A0A0A] overflow-hidden flex flex-col">
                  <div className="relative h-48 xl:h-52 p-5 bg-gradient-to-b from-[#111111] to-[#0A0A0A] border-b border-[#1A1A1A] flex flex-col items-center justify-center overflow-hidden">
                    <div className="absolute top-6 w-28 h-28 rounded-full bg-white/[0.04] blur-2xl" />
                    <div className="relative flex flex-col items-center">
                      <div className="mb-[-6px] z-10 rounded-full ring-4 ring-[#0C0C0C]">
                        <CoinLogo coin="BTC" size={26} />
                      </div>
                      <div className="w-24 h-16 rounded-xl border border-[#2A2A2A] bg-gradient-to-b from-[#171717] to-[#0C0C0C] flex items-center justify-center shadow-[0_12px_28px_rgba(0,0,0,0.65)]">
                        <div className="w-8 h-8 rounded-lg bg-[#141414] border border-[#2E2E2E] flex items-center justify-center text-[#7CEB7E]">
                          <ShieldCheck className="w-4 h-4" />
                        </div>
                      </div>
                    </div>
                  </div>
                  <div className="p-5 space-y-1.5">
                    <h3 className="text-sm font-bold text-white">Deposit to Escrow</h3>
                    <p className="text-xs text-[#8C968E] leading-relaxed">
                      Sender deposits crypto to our secure escrow wallet, confirming transaction.
                    </p>
                  </div>
                </div>

                {/* Step 3: Complete the Trade */}
                <div className="rounded-xl border border-[#1E1E1E] bg-[#0A0A0A] overflow-hidden flex flex-col">
                  <div className="relative h-48 xl:h-52 p-5 bg-gradient-to-b from-[#111111] to-[#0A0A0A] border-b border-[#1A1A1A] flex items-center justify-center overflow-hidden">
                    <div className="absolute w-28 h-28 rounded-full bg-white/[0.04] blur-2xl" />
                    <div className="relative flex items-center gap-3">
                      <div className="w-9 h-9 rounded-full border border-[#2A2A2A] bg-[#141414] flex items-center justify-center text-xs font-bold text-white">
                        A
                      </div>
                      <div className="w-12 h-12 rounded-2xl border border-[#2E2E2E] bg-[#141414] flex items-center justify-center text-[#7CEB7E] shadow-[0_0_24px_rgba(0,0,0,0.6)]">
                        <CheckCheck className="w-5 h-5" />
                      </div>
                      <div className="w-9 h-9 rounded-full border border-[#2A2A2A] bg-[#141414] flex items-center justify-center text-xs font-bold text-white">
                        B
                      </div>
                    </div>
                  </div>
                  <div className="p-5 space-y-1.5">
                    <h3 className="text-sm font-bold text-white">Complete the Trade</h3>
                    <p className="text-xs text-[#8C968E] leading-relaxed">
                      Both parties fulfill obligations. Receiver confirms they&apos;ve received amount.
                    </p>
                  </div>
                </div>

                {/* Step 4: Funds Released */}
                <div className="rounded-xl border border-[#1E1E1E] bg-[#0A0A0A] overflow-hidden flex flex-col">
                  <div className="relative h-48 xl:h-52 p-5 bg-gradient-to-b from-[#111111] to-[#0A0A0A] border-b border-[#1A1A1A] flex items-center justify-center overflow-hidden">
                    <div className="absolute w-32 h-28 rounded-full bg-white/[0.04] blur-2xl" />
                    <div className="relative flex flex-col items-center gap-2">
                      <div className="flex items-center gap-2">
                        <CoinLogo coin="SOL" size={20} />
                        <CoinLogo coin="USDT_BEP20" size={22} />
                        <CoinLogo coin="ETH" size={20} />
                      </div>
                      <div className="w-24 h-12 rounded-xl border border-[#2A2A2A] bg-gradient-to-b from-[#171717] to-[#0C0C0C] flex items-center justify-center">
                        <Wallet className="w-5 h-5 text-[#7CEB7E]" />
                      </div>
                    </div>
                  </div>
                  <div className="p-5 space-y-1.5">
                    <h3 className="text-sm font-bold text-white">Funds Released</h3>
                    <p className="text-xs text-[#8C968E] leading-relaxed">
                      Once both users confirm, we release the crypto to the receiver, deal complete!
                    </p>
                  </div>
                </div>
              </div>

              {/* 4 Bottom Feature Highlights */}
              <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6 pt-2">
                {[
                  {
                    title: 'Automated Escrow',
                    desc: 'Funds stay in escrow until both sides finish the deal. No manual handling, no extra risk.',
                  },
                  {
                    title: 'Step-by-Step Flow',
                    desc: 'Every part of the deal is guided, from payment to release. No confusion, no skipped steps.',
                  },
                  {
                    title: 'Fast Transactions',
                    desc: 'Deals usually complete in minutes, with instant payment detection and quick confirmations.',
                  },
                  {
                    title: 'Multi-Coin & Stablecoin Support',
                    desc: 'Trade using major cryptocurrencies like BTC, ETH, LTC, SOL, and USDT.',
                  },
                ].map((pillar) => (
                  <div key={pillar.title} className="space-y-1.5">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-white">
                      <CheckCheck className="w-3.5 h-3.5 text-[#7CEB7E] shrink-0" />
                      <span>{pillar.title}</span>
                    </div>
                    <p className="text-[11px] text-[#8C968E] leading-relaxed">
                      {pillar.desc}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </section>
        </ScrollFadeSection>

        {/* ==================== FEATURES (WITH SLOW FADE-UP SCROLL ANIMATION) ==================== */}
        <ScrollFadeSection>
          <section id="features" className="py-20 border-t border-[#141414]">
            <div className="w-full px-6 sm:px-8 lg:px-12 xl:px-16 space-y-10">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div className="space-y-1.5">
                  <p className="text-xs font-medium text-[#8C968E]">Features</p>
                  <h2 className="text-3xl sm:text-4xl font-bold text-white tracking-tight">
                    Everything you need, covered
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={primaryAction}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md border border-[#222823] bg-[#141714] text-xs font-semibold text-white hover:border-[#344036] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  Create Deal
                  <ArrowUpRight className="w-3.5 h-3.5 text-[#8C968E]" />
                </button>
              </div>

              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
                {[
                  {
                    icon: ShieldCheck,
                    title: 'Fully Automated Escrow',
                    desc: 'Create deals, fund escrow, and release payments through a guided flow built to keep both parties aligned from start to finish.',
                  },
                  {
                    icon: Clock,
                    title: '24/7 Operation',
                    desc: 'Trade anytime. SWIFT runs around the clock so users can complete deals without waiting on manual staff availability.',
                  },
                  {
                    icon: Layers,
                    title: 'Custom Integration',
                    desc: 'Built to fit your workflow with a smooth interface, automated deal steps, and tools designed for digital trading communities.',
                  },
                  {
                    icon: Sparkles,
                    title: 'Lowest Fees',
                    desc: 'Simple, competitive pricing with transparent fees so users always know exactly what they are paying before a deal begins.',
                  },
                  {
                    icon: Zap,
                    title: 'Lightning Fast',
                    desc: 'Payments are detected quickly and deals move fast, helping users complete transactions in minutes instead of hours.',
                  },
                  {
                    icon: Wallet,
                    title: 'Auto Backup',
                    desc: 'All deals are securely stored and logged. Users can revisit past transactions or contact support for assistance at any time.',
                  },
                ].map((item) => {
                  const Icon = item.icon;
                  return (
                    <div
                      key={item.title}
                      className="rounded-xl border border-[#1E1E1E] bg-[#0A0A0A] p-6 space-y-3 hover:border-[#2E2E2E] transition-colors"
                    >
                      <div className="w-8 h-8 rounded-lg border border-[#242424] bg-[#121212] flex items-center justify-center text-[#7CEB7E]">
                        <Icon className="w-4 h-4" />
                      </div>
                      <h3 className="text-sm font-bold text-white">{item.title}</h3>
                      <p className="text-xs text-[#8C968E] leading-relaxed">
                        {item.desc}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>
        </ScrollFadeSection>

        {/* ==================== SUPPORTED COINS (WITH SLOW FADE-UP SCROLL ANIMATION) ==================== */}
        <ScrollFadeSection>
          <section id="coins" className="py-20 border-t border-[#141414]">
            <div className="w-full px-6 sm:px-8 lg:px-12 xl:px-16 text-center space-y-8">
              <p className="text-xs font-medium text-[#8C968E]">Supported Coins</p>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
                {COIN_LIST.map((coin) => {
                  const active = selectedCoin === coin.id;
                  const displayName =
                    coin.id === 'USDT_BEP20'
                      ? 'USDT (BSC)'
                      : coin.id === 'USDT_POLYGON'
                        ? 'USDT (Polygon)'
                        : coin.name;
                  return (
                    <button
                      key={coin.id}
                      type="button"
                      onClick={() => setSelectedCoin(coin.id)}
                      className={`w-full flex flex-col items-center gap-3 py-6 px-4 rounded-xl border transition-all cursor-pointer ${
                        active
                          ? 'bg-[#101310] border-[#7CEB7E]/45'
                          : 'bg-[#0A0A0A] border-[#1E1E1E] hover:border-[#2E2E2E] hover:bg-[#0E0E0E]'
                      }`}
                    >
                      <CoinLogo coin={coin.id} size={42} />
                      <span className="text-xs font-medium text-white whitespace-nowrap">
                        {displayName}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="text-[11px] text-[#737373]">+ More coming soon</div>
            </div>
          </section>
        </ScrollFadeSection>

        {/* ==================== FAQ (WITH SLOW FADE-UP SCROLL ANIMATION) ==================== */}
        <ScrollFadeSection>
          <section id="faq" className="py-20 border-t border-[#141414] overflow-hidden">
            <div className="w-full px-6 sm:px-8 lg:px-12 xl:px-16 grid lg:grid-cols-12 gap-10 xl:gap-14 items-center">
              <div className="lg:col-span-6 space-y-5">
                <div className="space-y-1.5">
                  <p className="text-xs font-medium text-[#8C968E]">FAQ</p>
                  <h2 className="text-3xl sm:text-4xl font-bold text-white tracking-tight">
                    Frequently Asked
                    <br />
                    Questions
                  </h2>
                </div>

                <div className="space-y-2.5">
                  {FAQS.map((item, idx) => {
                    const isOpen = openFaq === idx;
                    return (
                      <div
                        key={item.q}
                        className="rounded-xl border border-[#1E1E1E] bg-[#0A0A0A] overflow-hidden"
                      >
                        <button
                          type="button"
                          onClick={() => setOpenFaq(isOpen ? null : idx)}
                          className="w-full px-5 py-4 flex items-center justify-between gap-4 text-left cursor-pointer"
                        >
                          <span className="text-xs sm:text-sm font-medium text-white">
                            {item.q}
                          </span>
                          {isOpen ? (
                            <Minus className="w-4 h-4 text-[#7CEB7E] shrink-0" />
                          ) : (
                            <Plus className="w-4 h-4 text-[#7CEB7E] shrink-0" />
                          )}
                        </button>
                        {isOpen && (
                          <div className="px-5 pb-4 text-xs text-[#8C968E] leading-relaxed">
                            {item.a}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Right full-width dashboard preview */}
              <div className="hidden lg:block lg:col-span-6 min-w-0 w-full">
                <div className="w-full opacity-95">
                  <SwiftDashboardMockup idPrefix="faq" />
                </div>
              </div>
            </div>
          </section>
        </ScrollFadeSection>

        {/* ==================== BOTTOM CONVERSION BANNER ==================== */}
        <ScrollFadeSection>
          <section className="relative py-24 border-t border-[#141414] overflow-hidden">
            <SpectrumFloor />
            <div className="relative z-10 max-w-[720px] mx-auto px-6 text-center space-y-5">
              <h2 className="text-3xl sm:text-4xl font-bold text-white tracking-tight">
                Ready to deal securely?
              </h2>
              <p className="text-xs sm:text-sm text-[#9EA8A0] max-w-md mx-auto leading-relaxed">
                Join thousands of users using SWIFT to secure crypto deals with fast, automated escrow.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => (user ? onGoDashboard() : onGoAuth('register'))}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-md bg-white text-[#050806] font-bold text-xs hover:bg-[#E5ECE8] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {user ? 'Open Dashboard' : 'Sign Up Now'}
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={primaryAction}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-md border border-[#262D27] bg-[#161916] text-white font-semibold text-xs hover:border-[#3A473C] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Create Deal
                  <ArrowUpRight className="w-3.5 h-3.5 text-[#8C968E]" />
                </button>
              </div>
            </div>
          </section>
        </ScrollFadeSection>
      </main>

      {/* ==================== FOOTER ==================== */}
      <footer className="border-t border-[#1A1A1A] bg-[#050505] py-8">
        <div className="w-full px-6 sm:px-8 lg:px-12 xl:px-16 flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="space-y-1 text-center md:text-left">
            <div className="flex items-center justify-center md:justify-start gap-2 text-sm font-bold text-white">
              <SwiftLogoMark size={18} />
              <span>SWIFT</span>
            </div>
            <p className="text-[11px] text-[#737373]">
              Automated crypto escrow for fast, secure digital deals.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-6 text-xs text-[#8C968E]">
            <a href="#top" className="hover:text-white transition-colors">
              Home
            </a>
            <a href="#how-it-works" className="hover:text-white transition-colors">
              How It Works
            </a>
            <a href="#features" className="hover:text-white transition-colors">
              Features
            </a>
            <a href="#coins" className="hover:text-white transition-colors">
              Supported Coins
            </a>
            <a href="#faq" className="hover:text-white transition-colors">
              FAQ
            </a>
            <button
              type="button"
              onClick={() => onGoLegal ? onGoLegal('terms') : window.location.assign('/terms')}
              className="hover:text-white transition-colors cursor-pointer"
            >
              Terms of Service
            </button>
            <button
              type="button"
              onClick={() => onGoLegal ? onGoLegal('privacy') : window.location.assign('/privacy')}
              className="hover:text-white transition-colors cursor-pointer"
            >
              Privacy Policy
            </button>
          </div>

          <div className="flex items-center gap-2">
            <DiscordInviteButton />
          </div>
        </div>
      </footer>
    </div>
  );
}

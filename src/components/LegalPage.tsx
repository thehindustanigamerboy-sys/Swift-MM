import { useState } from 'react';
import { ArrowLeft, FileText, Shield } from 'lucide-react';
import { DiscordInviteButton, SwiftLogoMark } from './SwiftBrand';
import { PrivacyPolicyContent, TermsOfServiceContent } from './LegalContent';

interface LegalPageProps {
  initialDoc?: 'terms' | 'privacy';
  onBackHome: () => void;
}

export function LegalPage({ initialDoc = 'terms', onBackHome }: LegalPageProps) {
  const [activeDoc, setActiveDoc] = useState<'terms' | 'privacy'>(initialDoc);

  return (
    <div className="min-h-screen bg-[#060706] text-[#F2F7F4] flex flex-col">
      {/* Top Navbar matching the video header */}
      <header className="sticky top-0 z-40 border-b border-[#141915] bg-[#060706]/90 backdrop-blur-md">
        <div className="max-w-[1120px] mx-auto px-6 h-16 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={onBackHome}
            className="flex items-center gap-2.5 text-base font-bold tracking-tight text-white cursor-pointer"
          >
            <SwiftLogoMark size={22} />
            <span>SWIFT</span>
          </button>

          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={onBackHome}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[#1E251F] bg-[#121512] text-xs font-medium text-[#A5AEA7] hover:text-white transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Home</span>
            </button>
            <DiscordInviteButton />
          </div>
        </div>
      </header>

      {/* Main Document Body */}
      <main className="flex-1 py-10 px-4 sm:px-6">
        <div className="max-w-[820px] mx-auto space-y-6">
          {/* Doc Switcher Tabs */}
          <div className="flex items-center gap-2 p-1 rounded-xl bg-[#0B0E0B] border border-[#191E19] w-fit">
            <button
              type="button"
              onClick={() => setActiveDoc('terms')}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                activeDoc === 'terms'
                  ? 'bg-[#7CEB7E] text-[#051208] shadow-[0_0_16px_rgba(124,235,126,0.2)]'
                  : 'text-[#8C968E] hover:text-white'
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Terms of Service</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveDoc('privacy')}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                activeDoc === 'privacy'
                  ? 'bg-[#7CEB7E] text-[#051208] shadow-[0_0_16px_rgba(124,235,126,0.2)]'
                  : 'text-[#8C968E] hover:text-white'
              }`}
            >
              <Shield className="w-3.5 h-3.5" />
              <span>Privacy Policy</span>
            </button>
          </div>

          {/* Legal Container Card */}
          <div className="rounded-2xl border border-[#191E19] bg-[#0A0D0A] p-6 sm:p-10 shadow-2xl">
            {activeDoc === 'terms' ? <TermsOfServiceContent /> : <PrivacyPolicyContent />}
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="border-t border-[#141915] bg-[#060706] py-6 text-center text-xs text-[#6E7870]">
        <p>© {new Date().getFullYear()} SWIFT. All rights reserved.</p>
      </footer>
    </div>
  );
}

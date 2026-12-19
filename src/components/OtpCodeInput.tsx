import { useRef, type ClipboardEvent, type KeyboardEvent } from 'react';

interface OtpCodeInputProps {
  value: string;
  onChange: (nextValue: string) => void;
  disabled?: boolean;
  autoFocus?: boolean;
}

export function OtpCodeInput({
  value,
  onChange,
  disabled = false,
  autoFocus = true,
}: OtpCodeInputProps) {
  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);
  const digits = Array.from({ length: 6 }, (_, idx) => value[idx] || '');

  const setDigitAt = (idx: number, char: string) => {
    const clean = char.replace(/\D/g, '');
    if (!clean) {
      const next = digits.map((d, i) => (i === idx ? '' : d)).join('');
      onChange(next);
      return;
    }

    if (clean.length > 1) {
      const merged = (
        digits.slice(0, idx).join('') +
        clean +
        digits.slice(idx + clean.length).join('')
      )
        .replace(/\D/g, '')
        .slice(0, 6);
      onChange(merged);
      const nextIdx = Math.min(5, idx + clean.length);
      inputRefs.current[nextIdx]?.focus();
      return;
    }

    const nextDigits = [...digits];
    nextDigits[idx] = clean;
    onChange(nextDigits.join(''));
    if (idx < 5) {
      inputRefs.current[idx + 1]?.focus();
    }
  };

  const handleKeyDown = (idx: number, e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace') {
      if (digits[idx]) {
        const next = digits.map((d, i) => (i === idx ? '' : d)).join('');
        onChange(next);
        e.preventDefault();
      } else if (idx > 0) {
        const next = digits.map((d, i) => (i === idx - 1 ? '' : d)).join('');
        onChange(next);
        inputRefs.current[idx - 1]?.focus();
        e.preventDefault();
      }
    } else if (e.key === 'ArrowLeft' && idx > 0) {
      inputRefs.current[idx - 1]?.focus();
    } else if (e.key === 'ArrowRight' && idx < 5) {
      inputRefs.current[idx + 1]?.focus();
    }
  };

  const handlePaste = (e: ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    if (!pasted) return;
    e.preventDefault();
    onChange(pasted);
    const focusIdx = Math.min(5, Math.max(0, pasted.length - 1));
    inputRefs.current[focusIdx]?.focus();
  };

  return (
    <div
      className="grid grid-cols-6 gap-2"
      role="group"
      aria-label="6-digit verification code"
    >
      {digits.map((digit, idx) => (
        <input
          key={idx}
          ref={(el) => {
            inputRefs.current[idx] = el;
          }}
          type="text"
          inputMode="numeric"
          autoComplete={idx === 0 ? 'one-time-code' : 'off'}
          maxLength={6}
          disabled={disabled}
          autoFocus={autoFocus && idx === 0}
          aria-label={`Digit ${idx + 1}`}
          value={digit}
          onChange={(e) => setDigitAt(idx, e.target.value)}
          onKeyDown={(e) => handleKeyDown(idx, e)}
          onPaste={handlePaste}
          className="h-12 w-full rounded-lg bg-[#0A0A0A] border border-[#242424] text-center text-lg font-mono font-semibold tabular-nums text-white focus:outline-none focus:border-[#76E875] focus:ring-1 focus:ring-[#76E875]/30 transition-colors disabled:opacity-50"
        />
      ))}
    </div>
  );
}

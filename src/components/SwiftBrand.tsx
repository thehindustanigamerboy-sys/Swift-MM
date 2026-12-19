export function SwiftLogoMark({ size = 24, className = '' }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 28 28"
      fill="none"
      className={`shrink-0 ${className}`}
      aria-hidden="true"
    >
      {/* Twin overlapping emerald ribbon bars matching the vertical S mark */}
      <path
        d="M8.2 3.5L15.4 7.6V17.4L8.2 13.3V3.5Z"
        fill="#4DD865"
      />
      <path
        d="M19.8 24.5L12.6 20.4V10.6L19.8 14.7V24.5Z"
        fill="#7CEB7E"
      />
      <path
        d="M12.6 10.6L15.4 12.2V17.4L12.6 15.8V10.6Z"
        fill="#9BF59D"
      />
    </svg>
  );
}

export function TelegramIcon({ size = 16, className = '' }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="currentColor"
      className={className}
      aria-hidden="true"
    >
      <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm4.64 6.8c-.15 1.58-.8 5.42-1.13 7.19-.14.75-.42 1-.68 1.03-.58.05-1.02-.38-1.58-.75-.88-.58-1.38-.94-2.23-1.5-.99-.65-.35-1.01.22-1.59.15-.15 2.71-2.48 2.76-2.69a.2.2 0 0 0-.05-.18c-.06-.05-.14-.03-.21-.02-.09.02-1.49.95-4.22 2.79-.4.27-.76.41-1.08.4-.36-.01-1.04-.2-1.55-.37-.63-.2-1.12-.31-1.08-.66.02-.18.27-.36.74-.55 2.92-1.27 4.86-2.11 5.83-2.51 2.78-1.16 3.35-1.36 3.73-1.36.08 0 .27.02.39.12.1.08.13.19.14.27-.01.06.01.24 0 .36z" />
    </svg>
  );
}

export function TelegramInviteButton({
  className = '',
}: {
  className?: string;
}) {
  return (
    <a
      href="https://t.me/swiftmm"
      target="_blank"
      rel="noreferrer"
      title="Join SWIFT Telegram"
      aria-label="Join SWIFT Telegram"
      className={`text-[#8C968E] hover:text-white transition-colors inline-flex items-center justify-center shrink-0 p-1.5 cursor-pointer ${className}`}
    >
      <TelegramIcon size={18} />
    </a>
  );
}

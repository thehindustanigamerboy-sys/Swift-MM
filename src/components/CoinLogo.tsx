import type { CoinId } from '../shared/coins';

interface CoinLogoProps {
  coin: CoinId;
  size?: number;
  className?: string;
}

export function CoinLogo({ coin, size = 32, className = '' }: CoinLogoProps) {
  if (coin === 'BTC') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 36 36"
        fill="none"
        className={`shrink-0 ${className}`}
        aria-label="Bitcoin"
      >
        <rect width="36" height="36" rx="9" fill="#F7931A" />
        <path
          d="M24.8 15.6c.33-2.2-1.35-3.38-3.65-4.17l.75-3-1.82-.45-.73 2.92c-.48-.12-.97-.23-1.46-.34l.73-2.94-1.82-.45-.75 3c-.4-.09-.79-.18-1.17-.28l-2.51-.62-.48 1.94s1.35.31 1.32.33c.74.18.87.67.85 1.06l-.85 3.41c.05.01.12.03.19.06l-.19-.05-1.2 4.81c-.09.22-.32.56-.84.43.02.03-1.32-.33-1.32-.33l-.9 2.08 2.37.59c.44.11.87.22 1.3.33l-.76 3.04 1.82.45.75-3c.5.14.98.26 1.46.38l-.74 2.98 1.82.45.76-3.03c3.1.59 5.43.35 6.41-2.45.79-2.26-.04-3.56-1.67-4.41 1.19-.27 2.09-1.06 2.33-2.67zm-4.17 5.84c-.56 2.26-4.36 1.04-5.59.73l1-4c1.23.31 5.18.92 4.59 3.27zm.57-5.87c-.51 2.05-3.67 1.01-4.7.75l.91-3.63c1.03.26 4.32.74 3.79 2.88z"
          fill="#FFFFFF"
        />
      </svg>
    );
  }

  if (coin === 'ETH') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 36 36"
        fill="none"
        className={`shrink-0 ${className}`}
        aria-label="Ethereum"
      >
        <rect width="36" height="36" rx="9" fill="#627EEA" />
        <path d="M18 6v9.1l7.7 3.4L18 6z" fill="#FFFFFF" fillOpacity="0.65" />
        <path d="M18 6l-7.7 12.5 7.7-3.4V6z" fill="#FFFFFF" />
        <path d="M18 23.9V30l7.7-10.6-7.7 4.5z" fill="#FFFFFF" fillOpacity="0.65" />
        <path d="M18 30v-6.1l-7.7-4.5L18 30z" fill="#FFFFFF" />
        <path d="M18 22.5l7.7-4.4-7.7-3.4v7.8z" fill="#FFFFFF" fillOpacity="0.4" />
        <path d="M10.3 18.1l7.7 4.4v-7.8l-7.7 3.4z" fill="#FFFFFF" fillOpacity="0.82" />
      </svg>
    );
  }

  if (coin === 'SOL') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 36 36"
        fill="none"
        className={`shrink-0 ${className}`}
        aria-label="Solana"
      >
        <defs>
          <linearGradient id="solIconGrad" x1="7" y1="29" x2="29" y2="7" gradientUnits="userSpaceOnUse">
            <stop stopColor="#9945FF" />
            <stop offset="0.5" stopColor="#3BBEF2" />
            <stop offset="1" stopColor="#14F195" />
          </linearGradient>
        </defs>
        <rect width="36" height="36" rx="9" fill="#070A0D" stroke="#1E252B" strokeWidth="1" />
        <path
          d="M11 23.3c.18-.18.43-.28.69-.28h15.1c.43 0 .65.52.34.83l-2.96 2.96c-.18.18-.43.28-.69.28H8.38c-.43 0-.65-.52-.34-.83l2.96-2.96z"
          fill="url(#solIconGrad)"
        />
        <path
          d="M11 9.1c.18-.18.43-.28.69-.28h15.1c.43 0 .65.52.34.83l-2.96 2.96c-.18.18-.43.28-.69.28H8.38c-.43 0-.65-.52-.34-.83L11 9.1z"
          fill="url(#solIconGrad)"
        />
        <path
          d="M25 16.15c-.18-.18-.43-.28-.69-.28H9.21c-.43 0-.65.52-.34.83l2.96 2.96c.18.18.43.28.69.28h15.1c.43 0 .65-.52.34-.83L25 16.15z"
          fill="url(#solIconGrad)"
        />
      </svg>
    );
  }

  if (coin === 'LTC') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 36 36"
        fill="none"
        className={`shrink-0 ${className}`}
        aria-label="Litecoin"
      >
        <defs>
          <linearGradient id="ltcTileGrad" x1="0" y1="0" x2="36" y2="36" gradientUnits="userSpaceOnUse">
            <stop stopColor="#E4E7EC" />
            <stop offset="1" stopColor="#AEB5C0" />
          </linearGradient>
        </defs>
        <rect width="36" height="36" rx="9" fill="url(#ltcTileGrad)" />
        <path
          d="M16.1 23.2l1.05-3.78 2.24-.88.54-2.06-.08-.1-2.16.84 1.56-6.02h-3.9l-2.16 8.05-1.76.68-.56 2.15 1.77-.68-1.23 4.55h12.2l.78-2.75h-8.25z"
          fill="#FFFFFF"
        />
      </svg>
    );
  }

  // USDT_BEP20 or USDT_POLYGON
  const isBep20 = coin === 'USDT_BEP20';
  const badgeSize = Math.max(12, Math.round(size * 0.42));
  return (
    <div
      className={`relative inline-flex shrink-0 ${className}`}
      style={{ width: size, height: size }}
    >
      <svg
        width={size}
        height={size}
        viewBox="0 0 36 36"
        fill="none"
        aria-label={isBep20 ? 'USDT BSC' : 'USDT Polygon'}
      >
        <rect width="36" height="36" rx="9" fill="#26A17B" />
        <path
          d="M20.1 19.45v-.1c-.12.01-.78.06-2.1.06-1.1 0-1.9-.04-2.12-.06v.11c-4.22-.22-7.38-.99-7.38-1.91 0-.92 3.16-1.69 7.38-1.91v3.04c.23.02 1.04.07 2.13.07 1.26 0 1.95-.05 2.09-.07v-3.04c4.2.22 7.35.99 7.35 1.91 0 .92-3.15 1.69-7.35 1.91zm0-4.14V12.6H26V8.5H10v4.1h5.88v2.71c-4.78.24-8.38 1.2-8.38 2.34 0 1.15 3.6 2.11 8.38 2.35V28.5h4.24v-8.5c4.76-.24 8.34-1.2 8.34-2.35 0-1.14-3.58-2.1-8.36-2.34z"
          fill="#FFFFFF"
        />
      </svg>
      <svg
        width={badgeSize}
        height={badgeSize}
        viewBox="0 0 16 16"
        className="absolute -bottom-0.5 -right-0.5 rounded-full ring-2 ring-[#070908]"
      >
        {isBep20 ? (
          <>
            <circle cx="8" cy="8" r="8" fill="#181A20" />
            <path
              d="M8 3.2L10.2 5.4 8 7.6 5.8 5.4 8 3.2zm0 5.2l2.2 2.2L8 12.8 5.8 10.6 8 8.4zm-3.6-1.8L5.7 8 4.4 9.3 3.1 8l1.3-1.4zm7.2 0L12.9 8l-1.3 1.3L10.3 8l1.3-1.4z"
              fill="#F0B90B"
            />
          </>
        ) : (
          <>
            <circle cx="8" cy="8" r="8" fill="#8247E5" />
            <path
              d="M10.8 6.4c-.3-.2-.7-.2-1 0L8.5 7.2 7.4 7.8 6.1 8.6c-.3.2-.7.2-1 0L4 8c-.3-.2-.5-.5-.5-.9V5.8c0-.3.2-.7.5-.9l1-.6c.3-.2.7-.2 1 0l1 .6c.3.2.5.5.5.9v.8l1-.6V5.2c0-.3-.2-.7-.5-.9L6.5 3.1c-.3-.2-.7-.2-1 0L3.5 4.3c-.3.2-.5.5-.5.9v2.4c0 .3.2.7.5.9l2 1.2c.3.2.7.2 1 0l1.3-.7 1.1-.6 1.3-.7c.3-.2.7-.2 1 0l1 .6c.3.2.5.5.5.9v1.2c0 .3-.2.7-.5.9l-1 .6c-.3.2-.7.2-1 0l-1-.6c-.3-.2-.5-.5-.5-.9V9.6l-1 .6v.8c0 .3.2.7.5.9l2 1.2c.3.2.7.2 1 0l2-1.2c.3-.2.5-.5.5-.9V8.5c0-.3-.2-.7-.5-.9l-1-.6z"
              fill="#FFFFFF"
            />
          </>
        )}
      </svg>
    </div>
  );
}

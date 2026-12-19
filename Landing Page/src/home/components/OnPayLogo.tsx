import React from 'react';

interface OnPayLogoProps {
  size?: 'sm' | 'md' | 'lg';
  showWordmark?: boolean;
}

/**
 * Official ONPay brand mark: interlocking circular exchange arrows
 * in Royal Blue (#2563EB) & White/Slate, paired with the ONPay wordmark.
 */
export const OnPayLogo: React.FC<OnPayLogoProps> = ({
  size = 'md',
  showWordmark = true,
}) => {
  const iconSizes = {
    sm: 'w-8 h-8',
    md: 'w-9 h-9',
    lg: 'w-11 h-11',
  };

  const textSizes = {
    sm: 'text-lg',
    md: 'text-xl',
    lg: 'text-2xl',
  };

  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      <div
        className={`${iconSizes[size]} rounded-xl bg-[#0F172A] dark:bg-[#162646] flex items-center justify-center shadow-sm ring-1 ring-slate-900/10 dark:ring-blue-400/20 p-1.5`}
      >
        <svg
          viewBox="0 0 64 64"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="w-full h-full"
          aria-hidden="true"
        >
          {/* Top-right Royal Blue curved arrow */}
          <path
            d="M14 28C15.5 17 24.8 9 36 9C41.8 9 47.1 11.3 51 15L55 11V24H42L46.3 19.7C43.5 17 39.9 15.5 36 15.5C28.2 15.5 21.7 21 20.4 28.4L14 28Z"
            fill="#2563EB"
          />
          {/* Bottom-left White curved arrow */}
          <path
            d="M50 36C48.5 47 39.2 55 28 55C22.2 55 16.9 52.7 13 49L9 53V40H22L17.7 44.3C20.5 47 24.1 48.5 28 48.5C35.8 48.5 42.3 43 43.6 35.6L50 36Z"
            fill="#FFFFFF"
          />
          {/* Interlocking blue accent tip */}
          <path
            d="M18 32C18 24.3 24.3 18 32 18C35.4 18 38.5 19.2 41 21.2L36.5 25.5C35.2 24.5 33.7 24 32 24C27.6 24 24 27.6 24 32H18Z"
            fill="#FFFFFF"
            fillOpacity="0.92"
          />
          <path
            d="M46 32C46 39.7 39.7 46 32 46C28.6 46 25.5 44.8 23 42.8L27.5 38.5C28.8 39.5 30.3 40 32 40C36.4 40 40 36.4 40 32H46Z"
            fill="#2563EB"
          />
        </svg>
      </div>
      {showWordmark && (
        <span className={`${textSizes[size]} font-bold tracking-tight leading-none`}>
          <span className="text-[#2563EB] dark:text-[#3B82F6]">ON</span>
          <span className="text-slate-900 dark:text-white">Pay</span>
        </span>
      )}
    </div>
  );
};

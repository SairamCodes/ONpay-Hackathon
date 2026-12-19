import React from 'react';
import type { AvatarPreference } from '../types/onpay';

interface UserAvatarProps {
  preference: AvatarPreference;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_CLASSES = {
  xs: 'w-7 h-7',
  sm: 'w-9 h-9',
  md: 'w-10 h-10',
  lg: 'w-12 h-12',
};

/**
 * Renders a 3D-styled boy or girl avatar illustration strictly from the user's
 * explicit `avatarPreference` profile setting (never inferred from name/location).
 */
export const UserAvatar: React.FC<UserAvatarProps> = ({
  preference,
  size = 'md',
  className = '',
}) => {
  return (
    <div
      className={`${SIZE_CLASSES[size]} rounded-full overflow-hidden shrink-0 ring-2 ring-white dark:ring-[#1E355E] shadow-sm bg-[#EAF2FF] dark:bg-[#182B4D] flex items-center justify-center ${className}`}
    >
      {preference === 'female' ? <FemaleAvatarSvg /> : <MaleAvatarSvg />}
    </div>
  );
};

export const MaleAvatarSvg: React.FC = () => (
  <svg viewBox="0 0 40 40" fill="none" className="w-full h-full" aria-hidden="true">
    <defs>
      <linearGradient id="maleBg" x1="0" y1="0" x2="40" y2="40" gradientUnits="userSpaceOnUse">
        <stop stopColor="#DBEAFE" />
        <stop offset="1" stopColor="#BFDBFE" />
      </linearGradient>
    </defs>
    <rect width="40" height="40" fill="url(#maleBg)" />
    <path d="M7 39C7 31.8 12.8 27 20 27C27.2 27 33 31.8 33 39H7Z" fill="#2563EB" />
    <rect x="17" y="23" width="6" height="6" rx="2" fill="#FDBA74" />
    <circle cx="20" cy="18" r="8" fill="#FED7AA" />
    <path
      d="M12 17C12 11.8 15.5 8.5 20 8.5C24.5 8.5 28 11.8 28 17C28 14.5 25.5 13 20 13C14.5 13 12 14.5 12 17Z"
      fill="#1E293B"
    />
    <circle cx="17.2" cy="18" r="1.15" fill="#0F172A" />
    <circle cx="22.8" cy="18" r="1.15" fill="#0F172A" />
    <path d="M17.5 21.2C18.3 22.2 21.7 22.2 22.5 21.2" stroke="#9A3412" strokeWidth="1.3" strokeLinecap="round" />
  </svg>
);

export const FemaleAvatarSvg: React.FC = () => (
  <svg viewBox="0 0 40 40" fill="none" className="w-full h-full" aria-hidden="true">
    <defs>
      <linearGradient id="femaleBg" x1="0" y1="0" x2="40" y2="40" gradientUnits="userSpaceOnUse">
        <stop stopColor="#E0E7FF" />
        <stop offset="1" stopColor="#C7D2FE" />
      </linearGradient>
    </defs>
    <rect width="40" height="40" fill="url(#femaleBg)" />
    <path d="M10 17C10 11 14.2 7.5 20 7.5C25.8 7.5 30 11 30 17V29H10V17Z" fill="#1E293B" />
    <path d="M7 39C7 31.8 12.8 27 20 27C27.2 27 33 31.8 33 39H7Z" fill="#1D4ED8" />
    <rect x="17.2" y="23" width="5.6" height="5.5" rx="2" fill="#FDBA74" />
    <circle cx="20" cy="18" r="7.6" fill="#FED7AA" />
    <path
      d="M12.4 16.5C13 11.8 16 9.5 20 9.5C24 9.5 27 11.8 27.6 16.5C25 14.2 22.5 13.5 20 14.2C17.5 13.5 15 14.2 12.4 16.5Z"
      fill="#1E293B"
    />
    <circle cx="17.3" cy="18" r="1.15" fill="#0F172A" />
    <circle cx="22.7" cy="18" r="1.15" fill="#0F172A" />
    <path d="M17.6 21.2C18.4 22.1 21.6 22.1 22.4 21.2" stroke="#9A3412" strokeWidth="1.3" strokeLinecap="round" />
  </svg>
);

/**
 * Generates HTML string for MapLibre floating 3D-avatar marker matching the reference:
 * circular 3D-styled avatar + top-right availability dot + first name + green/blue exchange badge + pin pointer.
 */
export function buildMarkerAvatarHtml(
  firstName: string,
  preference: AvatarPreference,
  exchangeType: 'need_cash' | 'have_cash',
  isSelected: boolean
): string {
  const safeName = firstName.replace(/[<>&"']/g, '');
  const isHave = exchangeType === 'have_cash';
  const badgeColor = isHave ? '#16A36A' : '#2563EB';
  const badgeText = isHave ? 'Have Cash' : 'Need Cash';
  const ringBorder = isSelected ? '#173B72' : '#FFFFFF';

  const svgMarkup =
    preference === 'female'
      ? `<svg viewBox="0 0 40 40" fill="none" style="width:100%;height:100%;border-radius:9999px;display:block;"><rect width="40" height="40" fill="#E0E7FF"/><path d="M10 17C10 11 14.2 7.5 20 7.5C25.8 7.5 30 11 30 17V29H10V17Z" fill="#1E293B"/><path d="M7 39C7 31.8 12.8 27 20 27C27.2 27 33 31.8 33 39H7Z" fill="#1D4ED8"/><rect x="17.2" y="23" width="5.6" height="5.5" rx="2" fill="#FDBA74"/><circle cx="20" cy="18" r="7.6" fill="#FED7AA"/><path d="M12.4 16.5C13 11.8 16 9.5 20 9.5C24 9.5 27 11.8 27.6 16.5C25 14.2 22.5 13.5 20 14.2C17.5 13.5 15 14.2 12.4 16.5Z" fill="#1E293B"/><circle cx="17.3" cy="18" r="1.15" fill="#0F172A"/><circle cx="22.7" cy="18" r="1.15" fill="#0F172A"/><path d="M17.6 21.2C18.4 22.1 21.6 22.1 22.4 21.2" stroke="#9A3412" stroke-width="1.3" stroke-linecap="round"/></svg>`
      : `<svg viewBox="0 0 40 40" fill="none" style="width:100%;height:100%;border-radius:9999px;display:block;"><rect width="40" height="40" fill="#DBEAFE"/><path d="M7 39C7 31.8 12.8 27 20 27C27.2 27 33 31.8 33 39H7Z" fill="#2563EB"/><rect x="17" y="23" width="6" height="6" rx="2" fill="#FDBA74"/><circle cx="20" cy="18" r="8" fill="#FED7AA"/><path d="M12 17C12 11.8 15.5 8.5 20 8.5C24.5 8.5 28 11.8 28 17C28 14.5 25.5 13 20 13C14.5 13 12 14.5 12 17Z" fill="#1E293B"/><circle cx="17.2" cy="18" r="1.15" fill="#0F172A"/><circle cx="22.8" cy="18" r="1.15" fill="#0F172A"/><path d="M17.5 21.2C18.3 22.2 21.7 22.2 22.5 21.2" stroke="#9A3412" stroke-width="1.3" stroke-linecap="round"/></svg>`;

  return `
    <div style="display:flex;flex-direction:column;align-items:center;cursor:pointer;filter:drop-shadow(0 6px 12px rgba(23,43,77,0.18));transform:${isSelected ? 'scale(1.08)' : 'scale(1)'};transition:transform 0.2s ease;">
      <div style="position:relative;width:44px;height:44px;border-radius:9999px;border:3px solid ${ringBorder};background:#FFFFFF;overflow:visible;">
        ${svgMarkup}
        <span style="position:absolute;top:-1px;right:-1px;width:12px;height:12px;border-radius:9999px;background:${badgeColor};border:2px solid #FFFFFF;"></span>
      </div>
      <div style="margin-top:3px;display:flex;flex-direction:column;align-items:center;background:#FFFFFF;border-radius:10px;padding:2px 7px 3px;box-shadow:0 2px 8px rgba(23,43,77,0.12);border:1px solid #E5EDF8;">
        <span style="color:#172B4D;font-size:11px;font-weight:700;line-height:1.25;white-space:nowrap;">${safeName}</span>
        <span style="margin-top:1px;padding:1px 6px;border-radius:9999px;background:${badgeColor};color:#FFFFFF;font-size:9px;font-weight:700;line-height:1.2;white-space:nowrap;">● ${badgeText}</span>
      </div>
      <span style="width:0;height:0;border-left:5px solid transparent;border-right:5px solid transparent;border-top:6px solid #FFFFFF;margin-top:-1px;"></span>
    </div>
  `;
}

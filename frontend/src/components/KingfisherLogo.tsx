import React from 'react';

interface KingfisherLogoProps {
  size?: number;
}

export const KingfisherLogo: React.FC<KingfisherLogoProps> = ({ size = 36 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 64 64"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    style={{ flexShrink: 0, display: 'block' }}
    aria-label="King-Fisher Logo"
  >
    {/* Background: single brand blue */}
    <rect width="64" height="64" rx="14" fill="#2B6CB0" />

    {/* Kingfisher silhouette: pure white */}
    <path
      d="M55 21.5L42.8 18.4C41.8 15.2 38.4 13.5 34.5 14.3C31 15 28.6 17.7 28 20.8C22 24.4 17.5 32.2 16.5 41.2L10.5 51.5L21.5 47.2C24.5 49 28.8 49.4 33 48.2C39.2 46.4 43.2 41 42.8 34.5C42.5 30 40.5 26.5 42.6 24.2L55 21.5Z"
      fill="#FFFFFF"
    />

    {/* Negative-space wing cutout & eye in background color */}
    <path
      d="M20.5 41.5C22.5 34.5 26.5 28.8 33 25.5"
      stroke="#2B6CB0"
      strokeWidth="2.6"
      strokeLinecap="round"
    />
    <path
      d="M25.5 43C27.5 37.8 30.8 33.6 35.5 31"
      stroke="#2B6CB0"
      strokeWidth="2.2"
      strokeLinecap="round"
    />
    <circle cx="38.2" cy="19.2" r="2" fill="#2B6CB0" />
  </svg>
);

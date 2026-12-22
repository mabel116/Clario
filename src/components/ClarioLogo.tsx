import React from 'react';
import { cn } from '../lib/utils';

export interface ClarioLogoProps {
  variant?: 'default' | 'inverse';
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_STYLES = {
  sm: {
    gap: 'gap-2',
    mark: 'h-7 w-7',
    text: 'text-[17px] leading-none font-semibold tracking-[-0.02em]',
  },
  md: {
    gap: 'gap-2.5',
    mark: 'h-8 w-8',
    text: 'text-[20px] leading-none font-semibold tracking-[-0.02em]',
  },
  lg: {
    gap: 'gap-3',
    mark: 'h-9 w-9',
    text: 'text-[22px] leading-none font-semibold tracking-[-0.02em]',
  },
} as const;

export function ClarioLogo({
  variant = 'default',
  size = 'md',
  className,
}: ClarioLogoProps) {
  const styles = SIZE_STYLES[size];
  const isInverse = variant === 'inverse';
  const badgeFill = isInverse ? '#FFFFFF' : '#2563EB';
  const markFill = isInverse ? '#2563EB' : '#FFFFFF';

  return (
    <span className={cn('inline-flex items-center select-none shrink-0', styles.gap, className)}>
      <svg
        width="32"
        height="32"
        viewBox="0 0 32 32"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className={cn('shrink-0', styles.mark)}
      >
        <rect width="32" height="32" rx="6" fill={badgeFill} />
        <path
          d="M13.4999 12.2584C14.24 11.7639 15.11 11.5 16 11.5V7C14.22 7 12.4799 7.52784 10.9999 8.51677C9.51982 9.5057 8.36629 10.9113 7.68508 12.5558C7.00392 14.2004 6.82567 16.01 7.17294 17.7558C7.5202 19.5016 8.37736 21.1053 9.63605 22.3639C10.8947 23.6226 12.4984 24.4798 14.2442 24.8271C15.99 25.1743 17.7996 24.9961 19.4442 24.3149C21.0887 23.6337 22.4943 22.4802 23.4832 21.0001C24.4722 19.5201 25 17.78 25 16H20.5C20.5 16.89 20.2361 17.76 19.7416 18.5001C19.2472 19.2401 18.5443 19.8169 17.7221 20.1575C16.8998 20.4981 15.995 20.5872 15.1221 20.4135C14.2492 20.2399 13.4474 19.8113 12.818 19.182C12.1887 18.5526 11.7601 17.7508 11.5865 16.8779C11.4128 16.005 11.5019 15.1002 11.8425 14.2779C12.1831 13.4557 12.7599 12.7528 13.4999 12.2584Z"
          fillRule="evenodd"
          clipRule="evenodd"
          fill={markFill}
        />
        <path
          d="M20.5 7C20.5 7.59095 20.6164 8.17611 20.8425 8.72208C21.0687 9.26804 21.4002 9.76412 21.818 10.182C22.2359 10.5998 22.732 10.9313 23.2779 11.1575C23.8239 11.3836 24.4091 11.5 25 11.5L25 16C23.8181 16 22.6478 15.7672 21.5558 15.3149C20.4639 14.8626 19.4718 14.1997 18.6361 13.3639C17.8003 12.5283 17.1374 11.5361 16.6851 10.4442C16.2328 9.35222 16 8.1819 16 7L20.5 7Z"
          fillRule="evenodd"
          clipRule="evenodd"
          fill={markFill}
        />
      </svg>
      <span
        style={{ fontFamily: 'var(--font-instrument-sans), sans-serif' }}
        className={cn(
          styles.text,
          isInverse ? 'text-white' : 'text-gray-900 dark:text-white'
        )}
      >
        Clario
      </span>
    </span>
  );
}

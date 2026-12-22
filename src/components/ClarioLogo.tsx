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
    mark: 'h-4 w-4',
    text: 'text-[14px] leading-none tracking-[0.12em]',
  },
  md: {
    gap: 'gap-2.5',
    mark: 'h-[18px] w-[18px]',
    text: 'text-[15px] leading-none tracking-[0.12em]',
  },
  lg: {
    gap: 'gap-3',
    mark: 'h-6 w-6',
    text: 'text-[19px] leading-none tracking-[0.12em]',
  },
} as const;

export function ClarioLogo({
  variant = 'default',
  size = 'md',
  className,
}: ClarioLogoProps) {
  const styles = SIZE_STYLES[size];
  const isInverse = variant === 'inverse';

  return (
    <span className={cn('inline-flex items-center select-none shrink-0', styles.gap, className)}>
      <svg
        width="18"
        height="18"
        viewBox="0 0 18 18"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className={cn(
          'shrink-0',
          styles.mark,
          isInverse ? 'text-white' : 'text-blue-600 dark:text-blue-500'
        )}
      >
        <path
          d="M6.49994 5.25838C7.23996 4.76393 8.10999 4.5 9 4.5V0C7.21998 0 5.47992 0.527841 3.99987 1.51677C2.51982 2.5057 1.36629 3.91131 0.68508 5.55583C0.00391579 7.20036 -0.17433 9.00999 0.172935 10.7558C0.520201 12.5016 1.37736 14.1053 2.63605 15.3639C3.8947 16.6226 5.49837 17.4798 7.24419 17.8271C8.99001 18.1743 10.7996 17.9961 12.4442 17.3149C14.0887 16.6337 15.4943 15.4802 16.4832 14.0001C17.4722 12.5201 18 10.78 18 9H13.5C13.5 9.89001 13.2361 10.76 12.7416 11.5001C12.2472 12.2401 11.5443 12.8169 10.7221 13.1575C9.89982 13.4981 8.99501 13.5872 8.1221 13.4135C7.24919 13.2399 6.44738 12.8113 5.81801 12.182C5.18868 11.5526 4.7601 10.7508 4.58649 9.8779C4.41284 9.00499 4.50194 8.10018 4.84254 7.27794C5.18315 6.45566 5.75991 5.75284 6.49994 5.25838Z"
          fillRule="evenodd"
          clipRule="evenodd"
          fill="currentColor"
        />
        <path
          d="M13.5 1.94906e-06C13.5 0.590951 13.6164 1.17611 13.8425 1.72208C14.0687 2.26804 14.4002 2.76412 14.818 3.18198C15.2359 3.59985 15.732 3.93131 16.2779 4.15746C16.8239 4.38361 17.4091 4.5 18 4.5L18 9C16.8181 9 15.6478 8.76722 14.5558 8.31492C13.4639 7.86263 12.4718 7.19969 11.6361 6.36395C10.8003 5.52825 10.1374 4.53609 9.68508 3.44415C9.23279 2.35222 9 1.1819 9 0L13.5 1.94906e-06Z"
          fillRule="evenodd"
          clipRule="evenodd"
          fill="currentColor"
        />
      </svg>
      <span
        className={cn(
          'font-bold uppercase',
          styles.text,
          isInverse ? 'text-white' : 'text-gray-900 dark:text-white'
        )}
      >
        CLARIO
      </span>
    </span>
  );
}

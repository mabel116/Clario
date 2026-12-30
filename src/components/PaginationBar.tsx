'use client';

import React from 'react';
import { Check, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from './ui/dropdown-menu';
import { cn } from '../lib/utils';

const MOBILE_SECONDARY_SURFACE_CLASS =
  'bg-white dark:bg-[#18181b] border border-[#F3F4F6] dark:border-[#27272a] shadow-[0_0_2px_0_rgba(10,13,18,0.05)] dark:shadow-none hover:bg-gray-50/80 dark:hover:bg-[#222226] text-gray-700 dark:text-zinc-200 transition-all outline-none focus:outline-none cursor-pointer';

export const DEFAULT_PAGE_SIZE_OPTIONS = [10, 20, 50];

/**
 * Symmetric 3-leading / ... / 3-trailing pagination window helper.
 * Safely handles small page counts and out-of-range current pages with zero duplicates.
 */
export function getPaginationPages(
  current: number,
  total: number
): Array<number | 'ellipsis'> {
  if (total <= 0) {
    return [];
  }
  const safeCurrent = Math.min(Math.max(1, current), total);
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }
  if (safeCurrent <= 3 || safeCurrent >= total - 2) {
    return [1, 2, 3, 'ellipsis', total - 2, total - 1, total];
  }
  return [1, 'ellipsis', safeCurrent - 1, safeCurrent, safeCurrent + 1, 'ellipsis', total];
}

export interface PaginationBarProps {
  currentPage: number;
  totalPages: number;
  pageSize: number;
  pageSizeOptions?: number[];
  onPageChange: (page: number) => void;
  onPageSizeChange: (pageSize: number) => void;
  showMobile?: boolean;
}

export function PaginationBar({
  currentPage,
  totalPages,
  pageSize,
  pageSizeOptions = DEFAULT_PAGE_SIZE_OPTIONS,
  onPageChange,
  onPageSizeChange,
  showMobile,
}: PaginationBarProps) {
  if (totalPages <= 0) {
    return null;
  }

  const safePage = Math.min(Math.max(1, currentPage), totalPages);
  const pages = getPaginationPages(safePage, totalPages);
  const shouldShowMobile = showMobile ?? totalPages > 1;

  return (
    <>
      {/* Desktop 3-Part Pagination Footer */}
      <div className="hidden sm:flex -mx-4 sm:-mx-6 lg:-mx-8 border-t border-gray-200 dark:border-[#27272a] pt-4 mt-6 px-4 sm:px-6 lg:px-8 items-center justify-between gap-4">
        {/* Left: Rows per page */}
        <div className="flex items-center gap-2 text-[13px] text-gray-700 dark:text-zinc-300">
          <span>Show</span>
          <DropdownMenu>
            <DropdownMenuTrigger
              aria-label="Rows per page"
              className="h-8 px-2.5 rounded-lg text-[13px] font-medium text-gray-900 dark:text-white inline-flex items-center gap-1.5 border border-gray-200 dark:border-[#27272a] bg-white dark:bg-[#18181b] hover:bg-gray-50 dark:hover:bg-[#222226] transition-colors outline-none focus:outline-none cursor-pointer"
            >
              <span className="tabular-nums">{pageSize}</span>
              <ChevronDown
                className="h-3.5 w-3.5 text-gray-500 dark:text-zinc-400"
                strokeWidth={2}
                aria-hidden="true"
              />
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="start"
              sideOffset={6}
              collisionPadding={16}
              className="min-w-[80px] p-1 rounded-xl border border-gray-200 dark:border-[#27272a] bg-white dark:bg-[#18181b] shadow-none z-30"
            >
              {pageSizeOptions.map((num) => (
                <DropdownMenuItem
                  key={num}
                  onClick={() => onPageSizeChange(num)}
                  className={cn(
                    'flex items-center justify-between px-2.5 py-1.5 rounded-lg text-[13px] leading-none cursor-pointer',
                    pageSize === num
                      ? 'font-medium text-gray-900 dark:text-white bg-gray-50 dark:bg-[#222226]'
                      : 'font-normal text-gray-600 dark:text-zinc-400 hover:text-gray-900 dark:hover:text-white hover:bg-gray-50 dark:hover:bg-[#222226]'
                  )}
                >
                  <span className="tabular-nums">{num}</span>
                  {pageSize === num && (
                    <Check
                      className="h-3.5 w-3.5 text-gray-900 dark:text-white shrink-0"
                      strokeWidth={2}
                      aria-hidden="true"
                    />
                  )}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
          <span>rows per page</span>
        </div>

        {/* Center: Page numbers */}
        <div className="flex items-center gap-1" role="navigation" aria-label="Pagination">
          {pages.map((pageNum, idx) => {
            if (pageNum === 'ellipsis') {
              return (
                <span
                  key={`ellipsis-${idx}`}
                  aria-hidden="true"
                  className="min-w-[32px] h-8 px-2 flex items-center justify-center text-[13px] text-gray-700 dark:text-zinc-300 select-none"
                >
                  ...
                </span>
              );
            }
            const isActive = pageNum === safePage;
            return (
              <button
                key={pageNum}
                type="button"
                onClick={() => onPageChange(pageNum)}
                className={cn(
                  'min-w-[32px] h-8 px-2 rounded-lg text-[13px] font-medium tabular-nums transition-colors cursor-pointer',
                  isActive
                    ? 'bg-gray-100 dark:bg-[#222226] text-gray-900 dark:text-white border border-transparent shadow-none'
                    : 'text-gray-700 dark:text-zinc-300 hover:bg-gray-50 dark:hover:bg-[#1c1c21]'
                )}
                aria-label={`Page ${pageNum}`}
                aria-current={isActive ? 'page' : undefined}
              >
                {pageNum}
              </button>
            );
          })}
        </div>

        {/* Right: Previous & Next */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onPageChange(Math.max(1, safePage - 1))}
            disabled={safePage <= 1}
            aria-label="Previous page"
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-[13px] font-medium border border-gray-200 dark:border-[#27272a] bg-white dark:bg-[#18181b] hover:bg-gray-50 dark:hover:bg-[#222226] text-gray-700 dark:text-zinc-200 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer outline-none focus:outline-none"
          >
            <ChevronLeft className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
            <span>Previous</span>
          </button>
          <button
            type="button"
            onClick={() => onPageChange(Math.min(totalPages, safePage + 1))}
            disabled={safePage >= totalPages}
            aria-label="Next page"
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-[13px] font-medium border border-gray-200 dark:border-[#27272a] bg-white dark:bg-[#18181b] hover:bg-gray-50 dark:hover:bg-[#222226] text-gray-700 dark:text-zinc-200 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer outline-none focus:outline-none"
          >
            <span>Next</span>
            <ChevronRight className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Mobile Compact Single-Row Pagination Footer */}
      {shouldShowMobile && (
        <div className="sm:hidden border-t border-gray-200 dark:border-[#27272a] pt-4 mt-4 pb-[env(safe-area-inset-bottom)] flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => onPageChange(Math.max(1, safePage - 1))}
            disabled={safePage <= 1}
            aria-label="Previous page"
            className={cn(
              'inline-flex items-center gap-1.5 h-10 px-3.5 rounded-xl text-[13px] font-medium disabled:opacity-40 disabled:pointer-events-none tap-target',
              MOBILE_SECONDARY_SURFACE_CLASS
            )}
          >
            <ChevronLeft className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
            <span>Previous</span>
          </button>

          <span className="text-[12px] font-medium text-gray-500 dark:text-zinc-400 tabular-nums whitespace-nowrap">
            Page {safePage} of {totalPages}
          </span>

          <button
            type="button"
            onClick={() => onPageChange(Math.min(totalPages, safePage + 1))}
            disabled={safePage >= totalPages}
            aria-label="Next page"
            className={cn(
              'inline-flex items-center gap-1.5 h-10 px-3.5 rounded-xl text-[13px] font-medium disabled:opacity-40 disabled:pointer-events-none tap-target',
              MOBILE_SECONDARY_SURFACE_CLASS
            )}
          >
            <span>Next</span>
            <ChevronRight className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
          </button>
        </div>
      )}
    </>
  );
}

'use client';

import React, { useState, useEffect, useRef, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { X, ChevronDown, Check } from 'lucide-react';
import { ClientRepo } from '../../lib/data/client';
import { ClientDetail } from '../../lib/data/types';
import { useToast } from '../Toast';
import { useModalScrollLock } from '../../lib/modal-lock';
import { cn } from '../../lib/utils';

export interface CurrencyItem {
  code: string;
  name: string;
  label: string;
}

export const SUPPORTED_CURRENCIES: CurrencyItem[] = [
  { code: 'USD', name: 'US Dollar', label: 'USD - US Dollar' },
  { code: 'EUR', name: 'Euro', label: 'EUR - Euro' },
  { code: 'GBP', name: 'British Pound', label: 'GBP - British Pound' },
  { code: 'NGN', name: 'Nigerian Naira', label: 'NGN - Nigerian Naira' },
  { code: 'CAD', name: 'Canadian Dollar', label: 'CAD - Canadian Dollar' },
  { code: 'AUD', name: 'Australian Dollar', label: 'AUD - Australian Dollar' },
  { code: 'ZAR', name: 'South African Rand', label: 'ZAR - South African Rand' },
  { code: 'GHS', name: 'Ghanaian Cedi', label: 'GHS - Ghanaian Cedi' },
  { code: 'KES', name: 'Kenyan Shilling', label: 'KES - Kenyan Shilling' },
  { code: 'INR', name: 'Indian Rupee', label: 'INR - Indian Rupee' },
  { code: 'JPY', name: 'Japanese Yen', label: 'JPY - Japanese Yen' },
  { code: 'KRW', name: 'South Korean Won', label: 'KRW - South Korean Won' },
];

export interface ClientModalProps {
  onClose: () => void;
  onCreated?: (clientId: string, currency?: string) => void;
  onSuccess?: (clientId: string) => void;
  clientToEdit?: ClientDetail | null;
  defaultCurrency?: string;
}

export type AddClientModalProps = ClientModalProps;

export function AddClientModal({
  onClose,
  onCreated,
  onSuccess,
  clientToEdit,
  defaultCurrency = 'USD',
}: ClientModalProps) {
  const { showToast } = useToast();
  useModalScrollLock(true);

  const [isMounted, setIsMounted] = useState(false);
  const dragStartY = useRef<number | null>(null);
  const [dragOffsetY, setDragOffsetY] = useState(0);

  const initialParsedNotes = useMemo(() => {
    if (!clientToEdit?.notes) return { address: '', note: '' };
    const lines = clientToEdit.notes.split('\n');
    const addrLine = lines.find((l) => l.startsWith('Address: '));
    const rest = lines.filter((l) => !l.startsWith('Address: ')).join('\n').trim();
    return {
      address: addrLine ? addrLine.replace('Address: ', '').trim() : '',
      note: rest,
    };
  }, [clientToEdit?.notes]);

  const initialIsBiz = Boolean(clientToEdit?.company && clientToEdit.company.trim().length > 0);
  const initialParts = (clientToEdit?.name || '').trim().split(/\s+/);
  const initialFirstName = !initialIsBiz ? initialParts[0] || '' : '';
  const initialLastName = !initialIsBiz ? initialParts.slice(1).join(' ') : '';
  const initialBusinessName = initialIsBiz ? (clientToEdit?.company || clientToEdit?.name || '') : '';

  const [clientType, setClientType] = useState<'individual' | 'business'>(initialIsBiz ? 'business' : 'individual');
  const [firstName, setFirstName] = useState(initialFirstName);
  const [lastName, setLastName] = useState(initialLastName);
  const [businessName, setBusinessName] = useState(initialBusinessName);
  const [email, setEmail] = useState(clientToEdit?.email || '');
  const [phone, setPhone] = useState(clientToEdit?.phone || '');
  const [address, setAddress] = useState(initialParsedNotes.address);
  const [note, setNote] = useState(initialParsedNotes.note);
  const [currency, setCurrency] = useState(clientToEdit?.default_currency || defaultCurrency);
  const [isCurrencyDropdownOpen, setIsCurrencyDropdownOpen] = useState(false);
  const currencyDropdownRef = useRef<HTMLDivElement>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    setIsMounted(true);
  }, []);

  // Sync state if clientToEdit changes
  useEffect(() => {
    if (clientToEdit) {
      const isBiz = Boolean(clientToEdit.company && clientToEdit.company.trim().length > 0);
      setClientType(isBiz ? 'business' : 'individual');
      if (isBiz) {
        setBusinessName(clientToEdit.company || clientToEdit.name || '');
        setFirstName('');
        setLastName('');
      } else {
        const parts = (clientToEdit.name || '').trim().split(/\s+/);
        setFirstName(parts[0] || '');
        setLastName(parts.slice(1).join(' '));
        setBusinessName('');
      }
      setEmail(clientToEdit.email || '');
      setPhone(clientToEdit.phone || '');
      setCurrency(clientToEdit.default_currency || defaultCurrency);
      if (clientToEdit.notes) {
        const lines = clientToEdit.notes.split('\n');
        const addrLine = lines.find((l) => l.startsWith('Address: '));
        const rest = lines.filter((l) => !l.startsWith('Address: ')).join('\n').trim();
        setAddress(addrLine ? addrLine.replace('Address: ', '').trim() : '');
        setNote(rest);
      } else {
        setAddress('');
        setNote('');
      }
    }
  }, [clientToEdit, defaultCurrency]);

  const handleSetClientType = (type: 'individual' | 'business') => {
    setClientType(type);
    if (type === 'business') {
      if (!businessName.trim()) {
        const combined = `${firstName} ${lastName}`.trim();
        setBusinessName(combined);
      }
    } else {
      if (!firstName.trim()) {
        setFirstName(businessName.trim());
      }
    }
  };

  // Click outside to dismiss currency dropdown
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (currencyDropdownRef.current && !currencyDropdownRef.current.contains(event.target as Node)) {
        setIsCurrencyDropdownOpen(false);
      }
    }
    if (isCurrencyDropdownOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      return () => document.removeEventListener('mousedown', handleClickOutside);
    }
  }, [isCurrencyDropdownOpen]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const finalName =
      clientType === 'individual'
        ? `${firstName.trim()} ${lastName.trim()}`.trim()
        : businessName.trim();

    if (!finalName) {
      showToast(clientType === 'individual' ? 'Please enter first name' : 'Please enter business name', 'info');
      return;
    }

    if (email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      showToast('Please enter a valid email address', 'info');
      return;
    }

    setIsSubmitting(true);
    try {
      const combinedNotes = [
        address.trim() ? `Address: ${address.trim()}` : '',
        note.trim(),
      ]
        .filter(Boolean)
        .join('\n\n');

      const finalCompany = clientType === 'business' ? businessName.trim() : null;

      if (clientToEdit) {
        await ClientRepo.update(clientToEdit.id, {
          name: finalName,
          company: finalCompany,
          email: email.trim() || null,
          phone: phone.trim() || null,
          notes: combinedNotes || null,
          default_currency: currency ? currency.toUpperCase() : null,
        });
        onSuccess?.(clientToEdit.id);
        onCreated?.(clientToEdit.id, currency ? currency.toUpperCase() : undefined);
      } else {
        const newId = await ClientRepo.create({
          name: finalName,
          company: finalCompany,
          email: email.trim() || null,
          phone: phone.trim() || null,
          notes: combinedNotes || null,
          default_currency: currency ? currency.toUpperCase() : null,
        });
        onSuccess?.(newId);
        onCreated?.(newId, currency ? currency.toUpperCase() : undefined);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : clientToEdit ? 'Failed to update client' : 'Failed to create client';
      showToast(msg, 'info');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isMounted) return null;

  const isEditing = Boolean(clientToEdit);

  return createPortal(
    <div
      onClick={onClose}
      onTouchMove={(e) => {
        // Prevent touch-scrolling the page behind the backdrop
        if (e.target === e.currentTarget) {
          e.preventDefault();
        }
      }}
      className="fixed inset-0 z-[100] w-screen h-dvh bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 touch-none overscroll-none"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={dragOffsetY > 0 ? { transform: `translateY(${dragOffsetY}px)`, transition: 'none' } : undefined}
        data-popover="true"
        className="w-full sm:max-w-[460px] h-[85dvh] sm:h-auto sm:max-h-[90dvh] rounded-t-2xl sm:rounded-2xl border-t sm:border border-gray-200 dark:border-[#27272a] bg-white dark:bg-[#18181b] flex flex-col shadow-2xl overflow-hidden touch-auto animate-in slide-in-from-bottom sm:zoom-in-95 duration-200 text-left font-sans"
      >
        {/* Mobile Drag Handle */}
        <div
          onTouchStart={(e) => {
            dragStartY.current = e.touches[0].clientY;
          }}
          onTouchMove={(e) => {
            if (dragStartY.current !== null) {
              const delta = Math.max(0, e.touches[0].clientY - dragStartY.current);
              setDragOffsetY(delta);
            }
          }}
          onTouchEnd={() => {
            if (dragOffsetY > 70) {
              onClose();
            }
            setDragOffsetY(0);
            dragStartY.current = null;
          }}
          className="sm:hidden pt-2.5 pb-1 cursor-grab active:cursor-grabbing shrink-0"
        >
          <div className="w-10 h-1 rounded-full bg-gray-300 dark:bg-zinc-700 mx-auto" />
        </div>

        {/* Header */}
        <div
          onTouchStart={(e) => {
            dragStartY.current = e.touches[0].clientY;
          }}
          onTouchMove={(e) => {
            if (dragStartY.current !== null) {
              const delta = Math.max(0, e.touches[0].clientY - dragStartY.current);
              setDragOffsetY(delta);
            }
          }}
          onTouchEnd={() => {
            if (dragOffsetY > 70) {
              onClose();
            }
            setDragOffsetY(0);
            dragStartY.current = null;
          }}
          className="px-5 pt-2 pb-3.5 sm:px-6 sm:pt-5 sm:pb-4 border-b border-gray-100 dark:border-[#27272a] flex items-start justify-between gap-3 shrink-0"
        >
          <div>
            <h3 className="text-[17px] leading-[22px] font-semibold text-gray-900 dark:text-white">
              {isEditing ? 'Edit Client' : 'Add New Client'}
            </h3>
            <p className="text-[13px] text-gray-500 dark:text-zinc-400 mt-0.5">
              {isEditing
                ? 'Update client details and default currency.'
                : 'Enter client contact and currency details.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg bg-gray-100 hover:bg-gray-200 dark:bg-[#222226] text-gray-800 dark:text-zinc-200 flex items-center justify-center transition-colors shrink-0 cursor-pointer"
            aria-label="Close"
          >
            <X className="h-4 w-4 text-gray-800 dark:text-zinc-200" strokeWidth={2.25} />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0 font-sans text-left">
          <div className="flex-1 overflow-y-auto overscroll-contain px-5 py-4 sm:px-6 sm:py-5 space-y-4">
            {/* Client Type Radio Toggle */}
            <div className="space-y-1">
              <div className="flex items-center gap-6 pt-1">
                <label className="inline-flex items-center gap-2 cursor-pointer text-[13px] font-medium text-gray-800 dark:text-zinc-200">
                  <input
                    type="radio"
                    name="clientType"
                    value="individual"
                    checked={clientType === 'individual'}
                    onChange={() => handleSetClientType('individual')}
                    className="text-blue-600 border-blue-600 focus:ring-blue-500 h-4 w-4"
                  />
                  Individual
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer text-[13px] font-medium text-gray-800 dark:text-zinc-200">
                  <input
                    type="radio"
                    name="clientType"
                    value="business"
                    checked={clientType === 'business'}
                    onChange={() => handleSetClientType('business')}
                    className="text-blue-600 border-blue-600 focus:ring-blue-500 h-4 w-4"
                  />
                  Business
                </label>
              </div>
            </div>

            {/* Row 1: Conditional Name Fields */}
            {clientType === 'individual' ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-[12px] font-medium text-gray-700 dark:text-zinc-300 mb-1">
                    First Name *
                  </label>
                  <input
                    type="text"
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    placeholder="e.g. Lisa"
                    className="w-full h-10 px-3.5 rounded-xl bg-[#F9FAFB] dark:bg-[#121215] border border-gray-200/80 dark:border-[#27272a] text-[13px] font-medium text-gray-900 dark:text-white placeholder:font-normal placeholder:text-gray-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-blue-600 dark:focus:border-blue-500 focus:ring-2 focus:ring-blue-600/15 dark:focus:ring-blue-500/20 transition-colors"
                    required
                  />
                </div>
                <div>
                  <label className="block text-[12px] font-medium text-gray-700 dark:text-zinc-300 mb-1">
                    Last Name
                  </label>
                  <input
                    type="text"
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    placeholder="e.g. Simpson"
                    className="w-full h-10 px-3.5 rounded-xl bg-[#F9FAFB] dark:bg-[#121215] border border-gray-200/80 dark:border-[#27272a] text-[13px] font-medium text-gray-900 dark:text-white placeholder:font-normal placeholder:text-gray-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-blue-600 dark:focus:border-blue-500 focus:ring-2 focus:ring-blue-600/15 dark:focus:ring-blue-500/20 transition-colors"
                  />
                </div>
              </div>
            ) : (
              <div>
                <label className="block text-[12px] font-medium text-gray-700 dark:text-zinc-300 mb-1">
                  Business / Company Name *
                </label>
                <input
                  type="text"
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
                  placeholder="e.g. Acme Corp"
                  className="w-full h-10 px-3.5 rounded-xl bg-[#F9FAFB] dark:bg-[#121215] border border-gray-200/80 dark:border-[#27272a] text-[13px] font-medium text-gray-900 dark:text-white placeholder:font-normal placeholder:text-gray-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-blue-600 dark:focus:border-blue-500 focus:ring-2 focus:ring-blue-600/15 dark:focus:ring-blue-500/20 transition-colors"
                  required
                />
              </div>
            )}

            {/* Row 2: Email Address * and Phone Number */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-[12px] font-medium text-gray-700 dark:text-zinc-300 mb-1">
                  Email Address *
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="billing@example.com"
                  className="w-full h-10 px-3.5 rounded-xl bg-[#F9FAFB] dark:bg-[#121215] border border-gray-200/80 dark:border-[#27272a] text-[13px] font-medium text-gray-900 dark:text-white placeholder:font-normal placeholder:text-gray-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-blue-600 dark:focus:border-blue-500 focus:ring-2 focus:ring-blue-600/15 dark:focus:ring-blue-500/20 transition-colors"
                  required
                />
              </div>
              <div>
                <label className="block text-[12px] font-medium text-gray-700 dark:text-zinc-300 mb-1">
                  Phone Number
                </label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+1 (555) 000-0000"
                  className="w-full h-10 px-3.5 rounded-xl bg-[#F9FAFB] dark:bg-[#121215] border border-gray-200/80 dark:border-[#27272a] text-[13px] font-medium text-gray-900 dark:text-white placeholder:font-normal placeholder:text-gray-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-blue-600 dark:focus:border-blue-500 focus:ring-2 focus:ring-blue-600/15 dark:focus:ring-blue-500/20 transition-colors"
                />
              </div>
            </div>

            {/* Row 3: Address (Optional) */}
            <div>
              <label className="block text-[12px] font-medium text-gray-700 dark:text-zinc-300 mb-1">
                Address (Optional)
              </label>
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Street address, city, country..."
                className="w-full h-10 px-3.5 rounded-xl bg-[#F9FAFB] dark:bg-[#121215] border border-gray-200/80 dark:border-[#27272a] text-[13px] font-medium text-gray-900 dark:text-white placeholder:font-normal placeholder:text-gray-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-blue-600 dark:focus:border-blue-500 focus:ring-2 focus:ring-blue-600/15 dark:focus:ring-blue-500/20 transition-colors"
              />
            </div>

            {/* Row 4: Preferred Currency (Optional) */}
            <div className="space-y-1" ref={currencyDropdownRef}>
              <label className="block text-[12px] font-medium text-gray-700 dark:text-zinc-300 mb-1">
                Preferred Currency (Optional)
              </label>
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setIsCurrencyDropdownOpen((prev) => !prev)}
                  className={cn(
                    'w-full h-10 px-3.5 rounded-xl bg-[#F9FAFB] dark:bg-[#121215] border text-[13px] font-medium text-gray-900 dark:text-white flex items-center justify-between text-left transition-colors',
                    'focus:outline-none focus:border-blue-600 dark:focus:border-blue-500 focus:ring-2 focus:ring-blue-600/15 dark:focus:ring-blue-500/20',
                    isCurrencyDropdownOpen
                      ? 'border-gray-300 dark:border-zinc-700 bg-[#F9FAFB] dark:bg-[#121215]'
                      : 'border-gray-200/80 dark:border-[#27272a]'
                  )}
                >
                  <span className={currency ? 'text-gray-900 dark:text-white' : 'text-gray-400'}>
                    {currency
                      ? SUPPORTED_CURRENCIES.find((c) => c.code === currency)?.label || currency
                      : 'Select currency'}
                  </span>
                  <ChevronDown className="h-4 w-4 text-gray-400 shrink-0" />
                </button>

                {isCurrencyDropdownOpen && (
                  <div data-popover="true" className="absolute z-30 left-0 right-0 mt-1 rounded-xl border border-gray-200 dark:border-[#27272a] bg-white dark:bg-[#18181b] p-1.5 shadow-none max-h-[180px] overflow-y-auto space-y-0.5">
                    {SUPPORTED_CURRENCIES.map((c) => {
                      const isSelected = c.code === currency;
                      return (
                        <button
                          key={c.code}
                          type="button"
                          onClick={() => {
                            setCurrency(c.code);
                            setIsCurrencyDropdownOpen(false);
                          }}
                          className={cn(
                            'w-full px-3 py-2 rounded-lg text-left text-[13px] flex items-center justify-between transition-colors',
                            isSelected
                              ? 'bg-gray-100 dark:bg-[#222226] text-gray-900 dark:text-white font-medium'
                              : 'text-gray-700 dark:text-zinc-300 hover:bg-gray-50 dark:hover:bg-[#222226]'
                          )}
                        >
                          <span>{c.label}</span>
                          {isSelected && (
                            <Check className="h-4 w-4 text-blue-600 dark:text-blue-400 shrink-0" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* Row 5: Notes (Optional) */}
            <div>
              <label className="block text-[12px] font-medium text-gray-700 dark:text-zinc-300 mb-1">
                Notes (Optional)
              </label>
              <textarea
                rows={2}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Internal notes, payment terms, or client preferences..."
                className="w-full min-h-[58px] p-2.5 rounded-xl bg-[#F9FAFB] dark:bg-[#121215] border border-gray-200/80 dark:border-[#27272a] text-[13px] font-medium text-gray-900 dark:text-white placeholder:font-normal placeholder:text-gray-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-blue-600 dark:focus:border-blue-500 focus:ring-2 focus:ring-blue-600/15 dark:focus:ring-blue-500/20 transition-colors resize-none"
              />
            </div>
          </div>

          {/* Pinned Safe-Area Footer */}
          <div className="shrink-0 px-5 pt-3.5 pb-[calc(1.5rem+env(safe-area-inset-bottom,12px))] sm:px-6 sm:py-4 border-t border-gray-100 dark:border-[#27272a] bg-white dark:bg-[#18181b] grid grid-cols-2 sm:flex sm:items-center sm:justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="h-9 w-full sm:w-auto px-4 rounded-xl bg-white dark:bg-[#18181b] border border-[#F3F4F6] dark:border-[#27272a] shadow-[0_0_2px_0_rgba(10,13,18,0.05)] dark:shadow-none hover:bg-gray-50/80 dark:hover:bg-[#222226] text-[13px] font-medium text-gray-700 dark:text-zinc-200 transition-all cursor-pointer inline-flex items-center justify-center outline-none focus:outline-none"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="h-9 w-full sm:w-auto px-5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-[13px] font-medium transition-colors disabled:opacity-50 cursor-pointer inline-flex items-center justify-center outline-none focus:outline-none"
            >
              {isSubmitting
                ? isEditing
                  ? 'Saving...'
                  : 'Adding...'
                : isEditing
                  ? 'Save Changes'
                  : 'Add New Client'}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
}

export const ClientModal = AddClientModal;

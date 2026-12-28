'use client';

import React from 'react';
import { CalendarClock, AlertCircle, CheckCircle2 } from 'lucide-react';

const PRESET_CREDIT_DAYS = [7, 15, 30, 45, 60] as const;

export interface CreditTermSelectorProps {
  isCreditSale: boolean;
  creditDays: number;
  hasClientSelected: boolean;
  clientName?: string;
  onToggleCredit: (isCredit: boolean) => void;
  onChangeCreditDays: (days: number) => void;
}

export function calculateCreditDueDate(days: number): string {
  const safeDays = Math.max(1, Math.min(365, Math.floor(days || 1)));
  const due = new Date();
  due.setDate(due.getDate() + safeDays);
  return due.toLocaleDateString('es-VE', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

export function CreditTermSelector({
  isCreditSale,
  creditDays,
  hasClientSelected,
  clientName,
  onToggleCredit,
  onChangeCreditDays,
}: CreditTermSelectorProps) {
  const isPreset = (PRESET_CREDIT_DAYS as readonly number[]).includes(creditDays);

  return (
    <div className="pt-3 border-t border-indigo-100/90 space-y-3">
      <div className="flex items-center justify-between">
        <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
          <CalendarClock className="w-4 h-4 text-indigo-600" />
          Condición de Pago
        </label>
        <span className="text-[11px] font-bold text-slate-500">
          {isCreditSale ? `Crédito a ${creditDays} días` : 'Contado (Pago Inmediato)'}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => onToggleCredit(false)}
          className={`px-3 py-2.5 rounded-xl border text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
            !isCreditSale
              ? 'bg-indigo-600 text-white border-indigo-700 shadow-xs'
              : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-200'
          }`}
        >
          <span>💵</span>
          <span>Contado</span>
        </button>

        <button
          type="button"
          onClick={() => onToggleCredit(true)}
          className={`px-3 py-2.5 rounded-xl border text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
            isCreditSale
              ? 'bg-amber-600 text-white border-amber-700 shadow-xs'
              : 'bg-white hover:bg-amber-50/60 text-slate-700 border-slate-200 hover:border-amber-300'
          }`}
        >
          <span>🗓️</span>
          <span>Crédito (CxC)</span>
        </button>
      </div>

      {isCreditSale && (
        <div className="p-3.5 bg-amber-50/70 border border-amber-200/90 rounded-2xl space-y-3 animate-in fade-in duration-150">
          <div className="space-y-2">
            <span className="block text-[11px] font-bold uppercase tracking-wider text-amber-900">
              Plazo de Días de Crédito
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {PRESET_CREDIT_DAYS.map((days) => (
                <button
                  key={days}
                  type="button"
                  onClick={() => onChangeCreditDays(days)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                    creditDays === days
                      ? 'bg-indigo-600 text-white border-indigo-700 shadow-2xs'
                      : 'bg-white text-slate-700 border-slate-200 hover:border-indigo-300 hover:bg-indigo-50/50'
                  }`}
                >
                  {days} días
                </button>
              ))}

              <div className="flex items-center gap-1.5 bg-white border border-slate-200 rounded-xl px-2.5 py-1">
                <span className="text-[11px] font-bold text-slate-500">Otro:</span>
                <input
                  type="number"
                  min={1}
                  max={365}
                  value={creditDays || ''}
                  onChange={(e) => {
                    const parsed = parseInt(e.target.value, 10);
                    onChangeCreditDays(Number.isNaN(parsed) ? 0 : Math.min(365, Math.max(0, parsed)));
                  }}
                  aria-label="Días de crédito personalizados"
                  placeholder="Días"
                  className={`w-14 text-xs font-mono font-bold text-slate-900 focus:outline-none text-center ${
                    !isPreset && creditDays > 0 ? 'text-indigo-700' : ''
                  }`}
                />
                <span className="text-[11px] font-semibold text-slate-400">días</span>
              </div>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2 border-t border-amber-200/70 text-xs">
            <div className="flex items-center gap-1.5 text-emerald-800 font-semibold">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>
                Se creará automáticamente una <strong>Cuenta por Cobrar (CxC)</strong>
                {clientName ? ` para ${clientName}` : ''}.
              </span>
            </div>
            {creditDays >= 1 && (
              <span className="font-mono font-bold text-indigo-700 bg-white border border-indigo-200/80 px-2.5 py-1 rounded-lg shrink-0">
                Vence: {calculateCreditDueDate(creditDays)}
              </span>
            )}
          </div>

          {!hasClientSelected && (
            <div className="p-2.5 bg-rose-50 border border-rose-200 rounded-xl text-xs font-semibold text-rose-700 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>Para vender a crédito debes seleccionar un cliente registrado.</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

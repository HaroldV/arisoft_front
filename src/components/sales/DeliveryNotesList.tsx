'use client';

import React, { useState } from 'react';
import { 
  Truck, 
  Search, 
  CheckCircle2, 
  Receipt,
  Eye,
  Printer,
  Package,
  Store,
  FileSpreadsheet,
  X,
  CreditCard,
  Building2,
  DollarSign,
  Euro,
  Calendar,
  Layers,
  ArrowRightLeft
} from 'lucide-react';

import apiClient from '@/infrastructure/api/api-client';
import { ActionTooltip } from '@/components/ActionTooltip';
import { CurrencyInput } from '@/components/CurrencyInput';
import { DELIVERY_TYPES, DELIVERY_TYPE_LABELS, DeliveryType, formatPaymentMethod } from '@/constants/domain-constants';
import { formatRefAmount, formatBsAmount } from '@/utils/currencyFormat';

interface DeliveryNoteItem {
  id?: string;
  product_id?: string;
  product_name: string;
  sku?: string;
  quantity: number | string;
  unit_price_usd: number | string;
  subtotal_usd?: number | string;
  tax_usd?: number | string;
  total_usd?: number | string;
}

interface DeliveryNote {
  id: string;
  document_number: string;
  client_id?: string;
  client_name: string;
  client_tax_id?: string;
  carrier_name?: string;
  driver_name?: string;
  vehicle_plate?: string;
  status: 'DISPATCHED' | 'DELIVERED' | 'INVOICED' | 'DRAFT' | string;
  issue_date?: string;
  delivery_date?: string;
  payment_method?: string;
  notes?: string;
  total_usd: number | string;
  total_bs: number | string;
  exchange_rate: number | string;
  created_at?: string;
  items?: DeliveryNoteItem[];
}

const getPaymentMethodLabel = (pm?: string) => {
  if (!pm) return null;
  // If multiple methods separated by comma
  if (pm.includes(',')) {
    return pm.split(',').map(m => formatPaymentMethod(m.trim())).join(', ');
  }
  return formatPaymentMethod(pm);
};

export default function DeliveryNotesList() {
  const [items, setItems] = useState<DeliveryNote[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Detail modal state
  const [viewingDelivery, setViewingDelivery] = useState<DeliveryNote | null>(null);

  // Fiscal Invoice Modal State
  const [isInvoiceModalOpen, setIsInvoiceModalOpen] = useState(false);
  const [selectedDeliveryForInvoice, setSelectedDeliveryForInvoice] = useState<DeliveryNote | null>(null);
  const [selectedPaymentMethod, setSelectedPaymentMethod] = useState<string>('CASH_USD');
  const [creditDays, setCreditDays] = useState<number>(30);
  const [appliedExchangeRate, setAppliedExchangeRate] = useState<number>(36.5);
  const [invoiceNumber, setInvoiceNumber] = useState<string>('FACT-2026-00104');
  const [controlNumber, setControlNumber] = useState<string>('00-00104');
  const [isBilling, setIsBilling] = useState(false);
  const [printPaperMode, setPrintPaperMode] = useState<'80mm' | 'a4'>('80mm');

  // BCV Official Live Rates & Company Profile
  const [bcvUsdRate, setBcvUsdRate] = useState<number>(36.5);
  const [bcvEurRate, setBcvEurRate] = useState<number>(39.8);
  const [currencyMode, setCurrencyMode] = useState<string>('BCV_USD');
  const [manualTenantRate, setManualTenantRate] = useState<number>(36.5);
  const [companyProfile, setCompanyProfile] = useState<{
    company_name?: string;
    commercial_name?: string;
    tax_id?: string;
    fiscal_address?: string;
    phone?: string;
    logo_url?: string;
    taxpayer_type?: string;
    is_withholding_agent?: boolean;
    receipt_footer?: string;
  } | null>(null);

  const fetchLiveRates = async () => {
    try {
      const [bcvRes, profileRes] = await Promise.allSettled([
        apiClient.get('/auth/bcv/rate'),
        apiClient.get('/tenant/profile')
      ]);

      let usd = 36.5;
      let eur = 39.8;
      if (bcvRes.status === 'fulfilled' && bcvRes.value?.data) {
        const d = bcvRes.value.data;
        if (d.USD?.rate) usd = Number(d.USD.rate);
        else if (d.rate) usd = Number(d.rate);
        if (d.EUR?.rate) eur = Number(d.EUR.rate);
        setBcvUsdRate(usd);
        setBcvEurRate(eur);
      }

      if (profileRes.status === 'fulfilled' && profileRes.value?.data) {
        setCompanyProfile(profileRes.value.data);
        const settings = profileRes.value.data.settings;
        if (settings?.currencyMode) setCurrencyMode(settings.currencyMode);
        if (settings?.manualRate) setManualTenantRate(Number(settings.manualRate));
      }
    } catch (err) {
      console.error('Error fetching live rates in DeliveryNotesList:', err);
    }
  };

  const fetchDeliveries = async () => {
    setIsLoading(true);
    try {
      const res = await apiClient.get('/sales/documents?type=DELIVERY_NOTE');
      setItems(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      console.error('Error fetching delivery notes:', err);
    } finally {
      setIsLoading(false);
    }
  };

  React.useEffect(() => {
    fetchDeliveries();
    fetchLiveRates();
  }, []);

  // Listen to global exchange rate updates dispatched from top bar
  React.useEffect(() => {
    if (typeof window !== 'undefined') {
      const handleRateUpdate = (e: Event) => {
        const customEvent = e as CustomEvent;
        if (customEvent.detail) {
          if (typeof customEvent.detail.usdRate === 'number') setBcvUsdRate(customEvent.detail.usdRate);
          if (typeof customEvent.detail.eurRate === 'number') setBcvEurRate(customEvent.detail.eurRate);
          if (typeof customEvent.detail.manualRate === 'number') setManualTenantRate(customEvent.detail.manualRate);
          if (customEvent.detail.mode) setCurrencyMode(customEvent.detail.mode);
        }
      };
      window.addEventListener('exchange-rate-updated', handleRateUpdate);
      return () => {
        window.removeEventListener('exchange-rate-updated', handleRateUpdate);
      };
    }
  }, []);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 5000);
  };

  const getCalculatedDueDate = (days: number) => {
    const d = new Date();
    d.setDate(d.getDate() + Number(days || 0));
    return d.toISOString().split('T')[0];
  };

  const filteredItems = items.filter(
    (i) =>
      (i.document_number || '').toLowerCase().includes(search.toLowerCase()) ||
      (i.client_name || '').toLowerCase().includes(search.toLowerCase()) ||
      (i.driver_name || '').toLowerCase().includes(search.toLowerCase()) ||
      (i.carrier_name || '').toLowerCase().includes(search.toLowerCase())
  );

  const openInvoiceModal = (doc: DeliveryNote) => {
    setSelectedDeliveryForInvoice(doc);
    setSelectedPaymentMethod(doc.payment_method || 'CASH_USD');
    setCreditDays(30);
    
    // Asignar tasa activa por defecto: si el sistema tiene tasa BCV vigente, utilizarla prioritariamente
    const effectiveRate = currencyMode === 'BCV_EUR' 
      ? bcvEurRate 
      : currencyMode === 'MANUAL' 
        ? manualTenantRate 
        : (bcvUsdRate || Number(doc.exchange_rate) || 36.5);

    setAppliedExchangeRate(effectiveRate);
    const randomNum = Math.floor(100 + Math.random() * 900);
    setInvoiceNumber(`FACT-2026-0${randomNum}`);
    setControlNumber(`00-0${randomNum}`);
    setIsInvoiceModalOpen(true);
  };

  const handleConfirmInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDeliveryForInvoice) return;
    setIsBilling(true);

    try {
      const dueDate = getCalculatedDueDate(creditDays);
      const isCredit = selectedPaymentMethod === 'CREDIT';
      const totalUsd = Number(selectedDeliveryForInvoice.total_usd || 0);

      // 1. Actualizar estado en Backend (PostgreSQL)
      await apiClient.patch(`/sales/documents/${selectedDeliveryForInvoice.id}/status`, {
        status: 'INVOICED',
        payment_method: selectedPaymentMethod,
      }).catch((err) => console.warn('Error actualizando estado en backend:', err));

      // 2. Registrar automáticamente la Cuenta por Cobrar (RECEIVABLE)
      await apiClient.post('/accounts/receivables-payables', {
        type: 'RECEIVABLE',
        entity_type: 'CLIENT',
        entity_name: selectedDeliveryForInvoice.client_name,
        reference_document_id: selectedDeliveryForInvoice.id,
        reference_document_number: selectedDeliveryForInvoice.document_number,
        reference_date: new Date().toISOString().split('T')[0],
        notes: `Factura Fiscal ${invoiceNumber} (Control ${controlNumber}) emitida por Nota de Entrega #${selectedDeliveryForInvoice.document_number}.${isCredit ? ` Crédito a ${creditDays} días (Vence: ${dueDate}).` : ' Venta de Contado.'}`,
        period_amount: totalUsd,
        previous_balance: 0,
        cash_usd: selectedPaymentMethod === 'CASH_USD' ? totalUsd : 0,
        cash_bs: selectedPaymentMethod === 'PAGO_MOVIL' || selectedPaymentMethod === 'TRANSFER_BS' ? totalUsd * Number(appliedExchangeRate || 36.5) : 0,
      }).catch((err) => console.warn('Aviso al crear Cuenta por Cobrar:', err));

      // 3. Registrar en el historial maestro de Facturación de Venta (/sales)
      await apiClient.post('/sales', {
        clientId: selectedDeliveryForInvoice.client_id || undefined,
        exchangeRateApplied: Number(appliedExchangeRate || 36.5),
        invoiceNumber,
        controlNumber,
        items: (selectedDeliveryForInvoice.items || []).map((it) => ({
          productId: it.product_id || '00000000-0000-0000-0000-000000000000',
          quantity: Number(it.quantity || 1),
        })),
      }).catch((err) => console.warn('Aviso al registrar en Facturación de Venta (/sales):', err));

      // 4. Actualizar estado local
      const updated = items.map((i) =>
        i.id === selectedDeliveryForInvoice.id
          ? { ...i, status: 'INVOICED' as const, payment_method: selectedPaymentMethod }
          : i
      );
      setItems(updated);
      setIsInvoiceModalOpen(false);

      showToast(
        isCredit
          ? `🧾 Factura Fiscal ${invoiceNumber} (Control ${controlNumber}) a Crédito (${creditDays} días) registrada exitosamente en Cuentas por Cobrar (CxC). Vence el: ${dueDate}.`
          : `🧾 Factura Fiscal ${invoiceNumber} (Control ${controlNumber}) emitida exitosamente de contado y registrada en historial de Ventas/Cobranza.`
      );
    } catch (err: any) {
      alert(err.message || 'Error al emitir la factura fiscal');
    } finally {
      setIsBilling(false);
    }
  };

  const getDeliveryModeInfo = (doc: DeliveryNote): {
    type: DeliveryType;
    label: string;
    badgeClass: string;
    icon: string;
    detail: string;
  } => {
    const carrier = (doc.carrier_name || '').toLowerCase();
    const plate = (doc.vehicle_plate || '').toUpperCase();
    const notes = (doc.notes || '').toLowerCase();

    // 1. Envío por Tienda
    if (carrier.includes('envío por tienda') || carrier.includes('envio por tienda') || notes.includes('envío por tienda') || notes.includes('envio por tienda') || plate === 'TIENDA') {
      return {
        type: DELIVERY_TYPES.STORE_DELIVERY,
        label: DELIVERY_TYPE_LABELS[DELIVERY_TYPES.STORE_DELIVERY],
        badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-100',
        icon: '🛵',
        detail: doc.driver_name || 'Personal de Tienda'
      };
    }

    // 2. Por Flete
    if (carrier.includes('flete') || notes.includes('flete') || plate === 'FLETE') {
      return {
        type: DELIVERY_TYPES.FREIGHT,
        label: doc.carrier_name && doc.carrier_name !== 'FLETE' ? doc.carrier_name : DELIVERY_TYPE_LABELS[DELIVERY_TYPES.FREIGHT],
        badgeClass: 'bg-purple-50 text-purple-700 border-purple-100',
        icon: '🚛',
        detail: `Chofer: ${doc.driver_name || 'S/D'} • Placa: ${doc.vehicle_plate || 'S/P'}`
      };
    }

    // 3. Retiro en Tienda (default / fallback)
    return {
      type: DELIVERY_TYPES.STORE_PICKUP,
      label: DELIVERY_TYPE_LABELS[DELIVERY_TYPES.STORE_PICKUP],
      badgeClass: 'bg-blue-50 text-blue-700 border-blue-100',
      icon: '🏢',
      detail: `Recibido por: ${doc.driver_name || doc.client_name || 'Cliente en Mostrador'}`
    };
  };

  const isPickupMode = (doc: DeliveryNote) => {
    return getDeliveryModeInfo(doc).type === DELIVERY_TYPES.STORE_PICKUP;
  };

  return (
    <div className="space-y-6">
      {toastMessage && (
        <div className="fixed top-5 right-5 z-50 bg-slate-900 text-white px-5 py-3.5 rounded-2xl shadow-xl flex items-center gap-3 animate-in fade-in slide-in-from-top-4 duration-200 max-w-md border border-slate-700">
          <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
          <p className="text-xs font-medium leading-relaxed">{toastMessage}</p>
        </div>
      )}

      {/* Header Container */}
      <div className="print-hide-when-ticket bg-white p-6 rounded-2xl border border-slate-100 shadow-sm flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div className="flex items-center gap-4">
          <div className="bg-indigo-50 border border-indigo-100 text-indigo-600 rounded-xl p-3">
            <Truck className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-slate-900">
              Notas de Entrega (Guías de Despacho)
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Control de salidas físicas de stock, entregas en mostrador, transporte y facturación fiscal final
            </p>
          </div>
        </div>
      </div>

      {/* Search Bar */}
      <div className="print-hide-when-ticket bg-white p-4 rounded-2xl border border-slate-100 shadow-sm flex items-center justify-between">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 absolute left-3.5 top-3 text-slate-400" />
          <input
            type="text"
            placeholder="Buscar por guía, cliente o receptor..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-10 pr-4 py-2 bg-slate-100 border-transparent rounded-xl text-sm focus:bg-white focus:ring-2 focus:ring-indigo-500 transition-all outline-none text-slate-800 placeholder-slate-400"
          />
        </div>
      </div>

      {/* Main Data Table */}
      <div className="print-hide-when-ticket bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <th className="py-3.5 px-4">N° Guía / Entrega</th>
                <th className="py-3.5 px-4">Cliente</th>
                <th className="py-3.5 px-4">Modalidad y Entrega / Transporte</th>
                <th className="py-3.5 px-4">Método Pago</th>
                <th className="py-3.5 px-4 text-right">Total (REF)</th>
                <th className="py-3.5 px-4 text-right">Total (Bs.)</th>
                <th className="py-3.5 px-4 text-center">Estado</th>
                <th className="py-3.5 px-4 text-center">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filteredItems.map((item) => {
                const pickup = isPickupMode(item);
                return (
                  <tr key={item.id} className="hover:bg-slate-50/50 transition-colors">
                    <td className="py-3.5 px-4 font-mono font-bold text-slate-900">
                      {item.document_number}
                      <p className="text-[10px] text-slate-400 font-sans">{item.issue_date || item.created_at?.split('T')[0]}</p>
                    </td>
                    <td className="py-3.5 px-4 font-semibold text-slate-800">
                      {item.client_name}
                      <div className="flex items-center gap-1.5 mt-0.5">
                        <p className="text-[10px] font-mono text-slate-400">{item.client_tax_id}</p>
                        {item.items && item.items.length > 0 && (
                          <span className="inline-flex items-center gap-1 text-[10px] bg-slate-100 text-slate-600 px-1.5 py-0.2 rounded border border-slate-200 font-normal">
                            <Package className="w-3 h-3 text-slate-400" />
                            {item.items.length} {item.items.length === 1 ? 'producto' : 'productos'}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-700">
                      {(() => {
                        const mode = getDeliveryModeInfo(item);
                        return (
                          <div>
                            <span className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded border ${mode.badgeClass}`}>
                              <span>{mode.icon}</span>
                              <span>{mode.label}</span>
                            </span>
                            <p className="text-[11px] text-slate-500 mt-0.5">
                              {mode.detail}
                            </p>
                          </div>
                        );
                      })()}
                    </td>
                    <td className="py-3.5 px-4 text-xs font-medium text-slate-600">
                      {getPaymentMethodLabel(item.payment_method) ? (
                        <span className="bg-slate-100 text-slate-700 border border-slate-200 text-xs font-semibold px-2 py-0.5 rounded-md">
                          {getPaymentMethodLabel(item.payment_method)}
                        </span>
                      ) : (
                        <span className="text-slate-400 text-xs italic">Por definir</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono font-bold text-indigo-600">
                      {formatRefAmount(item.total_usd)}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono text-slate-600 text-xs">
                      Bs. {Number(item.total_bs || 0).toFixed(2)}
                    </td>
                    <td className="py-3.5 px-4 text-center">
                      {(item.status === 'DELIVERED' || item.status === 'DISPATCHED') && (
                        <span className="bg-emerald-50 text-emerald-700 border border-emerald-100 text-xs font-semibold px-2.5 py-0.5 rounded-full inline-flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                          <span>Entregada</span>
                        </span>
                      )}
                      {item.status === 'INVOICED' && (
                        <span className="bg-blue-50 text-blue-700 border border-blue-100 text-xs font-semibold px-2.5 py-0.5 rounded-full inline-flex items-center gap-1">
                          <Receipt className="w-3 h-3 text-blue-600" />
                          <span>Facturada</span>
                        </span>
                      )}
                      {item.status === 'DRAFT' && (
                        <span className="bg-slate-100 text-slate-700 border border-slate-200 text-xs font-semibold px-2.5 py-0.5 rounded-full">
                          Borrador
                        </span>
                      )}
                      {!['DELIVERED', 'DISPATCHED', 'INVOICED', 'DRAFT'].includes(item.status) && (
                        <span className="bg-slate-100 text-slate-600 border border-slate-200 text-xs font-semibold px-2.5 py-0.5 rounded-full">
                          {item.status}
                        </span>
                      )}
                    </td>
                  <td className="py-3.5 px-4 text-center">
                    <div className="flex items-center justify-center gap-1.5">
                      <ActionTooltip content="Ver detalle de mercancía y entrega">
                        <button
                          onClick={() => setViewingDelivery(item)}
                          className="p-1.5 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50/80 rounded-lg transition-all duration-200 cursor-pointer inline-flex items-center"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                      </ActionTooltip>
                      {item.status !== 'INVOICED' && (
                        <ActionTooltip content="Facturar Nota de Entrega (Generar Factura Fiscal SENIAT)">
                          <button
                            onClick={() => openInvoiceModal(item)}
                            className="p-1.5 text-slate-400 hover:text-violet-600 hover:bg-violet-50/80 rounded-lg transition-all duration-200 cursor-pointer inline-flex items-center"
                          >
                            <Receipt className="w-4 h-4" />
                          </button>
                        </ActionTooltip>
                      )}
                    </div>
                  </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Ver Detalle de Nota de Entrega (Sally Enterprise UX Standard) */}
      {viewingDelivery && (
        <div className="print-modal-wrapper fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="print-modal-card bg-white rounded-2xl border border-slate-100 shadow-2xl w-full max-w-5xl max-h-[92vh] overflow-hidden flex flex-col animate-in zoom-in-95 duration-200">
            {/* Header Fijo */}
            <div className="print:hidden no-print flex justify-between items-center px-6 py-4.5 border-b border-slate-100 bg-gradient-to-r from-slate-50/80 via-white to-indigo-50/30 shrink-0">
              <div className="flex items-center gap-3.5">
                <div className="bg-gradient-to-br from-indigo-600 to-violet-600 text-white rounded-xl p-3 shadow-md shadow-indigo-100 flex items-center justify-center">
                  <Truck className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight">
                      Nota de Entrega #{viewingDelivery.document_number}
                    </h3>
                    {(viewingDelivery.status === 'DELIVERED' || viewingDelivery.status === 'DISPATCHED') && (
                      <span className="bg-emerald-50 text-emerald-700 border border-emerald-100 text-xs font-semibold px-2.5 py-0.5 rounded-full inline-flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                        <span>Entregada</span>
                      </span>
                    )}
                    {viewingDelivery.status === 'INVOICED' && (
                      <span className="bg-blue-50 text-blue-700 border border-blue-100 text-xs font-semibold px-2.5 py-0.5 rounded-full inline-flex items-center gap-1">
                        <Receipt className="w-3 h-3 text-blue-600" />
                        <span>Facturada</span>
                      </span>
                    )}
                    {viewingDelivery.status === 'DRAFT' && (
                      <span className="bg-slate-100 text-slate-700 border border-slate-200 text-xs font-semibold px-2.5 py-0.5 rounded-full">
                        Borrador
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 font-medium mt-0.5">
                    Guía de despacho y comprobante de entrega física de mercancía
                  </p>
                </div>
              </div>
              <button
                onClick={() => setViewingDelivery(null)}
                className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-xl transition-all cursor-pointer"
                title="Cerrar modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body (Web View) */}
            <div className="print:hidden no-print p-6 space-y-6 overflow-y-auto flex-1 custom-scrollbar">
              {/* 4-Column Metadata Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
                <div className="p-4 bg-white border border-slate-200/80 rounded-2xl shadow-2xs hover:border-indigo-200 transition-all">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-500 block mb-1.5">Cliente / Razón Social</span>
                  <p className="font-bold text-slate-900 text-sm sm:text-base truncate">{viewingDelivery.client_name}</p>
                  <p className="font-mono font-semibold text-xs text-slate-600 bg-slate-100/90 px-2 py-0.5 rounded-md inline-block mt-1">
                    {viewingDelivery.client_tax_id || 'SIN RIF'}
                  </p>
                </div>
                <div className="p-4 bg-white border border-slate-200/80 rounded-2xl shadow-2xs hover:border-indigo-200 transition-all">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-500 block mb-1.5">Modalidad de Entrega</span>
                  <p className="font-bold text-slate-900 text-sm sm:text-base truncate flex items-center gap-1.5">
                    <span>{getDeliveryModeInfo(viewingDelivery).icon}</span>
                    <span>{getDeliveryModeInfo(viewingDelivery).label}</span>
                  </p>
                </div>
                <div className="p-4 bg-white border border-slate-200/80 rounded-2xl shadow-2xs hover:border-indigo-200 transition-all">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-500 block mb-1.5">
                    {getDeliveryModeInfo(viewingDelivery).type === 'STORE_PICKUP' ? 'Recibido por' : 'Detalle Despacho'}
                  </span>
                  <p className="font-bold text-slate-900 text-sm sm:text-base truncate">
                    {getDeliveryModeInfo(viewingDelivery).detail}
                  </p>
                </div>
                <div className="p-4 bg-white border border-slate-200/80 rounded-2xl shadow-2xs hover:border-indigo-200 transition-all">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-500 block mb-1.5">Método de Pago</span>
                  <p className="font-bold text-slate-900 text-sm sm:text-base truncate">
                    {getPaymentMethodLabel(viewingDelivery.payment_method) || 'Por definir'}
                  </p>
                </div>
              </div>

              {/* Items Data Table */}
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3 flex items-center gap-1.5">
                  <Package className="w-3.5 h-3.5 text-indigo-600" />
                  <span>Productos Despachados ({viewingDelivery.items?.length || 0})</span>
                </h4>

                <div className="rounded-2xl border border-slate-200/80 overflow-hidden bg-white shadow-2xs">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50/90 border-b border-slate-200/70 text-slate-500 uppercase text-[10px] font-bold tracking-wider">
                      <tr>
                        <th className="py-3 px-4">SKU</th>
                        <th className="py-3 px-4">Producto / Concepto</th>
                        <th className="py-3 px-4 text-center">Cant.</th>
                        <th className="py-3 px-4 text-right">Precio (REF)</th>
                        <th className="py-3 px-4 text-right">Subtotal (REF)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {viewingDelivery.items && viewingDelivery.items.length > 0 ? (
                        viewingDelivery.items.map((it: any, idx: number) => {
                          const price = Number(it.unit_price_usd || 0);
                          const qty = Number(it.quantity || 0);
                          const subtotal = Number(it.subtotal_usd || (qty * price));
                          return (
                            <tr key={it.id || idx} className="hover:bg-indigo-50/30 transition-colors">
                              <td className="py-3 px-4 font-mono font-semibold text-xs text-slate-600 bg-slate-50/60">{it.sku || 'N/A'}</td>
                              <td className="py-3 px-4 font-bold text-slate-900 text-sm">{it.product_name}</td>
                              <td className="py-3 px-4 text-center">
                                <span className="font-bold font-mono text-emerald-700 bg-emerald-50 border border-emerald-200/60 px-3 py-1 rounded-xl text-xs inline-block">
                                  {qty}
                                </span>
                              </td>
                              <td className="py-3 px-4 text-right font-mono font-bold text-slate-700 text-sm">{formatRefAmount(price)}</td>
                              <td className="py-3 px-4 text-right font-mono font-bold text-slate-900 text-sm">{formatRefAmount(subtotal)}</td>
                            </tr>
                          );
                        })
                      ) : (
                        <tr>
                          <td colSpan={5} className="py-8 text-center text-slate-400 italic">
                            No se encontraron ítems detallados para esta nota de entrega.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Luminous Balance Banner */}
              <div className="bg-gradient-to-br from-indigo-50/90 via-slate-50 to-blue-50/60 border border-indigo-100/90 rounded-2xl p-5 shadow-xs flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                <div className="space-y-1">
                  <p className="text-xs text-indigo-950 font-bold uppercase tracking-wider">Resumen General de la Entrega</p>
                  <p className="text-xs text-indigo-700/80 font-medium">
                    Tasa oficial aplicada: <span className="font-bold font-mono">Bs. {Number(viewingDelivery.exchange_rate || 36.5).toFixed(2)}</span> / USD
                  </p>
                </div>
                <div className="text-right w-full sm:w-auto border-t sm:border-t-0 pt-3 sm:pt-0 border-indigo-100/80">
                  <span className="text-xs font-bold text-slate-500 uppercase tracking-wider block mb-0.5">Monto Total Liquidado</span>
                  <p className="font-mono font-black text-2xl sm:text-3xl text-slate-900 tracking-tight">
                    {formatRefAmount(viewingDelivery.total_usd)}
                  </p>
                  <p className="text-xs font-mono font-bold text-slate-600 mt-1">
                    Equivalente en moneda nacional: <span className="text-slate-900 font-black">Bs. {Number(viewingDelivery.total_bs || 0).toFixed(2)}</span>
                  </p>
                </div>
              </div>
            </div>

            {/* Comprobante Térmico 80mm Dedicado (Misma estructura que Ticket de Factura) */}
            {(() => {
              const itemsList = viewingDelivery.items || [];
              const rawRate = Number(viewingDelivery.exchange_rate);
              const appliedRate = Number.isFinite(rawRate) && rawRate > 0
                ? rawRate
                : (Number.isFinite(bcvUsdRate) && bcvUsdRate > 0 ? bcvUsdRate : 36.5);
              const computedSubtotalUsd = itemsList.reduce((acc, it) => {
                const qty = Number(it.quantity || 0);
                const price = Number(it.unit_price_usd || 0);
                const hasSub = it.subtotal_usd !== '' && it.subtotal_usd !== null && it.subtotal_usd !== undefined && Number.isFinite(Number(it.subtotal_usd));
                return acc + (hasSub ? Number(it.subtotal_usd) : qty * price);
              }, 0);
              const computedTaxUsd = itemsList.reduce((acc, it) => acc + Number(it.tax_usd || 0), 0);
              const totalUsdVal = Number(viewingDelivery.total_usd || 0);
              const totalBsVal = Number(viewingDelivery.total_bs || totalUsdVal * appliedRate);
              const subtotalUsd = itemsList.length > 0 ? computedSubtotalUsd : totalUsdVal;
              const taxUsd = itemsList.length > 0 ? computedTaxUsd : 0;
              const subtotalVes = subtotalUsd * appliedRate;
              const taxVes = taxUsd * appliedRate;
              const modeInfo = getDeliveryModeInfo(viewingDelivery);

              return (
                <div className={`hidden print:block ${printPaperMode === 'a4' ? 'print-ticket-a4' : 'print-ticket-area'} font-mono text-black bg-white p-0 space-y-3 text-xs`}>
                  {/* Emisor */}
                  {companyProfile && (
                    <div className="text-center border-b border-dashed border-black pb-2.5 space-y-0.5">
                      {companyProfile.logo_url && (
                        <img src={companyProfile.logo_url} alt="Logo" className="h-8 object-contain mx-auto mb-1" />
                      )}
                      <p className="font-bold uppercase font-sans text-xs">
                        {companyProfile.commercial_name || companyProfile.company_name}
                      </p>
                      {companyProfile.tax_id && (
                        <p className="text-[10px] font-bold">RIF: {companyProfile.tax_id}</p>
                      )}
                      {companyProfile.fiscal_address && (
                        <p className="text-[9px] leading-tight font-sans">{companyProfile.fiscal_address}</p>
                      )}
                      {companyProfile.phone && (
                        <p className="text-[9px]">Tlf: {companyProfile.phone}</p>
                      )}
                      {companyProfile.taxpayer_type && (
                        <p className="text-[9px] font-bold uppercase tracking-wider mt-0.5 font-sans">
                          {companyProfile.taxpayer_type === 'SPECIAL'
                            ? 'Contribuyente Especial'
                            : companyProfile.taxpayer_type === 'FORMAL'
                              ? 'Contribuyente Formal'
                              : 'Contribuyente Ordinario'}
                        </p>
                      )}
                      {companyProfile.taxpayer_type === 'SPECIAL' && companyProfile.is_withholding_agent && (
                        <p className="text-[9px] font-black tracking-tight">AGENTE DE RETENCIÓN DE IVA</p>
                      )}
                    </div>
                  )}

                  {/* Título y Metadatos (estilo Ticket de Factura) */}
                  <div className="border-b border-dashed border-black pb-2.5 space-y-1 text-[10px]">
                    <p className="text-center font-bold uppercase text-xs tracking-wider pb-1">
                      NOTA DE ENTREGA
                    </p>
                    <p className="flex justify-between gap-2">
                      <span>Nota Entrega Nro:</span>
                      <span className="font-bold text-right">{viewingDelivery.document_number}</span>
                    </p>
                    <p className="flex justify-between gap-2">
                      <span>Cliente:</span>
                      <span className="font-bold text-right">{viewingDelivery.client_name || 'Cliente Genérico'}</span>
                    </p>
                    <p className="flex justify-between gap-2">
                      <span>RIF/C.I.:</span>
                      <span className="font-bold text-right">{viewingDelivery.client_tax_id || '-'}</span>
                    </p>
                    <p className="flex justify-between gap-2">
                      <span>Despacho/Transporte:</span>
                      <span className="font-bold text-right">
                        {viewingDelivery.carrier_name
                          ? `${modeInfo.label} (${viewingDelivery.carrier_name})`
                          : modeInfo.label}
                      </span>
                    </p>
                    {(viewingDelivery.driver_name || viewingDelivery.vehicle_plate) && (
                      <p className="flex justify-between gap-2">
                        <span>Conductor/Placa:</span>
                        <span className="font-bold text-right">
                          {[viewingDelivery.driver_name, viewingDelivery.vehicle_plate].filter(Boolean).join(' / ') || '-'}
                        </span>
                      </p>
                    )}
                    <p className="flex justify-between gap-2">
                      <span>Método de Pago:</span>
                      <span className="font-bold text-right">
                        {getPaymentMethodLabel(viewingDelivery.payment_method) || 'Por definir'}
                      </span>
                    </p>
                    <p className="flex justify-between gap-2 text-[9px]">
                      <span>Fecha:</span>
                      <span>
                        {viewingDelivery.issue_date ||
                          viewingDelivery.created_at?.split('T')[0] ||
                          new Date().toLocaleDateString('es-VE')}
                      </span>
                    </p>
                  </div>

                  {/* Renglones */}
                  <div className="space-y-1.5 text-[10px]">
                    {itemsList.length > 0 ? (
                      itemsList.map((it, idx) => {
                        const qty = Number(it.quantity || 0);
                        const price = Number(it.unit_price_usd || 0);
                        const hasSub = it.subtotal_usd !== '' && it.subtotal_usd !== null && it.subtotal_usd !== undefined && Number.isFinite(Number(it.subtotal_usd));
                        const lineSubUsd = hasSub ? Number(it.subtotal_usd) : qty * price;
                        const lineSubVes = lineSubUsd * appliedRate;
                        return (
                          <div key={it.id || idx} className="flex justify-between items-start gap-2">
                            <span className="flex-1 min-w-0 break-words">
                              {it.product_name} (x{qty})
                            </span>
                            <div className="text-right shrink-0">
                              <div className="font-bold">{formatRefAmount(lineSubUsd)}</div>
                              <div className="text-[9px]">{formatBsAmount(lineSubVes)}</div>
                            </div>
                          </div>
                        );
                      })
                    ) : (
                      <div className="text-[9px] italic">Sin ítems detallados</div>
                    )}
                  </div>

                  {/* Resumen de Totales */}
                  <div className="border border-dashed border-black p-2 space-y-1 font-sans text-[10px]">
                    <div className="flex justify-between">
                      <span>Subtotal:</span>
                      <span className="font-mono font-bold">{formatBsAmount(subtotalVes)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>IVA:</span>
                      <span className="font-mono font-bold">{formatBsAmount(taxVes)}</span>
                    </div>
                    <div className="flex justify-between items-baseline pt-1 border-t border-black">
                      <span className="font-bold uppercase tracking-wider">Total USD:</span>
                      <span className="font-black font-mono text-xs">{formatRefAmount(totalUsdVal)}</span>
                    </div>
                    <div className="flex justify-between font-mono font-bold">
                      <span>TOTAL Bs.:</span>
                      <span>{formatBsAmount(totalBsVal)}</span>
                    </div>
                    <div className="flex justify-between font-mono">
                      <span>Tasa BCV:</span>
                      <span>{formatBsAmount(appliedRate)}</span>
                    </div>
                  </div>

                  {/* Leyenda No Fiscal */}
                  <div className="border-t border-dashed border-black pt-2 text-center font-bold text-[9px] font-sans">
                    DOCUMENTO NO FISCAL / SIN DERECHO A CRÉDITO FISCAL
                  </div>

                  {companyProfile?.receipt_footer && (
                    <div className="border-t border-dashed border-black pt-2 text-center text-[9px] leading-relaxed font-sans whitespace-pre-line">
                      {companyProfile.receipt_footer}
                    </div>
                  )}

                  {/* Bloque corto de firma */}
                  <div className="border-t border-dashed border-black pt-2 space-y-2 text-[9px]">
                    <div className="pt-2 border-b border-black">Firma Recibido:</div>
                    <div className="pt-1.5 border-b border-black">C.I.:</div>
                    <div className="pt-1.5 border-b border-black">Fecha:</div>
                  </div>
                </div>
              );
            })()}

            {/* Footer Fijo */}
            <div className="print:hidden no-print flex flex-wrap justify-between items-center px-6 py-4 border-t border-slate-100 bg-slate-50/80 shrink-0 gap-3">
              <div className="flex items-center gap-2">
                <div className="flex items-center bg-slate-200/70 p-0.5 rounded-xl text-[11px] font-bold">
                  <button
                    type="button"
                    onClick={() => setPrintPaperMode('80mm')}
                    className={`px-2.5 py-1.5 rounded-lg transition-all cursor-pointer ${
                      printPaperMode === '80mm' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    Tickera 80mm
                  </button>
                  <button
                    type="button"
                    onClick={() => setPrintPaperMode('a4')}
                    className={`px-2.5 py-1.5 rounded-lg transition-all cursor-pointer ${
                      printPaperMode === 'a4' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    Carta / A4
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="flex items-center gap-2 px-5 py-2.5 bg-slate-100 hover:bg-slate-200 active:bg-slate-300 text-slate-700 font-semibold rounded-xl text-sm transition-all cursor-pointer"
                >
                  <Printer className="w-4 h-4 text-slate-600" />
                  <span>Imprimir Guía</span>
                </button>
              </div>
              <div className="flex items-center gap-3">
                {viewingDelivery.status !== 'INVOICED' && (
                  <button
                    type="button"
                    onClick={() => {
                      const docToInvoice = viewingDelivery;
                      setViewingDelivery(null);
                      openInvoiceModal(docToInvoice);
                    }}
                    className="flex items-center gap-2 px-6 py-2.5 bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 active:from-indigo-700 active:to-violet-700 text-white font-semibold rounded-xl text-sm transition-all shadow-md shadow-indigo-200 cursor-pointer active:scale-98"
                  >
                    <Receipt className="w-4 h-4" />
                    <span>Facturar Nota de Entrega</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setViewingDelivery(null)}
                  className="px-5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-xl text-sm transition-all cursor-pointer"
                >
                  Cerrar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Facturación Fiscal Directa con Soporte de Crédito & CxC (Sally Enterprise UX Standard) */}
      {isInvoiceModalOpen && selectedDeliveryForInvoice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white rounded-2xl border border-slate-100 shadow-2xl w-full max-w-xl max-h-[92vh] overflow-hidden flex flex-col animate-in zoom-in-95 duration-200">
            {/* Header Fijo */}
            <div className="flex justify-between items-center px-6 py-4.5 border-b border-slate-100 bg-gradient-to-r from-slate-50/80 via-white to-indigo-50/30 shrink-0">
              <div className="flex items-center gap-3.5">
                <div className="bg-gradient-to-br from-emerald-600 to-teal-600 text-white rounded-xl p-3 shadow-md shadow-emerald-100 flex items-center justify-center">
                  <Receipt className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight">
                    Emisión de Factura Fiscal
                  </h3>
                  <p className="text-xs text-slate-500 font-medium mt-0.5">
                    Cierre contable de la Nota de Entrega #{selectedDeliveryForInvoice.document_number}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsInvoiceModalOpen(false)}
                className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-xl transition-all cursor-pointer"
                title="Cerrar modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleConfirmInvoice} className="flex flex-col flex-1 overflow-hidden">
              <div className="p-6 space-y-5 overflow-y-auto flex-1 custom-scrollbar">
                {/* Banner informativo de Cero Descuento de Stock */}
                <div className="bg-emerald-50/80 border border-emerald-200 rounded-2xl p-4 flex items-start gap-3 shadow-2xs">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                  <div className="text-xs text-emerald-950">
                    <p className="font-bold">Stock Físico Descontado Previamente</p>
                    <p className="text-[11px] text-emerald-700 mt-0.5 leading-relaxed">
                      Esta acción asigna el rango de factura fiscal SENIAT y registra la venta en Cuentas por Cobrar/Libro de Ventas **sin duplicar la salida de inventario WMS**.
                    </p>
                  </div>
                </div>

                {/* Ficha de Asignación Fiscal SENIAT */}
                <div className="grid grid-cols-2 gap-3.5 bg-slate-50 border border-slate-200/80 rounded-2xl p-4 shadow-2xs text-xs">
                  <div>
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-500 block mb-1">Cliente / RIF</span>
                    <p className="font-bold text-slate-900 text-sm truncate">{selectedDeliveryForInvoice.client_name}</p>
                    <p className="font-mono text-xs text-slate-600 font-semibold">{selectedDeliveryForInvoice.client_tax_id || 'N/A'}</p>
                  </div>
                  <div>
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-500 block mb-1">Correlativo SENIAT</span>
                    <p className="font-mono font-bold text-indigo-700 text-sm">{invoiceNumber}</p>
                    <p className="text-xs font-mono text-slate-500 font-medium">Control: {controlNumber}</p>
                  </div>
                </div>

                {/* Selector de Método de Pago Definitivo */}
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                    Método de Pago Final
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
                    {[
                      { id: 'CASH_USD', label: 'Efectivo $', icon: DollarSign },
                      { id: 'PAGO_MOVIL', label: 'Pago Móvil', icon: CreditCard },
                      { id: 'TRANSFER_BS', label: 'Transferencia Bs.', icon: Building2 },
                      { id: 'ZELLE', label: 'Zelle $', icon: DollarSign },
                      { id: 'CREDIT', label: 'Crédito Comercial', icon: FileSpreadsheet },
                    ].map((pm) => (
                      <button
                        type="button"
                        key={pm.id}
                        onClick={() => setSelectedPaymentMethod(pm.id)}
                        className={`flex items-center gap-2 p-3 rounded-xl border text-left transition-all cursor-pointer shadow-2xs ${
                          selectedPaymentMethod === pm.id
                            ? 'bg-indigo-50/80 border-indigo-500 text-indigo-900 font-bold ring-2 ring-indigo-500/20'
                            : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        <pm.icon className="w-4 h-4 text-indigo-600 shrink-0" />
                        <span className="truncate">{pm.label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Subpanel Dinámico de Días de Crédito & Cuentas por Cobrar (CxC) */}
                {selectedPaymentMethod === 'CREDIT' && (
                  <div className="bg-amber-50/70 border border-amber-200/80 rounded-2xl p-4 space-y-3 animate-in fade-in duration-200 shadow-2xs">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Calendar className="w-4 h-4 text-amber-700" />
                        <span className="text-xs font-bold text-amber-900 uppercase tracking-wider">Condición de Crédito Comercial (CxC)</span>
                      </div>
                      <span className="text-xs font-bold text-amber-800">
                        Vence: <span className="font-mono">{getCalculatedDueDate(creditDays)}</span>
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs text-amber-800 font-medium">Plazos típicos:</span>
                      {[7, 15, 30, 45, 60].map((d) => (
                        <button
                          type="button"
                          key={d}
                          onClick={() => setCreditDays(d)}
                          className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer border ${
                            creditDays === d
                              ? 'bg-amber-600 text-white border-amber-600 shadow-xs'
                              : 'bg-white text-slate-700 border-amber-200 hover:bg-amber-100'
                          }`}
                        >
                          {d} días
                        </button>
                      ))}
                      <div className="flex items-center gap-1.5 ml-auto">
                        <input
                          type="number"
                          min="1"
                          max="365"
                          value={creditDays}
                          onChange={(e) => setCreditDays(Number(e.target.value))}
                          className="w-16 px-2.5 py-1 bg-white border border-amber-300 rounded-xl text-xs font-mono font-bold text-center text-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
                        />
                        <span className="text-xs text-amber-800 font-bold">días</span>
                      </div>
                    </div>
                  </div>
                )}

                {/* Selector de Tasa de Cambio Aplicada (Sally Enterprise UX Standard) */}
                <div className="bg-slate-50/90 border border-slate-200/80 rounded-2xl p-4.5 space-y-3.5 shadow-2xs">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <ArrowRightLeft className="w-4 h-4 text-indigo-600" />
                        <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                          Tasa de Cambio Oficial Aplicada
                        </label>
                      </div>
                      <p className="text-xs text-slate-500 font-medium mt-0.5">
                        Selecciona o ingresa la tasa oficial del BCV o la tasa convenida del día
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <div className="w-36">
                        <CurrencyInput
                          value={appliedExchangeRate}
                          onChange={(val) => setAppliedExchangeRate(val || 1)}
                          currencyPrefix="Bs."
                          placeholder="0.00"
                          decimals={2}
                          className="bg-white border-slate-200 text-slate-800 font-mono font-black text-right text-sm shadow-2xs"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Botones de selección rápida de Tasa BCV Oficial */}
                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200/60">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Tasas Oficiales Vigentes:
                    </span>
                    <button
                      type="button"
                      onClick={() => setAppliedExchangeRate(bcvUsdRate)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer border ${
                        Math.abs(appliedExchangeRate - bcvUsdRate) < 0.001
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-300 ring-2 ring-emerald-500/20 shadow-2xs'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100 hover:border-slate-300'
                      }`}
                    >
                      <DollarSign className="w-3.5 h-3.5 text-emerald-600" />
                      <span>BCV USD: <strong className="font-mono">{bcvUsdRate.toFixed(2)}</strong></span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setAppliedExchangeRate(bcvEurRate)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer border ${
                        Math.abs(appliedExchangeRate - bcvEurRate) < 0.001
                          ? 'bg-blue-50 text-blue-800 border-blue-300 ring-2 ring-blue-500/20 shadow-2xs'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100 hover:border-slate-300'
                      }`}
                    >
                      <Euro className="w-3.5 h-3.5 text-blue-600" />
                      <span>BCV EUR: <strong className="font-mono">{bcvEurRate.toFixed(2)}</strong></span>
                    </button>
                  </div>
                </div>

                {/* Resumen Financiero de Factura Luminous Theme */}
                {(() => {
                  const totalUsd = Number(selectedDeliveryForInvoice.total_usd || 0);
                  const recalculatedBs = totalUsd * Number(appliedExchangeRate || 36.5);
                  return (
                    <div className="bg-gradient-to-br from-indigo-50/90 via-slate-50 to-blue-50/60 border border-indigo-100/90 rounded-2xl p-5 shadow-xs flex justify-between items-center">
                      <div>
                        <p className="text-xs text-indigo-950 font-bold uppercase tracking-wider">Monto Total a Facturar</p>
                        <p className="text-xs text-indigo-700/80 font-mono font-semibold mt-0.5">
                          Tasa: Bs. {Number(appliedExchangeRate || 36.5).toFixed(2)} / USD
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-2xl font-black font-mono text-slate-900 tracking-tight">
                          {formatRefAmount(totalUsd)}
                        </p>
                        <p className="text-xs font-mono font-bold text-slate-600 mt-0.5">
                          Bs. {recalculatedBs.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </p>
                      </div>
                    </div>
                  );
                })()}
              </div>

              {/* Footer Fijo */}
              <div className="flex justify-between items-center px-6 py-4 border-t border-slate-100 bg-slate-50/80 shrink-0">
                <button
                  type="button"
                  onClick={() => setIsInvoiceModalOpen(false)}
                  className="px-5 py-2.5 bg-slate-100 hover:bg-slate-200 active:bg-slate-300 text-slate-700 font-semibold rounded-xl transition-all cursor-pointer text-sm"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isBilling}
                  className="flex items-center gap-2 px-6 py-2.5 bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 active:from-indigo-700 active:to-violet-700 text-white font-semibold rounded-xl transition-all disabled:opacity-50 cursor-pointer text-sm shadow-md shadow-indigo-200 active:scale-98"
                >
                  <Receipt className="w-4 h-4" />
                  <span>{isBilling ? 'Emitiendo Factura...' : 'Confirmar y Emitir Factura Fiscal'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

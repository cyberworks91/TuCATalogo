import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  X, Sparkles, Clock, AlertTriangle,
  Plus, CreditCard, RefreshCw, ShieldCheck,
  Upload, ArrowLeft, Copy, ExternalLink, CalendarClock, CheckCircle2
} from 'lucide-react';
import { motion } from 'motion/react';
import { toast } from 'sonner';
import { Catalog, CatalogPlanInfo, PlanConfig, GlobalSettings, User } from '../types';
import { dbService, storageService } from '../lib/supabase-service';
import { getCatalogActivationInfo } from '../lib/utils';

const DEFAULT_PLANS: PlanConfig[] = [
  {
    id: 'free',
    name: 'Plan Gratuito',
    duration_months: 0,
    price_per_month: 0,
    total_price: 0,
    max_products: 3,
    allow_carousel: false,
    is_free: true,
    badge: 'Gratis',
    description: 'Hasta 3 productos activos únicamente.'
  },
  {
    id: 'base',
    name: 'Plan Base (1 Mes)',
    duration_months: 1,
    price_per_month: 1000,
    total_price: 1000,
    max_products: null,
    allow_carousel: true,
    is_free: false,
    badge: 'Mensual',
    description: 'Productos ilimitados y carrusel personalizado.'
  },
  {
    id: '3months',
    name: 'Plan 3 Meses',
    duration_months: 3,
    price_per_month: 900,
    total_price: 2700,
    max_products: null,
    allow_carousel: true,
    is_free: false,
    badge: 'Ahorra 10%',
    description: '900 CUP / mes (Total 2,700 CUP).'
  },
  {
    id: '6months',
    name: 'Plan 6 Meses',
    duration_months: 6,
    price_per_month: 800,
    total_price: 4800,
    max_products: null,
    allow_carousel: true,
    is_free: false,
    badge: 'Más Popular',
    description: '800 CUP / mes (Total 4,800 CUP).'
  },
  {
    id: '1year',
    name: 'Plan 1 Año',
    duration_months: 12,
    price_per_month: 700,
    total_price: 8400,
    max_products: null,
    allow_carousel: true,
    is_free: false,
    badge: 'Mejor Precio',
    description: '700 CUP / mes (Total 8,400 CUP).'
  }
];

interface UserPlansModalProps {
  user: User;
  onClose: () => void;
  currentCatalog?: Catalog | null;
  initialCatalogToRenew?: Catalog | null;
  onCatalogUpdated?: (updatedCatalog: Catalog) => void;
}

export const UserPlansModal: React.FC<UserPlansModalProps> = ({
  user,
  onClose,
  currentCatalog = null,
  initialCatalogToRenew = null,
  onCatalogUpdated
}) => {
  const navigate = useNavigate();
  const [catalogs, setCatalogs] = useState<Catalog[]>([]);
  const [globalSettings, setGlobalSettings] = useState<GlobalSettings | null>(null);
  const [loading, setLoading] = useState(true);

  // Renewal / activation state inside modal
  const [renewingCatalog, setRenewingCatalog] = useState<Catalog | null>(initialCatalogToRenew);
  const [selectedPlan, setSelectedPlan] = useState<PlanConfig | null>(null);
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [receiptPreview, setReceiptPreview] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [copiedCard, setCopiedCard] = useState(false);

  const filterUserCatalogs = (allCatalogs: Catalog[]): Catalog[] => {
    const matched = allCatalogs.filter((c: any) =>
      c.id === user.catalog_id ||
      (currentCatalog && c.id === currentCatalog.id) ||
      c.owner_id === user.id ||
      c.user_id === user.id
    );

    if (matched.length === 0 && currentCatalog) {
      return [currentCatalog];
    }
    return matched.filter(c => !(c.is_deleted || c.settings?.is_deleted));
  };

  useEffect(() => {
    const loadData = async () => {
      setLoading(true);
      try {
        const [settings, allCatalogs] = await Promise.all([
          dbService.getGlobalSettings(),
          dbService.getCatalogs(true)
        ]);
        setGlobalSettings(settings);
        setCatalogs(filterUserCatalogs(allCatalogs));

        const availablePlans =
          settings?.plans && settings.plans.length > 0 ? settings.plans : DEFAULT_PLANS;

        if (initialCatalogToRenew && !selectedPlan) {
          const defaultPaid =
            availablePlans.find(p => !p.is_free && p.total_price > 0) || null;
          setSelectedPlan(defaultPaid);
        }
      } catch (err) {
        console.error('Error loading user plans:', err);
        if (currentCatalog) {
          setCatalogs([currentCatalog]);
        }
      } finally {
        setLoading(false);
      }
    };

    loadData();
  }, [user.id, user.catalog_id, currentCatalog?.id]);

  const plansList = useMemo(() => {
    return globalSettings?.plans && globalSettings.plans.length > 0
      ? globalSettings.plans
      : DEFAULT_PLANS;
  }, [globalSettings]);

  const cardTarget = globalSettings?.bank_card_number || '9205-9598-7867-5215';
  const cardOwner = globalSettings?.bank_card_owner || 'TuCATalogo Pagos (Transfermóvil/BM)';

  const handleCopyCard = () => {
    navigator.clipboard.writeText(cardTarget.replace(/[\s-]+/g, ''));
    setCopiedCard(true);
    toast.success('¡Número de tarjeta copiado al portapapeles!');
    setTimeout(() => setCopiedCard(false), 3000);
  };

  const handleReceiptChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      setReceiptFile(file);
      setReceiptPreview(URL.createObjectURL(file));
    }
  };

  const openPlanSelectionForCatalog = (cat: Catalog) => {
    setRenewingCatalog(cat);
    const defaultPaid =
      plansList.find(p => !p.is_free && p.total_price > 0) || null;
    setSelectedPlan(defaultPaid);
    setReceiptFile(null);
    setReceiptPreview('');
  };

  const handleSubmitRenewal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!renewingCatalog || !selectedPlan) return;

    if (!selectedPlan.is_free && selectedPlan.total_price > 0 && !receiptFile) {
      toast.error('Por favor sube la captura del comprobante de pago');
      return;
    }

    setIsSubmitting(true);
    try {
      let receiptUrl = '';
      if (receiptFile) {
        const fileName = `renewal-${renewingCatalog.id}-${Date.now()}-${receiptFile.name}`;
        receiptUrl = await storageService.uploadFile('payments', receiptFile, fileName);
      }

      const prevPlan = renewingCatalog.settings?.plan;
      const isFree = Boolean(selectedPlan.is_free || selectedPlan.total_price === 0);
      const updatedPlan: CatalogPlanInfo = {
        ...(prevPlan || {
          max_products: selectedPlan.max_products,
          allow_carousel: selectedPlan.allow_carousel
        }),
        plan_id: selectedPlan.id,
        plan_name: selectedPlan.name,
        plan_status: isFree ? 'active' : 'pending',
        duration_months: selectedPlan.duration_months,
        max_products: selectedPlan.max_products,
        allow_carousel: selectedPlan.allow_carousel,
        payment_amount: selectedPlan.total_price,
        payment_receipt_url: receiptUrl || prevPlan?.payment_receipt_url,
        payment_submitted_at: new Date().toISOString(),
        expires_at: isFree ? (prevPlan?.expires_at ?? null) : (prevPlan?.expires_at ?? null)
      };

      const updatedCatalog = await dbService.updateCatalog(renewingCatalog.id, {
        settings: {
          ...renewingCatalog.settings,
          plan: updatedPlan
        }
      });

      toast.success(
        isFree
          ? 'Plan actualizado a Gratuito'
          : '¡Solicitud enviada! Tu comprobante será revisado por un administrador de 1h a 12h.'
      );

      if (updatedCatalog && onCatalogUpdated) {
        onCatalogUpdated(updatedCatalog);
      }

      setRenewingCatalog(null);
      setSelectedPlan(null);
      setReceiptFile(null);
      setReceiptPreview('');

      const refreshed = await dbService.getCatalogs(true);
      setCatalogs(filterUserCatalogs(refreshed));
    } catch (err: any) {
      toast.error(err?.message || 'Error al actualizar el plan');
    } finally {
      setIsSubmitting(false);
    }
  };

  const hasUsedFreePlan = catalogs.some(c => {
    const planObj = c.settings?.plan;
    return (
      planObj?.plan_id === 'free' ||
      planObj?.plan_name?.toLowerCase().includes('gratuito')
    );
  });

  const activeCount = catalogs.filter(c => !getCatalogActivationInfo(c).isExpired).length;
  const expiredCount = catalogs.filter(c => getCatalogActivationInfo(c).isExpired).length;

  const renewingInfo = renewingCatalog ? getCatalogActivationInfo(renewingCatalog) : null;

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[150] flex items-center justify-center p-4">
      <motion.div
        initial={{ scale: 0.9, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.9, opacity: 0 }}
        className="bg-white rounded-3xl p-6 sm:p-8 max-w-2xl w-full shadow-2xl relative max-h-[90vh] overflow-y-auto flex flex-col"
      >
        {/* Close button */}
        <button
          onClick={onClose}
          className="absolute top-5 right-5 p-2 hover:bg-gray-100 rounded-full text-gray-400 hover:text-gray-600 transition-colors"
          aria-label="Cerrar"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Modal Header */}
        <div className="flex items-center gap-3 mb-6">
          <div className="w-12 h-12 bg-orange-100 text-orange-600 rounded-2xl flex items-center justify-center shrink-0">
            <Sparkles className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-2xl font-black text-gray-900">Mis Planes y Catálogos</h2>
            <p className="text-xs font-bold text-gray-500 uppercase tracking-wider">
              {user.full_name || user.username} ({user.email || 'Administrador de Catálogo'})
            </p>
          </div>
        </div>

        {/* Renewal / Activation Form View */}
        {renewingCatalog && renewingInfo ? (
          <div className="space-y-6">
            <button
              onClick={() => {
                setRenewingCatalog(null);
                setSelectedPlan(null);
              }}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-gray-500 hover:text-gray-800"
            >
              <ArrowLeft className="w-4 h-4" />
              Volver a mis catálogos
            </button>

            <div
              className={`p-4 rounded-2xl border ${
                renewingInfo.isExpired
                  ? 'bg-red-50 border-red-200'
                  : 'bg-orange-50 border-orange-200'
              }`}
            >
              <h3
                className={`font-bold text-sm ${
                  renewingInfo.isExpired ? 'text-red-950' : 'text-orange-950'
                }`}
              >
                {renewingInfo.isExpired ? 'Activar Catálogo Vencido: ' : 'Alargar Activación para: '}
                <span className={renewingInfo.isExpired ? 'text-red-600' : 'text-orange-600'}>
                  {renewingCatalog.name}
                </span>
              </h3>
              <p
                className={`text-xs mt-1 ${
                  renewingInfo.isExpired ? 'text-red-800' : 'text-orange-800'
                }`}
              >
                {renewingInfo.isExpired
                  ? `Estado actual: ${renewingInfo.timeLabel}. Selecciona un plan y envía tu comprobante para volver a activar el catálogo.`
                  : renewingInfo.hasExpiryDate
                    ? `Tiempo actual restante: ${renewingInfo.timeLabel} (vence el ${renewingInfo.expiryDateLabel}). El tiempo del nuevo plan se sumará a tu vigencia actual.`
                    : 'Selecciona un plan para gestionar o ampliar la activación de tu catálogo.'}
              </p>
            </div>

            {/* Plan selection for renewal / activation */}
            <div>
              <label className="block text-xs font-bold text-gray-700 uppercase mb-3">
                Selecciona un Plan
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {plansList
                  .filter(plan => !(plan.is_free || plan.total_price === 0))
                  .map(plan => {
                    const isSelected = selectedPlan?.id === plan.id;

                    return (
                      <button
                        key={plan.id}
                        type="button"
                        onClick={() => setSelectedPlan(plan)}
                        className={`p-4 rounded-2xl border-2 text-left transition-all relative ${
                          isSelected
                            ? 'border-orange-600 bg-orange-50/50 ring-2 ring-orange-500/20'
                            : 'border-gray-200 hover:border-gray-300 bg-white'
                        }`}
                      >
                        {plan.badge && (
                          <span className="absolute top-2 right-2 px-2 py-0.5 bg-orange-600 text-white font-black text-[10px] rounded-full">
                            {plan.badge}
                          </span>
                        )}
                        <p className="font-bold text-gray-900 text-sm pr-16">{plan.name}</p>
                        <p className="text-xs text-orange-600 font-extrabold mt-1">
                          ${plan.total_price.toLocaleString()} CUP
                        </p>
                        {plan.duration_months > 0 && (
                          <p className="text-[11px] text-gray-500 font-medium mt-0.5">
                            +{plan.duration_months}{' '}
                            {plan.duration_months === 1 ? 'mes' : 'meses'} de activación
                          </p>
                        )}
                      </button>
                    );
                  })}
              </div>
            </div>

            {/* Payment step if selected paid plan */}
            {selectedPlan && !selectedPlan.is_free && selectedPlan.total_price > 0 && (
              <div className="bg-gray-50 p-5 rounded-2xl border border-gray-200 space-y-4">
                <h4 className="font-bold text-gray-900 text-sm flex items-center gap-2">
                  <CreditCard className="w-4 h-4 text-orange-600" />
                  Datos de Pago por Transferencia
                </h4>

                <div className="bg-white p-4 rounded-xl border border-gray-200 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="text-[10px] font-bold text-gray-400 uppercase">
                        Número de Tarjeta (Transfermóvil / EnZona / BM)
                      </p>
                      <p className="font-mono font-black text-gray-900 text-base">{cardTarget}</p>
                      <p className="text-xs text-gray-500 font-medium">{cardOwner}</p>
                    </div>
                    <button
                      type="button"
                      onClick={handleCopyCard}
                      className="px-3 py-1.5 bg-orange-100 text-orange-700 hover:bg-orange-200 rounded-xl font-bold text-xs flex items-center gap-1 transition-colors shrink-0"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>{copiedCard ? '¡Copiado!' : 'Copiar'}</span>
                    </button>
                  </div>
                  <div className="pt-2 border-t text-xs font-bold text-orange-600 flex justify-between">
                    <span>Monto a Transferir:</span>
                    <span className="font-black text-sm">
                      ${selectedPlan.total_price.toLocaleString()} CUP
                    </span>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 uppercase mb-2">
                    Adjuntar Comprobante de Pago *
                  </label>
                  <div className="border-2 border-dashed border-gray-300 rounded-2xl p-4 text-center hover:border-orange-500 transition-colors bg-white">
                    <input
                      type="file"
                      accept="image/*"
                      id="receipt-upload"
                      onChange={handleReceiptChange}
                      className="hidden"
                    />
                    <label htmlFor="receipt-upload" className="cursor-pointer block">
                      {receiptPreview ? (
                        <div className="space-y-2">
                          <img
                            src={receiptPreview}
                            alt="Comprobante"
                            className="h-32 mx-auto rounded-xl object-contain border"
                          />
                          <p className="text-xs text-orange-600 font-bold">Cambiar imagen</p>
                        </div>
                      ) : (
                        <div className="space-y-1">
                          <Upload className="w-8 h-8 mx-auto text-gray-400" />
                          <p className="text-xs font-bold text-gray-700">
                            Toca para subir captura del pago
                          </p>
                          <p className="text-[10px] text-gray-400">JPG, PNG o WEBP</p>
                        </div>
                      )}
                    </label>
                  </div>
                </div>
              </div>
            )}

            <div className="flex gap-3 pt-2">
              <button
                type="button"
                onClick={handleSubmitRenewal}
                disabled={isSubmitting || !selectedPlan}
                className="flex-1 bg-orange-600 text-white py-3.5 rounded-2xl font-bold text-sm hover:bg-orange-700 transition-colors shadow-lg shadow-orange-100 disabled:opacity-50"
              >
                {isSubmitting
                  ? 'Procesando...'
                  : renewingInfo.isExpired
                    ? 'Confirmar y Solicitar Activación'
                    : 'Confirmar y Alargar Activación'}
              </button>
              <button
                type="button"
                onClick={() => setRenewingCatalog(null)}
                className="px-5 bg-gray-100 text-gray-600 rounded-2xl font-bold text-sm hover:bg-gray-200 transition-colors"
              >
                Cancelar
              </button>
            </div>
          </div>
        ) : (
          /* Normal List View */
          <div className="space-y-6 flex-1">
            {/* Catalogs section */}
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <h3 className="text-sm font-bold text-gray-700 uppercase tracking-wider">
                  Tus Catálogos ({catalogs.length})
                </h3>
                {catalogs.length > 0 && (
                  <div className="flex items-center gap-2 text-[11px] font-bold">
                    {activeCount > 0 && (
                      <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                        {activeCount} {activeCount === 1 ? 'Activo' : 'Activos'}
                      </span>
                    )}
                    {expiredCount > 0 && (
                      <span className="px-2.5 py-0.5 rounded-full bg-red-50 text-red-700 border border-red-200">
                        {expiredCount} {expiredCount === 1 ? 'Vencido' : 'Vencidos'}
                      </span>
                    )}
                  </div>
                )}
              </div>

              {loading ? (
                <div className="p-8 text-center text-gray-400">
                  <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-orange-600" />
                  <p className="text-xs font-bold">Cargando tus planes...</p>
                </div>
              ) : catalogs.length === 0 ? (
                <div className="bg-gray-50 border border-dashed border-gray-300 p-6 rounded-2xl text-center space-y-3">
                  <p className="text-sm text-gray-600 font-medium">
                    Aún no has registrado ningún catálogo.
                  </p>
                  <p className="text-xs text-gray-400">
                    Crea tu primer catálogo digital en sencillos pasos.
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {catalogs.map(cat => {
                    const planObj = cat.settings?.plan;
                    const info = getCatalogActivationInfo(cat);
                    const planName = planObj?.plan_name || 'Plan Eterno';

                    return (
                      <div
                        key={cat.id}
                        className={`bg-white border-2 rounded-2xl p-4 shadow-sm transition-all space-y-3 ${
                          info.isExpired
                            ? 'border-red-200 bg-red-50/20'
                            : info.isExpiringSoon
                              ? 'border-amber-200 hover:border-amber-300'
                              : 'border-gray-100 hover:border-orange-200'
                        }`}
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-gray-100 pb-3">
                          <div>
                            <div className="flex items-center gap-2">
                              <h4 className="font-black text-gray-900 text-base">{cat.name}</h4>
                              <a
                                href={`/${cat.slug}`}
                                target="_blank"
                                rel="noreferrer"
                                className="text-orange-600 hover:text-orange-700 p-1"
                                title="Ver catálogo publicado"
                              >
                                <ExternalLink className="w-4 h-4" />
                              </a>
                            </div>
                            <p className="text-xs text-gray-400 font-semibold">URL: /{cat.slug}</p>
                          </div>

                          {/* Status badge */}
                          <div className="flex flex-wrap items-center gap-1.5">
                            {info.isPending && (
                              <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-amber-50 text-amber-800 border border-amber-300 rounded-full font-bold text-xs">
                                <Clock className="w-3.5 h-3.5 text-amber-600" />
                                Pendiente de Aprobación
                              </span>
                            )}
                            {info.isExpired ? (
                              <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-red-100 text-red-700 border border-red-300 rounded-full font-bold text-xs">
                                <AlertTriangle className="w-3.5 h-3.5" />
                                Vencido / Expirado
                              </span>
                            ) : info.isRejected ? (
                              <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-red-50 text-red-700 border border-red-200 rounded-full font-bold text-xs">
                                <AlertTriangle className="w-3.5 h-3.5" />
                                Pago Rechazado
                              </span>
                            ) : !info.isPending && (
                              <span
                                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full font-bold text-xs border ${
                                  info.isEternal
                                    ? 'bg-purple-50 text-purple-700 border-purple-200'
                                    : info.isExpiringSoon
                                      ? 'bg-amber-50 text-amber-800 border-amber-300'
                                      : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                }`}
                              >
                                {info.isEternal ? (
                                  <ShieldCheck className="w-3.5 h-3.5 text-purple-600" />
                                ) : (
                                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                                )}
                                {info.isEternal
                                  ? 'Plan Eterno / Activo'
                                  : info.isExpiringSoon
                                    ? 'Activo (Por Vencer)'
                                    : 'Plan Activo'}
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Plan & Remaining Time details */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                          <div className="bg-gray-50/80 rounded-xl px-3 py-2 border border-gray-100">
                            <span className="text-gray-400 font-semibold block text-[11px]">
                              Plan Actual
                            </span>
                            <span className="font-bold text-gray-800">{planName}</span>
                          </div>

                          <div
                            className={`rounded-xl px-3 py-2 border ${
                              info.isExpired
                                ? 'bg-red-50 border-red-200'
                                : info.isExpiringSoon
                                  ? 'bg-amber-50 border-amber-200'
                                  : info.isEternal
                                    ? 'bg-purple-50/70 border-purple-200'
                                    : 'bg-emerald-50/70 border-emerald-200'
                            }`}
                          >
                            <span className="text-gray-500 font-semibold block text-[11px]">
                              {info.isExpired ? 'Estado de Activación' : 'Tiempo Restante'}
                            </span>
                            <span
                              className={`font-black flex items-center gap-1.5 ${
                                info.isExpired
                                  ? 'text-red-700'
                                  : info.isExpiringSoon
                                    ? 'text-amber-800'
                                    : info.isEternal
                                      ? 'text-purple-700'
                                      : 'text-emerald-700'
                              }`}
                            >
                              <CalendarClock className="w-3.5 h-3.5 shrink-0" />
                              <span>
                                {info.timeLabel}
                                {info.expiryDateLabel ? ` (${info.expiryDateLabel})` : ''}
                              </span>
                            </span>
                          </div>
                        </div>

                        {/* Prompt message for active vs expired */}
                        {info.isExpired && !info.isPending && (
                          <div className="bg-red-50 border border-red-200 p-3 rounded-xl text-xs text-red-900">
                            <p className="font-bold">Catálogo vencido</p>
                            <p className="text-red-700 mt-0.5">
                              El tiempo de activación de este catálogo ha expirado. ¿Quieres activarlo ahora solicitando un plan?
                            </p>
                          </div>
                        )}

                        {!info.isExpired && info.hasExpiryDate && !info.isPending && (
                          <div className="bg-orange-50/70 border border-orange-100 p-3 rounded-xl text-xs text-orange-950">
                            <p className="font-semibold">
                              ¿Quieres alargar la activación de este catálogo? El tiempo del nuevo plan se sumará al tiempo que te queda.
                            </p>
                          </div>
                        )}

                        {info.isPending && (
                          <div className="bg-amber-50 border border-amber-200 p-3 rounded-xl text-xs text-amber-900 font-medium">
                            <p className="font-bold">Comprobante en revisión:</p>
                            <p className="mt-0.5 text-amber-800">
                              Tu solicitud está siendo verificada por el administrador. El plazo promedio de aprobación es de 1h a 12h.
                            </p>
                          </div>
                        )}

                        {/* Action buttons for catalog */}
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => openPlanSelectionForCatalog(cat)}
                            className={`px-4 py-2 text-white rounded-xl font-bold text-xs flex items-center gap-1.5 transition-colors shadow-sm ${
                              info.isExpired
                                ? 'bg-red-600 hover:bg-red-700'
                                : 'bg-orange-600 hover:bg-orange-700'
                            }`}
                          >
                            <RefreshCw className="w-3.5 h-3.5" />
                            <span>
                              {info.isExpired
                                ? 'Activar Catálogo'
                                : info.isEternal
                                  ? 'Cambiar / Ampliar Plan'
                                  : 'Alargar Activación'}
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              navigate(`/${cat.slug}/admin`);
                            }}
                            className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl font-bold text-xs transition-colors"
                          >
                            Panel de Administración
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* General Free Plan Notice */}
            <div className="bg-orange-50 border border-orange-200 p-4 rounded-2xl text-xs text-orange-950 space-y-1">
              <p className="font-black text-orange-900 flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-orange-600" />
                Política de Planes Gratuitos:
              </p>
              <p className="text-orange-800 font-medium leading-relaxed">
                Cada usuario registrado tiene derecho a un (1) único plan gratuito. Si deseas ampliar o reactivar un catálogo existente o crear catálogos adicionales, puedes seleccionar un plan de suscripción (1 Mes, 3 Meses, 6 Meses o 1 Año).
              </p>
            </div>

            {/* Create Another Catalog Button */}
            <div className="pt-2 border-t border-gray-100 flex flex-col sm:flex-row gap-3">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  navigate('/crear-catalogo');
                }}
                className="flex-1 bg-gradient-to-r from-orange-600 to-amber-600 hover:from-orange-700 hover:to-amber-700 text-white py-3.5 px-6 rounded-2xl font-black text-sm shadow-lg shadow-orange-100 flex items-center justify-center gap-2 transition-all"
              >
                <Plus className="w-5 h-5" />
                <span>Crear Otro Catálogo con Otro Plan</span>
              </button>

              <button
                type="button"
                onClick={onClose}
                className="px-6 py-3.5 bg-gray-100 text-gray-600 hover:bg-gray-200 rounded-2xl font-bold text-sm transition-colors"
              >
                Cerrar
              </button>
            </div>
          </div>
        )}
      </motion.div>
    </div>
  );
};

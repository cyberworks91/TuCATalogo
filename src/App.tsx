import React, { useEffect, useState, useRef, useCallback, useMemo } from 'react';
import { BrowserRouter, Routes, Route, useNavigate, useParams, Link, useSearchParams, useLocation } from 'react-router-dom';
import { Toaster, toast } from 'sonner';
import { 
  Cat, 
  LogIn, 
  UserPlus, 
  LogOut, 
  Plus, 
  Settings, 
  Palette,
  Package, 
  Users, 
  ShoppingCart, 
  ShoppingBag,
  ArrowLeft,
  Trash2,
  Edit,
  Save,
  Download,
  Copy,
  Power,
  Upload as UploadIcon,
  ChevronRight,
  ChevronLeft,
  X,
  Search,
  Filter,
  SortAsc,
  LayoutGrid,
  Layers,
  List,
  Info,
  Phone,
  Share2,
  MapPin,
  Clock,
  Mail,
  Building,
  Building2,
  Key,
  QrCode,
  ClipboardList,
  User as UserIcon,
  UserCheck,
  Sparkles,
  Minus,
  Box,
  FileText,
  History,
  Calendar,
  FileSpreadsheet,
  ChevronDown,
  DollarSign,
  CheckCircle2,
  ExternalLink,
  RefreshCw,
  CreditCard,
  Store,
  PackageCheck,
  Eye,
  EyeOff,
  AlertCircle,
  AlertTriangle,
  HelpCircle,
  FileDown,
  Loader2,
  Maximize2
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { useAuthStore, useCatalogStore } from './store';
import { Catalog, Product, Role, User, Order, ProductType, FooterSettings, GlobalSettings, CartItem } from './types';
import { cn, formatPrice, roundPrice, getOrderCalculations, optimizeImage, getImageUrl, getCloudinaryIconUrl, getStoragePath, getCleanOrderNumber, getNextConsecutiveOrderInfo, getNextConsecutiveProductCode, stripProductMetaTags, parseProductExtraCodes, splitAmountIntoEqualParts, getExpandedProductCodes, getCatalogActivationInfo } from './lib/utils';
import { generateCatalogPdf } from './lib/catalog-pdf';
import { downloadProductImageWithWatermark } from './lib/image-watermark';
import { shareProductToWhatsApp } from './lib/share-utils';
import { authService, dbService, storageService } from './lib/supabase-service';
import { getCachedImageUrl, preloadCachedImages } from './lib/image-cache';
import { 
  getCachedCatalog, 
  saveCachedCatalog, 
  getCachedCatalogProducts, 
  saveCachedCatalogProducts, 
  getCachedCatalogSyncSignature,
  saveCachedCatalogSyncSignature,
  getCachedProductTypes, 
  saveCachedProductTypes 
} from './lib/catalog-cache';
import { QRScannerModal } from './components/QRScannerModal';
import { InvoiceModal } from './components/InvoiceModal';
import { QRGeneratorModal } from './components/QRGeneratorModal';
import { PWAInstallNotice } from './components/PWAInstallPrompt';
import { ClientDetailModal } from './components/ClientDetailModal';
import { CreateCatalogPage } from './components/CreateCatalogPage';
import { PaymentsApprovalTab } from './components/PaymentsApprovalTab';
import { PlansManagementTab } from './components/PlansManagementTab';
import { UserPlansModal } from './components/UserPlansModal';
import { CatalogApiKeysSettings } from './components/CatalogApiKeysSettings';
import { HelpPage } from './components/HelpPage';
import { MaintenanceScreen } from './components/MaintenanceScreen';
import { SmartCatalogImage } from './components/SmartCatalogImage';
import { CUBA_PROVINCES } from './data/cuba';

// --- CONSTANTS ---

const FONTS = [
  'Inter',
  'Space Grotesk',
  'Outfit',
  'Playfair Display',
  'JetBrains Mono',
  'Fira Code',
  'Georgia',
  'Helvetica',
  'Arial',
  'Courier New'
];

// --- COMPONENTS ---

export const Navbar = ({ 
  catalog, 
  cartCount, 
  onCartClick, 
  onHistoryClick 
}: { 
  catalog?: Catalog | null, 
  cartCount?: number, 
  onCartClick?: () => void, 
  onHistoryClick?: () => void 
}) => {
  const { user, logout } = useAuthStore();
  const navigate = useNavigate();
  const location = useLocation();
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [showUserPlansModal, setShowUserPlansModal] = useState(false);
  const [globalSettings, setGlobalSettings] = useState<GlobalSettings | null>(null);

  const isSubPage = catalog && (
    location.pathname.endsWith('/orders') || 
    location.pathname.endsWith('/admin') ||
    location.pathname.includes('/orders') || 
    location.pathname.includes('/admin')
  );

  const handleBack = () => {
    if (catalog && isSubPage) {
      navigate(`/${catalog.slug}`);
    } else {
      navigate('/');
    }
  };

  useEffect(() => {
    if (!catalog) {
      dbService.getGlobalSettings().then(setGlobalSettings);
    }
  }, [catalog]);

  const logo = catalog?.settings?.logo || globalSettings?.logo;
  const bgColor = catalog 
    ? (catalog.settings?.top_bar_color || catalog.settings?.bg_color || '#ffffff') 
    : (globalSettings?.top_bar_color || '#ffffff');
  const textColor = catalog 
    ? (catalog.settings?.top_bar_text_color || catalog.settings?.text_color || '#000000') 
    : (globalSettings?.top_bar_text_color || '#000000');
  const fontFamily = catalog 
    ? (catalog.settings?.top_bar_font || 'Inter') 
    : (globalSettings?.top_bar_font || globalSettings?.font_family || 'Inter');

  const isCatalogAdmin = catalog && user && (user.role === 'superadmin' || (user.catalog_id === catalog.id && (user.role === 'admin' || user.role === 'editor')));
  const [pendingOrdersCount, setPendingOrdersCount] = useState<number>(0);

  useEffect(() => {
    if (catalog && isCatalogAdmin) {
      const fetchPending = () => {
        dbService.getOrders(catalog.id).then(orders => {
          const pending = (orders || []).filter(o => o.status === 'pending').length;
          setPendingOrdersCount(pending);
        }).catch(() => {});
      };
      fetchPending();
      const unsubscribe = dbService.subscribeToOrders(fetchPending);
      const interval = setInterval(fetchPending, 8000);
      return () => {
        unsubscribe();
        clearInterval(interval);
      };
    }
  }, [catalog?.id, isCatalogAdmin]);

  return (
    <>
      <nav 
        className="flex items-center justify-between p-4 border-b bg-white/80 backdrop-blur-md sticky top-0 z-50"
        style={{ 
          backgroundColor: bgColor + '80', 
          color: textColor,
          fontFamily: fontFamily
        }}
      >
        <div className="flex items-center gap-4">
          {catalog && (
            <button 
              onClick={handleBack}
              className="p-2 hover:bg-gray-100 rounded-full transition-colors cursor-pointer"
              title={isSubPage ? "Volver al Catálogo" : "Volver al Inicio"}
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
          )}
          <Link to="/" className="flex items-center gap-2 font-bold text-xl text-orange-600">
            {logo ? (
              <img src={getImageUrl(logo, 'logos')} alt="Logo" className="h-8 w-8 object-contain rounded-lg" />
            ) : (
              <Cat className="w-8 h-8" />
            )}
            <span>{catalog?.name || 'TuCATalogo'}</span>
          </Link>
        </div>

        <div className="flex items-center gap-3">
          {catalog && isCatalogAdmin && (
            <button 
              onClick={() => navigate(`/${catalog.slug}/orders`)}
              className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl bg-orange-600 text-white hover:bg-orange-700 transition-all font-bold text-xs sm:text-sm shadow-sm relative"
              title="Gestión de Pedidos"
            >
              <ClipboardList className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />
              <span className="hidden sm:inline">Pedidos</span>
              {pendingOrdersCount > 0 && (
                <span className="absolute -top-1 -right-1 bg-red-500 text-white text-[10px] min-w-[16px] h-4 px-1 flex items-center justify-center rounded-full font-bold shadow-sm border border-white">
                  {pendingOrdersCount}
                </span>
              )}
            </button>
          )}

          {catalog && user && (
            <button 
              onClick={onCartClick}
              className="p-2 hover:bg-gray-100 rounded-full text-orange-600 relative"
              title="Tu Bolsa"
            >
              <ShoppingBag className="w-6 h-6" />
              {cartCount !== undefined && cartCount > 0 && (
                <span className="absolute -top-1 -right-1 bg-red-500 text-white text-[10px] w-4 h-4 flex items-center justify-center rounded-full font-bold">
                  {cartCount}
                </span>
              )}
            </button>
          )}
          
          {user ? (
            <div className="relative">
              <button 
                onClick={() => setShowProfileMenu(!showProfileMenu)}
                className="flex items-center gap-2 p-1 hover:bg-gray-100 rounded-full transition-colors"
              >
                <div className="w-10 h-10 rounded-full bg-orange-100 flex items-center justify-center text-xl overflow-hidden border-2 border-orange-200">
                  {user.avatar_url ? (
                    <img src={getImageUrl(user.avatar_url, 'avatars')} className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-orange-600 font-bold">
                      {user.username?.[0]?.toUpperCase() || '?'}
                    </div>
                  )}
                </div>
              </button>

              <AnimatePresence>
                {showProfileMenu && (
                  <motion.div 
                    initial={{ opacity: 0, y: 10, scale: 0.95 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 10, scale: 0.95 }}
                    className="absolute right-0 mt-2 w-56 bg-white rounded-2xl shadow-xl border border-gray-100 py-2 z-[60]"
                  >
                    <div className="px-4 py-2 border-b mb-2">
                      <p className="font-bold text-gray-900 truncate">{user.username}</p>
                      <p className="text-[10px] text-gray-500 uppercase font-bold tracking-wider">{user.role}</p>
                    </div>
                    
                    <button 
                      onClick={() => { setShowProfileMenu(false); setShowUserPlansModal(true); }}
                      className="w-full flex items-center gap-3 px-4 py-2 text-sm text-gray-700 hover:bg-orange-50 hover:text-orange-600 transition-colors font-semibold"
                    >
                      <Sparkles className="w-4 h-4 text-orange-600" />
                      <span>Planes</span>
                    </button>

                    <button 
                      onClick={() => { setShowProfileMenu(false); setShowProfileModal(true); }}
                      className="w-full flex items-center gap-3 px-4 py-2 text-sm text-gray-700 hover:bg-orange-50 hover:text-orange-600 transition-colors"
                    >
                      <UserPlus className="w-4 h-4" />
                      Mi Perfil
                    </button>
                    
                    {catalog && (
                      <button 
                        onClick={() => { setShowProfileMenu(false); onHistoryClick?.(); }}
                        className="w-full flex items-center gap-3 px-4 py-2 text-sm text-gray-700 hover:bg-orange-50 hover:text-orange-600 transition-colors"
                      >
                        <List className="w-4 h-4" />
                        Mis Encargos
                      </button>
                    )}

                    {catalog && isCatalogAdmin && (
                      <>
                        <Link 
                          to={`/${catalog.slug}/orders`}
                          onClick={() => setShowProfileMenu(false)}
                          className="flex items-center justify-between px-4 py-2 text-sm text-gray-700 hover:bg-orange-50 hover:text-orange-600 transition-colors font-medium"
                        >
                          <div className="flex items-center gap-3">
                            <ClipboardList className="w-4 h-4 text-orange-600" />
                            <span>Pedidos</span>
                          </div>
                          {pendingOrdersCount > 0 && (
                            <span className="bg-red-500 text-white text-[10px] font-bold min-w-[16px] h-4 px-1.5 flex items-center justify-center rounded-full">
                              {pendingOrdersCount}
                            </span>
                          )}
                        </Link>
                        <Link 
                          to={`/${catalog.slug}/admin`}
                          onClick={() => setShowProfileMenu(false)}
                          className="flex items-center gap-3 px-4 py-2 text-sm text-gray-700 hover:bg-orange-50 hover:text-orange-600 transition-colors font-medium"
                        >
                          <Settings className="w-4 h-4 text-gray-500" />
                          <span>Panel de Administración</span>
                        </Link>
                      </>
                    )}

                    {user.role === 'superadmin' && (
                      <Link 
                        to="/superadmin"
                        onClick={() => setShowProfileMenu(false)}
                        className="flex items-center gap-3 px-4 py-2 text-sm text-gray-700 hover:bg-orange-50 hover:text-orange-600 transition-colors"
                      >
                        <Settings className="w-4 h-4" />
                        Panel Superadmin
                      </Link>
                    )}

                    <div className="border-t mt-2 pt-2">
                      <Link 
                        to="/ayuda"
                        onClick={() => setShowProfileMenu(false)}
                        className="w-full flex items-center gap-3 px-4 py-2 text-sm text-gray-700 hover:bg-orange-50 hover:text-orange-600 transition-colors font-medium"
                      >
                        <HelpCircle className="w-4 h-4 text-orange-500" />
                        <span>Ayuda</span>
                      </Link>
                      <button 
                        onClick={() => { logout(); navigate('/'); setShowProfileMenu(false); }}
                        className="w-full flex items-center gap-3 px-4 py-2 text-sm text-red-600 hover:bg-red-50 transition-colors"
                      >
                        <LogOut className="w-4 h-4" />
                        Cerrar Sesión
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          ) : (
            <div className="flex items-center gap-1">
              <Link to="/login" className="flex items-center gap-1 px-2 sm:px-4 py-2 text-[11px] sm:text-sm font-bold text-orange-600 hover:bg-orange-50 rounded-xl transition-colors">
                <LogIn className="w-3.5 h-3.5 sm:w-4 h-4" />
                <span>Entrar</span>
              </Link>
              <Link to="/register" className="flex items-center gap-1 px-2 sm:px-4 py-2 text-[11px] sm:text-sm font-bold text-white bg-orange-600 rounded-xl hover:bg-orange-700 transition-all shadow-sm">
                <UserPlus className="w-3.5 h-3.5 sm:w-4 h-4" />
                <span>Registro</span>
              </Link>
            </div>
          )}
        </div>
      </nav>

      <AnimatePresence>
        {showProfileModal && (
          <ProfileModal onClose={() => setShowProfileModal(false)} />
        )}
        {showUserPlansModal && user && (
          <UserPlansModal
            user={user}
            currentCatalog={catalog}
            onClose={() => setShowUserPlansModal(false)}
          />
        )}
      </AnimatePresence>
    </>
  );
};

export const Footer = ({ 
  settings, 
  name, 
  bgColor, 
  textColor, 
  font,
  logo
}: { 
  settings?: FooterSettings, 
  name: string,
  bgColor?: string,
  textColor?: string,
  font?: string,
  logo?: string | null
}) => {
  const [showAbout, setShowAbout] = useState(false);

  const handleShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: name,
          text: `Mira este catálogo: ${name}`,
          url: window.location.href,
        });
      } catch (err) {
        if (err instanceof Error && err.name !== 'AbortError') {
          console.error('Error sharing:', err);
        }
      }
    } else {
      await navigator.clipboard.writeText(window.location.href);
      toast.success('Enlace copiado al portapapeles');
    }
  };

  return (
    <>
      <footer 
        className="bg-white border-t py-12"
        style={{ 
          backgroundColor: bgColor, 
          color: textColor,
          fontFamily: font
        }}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-8 space-y-8 sm:space-y-12">
          {/* Top Section: Logo and Main Buttons */}
          <div className="flex flex-col md:flex-row justify-between items-center gap-6 sm:gap-8">
            <div className="flex items-center gap-2 font-bold text-xl text-orange-600">
              <div className="w-10 h-10 bg-orange-100 rounded-xl flex items-center justify-center overflow-hidden shrink-0">
                {logo ? (
                  <img src={getImageUrl(logo, 'logos')} alt={name} className="w-full h-full object-contain" />
                ) : (
                  <Cat className="w-6 h-6" />
                )}
              </div>
              <span style={{ color: textColor }} className="truncate max-w-[260px] sm:max-w-none">{name}</span>
            </div>
            <div className="grid grid-cols-3 gap-2 w-full sm:w-auto sm:flex sm:items-center sm:gap-3">
              <button 
                onClick={() => setShowAbout(true)} 
                className="flex items-center justify-center gap-1 sm:gap-2 px-1.5 min-[380px]:px-2.5 sm:px-5 py-2.5 sm:py-3 bg-orange-50 text-orange-600 rounded-xl sm:rounded-2xl hover:bg-orange-100 transition-all shadow-xs border border-orange-100 text-[11px] min-[380px]:text-xs sm:text-sm font-bold min-w-0"
                title="Acerca de este catálogo"
              >
                <Info className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                <span className="truncate">Acerca de</span>
              </button>
              <Link 
                to="/ayuda" 
                className="flex items-center justify-center gap-1 sm:gap-2 px-1.5 min-[380px]:px-2.5 sm:px-5 py-2.5 sm:py-3 bg-amber-500 hover:bg-amber-600 text-white rounded-xl sm:rounded-2xl transition-all shadow-xs shadow-amber-200 text-[11px] min-[380px]:text-xs sm:text-sm font-bold min-w-0"
                title="Centro de ayuda y guías"
              >
                <HelpCircle className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                <span className="truncate">Ayuda</span>
              </Link>
              <button 
                onClick={handleShare} 
                className="flex items-center justify-center gap-1 sm:gap-2 px-1.5 min-[380px]:px-2.5 sm:px-5 py-2.5 sm:py-3 bg-white text-gray-700 rounded-xl sm:rounded-2xl hover:bg-gray-50 transition-all shadow-xs border border-gray-200 text-[11px] min-[380px]:text-xs sm:text-sm font-bold min-w-0"
                title="Compartir catálogo"
              >
                <Share2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                <span className="truncate">Compartir</span>
              </button>
            </div>
          </div>

          {/* Middle Section: Contact Information Grid */}
          {(settings?.schedule || settings?.email || settings?.phone || settings?.whatsapp || settings?.address || settings?.map_url) && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-8 py-8 border-y border-gray-100">
              {settings?.schedule && (
                <div className="flex items-start gap-3">
                  <div className="p-2 bg-orange-50 rounded-lg text-orange-600">
                    <Clock className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-1">Horario</p>
                    <p className="text-sm text-gray-700">{settings.schedule}</p>
                  </div>
                </div>
              )}
              {settings?.email && (
                <div className="flex items-start gap-3">
                  <div className="p-2 bg-orange-50 rounded-lg text-orange-600">
                    <Mail className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-1">Email</p>
                    <a href={`mailto:${settings.email}`} className="text-sm text-orange-600 font-medium hover:underline break-all">{settings.email}</a>
                  </div>
                </div>
              )}
              
              {/* Phone and WhatsApp side-by-side */}
              {(settings?.phone || settings?.whatsapp) && (
                <div className="flex items-start gap-3">
                  <div className="p-2 bg-orange-50 rounded-lg text-orange-600">
                    <Phone className="w-5 h-5" />
                  </div>
                  <div className="flex-1">
                    <div className="flex items-center justify-between mb-1">
                      <p className="text-xs font-bold text-gray-400 uppercase tracking-wider">Contacto</p>
                      {settings?.whatsapp && (
                        <a 
                          href={`https://wa.me/${settings.whatsapp.replace(/\D/g, '')}`} 
                          target="_blank" 
                          rel="noopener noreferrer"
                          className="p-1.5 bg-green-500 text-white rounded-lg hover:bg-green-600 transition-colors shadow-sm"
                          title="WhatsApp"
                        >
                          <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24">
                            <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z"/>
                          </svg>
                        </a>
                      )}
                    </div>
                    {settings?.phone && (
                      <a href={`tel:${settings.phone}`} className="text-sm text-orange-600 font-medium hover:underline">{settings.phone}</a>
                    )}
                  </div>
                </div>
              )}

              {/* Address and Map side-by-side */}
              {(settings?.address || settings?.map_url) && (
                <div className="flex items-start gap-3">
                  <div className="p-2 bg-orange-50 rounded-lg text-orange-600">
                    <MapPin className="w-5 h-5" />
                  </div>
                  <div className="flex-1">
                    <div className="flex items-center justify-between mb-1">
                      <p className="text-xs font-bold text-gray-400 uppercase tracking-wider">Ubicación</p>
                      {settings?.map_url && (
                        <a 
                          href={settings.map_url} 
                          target="_blank" 
                          rel="noopener noreferrer"
                          className="p-1.5 bg-blue-500 text-white rounded-lg hover:bg-blue-600 transition-colors shadow-sm"
                          title="Ver en mapa"
                        >
                          <MapPin className="w-3.5 h-3.5" />
                        </a>
                      )}
                    </div>
                    {settings?.address && (
                      <p className="text-sm text-gray-700">{settings.address}</p>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Bottom Section: Copyright */}
          <div className="flex flex-col md:flex-row justify-between items-center gap-4 text-xs text-gray-400">
            <p>© 2026 {name}. Todos los derechos reservados.</p>
            <p>Hecho con ❤️ por TuCATalogo</p>
          </div>
        </div>
      </footer>

      <AnimatePresence>
        {showAbout && (
          <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-[100] p-4">
            <motion.div 
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="bg-white rounded-3xl w-full max-w-md shadow-2xl flex flex-col max-h-[90vh] overflow-hidden"
            >
              <div className="p-6 border-b flex justify-between items-center bg-white shrink-0">
                <h2 className="text-2xl font-bold">Acerca de</h2>
                <button 
                  onClick={() => setShowAbout(false)} 
                  className="p-2 hover:bg-gray-100 rounded-full transition-colors text-gray-500 hover:text-gray-700"
                >
                  <X className="w-6 h-6" />
                </button>
              </div>
              <div className="p-8 overflow-y-auto">
                <p className="text-gray-600 leading-relaxed whitespace-pre-wrap">
                  {settings?.about || 'No hay información disponible.'}
                </p>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
};

const ProfileModal = ({ onClose }: { onClose: () => void }) => {
  const { user, setUser, session } = useAuthStore();
  const [formData, setFormData] = useState({
    username: user?.username || '',
    full_name: user?.full_name || '',
    phone: user?.phone || '',
    avatar_url: user?.avatar_url || '',
    email: user?.email || '',
    password: '',
    confirmPassword: ''
  });
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);

  const handleAvatarChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files?.[0]) {
      const file = e.target.files?.[0];
      setAvatarFile(file);
      setAvatarPreview(URL.createObjectURL(file));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setIsUploading(true);

    try {
      if (formData.password && formData.password !== formData.confirmPassword) {
        throw new Error('Las contraseñas no coinciden');
      }

      let currentAvatar = formData.avatar_url;

      if (avatarFile) {
        const fileName = `${user.id}-${Date.now()}-${avatarFile.name}`;
        currentAvatar = await storageService.uploadFile('avatars', avatarFile, fileName);
      }

      // Update Auth if email or password changed
      if (formData.email !== user.email || formData.password) {
        const authUpdates: any = {};
        if (formData.email !== user.email) authUpdates.email = formData.email;
        if (formData.password) authUpdates.password = formData.password;
        
        await authService.updateUser(authUpdates);
      }

      const updatedProfile = await dbService.updateProfile(user.id, {
        username: formData.username,
        full_name: formData.full_name,
        phone: formData.phone,
        avatar_url: currentAvatar,
        email: formData.email
      });

      setUser({ ...user, ...updatedProfile });
      toast.success('Perfil actualizado');
      onClose();
    } catch (err: any) {
      toast.error(err.message || 'Error de conexión');
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-[100] p-4">
      <motion.div 
        initial={{ scale: 0.9, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        className="bg-white p-8 rounded-3xl w-full max-w-md shadow-2xl overflow-y-auto max-h-[90vh]"
      >
        <div className="flex justify-between items-center mb-6">
          <h2 className="text-2xl font-bold">Mi Perfil</h2>
          <button onClick={onClose} className="p-2 hover:bg-gray-100 rounded-full transition-colors"><X /></button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="flex flex-col items-center gap-4">
            <div className="relative group">
              <div className="w-24 h-24 rounded-full bg-orange-100 flex items-center justify-center text-4xl overflow-hidden border-4 border-orange-200 shadow-lg">
                {avatarPreview || formData.avatar_url ? (
                  <img src={avatarPreview || getImageUrl(formData.avatar_url, 'avatars')} className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-orange-600 font-bold">
                    {user.username?.[0]?.toUpperCase() || '?'}
                  </div>
                )}
              </div>
              <label className="absolute inset-0 flex items-center justify-center bg-black/40 text-white rounded-full opacity-0 group-hover:opacity-100 cursor-pointer transition-opacity">
                <UploadIcon className="w-6 h-6" />
                <input type="file" className="hidden" onChange={handleAvatarChange} accept="image/*" />
              </label>
            </div>
          </div>

          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium mb-1">Nombre Completo</label>
              <input 
                type="text" required
                className="w-full px-4 py-2 rounded-xl border focus:ring-2 focus:ring-orange-500 outline-none"
                value={formData.full_name}
                onChange={e => setFormData({ ...formData, full_name: e.target.value })}
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Nombre de Usuario</label>
              <input 
                type="text" required
                className="w-full px-4 py-2 rounded-xl border focus:ring-2 focus:ring-orange-500 outline-none"
                value={formData.username}
                onChange={e => setFormData({ ...formData, username: e.target.value })}
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Teléfono</label>
              <input 
                type="tel"
                className="w-full px-4 py-2 rounded-xl border focus:ring-2 focus:ring-orange-500 outline-none"
                value={formData.phone}
                onChange={e => setFormData({ ...formData, phone: e.target.value })}
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Email</label>
              <input 
                type="email" required
                className="w-full px-4 py-2 rounded-xl border focus:ring-2 focus:ring-orange-500 outline-none"
                value={formData.email}
                onChange={e => setFormData({ ...formData, email: e.target.value })}
              />
            </div>
            <div className="pt-4 border-t">
              <p className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-3">Cambiar Contraseña (opcional)</p>
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium mb-1">Nueva Contraseña</label>
                  <input 
                    type="password"
                    className="w-full px-4 py-2 rounded-xl border focus:ring-2 focus:ring-orange-500 outline-none"
                    value={formData.password}
                    onChange={e => setFormData({ ...formData, password: e.target.value })}
                    placeholder="Dejar en blanco para no cambiar"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">Repetir Nueva Contraseña</label>
                  <input 
                    type="password"
                    className="w-full px-4 py-2 rounded-xl border focus:ring-2 focus:ring-orange-500 outline-none"
                    value={formData.confirmPassword}
                    onChange={e => setFormData({ ...formData, confirmPassword: e.target.value })}
                    placeholder="Repite la nueva contraseña"
                  />
                </div>
              </div>
            </div>
          </div>

          <button 
            type="submit" 
            disabled={isUploading}
            className="w-full bg-orange-600 text-white py-3 rounded-xl font-bold hover:bg-orange-700 transition-colors disabled:opacity-50"
          >
            {isUploading ? 'Guardando...' : 'Guardar Cambios'}
          </button>
        </form>
      </motion.div>
    </div>
  );
};

// --- PAGES ---

const GlobalSearch = () => {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [showResults, setShowResults] = useState(false);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;
    setLoading(true);
    try {
      const data = await dbService.searchAllProducts(query);
      setResults(data || []);
      setShowResults(true);
    } catch (error) {
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mb-12">
      <form onSubmit={handleSearch} className="relative max-w-2xl mx-auto">
        <input 
          type="text"
          placeholder="Busca productos en todos los catálogos..."
          className="w-full pl-12 pr-24 py-4 rounded-2xl border-2 border-orange-100 focus:border-orange-500 focus:ring-4 focus:ring-orange-50 focus:outline-none text-lg shadow-sm transition-all"
          value={query}
          onChange={e => setQuery(e.target.value)}
        />
        <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-orange-400 w-6 h-6" />
        <button 
          type="submit"
          disabled={loading}
          className="absolute right-2 top-2 bottom-2 px-6 bg-orange-600 text-white rounded-xl font-bold hover:bg-orange-700 transition-colors disabled:opacity-50"
        >
          {loading ? 'Buscando...' : 'Buscar'}
        </button>
      </form>

      <AnimatePresence>
        {showResults && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
            <motion.div 
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="bg-white w-full max-w-4xl rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
            >
              <div className="p-6 border-b flex items-center justify-between bg-orange-50">
                <div>
                  <h3 className="text-xl font-bold text-gray-800">Resultados de búsqueda</h3>
                  <p className="text-sm text-gray-500">Encontrados {results.length} productos</p>
                </div>
                <button 
                  onClick={() => setShowResults(false)}
                  className="p-2 hover:bg-white rounded-full transition-colors"
                >
                  <X className="w-6 h-6 text-gray-400" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-6">
                {results.length > 0 ? (
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
                    {results.map(product => (
                      <Link 
                        key={product.id}
                        to={`/${encodeURIComponent(product.catalogs?.slug || product.catalog_id)}?highlight=${encodeURIComponent(product.id)}`}
                        onClick={() => setShowResults(false)}
                        className="group bg-gray-50 rounded-2xl overflow-hidden border border-transparent hover:border-orange-200 transition-all hover:shadow-md"
                      >
                        <div className="aspect-square relative overflow-hidden bg-white">
                          {product.photos?.[0] ? (
                            <img 
                              src={getImageUrl(product.photos[0], 'products')} 
                              alt={product.name}
                              loading="lazy"
                              decoding="async"
                              className="w-full h-full object-cover group-hover:scale-110 transition-transform"
                              referrerPolicy="no-referrer"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-gray-300">
                              <Package className="w-8 h-8" />
                            </div>
                          )}
                          <div className="absolute top-2 left-2 px-2 py-1 bg-white/90 backdrop-blur rounded-lg text-[10px] font-bold text-orange-600 shadow-sm">
                            {product.catalogs?.name || 'Catálogo'}
                          </div>
                        </div>
                        <div className="p-3">
                          <h4 className="font-bold text-sm text-gray-800 line-clamp-1 group-hover:text-orange-600 transition-colors">{product.name}</h4>
                          <p className="text-orange-600 font-bold text-sm mt-1">
                            ${Number(product.ref_price || 0).toFixed(2)}
                          </p>
                        </div>
                      </Link>
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-12">
                    <Search className="w-12 h-12 text-gray-200 mx-auto mb-4" />
                    <p className="text-gray-500">No se encontraron productos que coincidan con "{query}"</p>
                  </div>
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};

const StepsToCreate = () => {
  const [activeStep, setActiveStep] = useState(0);

  const steps = [
    {
      icon: <UserPlus className="w-6 h-6" />,
      title: "1. Crear Cuenta o Iniciar Sesión",
      desc: "Regístrate con tus datos en la plataforma para gestionar tu catálogo y tus ventas fácilmente."
    },
    {
      icon: <Sparkles className="w-6 h-6" />,
      title: "2. Seleccionar un Plan",
      desc: "Elige entre el Plan Gratuito o nuestros planes de suscripción ajustados a las necesidades de tu negocio."
    },
    {
      icon: <CreditCard className="w-6 h-6" />,
      title: "3. Subir Comprobante de Pago",
      desc: "Para planes de pago, realiza la transferencia (EnZona / Transfermóvil) y sube la foto del comprobante."
    },
    {
      icon: <Store className="w-6 h-6" />,
      title: "4. Configurar tu Catálogo",
      desc: "Personaliza el nombre de tu tienda, la dirección web personalizada (slug), logo y datos de contacto."
    },
    {
      icon: <PackageCheck className="w-6 h-6" />,
      title: "5. Publicar Productos y Compartir",
      desc: "Añade tus productos con imágenes y precios, y comparte el enlace de tu catálogo para empezar a recibir pedidos."
    }
  ];

  return (
    <section className="py-12 border-t border-gray-100">
      <div className="text-center mb-8 sm:mb-12">
        <h2 className="text-2xl sm:text-3xl font-bold text-gray-800 mb-3">Crea tu propio catálogo en 5 sencillos pasos</h2>
        <p className="text-gray-500 max-w-2xl mx-auto text-xs sm:text-base px-2">Sigue estos pasos rápidos para tener tu tienda virtual lista y empezar a vender en línea de inmediato.</p>
      </div>

      {/* --- VISTA MÓVIL: STEPPER INTERACTIVO --- */}
      <div className="block lg:hidden max-w-md mx-auto px-2">
        {/* Step Indicator Tabs */}
        <div className="flex items-center justify-between relative mb-6 px-3">
          <div className="absolute top-1/2 left-6 right-6 h-0.5 bg-gray-200 -translate-y-1/2 z-0" />
          <div 
            className="absolute top-1/2 left-6 h-0.5 bg-orange-600 -translate-y-1/2 z-0 transition-all duration-300" 
            style={{ width: `${(activeStep / (steps.length - 1)) * 85}%` }}
          />

          {steps.map((_, idx) => {
            const isActive = idx === activeStep;
            const isCompleted = idx < activeStep;

            return (
              <button
                key={idx}
                onClick={() => setActiveStep(idx)}
                className={`relative z-10 w-9 h-9 rounded-full font-black text-xs flex items-center justify-center transition-all shadow-xs ${
                  isActive
                    ? 'bg-orange-600 text-white scale-110 ring-4 ring-orange-100'
                    : isCompleted
                    ? 'bg-orange-500 text-white'
                    : 'bg-white border-2 border-gray-200 text-gray-400 hover:border-orange-300'
                }`}
              >
                {idx + 1}
              </button>
            );
          })}
        </div>

        {/* Active Step Card (Fixed uniform height so card doesn't jump or resize) */}
        <div className="bg-white p-6 rounded-3xl border-2 border-orange-100 shadow-sm text-center relative h-[315px] flex flex-col items-center justify-between">
          <div className="w-full flex flex-col items-center flex-1 justify-center">
            <div className="w-14 h-14 sm:w-16 sm:h-16 bg-orange-600 text-white rounded-2xl flex items-center justify-center mb-3 shadow-md shadow-orange-100 shrink-0">
              {steps[activeStep].icon}
            </div>
            
            <span className="inline-block px-3 py-0.5 bg-orange-50 text-orange-700 rounded-full font-bold text-[10px] sm:text-[11px] uppercase tracking-wider mb-2 shrink-0">
              Paso {activeStep + 1} de {steps.length}
            </span>

            <h3 className="font-extrabold text-gray-900 text-base sm:text-lg mb-2 line-clamp-2 px-1">
              {steps[activeStep].title.replace(/^\d+\.\s*/, '')}
            </h3>

            <p className="text-xs text-gray-600 leading-relaxed max-w-xs line-clamp-3">
              {steps[activeStep].desc}
            </p>
          </div>

          {/* Stepper Navigation Buttons */}
          <div className="flex items-center justify-between w-full mt-4 pt-3 border-t border-gray-100 shrink-0">
            <button
              onClick={() => setActiveStep(prev => Math.max(0, prev - 1))}
              disabled={activeStep === 0}
              className={`flex items-center gap-1 text-xs font-bold px-3 py-2 rounded-xl transition-all ${
                activeStep === 0 
                  ? 'text-gray-300 cursor-not-allowed opacity-50' 
                  : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900'
              }`}
            >
              <ChevronLeft className="w-4 h-4" />
              <span>Anterior</span>
            </button>

            <span className="text-[11px] font-bold text-gray-400">
              {activeStep + 1} / {steps.length}
            </span>

            <button
              onClick={() => setActiveStep(prev => Math.min(steps.length - 1, prev + 1))}
              disabled={activeStep === steps.length - 1}
              className={`flex items-center gap-1 text-xs font-bold px-3 py-2 rounded-xl transition-all ${
                activeStep === steps.length - 1 
                  ? 'text-gray-300 cursor-not-allowed opacity-50' 
                  : 'bg-orange-600 text-white hover:bg-orange-700 shadow-xs'
              }`}
            >
              <span>Siguiente</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* --- VISTA ESCRITORIO: GRID DE 5 COLUMNAS UNIFORMES --- */}
      <div className="hidden lg:grid lg:grid-cols-5 gap-5 items-stretch">
        {steps.map((step, idx) => (
          <div key={idx} className="relative flex flex-col items-center text-center group bg-white p-6 rounded-3xl border border-gray-100 shadow-xs hover:shadow-md hover:border-orange-200 transition-all h-full justify-between">
            <div className="flex flex-col items-center w-full">
              <div className="w-16 h-16 bg-orange-50 rounded-2xl border border-orange-100 flex items-center justify-center text-orange-600 mb-4 group-hover:bg-orange-600 group-hover:text-white transition-all duration-300 shadow-xs">
                {step.icon}
              </div>
              <div className="bg-orange-600 text-white w-7 h-7 rounded-full flex items-center justify-center font-black text-xs mb-3 border-2 border-white shadow-xs">
                {idx + 1}
              </div>
              <h3 className="font-bold text-gray-800 text-sm mb-2 leading-snug min-h-[40px] flex items-center justify-center">{step.title.replace(/^\d+\.\s*/, '')}</h3>
              <p className="text-xs text-gray-500 leading-relaxed">{step.desc}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="text-center mt-10 sm:mt-12">
        <Link 
          to="/crear-catalogo"
          className="inline-flex items-center gap-2 px-8 py-4 bg-orange-600 hover:bg-orange-700 text-white rounded-2xl font-black text-base shadow-lg hover:shadow-orange-200 transition-all transform hover:-translate-y-0.5"
        >
          <Plus className="w-5 h-5" />
          <span>Crear Mi Catálogo Ahora</span>
        </Link>
      </div>
    </section>
  );
};

export const isCatalogVisibleToUser = (
  catalog: { 
    id: string; 
    published_products_count?: number; 
    owner_id?: string; 
    user_id?: string; 
    created_by?: string;
    is_deleted?: boolean;
    settings?: any;
  },
  user: User | null
): boolean => {
  // Deleted catalogs are never visible on the main page
  if (catalog.is_deleted || catalog.settings?.is_deleted) {
    return false;
  }

  const count = typeof catalog.published_products_count === 'number' ? catalog.published_products_count : 0;
  
  // If the catalog has at least 1 published product, it's visible to everyone (registered and non-registered)
  if (count >= 1) {
    return true;
  }

  // If it has 0 published products:
  // Non-registered users cannot see it
  if (!user) {
    return false;
  }

  // Superadministrador can see all catalogs
  if (user.role === 'superadmin') {
    return true;
  }

  // Catalog belongs to this user if user's catalog_id matches
  if (user.catalog_id === catalog.id) {
    return true;
  }

  // If user is the creator/owner of the catalog
  if (catalog.owner_id && catalog.owner_id === user.id) {
    return true;
  }
  if (catalog.user_id && catalog.user_id === user.id) {
    return true;
  }
  if (catalog.created_by && catalog.created_by === user.id) {
    return true;
  }

  // Not visible to users belonging to other catalogs or general users
  return false;
};

const CachedCarouselImage: React.FC<{
  rawSrc: string;
  alt: string;
  aspectWidth?: number;
  aspectHeight?: number;
}> = ({ rawSrc, alt, aspectWidth = 320, aspectHeight = 180 }) => {
  const adaptedUrl = useMemo(() => {
    return rawSrc ? getImageUrl(rawSrc, { width: aspectWidth, height: aspectHeight, quality: 65, format: 'webp' }) : '';
  }, [rawSrc, aspectWidth, aspectHeight]);

  const [displaySrc, setDisplaySrc] = useState<string>(adaptedUrl);
  const [isLoaded, setIsLoaded] = useState(false);

  useEffect(() => {
    let isMounted = true;
    if (!adaptedUrl) return;

    getCachedImageUrl(adaptedUrl).then(cachedUrl => {
      if (isMounted) {
        setDisplaySrc(cachedUrl);
      }
    }).catch(() => {
      if (isMounted) {
        setDisplaySrc(adaptedUrl);
      }
    });

    return () => { isMounted = false; };
  }, [adaptedUrl]);

  return (
    <div className="relative w-full h-full bg-gradient-to-br from-gray-900 to-gray-800">
      <motion.img
        src={displaySrc || adaptedUrl}
        alt={alt}
        loading="lazy"
        decoding="async"
        initial={{ opacity: 0, scale: 1.05 }}
        animate={{ opacity: isLoaded ? 1 : 0.6, scale: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.5 }}
        onLoad={() => setIsLoaded(true)}
        className="w-full h-full object-cover"
      />
    </div>
  );
};

const CachedLogoImage: React.FC<{
  rawSrc: string;
  alt: string;
}> = ({ rawSrc, alt }) => {
  const adaptedUrl = useMemo(() => {
    return rawSrc ? getImageUrl(rawSrc, { width: 112, height: 112, quality: 75, format: 'webp' }) : '';
  }, [rawSrc]);

  const [displaySrc, setDisplaySrc] = useState<string>(adaptedUrl);

  useEffect(() => {
    let isMounted = true;
    if (!adaptedUrl) return;

    getCachedImageUrl(adaptedUrl).then(cachedUrl => {
      if (isMounted) setDisplaySrc(cachedUrl);
    }).catch(() => {});

    return () => { isMounted = false; };
  }, [adaptedUrl]);

  return (
    <img 
      src={displaySrc || adaptedUrl} 
      alt={alt} 
      loading="eager"
      decoding="async"
      className="w-full h-full object-contain" 
    />
  );
};

const catalogPreviewPhotosMemoryMap = new Map<string, string[]>();

const getInitialCatalogCardImages = (catalog: Catalog): string[] => {
  if (catalog.settings?.presentation_images && catalog.settings.presentation_images.length > 0) {
    return catalog.settings.presentation_images;
  }
  if (catalogPreviewPhotosMemoryMap.has(catalog.id)) {
    return catalogPreviewPhotosMemoryMap.get(catalog.id)!;
  }
  try {
    const cached = localStorage.getItem(`app_preview_photos_${catalog.id}`);
    if (cached) {
      const parsed = JSON.parse(cached);
      if (Array.isArray(parsed) && parsed.length > 0) {
        catalogPreviewPhotosMemoryMap.set(catalog.id, parsed);
        return parsed;
      }
    }
  } catch {}
  return [];
};

const CatalogCard: React.FC<{ catalog: Catalog }> = ({ catalog }) => {
  // Carga inmediata síncrona si ya está en memoria o en localStorage
  const [images, setImages] = useState<string[]>(() => getInitialCatalogCardImages(catalog));
  const [currentIndex, setCurrentIndex] = useState(0);

  const plan = catalog.settings?.plan;
  const isPaidActive = !plan || (
    plan.plan_status === 'active' && 
    (plan.plan_id !== 'free' || plan.expires_at === null || plan.plan_name?.toLowerCase().includes('eterno') || plan.plan_name?.toLowerCase().includes('permanente'))
  );

  useEffect(() => {
    let isMounted = true;
    if (images.length > 0) {
      // Precarga de diapositivas en caché local
      const adaptedUrls = images.map(img => 
        getImageUrl(img, { width: 320, height: 180, quality: 65, format: 'webp' })
      );
      preloadCachedImages(adaptedUrls);
      return;
    }

    if (catalog.settings?.presentation_images && catalog.settings.presentation_images.length > 0) {
      setImages(catalog.settings.presentation_images);
      return;
    }

    // Consulta ligera de solo 6 fotos si aún no estaba en caché
    dbService.getCatalogPreviewPhotos(catalog.id).then(photos => {
      if (!isMounted) return;
      if (photos && photos.length > 0) {
        catalogPreviewPhotosMemoryMap.set(catalog.id, photos);
        setImages(photos);
        try {
          localStorage.setItem(`app_preview_photos_${catalog.id}`, JSON.stringify(photos));
        } catch {}
        const adaptedUrls = photos.map(img => 
          getImageUrl(img, { width: 320, height: 180, quality: 65, format: 'webp' })
        );
        preloadCachedImages(adaptedUrls);
      }
    }).catch(() => {});

    return () => { isMounted = false; };
  }, [catalog.id, catalog.settings?.presentation_images, images.length]);

  useEffect(() => {
    if (images.length <= 1) return;
    const interval = setInterval(() => {
      setCurrentIndex(prev => (prev + 1) % images.length);
    }, 3500);
    return () => clearInterval(interval);
  }, [images]);

  return (
    <Link 
      to={`/${catalog.slug}`}
      className="group max-w-[280px] w-full mx-auto bg-white rounded-2xl shadow-sm hover:shadow-xl transition-all duration-300 border border-gray-100 overflow-hidden flex flex-col justify-between hover:-translate-y-1"
    >
      {/* Top Carousel Banner with Local Cache & Adapted WebP Images */}
      <div className="relative w-full h-40 bg-gradient-to-br from-gray-900 to-gray-800 overflow-hidden">
        {images.length > 0 ? (
          <AnimatePresence mode="wait">
            <CachedCarouselImage
              key={`${catalog.id}-${currentIndex}-${images[currentIndex]}`}
              rawSrc={images[currentIndex]}
              alt={catalog.name}
              aspectWidth={320}
              aspectHeight={180}
            />
          </AnimatePresence>
        ) : (
          <div className="w-full h-full bg-gradient-to-br from-orange-500 to-amber-600 flex items-center justify-center p-4 text-white/30">
            <ShoppingBag className="w-16 h-16" />
          </div>
        )}

        {/* Carousel indicators */}
        {images.length > 1 && (
          <div className="absolute bottom-2 left-0 right-0 flex justify-center gap-1 z-10 px-2 pointer-events-none">
            {images.map((_, i) => (
              <span
                key={i}
                className={`h-1 rounded-full transition-all duration-300 ${
                  i === currentIndex ? 'w-4 bg-white shadow-sm' : 'w-1 bg-white/50'
                }`}
              />
            ))}
          </div>
        )}

        {/* Gradient overlay */}
        <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-black/10 pointer-events-none" />
      </div>

      {/* Info & Logo */}
      <div className="p-4 pt-0 flex flex-col items-center text-center relative flex-1 justify-between">
        {/* Logo badge overlay with local cache */}
        <div className="w-14 h-14 bg-white rounded-xl shadow-md border-2 border-white p-1 overflow-hidden -mt-7 z-10 flex items-center justify-center group-hover:scale-105 transition-transform">
          {catalog.settings?.logo ? (
            <CachedLogoImage 
              rawSrc={catalog.settings.logo} 
              alt={catalog.name} 
            />
          ) : (
            <div className="w-full h-full bg-orange-100 rounded-lg flex items-center justify-center text-orange-600 font-bold">
              <Cat className="w-6 h-6" />
            </div>
          )}
        </div>

        {/* Catalog Name & Slug */}
        <div className="mt-2 mb-3 w-full">
          <h3 className="text-base font-bold text-gray-900 group-hover:text-orange-600 transition-colors line-clamp-1 px-1 flex items-center justify-center gap-1.5">
            <span>{catalog.name}</span>
            {isPaidActive && (
              <span className="inline-flex items-center text-blue-500 shrink-0" title="Tienda comprobada y plan activo">
                <CheckCircle2 className="w-4 h-4 fill-blue-500 text-white" />
              </span>
            )}
          </h3>
          {catalog.published_products_count === 0 && (
            <div className="mt-1 flex items-center justify-center">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200" title="Visible solo para ti (0 productos publicados)">
                <EyeOff className="w-3 h-3" />
                Privado (0 publicados)
              </span>
            </div>
          )}
          <p className="text-[11px] font-semibold text-gray-400 mt-0.5 tracking-wide">
            /{catalog.slug}
          </p>
        </div>

        {/* Small indicative text attached to bottom */}
        <div className="w-full mt-auto pt-2 border-t border-gray-100 flex items-center justify-center gap-1 text-[11px] font-medium text-gray-400 group-hover:text-orange-600 transition-colors">
          <span>Toca aquí para ver el catálogo</span>
          <ChevronRight className="w-3 h-3 group-hover:translate-x-0.5 transition-transform" />
        </div>
      </div>
    </Link>
  );
};

const LandingPage = () => {
  // Stale-while-revalidate: render instantáneo (0 ms) desde la memoria global de Zustand y caché
  const { catalogs, setCatalogs, setCurrentCatalog } = useCatalogStore();
  const { user } = useAuthStore();
  const [showCreate, setShowCreate] = useState(false);
  const [newCatalog, setNewCatalog] = useState({ name: '', slug: '' });
  const [globalSettings, setGlobalSettings] = useState<GlobalSettings | null>(null);
  const [loadingCatalogs, setLoadingCatalogs] = useState(() => catalogs.length === 0);

  const loadCatalogs = useCallback(async () => {
    try {
      const data = await dbService.getCatalogs();
      if (Array.isArray(data)) {
        setCatalogs(data);
      }
    } catch (err) {
      console.warn('Error al cargar catálogos:', err);
    } finally {
      setLoadingCatalogs(false);
    }
  }, [setCatalogs]);

  useEffect(() => {
    setCurrentCatalog(null);
    loadCatalogs();
    dbService.getGlobalSettings().then(setGlobalSettings);
  }, [setCurrentCatalog, loadCatalogs]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const created = await dbService.createCatalog(newCatalog);
      setCatalogs([...catalogs, { ...created, published_products_count: 0 }]);
      setShowCreate(false);
      toast.success('Catálogo creado');
    } catch (error: any) {
      toast.error(error.message || 'Error');
    }
  };

  const visibleCatalogs = catalogs.filter(cat => isCatalogVisibleToUser(cat, user));

  return (
    <div className="min-h-screen bg-gray-50">
      <Navbar />
      <main className="max-w-6xl mx-auto p-6 md:p-8">
        <div className="mb-6">
          <h2 className="text-xl font-bold text-gray-800 border-l-4 border-orange-600 pl-3">Catálogos disponibles</h2>
        </div>

        {loadingCatalogs && visibleCatalogs.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 mb-16 text-center space-y-4">
            <div className="relative flex items-center justify-center w-16 h-16">
              <div className="w-16 h-16 border-4 border-orange-500/20 border-t-orange-600 rounded-full animate-spin"></div>
              <div className="w-10 h-10 bg-orange-50 text-orange-600 rounded-2xl flex items-center justify-center absolute shadow-inner">
                <Cat className="w-6 h-6 animate-pulse" />
              </div>
            </div>
            <div className="space-y-1">
              <div className="flex items-center justify-center gap-2">
                <h3 className="text-base sm:text-lg font-bold text-gray-800">
                  Cargando catálogos disponibles...
                </h3>
                <span className="flex h-2 w-2 relative">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-orange-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-orange-500"></span>
                </span>
              </div>
              <p className="text-xs text-gray-500">
                Sincronizando información de tiendas y productos...
              </p>
            </div>
          </div>
        ) : visibleCatalogs.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-5 mb-16 justify-items-center">
            {visibleCatalogs.map(catalog => (
              <CatalogCard key={catalog.id} catalog={catalog} />
            ))}
          </div>
        ) : (
          <div className="text-center py-12 bg-white rounded-3xl border border-gray-100 p-8 max-w-md mx-auto mb-16 shadow-sm">
            <ShoppingBag className="w-12 h-12 text-gray-300 mx-auto mb-3" />
            <p className="text-gray-700 font-bold mb-1">No hay catálogos disponibles</p>
            <p className="text-xs text-gray-400">Los catálogos deben tener al menos 1 producto publicado para estar visibles al público.</p>
          </div>
        )}

        <GlobalSearch />

        {user?.role === 'superadmin' && (
          <div className="text-center mt-12 mb-8">
            <button 
              onClick={() => setShowCreate(true)}
              className="flex items-center gap-2 mx-auto px-8 py-4 bg-orange-600 text-white rounded-2xl font-bold hover:bg-orange-700 transition-all shadow-lg hover:shadow-orange-200"
            >
              <Plus className="w-6 h-6" />
              Nuevo Catálogo
            </button>
          </div>
        )}

        <StepsToCreate />
      </main>

      <Footer 
        settings={globalSettings?.footer} 
        name="TuCATalogo" 
        bgColor={globalSettings?.bottom_bar_color}
        textColor={globalSettings?.bottom_bar_text_color}
        font={globalSettings?.bottom_bar_font}
        logo={globalSettings?.logo}
      />

      <AnimatePresence>
        {showCreate && (
          <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-[100] p-4">
            <motion.div 
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="bg-white p-8 rounded-3xl w-full max-w-md shadow-2xl"
            >
              <h2 className="text-2xl font-bold mb-6">Crear Catálogo</h2>
              <form onSubmit={handleCreate} className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Nombre</label>
                  <input 
                    type="text" 
                    required
                    className="w-full px-4 py-2 rounded-xl border focus:ring-2 focus:ring-orange-500 outline-none"
                    value={newCatalog.name}
                    onChange={e => setNewCatalog({ ...newCatalog, name: e.target.value })}
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Slug (URL)</label>
                  <input 
                    type="text" 
                    required
                    className="w-full px-4 py-2 rounded-xl border focus:ring-2 focus:ring-orange-500 outline-none"
                    value={newCatalog.slug}
                    onChange={e => setNewCatalog({ ...newCatalog, slug: e.target.value.toLowerCase().replace(/\s+/g, '-') })}
                  />
                </div>
                <div className="flex gap-3 pt-4">
                  <button type="submit" className="flex-1 bg-orange-600 text-white py-2 rounded-xl font-bold hover:bg-orange-700">Crear</button>
                  <button type="button" onClick={() => setShowCreate(false)} className="flex-1 bg-gray-100 text-gray-600 py-2 rounded-xl font-bold hover:bg-gray-200">Cancelar</button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};

const ProductDetailModal = ({ 
  product, 
  catalog, 
  onClose, 
  onAddToCart,
  productTypes = [],
  buttonText
}: { 
  product: Product, 
  catalog: Catalog, 
  onClose: () => void, 
  onAddToCart: (p: Product, qty?: number, payCurrency?: 'MN' | 'REF') => void,
  productTypes?: ProductType[],
  buttonText?: string
}) => {
  const [activePhoto, setActivePhoto] = useState(0);
  const [isFullscreenOpen, setIsFullscreenOpen] = useState(false);
  const [zoomScale, setZoomScale] = useState(1);
  const [panPos, setPanPos] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isDownloadingPhoto, setIsDownloadingPhoto] = useState(false);
  const dragStateRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    moved: boolean;
  }>({ active: false, startX: 0, startY: 0, origX: 0, origY: 0, moved: false });
  const { user } = useAuthStore();
  const isWholesaleActive = catalog?.settings?.sale_type_wholesale !== false;
  const isRetailActive = catalog?.settings?.sale_type_retail !== false;
  const isRetailOnly = !isWholesaleActive && isRetailActive;

  const canBypassMinQty = isRetailOnly || ['admin', 'editor', 'superadmin', 'super_admin', 'administrador_de_catalogo'].includes(user?.role || '');
  const minQty = isRetailOnly ? 1 : (product.min_wholesale_qty || 1);
  const boxUnits = product.units_per_box && product.units_per_box > 0 ? product.units_per_box : minQty;
  const [qtyMode, setQtyMode] = useState<'boxes' | 'units'>('units');
  const [selectedQty, setSelectedQty] = useState<number | ''>(minQty);
  const numericQty = typeof selectedQty === 'number' ? selectedQty : 0;
  const isBelowMin = !isRetailOnly && typeof selectedQty === 'number' && selectedQty > 0 && selectedQty < minQty;
  const isMissingQty = selectedQty === '' || typeof selectedQty !== 'number' || selectedQty <= 0;
  const isValidQty = canBypassMinQty ? !isMissingQty : (!isMissingQty && !isBelowMin);
  const currentBoxes = typeof selectedQty === 'number' && selectedQty > 0 ? Math.floor(selectedQty / boxUnits) : 0;
  const navigate = useNavigate();
  const effectiveRate = (Number(catalog?.exchange_rate) || 1) + (Number(catalog?.settings?.exchange_rate_margin) || 0);
  const isExactPrices = catalog?.settings?.exact_prices === true;
  const wholesalePrice = product.custom_wholesale_price_mn || roundPrice((product.ref_price || 0) * effectiveRate, isExactPrices);
  const saleWholesalePrice = product.classification === 'sale' && product.sale_wholesale_price_ref 
    ? roundPrice(product.sale_wholesale_price_ref * effectiveRate, isExactPrices) 
    : null;
  const retailPrice = product.classification === 'sale' && product.sale_price ? product.sale_price : (product.cup_price || 0);
  const currentPrice = isRetailOnly ? retailPrice : (saleWholesalePrice || wholesalePrice);

  const catalogCurrency = catalog?.settings?.catalog_currency || 'REF';
  const showRefAsUsd = catalog?.settings?.show_ref_as_usd === true;
  const refExtension = showRefAsUsd ? 'USD' : 'REF';
  const isPrimaryUsd = showRefAsUsd && catalog?.settings?.primary_currency_usd === true;

  const prodRefPrice = (product.classification === 'sale' && product.sale_wholesale_price_ref)
    ? product.sale_wholesale_price_ref
    : (product.ref_price || 0);
  const hasRefPrice = Boolean(prodRefPrice > 0);
  const [selectedPayCurrency, setSelectedPayCurrency] = useState<'MN' | 'REF'>(
    hasRefPrice && isPrimaryUsd ? 'REF' : 'MN'
  );

  useEffect(() => {
    setSelectedPayCurrency(hasRefPrice && isPrimaryUsd ? 'REF' : 'MN');
  }, [product.id, hasRefPrice, isPrimaryUsd]);

  useEffect(() => {
    setZoomScale(1);
    setPanPos({ x: 0, y: 0 });
  }, [activePhoto, isFullscreenOpen]);

  useEffect(() => {
    if (!isFullscreenOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsFullscreenOpen(false);
      } else if (e.key === 'ArrowLeft' && product.photos.length > 1) {
        setActivePhoto((prev) => (prev > 0 ? prev - 1 : product.photos.length - 1));
      } else if (e.key === 'ArrowRight' && product.photos.length > 1) {
        setActivePhoto((prev) => (prev < product.photos.length - 1 ? prev + 1 : 0));
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isFullscreenOpen, product.photos.length]);

  const handleShareProduct = () => {
    shareProductToWhatsApp(product, catalog);
  };

  const handleDownloadCurrentPhoto = async (e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    const rawPhoto = product.photos?.[activePhoto];
    if (!rawPhoto || isDownloadingPhoto) return;
    setIsDownloadingPhoto(true);
    const toastId = toast.loading('Preparando imagen con marca de agua...');
    try {
      const ok = await downloadProductImageWithWatermark(
        rawPhoto,
        catalog?.settings?.logo,
        product.name
      );
      if (ok) {
        toast.success('Imagen descargada', { id: toastId });
      } else {
        toast.error('No se pudo descargar la imagen', { id: toastId });
      }
    } finally {
      setIsDownloadingPhoto(false);
    }
  };

  return (
    <motion.div 
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={onClose}
      className="fixed inset-0 bg-black/70 backdrop-blur-md flex items-end sm:items-center justify-center z-[250] p-0 sm:p-4"
    >
      <motion.div 
        initial={{ y: '100%' }}
        animate={{ y: 0 }}
        exit={{ y: '100%' }}
        transition={{ type: 'spring', damping: 28, stiffness: 300 }}
        onClick={(e) => e.stopPropagation()}
        className="bg-white rounded-t-3xl sm:rounded-3xl w-full max-w-4xl shadow-2xl overflow-y-auto md:overflow-hidden flex flex-col md:flex-row max-h-[92vh] sm:max-h-[90vh]"
      >
        <div className="w-full md:w-1/2 bg-gray-100 relative group shrink-0">
          <div className="w-full flex justify-center pt-2.5 pb-1 md:hidden">
            <div className="w-12 h-1.5 bg-gray-300/80 rounded-full" />
          </div>
          {catalog?.settings?.enable_product_sharing !== false && (
            <button
              type="button"
              onClick={handleShareProduct}
              className="absolute top-4 left-4 z-20 p-2.5 bg-white/95 hover:bg-emerald-50 text-emerald-600 hover:text-emerald-700 rounded-full shadow-lg border border-emerald-200/60 transition-all active:scale-90 flex items-center justify-center backdrop-blur-xs"
              title="Compartir en WhatsApp"
            >
              <Share2 className="w-5 h-5" />
            </button>
          )}
          {product.photos.length > 0 ? (
            <div
              onClick={() => setIsFullscreenOpen(true)}
              className="h-64 sm:h-80 md:h-full relative cursor-zoom-in"
              title="Tocar para ver en pantalla completa"
            >
              <img 
                src={getImageUrl(product.photos[activePhoto], 'products')} 
                alt={product.name} 
                className="w-full h-full object-contain" 
              />
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setIsFullscreenOpen(true);
                }}
                className="absolute bottom-3 right-3 z-20 p-2 bg-black/45 hover:bg-black/65 text-white rounded-full shadow-md backdrop-blur-xs transition-all active:scale-90 cursor-pointer"
                title="Ver en pantalla completa"
                aria-label="Ver imagen en pantalla completa"
              >
                <Maximize2 className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <div className="w-full h-64 sm:h-80 md:h-full flex items-center justify-center">
              <Package className="w-20 h-20 text-gray-300" />
            </div>
          )}
          
          {product.photos.length > 1 && (
            <>
              <button 
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setActivePhoto(prev => (prev > 0 ? prev - 1 : product.photos.length - 1));
                }}
                className="absolute left-4 top-1/2 -translate-y-1/2 z-20 p-2 bg-white/50 hover:bg-white rounded-full transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-6 h-6" />
              </button>
              <button 
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setActivePhoto(prev => (prev < product.photos.length - 1 ? prev + 1 : 0));
                }}
                className="absolute right-4 top-1/2 -translate-y-1/2 z-20 p-2 bg-white/50 hover:bg-white rounded-full transition-colors cursor-pointer"
              >
                <ChevronRight className="w-6 h-6" />
              </button>
              <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-20 flex gap-2">
                {product.photos.map((_, i) => (
                  <button
                    type="button"
                    key={i}
                    onClick={(e) => {
                      e.stopPropagation();
                      setActivePhoto(i);
                    }}
                    className={cn(
                      "w-2 h-2 rounded-full transition-all cursor-pointer",
                      i === activePhoto ? "bg-orange-600 w-4" : "bg-gray-400"
                    )} 
                    aria-label={`Ver foto ${i + 1}`}
                  />
                ))}
              </div>
            </>
          )}
          
          <button 
            onClick={onClose}
            className="absolute top-4 right-4 p-2 bg-white/50 hover:bg-white rounded-full transition-colors md:hidden"
          >
            <X className="w-6 h-6" />
          </button>
        </div>

        <div className="w-full md:w-1/2 p-6 sm:p-8 flex flex-col md:overflow-y-auto">
          <div className="flex-1">
            <div className="flex items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2 flex-wrap">
                <span className={cn(
                  "px-3 py-1 rounded-full text-[10px] font-bold uppercase",
                  product.classification === 'new' ? "bg-green-100 text-green-700" :
                  product.classification === 'sale' ? "bg-red-100 text-red-700" :
                  product.classification === 'out' ? "bg-gray-100 text-gray-700" : "bg-blue-100 text-blue-700"
                )}>
                  {product.classification === 'new' ? 'Nuevo' : 
                   product.classification === 'sale' ? 'En Oferta' : 
                   product.classification === 'out' ? 'Agotado' : 'Normal'}
                </span>
                {product.type_id && (
                  <span className="px-3 py-1 rounded-full text-[10px] font-bold uppercase bg-orange-100 text-orange-700 flex items-center gap-1">
                    {productTypes.find(t => t.id === product.type_id)?.emoji}
                    {productTypes.find(t => t.id === product.type_id)?.name}
                  </span>
                )}
              </div>

              {/* Botón de cerrar X alineado con el código del producto y el código pegado al lado del botón (solo en escritorio) */}
              <div className="flex items-center gap-2 shrink-0">
                {product.code && (
                  <span className="text-xs sm:text-sm font-black text-gray-500 uppercase tracking-widest bg-gray-100 px-2.5 py-1 rounded-lg border border-gray-200">
                    {product.code}
                  </span>
                )}
                <button 
                  onClick={onClose} 
                  className="hidden md:inline-flex p-1.5 hover:bg-gray-100 text-gray-500 hover:text-gray-800 rounded-full transition-colors cursor-pointer items-center justify-center"
                  title="Cerrar"
                >
                  <X className="w-6 h-6" />
                </button>
              </div>
            </div>
            <h2 className="text-2xl sm:text-3xl font-bold mb-4">{product.name}</h2>
            <p className="text-gray-600 mb-6 sm:mb-8 leading-relaxed text-sm sm:text-base">{stripProductMetaTags(product.description)}</p>

            {/* Sale type conditions */}
            {((catalog?.settings?.sale_type_wholesale !== false) || (catalog?.settings?.sale_type_retail !== false)) && (
              <div className="flex flex-col sm:flex-row gap-4 mb-6 sm:mb-8">
                {catalog?.settings?.sale_type_wholesale !== false && (
                  <div className="flex-1 bg-gray-50 p-4 rounded-2xl border border-gray-100">
                    <p className="text-xs sm:text-sm text-gray-400 font-medium mb-1">Precio Mayorista</p>
                    {catalogCurrency === 'USD' ? (
                      saleWholesalePrice ? (
                        <div className="flex flex-col">
                          <span className="text-xs sm:text-sm line-through text-gray-400">${Number(product.ref_price || 0).toFixed(2)} USD</span>
                          <div className="flex items-baseline gap-2">
                            <span className="text-xl sm:text-2xl font-bold text-orange-600">${Number(product.sale_wholesale_price_ref).toFixed(2)} USD</span>
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-baseline gap-2">
                          <p className="text-xl sm:text-2xl font-bold text-orange-600">${Number(product.ref_price || 0).toFixed(2)} USD</p>
                        </div>
                      )
                    ) : catalogCurrency === 'MN' ? (
                      saleWholesalePrice ? (
                        <div className="flex flex-col">
                          <span className="text-xs sm:text-sm line-through text-gray-400">{formatPrice(wholesalePrice)}</span>
                          <div className="flex items-baseline gap-2">
                            <span className="text-xl sm:text-2xl font-bold text-orange-600">{formatPrice(saleWholesalePrice)}</span>
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-baseline gap-2">
                          <p className="text-xl sm:text-2xl font-bold text-orange-600">{formatPrice(wholesalePrice)}</p>
                        </div>
                      )
                    ) : isPrimaryUsd ? (
                      saleWholesalePrice ? (
                        <div className="flex flex-col">
                          <span className="text-xs sm:text-sm line-through text-gray-400">${Number(product.ref_price || 0).toFixed(2)} USD</span>
                          <div className="flex items-baseline gap-2">
                            <span className="text-xl sm:text-2xl font-bold text-orange-600">${Number(product.sale_wholesale_price_ref || product.ref_price).toFixed(2)} USD</span>
                            <span className="text-[10px] text-gray-400 font-bold">{formatPrice(saleWholesalePrice)}</span>
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-baseline gap-2">
                          <p className="text-xl sm:text-2xl font-bold text-orange-600">${Number(product.ref_price || 0).toFixed(2)} USD</p>
                          <span className="text-[10px] text-gray-400 font-bold">{formatPrice(wholesalePrice)}</span>
                        </div>
                      )
                    ) : (
                      saleWholesalePrice ? (
                        <div className="flex flex-col">
                          <span className="text-xs sm:text-sm line-through text-gray-400">{formatPrice(wholesalePrice)}</span>
                          <div className="flex items-baseline gap-2">
                            <span className="text-xl sm:text-2xl font-bold text-orange-600">{formatPrice(saleWholesalePrice)}</span>
                            <span className="text-[10px] text-gray-400 font-bold">{Number(product.sale_wholesale_price_ref || product.ref_price).toFixed(2)} {refExtension}</span>
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-baseline gap-2">
                          <p className="text-xl sm:text-2xl font-bold text-orange-600">{formatPrice(wholesalePrice)}</p>
                          <span className="text-[10px] text-gray-400 font-bold">{Number(product.ref_price).toFixed(2)} {refExtension}</span>
                        </div>
                      )
                    )}
                    <div className="flex items-center gap-2 mt-1">
                      {catalogCurrency === 'USD' ? (
                        <p className="text-[10px] sm:text-xs text-gray-400">Total caja: ${((Number(prodRefPrice) || 0) * product.min_wholesale_qty).toFixed(2)} USD</p>
                      ) : catalogCurrency === 'MN' ? (
                        <p className="text-[10px] sm:text-xs text-gray-400">Total caja: {formatPrice((saleWholesalePrice || wholesalePrice) * product.min_wholesale_qty)}</p>
                      ) : isPrimaryUsd ? (
                        <>
                          <p className="text-[10px] sm:text-xs text-gray-400">Total caja: ${((Number(prodRefPrice) || 0) * product.min_wholesale_qty).toFixed(2)} USD</p>
                          <span className="text-[9px] text-gray-400 font-bold">({formatPrice((saleWholesalePrice || wholesalePrice) * product.min_wholesale_qty)})</span>
                        </>
                      ) : (
                        <>
                          <p className="text-[10px] sm:text-xs text-gray-400">Total caja: {formatPrice((saleWholesalePrice || wholesalePrice) * product.min_wholesale_qty)}</p>
                          <span className="text-[9px] text-gray-400 font-bold">({((Number(prodRefPrice) || 0) * product.min_wholesale_qty).toFixed(2)} {refExtension})</span>
                        </>
                      )}
                    </div>
                  </div>
                )}
                {catalog?.settings?.sale_type_retail !== false && (
                  <div className="flex-1 bg-gray-50 p-4 rounded-2xl border border-gray-100">
                    <p className="text-xs sm:text-sm text-gray-400 font-medium mb-1">Precio Minorista</p>
                    {catalogCurrency === 'USD' ? (
                      product.classification === 'sale' && product.sale_price ? (
                        <div className="flex flex-col">
                          <span className="text-xs sm:text-sm line-through text-gray-400">${(product.cup_price / (effectiveRate || 1)).toFixed(2)} USD</span>
                          <div className="flex items-baseline gap-2 flex-wrap">
                            <span className="text-2xl sm:text-3xl font-bold text-red-500">${(product.sale_price / (effectiveRate || 1)).toFixed(2)} USD</span>
                            {product.ref_price && product.ref_price > 0 ? (
                              <span className="text-xs sm:text-sm font-bold text-gray-600 bg-gray-200/70 px-2 py-0.5 rounded-lg border border-gray-300">
                                {Number(product.sale_wholesale_price_ref || product.ref_price).toFixed(2)} {refExtension}
                              </span>
                            ) : null}
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-baseline gap-2 flex-wrap">
                          <p className="text-2xl sm:text-3xl font-bold">${(product.cup_price / (effectiveRate || 1)).toFixed(2)} USD</p>
                          {product.ref_price && product.ref_price > 0 ? (
                            <span className="text-xs sm:text-sm font-bold text-gray-600 bg-gray-200/70 px-2 py-0.5 rounded-lg border border-gray-300">
                              {Number(product.ref_price).toFixed(2)} {refExtension}
                            </span>
                          ) : null}
                        </div>
                      )
                    ) : isPrimaryUsd ? (
                      product.classification === 'sale' && product.sale_price ? (
                        <div className="flex flex-col">
                          <span className="text-xs sm:text-sm line-through text-gray-400">${(product.cup_price / (effectiveRate || 1)).toFixed(2)} USD</span>
                          <div className="flex items-baseline gap-2 flex-wrap">
                            <span className="text-2xl sm:text-3xl font-bold text-red-500">
                              ${((Number(product.sale_wholesale_price_ref || product.ref_price) || (product.sale_price / (effectiveRate || 1)))).toFixed(2)} USD
                            </span>
                            <span className="text-xs sm:text-sm font-bold text-gray-600 bg-gray-200/70 px-2 py-0.5 rounded-lg border border-gray-300">
                              {formatPrice(product.sale_price)}
                            </span>
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-baseline gap-2 flex-wrap">
                          <p className="text-2xl sm:text-3xl font-bold">
                            ${((Number(product.ref_price) || (product.cup_price / (effectiveRate || 1)))).toFixed(2)} USD
                          </p>
                          <span className="text-xs sm:text-sm font-bold text-gray-600 bg-gray-200/70 px-2 py-0.5 rounded-lg border border-gray-300">
                            {formatPrice(product.cup_price)}
                          </span>
                        </div>
                      )
                    ) : (
                      product.classification === 'sale' && product.sale_price ? (
                        <div className="flex flex-col">
                          <span className="text-xs sm:text-sm line-through text-gray-400">{formatPrice(product.cup_price)}</span>
                          <div className="flex items-baseline gap-2 flex-wrap">
                            <span className="text-2xl sm:text-3xl font-bold text-red-500">{formatPrice(product.sale_price)}</span>
                            {product.ref_price && product.ref_price > 0 ? (
                              <span className="text-xs sm:text-sm font-bold text-gray-600 bg-gray-200/70 px-2 py-0.5 rounded-lg border border-gray-300">
                                {Number(product.sale_wholesale_price_ref || product.ref_price).toFixed(2)} {refExtension}
                              </span>
                            ) : null}
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-baseline gap-2 flex-wrap">
                          <p className="text-2xl sm:text-3xl font-bold">{formatPrice(product.cup_price)}</p>
                          {product.ref_price && product.ref_price > 0 ? (
                            <span className="text-xs sm:text-sm font-bold text-gray-600 bg-gray-200/70 px-2 py-0.5 rounded-lg border border-gray-300">
                              {Number(product.ref_price).toFixed(2)} {refExtension}
                            </span>
                          ) : null}
                        </div>
                      )
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Selector de Cantidad con Botones de Modo y Flechas */}
            {product.classification !== 'out' && (
              <div className="bg-orange-50/60 rounded-2xl border border-orange-100 mb-6 relative overflow-hidden">
                <div className="p-4 pb-3 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-gray-700 uppercase tracking-wider">Cantidad a encargar</span>
                    <div className="text-right">
                      <span className="text-xs font-bold text-gray-700 block">Subtotal:</span>
                      <span className="text-sm font-extrabold text-orange-600 block leading-tight">
                        {isValidQty || numericQty > 0 ? (
                          selectedPayCurrency === 'REF'
                            ? `$${(prodRefPrice * numericQty).toFixed(2)} ${refExtension}`
                            : formatPrice(currentPrice * numericQty)
                        ) : '---'}
                      </span>
                    </div>
                  </div>

                  <div className="bg-white p-2.5 rounded-xl border border-orange-200 shadow-sm space-y-2.5">
                    {/* Selector de Modo: Icono Unidades / Icono Cajas */}
                    <div className="flex items-center p-1 bg-gray-100/80 rounded-xl">
                      <button
                        type="button"
                        onClick={() => {
                          setQtyMode('units');
                          if (selectedQty === '' || selectedQty < minQty) {
                            setSelectedQty(minQty);
                          }
                        }}
                        className={cn(
                          "flex-1 flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-lg text-xs transition-all cursor-pointer",
                          qtyMode === 'units'
                            ? "bg-orange-600 text-white font-bold shadow-xs"
                            : "text-gray-600 hover:text-gray-900 font-medium hover:bg-gray-200/60"
                        )}
                      >
                        <Box className="w-4 h-4" />
                        <span>Unidades</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setQtyMode('boxes');
                          if (selectedQty === '' || selectedQty < boxUnits) {
                            setSelectedQty(boxUnits);
                          }
                        }}
                        className={cn(
                          "flex-1 flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-lg text-xs transition-all cursor-pointer",
                          qtyMode === 'boxes'
                            ? "bg-orange-600 text-white font-bold shadow-xs"
                            : "text-gray-600 hover:text-gray-900 font-medium hover:bg-gray-200/60"
                        )}
                      >
                        <Package className="w-4 h-4" />
                        <span>Cajas</span>
                      </button>
                    </div>

                    {/* Controles de Cantidad con Flechas */}
                    <div className="flex items-center justify-between gap-2 px-1">
                      <button
                        type="button"
                        onClick={() => {
                          if (qtyMode === 'boxes') {
                            const current = typeof selectedQty === 'number' ? selectedQty : boxUnits;
                            const boxes = Math.max(1, Math.floor(current / boxUnits) - 1);
                            setSelectedQty(boxes * boxUnits);
                          } else {
                            setSelectedQty(prev => {
                              const current = typeof prev === 'number' ? prev : minQty;
                              const floorQty = canBypassMinQty ? 1 : minQty;
                              return Math.max(floorQty, current - 1);
                            });
                          }
                        }}
                        className="w-9 h-9 bg-gray-100 hover:bg-gray-200 text-gray-800 rounded-xl flex items-center justify-center font-bold transition-all active:scale-95 shrink-0 cursor-pointer"
                        title={qtyMode === 'boxes' ? 'Quitar 1 caja' : 'Quitar 1 unidad'}
                      >
                        <Minus className="w-4 h-4" />
                      </button>

                      <div className="flex items-center justify-center gap-1.5 flex-1 min-w-0">
                        {qtyMode === 'boxes' ? (
                          <div className="flex items-center gap-1.5 justify-center">
                            <input
                              type="number"
                              min="1"
                              value={currentBoxes === 0 ? (selectedQty === '' ? '' : 0) : currentBoxes}
                              onChange={(e) => {
                                const val = e.target.value;
                                if (val === '') {
                                  setSelectedQty('');
                                } else {
                                  const parsed = parseInt(val, 10);
                                  setSelectedQty(isNaN(parsed) ? '' : Math.max(0, parsed) * boxUnits);
                                }
                              }}
                              placeholder="1"
                              className={cn(
                                "w-14 text-center font-black text-sm bg-gray-50 border rounded-lg py-1 outline-none transition-all",
                                isBelowMin
                                  ? "border-red-400 text-red-600 focus:ring-1 focus:ring-red-400 bg-red-50/50 font-extrabold"
                                  : isMissingQty
                                  ? "border-amber-400 text-amber-700 bg-amber-50/40"
                                  : "border-gray-200 focus:ring-1 focus:ring-orange-500"
                              )}
                            />
                            <span className="text-xs font-bold text-gray-500">cajas</span>
                            <span className={cn("text-[10px] font-semibold", isBelowMin ? "text-red-500 font-bold" : "text-gray-400")}>({numericQty} un.)</span>
                          </div>
                        ) : (
                          <div className="flex items-center gap-1 justify-center">
                            <input
                              type="number"
                              min={canBypassMinQty ? 1 : minQty}
                              value={selectedQty}
                              onChange={(e) => {
                                const val = e.target.value;
                                if (val === '') {
                                  setSelectedQty('');
                                } else {
                                  const parsed = parseInt(val, 10);
                                  setSelectedQty(isNaN(parsed) ? '' : Math.max(0, parsed));
                                }
                              }}
                              placeholder={String(minQty)}
                              className={cn(
                                "w-16 text-center font-black text-sm bg-gray-50 border rounded-lg py-1 outline-none transition-all",
                                isBelowMin
                                  ? "border-red-400 text-red-600 focus:ring-1 focus:ring-red-400 bg-red-50/50 font-extrabold"
                                  : isMissingQty
                                  ? "border-amber-400 text-amber-700 bg-amber-50/40"
                                  : "border-gray-200 focus:ring-1 focus:ring-orange-500"
                              )}
                            />
                            <span className="text-xs font-bold text-gray-500">un.</span>
                          </div>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          if (qtyMode === 'boxes') {
                            const current = typeof selectedQty === 'number' ? selectedQty : 0;
                            const boxes = Math.floor(current / boxUnits) + 1;
                            setSelectedQty(boxes * boxUnits);
                          } else {
                            setSelectedQty(prev => {
                              const current = typeof prev === 'number' ? prev : 0;
                              return current + 1;
                            });
                          }
                        }}
                        className="w-9 h-9 bg-orange-100 hover:bg-orange-200 text-orange-700 rounded-xl flex items-center justify-center font-bold transition-all active:scale-95 shrink-0 cursor-pointer"
                        title={qtyMode === 'boxes' ? 'Añadir 1 caja' : 'Añadir 1 unidad'}
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Mensaje de Validación de Cantidad Mínima */}
                  {isMissingQty ? (
                    <div className="flex items-center gap-1.5 text-[11px] font-bold text-amber-700 bg-amber-50 px-3 py-2 rounded-xl border border-amber-200">
                      <span className="shrink-0 text-xs">⚠️</span>
                      <span>Por favor escribe una cantidad numérica para añadir</span>
                    </div>
                  ) : isBelowMin ? (
                    <div className="flex items-center gap-1.5 text-[11px] font-bold text-red-600 bg-red-50 px-3 py-2 rounded-xl border border-red-200">
                      <span className="shrink-0 text-xs">⚠️</span>
                      <span>
                        {canBypassMinQty 
                          ? `Cantidad menor al mínimo (${minQty} un.) - Permitido para administrador`
                          : `Cantidad no válida. El mínimo requerido es de ${minQty} ${minQty === 1 ? 'unidad' : 'unidades'}`}
                      </span>
                    </div>
                  ) : null}
                </div>

                {/* Fila de información alineada con los botones de moneda */}
                <div className="border-t border-orange-100 relative flex items-center justify-between min-h-[50px]">
                  <div className="px-4 py-2 flex flex-col text-[10px] leading-tight text-gray-500 pr-26 sm:pr-30 justify-center">
                    {qtyMode === 'boxes' ? (
                      <>
                        <span className="font-semibold text-gray-600">Compra por cajas:</span>
                        <span className="pl-1 text-gray-800 font-bold">Mín. 1 caja</span>
                        {product.units_per_box ? (
                          <span className="pl-1 text-orange-700 font-medium">📦 1 Caja = <strong>{product.units_per_box} u</strong></span>
                        ) : null}
                      </>
                    ) : (
                      <>
                        <span className="font-semibold text-gray-600">Compra por unidades:</span>
                        <span className="pl-1 text-gray-800 font-bold">Mín. {minQty} {minQty === 1 ? 'unidad' : 'unidades'}</span>
                        {product.units_per_box ? (
                          <span className="pl-1 text-orange-700 font-medium">📦 1 Caja = <strong>{product.units_per_box} u</strong></span>
                        ) : null}
                      </>
                    )}
                  </div>

                  {/* Botones de moneda pegados a la esquina inferior derecha sin margen y alineados con la información */}
                  {hasRefPrice && (
                    <div className="absolute bottom-0 right-0 flex items-center bg-white border-t border-l border-orange-200/90 rounded-tl-xl overflow-hidden shadow-xs z-10">
                      <button
                        type="button"
                        onClick={() => setSelectedPayCurrency('REF')}
                        className={cn(
                          "px-3 py-2 text-xs font-black transition-all cursor-pointer",
                          selectedPayCurrency === 'REF'
                            ? "bg-orange-600 text-white shadow-xs"
                            : "text-gray-600 hover:text-gray-900 hover:bg-orange-50"
                        )}
                        title={`Pagar en ${refExtension}`}
                      >
                        {refExtension}
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedPayCurrency('MN')}
                        className={cn(
                          "px-3 py-2 text-xs font-black transition-all cursor-pointer",
                          selectedPayCurrency === 'MN'
                            ? "bg-orange-600 text-white shadow-xs"
                            : "text-gray-600 hover:text-gray-900 hover:bg-orange-50"
                        )}
                        title="Pagar en CUP (Moneda Nacional)"
                      >
                        CUP
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          <div className="flex gap-3">
            {product.classification !== 'out' ? (
              <button 
                disabled={!isValidQty}
                onClick={() => { 
                  if (!isValidQty || typeof selectedQty !== 'number') return;
                  if (!user && !buttonText) {
                    navigate('/login');
                    onClose();
                    return;
                  }
                  onAddToCart(product, selectedQty, selectedPayCurrency); 
                  onClose(); 
                }}
                className={cn(
                  "flex-1 py-4 rounded-2xl font-bold text-lg transition-all shadow-xl flex flex-col items-center justify-center gap-1",
                  isValidQty
                    ? "bg-orange-600 text-white hover:bg-orange-700 shadow-orange-100 cursor-pointer active:scale-[0.99]"
                    : "bg-gray-200 text-gray-400 shadow-none cursor-not-allowed"
                )}
              >
                <div className="flex items-center gap-3">
                  <ShoppingBag className="w-6 h-6" />
                  {buttonText || 'Añadir a la Bolsa'}
                </div>
                {!buttonText && (
                  <span className={cn(
                    "text-[10px] font-normal",
                    isValidQty ? "opacity-80 text-white" : "text-gray-500 font-medium"
                  )}>
                    {!isValidQty 
                      ? (selectedQty === '' ? 'Ingresa la cantidad deseada' : `Mínimo requerido: ${minQty} un.`)
                      : (isRetailOnly ? 'Venta al por menor' : 'Encargos para venta mayorista')}
                  </span>
                )}
                {buttonText && !isValidQty && (
                  <span className="text-[10px] text-gray-500 font-medium">
                    {selectedQty === '' ? 'Ingresa una cantidad' : `Mínimo: ${minQty} un.`}
                  </span>
                )}
              </button>
            ) : (
              <div className="flex-1 py-4 bg-gray-200 text-gray-500 rounded-2xl font-bold text-lg text-center flex items-center justify-center">
                Producto Agotado
              </div>
            )}
          </div>
        </div>
      </motion.div>

      {/* Lightbox Pantalla Completa con Zoom, Calidad WebP Ligera y Marca de Agua del Catálogo */}
      <AnimatePresence>
        {isFullscreenOpen && product.photos.length > 0 && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={(e) => {
              e.stopPropagation();
              if (!dragStateRef.current.moved) {
                setIsFullscreenOpen(false);
              }
            }}
            className="fixed inset-0 z-[300] bg-black/95 backdrop-blur-md flex flex-col items-center justify-center select-none"
          >
            {/* Barra Superior de Controles */}
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full px-3 sm:px-6 py-3 flex items-center justify-between gap-2 bg-gradient-to-b from-black/80 to-transparent z-30"
            >
              <div className="flex items-center gap-2 min-w-0">
                {product.photos.length > 1 && (
                  <span className="text-xs font-bold text-white/90 bg-white/15 px-2.5 py-1 rounded-full shrink-0">
                    {activePhoto + 1} / {product.photos.length}
                  </span>
                )}
                <p className="text-xs sm:text-sm font-bold text-white truncate">{product.name}</p>
              </div>

              <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleDownloadCurrentPhoto}
                  disabled={isDownloadingPhoto}
                  className="p-2 rounded-full bg-orange-600 hover:bg-orange-500 text-white transition-colors shadow-md disabled:opacity-60 cursor-pointer"
                  title="Descargar imagen con marca de agua"
                  aria-label="Descargar imagen"
                >
                  {isDownloadingPhoto ? (
                    <Loader2 className="w-4 h-4 sm:w-5 sm:h-5 animate-spin" />
                  ) : (
                    <Download className="w-4 h-4 sm:w-5 sm:h-5" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setIsFullscreenOpen(false)}
                  className="p-2 rounded-full bg-white/15 hover:bg-white/25 text-white transition-colors cursor-pointer ml-1"
                  title="Cerrar vista completa"
                  aria-label="Cerrar vista completa"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Contenedor Central de Imagen con Zoom, Pan y Marca de Agua */}
            <div
              className="flex-1 w-full relative flex items-center justify-center overflow-hidden p-3 sm:p-8"
              onWheel={(e) => {
                e.stopPropagation();
                const delta = e.deltaY < 0 ? 0.25 : -0.25;
                setZoomScale((prev) => {
                  const next = Math.min(3, Math.max(1, Number((prev + delta).toFixed(2))));
                  if (next === 1) setPanPos({ x: 0, y: 0 });
                  return next;
                });
              }}
              onPointerDown={(e) => {
                if (zoomScale <= 1) {
                  dragStateRef.current.moved = false;
                  return;
                }
                e.stopPropagation();
                dragStateRef.current = {
                  active: true,
                  startX: e.clientX,
                  startY: e.clientY,
                  origX: panPos.x,
                  origY: panPos.y,
                  moved: false
                };
              }}
              onPointerMove={(e) => {
                if (!dragStateRef.current.active) return;
                const dx = e.clientX - dragStateRef.current.startX;
                const dy = e.clientY - dragStateRef.current.startY;
                if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
                  dragStateRef.current.moved = true;
                }
                setPanPos({
                  x: dragStateRef.current.origX + dx,
                  y: dragStateRef.current.origY + dy
                });
              }}
              onPointerUp={() => {
                dragStateRef.current.active = false;
              }}
              onPointerCancel={() => {
                dragStateRef.current.active = false;
              }}
            >
              <div
                onClick={(e) => e.stopPropagation()}
                onDoubleClick={(e) => {
                  e.stopPropagation();
                  if (zoomScale > 1) {
                    setZoomScale(1);
                    setPanPos({ x: 0, y: 0 });
                  } else {
                    setZoomScale(2.2);
                  }
                }}
                style={{
                  transform: `translate3d(${panPos.x}px, ${panPos.y}px, 0) scale(${zoomScale})`,
                  transition: dragStateRef.current.active ? 'none' : 'transform 180ms ease-out'
                }}
                className={cn(
                  "relative max-w-full max-h-full flex items-center justify-center",
                  zoomScale > 1 ? "cursor-grab active:cursor-grabbing" : "cursor-zoom-in"
                )}
              >
                <img
                  src={getImageUrl(product.photos[activePhoto], { width: 1280, quality: 82, format: 'webp' })}
                  alt={product.name}
                  draggable={false}
                  className="max-w-[94vw] max-h-[82vh] object-contain rounded-lg shadow-2xl"
                />
                {catalog?.settings?.logo && (
                  <img
                    src={getImageUrl(catalog.settings.logo, { width: 512, quality: 85, format: 'png' })}
                    alt=""
                    aria-hidden="true"
                    draggable={false}
                    className="pointer-events-none select-none absolute bottom-2 right-2 sm:bottom-3 sm:right-3 w-[12%] max-w-[60px] max-h-[14%] object-contain opacity-60 brightness-90 contrast-115 drop-shadow-[0_2px_6px_rgba(0,0,0,0.45)]"
                  />
                )}
              </div>

              {product.photos.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setActivePhoto((prev) => (prev > 0 ? prev - 1 : product.photos.length - 1));
                    }}
                    className="absolute left-3 sm:left-6 top-1/2 -translate-y-1/2 z-30 p-2.5 sm:p-3 bg-white/15 hover:bg-white/30 text-white rounded-full backdrop-blur-xs transition-colors cursor-pointer"
                    title="Foto anterior"
                    aria-label="Foto anterior"
                  >
                    <ChevronLeft className="w-6 h-6" />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setActivePhoto((prev) => (prev < product.photos.length - 1 ? prev + 1 : 0));
                    }}
                    className="absolute right-3 sm:right-6 top-1/2 -translate-y-1/2 z-30 p-2.5 sm:p-3 bg-white/15 hover:bg-white/30 text-white rounded-full backdrop-blur-xs transition-colors cursor-pointer"
                    title="Siguiente foto"
                    aria-label="Siguiente foto"
                  >
                    <ChevronRight className="w-6 h-6" />
                  </button>
                </>
              )}
            </div>

            {/* Ayuda inferior */}
            <div
              onClick={(e) => e.stopPropagation()}
              className="pb-3 px-4 text-center text-[11px] text-white/60"
            >
              Doble toque para acercar/alejar • Toca el botón naranja para descargar
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
};

// Helper function to filter and sort clients for order creation
export const filterAndSortClients = (
  clientsList: any[],
  searchQuery: string,
  catalogId?: string,
  catalogOrders: any[] = []
) => {
  const q = (searchQuery || '').trim().toLowerCase();

  // Extract set of user IDs who have made purchases in this catalog
  const purchasingUserIds = new Set(
    (catalogOrders || [])
      .filter(o => !catalogId || typeof o === 'string' || o.catalog_id === catalogId || o.user_id)
      .map(o => (typeof o === 'string' ? o : o.user_id))
      .filter(Boolean)
  );

  const uniqueClientsMap = new Map<string, any>();
  (clientsList || []).forEach(c => {
    if (c?.id && !uniqueClientsMap.has(c.id)) {
      uniqueClientsMap.set(c.id, c);
    }
  });

  return Array.from(uniqueClientsMap.values())
    .filter(c => {
      const role = (c.role || '').toLowerCase();
      const isClient = isClientUser(c) || role === 'client' || role === 'cliente';

      // Check if created for this catalog
      const isCreatedForThisCatalog = catalogId
        ? (c.catalog_id === catalogId || (!c.catalog_id && isClient))
        : isClient;

      // Group 1: Clients created by catalog admins/editors for this catalog
      const isCreatedClientGroup = isClient && isCreatedForThisCatalog;

      // Group 2: Users who have previously purchased in this catalog
      const isPurchaserGroup = purchasingUserIds.has(c.id);

      // Privacy rule: Only show users if they belong to Group 1 or Group 2
      if (!isCreatedClientGroup && !isPurchaserGroup) {
        return false;
      }

      if (!q) return true;

      return (
        (c.full_name && c.full_name.toLowerCase().includes(q)) ||
        (c.company_name && c.company_name.toLowerCase().includes(q)) ||
        (c.username && c.username.toLowerCase().includes(q)) ||
        (c.email && c.email.toLowerCase().includes(q)) ||
        (c.phone && c.phone.includes(q)) ||
        (c.ci_number && c.ci_number.includes(q)) ||
        (c.nit && c.nit.includes(q))
      );
    })
    .sort((a, b) => {
      const roleA = (a.role || '').toLowerCase();
      const roleB = (b.role || '').toLowerCase();
      const isClientA = isClientUser(a) || roleA === 'client' || roleA === 'cliente';
      const isClientB = isClientUser(b) || roleB === 'client' || roleB === 'cliente';

      const isCreatedA = catalogId ? (a.catalog_id === catalogId || (!a.catalog_id && isClientA)) : isClientA;
      const isCreatedB = catalogId ? (b.catalog_id === catalogId || (!b.catalog_id && isClientB)) : isClientB;

      const group1A = isClientA && isCreatedA;
      const group1B = isClientB && isCreatedB;

      // Group 1 gets Rank 2 (first), Group 2 gets Rank 1 (second)
      const rankA = group1A ? 2 : (purchasingUserIds.has(a.id) ? 1 : 0);
      const rankB = group1B ? 2 : (purchasingUserIds.has(b.id) ? 1 : 0);

      if (rankA !== rankB) {
        return rankB - rankA;
      }

      const nameA = a.company_name || a.full_name || a.username || '';
      const nameB = b.company_name || b.full_name || b.username || '';
      return nameA.localeCompare(nameB);
    });
};

export const isClientUser = (u: any) => {
  if (!u) return false;
  const r = (u.role || '').toLowerCase();
  if (r === 'client' || r === 'cliente') return true;
  if (['admin', 'editor', 'superadmin', 'super_admin', 'administrador_de_catalogo', 'user'].includes(r)) {
    return false;
  }
  return !!u.client_type || !!u.company_name || !!u.ci_number;
};

const CartModal = ({ 
  cart, 
  setCart, 
  onClose, 
  onSendOrder,
  catalog
}: { 
  cart: CartItem[], 
  setCart: React.Dispatch<React.SetStateAction<CartItem[]>>,
  onClose: () => void,
  onSendOrder: (targetUserId?: string, targetUserName?: string) => void,
  catalog: Catalog
}) => {
  const { user } = useAuthStore();
  const isAdminOrEditor = ['admin', 'editor', 'superadmin'].includes(user?.role || '');
  const isWholesaleActive = catalog?.settings?.sale_type_wholesale !== false;
  const isRetailActive = catalog?.settings?.sale_type_retail !== false;
  const isRetailOnly = !isWholesaleActive && isRetailActive;
  const canBypassMinQty = isRetailOnly || ['admin', 'editor', 'superadmin', 'super_admin', 'administrador_de_catalogo'].includes(user?.role || '');
  const showRefAsUsd = catalog?.settings?.show_ref_as_usd === true;
  const refExtension = showRefAsUsd ? 'USD' : 'REF';

  const [orderFlow, setOrderFlow] = useState<'cart' | 'recipient_choice' | 'select_client' | 'create_client'>('cart');
  const [clients, setClients] = useState<any[]>(() => dbService.getCachedUsers(catalog?.id));
  const [catalogOrders, setCatalogOrders] = useState<any[]>([]);
  const [loadingClients, setLoadingClients] = useState(false);
  const [clientSearch, setClientSearch] = useState('');

  // New Client Form State
  const [newClient, setNewClient] = useState({
    client_type: 'persona' as 'persona' | 'empresa',
    full_name: '',
    company_name: '',
    nit: '',
    ci_number: '',
    username: '',
    email: '',
    phone: '',
    province: '',
    municipality: '',
    address_detail: ''
  });
  const [submittingClient, setSubmittingClient] = useState(false);

  useEffect(() => {
    if (catalog?.id) {
      if (clients.length === 0) {
        setLoadingClients(true);
      }
      Promise.all([
        dbService.getUsers(catalog.id),
        dbService.getPurchasingUserIds(catalog.id)
      ])
        .then(([usersData, userIdsData]) => {
          if (usersData && usersData.length > 0) {
            setClients(usersData);
          }
          if (userIdsData) {
            setCatalogOrders(userIdsData.map((id: string) => ({ user_id: id })));
          }
        })
        .catch(err => {
          console.error('Error fetching clients or orders:', err);
          if (clients.length === 0) {
            toast.error('Error al cargar la lista de clientes');
          }
        })
        .finally(() => setLoadingClients(false));
    }
  }, [catalog?.id]);

  const updateUnits = (index: number, delta: number) => {
    setCart(prev => prev.map((item, i) => {
      if (i === index) {
        const minQty = Number(item.product.min_wholesale_qty) || 1;
        const floorQty = canBypassMinQty ? 1 : minQty;
        const current = typeof item.qty === 'number' ? item.qty : minQty;
        const newQty = Math.max(floorQty, current + delta);
        return { ...item, qty: newQty };
      }
      return item;
    }));
  };

  const updateBoxes = (index: number, deltaBoxes: number) => {
    setCart(prev => prev.map((item, i) => {
      if (i === index) {
        const minQty = Number(item.product.min_wholesale_qty) || 1;
        const floorQty = canBypassMinQty ? 1 : minQty;
        const boxUnitsNum = Number(item.product.units_per_box);
        const boxUnits = !isNaN(boxUnitsNum) && boxUnitsNum > 0 ? boxUnitsNum : minQty;
        const current = typeof item.qty === 'number' ? item.qty : minQty;
        const newQty = Math.max(floorQty, current + (deltaBoxes * boxUnits));
        return { ...item, qty: newQty };
      }
      return item;
    }));
  };

  const setExactUnits = (index: number, rawVal: string) => {
    setCart(prev => prev.map((item, i) => {
      if (i === index) {
        if (rawVal === '') {
          return { ...item, qty: '' };
        }
        const parsed = parseInt(rawVal, 10);
        return { ...item, qty: isNaN(parsed) ? '' : Math.max(0, parsed) };
      }
      return item;
    }));
  };

  const togglePayCurrency = (index: number, currency: 'REF' | 'MN') => {
    setCart(prev => prev.map((item, i) => i === index ? { ...item, pay_currency: currency } : item));
  };

  const removeItem = (index: number) => {
    setCart(prev => prev.filter((_, i) => i !== index));
  };

  const baseExchangeRate = catalog.exchange_rate;
  const effectiveRate = catalog.exchange_rate + (catalog.settings?.exchange_rate_margin || 0);

  let totalRefSum = 0;
  let totalCupSum = 0;

  cart.forEach(item => {
    let itemMnPrice: number;
    let itemRefPrice: number;

    if (isRetailOnly) {
      itemMnPrice = item.product.classification === 'sale' && item.product.sale_price
        ? item.product.sale_price
        : (item.product.cup_price || 0);
      const prodRef = (item.product.classification === 'sale' && item.product.sale_wholesale_price_ref)
        ? item.product.sale_wholesale_price_ref
        : (item.product.ref_price || 0);
      itemRefPrice = prodRef > 0 ? prodRef : (baseExchangeRate > 0 ? itemMnPrice / baseExchangeRate : 0);
    } else {
      const prodRefPrice = item.product.classification === 'sale' && item.product.sale_wholesale_price_ref 
        ? item.product.sale_wholesale_price_ref 
        : (item.product.ref_price || 0);
      itemMnPrice = item.product.custom_wholesale_price_mn || roundPrice(prodRefPrice * effectiveRate, catalog?.settings?.exact_prices);
      itemRefPrice = prodRefPrice;
      if (itemRefPrice <= 0 && itemMnPrice > 0 && baseExchangeRate > 0) {
        itemRefPrice = itemMnPrice / baseExchangeRate;
      }
    }

    const payCurrency = item.pay_currency || 'MN';
    const numQty = typeof item.qty === 'number' ? item.qty : 0;

    if (payCurrency === 'REF') {
      totalRefSum += itemRefPrice * numQty;
    } else {
      totalCupSum += itemMnPrice * numQty;
    }
  });

  const totalAPagarCUP = Number((totalCupSum + (totalRefSum * baseExchangeRate)).toFixed(2));

  const hasInvalidCartItem = cart.some(item => {
    const minQty = isRetailOnly ? 1 : (Number(item.product.min_wholesale_qty) || 1);
    if (typeof item.qty !== 'number' || item.qty <= 0) return true;
    if (!canBypassMinQty && item.qty < minQty) return true;
    return false;
  });

  const handleConfirmClick = () => {
    if (hasInvalidCartItem) {
      if (!canBypassMinQty) {
        toast.error('Corrige las cantidades mínimas antes de continuar');
      } else {
        toast.error('Ingresa cantidades válidas para todos los productos');
      }
      return;
    }
    if (!user) {
      toast.error('Debes iniciar sesión para realizar un pedido');
      return;
    }
    if (isAdminOrEditor) {
      setOrderFlow('recipient_choice');
    } else {
      onSendOrder();
    }
  };

  const handleCreateClientSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newClient.client_type === 'empresa') {
      if (!newClient.company_name.trim()) {
        toast.error('El Nombre de la Empresa es obligatorio');
        return;
      }
      if (!newClient.nit.trim()) {
        toast.error('El NIT de la empresa es obligatorio');
        return;
      }
    } else {
      if (!newClient.full_name.trim()) {
        toast.error('El Nombre y Apellidos es obligatorio');
        return;
      }
    }

    setSubmittingClient(true);
    try {
      const displayName = newClient.client_type === 'empresa'
        ? newClient.company_name.trim()
        : newClient.full_name.trim();

      const generatedUsername = newClient.username.trim() || 
        displayName.toLowerCase().trim().replace(/\s+/g, '_').replace(/[^a-z0-9_]/g, '') + '_' + Math.floor(Math.random() * 1000);

      const createdProfile = await authService.createClientUser(
        newClient.email.trim(),
        '123456',
        {
          client_type: newClient.client_type,
          full_name: newClient.full_name.trim() || newClient.company_name.trim(),
          company_name: newClient.company_name.trim(),
          nit: newClient.nit.trim(),
          ci_number: newClient.ci_number.trim(),
          username: generatedUsername,
          phone: newClient.phone.trim(),
          province: newClient.province,
          municipality: newClient.municipality,
          address_detail: newClient.address_detail.trim(),
          catalog_id: catalog.id,
          role: 'client'
        }
      );
      toast.success(`Cliente ${displayName} registrado con éxito`);
      onSendOrder(createdProfile.id, displayName);
    } catch (err: any) {
      toast.error(err?.message || 'Error al crear el cliente');
    } finally {
      setSubmittingClient(false);
    }
  };

  const filteredClients = filterAndSortClients(clients, clientSearch, catalog?.id, catalogOrders);

  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-start justify-center pt-2 sm:pt-4 z-[100] p-2 sm:p-4">
      <motion.div 
        initial={{ scale: 0.9, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        className="bg-white rounded-3xl w-full max-w-xl shadow-2xl flex flex-col max-h-[94vh] overflow-hidden"
      >
        {/* Header */}
        <div className="px-4 py-3 sm:px-5 sm:py-3.5 border-b flex justify-between items-center bg-gray-50/50">
          <div className="flex items-center gap-2.5">
            {orderFlow !== 'cart' && (
              <button 
                onClick={() => {
                  if (orderFlow === 'create_client') setOrderFlow('select_client');
                  else if (orderFlow === 'select_client') setOrderFlow('recipient_choice');
                  else setOrderFlow('cart');
                }}
                className="p-1.5 hover:bg-gray-200 rounded-xl transition-colors text-gray-600"
                title="Volver"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
            )}
            <ShoppingBag className="w-5 h-5 text-orange-600" />
            <h2 className="text-base sm:text-lg font-bold text-gray-900">
              {orderFlow === 'cart' && 'Tu Bolsa'}
              {orderFlow === 'recipient_choice' && 'Destinatario del Encargo'}
              {orderFlow === 'select_client' && 'Seleccionar Cliente'}
              {orderFlow === 'create_client' && 'Crear Nuevo Cliente'}
            </h2>
          </div>
          <button onClick={onClose} className="p-1.5 hover:bg-gray-100 rounded-full transition-colors"><X className="w-5 h-5 text-gray-500" /></button>
        </div>

        {/* Content Body depending on orderFlow */}
        {orderFlow === 'cart' && (
          <>
            <div className="flex-1 overflow-y-auto p-3.5 sm:p-4 space-y-3">
              {cart.length === 0 ? (
                <div className="text-center py-12">
                  <ShoppingBag className="w-12 h-12 text-gray-200 mx-auto mb-4" />
                  <p className="text-gray-500">Tu Bolsa está vacía</p>
                </div>
              ) : (
                cart.map((item, idx) => {
                  const minQty = isRetailOnly ? 1 : (Number(item.product.min_wholesale_qty) || 1);
                  const boxUnitsNum = Number(item.product.units_per_box);
                  const hasBoxes = !isRetailOnly && !isNaN(boxUnitsNum) && boxUnitsNum > 0;
                  const boxUnits = hasBoxes ? boxUnitsNum : minQty;
                  
                  let itemMnPrice: number;
                  let itemRefPrice: number;

                  if (isRetailOnly) {
                    itemMnPrice = item.product.classification === 'sale' && item.product.sale_price
                      ? item.product.sale_price
                      : (item.product.cup_price || 0);
                    const prodRef = (item.product.classification === 'sale' && item.product.sale_wholesale_price_ref)
                      ? item.product.sale_wholesale_price_ref
                      : (item.product.ref_price || 0);
                    itemRefPrice = prodRef > 0 ? prodRef : (baseExchangeRate > 0 ? itemMnPrice / baseExchangeRate : 0);
                  } else {
                    const prodRefPrice = item.product.classification === 'sale' && item.product.sale_wholesale_price_ref 
                      ? item.product.sale_wholesale_price_ref 
                      : (item.product.ref_price || 0);
                    itemMnPrice = item.product.custom_wholesale_price_mn || roundPrice(prodRefPrice * effectiveRate, catalog?.settings?.exact_prices);
                    itemRefPrice = prodRefPrice;
                    if (itemRefPrice <= 0 && itemMnPrice > 0 && baseExchangeRate > 0) {
                      itemRefPrice = itemMnPrice / baseExchangeRate;
                    }
                  }

                  const payCurrency = item.pay_currency || 'MN';
                  const numQty = typeof item.qty === 'number' ? item.qty : 0;
                  const isBelowMin = !isRetailOnly && typeof item.qty === 'number' && item.qty > 0 && item.qty < minQty;
                  const isMissingQty = item.qty === '' || typeof item.qty !== 'number' || item.qty <= 0;
                  const isValidQty = (canBypassMinQty || isRetailOnly) ? !isMissingQty : (!isMissingQty && !isBelowMin);
                  const boxes = Math.floor(numQty / boxUnits);
                  const remUnits = numQty % boxUnits;

                  return (
                    <div key={`${item.product.id}-${payCurrency}-${idx}`} className="flex flex-col gap-3 bg-gray-50 p-3.5 rounded-2xl border border-gray-100">
                      <div className="flex items-start gap-3">
                        <div className="w-14 h-14 rounded-xl overflow-hidden bg-white shrink-0 border border-gray-200">
                          {item.product.photos?.[0] ? (
                            <img src={getImageUrl(item.product.photos?.[0], 'products')} className="w-full h-full object-cover" />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center bg-gray-100">
                              <Package className="w-5 h-5 text-gray-300" />
                            </div>
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="font-bold truncate text-xs sm:text-sm text-gray-900 leading-tight">{item.product.name}</p>
                          {item.product.code && (
                            <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">
                              [{item.product.code}]
                            </span>
                          )}
                          <p className="text-xs text-orange-600 font-bold mt-0.5">
                            {payCurrency === 'REF' 
                              ? `${itemRefPrice.toFixed(2)} ${refExtension} / un.` 
                              : `${formatPrice(itemMnPrice)} / un.`}
                            <span className="text-[10px] text-gray-400 font-normal ml-1">
                              ({payCurrency === 'REF' ? formatPrice(itemRefPrice * baseExchangeRate) : `${itemRefPrice.toFixed(2)} ${refExtension}`})
                            </span>
                          </p>
                        </div>
                        <button 
                          onClick={() => removeItem(idx)}
                          className="p-1.5 text-red-500 hover:bg-red-50 rounded-xl shrink-0 transition-colors"
                          title="Eliminar producto"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      {/* Quantity & Payment Currency Controls */}
                      <div className="bg-white p-2.5 rounded-xl border border-gray-200/80 space-y-2">
                        {hasBoxes ? (
                          <div className="flex flex-col sm:flex-row items-center justify-between gap-2">
                            {/* Box Controls */}
                            <div className="flex items-center gap-1.5 w-full sm:w-auto justify-between sm:justify-start">
                              <span className="text-[10px] font-bold text-gray-500 uppercase">Cajas:</span>
                              <div className="flex items-center gap-1">
                                <button 
                                  onClick={() => updateBoxes(idx, -1)}
                                  className="w-7 h-7 flex items-center justify-center bg-gray-100 hover:bg-gray-200 rounded-lg text-gray-700 transition-colors shrink-0"
                                  title="Restar 1 caja"
                                >
                                  <Minus className="w-3.5 h-3.5" />
                                </button>
                                <span className={cn("text-xs font-bold px-2 min-w-[2.5rem] text-center", isBelowMin ? "text-red-600 font-black" : "text-orange-600")}>
                                  {boxes} {boxes === 1 ? 'cj' : 'cjs'}{remUnits > 0 ? ` +${remUnits}un` : ''}
                                </span>
                                <button 
                                  onClick={() => updateBoxes(idx, 1)}
                                  className="w-7 h-7 flex items-center justify-center bg-orange-100 hover:bg-orange-200 text-orange-700 rounded-lg transition-colors shrink-0"
                                  title="Sumar 1 caja"
                                >
                                  <Plus className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>

                            {/* Unit Controls */}
                            <div className="flex items-center gap-1.5 w-full sm:w-auto justify-between sm:justify-start">
                              <span className="text-[10px] font-bold text-gray-500 uppercase">Unidades:</span>
                              <div className="flex items-center gap-1">
                                <button 
                                  onClick={() => updateUnits(idx, -1)}
                                  className="w-7 h-7 flex items-center justify-center bg-gray-100 hover:bg-gray-200 rounded-lg text-gray-700 transition-colors shrink-0"
                                  title="Restar 1 unidad"
                                >
                                  <Minus className="w-3.5 h-3.5" />
                                </button>
                                <input 
                                  type="number"
                                  min={canBypassMinQty ? 1 : minQty}
                                  value={item.qty}
                                  onChange={(e) => setExactUnits(idx, e.target.value)}
                                  placeholder={String(minQty)}
                                  className={cn(
                                    "w-12 text-center font-bold text-xs bg-gray-50 border rounded-lg py-0.5 outline-none transition-colors",
                                    isBelowMin ? "border-red-400 text-red-600 bg-red-50/50 font-extrabold" : (isMissingQty ? "border-amber-400 text-amber-700 bg-amber-50/40" : "border-gray-200 focus:ring-1 focus:ring-orange-500")
                                  )}
                                />
                                <button 
                                  onClick={() => updateUnits(idx, 1)}
                                  className="w-7 h-7 flex items-center justify-center bg-orange-100 hover:bg-orange-200 text-orange-700 rounded-lg transition-colors shrink-0"
                                  title="Sumar 1 unidad"
                                >
                                  <Plus className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          </div>
                        ) : (
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[10px] font-bold text-gray-500 uppercase">Cantidad:</span>
                            <div className="flex items-center gap-1">
                              <button 
                                onClick={() => updateUnits(idx, -1)}
                                className="w-7 h-7 flex items-center justify-center bg-gray-100 hover:bg-gray-200 rounded-lg text-gray-700 transition-colors shrink-0"
                                title="Restar 1 unidad"
                              >
                                <Minus className="w-3.5 h-3.5" />
                              </button>
                              <input 
                                type="number"
                                min={canBypassMinQty ? 1 : minQty}
                                value={item.qty}
                                onChange={(e) => setExactUnits(idx, e.target.value)}
                                placeholder={String(minQty)}
                                className={cn(
                                  "w-14 text-center font-bold text-xs bg-gray-50 border rounded-lg py-0.5 outline-none transition-colors",
                                  isBelowMin ? "border-red-400 text-red-600 bg-red-50/50 font-extrabold" : (isMissingQty ? "border-amber-400 text-amber-700 bg-amber-50/40" : "border-gray-200 focus:ring-1 focus:ring-orange-500")
                                )}
                              />
                              <button 
                                onClick={() => updateUnits(idx, 1)}
                                className="w-7 h-7 flex items-center justify-center bg-orange-100 hover:bg-orange-200 text-orange-700 rounded-lg transition-colors shrink-0"
                                title="Sumar 1 unidad"
                              >
                                <Plus className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        )}

                        {isMissingQty ? (
                          <div className="flex items-center gap-1.5 text-[11px] font-bold text-amber-700 bg-amber-50 px-2 py-1 rounded-lg border border-amber-200">
                            <span>⚠️</span>
                            <span>Ingresa una cantidad válida</span>
                          </div>
                        ) : isBelowMin ? (
                          <div className="flex items-center gap-1.5 text-[11px] font-bold text-red-600 bg-red-50 px-2 py-1 rounded-lg border border-red-200">
                            <span>⚠️</span>
                            <span>
                              {canBypassMinQty 
                                ? `Cantidad menor al mínimo (${minQty} un.) - Permitido para administrador` 
                                : `Mínimo requerido: ${minQty} ${minQty === 1 ? 'unidad' : 'unidades'}`}
                            </span>
                          </div>
                        ) : null}

                        {/* Moneda de pago Toggle & Subtotal */}
                        <div className="flex flex-col sm:flex-row items-center justify-between gap-2 pt-1.5 border-t border-gray-100 text-xs">
                          <div className="flex items-center gap-1.5 w-full sm:w-auto">
                            <span className="text-[10px] font-bold text-gray-500 uppercase">Pagar en:</span>
                            <div className="flex items-center bg-gray-100 p-0.5 rounded-lg text-[10px] font-bold">
                              <button
                                type="button"
                                onClick={() => togglePayCurrency(idx, 'REF')}
                                className={`px-2 py-0.5 rounded-md transition-all ${
                                  payCurrency === 'REF'
                                    ? 'bg-orange-600 text-white shadow-sm'
                                    : 'text-gray-600 hover:text-gray-900'
                                }`}
                              >
                                {refExtension}
                              </button>
                              <button
                                type="button"
                                onClick={() => togglePayCurrency(idx, 'MN')}
                                className={`px-2 py-0.5 rounded-md transition-all ${
                                  payCurrency === 'MN'
                                    ? 'bg-orange-600 text-white shadow-sm'
                                    : 'text-gray-600 hover:text-gray-900'
                                }`}
                              >
                                CUP
                              </button>
                            </div>
                          </div>

                          <div className="text-right w-full sm:w-auto">
                            <span className="text-[10px] text-gray-400 font-medium mr-1">Subtotal:</span>
                            <span className={cn("font-extrabold text-xs", isBelowMin ? "text-red-600" : "text-gray-900")}>
                              {!isMissingQty
                                ? (payCurrency === 'REF' 
                                    ? `${(itemRefPrice * numQty).toFixed(2)} ${refExtension}` 
                                    : formatPrice(itemMnPrice * numQty))
                                : '---'}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <div className="p-2 sm:p-3 border-t bg-gray-50 rounded-b-3xl shrink-0 space-y-1.5">
              <div className="bg-white px-3 py-2 rounded-xl border border-gray-200/80 text-xs flex flex-wrap items-center justify-between shadow-sm gap-2">
                <div className="flex items-center gap-2 sm:gap-3 text-gray-600 font-medium text-[11px] min-w-0">
                  <span className="truncate">{refExtension}: <strong className="text-gray-900">${totalRefSum.toFixed(2)}</strong></span>
                  <span className="text-gray-300">|</span>
                  <span className="truncate">MN: <strong className="text-gray-900">{formatPrice(totalCupSum)}</strong></span>
                </div>
                <div className="flex items-center gap-1.5 font-black text-orange-600 shrink-0">
                  <span className="uppercase text-[10px] text-gray-500 tracking-wider font-semibold">Total:</span>
                  <span className="text-base sm:text-lg">{formatPrice(totalAPagarCUP)}</span>
                </div>
              </div>

              <button 
                disabled={cart.length === 0 || hasInvalidCartItem}
                onClick={handleConfirmClick}
                className={cn(
                  "w-full py-2.5 rounded-xl font-bold text-sm transition-all shadow-sm",
                  cart.length > 0 && !hasInvalidCartItem
                    ? "bg-orange-600 text-white hover:bg-orange-700 cursor-pointer shadow-orange-100 active:scale-[0.99]"
                    : "bg-gray-200 text-gray-400 cursor-not-allowed shadow-none"
                )}
              >
                {hasInvalidCartItem ? (canBypassMinQty ? 'Ingresa cantidades válidas' : 'Corrige las cantidades mínimas') : 'Confirmar Encargo'}
              </button>
            </div>
          </>
        )}

        {/* Step: Recipient Choice (Para mí vs Para cliente) */}
        {orderFlow === 'recipient_choice' && (
          <div className="p-4 sm:p-6 space-y-4 sm:space-y-6">
            <div className="text-center space-y-1">
              <h3 className="text-base sm:text-lg font-bold text-gray-900">¿A quién va dirigido este encargo?</h3>
              <p className="text-xs text-gray-500">Como gestor del catálogo, puedes realizar el encargo para ti o asignarlo a un cliente.</p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
              <button
                onClick={() => onSendOrder(user?.id, user?.full_name || user?.username)}
                className="flex flex-row sm:flex-col items-center justify-start sm:justify-center p-3.5 sm:p-5 bg-orange-50 hover:bg-orange-100/80 border-2 border-orange-200 rounded-2xl transition-all group text-left sm:text-center gap-3 sm:gap-2 shadow-sm hover:shadow-md"
              >
                <div className="w-10 h-10 sm:w-12 sm:h-12 bg-orange-600 text-white rounded-xl flex items-center justify-center shadow-md group-hover:scale-105 transition-transform shrink-0">
                  <UserCheck className="w-5 h-5 sm:w-6 sm:h-6" />
                </div>
                <div>
                  <p className="font-bold text-gray-900 text-sm sm:text-base">Para Mí</p>
                  <p className="text-[11px] sm:text-xs text-orange-700 font-medium mt-0.5">({user?.full_name || user?.username})</p>
                </div>
              </button>

              <button
                onClick={() => setOrderFlow('select_client')}
                className="flex flex-row sm:flex-col items-center justify-start sm:justify-center p-3.5 sm:p-5 bg-blue-50 hover:bg-blue-100/80 border-2 border-blue-200 rounded-2xl transition-all group text-left sm:text-center gap-3 sm:gap-2 shadow-sm hover:shadow-md"
              >
                <div className="w-10 h-10 sm:w-12 sm:h-12 bg-blue-600 text-white rounded-2xl flex items-center justify-center shadow-md group-hover:scale-105 transition-transform shrink-0">
                  <Users className="w-5 h-5 sm:w-6 sm:h-6" />
                </div>
                <div>
                  <p className="font-bold text-gray-900 text-sm sm:text-base">Para un Cliente</p>
                  <p className="text-[11px] sm:text-xs text-blue-700 font-medium mt-0.5">Seleccionar o registrar cliente</p>
                </div>
              </button>
            </div>
          </div>
        )}

        {/* Step: Select Client */}
        {orderFlow === 'select_client' && (
          <div className="p-6 space-y-4 flex flex-col max-h-[75vh]">
            <div className="flex items-center justify-between gap-3">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                <input 
                  type="text"
                  placeholder="Buscar cliente por nombre, usuario, email o teléfono..."
                  value={clientSearch}
                  onChange={e => setClientSearch(e.target.value)}
                  className="w-full pl-9 pr-4 py-2.5 rounded-xl border border-gray-200 focus:border-orange-500 outline-none text-xs font-medium"
                />
              </div>
              <button 
                onClick={() => setOrderFlow('create_client')}
                className="bg-orange-600 text-white px-3 py-2.5 rounded-xl font-bold text-xs flex items-center gap-1.5 hover:bg-orange-700 transition-colors shrink-0 shadow-sm"
              >
                <UserPlus className="w-4 h-4" />
                <span>Nuevo Cliente</span>
              </button>
            </div>

            <div className="flex-1 overflow-y-auto space-y-2 pr-1">
              {loadingClients && clients.length === 0 ? (
                <div className="text-center py-12 text-sm text-gray-500">Cargando lista de clientes...</div>
              ) : filteredClients.length === 0 ? (
                <div className="text-center py-12 bg-gray-50 rounded-2xl border border-dashed border-gray-200 space-y-3">
                  <Users className="w-10 h-10 text-gray-300 mx-auto" />
                  <p className="text-sm text-gray-500">No se encontraron clientes</p>
                  <button 
                    onClick={() => setOrderFlow('create_client')}
                    className="px-4 py-2 bg-orange-100 text-orange-700 rounded-xl font-bold text-xs hover:bg-orange-200 transition-colors"
                  >
                    + Crear Nuevo Cliente
                  </button>
                </div>
              ) : (
                filteredClients.map(client => {
                  const roleLower = (client.role || '').toLowerCase();
                  const isClienteRole = roleLower === 'cliente' || roleLower === 'client' || isClientUser(client);
                  const isEmpresa = client.client_type === 'empresa' || !!client.company_name;
                  const displayName = isEmpresa ? (client.company_name || client.full_name) : (client.full_name || client.username || 'Sin Nombre');
                  
                  const isCreatedForCatalog = catalog?.id ? (client.catalog_id === catalog.id || (!client.catalog_id && isClienteRole)) : isClienteRole;
                  const isCreatedClient = isClienteRole && isCreatedForCatalog;
                  const hasPurchased = catalogOrders.some((o: any) => o.user_id === client.id);

                  return (
                    <div key={client.id} className="flex items-center justify-between p-3.5 bg-gray-50 hover:bg-orange-50/50 rounded-2xl border border-gray-100 transition-colors">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-full bg-orange-100 text-orange-700 font-bold flex items-center justify-center shrink-0 text-sm">
                          {displayName?.[0]?.toUpperCase() || '?'}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <p className="font-bold text-sm text-gray-900 truncate">{displayName}</p>
                            {isCreatedClient ? (
                              <span className="px-1.5 py-0.5 bg-emerald-100 text-emerald-800 text-[10px] font-extrabold rounded">
                                CLIENTE
                              </span>
                            ) : hasPurchased ? (
                              <span className="px-1.5 py-0.5 bg-blue-100 text-blue-800 text-[10px] font-extrabold rounded">
                                COMPRADOR
                              </span>
                            ) : null}
                            {isEmpresa ? (
                              <span className="px-1.5 py-0.5 bg-purple-100 text-purple-800 text-[10px] font-extrabold rounded">
                                EMPRESA {client.nit ? `• NIT: ${client.nit}` : ''}
                              </span>
                            ) : (
                              client.ci_number && (
                                <span className="px-1.5 py-0.5 bg-blue-100 text-blue-800 text-[10px] font-extrabold rounded">
                                  CI: {client.ci_number}
                                </span>
                              )
                            )}
                          </div>
                          {isEmpresa && client.full_name && client.full_name !== client.company_name && (
                            <p className="text-xs text-gray-600 truncate">Contacto: {client.full_name}</p>
                          )}
                          <p className="text-xs text-gray-500 truncate">{client.phone ? `📞 ${client.phone}` : ''} {client.email && !client.email.endsWith('@catalogo.local') ? `• ✉️ ${client.email}` : ''}</p>
                        </div>
                      </div>
                      <button 
                        onClick={() => onSendOrder(client.id, displayName)}
                        className="px-4 py-2 bg-orange-600 text-white rounded-xl text-xs font-bold hover:bg-orange-700 transition-colors shrink-0 shadow-sm"
                      >
                        Seleccionar
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* Step: Create Client */}
        {orderFlow === 'create_client' && (
          <form onSubmit={handleCreateClientSubmit} className="p-6 space-y-4 max-h-[75vh] overflow-y-auto">
            {/* Opción Cliente o Empresa al principio */}
            <div>
              <label className="block text-xs font-bold text-gray-700 uppercase mb-1.5">Tipo de Cliente *</label>
              <div className="grid grid-cols-2 gap-2 bg-gray-100 p-1.5 rounded-2xl">
                <button
                  type="button"
                  onClick={() => setNewClient({ ...newClient, client_type: 'persona' })}
                  className={`py-2 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 ${
                    newClient.client_type === 'persona'
                      ? 'bg-white text-orange-600 shadow-sm'
                      : 'text-gray-500 hover:text-gray-900'
                  }`}
                >
                  <UserIcon className="w-4 h-4" />
                  <span>Cliente Particular</span>
                </button>
                <button
                  type="button"
                  onClick={() => setNewClient({ ...newClient, client_type: 'empresa' })}
                  className={`py-2 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 ${
                    newClient.client_type === 'empresa'
                      ? 'bg-white text-orange-600 shadow-sm'
                      : 'text-gray-500 hover:text-gray-900'
                  }`}
                >
                  <Building className="w-4 h-4" />
                  <span>Empresa / Negocio</span>
                </button>
              </div>
            </div>

            <div className="space-y-3">
              {newClient.client_type === 'empresa' ? (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-gray-700 uppercase mb-1">Nombre de la Empresa *</label>
                      <input 
                        type="text"
                        required
                        value={newClient.company_name}
                        onChange={e => setNewClient({ ...newClient, company_name: e.target.value })}
                        placeholder="Ej. Empresa Importadora S.A."
                        className="w-full px-4 py-2.5 rounded-xl border border-gray-200 focus:border-orange-500 outline-none text-sm font-medium"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-gray-700 uppercase mb-1">NIT *</label>
                      <input 
                        type="text"
                        required
                        value={newClient.nit}
                        onChange={e => setNewClient({ ...newClient, nit: e.target.value })}
                        placeholder="Ej. 12345678901"
                        className="w-full px-4 py-2.5 rounded-xl border border-gray-200 focus:border-orange-500 outline-none text-sm font-medium"
                      />
                    </div>
                  </div>

                  <div className="space-y-3">
                    <div>
                      <label className="block text-xs font-bold text-gray-700 uppercase mb-1">Nombre del Contacto / Representante (Opcional)</label>
                      <input 
                        type="text"
                        value={newClient.full_name}
                        onChange={e => setNewClient({ ...newClient, full_name: e.target.value })}
                        placeholder="Nombre y Apellidos del representante..."
                        className="w-full px-4 py-2.5 rounded-xl border border-gray-200 focus:border-orange-500 outline-none text-sm font-medium"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-gray-700 uppercase mb-1">Carnet de Identidad del Representante (Opcional)</label>
                      <input 
                        type="text"
                        value={newClient.ci_number}
                        onChange={e => setNewClient({ ...newClient, ci_number: e.target.value })}
                        placeholder="CI del representante..."
                        className="w-full px-4 py-2.5 rounded-xl border border-gray-200 focus:border-orange-500 outline-none text-sm font-medium"
                      />
                    </div>
                  </div>
                </>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-gray-700 uppercase mb-1">Nombre y Apellidos *</label>
                    <input 
                      type="text"
                      required
                      value={newClient.full_name}
                      onChange={e => setNewClient({ ...newClient, full_name: e.target.value })}
                      placeholder="Ej. Juan Pérez González"
                      className="w-full px-4 py-2.5 rounded-xl border border-gray-200 focus:border-orange-500 outline-none text-sm font-medium"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-gray-700 uppercase mb-1">Carnet de Identidad (Opcional)</label>
                    <input 
                      type="text"
                      value={newClient.ci_number}
                      onChange={e => setNewClient({ ...newClient, ci_number: e.target.value })}
                      placeholder="Número de CI..."
                      className="w-full px-4 py-2.5 rounded-xl border border-gray-200 focus:border-orange-500 outline-none text-sm font-medium"
                    />
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-gray-700 uppercase mb-1">Correo (Opcional)</label>
                  <input 
                    type="email"
                    value={newClient.email}
                    onChange={e => setNewClient({ ...newClient, email: e.target.value.trim() })}
                    placeholder="juan@ejemplo.com"
                    className="w-full px-4 py-2.5 rounded-xl border border-gray-200 focus:border-orange-500 outline-none text-sm font-medium"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 uppercase mb-1">Teléfono (Opcional)</label>
                  <input 
                    type="tel"
                    value={newClient.phone}
                    onChange={e => setNewClient({ ...newClient, phone: e.target.value })}
                    placeholder="+53 55555555"
                    className="w-full px-4 py-2.5 rounded-xl border border-gray-200 focus:border-orange-500 outline-none text-sm font-medium"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-gray-700 uppercase mb-1">Provincia (Opcional)</label>
                  <select
                    value={newClient.province}
                    onChange={e => setNewClient({ ...newClient, province: e.target.value, municipality: '' })}
                    className="w-full px-4 py-2.5 rounded-xl border border-gray-200 focus:border-orange-500 outline-none text-sm font-medium bg-white"
                  >
                    <option value="">Seleccionar Provincia...</option>
                    {CUBA_PROVINCES.map(p => (
                      <option key={p.province} value={p.province}>{p.province}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 uppercase mb-1">Municipio (Opcional)</label>
                  <select
                    value={newClient.municipality}
                    disabled={!newClient.province}
                    onChange={e => setNewClient({ ...newClient, municipality: e.target.value })}
                    className="w-full px-4 py-2.5 rounded-xl border border-gray-200 focus:border-orange-500 outline-none text-sm font-medium bg-white disabled:bg-gray-100 disabled:text-gray-400"
                  >
                    <option value="">Seleccionar Municipio...</option>
                    {CUBA_PROVINCES.find(p => p.province === newClient.province)?.municipalities.map(m => (
                      <option key={m} value={m}>{m}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 uppercase mb-1">Dirección Detallada (Opcional)</label>
                <input 
                  type="text"
                  value={newClient.address_detail}
                  onChange={e => setNewClient({ ...newClient, address_detail: e.target.value })}
                  placeholder="Calle, número, entre calles..."
                  className="w-full px-4 py-2.5 rounded-xl border border-gray-200 focus:border-orange-500 outline-none text-sm font-medium"
                />
              </div>
            </div>

            <button 
              type="submit"
              disabled={submittingClient}
              className="w-full py-3.5 bg-orange-600 text-white rounded-2xl font-bold text-sm hover:bg-orange-700 transition-colors shadow-lg shadow-orange-100 disabled:opacity-50 mt-4"
            >
              {submittingClient ? 'Creando Cliente...' : 'Crear Cliente y Confirmar Encargo'}
            </button>
          </form>
        )}
      </motion.div>
    </div>
  );
};

const HistoryModal = ({ 
  catalog_id, 
  onClose 
}: { 
  catalog_id: string, 
  onClose: () => void 
}) => {
  const [orders, setOrders] = useState<Order[]>([]);
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [invoiceOrder, setInvoiceOrder] = useState<{ order: Order; forceCurrency?: 'MN' | 'USD' } | null>(null);
  const { user } = useAuthStore();

  useEffect(() => {
    dbService.getCatalogs().then(cats => {
      const found = (cats || []).find((c: any) => c.id === catalog_id);
      if (found) setCatalog(found);
    });
    dbService.getProducts(catalog_id).then(setProducts);
  }, [catalog_id]);

  useEffect(() => {
    if (user) {
      const isCatalogAdmin = user.role === 'superadmin' || (user.catalog_id === catalog_id && (user.role === 'admin' || user.role === 'editor'));
      const targetUserId = isCatalogAdmin ? undefined : user.id;

      const loadOrders = () => {
        dbService.getOrders(catalog_id, targetUserId)
          .then(data => setOrders(data || []))
          .catch(err => {
            console.error('Error loading history:', err);
          });
      };

      loadOrders();
      const unsubscribe = dbService.subscribeToOrders(loadOrders);
      const interval = setInterval(loadOrders, 8000);
      return () => {
        unsubscribe();
        clearInterval(interval);
      };
    }
  }, [catalog_id, user]);

  const statusMap: Record<string, { label: string, color: string }> = {
    pending: { label: 'En revisión', color: 'bg-yellow-100 text-yellow-700' },
    processing: { label: 'Tramitado', color: 'bg-blue-100 text-blue-700' },
    ready: { label: 'Listo', color: 'bg-green-100 text-green-700' },
    completed: { label: 'Entregado', color: 'bg-gray-100 text-gray-700' }
  };

  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-[100] p-4">
      <motion.div 
        initial={{ scale: 0.9, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        className="bg-white rounded-3xl w-full max-w-2xl shadow-2xl flex flex-col max-h-[90vh]"
      >
        <div className="p-6 border-b flex justify-between items-center">
          <div className="flex items-center gap-3">
            <List className="w-6 h-6 text-orange-600" />
            <h2 className="text-xl font-bold">Historial de Encargos</h2>
          </div>
          <button onClick={onClose} className="p-2 hover:bg-gray-100 rounded-full"><X /></button>
        </div>
        
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {orders.length === 0 ? (
            <div className="text-center py-12">
              <Package className="w-12 h-12 text-gray-200 mx-auto mb-4" />
              <p className="text-gray-500">No tienes encargos anteriores</p>
            </div>
          ) : (
            orders.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()).map(order => {
              const calc = getOrderCalculations(order, catalog, products);
              return (
                <div key={order.id} className="border rounded-2xl p-6 space-y-4">
                  <div className="flex flex-wrap justify-between items-start gap-2">
                    <div>
                      <p className="font-bold text-lg">Encargo #{getCleanOrderNumber(order)}</p>
                      <p className="text-xs text-gray-400">{new Date(order.created_at).toLocaleString()}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      {order.status !== 'pending' && catalog && (
                        <GenerateInvoiceButton
                          order={order}
                          catalog={catalog}
                          size="sm"
                          onSelectInvoice={(ord, fc) => setInvoiceOrder({ order: ord, forceCurrency: fc })}
                        />
                      )}
                      <span className={cn(
                        "px-3 py-1 rounded-full text-[10px] font-bold uppercase",
                        statusMap[order.status]?.color
                      )}>
                        {statusMap[order.status]?.label}
                      </span>
                    </div>
                  </div>
                  <div className="space-y-2">
                    {calc.itemCalculations.map(({ item, isRef, subtotalRef, subtotalCup }, idx) => (
                      <div key={idx} className="flex justify-between text-sm">
                        <span className="text-gray-600">
                          {item.quantity}x {item.product_code && <span className="font-bold text-gray-900 mr-1">[{item.product_code}]</span>}{item.name}
                        </span>
                        <span className="font-medium">
                          {isRef ? `${subtotalRef.toFixed(2)} REF` : formatPrice(subtotalCup)}
                        </span>
                      </div>
                    ))}
                    <div className="pt-4 border-t flex justify-between items-center">
                      <span className="text-sm font-bold text-gray-400">Total</span>
                      <div className="text-right">
                        <span className="text-lg font-bold text-orange-600 block">
                          {formatPrice(calc.totalAPagarCUP)}
                        </span>
                        {calc.totalRefSum > 0 && (
                          <span className="text-xs text-gray-400 font-medium">
                            (${calc.totalRefSum.toFixed(2)} REF + {formatPrice(calc.totalCupSum)})
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </motion.div>

      {invoiceOrder?.order && catalog && (
        <InvoiceModal
          order={invoiceOrder.order}
          catalog={catalog}
          products={products}
          currentUser={user}
          forceCurrency={invoiceOrder.forceCurrency}
          onClose={() => setInvoiceOrder(null)}
        />
      )}
    </div>
  );
};

const CatalogView = () => {
  const { slug } = useParams();
  const [searchParams] = useSearchParams();
  const { currentCatalog, setCurrentCatalog } = useCatalogStore();
  const { catalogs } = useCatalogStore();
  const [catalog, setCatalog] = useState<Catalog | null>(() => {
    if (!slug) return null;
    const decodedSlug = decodeURIComponent(slug);
    if (currentCatalog && (
      currentCatalog.slug === decodedSlug || 
      currentCatalog.slug?.toLowerCase() === decodedSlug.toLowerCase() || 
      currentCatalog.id === decodedSlug
    )) {
      return currentCatalog;
    }
    const fromStore = catalogs.find(c => 
      c.slug === decodedSlug || 
      c.slug?.toLowerCase() === decodedSlug.toLowerCase() || 
      c.id === decodedSlug
    );
    if (fromStore) return fromStore;
    return getCachedCatalog(decodedSlug);
  });

  const [products, setProducts] = useState<Product[]>(() => {
    if (!slug) return [];
    const decodedSlug = decodeURIComponent(slug);
    return getCachedCatalogProducts(decodedSlug) || (catalog?.id ? getCachedCatalogProducts(catalog.id) : null) || [];
  });

  const [productTypes, setProductTypes] = useState<ProductType[]>(() => {
    return getCachedProductTypes() || [];
  });

  const [cart, setCart] = useState<CartItem[]>([]);
  const cartLoadedForCatalogRef = useRef<string | null>(null);

  // Cargar bolsa guardada para este catálogo específico
  useEffect(() => {
    if (!catalog?.id) return;

    if (cartLoadedForCatalogRef.current !== catalog.id) {
      try {
        const saved = localStorage.getItem(`app_cart_${catalog.id}`);
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed)) {
            setCart(parsed);
          } else {
            setCart([]);
          }
        } else {
          setCart([]);
        }
      } catch (e) {
        console.error('Error al cargar la bolsa guardada:', e);
        setCart([]);
      }
      cartLoadedForCatalogRef.current = catalog.id;
    }
  }, [catalog?.id]);

  // Persistir bolsa en localStorage cada vez que cambie para este catálogo
  useEffect(() => {
    if (!catalog?.id) return;
    if (cartLoadedForCatalogRef.current !== catalog.id) return;

    try {
      if (cart.length > 0) {
        localStorage.setItem(`app_cart_${catalog.id}`, JSON.stringify(cart));
      } else {
        localStorage.removeItem(`app_cart_${catalog.id}`);
      }
    } catch (e) {
      console.error('Error al guardar la bolsa en localStorage:', e);
    }
  }, [cart, catalog?.id]);

  // Sincronizar referencias de productos en la bolsa con los datos frescos del catálogo
  useEffect(() => {
    if (products.length > 0 && cart.length > 0) {
      setCart(prev => {
        let changed = false;
        const next = prev.map(item => {
          const fresh = products.find(p => p.id === item.product.id);
          if (fresh && (
            fresh.name !== item.product.name ||
            fresh.custom_wholesale_price_mn !== item.product.custom_wholesale_price_mn ||
            fresh.ref_price !== item.product.ref_price ||
            fresh.cup_price !== item.product.cup_price ||
            fresh.sale_price !== item.product.sale_price ||
            fresh.sale_wholesale_price_ref !== item.product.sale_wholesale_price_ref ||
            fresh.classification !== item.product.classification ||
            fresh.min_wholesale_qty !== item.product.min_wholesale_qty ||
            fresh.photos?.[0] !== item.product.photos?.[0]
          )) {
            changed = true;
            return { ...item, product: fresh };
          }
          return item;
        });
        return changed ? next : prev;
      });
    }
    if (products.length > 0) {
      setSelectedProduct(prev => {
        if (!prev) return prev;
        const fresh = products.find(p => p.id === prev.id);
        return fresh || prev;
      });
    }
  }, [products]);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [showCart, setShowCart] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [showQRScanner, setShowQRScanner] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [filterType, setFilterType] = useState<string>('all');
  const [filterClassification, setFilterClassification] = useState<string>('all');
  const [minPrice, setMinPrice] = useState<number>(0);
  const [maxPrice, setMaxPrice] = useState<number>(0);
  const [minRetailPrice, setMinRetailPrice] = useState<number>(0);
  const [maxRetailPrice, setMaxRetailPrice] = useState<number>(0);
  const [sortBy, setSortBy] = useState<'classification' | 'type' | 'alphabetical'>('classification');
  const [isGeneratingCatalogPdf, setIsGeneratingCatalogPdf] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const [highlightedProductId, setHighlightedProductId] = useState<string | null>(null);
  const scrolledToProductKeyRef = useRef<string | null>(null);
  const openedProductKeyRef = useRef<string | null>(null);
  const productsRef = useRef<Product[]>(products);
  const catalogRef = useRef<Catalog | null>(catalog);
  const productTypesRef = useRef<ProductType[]>(productTypes);
  const twoPhaseMoveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const syncInFlightRef = useRef<Promise<{ catalog: Catalog | null; products: Product[]; productTypes: ProductType[] }> | null>(null);
  const pdfLongPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pdfLongPressTriggeredRef = useRef(false);
  const isGeneratingPdfRef = useRef(false);
  const { user } = useAuthStore();
  const navigate = useNavigate();

  useEffect(() => {
    return () => {
      if (pdfLongPressTimerRef.current) {
        clearTimeout(pdfLongPressTimerRef.current);
        pdfLongPressTimerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    productsRef.current = products;
  }, [products]);

  useEffect(() => {
    catalogRef.current = catalog;
  }, [catalog]);

  useEffect(() => {
    productTypesRef.current = productTypes;
  }, [productTypes]);

  // Si ya tenemos productos en caché local, iniciar con loading = false (render instantáneo en 0 ms)
  const [loading, setLoading] = useState<boolean>(() => {
    if (!slug) return true;
    const decodedSlug = decodeURIComponent(slug);
    const cachedProds = getCachedCatalogProducts(decodedSlug) || (catalog?.id ? getCachedCatalogProducts(catalog.id) : null);
    return !cachedProds || cachedProds.length === 0;
  });
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const isWholesaleActive = catalog?.settings?.sale_type_wholesale !== false;
  const isRetailActive = catalog?.settings?.sale_type_retail !== false;

  // Al entrar a cualquier catálogo o cambiar de slug, iniciar arriba solo si no venimos buscando un producto específico
  useEffect(() => {
    scrolledToProductKeyRef.current = null;
    openedProductKeyRef.current = null;
    const hasTargetProduct = Boolean(searchParams.get('highlight') || searchParams.get('product'));
    if (hasTargetProduct) return;
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
    document.documentElement.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
    if (document.body) {
      document.body.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
    }
  }, [slug]);

  const applyFreshProductsInBackground = useCallback((
    catalogId: string,
    decodedSlug: string,
    freshProds: Product[],
    newSignature: string | null | undefined
  ) => {
    if (twoPhaseMoveTimerRef.current) {
      clearTimeout(twoPhaseMoveTimerRef.current);
      twoPhaseMoveTimerRef.current = null;
    }

    const currentProds = productsRef.current;
    if (currentProds.length > 0) {
      const freshById = new Map<string, Product>(freshProds.map(p => [p.id, p]));
      let hasPriceDiff = false;
      let hasStructureOrCategoryDiff = currentProds.length !== freshProds.length;

      const pricePatchedProds = currentProds.map(existing => {
        const fresh = freshById.get(existing.id);
        if (!fresh) {
          hasStructureOrCategoryDiff = true;
          return existing;
        }
        const rowHasPriceDiff =
          fresh.ref_price !== existing.ref_price ||
          fresh.price_ref !== existing.price_ref ||
          fresh.cup_price !== existing.cup_price ||
          fresh.sale_price !== existing.sale_price ||
          fresh.sale_wholesale_price_ref !== existing.sale_wholesale_price_ref ||
          fresh.custom_wholesale_price_mn !== existing.custom_wholesale_price_mn ||
          fresh.min_wholesale_qty !== existing.min_wholesale_qty ||
          fresh.units_per_box !== existing.units_per_box;
        if (rowHasPriceDiff) {
          hasPriceDiff = true;
        }
        if (
          fresh.classification !== existing.classification ||
          fresh.type_id !== existing.type_id ||
          fresh.is_active !== existing.is_active ||
          fresh.name !== existing.name ||
          fresh.code !== existing.code ||
          fresh.description !== existing.description ||
          JSON.stringify(fresh.photos || []) !== JSON.stringify(existing.photos || [])
        ) {
          hasStructureOrCategoryDiff = true;
        }
        return rowHasPriceDiff
          ? {
              ...existing,
              ref_price: fresh.ref_price,
              price_ref: fresh.price_ref,
              cup_price: fresh.cup_price,
              sale_price: fresh.sale_price,
              sale_wholesale_price_ref: fresh.sale_wholesale_price_ref,
              custom_wholesale_price_mn: fresh.custom_wholesale_price_mn,
              min_wholesale_qty: fresh.min_wholesale_qty,
              units_per_box: fresh.units_per_box
            }
          : existing;
      });

      if (!hasStructureOrCategoryDiff) {
        for (const f of freshProds) {
          if (!currentProds.some(c => c.id === f.id)) {
            hasStructureOrCategoryDiff = true;
            break;
          }
        }
      }

      if (hasPriceDiff && hasStructureOrCategoryDiff) {
        // Fase 1: Actualizar precios en pantalla al instante sin mover tarjetas aún
        setProducts(pricePatchedProds);
        // Fase 2: Mover de categoría/oferta y agregar/quitar productos nuevos en segundo plano
        twoPhaseMoveTimerRef.current = setTimeout(() => {
          setProducts(freshProds);
          twoPhaseMoveTimerRef.current = null;
        }, 70);
      } else if (hasPriceDiff || hasStructureOrCategoryDiff) {
        setProducts(freshProds);
      }
    } else {
      setProducts(freshProds);
    }

    saveCachedCatalogProducts(catalogId, decodedSlug, freshProds);
    if (newSignature) {
      saveCachedCatalogSyncSignature(catalogId, decodedSlug, newSignature);
    }
  }, []);

  const syncCatalogChanges = useCallback(async (options?: {
    forceFresh?: boolean;
    fetchTypes?: boolean;
    allowErrorUI?: boolean;
    hasInitialCache?: boolean;
  }): Promise<{ catalog: Catalog | null; products: Product[]; productTypes: ProductType[] }> => {
    const decodedSlug = slug ? decodeURIComponent(slug) : '';
    if (!decodedSlug) {
      return { catalog: catalogRef.current, products: productsRef.current, productTypes: productTypesRef.current };
    }

    if (syncInFlightRef.current && !options?.forceFresh) {
      return syncInFlightRef.current;
    }

    const runSync = async () => {
      const forceFresh = options?.forceFresh ?? true;
      const snapshot = await dbService.getCatalogSyncSnapshot(decodedSlug, forceFresh);
      let foundCatalog = snapshot?.catalog || null;

      if (!foundCatalog) {
        const allCatalogs = await dbService.getCatalogs(forceFresh);
        if (Array.isArray(allCatalogs)) {
          foundCatalog = allCatalogs.find((c: any) =>
            c.slug === decodedSlug ||
            c.slug?.toLowerCase() === decodedSlug.toLowerCase() ||
            c.id === decodedSlug
          ) || null;
        }
      }

      if (!foundCatalog) {
        if (options?.allowErrorUI && !options?.hasInitialCache && productsRef.current.length === 0) {
          setErrorMsg('El catálogo solicitado no existe o fue desactivado.');
        }
        return { catalog: null, products: productsRef.current, productTypes: productTypesRef.current };
      }

      if (foundCatalog.is_deleted || foundCatalog.settings?.is_deleted) {
        setErrorMsg('Este catálogo ha sido desactivado y se encuentra en proceso de eliminación.');
        setCatalog(null);
        setLoading(false);
        return { catalog: null, products: [], productTypes: productTypesRef.current };
      }

      // Fase 1 inmediata: actualizar catálogo y tasa de cambio en tiempo real
      const prevCatStr = catalogRef.current ? JSON.stringify(catalogRef.current) : '';
      const nextCatStr = JSON.stringify(foundCatalog);
      if (prevCatStr !== nextCatStr) {
        setCatalog(foundCatalog);
        setCurrentCatalog(foundCatalog);
        saveCachedCatalog(decodedSlug, foundCatalog);
      }

      const cachedSig = getCachedCatalogSyncSignature(foundCatalog.id) || getCachedCatalogSyncSignature(decodedSlug);
      const hasProductsLoaded = productsRef.current.length > 0;
      const productsChanged =
        !hasProductsLoaded ||
        !snapshot?.signature ||
        !cachedSig ||
        snapshot.signature !== cachedSig;

      let resolvedTypes = productTypesRef.current;
      let resolvedProducts = productsRef.current;

      if (productsChanged) {
        const [freshProds, fetchedTypes] = await Promise.all([
          dbService.getProducts(foundCatalog.id, { fresh: forceFresh }),
          (options?.fetchTypes || resolvedTypes.length === 0)
            ? dbService.getProductTypes().catch(() => [])
            : Promise.resolve([])
        ]);

        if (Array.isArray(fetchedTypes) && fetchedTypes.length > 0) {
          resolvedTypes = fetchedTypes;
          setProductTypes(fetchedTypes);
          saveCachedProductTypes(fetchedTypes);
        }

        if (Array.isArray(freshProds)) {
          resolvedProducts = freshProds;
          applyFreshProductsInBackground(foundCatalog.id, decodedSlug, freshProds, snapshot?.signature);
        }
      } else if ((options?.fetchTypes || resolvedTypes.length === 0) && productTypesRef.current.length === 0) {
        const fetchedTypes = await dbService.getProductTypes().catch(() => []);
        if (Array.isArray(fetchedTypes) && fetchedTypes.length > 0) {
          resolvedTypes = fetchedTypes;
          setProductTypes(fetchedTypes);
          saveCachedProductTypes(fetchedTypes);
        }
      }

      return { catalog: foundCatalog, products: resolvedProducts, productTypes: resolvedTypes };
    };

    const promise = runSync().finally(() => {
      if (syncInFlightRef.current === promise) {
        syncInFlightRef.current = null;
      }
    });
    syncInFlightRef.current = promise;
    return promise;
  }, [slug, setCurrentCatalog, applyFreshProductsInBackground]);

  // Sincronización instantánea desde caché + verificación ligera en segundo plano
  useEffect(() => {
    let isMounted = true;
    const decodedSlug = slug ? decodeURIComponent(slug) : '';
    if (!decodedSlug) return;

    const cachedCat = getCachedCatalog(decodedSlug);
    const cachedProds = getCachedCatalogProducts(decodedSlug) || (cachedCat?.id ? getCachedCatalogProducts(cachedCat.id) : null);
    const hasInitialCache = Boolean(cachedProds && cachedProds.length > 0);

    if (hasInitialCache && cachedProds) {
      setProducts(cachedProds);
      setLoading(false);
    } else {
      setLoading(true);
    }

    if (cachedCat) {
      setCatalog(cachedCat);
      setCurrentCatalog(cachedCat);
    }

    setErrorMsg(null);
    cartLoadedForCatalogRef.current = null;

    syncCatalogChanges({
      forceFresh: true,
      fetchTypes: true,
      allowErrorUI: true,
      hasInitialCache
    })
      .catch((err: any) => {
        console.error('Error al sincronizar catálogo con la base de datos:', err);
        if (isMounted && !hasInitialCache && productsRef.current.length === 0) {
          setErrorMsg(err?.message || 'Error al conectar con la base de datos.');
        }
      })
      .finally(() => {
        if (isMounted) {
          setLoading(false);
        }
      });

    return () => {
      isMounted = false;
      if (twoPhaseMoveTimerRef.current) {
        clearTimeout(twoPhaseMoveTimerRef.current);
        twoPhaseMoveTimerRef.current = null;
      }
    };
  }, [slug, setCurrentCatalog, syncCatalogChanges]);

  useEffect(() => {
    if (!highlightedProductId) return;
    const timer = setTimeout(() => {
      setHighlightedProductId(null);
    }, 4500);
    return () => clearTimeout(timer);
  }, [highlightedProductId]);

  useEffect(() => {
    const productId = searchParams.get('product');
    const highlightId = searchParams.get('highlight');
    const targetId = highlightId || productId;

    if (productId && products.length > 0) {
      const openKey = `${slug || ''}:${productId}`;
      if (openedProductKeyRef.current !== openKey) {
        const p = products.find(item => item.id === productId);
        if (p) {
          openedProductKeyRef.current = openKey;
          setSelectedProduct(p);
        }
      }
    }

    if (!targetId || loading || !catalog || products.length === 0) return;

    const scrollKey = `${slug || ''}:${targetId}`;
    if (scrolledToProductKeyRef.current === scrollKey) return;

    const targetProduct = products.find(item => item.id === targetId);
    if (!targetProduct) return;

    // Asegurar que filtros activos no oculten el producto buscado
    if (highlightId && (searchTerm || filterType !== 'all' || filterClassification !== 'all' || minPrice > 0 || maxPrice > 0 || minRetailPrice > 0 || maxRetailPrice > 0)) {
      setSearchTerm('');
      setIsSearchOpen(false);
      setFilterType('all');
      setFilterClassification('all');
      setMinPrice(0);
      setMaxPrice(0);
      setMinRetailPrice(0);
      setMaxRetailPrice(0);
      return;
    }

    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    const rafId = requestAnimationFrame(() => {
      const el = document.getElementById(`product-card-${targetId}`);
      if (el) {
        scrolledToProductKeyRef.current = scrollKey;
        setHighlightedProductId(targetId);
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        retryTimer = setTimeout(() => {
          const refreshedEl = document.getElementById(`product-card-${targetId}`);
          if (refreshedEl) {
            refreshedEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }
        }, 220);
      }
    });

    return () => {
      cancelAnimationFrame(rafId);
      if (retryTimer) clearTimeout(retryTimer);
    };
  }, [searchParams, products, loading, catalog, slug, searchTerm, filterType, filterClassification, minPrice, maxPrice, minRetailPrice, maxRetailPrice]);

  // Verificación ligera en segundo plano al enfocar la pestaña o periódicamente (solo descarga si hubo cambios)
  useEffect(() => {
    const handleRevalidateOnFocus = () => {
      if (document.visibilityState === 'visible' && slug) {
        void syncCatalogChanges({ forceFresh: true }).catch(() => {});
      }
    };

    window.addEventListener('focus', handleRevalidateOnFocus);
    document.addEventListener('visibilitychange', handleRevalidateOnFocus);

    // Chequeo mínimo cada 15 segundos mientras la pestaña esté visible
    const liveSyncInterval = setInterval(() => {
      if (document.visibilityState === 'visible' && slug) {
        void syncCatalogChanges({ forceFresh: true }).catch(() => {});
      }
    }, 15000);

    return () => {
      window.removeEventListener('focus', handleRevalidateOnFocus);
      document.removeEventListener('visibilitychange', handleRevalidateOnFocus);
      clearInterval(liveSyncInterval);
    };
  }, [slug, syncCatalogChanges]);

  if (loading) {
    return (
      <div 
        className="min-h-screen flex flex-col justify-between" 
        style={{ 
          backgroundColor: catalog?.settings?.bg_color || '#f9fafb', 
          color: catalog?.settings?.text_color || '#111827' 
        }}
      >
        <Navbar 
          catalog={catalog} 
          cartCount={cart.length}
          onCartClick={() => setShowCart(true)}
          onHistoryClick={() => setShowHistory(true)}
        />
        
        <div className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-8">
          {/* Skeleton Barra de Búsqueda y Filtros */}
          <div className="flex flex-col gap-4 mb-8">
            <div className="flex items-center gap-2 w-full">
              <div className="flex-1 h-12 rounded-2xl bg-white/60 backdrop-blur border border-white/40 flex items-center px-4 gap-3 text-gray-400 shadow-xs">
                <Search className="w-5 h-5 text-gray-300" />
                <span className="text-sm font-semibold text-gray-400">Buscar Producto... 🔍</span>
              </div>
              <div className="w-12 h-12 rounded-2xl bg-orange-600/70 shrink-0 flex items-center justify-center text-white shadow-sm">
                <QrCode className="w-5 h-5 opacity-90" />
              </div>
              <div className="w-12 h-12 rounded-2xl bg-white/60 backdrop-blur border border-white/40 shrink-0 flex items-center justify-center text-gray-400 shadow-xs">
                <Filter className="w-5 h-5 opacity-80" />
              </div>
            </div>
          </div>

          {/* Banner Animado "Cargando catálogo..." que demuestra actividad viva */}
          <div className="mb-8 p-4 sm:p-5 rounded-2xl bg-white/85 backdrop-blur-md border border-white/70 shadow-sm flex items-center justify-between gap-4 transition-all">
            <div className="flex items-center gap-3.5">
              <div className="relative flex items-center justify-center w-10 h-10 shrink-0">
                <div className="w-10 h-10 border-3 border-orange-500/20 border-t-orange-600 rounded-full animate-spin"></div>
                <Sparkles className="w-4 h-4 text-orange-600 absolute animate-pulse" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h4 className="font-bold text-sm sm:text-base text-gray-900">
                    Cargando catálogo...
                  </h4>
                  <span className="flex h-2 w-2 relative">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-orange-400 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-orange-500"></span>
                  </span>
                </div>
                <p className="text-xs text-gray-500 mt-0.5">
                  {catalog?.name 
                    ? `Preparando los productos de ${catalog.name}...` 
                    : 'Preparando catálogo y productos disponibles...'}
                </p>
              </div>
            </div>
            <div className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-orange-50 border border-orange-100 text-[11px] font-bold text-orange-600">
              <span className="inline-block w-1.5 h-1.5 rounded-full bg-orange-500 animate-pulse"></span>
              Sincronizando
            </div>
          </div>

          {/* Skeleton Grid de Productos */}
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4 sm:gap-6">
            {Array.from({ length: 12 }).map((_, i) => (
              <div 
                key={i} 
                className="rounded-lg overflow-hidden shadow-xs bg-white/90 border border-gray-100 flex flex-col h-full animate-pulse"
                style={{ backgroundColor: catalog?.settings?.window_color || '#ffffff' }}
              >
                <div className="relative h-40 sm:h-48 md:h-56 lg:h-64 w-full bg-gradient-to-br from-gray-100 to-gray-200">
                  <div className="absolute top-2 right-2 w-10 h-3.5 bg-gray-300/60 rounded-full"></div>
                </div>
                <div className="p-3 sm:p-4 flex-1 flex flex-col justify-between gap-3">
                  <div className="space-y-2">
                    <div className="h-4 bg-gray-200 rounded w-4/5"></div>
                    <div className="h-3 bg-gray-100 rounded w-1/2"></div>
                  </div>
                  <div className="pt-2 border-t border-gray-100/80 flex items-center justify-between gap-2">
                    <div className="h-5 bg-gray-200 rounded w-14"></div>
                    <div className="h-7 w-7 bg-orange-100/80 rounded-lg"></div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <Footer 
          settings={catalog?.settings?.footer} 
          name={catalog?.name || (slug ? decodeURIComponent(slug) : 'Catálogo')} 
          bgColor={catalog?.settings?.bottom_bar_color}
          textColor={catalog?.settings?.bottom_bar_text_color}
          font={catalog?.settings?.bottom_bar_font}
          logo={catalog?.settings?.logo}
        />
      </div>
    );
  }

  if (errorMsg || !catalog) {
    return (
      <div 
        className="min-h-screen flex flex-col justify-between"
        style={{ backgroundColor: catalog?.settings?.bg_color || '#f9fafb' }}
      >
        <Navbar 
          catalog={catalog} 
          cartCount={0}
        />
        <div className="flex-1 flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white rounded-3xl shadow-sm border border-gray-100 p-8 text-center space-y-4">
            <div className="w-12 h-12 bg-amber-100 text-amber-600 rounded-full flex items-center justify-center mx-auto text-xl font-bold">
              !
            </div>
            <h2 className="text-xl font-bold text-gray-900">Catálogo no disponible</h2>
            <p className="text-sm text-gray-600">
              {errorMsg || 'No pudimos encontrar el catálogo especificado.'}
            </p>
            <button
              onClick={() => navigate('/')}
              className="w-full bg-orange-600 text-white font-medium py-2.5 px-4 rounded-xl hover:bg-orange-700 transition"
            >
              Volver al Inicio
            </button>
          </div>
        </div>
        <Footer 
          settings={catalog?.settings?.footer}
          name={catalog?.name || (slug ? decodeURIComponent(slug) : 'Catálogo')}
          bgColor={catalog?.settings?.bottom_bar_color}
          textColor={catalog?.settings?.bottom_bar_text_color}
          font={catalog?.settings?.bottom_bar_font}
          logo={catalog?.settings?.logo}
        />
      </div>
    );
  }

  const publishedProductsCount = products.filter(p => p.is_active !== false).length;
  const isCatalogVisible = isCatalogVisibleToUser(
    { ...catalog, published_products_count: publishedProductsCount },
    user
  );

  if (!loading && catalog && !isCatalogVisible) {
    return (
      <div 
        className="min-h-screen flex flex-col justify-between"
        style={{ backgroundColor: catalog?.settings?.bg_color || '#f9fafb' }}
      >
        <Navbar 
          catalog={catalog} 
          cartCount={0}
        />
        <div className="flex-1 flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white rounded-3xl shadow-sm border border-gray-100 p-8 text-center space-y-4">
            <div className="w-12 h-12 bg-amber-100 text-amber-600 rounded-full flex items-center justify-center mx-auto text-xl font-bold">
              <EyeOff className="w-6 h-6" />
            </div>
            <h2 className="text-xl font-bold text-gray-900">Catálogo no disponible</h2>
            <p className="text-sm text-gray-600 leading-relaxed">
              Este catálogo aún no tiene productos publicados y no se encuentra visible para usuarios externos o no registrados.
            </p>
            <button
              onClick={() => navigate('/')}
              className="w-full bg-orange-600 text-white font-medium py-2.5 px-4 rounded-xl hover:bg-orange-700 transition"
            >
              Volver al Inicio
            </button>
          </div>
        </div>
        <Footer 
          settings={catalog?.settings?.footer}
          name={catalog.name}
          bgColor={catalog?.settings?.bottom_bar_color}
          textColor={catalog?.settings?.bottom_bar_text_color}
          font={catalog?.settings?.bottom_bar_font}
          logo={catalog?.settings?.logo}
        />
      </div>
    );
  }

  const filterAndSortCatalogProducts = (
    sourceProducts: Product[],
    sourceCatalog: Catalog,
    sourceTypes: ProductType[],
    opts: {
      searchTerm: string;
      filterType: string;
      filterClassification: string;
      minPrice: number;
      maxPrice: number;
      minRetailPrice: number;
      maxRetailPrice: number;
      sortBy: 'classification' | 'type' | 'alphabetical';
    }
  ) => {
    return sourceProducts.filter(p => {
      if (!p.is_active) return false;

      if (p.classification === 'out' && p.out_of_stock_at) {
        const outDate = new Date(p.out_of_stock_at);
        const now = new Date();
        const diffDays = Math.ceil((now.getTime() - outDate.getTime()) / (1000 * 60 * 60 * 24));
        if (diffDays > 15) return false;
      }

      const trimmedSearch = (opts.searchTerm || '').trim().toLowerCase();
      if (trimmedSearch) {
        const matchesName = (p.name || '').toLowerCase().includes(trimmedSearch);
        const matchesDesc = stripProductMetaTags(p.description || '').toLowerCase().includes(trimmedSearch);
        const matchesCode = p.code ? String(p.code).toLowerCase().includes(trimmedSearch) : false;
        const extraCodesList = parseProductExtraCodes(p.extra_codes, p.description);
        const matchesExtraCode = extraCodesList.some(ec => (ec.code || '').toLowerCase().includes(trimmedSearch));
        if (!matchesName && !matchesDesc && !matchesCode && !matchesExtraCode) {
          return false;
        }
      }

      if (opts.filterType !== 'all' && p.type_id !== opts.filterType) {
        return false;
      }

      if (opts.filterClassification !== 'all' && p.classification !== opts.filterClassification) {
        return false;
      }

      const effectiveRate = (Number(sourceCatalog?.exchange_rate) || 1) + (Number(sourceCatalog?.settings?.exchange_rate_margin) || 0);
      const isExact = sourceCatalog?.settings?.exact_prices === true;
      const wholesalePrice = p.custom_wholesale_price_mn || roundPrice(p.ref_price * effectiveRate, isExact);
      const saleWholesalePrice = p.classification === 'sale' && p.sale_wholesale_price_ref
        ? roundPrice(p.sale_wholesale_price_ref * effectiveRate, isExact)
        : null;
      const currentWholesalePrice = saleWholesalePrice || wholesalePrice;

      if (opts.minPrice > 0 && currentWholesalePrice < opts.minPrice) {
        return false;
      }
      if (opts.maxPrice > 0 && currentWholesalePrice > opts.maxPrice) {
        return false;
      }

      const currentRetailPrice = p.classification === 'sale' && p.sale_price ? p.sale_price : p.cup_price;
      if (opts.minRetailPrice > 0 && currentRetailPrice < opts.minRetailPrice) {
        return false;
      }
      if (opts.maxRetailPrice > 0 && currentRetailPrice > opts.maxRetailPrice) {
        return false;
      }

      return true;
    }).sort((a, b) => {
      if (opts.sortBy === 'alphabetical') {
        return a.name.localeCompare(b.name);
      }

      const priority = { sale: 0, new: 1, stock: 2, out: 3 };
      const pA = priority[a.classification as keyof typeof priority] ?? 2;
      const pB = priority[b.classification as keyof typeof priority] ?? 2;
      if (pA !== pB) return pA - pB;

      const typeA = sourceTypes.find(t => t.id === a.type_id)?.name || '';
      const typeB = sourceTypes.find(t => t.id === b.type_id)?.name || '';
      if (typeA !== typeB) return typeA.localeCompare(typeB);

      return a.name.localeCompare(b.name);
    });
  };

  const filteredProducts = filterAndSortCatalogProducts(products, catalog, productTypes, {
    searchTerm,
    filterType,
    filterClassification,
    minPrice,
    maxPrice,
    minRetailPrice,
    maxRetailPrice,
    sortBy
  });

  // Todos los productos se muestran de inmediato; la carga optimizada por buffer y prioridad aplica a las imágenes
  const finalProducts = filteredProducts;

  const productsByClassification = {
    sale: [] as Product[],
    new: [] as Product[],
    stock: [] as Product[],
    out: [] as Product[]
  };

  finalProducts.forEach(p => {
    const cls = (p.classification || 'stock') as keyof typeof productsByClassification;
    if (productsByClassification[cls]) {
      productsByClassification[cls].push(p);
    } else {
      productsByClassification.stock.push(p);
    }
  });

  const classificationLabels = {
    sale: 'Oferta 🔥',
    new: 'Nuevos ✨',
    stock: 'Productos 📦',
    out: 'Agotados ⏳'
  };

  const addToCart = (product: Product, quantity?: number, payCurrency: 'MN' | 'REF' = 'MN') => {
    const isWholesaleActive = catalog.settings?.sale_type_wholesale !== false;
    const isRetailOnly = !isWholesaleActive && catalog.settings?.sale_type_retail !== false;
    const minQty = isRetailOnly ? 1 : (product.min_wholesale_qty || 1);
    const canBypass = isRetailOnly || ['admin', 'editor', 'superadmin', 'super_admin', 'administrador_de_catalogo'].includes(user?.role || '');
    const qtyToAdd = canBypass
      ? (typeof quantity === 'number' && quantity > 0 ? quantity : minQty)
      : (typeof quantity === 'number' && quantity >= minQty ? quantity : minQty);
    setCart(prev => {
      const existingIndex = prev.findIndex(item => item.product.id === product.id && (item.pay_currency || 'MN') === payCurrency);
      if (existingIndex !== -1) {
        const currentQty = typeof prev[existingIndex].qty === 'number' ? (prev[existingIndex].qty as number) : 0;
        return prev.map((item, idx) => idx === existingIndex ? { ...item, qty: currentQty + qtyToAdd } : item);
      }
      return [...prev, { product, qty: qtyToAdd, pay_currency: payCurrency }];
    });
    const toastCurrency = payCurrency === 'REF' && catalog.settings?.show_ref_as_usd ? 'USD' : (payCurrency === 'MN' ? 'CUP' : payCurrency);
    toast.success(`Añadido a la Bolsa (${toastCurrency})`);
  };

  const sendOrder = async (targetUserId?: string, targetUserName?: string) => {
    const targetId = targetUserId || user?.id;
    if (!targetId) return toast.error('Debes iniciar sesión para pedir');
    const baseRate = Number(catalog.exchange_rate) || 0;
    const marginRate = Number(catalog.settings?.exchange_rate_margin) || 0;
    const effectiveRate = baseRate + marginRate;

    try {
      const { newIndex, generatedOrderNumber } = await getNextConsecutiveOrderInfo(catalog.id);

      let targetClientUser: any = user?.id === targetId ? user : null;
      if (!targetClientUser) {
        try {
          const allCatalogUsers = await dbService.getUsers(catalog.id);
          targetClientUser = allCatalogUsers.find((u: any) => u.id === targetId) || null;
        } catch {
          targetClientUser = null;
        }
      }

      const orderPayload = {
        catalog_id: catalog.id,
        user_id: targetId,
        client_info: targetClientUser ? {
          full_name: targetClientUser.full_name || '',
          username: targetClientUser.username || '',
          company_name: targetClientUser.company_name || '',
          ci_number: targetClientUser.ci_number || '',
          nit: targetClientUser.nit || '',
          phone: targetClientUser.phone || '',
          email: targetClientUser.email || '',
          address_detail: targetClientUser.address_detail || targetClientUser.address || '',
          gestor: targetClientUser.gestor || ''
        } : undefined,
        status: 'pending',
        order_number: generatedOrderNumber,
        order_index: newIndex,
        deal_type: 'Factura de Mercancía',
        exchange_rate: baseRate || catalog.exchange_rate || 1,
        items: cart.map(item => {
          const isWholesaleActive = catalog.settings?.sale_type_wholesale !== false;
          const isRetailOnly = !isWholesaleActive && catalog.settings?.sale_type_retail !== false;

          let itemRefPrice: number;
          let priceMn: number;

          if (isRetailOnly) {
            priceMn = item.product.classification === 'sale' && item.product.sale_price 
              ? item.product.sale_price 
              : (item.product.cup_price || 0);
            itemRefPrice = (item.product.classification === 'sale' && item.product.sale_wholesale_price_ref)
              ? item.product.sale_wholesale_price_ref
              : (item.product.ref_price || (effectiveRate > 0 ? priceMn / effectiveRate : 0));
          } else {
            itemRefPrice = item.product.classification === 'sale' && item.product.sale_wholesale_price_ref 
              ? item.product.sale_wholesale_price_ref 
              : (item.product.ref_price || 0);
            priceMn = item.product.custom_wholesale_price_mn || roundPrice(itemRefPrice * effectiveRate);
          }

          const payCurrency = item.pay_currency || 'MN';
          const price = payCurrency === 'REF' ? itemRefPrice : priceMn;

          return {
            product_id: item.product.id,
            product_code: item.product.code || '',
            name: item.product.name,
            quantity: Number(item.qty) || 1,
            price: Number(price || 0),
            ref_price: itemRefPrice,
            custom_wholesale_price_mn: isRetailOnly ? null : item.product.custom_wholesale_price_mn,
            pay_currency: payCurrency
          };
        })
      };

      await dbService.createOrder(orderPayload);
      setCart([]);
      setShowCart(false);
      if (targetUserName) {
        toast.success(`Encargo enviado con éxito para ${targetUserName}`);
      } else {
        toast.success('Pedido enviado con éxito');
      }
    } catch (error: any) {
      console.error('Error al enviar el pedido:', error);
      toast.error(error?.message || 'Error al enviar el pedido');
    }
  };

  const handleDownloadCatalogPdf = (
    layout: 'grid' | 'list' = 'grid',
    options?: { silent?: boolean }
  ) => {
    const isSilent = options?.silent === true;
    if (!catalog || isGeneratingPdfRef.current) return;
    if (finalProducts.length === 0) {
      if (!isSilent) {
        toast.info('No hay productos para exportar con los filtros actuales');
      }
      return;
    }

    const filterSnapshot = {
      searchTerm,
      filterType,
      filterClassification,
      minPrice,
      maxPrice,
      minRetailPrice,
      maxRetailPrice,
      sortBy
    };
    const hasActiveFilters =
      filterSnapshot.filterType !== 'all' ||
      filterSnapshot.filterClassification !== 'all' ||
      filterSnapshot.minPrice > 0 ||
      filterSnapshot.maxPrice > 0 ||
      filterSnapshot.minRetailPrice > 0 ||
      filterSnapshot.maxRetailPrice > 0;

    const fallbackCatalog = catalog;
    const fallbackProducts = [...finalProducts];
    const fallbackTypes = [...productTypes];

    isGeneratingPdfRef.current = true;
    if (!isSilent) {
      setIsGeneratingCatalogPdf(true);
      toast.info('Descargando PDF del catálogo', { duration: 2500 });
    }

    void (async () => {
      try {
        let latestCatalog = fallbackCatalog;
        let latestProducts = fallbackProducts;
        let latestTypes = fallbackTypes;

        try {
          const synced = await syncCatalogChanges({ forceFresh: true, fetchTypes: true });
          if (synced.catalog) {
            latestCatalog = synced.catalog;
            latestTypes = synced.productTypes.length > 0 ? synced.productTypes : fallbackTypes;
            latestProducts = filterAndSortCatalogProducts(
              synced.products,
              synced.catalog,
              latestTypes,
              filterSnapshot
            );
          }
        } catch (syncError) {
          console.warn('No se pudo verificar cambios antes del PDF, usando datos actuales:', syncError);
        }

        const exportableProducts = latestProducts.filter(p => p.classification !== 'out');
        if (exportableProducts.length === 0) {
          if (!isSilent) {
            toast.info('No hay productos disponibles (no agotados) para exportar en el PDF');
          }
          return;
        }

        await generateCatalogPdf({
          catalog: latestCatalog,
          products: exportableProducts,
          productTypes: latestTypes,
          sortBy: filterSnapshot.sortBy,
          hasActiveFilters,
          searchTerm: filterSnapshot.searchTerm,
          layout
        });
      } catch (error) {
        console.error('Error al generar PDF del catálogo:', error);
        if (!isSilent) {
          toast.error('Ocurrió un error al generar el PDF del catálogo');
        }
      } finally {
        isGeneratingPdfRef.current = false;
        if (!isSilent) {
          setIsGeneratingCatalogPdf(false);
        }
      }
    })();
  };

  const clearPdfLongPress = () => {
    if (pdfLongPressTimerRef.current) {
      clearTimeout(pdfLongPressTimerRef.current);
      pdfLongPressTimerRef.current = null;
    }
  };

  const handlePdfPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (!catalog || finalProducts.length === 0 || isGeneratingPdfRef.current) return;
    clearPdfLongPress();
    pdfLongPressTriggeredRef.current = false;
    pdfLongPressTimerRef.current = setTimeout(() => {
      pdfLongPressTimerRef.current = null;
      pdfLongPressTriggeredRef.current = true;
      handleDownloadCatalogPdf('list', { silent: true });
    }, 3000);
  };

  const handlePdfClick = () => {
    if (pdfLongPressTriggeredRef.current) {
      pdfLongPressTriggeredRef.current = false;
      return;
    }
    handleDownloadCatalogPdf('grid');
  };

  return (
    <div 
      className="min-h-screen" 
      style={{ backgroundColor: catalog?.settings?.bg_color || '#f9fafb', color: catalog?.settings?.text_color || '#111827' }}
    >
      <Navbar 
        catalog={catalog} 
        cartCount={cart.length}
        onCartClick={() => setShowCart(true)}
        onHistoryClick={() => setShowHistory(true)}
      />
      
      <div className="max-w-7xl mx-auto p-4 sm:p-8">
        {publishedProductsCount === 0 && (
          <div className="p-4 mb-6 bg-amber-50 border border-amber-200 rounded-2xl flex flex-col sm:flex-row items-center justify-between gap-3 text-amber-900 shadow-sm">
            <div className="flex items-center gap-3">
              <AlertCircle className="w-6 h-6 text-amber-600 shrink-0" />
              <div>
                <p className="font-bold text-sm">Catálogo en modo privado (0 productos publicados)</p>
                <p className="text-xs text-amber-700">Este catálogo solo es visible para ti y los miembros pertenecientes al mismo. Cuando publiques al menos 1 producto, pasará a ser visible para todos los usuarios registrados y no registrados.</p>
              </div>
            </div>
            {(user?.role === 'admin' || user?.role === 'editor' || user?.role === 'superadmin') && (
              <button
                onClick={() => navigate(`/${slug}/admin`)}
                className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold shrink-0 transition-colors shadow-sm"
              >
                Publicar Productos
              </button>
            )}
          </div>
        )}
        <div className="flex flex-col gap-4 mb-8">
          <div className="flex items-center gap-2 w-full">
            <div className="relative flex-1">
              {!isSearchOpen && !searchTerm ? (
                <div className="flex items-center gap-2">
                  <button 
                    type="button"
                    onClick={() => setIsSearchOpen(true)}
                    className="flex items-center justify-center gap-2 flex-1 px-6 py-3 rounded-2xl bg-white/50 backdrop-blur border border-white/30 hover:bg-white transition-all font-bold text-sm shadow-sm"
                  >
                    <span>Buscar Producto 🔍</span>
                  </button>
                  <button 
                    type="button"
                    onClick={() => setShowQRScanner(true)}
                    className="p-3 bg-orange-600 text-white rounded-2xl shadow-lg hover:bg-orange-700 transition-all shrink-0 flex items-center justify-center"
                    title="Escanear QR / Código de Barras"
                  >
                    <QrCode className="w-5 h-5" />
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-2 w-full">
                  <div className="relative flex-1">
                    <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                    <input 
                      autoFocus
                      type="text"
                      placeholder="Buscar por nombre o código... 🔍"
                      value={searchTerm}
                      onChange={e => setSearchTerm(e.target.value)}
                      onBlur={() => !searchTerm && setIsSearchOpen(false)}
                      className="w-full pl-12 pr-4 py-3 rounded-2xl bg-white/50 backdrop-blur border border-white/30 focus:bg-white transition-all outline-none shadow-sm font-bold text-sm"
                    />
                  </div>
                  <button 
                    className="p-3 bg-orange-600 text-white rounded-2xl shadow-lg hover:bg-orange-700 transition-all shrink-0"
                    title="Buscar"
                  >
                    <Search className="w-5 h-5" />
                  </button>
                  <button 
                    onClick={() => setShowQRScanner(true)}
                    className="p-3 bg-orange-600 text-white rounded-2xl shadow-lg hover:bg-orange-700 transition-all shrink-0 flex items-center justify-center"
                    title="Escanear QR / Código de Barras"
                  >
                    <QrCode className="w-5 h-5" />
                  </button>
                </div>
              )}
            </div>
            
            <div className="relative">
              <button 
                onClick={() => setShowFilters(!showFilters)}
                className={cn(
                  "p-3 rounded-2xl bg-white/50 backdrop-blur border border-white/30 hover:bg-white transition-all shadow-sm",
                  (filterType !== 'all' || filterClassification !== 'all' || minPrice > 0 || maxPrice > 0 || minRetailPrice > 0 || maxRetailPrice > 0) && "text-orange-600 border-orange-200 bg-orange-50"
                )}
                title="Filtros"
              >
                <Filter className="w-5 h-5" />
              </button>

              <AnimatePresence>
                {showFilters && (
                  <>
                    <div className="fixed inset-0 z-[60]" onClick={() => setShowFilters(false)} />
                    <motion.div 
                      initial={{ opacity: 0, y: 10, scale: 0.95 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 10, scale: 0.95 }}
                      className="absolute right-0 top-full mt-2 bg-white rounded-3xl shadow-2xl border border-gray-100 p-6 z-[70] space-y-4 w-72 sm:w-80"
                    >
                        <div>
                          <label className="block text-xs font-bold text-gray-400 uppercase mb-2">Clasificación</label>
                          <select 
                            value={filterType}
                            onChange={e => setFilterType(e.target.value)}
                            className="w-full px-4 py-2 rounded-xl bg-gray-50 border border-gray-100 outline-none text-sm text-gray-900"
                          >
                            <option value="all">Todas</option>
                            {productTypes.map(t => (
                              <option key={t.id} value={t.id}>{t.emoji} {t.name}</option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="block text-xs font-bold text-gray-400 uppercase mb-2">Estado</label>
                          <select 
                            value={filterClassification}
                            onChange={e => setFilterClassification(e.target.value)}
                            className="w-full px-4 py-2 rounded-xl bg-gray-50 border border-gray-100 outline-none text-sm text-gray-900"
                          >
                            <option value="all">Todos</option>
                            <option value="new">Nuevo</option>
                            <option value="sale">En Oferta</option>
                            <option value="stock">Normal</option>
                            <option value="out">Agotado</option>
                          </select>
                        </div>

                        {isWholesaleActive && (
                          <div>
                            <label className="block text-xs font-bold text-gray-400 uppercase mb-2">Precio Mayorista</label>
                            <div className="grid grid-cols-2 gap-2">
                              <input 
                                type="number"
                                placeholder="Mínimo"
                                value={minPrice || ''}
                                onChange={e => setMinPrice(parseFloat(e.target.value) || 0)}
                                className="w-full px-3 py-2 rounded-xl bg-gray-50 border border-gray-100 outline-none text-sm text-gray-900"
                              />
                              <input 
                                type="number"
                                placeholder="Máximo"
                                value={maxPrice || ''}
                                onChange={e => setMaxPrice(parseFloat(e.target.value) || 0)}
                                className="w-full px-3 py-2 rounded-xl bg-gray-50 border border-gray-100 outline-none text-sm text-gray-900"
                              />
                            </div>
                          </div>
                        )}

                        {isRetailActive && (
                          <div>
                            <label className="block text-xs font-bold text-gray-400 uppercase mb-2">Precio Minorista</label>
                            <div className="grid grid-cols-2 gap-2">
                              <input 
                                type="number"
                                placeholder="Mínimo"
                                value={minRetailPrice || ''}
                                onChange={e => setMinRetailPrice(parseFloat(e.target.value) || 0)}
                                className="w-full px-3 py-2 rounded-xl bg-gray-50 border border-gray-100 outline-none text-sm text-gray-900"
                              />
                              <input 
                                type="number"
                                placeholder="Máximo"
                                value={maxRetailPrice || ''}
                                onChange={e => setMaxRetailPrice(parseFloat(e.target.value) || 0)}
                                className="w-full px-3 py-2 rounded-xl bg-gray-50 border border-gray-100 outline-none text-sm text-gray-900"
                              />
                            </div>
                          </div>
                        )}

                        <button 
                          onClick={() => {
                            setFilterType('all');
                            setFilterClassification('all');
                            setMinPrice(0);
                            setMaxPrice(0);
                            setMinRetailPrice(0);
                            setMaxRetailPrice(0);
                          }}
                          className="w-full py-2 text-xs font-bold text-gray-400 hover:text-orange-600 transition-colors"
                        >
                          Limpiar Filtros
                        </button>
                      </motion.div>
                    </>
                  )}
                </AnimatePresence>
              </div>
            </div>

            {(user?.role === 'admin' || user?.role === 'editor') && user.catalog_id === catalog.id && (
              <button 
                onClick={() => navigate(`/${slug}/admin`)}
                className="flex items-center justify-center gap-2 px-4 py-3 bg-white/20 backdrop-blur rounded-2xl border border-white/30 hover:bg-white/30 transition-all font-bold"
              >
                <Settings className="w-5 h-5" />
                Administración
              </button>
            )}
          </div>

        <div className="mb-6 flex items-center justify-between">
          <h3 className="text-lg font-bold opacity-40 uppercase tracking-wider">
            Catálogo de Productos
          </h3>
          <div className="flex gap-2">
            <button 
              onClick={() => setSortBy('classification')}
              className={cn(
                "p-2 rounded-xl transition-all",
                sortBy === 'classification' ? "bg-orange-600 text-white shadow-lg" : "bg-white/50 text-gray-400 hover:bg-white"
              )}
              title="Vista por Clasificación"
            >
              <LayoutGrid className="w-5 h-5" />
            </button>
            <button 
              onClick={() => setSortBy('type')}
              className={cn(
                "p-2 rounded-xl transition-all",
                sortBy === 'type' ? "bg-orange-600 text-white shadow-lg" : "bg-white/50 text-gray-400 hover:bg-white"
              )}
              title="Vista por Tipo"
            >
              <Layers className="w-5 h-5" />
            </button>
            <button 
              onClick={() => setSortBy('alphabetical')}
              className={cn(
                "p-2 rounded-xl transition-all",
                sortBy === 'alphabetical' ? "bg-orange-600 text-white shadow-lg" : "bg-white/50 text-gray-400 hover:bg-white"
              )}
              title="Vista Alfabética"
            >
              <SortAsc className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={handlePdfClick}
              onPointerDown={handlePdfPointerDown}
              onPointerUp={clearPdfLongPress}
              onPointerLeave={clearPdfLongPress}
              onPointerCancel={clearPdfLongPress}
              onContextMenu={e => e.preventDefault()}
              disabled={isGeneratingCatalogPdf || finalProducts.length === 0}
              className={cn(
                "p-2 rounded-xl transition-all select-none",
                isGeneratingCatalogPdf
                  ? "bg-orange-600 text-white shadow-lg cursor-wait"
                  : finalProducts.length === 0
                    ? "bg-white/40 text-gray-300 cursor-not-allowed"
                    : "bg-white/50 text-gray-600 hover:bg-white hover:text-orange-600 cursor-pointer"
              )}
              title="Descargar Catálogo en PDF (vista actual)"
              aria-label="Descargar Catálogo en PDF"
            >
              {isGeneratingCatalogPdf ? (
                <Loader2 className="w-5 h-5 animate-spin" />
              ) : (
                <FileDown className="w-5 h-5" />
              )}
            </button>
          </div>
        </div>

        <div className="space-y-16">
          {(() => {
            const catalogCurrency = catalog?.settings?.catalog_currency || 'REF';
            const showRefAsUsd = catalog?.settings?.show_ref_as_usd === true;
            const refExtension = showRefAsUsd ? 'USD' : 'REF';
            const isPrimaryUsd = showRefAsUsd && catalog?.settings?.primary_currency_usd === true;

            const renderProductCard = (product: Product, index: number = 0) => {
              const effectiveRate = (Number(catalog?.exchange_rate) || 1) + (Number(catalog?.settings?.exchange_rate_margin) || 0);
              const isExactPrices = catalog?.settings?.exact_prices === true;
              const refPriceNum = Number(product.ref_price ?? product.price_ref ?? 0);
              const wholesalePrice = product.custom_wholesale_price_mn || roundPrice(refPriceNum * effectiveRate, isExactPrices);
              const saleWholesalePriceRefNum = product.classification === 'sale' ? Number(product.sale_wholesale_price_ref || 0) : 0;
              const saleWholesalePrice = product.classification === 'sale' && saleWholesalePriceRefNum > 0 
                ? roundPrice(saleWholesalePriceRefNum * effectiveRate, isExactPrices) 
                : null;
              const isOut = product.classification === 'out';
              const isPriority = index < 8;
              const isHighlighted = highlightedProductId === product.id;
              
              return (
                <motion.div 
                  id={`product-card-${product.id}`}
                  layout
                  key={product.id}
                  onClick={() => {
                    if (isHighlighted) setHighlightedProductId(null);
                    setSelectedProduct(product);
                  }}
                  className={cn(
                    "scroll-mt-24 rounded-lg overflow-hidden shadow-sm hover:shadow-md transition-all flex flex-col h-full cursor-pointer group relative",
                    isOut ? "opacity-60 grayscale" : "",
                    isHighlighted ? "ring-4 ring-orange-500 shadow-2xl shadow-orange-500/30 scale-[1.03] z-20" : ""
                  )}
                  style={{ backgroundColor: catalog?.settings?.window_color || '#ffffff' }}
                >
                  <div className="relative h-40 sm:h-48 md:h-56 lg:h-64 w-full overflow-hidden bg-gray-100">
                    <SmartCatalogImage 
                      src={product.photos?.[0] ? getImageUrl(product.photos[0], 'products') : ''}
                      alt={product.name}
                      index={index}
                      className="group-hover:scale-105 transition-transform duration-500"
                    />
                    {isHighlighted && (
                      <div className="absolute bottom-2 right-2 bg-orange-600 text-white text-[9px] font-black px-2 py-0.5 rounded-full shadow-lg z-20 animate-pulse uppercase tracking-wide">
                        Seleccionado
                      </div>
                    )}
                    {product.classification === 'sale' && (
                      <div className="absolute top-1 right-1 bg-red-500 text-white text-[7px] font-bold px-1 py-0.5 rounded-full z-10">OFERTA</div>
                    )}
                    {product.classification === 'new' && (
                      <div className="absolute top-1 right-1 bg-green-500 text-white text-[7px] font-bold px-1 py-0.5 rounded-full z-10">NUEVO</div>
                    )}
                    {catalog?.settings?.enable_product_sharing !== false && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          shareProductToWhatsApp(product, catalog);
                        }}
                        className="absolute top-1 left-1 bg-white/95 hover:bg-emerald-50 text-emerald-600 hover:text-emerald-700 p-1.5 rounded-full shadow-md border border-emerald-200/50 transition-all active:scale-90 z-20"
                        title="Compartir en WhatsApp"
                      >
                        <Share2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                    {product.type_id && (
                      <div className="absolute bottom-2 left-2 bg-white/90 backdrop-blur-sm text-[12px] p-1.5 rounded-xl shadow-md border border-white/50 flex items-center justify-center">
                        {productTypes.find(t => t.id === product.type_id)?.emoji}
                      </div>
                    )}
                  </div>
                  <div className="p-2 flex-1 flex flex-col">
                    <h4 className="font-bold text-[11px] mb-0.5 truncate leading-tight">{product.name}</h4>
                    
                    <div className="mt-auto">
                      <div className="flex flex-col">
                        {/* Mayorista (Highlighted) */}
                        {isWholesaleActive && (
                          <>
                            {catalogCurrency === 'USD' ? (
                              saleWholesalePriceRefNum > 0 ? (
                                <div className="flex items-center gap-1">
                                  <span className="text-[13px] font-bold text-orange-600">${saleWholesalePriceRefNum.toFixed(2)} USD</span>
                                </div>
                              ) : (
                                <div className="flex items-center justify-between">
                                  <p className="text-[13px] font-bold text-orange-600">${refPriceNum.toFixed(2)} USD</p>
                                </div>
                              )
                            ) : catalogCurrency === 'MN' ? (
                              saleWholesalePrice ? (
                                <div className="flex items-center gap-1">
                                  <span className="text-[13px] font-bold text-orange-600">{formatPrice(saleWholesalePrice)}</span>
                                </div>
                              ) : (
                                <div className="flex items-center justify-between">
                                  <p className="text-[13px] font-bold text-orange-600">{formatPrice(wholesalePrice)}</p>
                                </div>
                              )
                            ) : isPrimaryUsd ? (
                              saleWholesalePriceRefNum > 0 ? (
                                <div className="flex items-center gap-1">
                                  <span className="text-[13px] font-bold text-orange-600">${saleWholesalePriceRefNum.toFixed(2)} USD</span>
                                  <span className="text-[8px] text-gray-400 font-bold ml-auto">{formatPrice(saleWholesalePrice || 0)}</span>
                                </div>
                              ) : (
                                <div className="flex items-center justify-between">
                                  <p className="text-[13px] font-bold text-orange-600">${refPriceNum.toFixed(2)} USD</p>
                                  <span className="text-[8px] text-gray-400 font-bold">{formatPrice(wholesalePrice)}</span>
                                </div>
                              )
                            ) : (
                              saleWholesalePrice ? (
                                <div className="flex items-center gap-1">
                                  <span className="text-[13px] font-bold text-orange-600">{formatPrice(saleWholesalePrice)}</span>
                                  <span className="text-[8px] text-gray-400 font-bold ml-auto">{saleWholesalePriceRefNum.toFixed(2)} {refExtension}</span>
                                </div>
                              ) : (
                                <div className="flex items-center justify-between">
                                  <p className="text-[13px] font-bold text-orange-600">{formatPrice(wholesalePrice)}</p>
                                  <span className="text-[8px] text-gray-400 font-bold">{refPriceNum.toFixed(2)} {refExtension}</span>
                                </div>
                              )
                            )}
                            <div className="flex items-center justify-between gap-1 mb-1 leading-none">
                              <span className="text-[8px] font-bold text-orange-600/60 uppercase tracking-tighter">Por Mayor</span>
                              <span className="text-[8px] font-bold text-orange-600/80 tracking-tighter">min: {product.min_wholesale_qty || 1}u</span>
                            </div>
                          </>
                        )}

                        {/* Minorista */}
                        {isRetailActive && (
                          <>
                            {catalogCurrency === 'USD' ? (
                              product.classification === 'sale' && product.sale_price ? (
                                <div className="flex items-center gap-1">
                                  <span className={cn(
                                    "font-bold text-red-500",
                                    !isWholesaleActive ? "text-[13px]" : "text-[10px]"
                                  )}>
                                    ${(product.sale_price / (effectiveRate || 1)).toFixed(2)} USD
                                  </span>
                                  {refPriceNum > 0 ? (
                                    <span className={cn(
                                      "font-bold ml-auto",
                                      !isWholesaleActive ? "text-[9px] text-gray-500 bg-gray-100 px-1.5 py-0.5 rounded border border-gray-200" : "text-[8px] text-gray-400"
                                    )}>
                                      {(saleWholesalePriceRefNum > 0 ? saleWholesalePriceRefNum : refPriceNum).toFixed(2)} {refExtension}
                                    </span>
                                  ) : null}
                                </div>
                              ) : (
                                <div className="flex items-center justify-between">
                                  <p className={cn(
                                    "font-bold",
                                    !isWholesaleActive ? "text-[13px] text-orange-600" : "text-[10px] opacity-70"
                                  )}>
                                    ${(product.cup_price / (effectiveRate || 1)).toFixed(2)} USD
                                  </p>
                                  {refPriceNum > 0 ? (
                                    <span className={cn(
                                      "font-bold",
                                      !isWholesaleActive ? "text-[9px] text-gray-500 bg-gray-100 px-1.5 py-0.5 rounded border border-gray-200" : "text-[8px] text-gray-400"
                                    )}>
                                      {refPriceNum.toFixed(2)} {refExtension}
                                    </span>
                                  ) : null}
                                </div>
                              )
                            ) : isPrimaryUsd ? (
                              product.classification === 'sale' && product.sale_price ? (
                                <div className="flex items-center gap-1">
                                  <span className={cn(
                                    "font-bold text-red-500",
                                    !isWholesaleActive ? "text-[13px]" : "text-[10px]"
                                  )}>
                                    ${((saleWholesalePriceRefNum > 0 ? saleWholesalePriceRefNum : (refPriceNum > 0 ? refPriceNum : (product.sale_price / (effectiveRate || 1))))).toFixed(2)} USD
                                  </span>
                                  <span className={cn(
                                    "font-bold ml-auto",
                                    !isWholesaleActive ? "text-[9px] text-gray-500 bg-gray-100 px-1.5 py-0.5 rounded border border-gray-200" : "text-[8px] text-gray-400"
                                  )}>
                                    {formatPrice(product.sale_price)}
                                  </span>
                                </div>
                              ) : (
                                <div className="flex items-center justify-between">
                                  <p className={cn(
                                    "font-bold",
                                    !isWholesaleActive ? "text-[13px] text-orange-600" : "text-[10px] opacity-70"
                                  )}>
                                    ${((refPriceNum > 0 ? refPriceNum : (product.cup_price / (effectiveRate || 1)))).toFixed(2)} USD
                                  </p>
                                  <span className={cn(
                                    "font-bold",
                                    !isWholesaleActive ? "text-[9px] text-gray-500 bg-gray-100 px-1.5 py-0.5 rounded border border-gray-200" : "text-[8px] text-gray-400"
                                  )}>
                                    {formatPrice(product.cup_price)}
                                  </span>
                                </div>
                              )
                            ) : (
                              product.classification === 'sale' && product.sale_price ? (
                                <div className="flex items-center gap-1">
                                  <span className={cn(
                                    "font-bold text-red-500",
                                    !isWholesaleActive ? "text-[13px]" : "text-[10px]"
                                  )}>
                                    {formatPrice(product.sale_price)}
                                  </span>
                                  {refPriceNum > 0 ? (
                                    <span className={cn(
                                      "font-bold ml-auto",
                                      !isWholesaleActive ? "text-[9px] text-gray-500 bg-gray-100 px-1.5 py-0.5 rounded border border-gray-200" : "text-[8px] text-gray-400"
                                    )}>
                                      {(saleWholesalePriceRefNum > 0 ? saleWholesalePriceRefNum : refPriceNum).toFixed(2)} {refExtension}
                                    </span>
                                  ) : null}
                                </div>
                              ) : (
                                <div className="flex items-center justify-between">
                                  <p className={cn(
                                    "font-bold",
                                    !isWholesaleActive ? "text-[13px] text-orange-600" : "text-[10px] opacity-70"
                                  )}>
                                    {formatPrice(product.cup_price)}
                                  </p>
                                  {refPriceNum > 0 ? (
                                    <span className={cn(
                                      "font-bold",
                                      !isWholesaleActive ? "text-[9px] text-gray-500 bg-gray-100 px-1.5 py-0.5 rounded border border-gray-200" : "text-[8px] text-gray-400"
                                    )}>
                                      {refPriceNum.toFixed(2)} {refExtension}
                                    </span>
                                  ) : null}
                                </div>
                              )
                            )}
                            <p className={cn(
                              "uppercase tracking-tighter leading-none",
                              !isWholesaleActive ? "text-[8px] font-bold text-orange-600/70 mt-0.5" : "text-[7px] font-medium opacity-40"
                            )}>
                              Minorista
                            </p>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                </motion.div>
              );
            };

            return (
              <>
                {sortBy === 'alphabetical' ? (
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4 sm:gap-6">
                    {finalProducts.map((p, idx) => renderProductCard(p, idx))}
                  </div>
                ) : sortBy === 'classification' ? (
                  (['sale', 'new', 'stock', 'out'] as const).map(cls => {
                    const clsProducts = productsByClassification[cls];
                    if (clsProducts.length === 0) return null;

                    return (
                      <div key={cls} className="space-y-8">
                        <div className="flex items-center gap-4">
                          <h2 className="text-2xl font-black text-gray-900 uppercase tracking-tight">
                            {classificationLabels[cls]}
                          </h2>
                          <div className="flex-1 h-px bg-gray-100" />
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4 sm:gap-6">
                          {clsProducts.map((p, idx) => renderProductCard(p, idx))}
                        </div>
                      </div>
                    );
                  })
                ) : (
                  (() => {
                    const productsByCat = finalProducts.reduce((acc, p) => {
                      const catId = p.type_id || 'uncategorized';
                      if (!acc[catId]) acc[catId] = [];
                      acc[catId].push(p);
                      return acc;
                    }, {} as Record<string, Product[]>);

                    const sortedCatIds = Object.keys(productsByCat).sort((a, b) => {
                      if (a === 'uncategorized') return 1;
                      if (b === 'uncategorized') return -1;
                      const nameA = productTypes.find(t => t.id === a)?.name || '';
                      const nameB = productTypes.find(t => t.id === b)?.name || '';
                      return nameA.localeCompare(nameB);
                    });

                    return sortedCatIds.map(catId => {
                      const catProducts = productsByCat[catId];
                      const category = productTypes.find(t => t.id === catId);

                      return (
                        <div key={catId} className="space-y-8">
                          <div className="flex items-center gap-4">
                            <h2 className="text-2xl font-black text-gray-900 uppercase tracking-tight">
                              {category ? `${category.emoji} ${category.name}` : 'Otros'}
                            </h2>
                            <div className="flex-1 h-px bg-gray-100" />
                          </div>
                          
                          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4 sm:gap-6">
                            {catProducts.map((p, idx) => renderProductCard(p, idx))}
                          </div>
                        </div>
                      );
                    });
                  })()
                )}
              </>
            );
          })()}

          {finalProducts.length === 0 && (
            <div className="text-center py-20 bg-white/50 backdrop-blur rounded-[3rem] border border-dashed border-white/30 px-6">
              <Package className="w-16 h-16 text-gray-300 mx-auto mb-4" />
              <p className="text-gray-600 font-bold">
                {publishedProductsCount === 0 
                  ? "Aún no tienes productos publicados en este catálogo."
                  : "No se encontraron productos con estos filtros"}
              </p>
              {publishedProductsCount === 0 && (user?.role === 'admin' || user?.role === 'editor' || user?.role === 'superadmin') && (
                <div className="mt-4">
                  <button
                    onClick={() => navigate(`/${slug}/admin`)}
                    className="px-6 py-2.5 bg-orange-600 hover:bg-orange-700 text-white rounded-xl text-sm font-bold transition-all shadow-md hover:shadow-orange-200"
                  >
                    Publicar mi primer producto
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      <AnimatePresence>
        {selectedProduct && (
          <ProductDetailModal 
            product={selectedProduct}
            catalog={catalog}
            onClose={() => setSelectedProduct(null)}
            onAddToCart={addToCart}
            productTypes={productTypes}
          />
        )}
        {showCart && (
          <CartModal 
            cart={cart}
            setCart={setCart}
            onClose={() => setShowCart(false)}
            onSendOrder={sendOrder}
            catalog={catalog}
          />
        )}
        {showHistory && (
          <HistoryModal 
            catalog_id={catalog.id}
            onClose={() => setShowHistory(false)}
          />
        )}
        {showQRScanner && (
          <QRScannerModal 
            catalog={catalog}
            products={products}
            productTypes={productTypes}
            onClose={() => setShowQRScanner(false)}
            onAddToCart={addToCart}
            userLoggedIn={!!user}
            onNavigateLogin={() => navigate('/login')}
          />
        )}
      </AnimatePresence>

      <Footer 
        settings={catalog?.settings?.footer} 
        name={catalog.name} 
        bgColor={catalog?.settings?.bottom_bar_color}
        textColor={catalog?.settings?.bottom_bar_text_color}
        font={catalog?.settings?.bottom_bar_font}
        logo={catalog?.settings?.logo}
      />
    </div>
  );
};

const ProductModal = ({ 
  catalog, 
  product, 
  allProducts,
  onClose, 
  onSave 
}: { 
  catalog: Catalog, 
  product?: Product | null, 
  allProducts?: Product[],
  onClose: () => void, 
  onSave: () => void 
}) => {
  const [productTypes, setProductTypes] = useState<ProductType[]>([]);
  const [focusedField, setFocusedField] = useState<string | null>(null);
  const [formData, setFormData] = useState<Partial<Product>>(() => {
    if (product) {
      let unitsPerBox = product.units_per_box;
      let cleanDesc = product.description || '';
      if ((unitsPerBox === undefined || unitsPerBox === null) && cleanDesc) {
        const match = cleanDesc.match(/\[box:(\d+)\]/i);
        if (match) {
          unitsPerBox = parseInt(match[1]);
        }
      }
      let invoiceName = product.invoice_name;
      if (!invoiceName && cleanDesc) {
        const matchInv = cleanDesc.match(/\[invoice_name:(.*?)\]/i);
        if (matchInv) {
          invoiceName = matchInv[1];
        }
      }
      const extraCodes = parseProductExtraCodes(product.extra_codes, cleanDesc);
      cleanDesc = stripProductMetaTags(cleanDesc);
      return {
        ...product,
        description: cleanDesc,
        units_per_box: unitsPerBox,
        invoice_name: invoiceName || '',
        extra_codes: extraCodes
      };
    }
    return {
      name: '',
      description: '',
      ref_price: 0,
      cup_price: 0,
      classification: 'new',
      min_wholesale_qty: 1,
      units_per_box: undefined,
      photos: [],
      type_id: '',
      code: '',
      invoice_name: '',
      extra_codes: [],
      is_active: true
    };
  });
  const [files, setFiles] = useState<File[]>([]);
  const isWholesaleActive = catalog.settings?.sale_type_wholesale !== false;
  const isRetailActive = catalog.settings?.sale_type_retail !== false;
  const isCatalogCurrencyRef = (catalog.settings?.catalog_currency || 'REF') === 'REF';
  const showRefPriceInRetailOnly = !isWholesaleActive && isRetailActive && isCatalogCurrencyRef;
  const effectiveRate = (catalog.exchange_rate || 1) + (catalog.settings?.exchange_rate_margin || 0);
  const [previews, setPreviews] = useState<string[]>([]);
  const [photosToDelete, setPhotosToDelete] = useState<string[]>([]);
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const [pressingIndex, setPressingIndex] = useState<{type: 'existing' | 'new', index: number} | null>(null);
  const pressTimerRef = React.useRef<NodeJS.Timeout | null>(null);

  const startPress = (type: 'existing' | 'new', index: number, onConfirm: () => void) => {
    setPressingIndex({ type, index });
    pressTimerRef.current = setTimeout(() => {
      onConfirm();
      setPressingIndex(null);
    }, 1000);
  };

  const cancelPress = () => {
    if (pressTimerRef.current) {
      clearTimeout(pressTimerRef.current);
      pressTimerRef.current = null;
    }
    setPressingIndex(null);
  };

  useEffect(() => {
    const urls = files.map(file => URL.createObjectURL(file as Blob));
    setPreviews(urls);
    return () => urls.forEach(url => URL.revokeObjectURL(url));
  }, [files]);

  useEffect(() => {
    dbService.getProductTypes().then(setProductTypes).catch(() => {});
    if (!product) {
      if (allProducts && allProducts.length > 0) {
        const nextCode = getNextConsecutiveProductCode(allProducts);
        setFormData(prev => ({ ...prev, code: prev.code ? prev.code : nextCode }));
      } else {
        dbService.getProducts(catalog.id).then(fetchedProds => {
          const nextCode = getNextConsecutiveProductCode(fetchedProds || []);
          setFormData(prev => ({ ...prev, code: prev.code ? prev.code : nextCode }));
        });
      }
    }
  }, [catalog.id, product, allProducts]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setUploadProgress(10);
    
    try {
      const updatedData: any = { ...formData };
      if (formData.classification === 'out' && product?.classification !== 'out') {
        updatedData.out_of_stock_at = new Date().toISOString();
      } else if (formData.classification !== 'out') {
        updatedData.out_of_stock_at = null;
      }

      setUploadProgress(30);
      const newPhotoUrls: string[] = [];
      
      if (files.length > 0) {
        for (let i = 0; i < files.length; i++) {
          const file = files[i];
          const optimizedBlob = await optimizeImage(file).catch(() => file);
          const fileName = `${Date.now()}-${file.name}`;
          const publicUrl = await storageService.uploadFile('products', optimizedBlob as File, fileName);
          newPhotoUrls.push(publicUrl);
          setUploadProgress(30 + Math.floor(((i + 1) / files.length) * 50));
        }
      }

      // Delete photos from storage if they were removed
      if (photosToDelete.length > 0) {
        for (const photoUrl of photosToDelete) {
          const path = getStoragePath(photoUrl, 'products');
          if (path) {
            await storageService.deleteFile('products', path).catch(err => console.warn('Error deleting file from storage:', err));
          }
        }
      }

      const finalPhotos = [...(formData.photos || []), ...newPhotoUrls];
      
      const cleanedExtraCodes = (updatedData.extra_codes || [])
        .map((ec: any) => ({
          code: String(ec?.code || '').trim(),
          invoice_name: String(ec?.invoice_name || '').trim()
        }))
        .filter((ec: any) => ec.code.length > 0 || ec.invoice_name.length > 0);

      const productPayload: any = {
        ...updatedData,
        catalog_id: catalog.id,
        photos: finalPhotos,
        type_id: updatedData.type_id || null,
        custom_wholesale_price_mn: (updatedData.custom_wholesale_price_mn !== undefined && updatedData.custom_wholesale_price_mn !== null && Number(updatedData.custom_wholesale_price_mn) > 0) ? Number(updatedData.custom_wholesale_price_mn) : null,
        sale_price: (updatedData.classification === 'sale' && updatedData.sale_price !== undefined && updatedData.sale_price !== null && Number(updatedData.sale_price) > 0) ? Number(updatedData.sale_price) : null,
        sale_wholesale_price_ref: (updatedData.classification === 'sale' && updatedData.sale_wholesale_price_ref !== undefined && updatedData.sale_wholesale_price_ref !== null && Number(updatedData.sale_wholesale_price_ref) > 0) ? Number(updatedData.sale_wholesale_price_ref) : null,
        units_per_box: (updatedData.units_per_box !== undefined && updatedData.units_per_box !== null && Number(updatedData.units_per_box) > 0) ? Number(updatedData.units_per_box) : null,
        min_wholesale_qty: Math.max(1, parseInt(String(updatedData.min_wholesale_qty ?? ''), 10) || 1),
        invoice_name: updatedData.invoice_name?.trim() || null,
        code: updatedData.code?.trim() || null,
        extra_codes: cleanedExtraCodes,
      };

      // Remove fields that shouldn't be in the DB directly or are invalid
      delete productPayload.id; 
      delete productPayload.created_at;

      if (productPayload.units_per_box === undefined || productPayload.units_per_box === null || isNaN(productPayload.units_per_box) || productPayload.units_per_box <= 0) {
        delete productPayload.units_per_box;
      }

      if (showRefPriceInRetailOnly && (!productPayload.cup_price || productPayload.cup_price === 0) && productPayload.ref_price && productPayload.ref_price > 0) {
        productPayload.cup_price = roundPrice(Number(productPayload.ref_price) * effectiveRate);
      }
      if (showRefPriceInRetailOnly && productPayload.classification === 'sale' && (!productPayload.sale_price || productPayload.sale_price === 0) && productPayload.sale_wholesale_price_ref && productPayload.sale_wholesale_price_ref > 0) {
        productPayload.sale_price = roundPrice(Number(productPayload.sale_wholesale_price_ref) * effectiveRate);
      }

      if (product) {
        await dbService.updateProduct(product.id, productPayload);
      } else {
        await dbService.createProduct(productPayload);
      }

      setUploadProgress(100);
      toast.success('Producto guardado');
      onSave();
      onClose();
    } catch (error) {
      console.error('Error saving product:', error);
      toast.error('Error al guardar el producto');
    } finally {
      setTimeout(() => setUploadProgress(0), 1000);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-[100] p-4">
      <motion.div 
        initial={{ scale: 0.9, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        className="bg-white p-8 rounded-3xl w-full max-w-2xl shadow-2xl max-h-[90vh] overflow-y-auto"
      >
        <div className="flex justify-between items-center mb-6">
          <h2 className="text-2xl font-bold">{product ? 'Editar Producto' : 'Nuevo Producto'}</h2>
          <button onClick={onClose} className="p-2 hover:bg-gray-100 rounded-full"><X /></button>
        </div>
        <form onSubmit={handleSubmit} className="flex flex-col gap-6">
          {/* Image Upload Section - Moved to Top */}
          <div className="bg-orange-50 p-6 rounded-3xl border-2 border-dashed border-orange-200">
            <label className="block text-sm font-bold text-orange-600 mb-4 uppercase tracking-wider">Fotos del Producto</label>
            <div className="flex flex-wrap gap-4 mb-2">
              {formData.photos?.map((p, i) => (
                <div 
                  key={`photo-${i}`} 
                  className="relative w-24 h-24 flex-shrink-0 group cursor-pointer"
                  onMouseDown={() => startPress('existing', i, () => {
                    setPhotosToDelete(prev => [...prev, p]);
                    setFormData({ ...formData, photos: formData.photos?.filter((_, idx) => idx !== i) });
                    toast.info('Foto eliminada');
                  })}
                  onMouseUp={cancelPress}
                  onMouseLeave={cancelPress}
                  onTouchStart={() => startPress('existing', i, () => {
                    setPhotosToDelete(prev => [...prev, p]);
                    setFormData({ ...formData, photos: formData.photos?.filter((_, idx) => idx !== i) });
                    toast.info('Foto eliminada');
                  })}
                  onTouchEnd={cancelPress}
                >
                  <img src={getImageUrl(p, 'products')} className="w-full h-full object-cover rounded-2xl border-2 border-white shadow-sm" />
                  {pressingIndex?.type === 'existing' && pressingIndex.index === i && (
                    <div className="absolute inset-0 bg-red-500/20 rounded-2xl overflow-hidden pointer-events-none">
                      <motion.div 
                        initial={{ width: 0 }}
                        animate={{ width: '100%' }}
                        transition={{ duration: 1, ease: 'linear' }}
                        className="absolute bottom-0 left-0 h-1.5 bg-red-600"
                      />
                    </div>
                  )}
                  <div className="absolute inset-0 bg-black/40 rounded-2xl opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                    <Trash2 className="w-6 h-6 text-white opacity-50" />
                  </div>
                </div>
              ))}
              {previews.map((url, i) => (
                <div 
                  key={`new-${i}`} 
                  className="relative w-24 h-24 flex-shrink-0 group cursor-pointer"
                  onMouseDown={() => startPress('new', i, () => {
                    const newFiles = [...files];
                    newFiles.splice(i, 1);
                    setFiles(newFiles);
                    toast.info('Nueva foto eliminada');
                  })}
                  onMouseUp={cancelPress}
                  onMouseLeave={cancelPress}
                  onTouchStart={() => startPress('new', i, () => {
                    const newFiles = [...files];
                    newFiles.splice(i, 1);
                    setFiles(newFiles);
                    toast.info('Nueva foto eliminada');
                  })}
                  onTouchEnd={cancelPress}
                >
                  <img src={url} className="w-full h-full object-cover rounded-2xl border-2 border-orange-200 shadow-sm" />
                  <div className="absolute top-0 left-0 bg-orange-500 text-white text-[8px] px-2 py-0.5 rounded-br-xl font-bold uppercase">Nueva</div>
                  {pressingIndex?.type === 'new' && pressingIndex.index === i && (
                    <div className="absolute inset-0 bg-red-500/20 rounded-2xl overflow-hidden pointer-events-none">
                      <motion.div 
                        initial={{ width: 0 }}
                        animate={{ width: '100%' }}
                        transition={{ duration: 1, ease: 'linear' }}
                        className="absolute bottom-0 left-0 h-1.5 bg-red-600"
                      />
                    </div>
                  )}
                  <div className="absolute inset-0 bg-black/40 rounded-2xl opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                    <Trash2 className="w-6 h-6 text-white opacity-50" />
                  </div>
                </div>
              ))}
              <label className="w-24 h-24 flex flex-col items-center justify-center border-2 border-dashed border-orange-300 rounded-2xl bg-white hover:bg-orange-100 cursor-pointer transition-all text-orange-400 hover:text-orange-600">
                <Plus className="w-8 h-8" />
                <span className="text-[10px] font-bold uppercase mt-1">Añadir</span>
                <input 
                  type="file" multiple accept="image/*" className="hidden"
                  onChange={e => {
                    if (e.target.files) {
                      setFiles(prev => [...prev, ...Array.from(e.target.files!)]);
                    }
                  }}
                />
              </label>
            </div>
            <p className="text-[9px] text-orange-400 font-bold uppercase tracking-tighter mb-4">
              * Mantén presionada una imagen por 1 segundo para eliminarla
            </p>
            {uploadProgress > 0 && (
              <div className="w-full bg-white rounded-full h-2 overflow-hidden border border-orange-100">
                <motion.div 
                  initial={{ width: 0 }}
                  animate={{ width: `${uploadProgress}%` }}
                  className="bg-orange-600 h-full"
                />
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-4">
              <div className="flex items-center gap-3 p-4 bg-orange-50 rounded-2xl border border-orange-100">
                <div className="shrink-0">
                  <div className={cn(
                    "w-10 h-10 rounded-xl flex items-center justify-center transition-colors",
                    formData.is_active !== false ? "bg-green-100 text-green-600" : "bg-gray-200 text-gray-500"
                  )}>
                    <Power className="w-5 h-5" />
                  </div>
                </div>
                <div className="flex-1">
                  <p className="text-sm font-bold text-gray-900">Producto Activo</p>
                  <p className="text-[10px] text-gray-500 font-medium leading-tight">Si está desactivado, no se mostrará en el catálogo público</p>
                </div>
                <button
                  type="button"
                  onClick={() => setFormData({ ...formData, is_active: formData.is_active === false ? true : false })}
                  className={cn(
                    "w-12 h-6 rounded-full relative transition-colors shrink-0",
                    formData.is_active !== false ? "bg-green-500" : "bg-gray-300"
                  )}
                >
                  <motion.div 
                    animate={{ x: formData.is_active !== false ? 24 : 4 }}
                    className="absolute top-1 w-4 h-4 bg-white rounded-full shadow-sm"
                  />
                </button>
              </div>
              <div className="space-y-3">
                <div className="grid grid-cols-3 gap-3 items-end">
                  <div className="col-span-1">
                    <label className="block text-xs font-bold text-gray-700 mb-1">Código</label>
                    <input 
                      type="text"
                      placeholder="PRD-001"
                      className="w-full px-3 py-2 rounded-xl border text-sm"
                      value={formData.code || ''}
                      onChange={e => setFormData({ ...formData, code: e.target.value })}
                    />
                  </div>
                  <div className="col-span-2">
                    <label className="block text-xs font-bold text-gray-700 mb-1">Nombre del Código</label>
                    <div className="flex items-center gap-2">
                      <input 
                        type="text"
                        placeholder="Nombre del código..."
                        className="w-full px-3 py-2 rounded-xl border text-sm"
                        value={formData.invoice_name || ''}
                        onChange={e => setFormData({ ...formData, invoice_name: e.target.value })}
                      />
                      <button
                        type="button"
                        onClick={() => setFormData({
                          ...formData,
                          extra_codes: [...(formData.extra_codes || []), { code: '', invoice_name: '' }]
                        })}
                        title="Añadir otro código y nombre (producto en combo)"
                        className="shrink-0 w-9 h-9 rounded-xl bg-orange-500 hover:bg-orange-600 text-white flex items-center justify-center shadow-sm transition-colors cursor-pointer"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>

                {(formData.extra_codes?.length || 0) > 0 && (
                  <div className="bg-orange-50/70 border border-orange-200 rounded-2xl p-3 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-orange-700 uppercase tracking-wide">
                        Códigos adicionales del Combo ({1 + (formData.extra_codes?.length || 0)} productos en total)
                      </span>
                    </div>
                    {formData.extra_codes!.map((extra, idx) => (
                      <div key={`extra-code-${idx}`} className="grid grid-cols-3 gap-2 items-center">
                        <div className="col-span-1">
                          <input
                            type="text"
                            placeholder={`Código ${idx + 2}`}
                            className="w-full px-3 py-2 rounded-xl border bg-white text-sm"
                            value={extra.code}
                            onChange={e => {
                              const next = [...(formData.extra_codes || [])];
                              next[idx] = { ...next[idx], code: e.target.value };
                              setFormData({ ...formData, extra_codes: next });
                            }}
                          />
                        </div>
                        <div className="col-span-2 flex items-center gap-2">
                          <input
                            type="text"
                            placeholder={`Nombre del código ${idx + 2}...`}
                            className="w-full px-3 py-2 rounded-xl border bg-white text-sm"
                            value={extra.invoice_name}
                            onChange={e => {
                              const next = [...(formData.extra_codes || [])];
                              next[idx] = { ...next[idx], invoice_name: e.target.value };
                              setFormData({ ...formData, extra_codes: next });
                            }}
                          />
                          <button
                            type="button"
                            onClick={() => {
                              const next = (formData.extra_codes || []).filter((_, i) => i !== idx);
                              setFormData({ ...formData, extra_codes: next });
                            }}
                            title="Eliminar código adicional"
                            className="shrink-0 w-9 h-9 rounded-xl bg-white hover:bg-red-50 text-red-500 border border-red-200 flex items-center justify-center transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                    {(() => {
                      const validExtrasCount = (formData.extra_codes || []).filter(
                        ec => ec.code.trim().length > 0 || ec.invoice_name.trim().length > 0
                      ).length;
                      const totalCount = 1 + validExtrasCount;
                      return (
                        <p className="text-[11px] text-orange-800 leading-snug bg-white/80 rounded-xl px-3 py-2 border border-orange-100">
                          {validExtrasCount > 0 ? (
                            <>Al generar la <strong>Factura</strong> y al exportar a <strong>AxisPos</strong>, este producto se desglosará en <strong>{totalCount} productos</strong> y su precio se dividirá entre <strong>{totalCount}</strong>.</>
                          ) : (
                            <>Completa al menos un código o nombre adicional para activar la división en factura y AxisPos.</>
                          )}
                        </p>
                      );
                    })()}
                  </div>
                )}
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Nombre</label>
                <input 
                  type="text" required
                  className="w-full px-4 py-2 rounded-xl border"
                  value={formData.name || ''}
                  onChange={e => setFormData({ ...formData, name: e.target.value })}
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Descripción</label>
                <textarea 
                  className="w-full px-4 py-2 rounded-xl border h-24"
                  value={formData.description || ''}
                  onChange={e => setFormData({ ...formData, description: e.target.value })}
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Tipo de Producto</label>
                <select 
                  className="w-full px-4 py-2 rounded-xl border"
                  value={formData.type_id || ''}
                  onChange={e => setFormData({ ...formData, type_id: e.target.value })}
                >
                  <option value="">Sin tipo</option>
                  {productTypes.map(t => (
                    <option key={t.id} value={t.id}>{t.emoji} {t.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Clasificación</label>
                <select 
                  className="w-full px-4 py-2 rounded-xl border"
                  value={formData.classification || 'stock'}
                  onChange={e => setFormData({ ...formData, classification: e.target.value as any })}
                >
                  <option value="new">Nuevo</option>
                  <option value="sale">En Oferta</option>
                  <option value="stock">Normal</option>
                  <option value="out">Agotado</option>
                </select>
              </div>
              {formData.classification === 'sale' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {catalog.settings?.sale_type_retail !== false && (
                    <div>
                      <label className="block text-sm font-medium mb-1">Precio Oferta (CUP)</label>
                      <input 
                        type="number"
                        className="w-full px-4 py-2 rounded-xl border"
                        value={formData.sale_price || ''}
                        onChange={e => setFormData({ ...formData, sale_price: parseFloat(e.target.value) || undefined })}
                      />
                    </div>
                  )}
                  {(isWholesaleActive || showRefPriceInRetailOnly) && (
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="block text-sm font-medium">
                          {isWholesaleActive ? "Precio Oferta REF (Mayorista)" : "Precio Oferta REF (Referencial)"}
                        </label>
                        {showRefPriceInRetailOnly && (
                          <span className="text-[10px] text-orange-600 font-bold bg-orange-50 px-2 py-0.5 rounded border border-orange-100">
                            Referencia
                          </span>
                        )}
                      </div>
                      <input 
                        type="number" step="0.01"
                        placeholder="Ej: 5.50"
                        className="w-full px-4 py-2 rounded-xl border"
                        value={focusedField === 'sale_wholesale_price_ref' ? (formData.sale_wholesale_price_ref || '') : (formData.sale_wholesale_price_ref !== undefined ? Number(formData.sale_wholesale_price_ref).toFixed(2) : '')}
                        onFocus={() => setFocusedField('sale_wholesale_price_ref')}
                        onBlur={() => setFocusedField(null)}
                        onChange={e => {
                          const val = e.target.value;
                          const parsedVal = val === '' ? undefined : parseFloat(val);
                          if (showRefPriceInRetailOnly) {
                            const shouldCalcSalePrice = (!formData.sale_price || formData.sale_price === 0) && parsedVal && parsedVal > 0;
                            setFormData(prev => ({
                              ...prev,
                              sale_wholesale_price_ref: parsedVal,
                              sale_price: shouldCalcSalePrice ? roundPrice(parsedVal * effectiveRate) : prev.sale_price
                            }));
                          } else {
                            setFormData({ ...formData, sale_wholesale_price_ref: parsedVal });
                          }
                        }}
                      />
                      {showRefPriceInRetailOnly && formData.sale_wholesale_price_ref && formData.sale_wholesale_price_ref > 0 ? (
                        <p className="text-[11px] text-orange-600 font-medium mt-1">
                          Calculado: {Number(formData.sale_wholesale_price_ref).toFixed(2)} REF × {effectiveRate} = {roundPrice(Number(formData.sale_wholesale_price_ref) * effectiveRate)} CUP
                        </p>
                      ) : null}
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {(isWholesaleActive || showRefPriceInRetailOnly) && (
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-sm font-medium">
                        {isWholesaleActive ? "Precio REF (Mayorista)" : "Precio REF (Referencial)"}
                      </label>
                      {showRefPriceInRetailOnly && (
                        <span className="text-[10px] text-orange-600 font-bold bg-orange-50 px-2 py-0.5 rounded border border-orange-100">
                          Referencia
                        </span>
                      )}
                    </div>
                    <input 
                      type="number" step="0.01" 
                      required={isWholesaleActive}
                      placeholder={showRefPriceInRetailOnly ? "Ej: 10.00 (Opcional)" : "0.00"}
                      className="w-full px-4 py-2 rounded-xl border"
                      value={focusedField === 'ref_price' ? (formData.ref_price || '') : (formData.ref_price ? Number(formData.ref_price).toFixed(2) : '')}
                      onFocus={() => setFocusedField('ref_price')}
                      onBlur={() => setFocusedField(null)}
                      onChange={e => {
                        const val = e.target.value;
                        const parsedVal = val === '' ? 0 : parseFloat(val);
                        if (showRefPriceInRetailOnly) {
                          const shouldCalcCup = (!formData.cup_price || formData.cup_price === 0) && parsedVal > 0;
                          setFormData(prev => ({
                            ...prev,
                            ref_price: parsedVal,
                            cup_price: shouldCalcCup ? roundPrice(parsedVal * effectiveRate) : prev.cup_price
                          }));
                        } else {
                          setFormData({ ...formData, ref_price: parsedVal });
                        }
                      }}
                    />
                    {showRefPriceInRetailOnly && (
                      <div className="flex items-center justify-between mt-1">
                        <p className="text-[11px] text-gray-500">
                          {formData.ref_price && formData.ref_price > 0 ? (
                            <span className="text-orange-600 font-medium">
                              Cálculo sugerido: {Number(formData.ref_price).toFixed(2)} REF × {effectiveRate} = {roundPrice(Number(formData.ref_price) * effectiveRate)} CUP
                            </span>
                          ) : (
                            'Precio REF para calcular automáticamente el precio en CUP si está vacío.'
                          )}
                        </p>
                        {formData.ref_price && formData.ref_price > 0 ? (
                          <button
                            type="button"
                            onClick={() => {
                              const calc = roundPrice(Number(formData.ref_price) * effectiveRate);
                              setFormData(prev => ({ ...prev, cup_price: calc }));
                              toast.success(`Precio CUP calculado: ${calc}`);
                            }}
                            className="text-[10px] text-orange-600 hover:text-orange-700 font-bold underline cursor-pointer shrink-0 ml-2"
                          >
                            Calcular CUP
                          </button>
                        ) : null}
                      </div>
                    )}
                  </div>
                )}
                {catalog.settings?.sale_type_retail !== false && (
                  <div>
                    <label className="block text-sm font-medium mb-1">Precio CUP (Minorista)</label>
                    <input 
                      type="number" required
                      className="w-full px-4 py-2 rounded-xl border"
                      value={formData.cup_price || 0}
                      onChange={e => setFormData({ ...formData, cup_price: parseFloat(e.target.value) || 0 })}
                    />
                  </div>
                )}
              </div>
              {catalog.settings?.sale_type_wholesale !== false && (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium mb-1 flex items-center justify-between">
                        <span>Cantidad Mínima</span>
                        <span className="text-[10px] text-orange-600 font-bold bg-orange-50 px-2 py-0.5 rounded border border-orange-100">
                          Mín. Requerido
                        </span>
                      </label>
                      <div className="relative">
                        <input 
                          type="number" min="1"
                          placeholder="1"
                          className="w-full px-4 py-2.5 rounded-xl border focus:border-orange-500 outline-none font-bold text-gray-800"
                          value={formData.min_wholesale_qty ?? ''}
                          onChange={e => {
                            const val = e.target.value;
                            if (val === '') {
                              setFormData({ ...formData, min_wholesale_qty: undefined });
                            } else {
                              const parsed = parseInt(val, 10);
                              setFormData({ ...formData, min_wholesale_qty: isNaN(parsed) ? undefined : Math.max(1, parsed) });
                            }
                          }}
                        />
                        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-gray-400">
                          unidades
                        </span>
                      </div>
                      <p className="text-[11px] text-gray-500 mt-1">
                        Cantidad mínima de unidades requerida para poder encargar este producto.
                      </p>
                    </div>

                    <div>
                      <label className="block text-sm font-medium mb-1 flex items-center justify-between">
                        <span>Cantidad por Caja</span>
                        <span className="text-[10px] text-blue-600 font-bold bg-blue-50 px-2 py-0.5 rounded border border-blue-100">
                          Un. / Caja
                        </span>
                      </label>
                      <div className="relative">
                        <input 
                          type="number" min="1"
                          placeholder="Ej: 24 (Opcional)"
                          className="w-full px-4 py-2.5 rounded-xl border focus:border-blue-500 outline-none font-bold text-gray-800"
                          value={formData.units_per_box || ''}
                          onChange={e => setFormData({ ...formData, units_per_box: e.target.value === '' ? undefined : Math.max(1, parseInt(e.target.value) || 1) })}
                        />
                        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-gray-400">
                          un. / caja
                        </span>
                      </div>
                      <p className="text-[11px] text-gray-500 mt-1">
                        Unidades por caja. Si se especifica, permite calcular compras por cajas completas.
                      </p>
                    </div>
                  </div>

                  <div>
                    <label className="block text-sm font-medium mb-1">Precio Mayorista MN (Opcional)</label>
                    <input 
                      type="number"
                      placeholder="Sobrescribir cálculo REF"
                      className="w-full px-4 py-2 rounded-xl border"
                      value={formData.custom_wholesale_price_mn || ''}
                      onChange={e => {
                        const mnVal = parseFloat(e.target.value);
                        const baseRate = catalog.exchange_rate || 1;
                        if (!isNaN(mnVal) && mnVal > 0 && baseRate > 0) {
                          const derivedRef = Math.round((mnVal / baseRate) * 100) / 100;
                          setFormData({ 
                            ...formData, 
                            custom_wholesale_price_mn: mnVal,
                            ref_price: derivedRef
                          });
                        } else {
                          setFormData({ 
                            ...formData, 
                            custom_wholesale_price_mn: e.target.value === '' ? undefined : (parseFloat(e.target.value) || undefined)
                          });
                        }
                      }}
                    />
                    {formData.custom_wholesale_price_mn && formData.custom_wholesale_price_mn > 0 ? (
                      <p className="text-[11px] text-orange-600 font-bold mt-1">
                        Cálculo automático: Precio unitario en REF = {(formData.custom_wholesale_price_mn / (catalog.exchange_rate || 1)).toFixed(2)} REF (Precio MN ÷ Tasa de Cambio REF {catalog.exchange_rate || 1})
                      </p>
                    ) : null}
                  </div>
                </>
              )}
            </div>
          </div>

          <div className="flex gap-3 pt-4">
            <button type="submit" className="flex-1 bg-orange-600 text-white py-4 rounded-2xl font-bold hover:bg-orange-700 shadow-lg shadow-orange-100 transition-all">Guardar Producto</button>
            <button type="button" onClick={onClose} className="flex-1 bg-gray-100 text-gray-600 py-4 rounded-2xl font-bold hover:bg-gray-200 transition-all">Cancelar</button>
          </div>
        </form>
      </motion.div>
    </div>
  );
};

// --- CONVERT CLIENT TO USER MODAL ---

const ConvertClientToUserModal = ({
  client,
  onClose,
  onSave
}: {
  client: User;
  onClose: () => void;
  onSave: () => void;
}) => {
  const [email, setEmail] = useState(client.email && !client.email.endsWith('@catalogo.local') ? client.email : '');
  const [password, setPassword] = useState('');
  const [repeatPassword, setRepeatPassword] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) {
      toast.error('El correo electrónico es obligatorio');
      return;
    }
    if (!password) {
      toast.error('La contraseña es obligatoria');
      return;
    }
    if (password !== repeatPassword) {
      toast.error('Las contraseñas no coinciden');
      return;
    }
    if (password.length < 6) {
      toast.error('La contraseña debe tener al menos 6 caracteres');
      return;
    }

    setLoading(true);
    try {
      await dbService.updateProfile(client.id, {
        role: 'user',
        email: email.trim()
      });
      await authService.adminUpdatePassword(client.id, password);
      toast.success(`Cliente ${client.full_name || client.username} cambiado a Usuario con éxito`);
      onSave();
      onClose();
    } catch (err: any) {
      toast.error(err?.message || 'Error al cambiar rol a usuario');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[120] flex items-center justify-center p-4">
      <motion.div
        initial={{ scale: 0.9, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.9, opacity: 0 }}
        className="bg-white rounded-3xl p-6 sm:p-8 max-w-md w-full shadow-2xl relative"
      >
        <button onClick={onClose} className="absolute top-5 right-5 p-2 hover:bg-gray-100 rounded-full text-gray-400"><X className="w-5 h-5" /></button>
        <div className="flex items-center gap-3 mb-4">
          <div className="w-12 h-12 bg-orange-100 text-orange-600 rounded-2xl flex items-center justify-center">
            <UserCheck className="w-6 h-6" />
          </div>
          <div>
            <h3 className="text-xl font-bold text-gray-900">Cambiar Rol a Usuario</h3>
            <p className="text-xs text-gray-500 font-bold">{client.full_name || client.username}</p>
          </div>
        </div>

        <p className="text-xs text-gray-600 mb-6 bg-orange-50 p-3.5 rounded-2xl border border-orange-100">
          Al cambiar este cliente al rol de <strong>Usuario</strong>, se le otorgará acceso para iniciar sesión. Debes completarle el correo electrónico, la contraseña y repetir la contraseña.
        </p>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-gray-700 uppercase mb-1">Correo Electrónico *</label>
            <input 
              type="email"
              required
              value={email}
              onChange={e => setEmail(e.target.value)}
              placeholder="correo@ejemplo.com"
              className="w-full px-4 py-2.5 rounded-xl border border-gray-200 focus:border-orange-500 outline-none text-sm font-medium"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-gray-700 uppercase mb-1">Contraseña *</label>
            <input 
              type="password"
              required
              value={password}
              onChange={e => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full px-4 py-2.5 rounded-xl border border-gray-200 focus:border-orange-500 outline-none text-sm font-medium"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-gray-700 uppercase mb-1">Repetir Contraseña *</label>
            <input 
              type="password"
              required
              value={repeatPassword}
              onChange={e => setRepeatPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full px-4 py-2.5 rounded-xl border border-gray-200 focus:border-orange-500 outline-none text-sm font-medium"
            />
          </div>

          <div className="flex gap-3 pt-4">
            <button
              type="submit"
              disabled={loading}
              className="flex-1 bg-orange-600 text-white py-3 rounded-2xl font-bold text-sm hover:bg-orange-700 transition-colors shadow-lg shadow-orange-100 disabled:opacity-50"
            >
              {loading ? 'Guardando...' : 'Convertir a Usuario'}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-4 bg-gray-100 text-gray-600 rounded-2xl font-bold text-sm hover:bg-gray-200 transition-colors"
            >
              Cancelar
            </button>
          </div>
        </form>
      </motion.div>
    </div>
  );
};

const ChangePasswordModal = ({
  targetUser,
  onClose,
  onSuccess
}: {
  targetUser: User;
  onClose: () => void;
  onSuccess: () => void;
}) => {
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [showConfirmStep, setShowConfirmStep] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const targetDisplayName =
    targetUser.full_name ||
    targetUser.username ||
    (targetUser.email && !targetUser.email.endsWith('@catalogo.local') ? targetUser.email : 'este usuario');

  const handleRequestSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPassword) {
      toast.error('Ingresa la nueva contraseña');
      return;
    }
    if (newPassword.length < 6) {
      toast.error('La contraseña debe tener al menos 6 caracteres');
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error('Las contraseñas no coinciden');
      return;
    }
    setShowConfirmStep(true);
  };

  const handleConfirmChange = async () => {
    setIsSaving(true);
    try {
      await authService.adminUpdatePassword(targetUser.id, newPassword);
      toast.success(`Contraseña actualizada para ${targetDisplayName}. Recuerda notificarle su nueva clave.`);
      onSuccess();
      onClose();
    } catch (err: any) {
      toast.error(err?.message || 'Error al cambiar la contraseña');
      setShowConfirmStep(false);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[120] flex items-center justify-center p-4">
      <motion.div
        initial={{ scale: 0.9, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.9, opacity: 0 }}
        className="bg-white rounded-3xl p-6 sm:p-8 max-w-md w-full shadow-2xl relative"
      >
        <button
          type="button"
          onClick={onClose}
          disabled={isSaving}
          className="absolute top-5 right-5 p-2 hover:bg-gray-100 rounded-full text-gray-400"
        >
          <X className="w-5 h-5" />
        </button>

        {!showConfirmStep ? (
          <>
            <div className="flex items-center gap-3 mb-5">
              <div className="w-12 h-12 bg-amber-100 text-amber-600 rounded-2xl flex items-center justify-center shrink-0">
                <Key className="w-6 h-6" />
              </div>
              <div className="min-w-0">
                <h3 className="text-xl font-bold text-gray-900">Cambiar Contraseña</h3>
                <div className="flex items-center gap-2 flex-wrap">
                  <p className="text-xs text-gray-600 font-bold truncate">
                    {targetUser.full_name || targetUser.username || 'Usuario'}
                  </p>
                  <span className="px-2 py-0.5 bg-orange-50 text-orange-700 border border-orange-100 rounded-md text-[10px] font-extrabold uppercase">
                    {targetUser.role}
                  </span>
                </div>
                <p className="text-[11px] text-gray-400 truncate">
                  {targetUser.email && !targetUser.email.endsWith('@catalogo.local')
                    ? targetUser.email
                    : `@${targetUser.username}`}
                </p>
              </div>
            </div>

            <form onSubmit={handleRequestSave} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-gray-700 uppercase mb-1">Nueva Contraseña *</label>
                <div className="relative">
                  <input
                    type={showNewPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={newPassword}
                    onChange={e => setNewPassword(e.target.value)}
                    placeholder="Mínimo 6 caracteres"
                    className="w-full px-4 py-2.5 pr-11 rounded-xl border border-gray-200 focus:border-orange-500 outline-none text-sm font-medium"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPassword(v => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 p-1"
                    tabIndex={-1}
                  >
                    {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 uppercase mb-1">Confirmar Nueva Contraseña *</label>
                <div className="relative">
                  <input
                    type={showConfirmPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={confirmPassword}
                    onChange={e => setConfirmPassword(e.target.value)}
                    placeholder="Repite la nueva contraseña"
                    className="w-full px-4 py-2.5 pr-11 rounded-xl border border-gray-200 focus:border-orange-500 outline-none text-sm font-medium"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword(v => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 p-1"
                    tabIndex={-1}
                  >
                    {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {confirmPassword && newPassword !== confirmPassword && (
                  <p className="text-[11px] text-red-500 font-semibold mt-1">Las contraseñas no coinciden</p>
                )}
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="submit"
                  className="flex-1 bg-orange-600 text-white py-3 rounded-2xl font-bold text-sm hover:bg-orange-700 transition-colors shadow-lg shadow-orange-100"
                >
                  Guardar Contraseña
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 bg-gray-100 text-gray-600 rounded-2xl font-bold text-sm hover:bg-gray-200 transition-colors"
                >
                  Cancelar
                </button>
              </div>
            </form>
          </>
        ) : (
          <div className="space-y-5 text-center pt-2">
            <div className="w-16 h-16 bg-amber-100 text-amber-600 rounded-3xl flex items-center justify-center mx-auto">
              <AlertTriangle className="w-8 h-8" />
            </div>
            <div className="space-y-2">
              <h3 className="text-xl font-bold text-gray-900">¿Estás seguro?</h3>
              <p className="text-sm text-gray-600 leading-relaxed">
                Al usuario <strong className="text-gray-900">{targetDisplayName}</strong> se le cambiará su clave de acceso y <strong className="text-amber-700">debe ser notificado</strong> con su nueva contraseña.
              </p>
            </div>
            <div className="bg-amber-50 border border-amber-200 rounded-2xl p-3 text-xs text-amber-900 font-medium">
              ¿Deseas confirmar el cambio de contraseña ahora?
            </div>
            <div className="flex gap-3 pt-1">
              <button
                type="button"
                disabled={isSaving}
                onClick={handleConfirmChange}
                className="flex-1 bg-orange-600 text-white py-3 rounded-2xl font-bold text-sm hover:bg-orange-700 transition-colors shadow-lg shadow-orange-100 disabled:opacity-50"
              >
                {isSaving ? 'Cambiando...' : 'Sí'}
              </button>
              <button
                type="button"
                disabled={isSaving}
                onClick={() => setShowConfirmStep(false)}
                className="flex-1 bg-gray-100 text-gray-700 py-3 rounded-2xl font-bold text-sm hover:bg-gray-200 transition-colors disabled:opacity-50"
              >
                No
              </button>
            </div>
          </div>
        )}
      </motion.div>
    </div>
  );
};

const UserModal = ({ 
  catalog, 
  user, 
  initialRole,
  onClose, 
  onSave 
}: { 
  catalog?: Catalog, 
  user?: User | null, 
  initialRole?: Role,
  onClose: () => void, 
  onSave: () => void 
}) => {
  const { user: authUser } = useAuthStore();
  const [catalogs, setCatalogs] = useState<Catalog[]>([]);
  const [formData, setFormData] = useState({
    client_type: (user?.client_type || 'persona') as 'persona' | 'empresa',
    company_name: user?.company_name || '',
    nit: user?.nit || '',
    ci_number: user?.ci_number || '',
    email: user?.email && !user.email.endsWith('@catalogo.local') ? user.email : '',
    username: user?.username || '',
    full_name: user?.full_name || '',
    gestor: user?.gestor || '',
    phone: user?.phone || '',
    province: user?.province || '',
    municipality: user?.municipality || '',
    address_detail: user?.address_detail || '',
    role: user?.role || initialRole || (catalog ? 'client' : 'user'),
    password: '',
    confirm_password: '',
    catalog_id: user?.catalog_id || catalog?.id || '',
    achievements: user?.achievements || []
  });
  const [achievementFiles, setAchievementFiles] = useState<File[]>([]);
  const [isSaving, setIsSaving] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [showPasswordConfirmDialog, setShowPasswordConfirmDialog] = useState(false);

  useEffect(() => {
    if (authUser?.role === 'superadmin') {
      dbService.getCatalogs().then(setCatalogs);
    }
  }, [authUser]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      if (formData.role === 'client') {
        if (formData.client_type === 'empresa') {
          if (!formData.company_name.trim()) {
            toast.error('El nombre de la empresa es obligatorio');
            setIsSaving(false);
            return;
          }
          if (!formData.nit.trim()) {
            toast.error('El NIT es obligatorio');
            setIsSaving(false);
            return;
          }
        } else {
          if (!formData.full_name.trim()) {
            toast.error('El nombre y apellidos es obligatorio');
            setIsSaving(false);
            return;
          }
        }
      } else {
        if (!formData.email.trim()) {
          toast.error('El correo electrónico es obligatorio');
          setIsSaving(false);
          return;
        }
        if (!user && !formData.password) {
          toast.error('La contraseña es obligatoria');
          setIsSaving(false);
          return;
        }
      }

      if (formData.password) {
        if (formData.password.length < 6) {
          toast.error('La contraseña debe tener al menos 6 caracteres');
          setIsSaving(false);
          return;
        }
        if (formData.password !== formData.confirm_password) {
          toast.error('Las contraseñas no coinciden');
          setIsSaving(false);
          return;
        }
      }

      if (user && authUser?.role === 'superadmin' && formData.password && !showPasswordConfirmDialog) {
        setShowPasswordConfirmDialog(true);
        setIsSaving(false);
        return;
      }

      if (user) {
        // Update existing profile
        const { password, confirm_password, email, ...updates } = formData;
        let finalAchievements = [...formData.achievements];
        if (achievementFiles.length > 0) {
          const uploadPromises = achievementFiles.map(file => {
            const fileName = `${user.id}-achievement-${Date.now()}-${file.name}`;
            return storageService.uploadFile('achievements', file, fileName);
          });
          const newUrls = await Promise.all(uploadPromises);
          finalAchievements = [...finalAchievements, ...newUrls];
        }

        const finalUpdates = {
          ...updates,
          client_type: formData.role === 'client' ? formData.client_type : updates.client_type,
          company_name: formData.role === 'client' ? formData.company_name.trim() : updates.company_name,
          nit: formData.role === 'client' ? formData.nit.trim() : updates.nit,
          ci_number: formData.role === 'client' ? formData.ci_number.trim() : updates.ci_number,
          gestor: formData.role === 'client' ? formData.gestor.trim() : (updates.gestor || ''),
          full_name: formData.role === 'client' && formData.client_type === 'empresa'
            ? (formData.full_name.trim() || formData.company_name.trim())
            : formData.full_name.trim(),
          email: formData.email.trim() || user.email,
          catalog_id: updates.catalog_id || null,
          achievements: finalAchievements
        };

        await dbService.updateProfile(user.id, finalUpdates);

        if (password && authUser?.role === 'superadmin') {
          await authService.adminUpdatePassword(user.id, password);
          toast.success('Usuario y contraseña actualizados. Recuerda notificar al usuario.');
        } else {
          toast.success('Usuario actualizado');
        }
      } else {
        // Register new user or client
        if (formData.role === 'client') {
          const displayName = formData.client_type === 'empresa'
            ? formData.company_name.trim()
            : formData.full_name.trim();

          const generatedUsername = formData.username.trim() || 
            displayName.toLowerCase().trim().replace(/\s+/g, '_').replace(/[^a-z0-9_]/g, '') + '_' + Math.floor(Math.random() * 1000);

          await authService.createClientUser(
            formData.email.trim(),
            '123456',
            {
              client_type: formData.client_type,
              full_name: formData.full_name.trim() || formData.company_name.trim(),
              company_name: formData.company_name.trim(),
              nit: formData.nit.trim(),
              ci_number: formData.ci_number.trim(),
              username: generatedUsername,
              gestor: formData.gestor.trim(),
              phone: formData.phone.trim(),
              province: formData.province,
              municipality: formData.municipality,
              address_detail: formData.address_detail.trim(),
              catalog_id: formData.catalog_id || catalog?.id || null,
              role: 'client',
              created_by: authUser?.id
            }
          );
          toast.success('Cliente creado con éxito');
        } else {
          await authService.register(
            formData.email.trim(),
            formData.password,
            {
              username: formData.username.trim() || formData.email.split('@')[0],
              full_name: formData.full_name.trim(),
              phone: formData.phone.trim(),
              role: formData.role,
              catalog_id: formData.catalog_id || catalog?.id || null,
              created_by: authUser?.id
            }
          );
          toast.success('Usuario creado con éxito');
        }
      }
      onSave();
      onClose();
    } catch (error: any) {
      toast.error(error.message || 'Error al guardar usuario');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-[100] p-4">
      <motion.div 
        initial={{ scale: 0.9, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        className="bg-white p-6 sm:p-8 rounded-3xl w-full max-w-md shadow-2xl overflow-y-auto max-h-[90vh]"
      >
        <h2 className="text-2xl font-bold mb-6">{user ? (formData.role === 'client' ? 'Editar Cliente' : 'Editar Usuario') : (formData.role === 'client' ? 'Nuevo Cliente' : 'Nuevo Usuario')}</h2>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-gray-700 uppercase mb-1">Rol</label>
            <select 
              className="w-full px-4 py-2.5 rounded-xl border border-gray-200 outline-none text-sm font-bold bg-gray-50 focus:bg-white focus:border-orange-500"
              value={formData.role || 'user'}
              onChange={e => setFormData({ ...formData, role: e.target.value as any })}
            >
              <option value="client">Cliente</option>
              <option value="user">Usuario</option>
              <option value="editor">Editor</option>
              <option value="admin">Administrador</option>
              {authUser?.role === 'superadmin' && <option value="superadmin">Super Admin</option>}
            </select>
          </div>

          {formData.role === 'client' ? (
            <>
              {/* Opción Cliente o Empresa */}
              <div>
                <label className="block text-xs font-bold text-gray-700 uppercase mb-1.5">Tipo de Cliente *</label>
                <div className="grid grid-cols-2 gap-2 bg-gray-100 p-1.5 rounded-2xl">
                  <button
                    type="button"
                    onClick={() => setFormData({ ...formData, client_type: 'persona' })}
                    className={`py-2 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 ${
                      formData.client_type !== 'empresa'
                        ? 'bg-white text-orange-600 shadow-sm'
                        : 'text-gray-500 hover:text-gray-900'
                    }`}
                  >
                    <UserIcon className="w-4 h-4" />
                    <span>Particular</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setFormData({ ...formData, client_type: 'empresa' })}
                    className={`py-2 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 ${
                      formData.client_type === 'empresa'
                        ? 'bg-white text-orange-600 shadow-sm'
                        : 'text-gray-500 hover:text-gray-900'
                    }`}
                  >
                    <Building className="w-4 h-4" />
                    <span>Empresa</span>
                  </button>
                </div>
              </div>

              {formData.client_type === 'empresa' ? (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-gray-700 uppercase mb-1">Nombre de la Empresa *</label>
                      <input 
                        type="text" required
                        className="w-full px-4 py-2.5 rounded-xl border border-gray-200 focus:border-orange-500 outline-none text-sm font-medium"
                        value={formData.company_name}
                        onChange={e => setFormData({ ...formData, company_name: e.target.value })}
                        placeholder="Ej. Comercializadora S.A."
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-gray-700 uppercase mb-1">NIT *</label>
                      <input 
                        type="text" required
                        className="w-full px-4 py-2.5 rounded-xl border border-gray-200 focus:border-orange-500 outline-none text-sm font-medium"
                        value={formData.nit}
                        onChange={e => setFormData({ ...formData, nit: e.target.value })}
                        placeholder="Ej. 12345678901"
                      />
                    </div>
                  </div>

                  <div className="space-y-3">
                    <div>
                      <label className="block text-xs font-bold text-gray-700 uppercase mb-1">Nombre del Contacto / Representante (Opcional)</label>
                      <input 
                        type="text"
                        className="w-full px-4 py-2.5 rounded-xl border border-gray-200 focus:border-orange-500 outline-none text-sm font-medium"
                        value={formData.full_name}
                        onChange={e => setFormData({ ...formData, full_name: e.target.value })}
                        placeholder="Nombre y Apellidos del representante..."
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-gray-700 uppercase mb-1">Carnet de Identidad del Representante (Opcional)</label>
                      <input 
                        type="text"
                        className="w-full px-4 py-2.5 rounded-xl border border-gray-200 focus:border-orange-500 outline-none text-sm font-medium"
                        value={formData.ci_number}
                        onChange={e => setFormData({ ...formData, ci_number: e.target.value })}
                        placeholder="CI del representante..."
                      />
                    </div>
                  </div>
                </>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-gray-700 uppercase mb-1">Nombre y Apellidos *</label>
                    <input 
                      type="text" required
                      className="w-full px-4 py-2.5 rounded-xl border border-gray-200 focus:border-orange-500 outline-none text-sm font-medium"
                      value={formData.full_name}
                      onChange={e => setFormData({ ...formData, full_name: e.target.value })}
                      placeholder="Ej. Juan Pérez González"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-gray-700 uppercase mb-1">Carnet de Identidad (Opcional)</label>
                    <input 
                      type="text"
                      className="w-full px-4 py-2.5 rounded-xl border border-gray-200 focus:border-orange-500 outline-none text-sm font-medium"
                      value={formData.ci_number}
                      onChange={e => setFormData({ ...formData, ci_number: e.target.value })}
                      placeholder="Número de CI..."
                    />
                  </div>
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-gray-700 uppercase mb-1">Correo (Opcional)</label>
                  <input 
                    type="email"
                    className="w-full px-4 py-2.5 rounded-xl border border-gray-200 focus:border-orange-500 outline-none text-sm font-medium"
                    value={formData.email}
                    onChange={e => setFormData({ ...formData, email: e.target.value })}
                    placeholder="correo@ejemplo.com"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700 uppercase mb-1">Teléfono (Opcional)</label>
                  <input 
                    type="tel"
                    className="w-full px-4 py-2.5 rounded-xl border border-gray-200 focus:border-orange-500 outline-none text-sm font-medium"
                    value={formData.phone}
                    onChange={e => setFormData({ ...formData, phone: e.target.value })}
                    placeholder="+53 55555555"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-gray-700 uppercase mb-1">Provincia (Opcional)</label>
                  <select 
                    className="w-full px-4 py-2.5 rounded-xl border border-gray-200 focus:border-orange-500 outline-none text-sm font-medium bg-white"
                    value={formData.province}
                    onChange={e => setFormData({ ...formData, province: e.target.value, municipality: '' })}
                  >
                    <option value="">Seleccionar Provincia...</option>
                    {CUBA_PROVINCES.map(p => (
                      <option key={p.province} value={p.province}>{p.province}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700 uppercase mb-1">Municipio (Opcional)</label>
                  <select 
                    disabled={!formData.province}
                    className="w-full px-4 py-2.5 rounded-xl border border-gray-200 focus:border-orange-500 outline-none text-sm font-medium bg-white disabled:bg-gray-100 disabled:text-gray-400"
                    value={formData.municipality}
                    onChange={e => setFormData({ ...formData, municipality: e.target.value })}
                  >
                    <option value="">Seleccionar Municipio...</option>
                    {CUBA_PROVINCES.find(p => p.province === formData.province)?.municipalities.map(m => (
                      <option key={m} value={m}>{m}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 uppercase mb-1">Dirección Detallada (Opcional)</label>
                <input 
                  type="text"
                  className="w-full px-4 py-2.5 rounded-xl border border-gray-200 focus:border-orange-500 outline-none text-sm font-medium"
                  value={formData.address_detail}
                  onChange={e => setFormData({ ...formData, address_detail: e.target.value })}
                  placeholder="Calle, número, entre calles..."
                />
              </div>

              {(catalog?.settings?.work_with_managers || !!formData.gestor) && (
                <div>
                  <label className="block text-xs font-bold text-gray-700 uppercase mb-1">Gestor (Opcional)</label>
                  <input 
                    type="text"
                    className="w-full px-4 py-2.5 rounded-xl border border-gray-200 focus:border-orange-500 outline-none text-sm font-medium"
                    value={formData.gestor}
                    onChange={e => setFormData({ ...formData, gestor: e.target.value })}
                    placeholder="Nombre del gestor comercial asignado..."
                  />
                </div>
              )}
            </>
          ) : (
            <>
              <div>
                <label className="block text-xs font-bold text-gray-700 uppercase mb-1">Nombre Completo *</label>
                <input 
                  type="text" required
                  className="w-full px-4 py-2.5 rounded-xl border border-gray-200 focus:border-orange-500 outline-none text-sm font-medium"
                  value={formData.full_name}
                  onChange={e => setFormData({ ...formData, full_name: e.target.value })}
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-700 uppercase mb-1">Usuario *</label>
                <input 
                  type="text" required
                  className="w-full px-4 py-2.5 rounded-xl border border-gray-200 focus:border-orange-500 outline-none text-sm font-medium"
                  value={formData.username}
                  onChange={e => setFormData({ ...formData, username: e.target.value })}
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-700 uppercase mb-1">Email *</label>
                <input 
                  type="email" required disabled={!!user}
                  className="w-full px-4 py-2.5 rounded-xl border border-gray-200 focus:border-orange-500 outline-none text-sm font-medium disabled:bg-gray-50"
                  value={formData.email}
                  onChange={e => setFormData({ ...formData, email: e.target.value })}
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-700 uppercase mb-1">Teléfono</label>
                <input 
                  type="tel"
                  className="w-full px-4 py-2.5 rounded-xl border border-gray-200 focus:border-orange-500 outline-none text-sm font-medium"
                  value={formData.phone}
                  onChange={e => setFormData({ ...formData, phone: e.target.value })}
                />
              </div>

              {!user && (
                <>
                  <div>
                    <label className="block text-xs font-bold text-gray-700 uppercase mb-1">Contraseña *</label>
                    <input 
                      type="password" required
                      className="w-full px-4 py-2.5 rounded-xl border border-gray-200 focus:border-orange-500 outline-none text-sm font-medium"
                      value={formData.password}
                      onChange={e => setFormData({ ...formData, password: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-gray-700 uppercase mb-1">Repetir Contraseña *</label>
                    <input 
                      type="password" required
                      className="w-full px-4 py-2.5 rounded-xl border border-gray-200 focus:border-orange-500 outline-none text-sm font-medium"
                      value={formData.confirm_password}
                      onChange={e => setFormData({ ...formData, confirm_password: e.target.value })}
                    />
                  </div>
                </>
              )}
            </>
          )}

          {user && authUser?.role === 'superadmin' && (
            <div className="pt-3 border-t border-gray-100 space-y-3">
              <div className="flex items-center gap-2">
                <Key className="w-4 h-4 text-amber-600" />
                <span className="text-xs font-bold text-gray-700 uppercase">Cambiar Contraseña (Opcional)</span>
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-600 uppercase mb-1">Nueva Contraseña</label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    minLength={6}
                    placeholder="Dejar vacío para mantener la actual"
                    className="w-full px-4 py-2.5 pr-11 rounded-xl border border-gray-200 focus:border-orange-500 outline-none text-sm font-medium"
                    value={formData.password}
                    onChange={e => {
                      setShowPasswordConfirmDialog(false);
                      setFormData({ ...formData, password: e.target.value });
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(v => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 p-1"
                    tabIndex={-1}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
              {formData.password && (
                <div>
                  <label className="block text-xs font-bold text-gray-600 uppercase mb-1">Repetir Nueva Contraseña *</label>
                  <div className="relative">
                    <input
                      type={showConfirmPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      placeholder="Repite la nueva contraseña"
                      className="w-full px-4 py-2.5 pr-11 rounded-xl border border-gray-200 focus:border-orange-500 outline-none text-sm font-medium"
                      value={formData.confirm_password}
                      onChange={e => setFormData({ ...formData, confirm_password: e.target.value })}
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword(v => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 p-1"
                      tabIndex={-1}
                    >
                      {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              )}
              {showPasswordConfirmDialog && formData.password && (
                <div className="p-4 bg-amber-50 border-2 border-amber-300 rounded-2xl space-y-3">
                  <div className="flex items-start gap-2.5">
                    <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <p className="text-xs font-extrabold text-amber-950 uppercase">Advertencia de cambio de clave</p>
                      <p className="text-xs text-amber-900 leading-relaxed">
                        Al usuario <strong>{formData.full_name || formData.username || user.email}</strong> se le cambiará la clave de acceso y <strong>debe ser notificado</strong>. ¿Estás seguro?
                      </p>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="submit"
                      disabled={isSaving}
                      className="flex-1 bg-orange-600 text-white py-2 rounded-xl font-bold text-xs hover:bg-orange-700 transition-colors disabled:opacity-50"
                    >
                      {isSaving ? 'Guardando...' : 'Sí, cambiar clave'}
                    </button>
                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={() => setShowPasswordConfirmDialog(false)}
                      className="flex-1 bg-white border border-gray-200 text-gray-700 py-2 rounded-xl font-bold text-xs hover:bg-gray-100 transition-colors"
                    >
                      No
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {authUser?.role === 'superadmin' && (formData.role === 'admin' || formData.role === 'editor') && (
            <div>
              <label className="block text-xs font-bold text-gray-700 uppercase mb-1">Catálogo Asignado</label>
              <select 
                required
                className="w-full px-4 py-2.5 rounded-xl border border-gray-200 focus:border-orange-500 outline-none text-sm font-medium bg-white"
                value={formData.catalog_id || ''}
                onChange={e => setFormData({ ...formData, catalog_id: e.target.value })}
              >
                <option value="">Seleccionar catálogo...</option>
                {catalogs.map(c => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-gray-700 uppercase mb-1">Logros / Certificados</label>
            <div className="space-y-2">
              <div className="flex flex-wrap gap-2">
                {(formData.achievements || []).map((url, i) => (
                  <div key={i} className="relative group w-16 h-16 rounded-lg overflow-hidden border">
                    <img src={getImageUrl(url, 'achievements')} className="w-full h-full object-cover" />
                    <button 
                      type="button"
                      onClick={() => setFormData({ ...formData, achievements: (formData.achievements || []).filter((_, idx) => idx !== i) })}
                      className="absolute inset-0 bg-black/50 text-white opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ))}
                <label className="w-16 h-16 rounded-lg border-2 border-dashed border-gray-200 flex items-center justify-center cursor-pointer hover:bg-gray-50 transition-colors">
                  <Plus className="w-4 h-4 text-gray-400" />
                  <input 
                    type="file" multiple accept="image/*" className="hidden"
                    onChange={e => {
                      const files = Array.from(e.target.files || []);
                      setAchievementFiles(prev => [...prev, ...files]);
                    }}
                  />
                </label>
              </div>
              {achievementFiles.length > 0 && (
                <p className="text-xs text-orange-600 font-bold">{achievementFiles.length} nuevos archivos seleccionados</p>
              )}
            </div>
          </div>

          {!showPasswordConfirmDialog && (
            <div className="flex gap-3 pt-4">
              <button 
                type="submit" 
                disabled={isSaving}
                className="flex-1 bg-orange-600 text-white py-3 rounded-2xl font-bold text-sm hover:bg-orange-700 transition-colors shadow-lg shadow-orange-100 disabled:opacity-50"
              >
                {isSaving ? 'Guardando...' : 'Guardar'}
              </button>
              <button type="button" onClick={onClose} className="px-4 bg-gray-100 text-gray-600 py-3 rounded-2xl font-bold text-sm hover:bg-gray-200 transition-colors">Cancelar</button>
            </div>
          )}
        </form>
      </motion.div>
    </div>
  );
};

const CatalogAdmin = () => {
  const { slug } = useParams();
  const decodedSlug = slug ? decodeURIComponent(slug) : '';
  const { currentCatalog, setCurrentCatalog } = useCatalogStore();
  const [catalog, setCatalog] = useState<Catalog | null>(() => {
    if (currentCatalog && (currentCatalog.slug === decodedSlug || currentCatalog.id === decodedSlug)) {
      return currentCatalog;
    }
    return decodedSlug ? getCachedCatalog(decodedSlug) : null;
  });
  const [products, setProducts] = useState<Product[]>(() => {
    const cachedBySlug = decodedSlug ? getCachedCatalogProducts(decodedSlug) : null;
    if (cachedBySlug && cachedBySlug.length > 0) return cachedBySlug;
    if (currentCatalog?.id) {
      const cachedById = getCachedCatalogProducts(currentCatalog.id);
      if (cachedById && cachedById.length > 0) return cachedById;
    }
    return [];
  });
  const [loadingProducts, setLoadingProducts] = useState<boolean>(() => {
    const cachedBySlug = decodedSlug ? getCachedCatalogProducts(decodedSlug) : null;
    if (cachedBySlug && cachedBySlug.length > 0) return false;
    if (currentCatalog?.id) {
      const cachedById = getCachedCatalogProducts(currentCatalog.id);
      if (cachedById && cachedById.length > 0) return false;
    }
    return true;
  });
  const [productsLoadError, setProductsLoadError] = useState<boolean>(false);
  const [users, setUsers] = useState<User[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [activeTab, setActiveTab] = useState<'products' | 'users' | 'settings'>('products');
  const [editingProduct, setEditingProduct] = useState<Product | null | 'new'>(null);
  const [editingUser, setEditingUser] = useState<User | null | 'new'>(null);
  const [editingUserInitialRole, setEditingUserInitialRole] = useState<Role | undefined>(undefined);
  const [convertingClient, setConvertingClient] = useState<User | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deletingType, setDeletingType] = useState<'product' | 'user' | 'order' | null>(null);
  const [adminSearchTerm, setAdminSearchTerm] = useState('');
  const [onlyActiveProducts, setOnlyActiveProducts] = useState(false);
  const [showQRGeneratorModal, setShowQRGeneratorModal] = useState(false);
  const [csvUserType, setCsvUserType] = useState<'users' | 'clients'>('users');
  const [showDeleteCatalogModal, setShowDeleteCatalogModal] = useState(false);
  const [catalogDeletionReason, setCatalogDeletionReason] = useState('');
  const [isSubmittingDeletion, setIsSubmittingDeletion] = useState(false);
  const [currencyOptionInfo, setCurrencyOptionInfo] = useState<{ title: string; description: string } | null>(null);
  const [showExpiredCatalogModal, setShowExpiredCatalogModal] = useState(false);
  const [showCatalogPlansModal, setShowCatalogPlansModal] = useState(false);
  const [plansInitialCatalog, setPlansInitialCatalog] = useState<Catalog | null>(null);
  const { user: authUser } = useAuthStore();
  const navigate = useNavigate();

  const isCatalogUserVisible = (u: User) => {
    if (isClientUser(u)) return false;
    if (!authUser) return false;
    
    // Superadmin user logged in can see all system users
    if (authUser.role === 'superadmin') return true;

    // Non-superadmins CANNOT see superadmins
    const uRole = (u.role || '').toLowerCase();
    if (uRole === 'superadmin') return false;

    // Users created by this catalog admin/editor
    if (u.created_by && u.created_by === authUser.id) return true;

    // Users with admin or editor permissions for this catalog
    if (['admin', 'editor'].includes(uRole) && u.catalog_id === catalog?.id) {
      return true;
    }

    return false;
  };

  const exportUsersOrClientsToCSV = () => {
    if (csvUserType === 'users') {
      const systemUsers = users.filter(isCatalogUserVisible);
      if (systemUsers.length === 0) {
        toast.info('No hay usuarios de sistema para exportar');
        return;
      }
      const headers = ['ID', 'Nombre Completo', 'Usuario', 'Email', 'Rol', 'Teléfono'];
      const rows = systemUsers.map(u => [
        u.id,
        (u.full_name || '').replace(/;/g, ','),
        (u.username || '').replace(/;/g, ','),
        (u.email && !u.email.endsWith('@catalogo.local') ? u.email : '').replace(/;/g, ','),
        u.role || 'editor',
        (u.phone || '').replace(/;/g, ',')
      ]);

      const csvContent = '\uFEFF' + [
        headers.join(';'),
        ...rows.map(r => r.join(';'))
      ].join('\n');

      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const link = document.createElement('a');
      const url = URL.createObjectURL(blob);
      link.setAttribute('href', url);
      link.setAttribute('download', `usuarios_${catalog?.slug || 'catalogo'}_${new Date().toISOString().split('T')[0]}.csv`);
      link.style.visibility = 'hidden';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      toast.success(`Exportados ${systemUsers.length} usuarios`);
    } else {
      const clientUsers = users.filter(u => isClientUser(u));
      if (clientUsers.length === 0) {
        toast.info('No hay clientes para exportar');
        return;
      }
      const headers = ['ID', 'Tipo', 'Nombre Completo / Empresa', 'NIT', 'Carnet de Identidad', 'Teléfono', 'Email', 'Provincia', 'Municipio', 'Dirección'];
      const rows = clientUsers.map(c => {
        const isEmpresa = c.client_type === 'empresa' || !!c.company_name;
        const nameVal = isEmpresa ? (c.company_name || c.full_name || '') : (c.full_name || c.username || '');
        return [
          c.id,
          c.client_type || (isEmpresa ? 'empresa' : 'persona'),
          nameVal.replace(/;/g, ','),
          (c.nit || '').replace(/;/g, ','),
          (c.ci_number || '').replace(/;/g, ','),
          (c.phone || '').replace(/;/g, ','),
          (c.email && !c.email.endsWith('@catalogo.local') ? c.email : '').replace(/;/g, ','),
          (c.province || '').replace(/;/g, ','),
          (c.municipality || '').replace(/;/g, ','),
          (c.address_detail || '').replace(/;/g, ',')
        ];
      });

      const csvContent = '\uFEFF' + [
        headers.join(';'),
        ...rows.map(r => r.join(';'))
      ].join('\n');

      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const link = document.createElement('a');
      const url = URL.createObjectURL(blob);
      link.setAttribute('href', url);
      link.setAttribute('download', `clientes_${catalog?.slug || 'catalogo'}_${new Date().toISOString().split('T')[0]}.csv`);
      link.style.visibility = 'hidden';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      toast.success(`Exportados ${clientUsers.length} clientes`);
    }
  };

  const importUsersOrClientsFromCSV = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !catalog) return;

    const reader = new FileReader();
    reader.onload = async (event) => {
      const text = event.target?.result as string;
      const lines = text.split(/\r?\n/);
      if (lines.length <= 1) {
        toast.error('El archivo CSV está vacío');
        return;
      }

      let createdCount = 0;
      let updatedCount = 0;
      let errorCount = 0;

      if (csvUserType === 'users') {
        for (let i = 1; i < lines.length; i++) {
          const line = lines[i].trim();
          if (!line) continue;
          const values = line.split(';').map(v => v.trim());
          const full_name = values[1] || '';
          const username = values[2] || '';
          const email = values[3] || '';
          const roleVal = values[4] || '';
          const phone = values[5] || '';

          if (!full_name && !username && !email) continue;

          const targetName = (full_name || username).trim().toLowerCase();

          const existingUser = users.find(u => {
            if (values[0] && u.id === values[0]) return true;
            if (targetName) {
              const fn = (u.full_name || '').trim().toLowerCase();
              const un = (u.username || '').trim().toLowerCase();
              if (fn === targetName || un === targetName) return true;
            }
            if (email && u.email && u.email.toLowerCase() === email.toLowerCase()) return true;
            return false;
          });

          if (existingUser) {
            try {
              const updatesToApply: any = {};
              if (full_name && full_name !== existingUser.full_name) updatesToApply.full_name = full_name;
              if (username && username !== existingUser.username) updatesToApply.username = username;
              if (email && email !== existingUser.email) updatesToApply.email = email;
              if (phone && phone !== existingUser.phone) updatesToApply.phone = phone;
              if (roleVal) {
                const normRole = roleVal.toLowerCase();
                if (['admin', 'editor', 'user', 'superadmin', 'client'].includes(normRole) && normRole !== existingUser.role) {
                  updatesToApply.role = normRole as Role;
                }
              }

              if (Object.keys(updatesToApply).length > 0) {
                await dbService.updateProfile(existingUser.id, updatesToApply);
                updatedCount++;
              }
            } catch (err) {
              errorCount++;
            }
          } else {
            try {
              const customId = (values[0] && values[0].trim()) ? values[0].trim() : undefined;
              const targetEmail = email || `${username || 'user_' + Date.now()}@catalogo.local`;
              const genUsername = username || (full_name ? full_name.toLowerCase().replace(/\s+/g, '_').replace(/[^a-z0-9_]/g, '') : targetEmail.split('@')[0]);
              const role = (roleVal && ['admin', 'editor', 'superadmin', 'user'].includes(roleVal.toLowerCase()))
                ? (roleVal.toLowerCase() as Role)
                : 'editor';

              await authService.register(
                targetEmail,
                '123456',
                {
                  id: customId,
                  username: genUsername,
                  full_name: full_name || genUsername,
                  phone,
                  role,
                  catalog_id: catalog.id,
                  created_by: authUser?.id
                }
              );
              createdCount++;
            } catch (err) {
              errorCount++;
            }
          }
        }
        refreshData();
        toast.success(`Usuarios importados: ${createdCount} creados, ${updatedCount} actualizados.${errorCount > 0 ? ` (${errorCount} errores)` : ''}`);
      } else {
        for (let i = 1; i < lines.length; i++) {
          const line = lines[i].trim();
          if (!line) continue;
          const values = line.split(';').map(v => v.trim());

          const client_type = (values[1] || '').toLowerCase() === 'empresa' ? 'empresa' : 'persona';
          const nameOrCompany = values[2] || '';
          const nit = values[3] || '';
          const ci_number = values[4] || '';
          const phone = values[5] || '';
          const email = values[6] || '';
          const province = values[7] || '';
          const municipality = values[8] || '';
          const address_detail = values[9] || '';

          if (!nameOrCompany && !nit && !ci_number && !phone && !email) continue;

          const targetName = nameOrCompany.trim().toLowerCase();

          const existingClient = users.find(u => {
            if (values[0] && u.id === values[0]) return true;
            if (targetName) {
              const cn = (u.company_name || '').trim().toLowerCase();
              const fn = (u.full_name || '').trim().toLowerCase();
              const un = (u.username || '').trim().toLowerCase();
              if (cn === targetName || fn === targetName || un === targetName) return true;
            }
            if (ci_number && u.ci_number && u.ci_number === ci_number) return true;
            if (nit && u.nit && u.nit === nit) return true;
            if (email && u.email && u.email.toLowerCase() === email.toLowerCase()) return true;
            return false;
          });

          if (existingClient) {
            try {
              const updatesToApply: any = {};
              if (values[1] && client_type !== existingClient.client_type) updatesToApply.client_type = client_type;
              if (nameOrCompany) {
                if (client_type === 'empresa') {
                  if (nameOrCompany !== existingClient.company_name) updatesToApply.company_name = nameOrCompany;
                  if (!existingClient.full_name) updatesToApply.full_name = nameOrCompany;
                } else {
                  if (nameOrCompany !== existingClient.full_name) updatesToApply.full_name = nameOrCompany;
                }
              }
              if (nit && nit !== existingClient.nit) updatesToApply.nit = nit;
              if (ci_number && ci_number !== existingClient.ci_number) updatesToApply.ci_number = ci_number;
              if (phone && phone !== existingClient.phone) updatesToApply.phone = phone;
              if (email && email !== existingClient.email) updatesToApply.email = email;
              if (province && province !== existingClient.province) updatesToApply.province = province;
              if (municipality && municipality !== existingClient.municipality) updatesToApply.municipality = municipality;
              if (address_detail && address_detail !== existingClient.address_detail) updatesToApply.address_detail = address_detail;

              if (Object.keys(updatesToApply).length > 0) {
                await dbService.updateProfile(existingClient.id, updatesToApply);
                updatedCount++;
              }
            } catch (err) {
              errorCount++;
            }
          } else {
            try {
              const customId = (values[0] && values[0].trim()) ? values[0].trim() : undefined;
              const company_name = client_type === 'empresa' ? nameOrCompany : '';
              const full_name = nameOrCompany;
              const displayName = company_name || full_name || 'Cliente';
              const generatedUsername = displayName.toLowerCase().replace(/\s+/g, '_').replace(/[^a-z0-9_]/g, '') + '_' + Math.floor(Math.random() * 10000);
              const targetEmail = email || `${generatedUsername}@catalogo.local`;

              await authService.createClientUser(
                targetEmail,
                '123456',
                {
                  id: customId,
                  client_type,
                  full_name,
                  company_name,
                  nit,
                  ci_number,
                  username: generatedUsername,
                  phone,
                  province,
                  municipality,
                  address_detail,
                  catalog_id: catalog.id,
                  role: 'client',
                  created_by: authUser?.id
                }
              );
              createdCount++;
            } catch (err) {
              errorCount++;
            }
          }
        }
        refreshData();
        toast.success(`Clientes importados: ${createdCount} creados, ${updatedCount} actualizados.${errorCount > 0 ? ` (${errorCount} errores)` : ''}`);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const refreshData = async (isInitial = false) => {
    if (!catalog?.id) return;
    if (isInitial && products.length === 0) {
      setLoadingProducts(true);
    }
    setProductsLoadError(false);

    const targetCatalogId = catalog.id;
    const targetSlug = catalog.slug || decodedSlug;

    // Cargar productos de inmediato sin esperar a usuarios ni pedidos
    const productsPromise = dbService.getProducts(targetCatalogId)
      .then((productsData) => {
        if (Array.isArray(productsData)) {
          const now = new Date();
          const fourteenDaysAgo = new Date(now.getTime() - 14 * 24 * 60 * 60 * 1000);

          const productsToDeactivate = productsData.filter(p =>
            p.is_active &&
            p.classification === 'out' &&
            p.out_of_stock_at &&
            new Date(p.out_of_stock_at) < fourteenDaysAgo
          );

          const finalList = productsToDeactivate.length > 0
            ? productsData.map(p =>
                productsToDeactivate.some(d => d.id === p.id)
                  ? { ...p, is_active: false }
                  : p
              )
            : productsData;

          setProducts(finalList);
          if (targetSlug) {
            saveCachedCatalogProducts(targetCatalogId, targetSlug, finalList);
          }

          if (productsToDeactivate.length > 0) {
            // Desactivar en segundo plano sin bloquear la UI
            void Promise.all(
              productsToDeactivate.map(p => dbService.updateProduct(p.id, { is_active: false }))
            ).catch(() => {});
          }
        } else if (products.length === 0) {
          setProductsLoadError(true);
        }
      })
      .catch((error) => {
        console.warn('Error al cargar productos en panel administrativo:', error);
        if (products.length === 0) {
          setProductsLoadError(true);
        }
      })
      .finally(() => {
        setLoadingProducts(false);
      });

    // Cargar usuarios y pedidos en paralelo sin frenar la tabla de productos
    const usersPromise = dbService.getUsers(targetCatalogId)
      .then((usersData) => {
        if (Array.isArray(usersData)) setUsers(usersData);
      })
      .catch(() => {});

    const ordersPromise = dbService.getOrders(targetCatalogId)
      .then((ordersData) => {
        if (Array.isArray(ordersData)) setOrders(ordersData);
      })
      .catch(() => {});

    await Promise.all([productsPromise, usersPromise, ordersPromise]);
  };

  const refreshOrdersOnly = async () => {
    if (!catalog?.id) return;
    try {
      const ordersData = await dbService.getOrders(catalog.id);
      if (Array.isArray(ordersData)) {
        setOrders(ordersData);
      }
    } catch {
      // Ignorar errores de sondeo en segundo plano
    }
  };

  const exportToCSV = () => {
    if (products.length === 0) return;
    
    const headers = ['ID', 'Código', 'Nombre', 'Descripción', 'Precio CUP', 'Precio Ref', 'Clasificación', 'Activo', 'Cant. Mínima', 'Cant. por Caja', 'Agotado Desde', 'Fotos'];
    const rows = products.map(p => [
      p.id,
      p.code || '',
      p.name,
      (p.description || '').replace(/;/g, ','),
      p.cup_price,
      p.ref_price,
      p.classification || 'normal',
      p.is_active ? 'SÍ' : 'NO',
      p.min_wholesale_qty || 1,
      p.units_per_box || '',
      p.out_of_stock_at || '',
      (p.photos || []).map(f => getImageUrl(f, 'products')).join('|')
    ]);

    const csvContent = [
      headers.join(';'),
      ...rows.map(r => r.join(';'))
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    link.setAttribute('download', `productos_${catalog?.slug}_${new Date().toISOString().split('T')[0]}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const importFromCSV = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !catalog) return;
    if (getCatalogActivationInfo(catalog).isExpired) {
      e.target.value = '';
      setShowExpiredCatalogModal(true);
      return;
    }

    const reader = new FileReader();
    reader.onload = async (event) => {
      const text = event.target?.result as string;
      const lines = text.split('\n');
      const headers = lines[0].split(';');
      
      const newProducts = [];
      let skipped = 0;

      for (let i = 1; i < lines.length; i++) {
        if (!lines[i].trim()) continue;
        const values = lines[i].split(';');
        const name = values[2];
        const code = values[1];

        // Skip if name or code already exists
        const exists = products.find(p => p.name === name || (code && p.code === code));
        if (exists) {
          skipped++;
          continue;
        }

        newProducts.push({
          catalog_id: catalog.id,
          code: values[1] || null,
          name: values[2],
          description: values[3] || '',
          cup_price: parseFloat(values[4]) || 0,
          ref_price: parseFloat(values[5]) || 0,
          classification: values[6] || 'new',
          is_active: values[7] === 'SÍ',
          min_wholesale_qty: parseInt(values[8]) || 1,
          units_per_box: values[9] ? (parseInt(values[9]) || undefined) : undefined,
          out_of_stock_at: values[6] === 'out' ? new Date().toISOString() : null,
          photos: values[11] ? values[11].split('|').map(url => {
            return url.split('/').pop() || url;
          }) : []
        });
      }

      if (newProducts.length > 0) {
        try {
          await Promise.all(newProducts.map(p => dbService.createProduct(p)));
          refreshData();
          toast.success(`Importados ${newProducts.length} productos. Omitidos ${skipped} duplicados.`);
        } catch (error) {
          toast.error('Error al importar productos');
        }
      } else {
        toast.info(`No se encontraron productos nuevos. Omitidos ${skipped} duplicados.`);
      }
    };
    reader.readAsText(file);
    e.target.value = ''; // Reset input
  };

  useEffect(() => {
    if (decodedSlug) {
      dbService.getCatalogBySlug(decodedSlug).then(found => {
        if (found) {
          setCatalog(found);
          setCurrentCatalog(found);
          saveCachedCatalog(decodedSlug, found);
        }
      });
    }
  }, [decodedSlug, setCurrentCatalog]);

  useEffect(() => {
    if (catalog?.id) {
      refreshData(true);
      const unsubscribe = dbService.subscribeToOrders(refreshOrdersOnly);
      const interval = setInterval(refreshOrdersOnly, 15000);
      return () => {
        unsubscribe();
        clearInterval(interval);
      };
    }
  }, [catalog?.id]);

  useEffect(() => {
    if (catalog) {
      setCurrentCatalog(catalog);
    }
  }, [catalog, setCurrentCatalog]);

  const [localExchangeRate, setLocalExchangeRate] = useState(0);
  const [marginInput, setMarginInput] = useState<string>('0');

  useEffect(() => {
    if (catalog) {
      setLocalExchangeRate(catalog.exchange_rate);
      setMarginInput(catalog.settings?.exchange_rate_margin !== undefined ? String(catalog.settings.exchange_rate_margin) : '0');
    }
  }, [catalog?.exchange_rate, catalog?.settings?.exchange_rate_margin]);

  if (!catalog) return <div>Cargando...</div>;

  const isDeletedCatalog = Boolean(catalog.is_deleted || catalog.settings?.is_deleted);
  if (isDeletedCatalog) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white rounded-3xl p-8 text-center shadow-lg border border-red-200 space-y-5">
          <div className="w-16 h-16 bg-red-100 text-red-600 rounded-3xl flex items-center justify-center mx-auto shadow-sm">
            <Trash2 className="w-8 h-8" />
          </div>
          <div>
            <h2 className="text-xl font-black text-gray-900">Catálogo Desactivado / Eliminado</h2>
            <p className="text-xs text-red-600 font-bold mt-1 uppercase tracking-wider">Acceso a Administración Bloqueado</p>
          </div>
          <p className="text-sm text-gray-600 leading-relaxed">
            Este catálogo se encuentra en proceso de eliminación y ha sido desactivado. Ni los administradores, ni editores, ni el súperadministrador pueden ingresar a la administración de este catálogo.
          </p>
          {catalog.settings?.deletion_reason && (
            <div className="p-3.5 bg-red-50/60 rounded-2xl text-left border border-red-100 text-xs text-gray-700">
              <span className="font-bold block text-red-900 mb-1">Motivo expuesto:</span>
              <p className="italic">"{catalog.settings.deletion_reason}"</p>
            </div>
          )}
          {catalog.settings?.deleted_at && (
            <p className="text-[11px] text-gray-400">
              Desactivado el: {new Date(catalog.settings.deleted_at).toLocaleString('es-ES')}
            </p>
          )}
          <button
            onClick={() => navigate('/')}
            className="w-full bg-orange-600 text-white font-bold py-3 px-4 rounded-xl hover:bg-orange-700 transition shadow-md"
          >
            Volver al Inicio
          </button>
        </div>
      </div>
    );
  }

  if (authUser?.catalog_id !== catalog.id && authUser?.role !== 'superadmin') {
    return <div className="p-8 text-center">No tienes acceso a esta administración.</div>;
  }

  const updateSettings = async (newSettings: Partial<Catalog['settings']>) => {
    try {
      const updated = await dbService.updateCatalog(catalog!.id, {
        settings: { ...catalog!.settings, ...newSettings }
      });
      setCatalog(updated);
      setCurrentCatalog(updated);
      toast.success('Configuración guardada');
    } catch (error) {
      toast.error('Error al guardar configuración');
    }
  };

  const deleteProduct = async (id: string) => {
    try {
      await dbService.deleteProduct(id);
      setProducts(products.filter(p => p.id !== id));
      toast.success('Producto eliminado');
      setDeletingId(null);
      setDeletingType(null);
    } catch (error) {
      toast.error('Error al eliminar producto');
    }
  };

  const deleteUser = async (id: string) => {
    try {
      await dbService.deleteUser(id);
      setUsers(users.filter(u => u.id !== id));
      toast.success('Usuario eliminado');
      setDeletingId(null);
      setDeletingType(null);
    } catch (error) {
      toast.error('Error al eliminar usuario');
    }
  };

  const deleteOrder = async (id: string) => {
    try {
      await dbService.deleteOrder(id);
      setOrders(orders.filter(o => o.id !== id));
      toast.success('Pedido eliminado');
      setDeletingId(null);
      setDeletingType(null);
    } catch (error) {
      toast.error('Error al eliminar pedido');
    }
  };

  const catalogActivation = getCatalogActivationInfo(catalog);
  const isCatalogExpired = catalogActivation.isExpired;

  return (
    <div className="min-h-screen bg-gray-50">
      <Navbar catalog={catalog} />
      <div className="max-w-7xl mx-auto p-4 sm:p-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between mb-8 gap-4">
          <h2 className="text-2xl sm:text-3xl font-bold text-gray-900 truncate">Panel de Control: {catalog.name}</h2>
          {authUser && (
            <button
              type="button"
              onClick={() => {
                setPlansInitialCatalog(null);
                setShowCatalogPlansModal(true);
              }}
              className={cn(
                "inline-flex items-center gap-2 px-4 py-2 rounded-2xl text-xs font-bold border transition-all shrink-0 self-start sm:self-auto shadow-xs cursor-pointer",
                isCatalogExpired
                  ? "bg-red-50 text-red-700 border-red-200 hover:bg-red-100"
                  : catalogActivation.isExpiringSoon
                    ? "bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100"
                    : "bg-white text-gray-700 border-gray-200 hover:border-orange-300 hover:text-orange-600"
              )}
            >
              {isCatalogExpired ? (
                <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
              ) : (
                <Sparkles className="w-4 h-4 text-orange-600 shrink-0" />
              )}
              <span>
                {isCatalogExpired
                  ? `Activación vencida (${catalogActivation.timeLabel}) • Activar Plan`
                  : catalogActivation.hasExpiryDate
                    ? `Plan Activo • ${catalogActivation.timeLabel}`
                    : `Planes y Vigencia`}
              </span>
            </button>
          )}
        </div>

        <div className="flex flex-col gap-6 mb-8">
          <div className="bg-white p-4 sm:px-6 sm:py-4 rounded-3xl shadow-sm flex flex-col sm:flex-row sm:items-center justify-between border border-orange-100 gap-3 sm:gap-4">
            <div className="flex items-center gap-3 sm:gap-4">
              <div className="w-10 h-10 bg-orange-100 rounded-xl flex items-center justify-center text-orange-600 shrink-0">
                <Settings className="w-5 h-5" />
              </div>
              <div>
                <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Configuración Global</p>
                <h3 className="text-base sm:text-lg font-bold text-gray-900">Tasa de Cambio REF</h3>
              </div>
            </div>
            <div className="flex items-center gap-2 sm:gap-3 w-full sm:w-auto">
              <span className="text-xs sm:text-sm font-bold text-gray-500 whitespace-nowrap shrink-0">1.00 REF =</span>
              <div className="relative flex-1 sm:w-36 min-w-[110px]">
                <input 
                  type="number" 
                  step="any"
                  value={isNaN(localExchangeRate) ? '' : localExchangeRate}
                  onChange={(e) => {
                    const val = parseFloat(e.target.value);
                    setLocalExchangeRate(isNaN(val) ? 0 : val);
                  }}
                  placeholder="0.00"
                  className="w-full pl-3.5 pr-10 py-2.5 rounded-xl border-2 border-orange-200 focus:border-orange-500 outline-none font-bold text-orange-600 text-base sm:text-lg bg-orange-50/20"
                />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-orange-400 pointer-events-none select-none">MN</span>
              </div>
              <button 
                type="button"
                onClick={async () => {
                  try {
                    const rateToSave = Number(localExchangeRate) || 0;
                    const updated = await dbService.updateCatalog(catalog.id, { exchange_rate: rateToSave });
                    if (updated) {
                      setCatalog(updated);
                      setCurrentCatalog(updated);
                    }
                    toast.success('Tasa de cambio actualizada');
                  } catch (error) {
                    toast.error('Error al actualizar tasa de cambio');
                  }
                }}
                className="shrink-0 px-4 sm:px-5 py-2.5 bg-orange-600 text-white rounded-xl font-bold hover:bg-orange-700 active:scale-95 transition-all text-sm shadow-sm"
              >
                Guardar
              </button>
            </div>
          </div>

          <div className="flex gap-4 overflow-x-auto pb-2">
            {[
              { id: 'products', label: 'Productos', icon: Package, roles: ['admin', 'editor', 'superadmin'] },
              { id: 'users', label: 'Usuarios', icon: Users, roles: ['admin', 'editor', 'superadmin'] },
              { id: 'settings', label: 'Configuración', icon: Settings, roles: ['admin', 'superadmin'] },
            ].filter(tab => tab.roles.includes(authUser?.role || '')).map(tab => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as any)}
                className={cn(
                  "flex items-center gap-2 px-6 py-3 rounded-2xl font-bold transition-all whitespace-nowrap",
                  activeTab === tab.id ? "bg-orange-600 text-white shadow-lg shadow-orange-200" : "bg-white text-gray-600 hover:bg-gray-100"
                )}
              >
                <tab.icon className="w-5 h-5" />
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="bg-white rounded-3xl shadow-sm p-4 sm:p-8 overflow-hidden">
          {activeTab === 'products' && (
            <div>
              <div className="flex flex-col sm:flex-row justify-between mb-6 gap-4">
                <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 flex-1">
                  <h3 className="text-xl font-bold whitespace-nowrap">Gestión de Productos</h3>
                  <div className="relative w-full max-w-md">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                    <input 
                      type="text"
                      placeholder="Buscar por nombre o código..."
                      value={adminSearchTerm}
                      onChange={e => setAdminSearchTerm(e.target.value)}
                      className="w-full pl-10 pr-4 py-2 rounded-xl border border-gray-200 focus:border-orange-500 outline-none text-sm"
                    />
                  </div>
                </div>
                <div className="flex items-center justify-end gap-2 sm:gap-3 shrink-0">
                  <button
                    type="button"
                    onClick={() => setOnlyActiveProducts(prev => !prev)}
                    className={`px-2.5 sm:px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1 sm:gap-1.5 transition-all border shrink-0 ${
                      onlyActiveProducts
                        ? 'bg-green-50 text-green-700 border-green-200 shadow-sm'
                        : 'bg-gray-100 text-gray-600 border-gray-200 hover:bg-gray-200'
                    }`}
                    title={onlyActiveProducts ? "Mostrando solo productos activos. Clic para ver todos" : "Clic para ver solo productos activos"}
                  >
                    <CheckCircle2 className={`w-3.5 h-3.5 ${onlyActiveProducts ? 'text-green-600' : 'text-gray-400'} shrink-0`} />
                    <span className="hidden sm:inline">Disponibles</span>
                    <span className="sm:hidden">Disp.</span>
                    {onlyActiveProducts && (
                      <span className="bg-green-600 text-white text-[10px] px-1.5 py-0.5 rounded-full font-mono">
                        {products.filter(p => p.is_active !== false && p.classification !== 'out').length}
                      </span>
                    )}
                  </button>
                  <button 
                    onClick={() => {
                      if (isCatalogExpired) {
                        setShowExpiredCatalogModal(true);
                        return;
                      }
                      setEditingProduct('new');
                    }}
                    className="bg-orange-600 text-white px-3 sm:px-4 py-2 rounded-xl font-bold flex items-center justify-center gap-1.5 sm:gap-2 hover:bg-orange-700 transition-colors text-xs sm:text-sm whitespace-nowrap shrink-0"
                  >
                    <Plus className="w-4 h-4 shrink-0" />
                    <span>Nuevo Producto</span>
                  </button>
                </div>
              </div>
              <div className="grid gap-4">
                {loadingProducts ? (
                  <div className="text-center py-16 bg-white rounded-2xl border border-gray-100 shadow-sm flex flex-col items-center justify-center gap-3">
                    <div className="w-8 h-8 border-3 border-orange-600 border-t-transparent rounded-full animate-spin"></div>
                    <div>
                      <p className="text-gray-800 font-bold text-sm">Cargando productos...</p>
                      <p className="text-gray-400 text-xs">Conectando con la base de datos</p>
                    </div>
                  </div>
                ) : productsLoadError && products.length === 0 ? (
                  <div className="text-center py-12 bg-amber-50/60 rounded-2xl border border-amber-200 p-6">
                    <AlertTriangle className="w-10 h-10 text-amber-500 mx-auto mb-3" />
                    <p className="text-amber-900 font-bold text-sm">Problema temporal de conexión al cargar los productos</p>
                    <p className="text-amber-700 text-xs mt-1 mb-4">La conexión a internet es inestable o lenta. Tus productos están seguros en el sistema.</p>
                    <button
                      type="button"
                      onClick={() => refreshData(true)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 bg-orange-600 text-white rounded-xl text-xs font-bold hover:bg-orange-700 transition shadow-sm active:scale-95"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      Reintentar Carga
                    </button>
                  </div>
                ) : products.length === 0 ? (
                  <div className="text-center py-12 bg-gray-50 rounded-2xl border-2 border-dashed border-gray-200">
                    <Package className="w-12 h-12 text-gray-300 mx-auto mb-4" />
                    <p className="text-gray-500 font-medium">No hay productos en este catálogo</p>
                    <p className="text-gray-400 text-xs mt-1">Crea tu primer producto con el botón superior para comenzar</p>
                  </div>
                ) : (
                  products
                    .filter(p => {
                      if (onlyActiveProducts && (p.is_active === false || p.classification === 'out')) {
                        return false;
                      }
                      const q = (adminSearchTerm || '').toLowerCase();
                      if (!q) return true;
                      return (
                        (p.name || '').toLowerCase().includes(q) ||
                        (p.code ? String(p.code).toLowerCase().includes(q) : false) ||
                        (Array.isArray(p.extra_codes) &&
                          p.extra_codes.some(ec => (ec.code || '').toLowerCase().includes(q)))
                      );
                    })
                    .sort((a, b) => (a.code || '').localeCompare(b.code || ''))
                    .map(p => (
                      <div
                        key={p.id}
                        style={{ contentVisibility: 'auto', containIntrinsicSize: '88px' }}
                        className="relative flex flex-col sm:flex-row sm:items-center justify-between p-4 border rounded-2xl hover:bg-gray-50 transition-all gap-4 group overflow-hidden"
                      >
                        {/* Interruptor de Activo en la esquina superior derecha */}
                        <div className="absolute top-2 right-2 z-10">
                          <button 
                            onClick={async (e) => {
                              e.stopPropagation();
                              const nextActive = !p.is_active;
                              setProducts(prev => prev.map(item => item.id === p.id ? { ...item, is_active: nextActive } : item));
                              try {
                                await dbService.updateProduct(p.id, { is_active: nextActive });
                                toast.success(p.is_active ? 'Producto desactivado' : 'Producto activado');
                                void refreshData();
                              } catch (error) {
                                setProducts(prev => prev.map(item => item.id === p.id ? { ...item, is_active: p.is_active } : item));
                                toast.error('Error al cambiar estado');
                              }
                            }}
                            className={cn(
                              "relative inline-flex h-4 w-7 items-center rounded-full transition-colors focus:outline-none",
                              p.is_active !== false ? "bg-orange-600" : "bg-gray-200"
                            )}
                            title={p.is_active !== false ? "Desactivar" : "Activar"}
                          >
                            <span
                              className={cn(
                                "inline-block h-2.5 w-2.5 transform rounded-full bg-white transition-transform",
                                p.is_active !== false ? "translate-x-4" : "translate-x-0.5"
                              )}
                            />
                          </button>
                        </div>

                        {/* Código del Producto (Esquina Inferior Izquierda) */}
                        {p.code && (
                          <div className="absolute bottom-2 left-2 z-10">
                            <span className="text-[9px] font-black text-gray-400 uppercase tracking-widest bg-gray-100/80 px-1.5 py-0.5 rounded-md backdrop-blur-sm border border-gray-200/50">
                              {p.code}
                            </span>
                          </div>
                        )}

                        {/* Sección Izquierda: Info */}
                        <div className="flex items-center gap-4 min-w-0 flex-1">
                          <div className="w-16 h-16 bg-gray-100 rounded-xl overflow-hidden shrink-0">
                            {p.photos && p.photos?.[0] && (
                              <img 
                                src={getImageUrl(p.photos?.[0], { width: 120, height: 120, quality: 65, format: 'webp' })} 
                                alt={p.name} 
                                loading="lazy" 
                                decoding="async" 
                                className="w-full h-full object-cover" 
                              />
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="font-bold truncate">{p.name}</p>
                            {(() => {
                              const effectiveRate = catalog.exchange_rate + (catalog.settings?.exchange_rate_margin || 0);
                              const wholesalePrice = p.custom_wholesale_price_mn || roundPrice((p.ref_price || 0) * effectiveRate);
                              const isRetailDisabled = catalog.settings?.sale_type_retail === false;
                              const displayPrice = isRetailDisabled ? wholesalePrice : p.cup_price;
                              const refExtension = catalog.settings?.show_ref_as_usd ? 'USD' : 'REF';
                              return (
                                <p className="text-sm text-gray-500 font-medium flex items-center gap-1.5 flex-wrap">
                                  <span>{formatPrice(displayPrice)}</span>
                                  {p.ref_price && p.ref_price > 0 ? (
                                    <span className="text-[11px] text-gray-500 font-bold bg-gray-100 px-1.5 py-0.5 rounded border border-gray-200">
                                      {Number(p.ref_price).toFixed(2)} {refExtension}
                                    </span>
                                  ) : null}
                                  {isRetailDisabled && (
                                    <span className="text-[10px] text-orange-600 font-bold bg-orange-50 px-1.5 py-0.5 rounded border border-orange-100">
                                      Por Mayor
                                    </span>
                                  )}
                                </p>
                              );
                            })()}
                            <div className="flex flex-wrap items-center gap-2 mt-1">
                              <span className={cn(
                                "text-[10px] font-bold px-2 py-0.5 rounded-full uppercase",
                                p.classification === 'new' ? "bg-green-100 text-green-700" :
                                p.classification === 'sale' ? "bg-red-100 text-red-700" :
                                p.classification === 'out' ? "bg-gray-100 text-gray-700" : "bg-blue-100 text-blue-700"
                              )}>
                                {p.classification === 'new' ? 'Nuevo' : 
                                 p.classification === 'sale' ? 'En Oferta' : 
                                 p.classification === 'out' ? 'Agotado' : 'Normal'}
                              </span>
                              {catalog.settings?.sale_type_wholesale !== false && (
                                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-orange-50 text-orange-700 border border-orange-200">
                                  Mín: {p.min_wholesale_qty || 1} un.
                                </span>
                              )}
                              {p.units_per_box ? (
                                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
                                  📦 {p.units_per_box} un/caja
                                </span>
                              ) : null}
                              {!p.is_active && (
                                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full uppercase bg-gray-200 text-gray-600">
                                  Inactivo
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Sección Derecha: Botones */}
                        <div className="flex items-center justify-end gap-1 shrink-0 pt-4 sm:pt-0">
                          <button 
                            onClick={() => setEditingProduct(p)}
                            className="p-2 text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                            title="Editar"
                          >
                            <Edit className="w-5 h-5" />
                          </button>
                          <button 
                            onClick={async () => {
                              if (isCatalogExpired) {
                                setShowExpiredCatalogModal(true);
                                return;
                              }
                              const { id, created_at, ...rest } = p;
                              const nextCode = getNextConsecutiveProductCode(products);
                              const newProduct = {
                                ...rest,
                                code: nextCode,
                                name: `${p.name} 2`,
                                is_active: false
                              };
                              try {
                                await dbService.createProduct(newProduct);
                                refreshData();
                                toast.success('Producto duplicado (desactivado)');
                              } catch (error) {
                                toast.error('Error al duplicar producto');
                              }
                            }}
                            className="p-2 text-orange-600 hover:bg-orange-50 rounded-lg transition-colors"
                            title="Publicar (Duplicar)"
                          >
                            <Copy className="w-5 h-5" />
                          </button>
                          <button 
                            onClick={() => {
                              setDeletingId(p.id);
                              setDeletingType('product');
                            }}
                            className="p-2 text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                            title="Eliminar"
                          >
                            <Trash2 className="w-5 h-5" />
                          </button>
                        </div>
                      </div>
                    )
                  )
                )}
              </div>

              {/* Estadísticas */}
              <div className="mt-12 grid grid-cols-2 sm:grid-cols-4 gap-4">
                <div className="bg-orange-50 p-4 rounded-2xl border border-orange-100">
                  <p className="text-xs text-orange-600 font-bold uppercase tracking-wider mb-1">En Oferta</p>
                  <p className="text-2xl font-black text-orange-900">{products.filter(p => p.classification === 'sale').length}</p>
                </div>
                <div className="bg-green-50 p-4 rounded-2xl border border-green-100">
                  <p className="text-xs text-green-600 font-bold uppercase tracking-wider mb-1">Nuevos</p>
                  <p className="text-2xl font-black text-green-900">{products.filter(p => p.classification === 'new').length}</p>
                </div>
                <div className="bg-blue-50 p-4 rounded-2xl border border-blue-100">
                  <p className="text-xs text-blue-600 font-bold uppercase tracking-wider mb-1">Disponibles</p>
                  <p className="text-2xl font-black text-blue-900">
                    {products.filter(p => p.is_active && (p.classification === 'sale' || p.classification === 'new' || p.classification === 'stock' || !p.classification)).length}
                  </p>
                </div>
                <div className="bg-gray-50 p-4 rounded-2xl border border-gray-100">
                  <p className="text-xs text-gray-600 font-bold uppercase tracking-wider mb-1">Agotados/Inactivos</p>
                  <p className="text-2xl font-black text-gray-900">
                    {products.filter(p => !p.is_active || p.classification === 'out').length}
                  </p>
                </div>
              </div>

              {/* Botones de Import/Export */}
              <div className="mt-8 flex flex-wrap gap-4 border-t pt-8">
                <button 
                  type="button"
                  onClick={() => setShowQRGeneratorModal(true)}
                  className="flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded-xl font-bold hover:bg-indigo-700 transition-colors shadow-xs"
                  title="Generar hoja de códigos QR en PDF"
                >
                  <QrCode className="w-4 h-4" /> Generar QR
                </button>
                <button 
                  onClick={exportToCSV}
                  className="flex items-center gap-2 px-4 py-2 bg-gray-100 text-gray-700 rounded-xl font-bold hover:bg-gray-200 transition-colors"
                >
                  <Download className="w-4 h-4" /> Exportar CSV (;)
                </button>
                <label className="flex items-center gap-2 px-4 py-2 bg-gray-100 text-gray-700 rounded-xl font-bold hover:bg-gray-200 transition-colors cursor-pointer">
                  <UploadIcon className="w-4 h-4" /> Importar CSV (;)
                  <input type="file" accept=".csv" className="hidden" onChange={importFromCSV} />
                </label>
              </div>
            </div>
          )}

          {activeTab === 'users' && (
            <div>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
                <div>
                  <h3 className="text-xl font-bold text-gray-900">Usuarios del Catálogo</h3>
                  <p className="text-xs text-gray-500">Administradores, editores y usuarios creados por usted o pertenecientes al catálogo</p>
                </div>
                <button 
                  onClick={() => {
                    setEditingUserInitialRole('editor');
                    setEditingUser('new');
                  }}
                  className="bg-orange-600 text-white px-4 py-2 rounded-xl font-bold text-xs sm:text-sm flex items-center gap-2 hover:bg-orange-700 transition-colors shadow-sm self-start sm:self-auto"
                >
                  <Plus className="w-4 h-4" /> Nuevo Usuario
                </button>
              </div>

              <div className="grid gap-3 mb-10">
                {users.filter(isCatalogUserVisible).length === 0 ? (
                  <p className="text-sm text-gray-400 py-6 text-center bg-gray-50 rounded-2xl border border-dashed">No hay usuarios de sistema registrados</p>
                ) : (
                  users.filter(isCatalogUserVisible).map(u => (
                    <div key={u.id} className="flex flex-col sm:flex-row sm:items-center justify-between p-3.5 sm:p-4 border border-gray-200/80 rounded-2xl hover:bg-gray-50/80 transition-colors gap-3 min-w-0 w-full overflow-hidden">
                      <div className="flex items-center gap-3 min-w-0 flex-1 w-full">
                        <div className="w-10 h-10 rounded-full bg-orange-100 text-orange-600 font-bold flex items-center justify-center shrink-0 text-sm">
                          {(u.full_name || u.username || u.email)?.[0]?.toUpperCase() || '?'}
                        </div>
                        <div className="min-w-0 flex-1 w-full">
                          <div className="flex items-center gap-2 flex-wrap min-w-0">
                            <p className="font-bold text-sm text-gray-900 truncate max-w-full">{u.full_name || u.username}</p>
                            <span className="px-2 py-0.5 bg-orange-50 text-orange-700 text-[10px] font-extrabold uppercase rounded-md border border-orange-100 shrink-0">
                              {u.role}
                            </span>
                          </div>
                          <p className="text-xs text-gray-500 truncate max-w-full">{u.email && !u.email.endsWith('@catalogo.local') ? u.email : `@${u.username}`}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0 justify-end w-full sm:w-auto pt-2 sm:pt-0 border-t border-gray-100 sm:border-t-0">
                        <button 
                          onClick={() => setEditingUser(u)}
                          className="p-2 text-blue-600 hover:bg-blue-50 rounded-xl transition-colors"
                          title="Editar"
                        >
                          <Edit className="w-4 h-4" />
                        </button>
                        <button 
                          onClick={() => {
                            setDeletingId(u.id);
                            setDeletingType('user');
                          }}
                          className="p-2 text-red-600 hover:bg-red-50 rounded-xl transition-colors"
                          title="Eliminar"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>

              {/* Category: Clientes */}
              <div className="border-t border-gray-200 pt-8 mt-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
                  <div>
                    <div className="flex items-center gap-2">
                      <div className="w-8 h-8 bg-blue-100 text-blue-600 rounded-xl flex items-center justify-center font-bold">
                        <Users className="w-4 h-4" />
                      </div>
                      <h3 className="text-xl font-bold text-gray-900">Clientes</h3>
                    </div>
                    <p className="text-xs text-gray-500 mt-1">Clientes de compras registrados para este catálogo</p>
                  </div>
                  <button 
                    onClick={() => {
                      setEditingUserInitialRole('client');
                      setEditingUser('new');
                    }}
                    className="bg-blue-600 text-white px-4 py-2 rounded-xl font-bold text-xs sm:text-sm flex items-center gap-2 hover:bg-blue-700 transition-colors shadow-sm self-start sm:self-auto"
                  >
                    <Plus className="w-4 h-4" /> Nuevo Cliente
                  </button>
                </div>

                <div className="grid gap-3">
                  {users.filter(u => isClientUser(u)).length === 0 ? (
                    <div className="text-center py-8 bg-gray-50 rounded-2xl border border-dashed border-gray-200">
                      <p className="text-sm text-gray-400">No hay clientes registrados en esta categoría aún.</p>
                    </div>
                  ) : (
                    users.filter(u => isClientUser(u)).map(client => {
                      const isEmpresa = client.client_type === 'empresa' || !!client.company_name;
                      const displayName = isEmpresa ? (client.company_name || client.full_name) : (client.full_name || 'Sin nombre');
                      return (
                        <div key={client.id} className="flex flex-col sm:flex-row sm:items-center justify-between p-3.5 sm:p-4 bg-blue-50/30 border border-blue-100 rounded-2xl hover:bg-blue-50/60 transition-colors gap-3 sm:gap-4 min-w-0 w-full overflow-hidden">
                          <div className="flex items-start sm:items-center gap-3 min-w-0 flex-1 w-full">
                            <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-blue-100 text-blue-700 font-bold flex items-center justify-center shrink-0 text-sm sm:text-base shadow-xs mt-0.5 sm:mt-0">
                              {displayName?.[0]?.toUpperCase() || '?'}
                            </div>
                            <div className="min-w-0 flex-1 w-full">
                              <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap min-w-0">
                                <p className="font-bold text-sm text-gray-900 truncate max-w-full">{displayName}</p>
                                {isEmpresa ? (
                                  <span className="px-2 py-0.5 bg-purple-100 text-purple-800 text-[10px] font-bold rounded-md shrink-0">
                                    EMPRESA {client.nit ? `• NIT: ${client.nit}` : ''}
                                  </span>
                                ) : (
                                  client.ci_number ? (
                                    <span className="px-2 py-0.5 bg-blue-100 text-blue-800 text-[10px] font-bold rounded-md shrink-0">
                                      CI: {client.ci_number}
                                    </span>
                                  ) : (
                                    <span className="px-2 py-0.5 bg-blue-100 text-blue-800 text-[10px] font-bold rounded-md shrink-0">
                                      CLIENTE
                                    </span>
                                  )
                                )}
                              </div>
                              {isEmpresa && client.full_name && client.full_name !== client.company_name && (
                                <p className="text-xs text-gray-600 truncate mt-0.5">Contacto: {client.full_name}</p>
                              )}
                              <div className="flex items-center gap-x-3 gap-y-1 text-xs text-gray-500 flex-wrap mt-1 min-w-0">
                                {client.phone && <span className="truncate max-w-full">📞 {client.phone}</span>}
                                {client.email && !client.email.endsWith('@catalogo.local') && <span className="truncate max-w-full">✉️ {client.email}</span>}
                                {(client.province || client.municipality) && (
                                  <span className="flex items-center gap-1 text-gray-600 truncate max-w-full">
                                    <MapPin className="w-3.5 h-3.5 text-orange-500 shrink-0" />
                                    {client.municipality ? `${client.municipality}, ` : ''}{client.province}
                                  </span>
                                )}
                                {client.gestor && (
                                  <span className="px-2 py-0.5 bg-emerald-100 text-emerald-800 text-[10px] font-bold rounded-md shrink-0">
                                    GESTOR: {client.gestor}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0 w-full sm:w-auto pt-2.5 sm:pt-0 border-t border-blue-100/60 sm:border-t-0">
                            <button 
                              onClick={() => setConvertingClient(client)}
                              className="px-2.5 py-1.5 bg-orange-600 hover:bg-orange-700 text-white rounded-xl text-xs font-bold transition-colors flex items-center gap-1 shadow-xs shrink-0"
                              title="Cambiar rol a Usuario"
                            >
                              <UserCheck className="w-3.5 h-3.5" />
                              <span className="text-[11px] sm:text-xs">Cambiar rol a Usuario</span>
                            </button>
                            <div className="flex items-center gap-1 shrink-0">
                              <button 
                                onClick={() => setEditingUser(client)}
                                className="p-2 text-blue-600 hover:bg-blue-100/60 rounded-xl transition-colors"
                                title="Editar cliente"
                              >
                                <Edit className="w-4 h-4" />
                              </button>
                              <button 
                                onClick={() => {
                                  setDeletingId(client.id);
                                  setDeletingType('user');
                                }}
                                className="p-2 text-red-600 hover:bg-red-100/60 rounded-xl transition-colors"
                                title="Eliminar cliente"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Exportar e Importar CSV para Usuarios y Clientes */}
              <div className="mt-8 pt-6 border-t border-gray-200 flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-2 bg-gray-50 border border-gray-200 px-3.5 py-2 rounded-xl">
                  <span className="text-xs font-bold text-gray-700">Exportar/Importar:</span>
                  <select
                    value={csvUserType}
                    onChange={(e) => setCsvUserType(e.target.value as 'users' | 'clients')}
                    className="bg-transparent text-xs font-extrabold text-orange-600 focus:outline-none cursor-pointer"
                  >
                    <option value="users">Usuarios</option>
                    <option value="clients">Clientes</option>
                  </select>
                </div>

                <button
                  type="button"
                  onClick={exportUsersOrClientsToCSV}
                  className="flex items-center gap-2 px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-800 rounded-xl font-bold text-xs sm:text-sm transition-colors shadow-xs"
                >
                  <Download className="w-4 h-4" /> Exportar CSV (;)
                </button>

                <label className="flex items-center gap-2 px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-800 rounded-xl font-bold text-xs sm:text-sm transition-colors cursor-pointer shadow-xs">
                  <UploadIcon className="w-4 h-4" /> Importar CSV (;)
                  <input type="file" accept=".csv" className="hidden" onChange={importUsersOrClientsFromCSV} />
                </label>
              </div>
            </div>
          )}

          {activeTab === 'settings' && (
            <div className="max-w-2xl space-y-8">
              <h3 className="text-xl font-bold">Configuración del Catálogo</h3>
              
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium mb-2">Nombre del Catálogo</label>
                  <div className="flex gap-2">
                    <input 
                      type="text" 
                      value={catalog.name || ''}
                      onChange={e => setCatalog({ ...catalog, name: e.target.value })}
                      className="flex-1 px-4 py-2 rounded-xl border-2 border-orange-100 focus:border-orange-500 outline-none font-bold"
                    />
                    <button 
                      onClick={async () => {
                        try {
                          const updated = await dbService.updateCatalog(catalog.id, { name: catalog.name });
                          setCatalog(updated);
                          toast.success('Nombre actualizado');
                        } catch (error) {
                          toast.error('Error al actualizar nombre');
                        }
                      }}
                      className="px-6 py-2 bg-orange-600 text-white rounded-xl font-bold hover:bg-orange-700 transition-colors"
                    >
                      Guardar
                    </button>
                  </div>
                </div>
              </div>

              {/* Tipo de Venta Configuration */}
              <div className="pt-4 border-t border-gray-100">
                <h3 className="text-xl font-bold mb-1">Tipo de Venta</h3>
                <p className="text-xs text-gray-500 mb-4">
                  Configura los tipos de venta disponibles en el catálogo. Si desmarcas una opción, se ocultarán todas las opciones y precios correspondientes.
                </p>
                
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Switch Venta Mayorista */}
                  <div className="flex items-center justify-between p-4 bg-gray-50 rounded-2xl border border-gray-100">
                    <div>
                      <p className="font-bold text-sm text-gray-900">Venta Mayorista</p>
                      <p className="text-xs text-gray-500">Muestra precios por mayor y REF</p>
                    </div>
                    <button 
                      type="button"
                      onClick={() => {
                        const nextVal = catalog.settings?.sale_type_wholesale === false ? true : false;
                        updateSettings({ sale_type_wholesale: nextVal });
                      }}
                      className={cn(
                        "relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none shrink-0",
                        catalog.settings?.sale_type_wholesale !== false ? "bg-orange-600" : "bg-gray-300"
                      )}
                    >
                      <span 
                        className={cn(
                          "inline-block h-4 w-4 transform rounded-full bg-white transition-transform shadow-md",
                          catalog.settings?.sale_type_wholesale !== false ? "translate-x-6" : "translate-x-1"
                        )}
                      />
                    </button>
                  </div>

                  {/* Switch Venta Minorista */}
                  <div className="flex items-center justify-between p-4 bg-gray-50 rounded-2xl border border-gray-100">
                    <div>
                      <p className="font-bold text-sm text-gray-900">Venta al por Menor</p>
                      <p className="text-xs text-gray-500">Muestra precios minoristas CUP</p>
                    </div>
                    <button 
                      type="button"
                      onClick={() => {
                        const nextVal = catalog.settings?.sale_type_retail === false ? true : false;
                        updateSettings({ sale_type_retail: nextVal });
                      }}
                      className={cn(
                        "relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none shrink-0",
                        catalog.settings?.sale_type_retail !== false ? "bg-orange-600" : "bg-gray-300"
                      )}
                    >
                      <span 
                        className={cn(
                          "inline-block h-4 w-4 transform rounded-full bg-white transition-transform shadow-md",
                          catalog.settings?.sale_type_retail !== false ? "translate-x-6" : "translate-x-1"
                        )}
                      />
                    </button>
                  </div>
                </div>
              </div>

              {/* Monedas para el Catálogo */}
              <div className="pt-4 border-t border-gray-100">
                <h3 className="text-xl font-bold mb-1">Monedas para el Catálogo</h3>
                <p className="text-xs text-gray-500 mb-4">
                  Configura en qué moneda se visualizan los precios de los productos en el catálogo.
                </p>

                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {[
                      { id: 'REF', label: 'REF (Referencial)', desc: 'Precios en MN con referencia REF' },
                      { id: 'MN', label: 'MN (Nacional)', desc: 'Precios únicamente en MN' },
                      { id: 'USD', label: 'USD (Dólares)', desc: 'Precios únicamente en USD' },
                    ].map((cOpt) => {
                      const isSelected = (catalog.settings?.catalog_currency || 'REF') === cOpt.id;
                      return (
                        <button
                          key={cOpt.id}
                          type="button"
                          onClick={() => updateSettings({ catalog_currency: cOpt.id as 'REF' | 'MN' | 'USD' })}
                          className={cn(
                            "p-4 rounded-2xl border text-left transition-all flex flex-col justify-between",
                            isSelected
                              ? "border-orange-500 bg-orange-50/50 shadow-xs ring-2 ring-orange-400/20"
                              : "border-gray-200 bg-white hover:border-gray-300"
                          )}
                        >
                          <div>
                            <div className="flex items-center justify-between mb-1">
                              <span className="font-bold text-sm text-gray-900">{cOpt.label}</span>
                              <span className={cn(
                                "w-4 h-4 rounded-full border-2 flex items-center justify-center",
                                isSelected ? "border-orange-600 bg-orange-600" : "border-gray-300"
                              )}>
                                {isSelected && <span className="w-1.5 h-1.5 bg-white rounded-full" />}
                              </span>
                            </div>
                            <p className="text-xs text-gray-500">{cOpt.desc}</p>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {/* Opción adicional para cuando está en REF */}
                  {(catalog.settings?.catalog_currency || 'REF') === 'REF' && (
                    <div className="space-y-2">
                      {/* Precios Exactos */}
                      <div className="w-full min-h-[52px] flex items-center justify-between gap-3 px-4 py-2.5 bg-gray-50 rounded-2xl border border-gray-100">
                        <p className="font-bold text-sm text-gray-900 truncate min-w-0">Precios Exactos</p>
                        <div className="flex items-center gap-2.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => setCurrencyOptionInfo({
                              title: 'Precios Exactos',
                              description: 'Al activar esta opción, los precios calculados en Moneda Nacional (CUP) se mostrarán con su valor exacto de hasta 2 decimales (por ejemplo: 1.243,50), en lugar de redondearse hacia arriba a múltiplos de 5 o 0.'
                            })}
                            className="w-6 h-6 rounded-full bg-gray-200/80 hover:bg-orange-100 text-gray-500 hover:text-orange-600 flex items-center justify-center transition-colors"
                            title="¿Qué hace esta opción?"
                          >
                            <Info className="w-3.5 h-3.5" />
                          </button>
                          <button 
                            type="button"
                            onClick={() => {
                              const nextVal = !catalog.settings?.exact_prices;
                              updateSettings({ exact_prices: nextVal });
                            }}
                            className={cn(
                              "relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none shrink-0",
                              catalog.settings?.exact_prices ? "bg-orange-600" : "bg-gray-300"
                            )}
                          >
                            <span 
                              className={cn(
                                "inline-block h-4 w-4 transform rounded-full bg-white transition-transform shadow-md",
                                catalog.settings?.exact_prices ? "translate-x-6" : "translate-x-1"
                              )}
                            />
                          </button>
                        </div>
                      </div>

                      {/* Mostrar precios en USD */}
                      <div className="w-full min-h-[52px] flex items-center justify-between gap-3 px-4 py-2.5 bg-gray-50 rounded-2xl border border-gray-100">
                        <p className="font-bold text-sm text-gray-900 truncate min-w-0">Mostrar precios en USD</p>
                        <div className="flex items-center gap-2.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => setCurrencyOptionInfo({
                              title: 'Mostrar precios en USD',
                              description: 'Cambia la etiqueta "REF" por "USD" en los precios del catálogo (por ejemplo: 10.00 USD en lugar de 10.00 REF) y habilita las opciones avanzadas de facturación y visualización en dólares.'
                            })}
                            className="w-6 h-6 rounded-full bg-gray-200/80 hover:bg-orange-100 text-gray-500 hover:text-orange-600 flex items-center justify-center transition-colors"
                            title="¿Qué hace esta opción?"
                          >
                            <Info className="w-3.5 h-3.5" />
                          </button>
                          <button 
                            type="button"
                            onClick={() => {
                              const nextVal = !catalog.settings?.show_ref_as_usd;
                              updateSettings({ show_ref_as_usd: nextVal });
                            }}
                            className={cn(
                              "relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none shrink-0",
                              catalog.settings?.show_ref_as_usd ? "bg-orange-600" : "bg-gray-300"
                            )}
                          >
                            <span 
                              className={cn(
                                "inline-block h-4 w-4 transform rounded-full bg-white transition-transform shadow-md",
                                catalog.settings?.show_ref_as_usd ? "translate-x-6" : "translate-x-1"
                              )}
                            />
                          </button>
                        </div>
                      </div>

                      {/* Facturas Sólo en USD (solo visible si Mostrar precios en USD está habilitado) */}
                      {catalog.settings?.show_ref_as_usd && (
                        <div className="w-full min-h-[52px] flex items-center justify-between gap-3 px-4 py-2.5 bg-orange-50/50 rounded-2xl border border-orange-100">
                          <p className="font-bold text-sm text-gray-900 truncate min-w-0">Facturas Sólo en USD</p>
                          <div className="flex items-center gap-2.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => setCurrencyOptionInfo({
                                title: 'Facturas Sólo en USD',
                                description: 'Todas las facturas mostrarán el precio unitario, el importe de cada producto y el total general únicamente en USD (sin las líneas de Total USD y Total MN). Además, al exportar pedidos a AxisPos, el precio se exportará en USD exacto sin redondear.'
                              })}
                              className="w-6 h-6 rounded-full bg-orange-100 hover:bg-orange-200 text-orange-600 flex items-center justify-center transition-colors"
                              title="¿Qué hace esta opción?"
                            >
                              <Info className="w-3.5 h-3.5" />
                            </button>
                            <button 
                              type="button"
                              onClick={() => {
                                const nextVal = !catalog.settings?.invoices_only_usd;
                                updateSettings({ invoices_only_usd: nextVal });
                              }}
                              className={cn(
                                "relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none shrink-0",
                                catalog.settings?.invoices_only_usd ? "bg-orange-600" : "bg-gray-300"
                              )}
                            >
                              <span 
                                className={cn(
                                  "inline-block h-4 w-4 transform rounded-full bg-white transition-transform shadow-md",
                                  catalog.settings?.invoices_only_usd ? "translate-x-6" : "translate-x-1"
                                )}
                              />
                            </button>
                          </div>
                        </div>
                      )}

                      {/* Generar Factura CUP alternativa (solo visible si Facturas Sólo en USD está habilitado) */}
                      {catalog.settings?.show_ref_as_usd && catalog.settings?.invoices_only_usd && (
                        <div className="w-full min-h-[52px] flex items-center justify-between gap-3 px-4 py-2.5 bg-orange-50/50 rounded-2xl border border-orange-100">
                          <p className="font-bold text-sm text-gray-900 truncate min-w-0">Generar Factura CUP alternativa</p>
                          <div className="flex items-center gap-2.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => setCurrencyOptionInfo({
                                title: 'Generar Factura CUP alternativa',
                                description: 'Cuando "Facturas Sólo en USD" está activa, añade un menú desplegable en el botón "Generar Factura" para que puedas elegir entre la factura normal en USD o una factura alternativa 100% en Moneda Nacional (MN) con los precios redondeados a múltiplos de 5 o 0.'
                              })}
                              className="w-6 h-6 rounded-full bg-orange-100 hover:bg-orange-200 text-orange-600 flex items-center justify-center transition-colors"
                              title="¿Qué hace esta opción?"
                            >
                              <Info className="w-3.5 h-3.5" />
                            </button>
                            <button 
                              type="button"
                              onClick={() => {
                                const nextVal = !catalog.settings?.allow_alternative_cup_invoice;
                                updateSettings({ allow_alternative_cup_invoice: nextVal });
                              }}
                              className={cn(
                                "relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none shrink-0",
                                catalog.settings?.allow_alternative_cup_invoice ? "bg-orange-600" : "bg-gray-300"
                              )}
                            >
                              <span 
                                className={cn(
                                  "inline-block h-4 w-4 transform rounded-full bg-white transition-transform shadow-md",
                                  catalog.settings?.allow_alternative_cup_invoice ? "translate-x-6" : "translate-x-1"
                                )}
                              />
                            </button>
                          </div>
                        </div>
                      )}

                      {/* Mantener Facturas en REF (solo visible si Mostrar precios en USD está habilitado) */}
                      {catalog.settings?.show_ref_as_usd && (
                        <div className="w-full min-h-[52px] flex items-center justify-between gap-3 px-4 py-2.5 bg-orange-50/50 rounded-2xl border border-orange-100">
                          <p className="font-bold text-sm text-gray-900 truncate min-w-0">Mantener Facturas en REF</p>
                          <div className="flex items-center gap-2.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => setCurrencyOptionInfo({
                                title: 'Mantener Facturas en REF',
                                description: 'Aunque el catálogo muestre los precios con la etiqueta USD, las facturas seguirán escribiendo "REF" (en lugar de "USD") en el resumen cuando el pedido tenga cobros en divisa.'
                              })}
                              className="w-6 h-6 rounded-full bg-orange-100 hover:bg-orange-200 text-orange-600 flex items-center justify-center transition-colors"
                              title="¿Qué hace esta opción?"
                            >
                              <Info className="w-3.5 h-3.5" />
                            </button>
                            <button 
                              type="button"
                              onClick={() => {
                                const nextVal = !catalog.settings?.keep_invoices_in_ref;
                                updateSettings({ keep_invoices_in_ref: nextVal });
                              }}
                              className={cn(
                                "relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none shrink-0",
                                catalog.settings?.keep_invoices_in_ref ? "bg-orange-600" : "bg-gray-300"
                              )}
                            >
                              <span 
                                className={cn(
                                  "inline-block h-4 w-4 transform rounded-full bg-white transition-transform shadow-md",
                                  catalog.settings?.keep_invoices_in_ref ? "translate-x-6" : "translate-x-1"
                                )}
                              />
                            </button>
                          </div>
                        </div>
                      )}

                      {/* Factura Dual (solo visible si Mostrar precios en USD está habilitado) */}
                      {catalog.settings?.show_ref_as_usd && (
                        <div className="w-full min-h-[52px] flex items-center justify-between gap-3 px-4 py-2.5 bg-orange-50/50 rounded-2xl border border-orange-100">
                          <p className="font-bold text-sm text-gray-900 truncate min-w-0">Factura Dual</p>
                          <div className="flex items-center gap-2.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => setCurrencyOptionInfo({
                                title: 'Factura Dual',
                                description: 'Si un producto del pedido fue comprado en USD, esa fila de la factura mostrará tanto su Precio como su Importe en USD, mientras que los productos comprados en Moneda Nacional se seguirán mostrando en CUP.'
                              })}
                              className="w-6 h-6 rounded-full bg-orange-100 hover:bg-orange-200 text-orange-600 flex items-center justify-center transition-colors"
                              title="¿Qué hace esta opción?"
                            >
                              <Info className="w-3.5 h-3.5" />
                            </button>
                            <button 
                              type="button"
                              onClick={() => {
                                const nextVal = !catalog.settings?.dual_currency_invoice;
                                updateSettings({ dual_currency_invoice: nextVal });
                              }}
                              className={cn(
                                "relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none shrink-0",
                                catalog.settings?.dual_currency_invoice ? "bg-orange-600" : "bg-gray-300"
                              )}
                            >
                              <span 
                                className={cn(
                                  "inline-block h-4 w-4 transform rounded-full bg-white transition-transform shadow-md",
                                  catalog.settings?.dual_currency_invoice ? "translate-x-6" : "translate-x-1"
                                )}
                              />
                            </button>
                          </div>
                        </div>
                      )}

                      {/* Moneda Principal en USD (solo visible si Mostrar precios en USD está habilitado) */}
                      {catalog.settings?.show_ref_as_usd && (
                        <div className="w-full min-h-[52px] flex items-center justify-between gap-3 px-4 py-2.5 bg-orange-50/50 rounded-2xl border border-orange-100">
                          <p className="font-bold text-sm text-gray-900 truncate min-w-0">Moneda Principal en USD</p>
                          <div className="flex items-center gap-2.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => setCurrencyOptionInfo({
                                title: 'Moneda Principal en USD',
                                description: 'En las tarjetas de productos del catálogo, destaca el precio en USD en tamaño grande como precio principal y muestra el precio equivalente en Moneda Nacional (MN) más pequeño debajo.'
                              })}
                              className="w-6 h-6 rounded-full bg-orange-100 hover:bg-orange-200 text-orange-600 flex items-center justify-center transition-colors"
                              title="¿Qué hace esta opción?"
                            >
                              <Info className="w-3.5 h-3.5" />
                            </button>
                            <button 
                              type="button"
                              onClick={() => {
                                const nextVal = !catalog.settings?.primary_currency_usd;
                                updateSettings({ primary_currency_usd: nextVal });
                              }}
                              className={cn(
                                "relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none shrink-0",
                                catalog.settings?.primary_currency_usd ? "bg-orange-600" : "bg-gray-300"
                              )}
                            >
                              <span 
                                className={cn(
                                  "inline-block h-4 w-4 transform rounded-full bg-white transition-transform shadow-md",
                                  catalog.settings?.primary_currency_usd ? "translate-x-6" : "translate-x-1"
                                )}
                              />
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* Compartir Productos Configuration */}
              <div className="pt-4 border-t border-gray-100">
                <h3 className="text-xl font-bold mb-1">Compartir Productos</h3>
                <p className="text-xs text-gray-500 mb-4">
                  Permite a los usuarios compartir los productos directamente por WhatsApp con su foto, precio, compra mínima y descripción.
                </p>

                <div className="space-y-4">
                  {/* Switch Compartir productos */}
                  <div className="flex items-center justify-between p-4 bg-gray-50 rounded-2xl border border-gray-100">
                    <div>
                      <p className="font-bold text-sm text-gray-900">Compartir productos</p>
                      <p className="text-xs text-gray-500">
                        Muestra el botón de compartir por WhatsApp en cada producto (habilitado por defecto)
                      </p>
                    </div>
                    <button 
                      type="button"
                      onClick={() => {
                        const nextVal = catalog.settings?.enable_product_sharing === false ? true : false;
                        updateSettings({ enable_product_sharing: nextVal });
                      }}
                      className={cn(
                        "relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none shrink-0",
                        catalog.settings?.enable_product_sharing !== false ? "bg-orange-600" : "bg-gray-300"
                      )}
                    >
                      <span 
                        className={cn(
                          "inline-block h-4 w-4 transform rounded-full bg-white transition-transform shadow-md",
                          catalog.settings?.enable_product_sharing !== false ? "translate-x-6" : "translate-x-1"
                        )}
                      />
                    </button>
                  </div>

                  {/* Selector Moneda para Compartir */}
                  {catalog.settings?.enable_product_sharing !== false && (
                    <div className="p-4 bg-orange-50/40 rounded-2xl border border-orange-100/80 space-y-2">
                      <div>
                        <p className="font-bold text-sm text-gray-900">Moneda para compartir</p>
                        <p className="text-xs text-gray-500">
                          Selecciona en qué moneda se enviará el precio al compartir el producto en WhatsApp (MN o USD).
                        </p>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                        {[
                          { id: 'MN', label: 'Moneda Nacional (MN)', desc: 'Precios en MN / CUP' },
                          { id: 'USD', label: 'Dólares (USD)', desc: 'Precios en USD' },
                        ].map((cOpt) => {
                          const isSelected = (catalog.settings?.share_currency || 'MN') === cOpt.id;
                          return (
                            <button
                              key={cOpt.id}
                              type="button"
                              onClick={() => updateSettings({ share_currency: cOpt.id as 'MN' | 'USD' })}
                              className={cn(
                                "p-3 rounded-xl border text-left transition-all flex items-center justify-between",
                                isSelected
                                  ? "border-orange-500 bg-white shadow-xs font-bold text-orange-950 ring-1 ring-orange-400/20"
                                  : "border-gray-200 bg-white/70 hover:bg-white text-gray-600"
                              )}
                            >
                              <div>
                                <p className="text-xs font-bold">{cOpt.label}</p>
                                <p className="text-[11px] text-gray-400">{cOpt.desc}</p>
                              </div>
                              <span className={cn(
                                "w-3.5 h-3.5 rounded-full border-2 flex items-center justify-center shrink-0 ml-2",
                                isSelected ? "border-orange-600 bg-orange-600" : "border-gray-300"
                              )}>
                                {isSelected && <span className="w-1 h-1 bg-white rounded-full" />}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Gestores Configuration */}
              <div className="pt-4 border-t border-gray-100">
                <h3 className="text-xl font-bold mb-1">Gestores</h3>
                <p className="text-xs text-gray-500 mb-4">
                  Configura si este catálogo trabaja con gestores para la gestión comercial de sus clientes.
                </p>
                <div className="max-w-md flex items-center justify-between p-4 bg-gray-50 rounded-2xl border border-gray-100">
                  <div>
                    <p className="font-bold text-sm text-gray-900">Trabajar con gestores</p>
                    <p className="text-xs text-gray-500">Habilita el campo gestor en clientes e incluye el Código de Gestión en facturas</p>
                  </div>
                  <button 
                    type="button"
                    onClick={() => {
                      const nextVal = !catalog.settings?.work_with_managers;
                      updateSettings({ work_with_managers: nextVal });
                    }}
                    className={cn(
                      "relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none shrink-0",
                      catalog.settings?.work_with_managers ? "bg-orange-600" : "bg-gray-300"
                    )}
                  >
                    <span 
                      className={cn(
                        "inline-block h-4 w-4 transform rounded-full bg-white transition-transform shadow-md",
                        catalog.settings?.work_with_managers ? "translate-x-6" : "translate-x-1"
                      )}
                    />
                  </button>
                </div>
              </div>

              {/* Margen de Tasa de Cambio */}
              <div className="pt-4 border-t border-gray-100 space-y-3">
                <h3 className="text-xl font-bold">Margen de Tasa de Cambio</h3>
                <p className="text-xs text-gray-500">
                  Si está en 0 no se aplica. Si pones alguna cifra, se le sumará a la tasa de cambio base. Por ejemplo: si la tasa está en {catalog.exchange_rate} MN y pones un margen de 20 MN, la tasa para el cálculo de la venta en MN será {catalog.exchange_rate + (parseFloat(marginInput) || 0)} MN.
                </p>
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                  <div className="relative flex-1 max-w-xs">
                    <input 
                      type="number" 
                      step="1"
                      min="0"
                      placeholder="0"
                      value={marginInput}
                      onChange={e => setMarginInput(e.target.value)}
                      className="w-full px-4 py-2.5 rounded-xl border-2 border-orange-100 focus:border-orange-500 outline-none font-bold text-gray-800 pr-10"
                    />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-gray-400">MN</span>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      const numMargin = parseFloat(marginInput) || 0;
                      await updateSettings({ exchange_rate_margin: numMargin });
                    }}
                    className="px-6 py-2.5 bg-orange-600 text-white rounded-xl font-bold hover:bg-orange-700 transition-colors shrink-0 shadow-sm"
                  >
                    Guardar Margen
                  </button>
                  <div className="text-xs font-bold text-orange-700 bg-orange-50 px-4 py-3 rounded-xl border border-orange-100 flex items-center gap-2">
                    <span>Tasa de Cambio Efectiva:</span>
                    <span className="text-sm font-black text-orange-600">{catalog.exchange_rate + (parseFloat(marginInput) || 0)} MN</span>
                  </div>
                </div>
              </div>

              <h3 className="text-xl font-bold pt-4">Personalización Visual</h3>
              
              <div className="p-6 border-2 border-dashed rounded-3xl flex flex-col items-center gap-4">
                <p className="font-bold text-gray-500">Logo del Catálogo</p>
                {catalog.settings?.logo ? (
                  <img src={getImageUrl(catalog.settings.logo, 'logos')} alt="Logo" className="h-24 object-contain" />
                ) : (
                  <div className="w-24 h-24 bg-gray-100 rounded-2xl flex items-center justify-center text-gray-300">
                    <UploadIcon className="w-8 h-8" />
                  </div>
                )}
                <input 
                  type="file" 
                  id="logo-upload" 
                  className="hidden" 
                  onChange={async (e) => {
                    if (e.target.files?.[0]) {
                      try {
                        const file = e.target.files?.[0];
                        const fileName = `logo-${catalog.id}-${Date.now()}-${file.name}`;
                        const publicUrl = await storageService.uploadFile('logos', file, fileName);
                        const updated = await dbService.updateCatalog(catalog.id, {
                          settings: { ...catalog.settings, logo: publicUrl }
                        });
                        setCatalog(updated);
                        toast.success('Logo actualizado');
                      } catch (error) {
                        toast.error('Error al subir logo');
                      }
                    }
                  }}
                />
                <label htmlFor="logo-upload" className="px-6 py-2 bg-orange-600 text-white rounded-xl font-bold cursor-pointer hover:bg-orange-700 transition-colors">
                  Subir Logo
                </label>
              </div>

              {/* Imágenes de Presentación para el Carrusel de la Página Principal */}
              <div className="p-6 bg-orange-50/50 border border-orange-100 rounded-3xl space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h4 className="font-bold text-gray-900 text-base">Imágenes de Presentación (Carrusel Principal)</h4>
                    <p className="text-xs text-gray-500 mt-0.5">
                      Sube fotos para que aparezcan en el carrusel interactivo de este catálogo en la página principal. Si no agregas ninguna, se usará automáticamente la **primera foto (foto principal)** de cada uno de tus productos activos.
                    </p>
                  </div>
                  <input
                    type="file"
                    id="presentation-upload"
                    multiple
                    accept="image/*"
                    className="hidden"
                    onChange={async (e) => {
                      if (e.target.files && e.target.files.length > 0) {
                        try {
                          toast.loading('Subiendo imágenes de presentación...');
                          const files = Array.from(e.target.files) as File[];
                          const currentImages = catalog.settings?.presentation_images || [];
                          const uploadedUrls: string[] = [];

                          for (const file of files) {
                            const fileName = `pres-${catalog.id}-${Date.now()}-${file.name}`;
                            const publicUrl = await storageService.uploadFile('products', file, fileName);
                            if (publicUrl) uploadedUrls.push(publicUrl);
                          }

                          const newPresentationImages = [...currentImages, ...uploadedUrls];
                          const updated = await dbService.updateCatalog(catalog.id, {
                            settings: { ...catalog.settings, presentation_images: newPresentationImages }
                          });
                          setCatalog(updated);
                          toast.dismiss();
                          toast.success('Imágenes de presentación agregadas');
                        } catch (error) {
                          toast.dismiss();
                          toast.error('Error al subir imágenes');
                        }
                      }
                    }}
                  />
                  <label
                    htmlFor="presentation-upload"
                    className="px-5 py-2.5 bg-orange-600 text-white rounded-xl text-xs font-bold cursor-pointer hover:bg-orange-700 transition-colors shrink-0 flex items-center justify-center gap-2 shadow-sm"
                  >
                    <Plus className="w-4 h-4" />
                    Añadir Imágenes
                  </label>
                </div>

                {catalog.settings?.presentation_images && catalog.settings.presentation_images.length > 0 ? (
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3 pt-2">
                    {catalog.settings.presentation_images.map((imgUrl, idx) => (
                      <div key={idx} className="relative group aspect-square bg-gray-100 rounded-2xl overflow-hidden border border-gray-200">
                        <img 
                          src={getImageUrl(imgUrl, 'products')} 
                          alt={`Presentación ${idx + 1}`} 
                          loading="lazy"
                          decoding="async"
                          className="w-full h-full object-cover" 
                        />
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              const updatedImages = (catalog.settings?.presentation_images || []).filter((_, i) => i !== idx);
                              const updated = await dbService.updateCatalog(catalog.id, {
                                settings: { ...catalog.settings, presentation_images: updatedImages }
                              });
                              setCatalog(updated);
                              toast.success('Imagen eliminada');
                            } catch (err) {
                              toast.error('Error al eliminar imagen');
                            }
                          }}
                          className="absolute top-1.5 right-1.5 p-1.5 bg-red-600 text-white rounded-lg opacity-0 group-hover:opacity-100 transition-opacity shadow-md"
                          title="Eliminar imagen"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-6 bg-white rounded-2xl border border-dashed border-gray-200">
                    <p className="text-xs font-medium text-gray-400">Sin imágenes de presentación personalizadas.</p>
                    <p className="text-[11px] text-gray-400 mt-1">
                      (El carrusel de la página principal usará automáticamente la primera foto de cada producto activo)
                    </p>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <label className="block text-sm font-medium mb-2">Color de Fondo</label>
                  <input 
                    type="color" 
                    value={catalog.settings?.bg_color || '#ffffff'}
                    onChange={e => updateSettings({ bg_color: e.target.value })}
                    className="w-full h-12 rounded-xl cursor-pointer"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-2">Color de Texto</label>
                  <input 
                    type="color" 
                    value={catalog.settings?.text_color || '#000000'}
                    onChange={e => updateSettings({ text_color: e.target.value })}
                    className="w-full h-12 rounded-xl cursor-pointer"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-2">Color de Ventanas</label>
                  <input 
                    type="color" 
                    value={catalog.settings?.window_color || '#ffffff'}
                    onChange={e => updateSettings({ window_color: e.target.value })}
                    className="w-full h-12 rounded-xl cursor-pointer"
                  />
                </div>
              </div>

              <h3 className="text-xl font-bold pt-4">Configuración de Barras</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-4 p-4 bg-gray-50 rounded-2xl border border-gray-100">
                  <p className="font-bold text-sm text-gray-500 uppercase tracking-wider">Barra Superior</p>
                  <div>
                    <label className="block text-xs font-medium mb-1">Color de Fondo</label>
                    <input 
                      type="color" 
                      value={catalog.settings?.top_bar_color || '#ffffff'}
                      onChange={e => updateSettings({ top_bar_color: e.target.value })}
                      className="w-full h-10 rounded-lg cursor-pointer"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">Color de Texto</label>
                    <input 
                      type="color" 
                      value={catalog.settings?.top_bar_text_color || '#000000'}
                      onChange={e => updateSettings({ top_bar_text_color: e.target.value })}
                      className="w-full h-10 rounded-lg cursor-pointer"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">Fuente</label>
                    <select 
                      value={catalog.settings?.top_bar_font || 'Inter'}
                      onChange={e => updateSettings({ top_bar_font: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg border border-gray-200 outline-none text-sm"
                    >
                      {FONTS.map(font => (
                        <option key={font} value={font}>{font}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="space-y-4 p-4 bg-gray-50 rounded-2xl border border-gray-100">
                  <p className="font-bold text-sm text-gray-500 uppercase tracking-wider">Barra Inferior</p>
                  <div>
                    <label className="block text-xs font-medium mb-1">Color de Fondo</label>
                    <input 
                      type="color" 
                      value={catalog.settings?.bottom_bar_color || '#ffffff'}
                      onChange={e => updateSettings({ bottom_bar_color: e.target.value })}
                      className="w-full h-10 rounded-lg cursor-pointer"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">Color de Texto</label>
                    <input 
                      type="color" 
                      value={catalog.settings?.bottom_bar_text_color || '#000000'}
                      onChange={e => updateSettings({ bottom_bar_text_color: e.target.value })}
                      className="w-full h-10 rounded-lg cursor-pointer"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">Fuente</label>
                    <select 
                      value={catalog.settings?.bottom_bar_font || 'Inter'}
                      onChange={e => updateSettings({ bottom_bar_font: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg border border-gray-200 outline-none text-sm"
                    >
                      {FONTS.map(font => (
                        <option key={font} value={font}>{font}</option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              <h3 className="text-xl font-bold pt-4">Información del Pie de Página</h3>
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium mb-1">Acerca de</label>
                  <textarea 
                    value={catalog.settings.footer?.about || ''}
                    onChange={e => setCatalog({ ...catalog, settings: { ...catalog.settings, footer: { ...catalog.settings.footer, about: e.target.value } } })}
                    className="w-full px-4 py-2 rounded-xl border-2 border-orange-100 focus:border-orange-500 outline-none h-32"
                    placeholder="Describe tu negocio..."
                  />
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium mb-1">Horario</label>
                    <input 
                      type="text"
                      value={catalog.settings.footer?.schedule || ''}
                      onChange={e => setCatalog({ ...catalog, settings: { ...catalog.settings, footer: { ...catalog.settings.footer, schedule: e.target.value } } })}
                      className="w-full px-4 py-2 rounded-xl border-2 border-orange-100 focus:border-orange-500 outline-none"
                      placeholder="Lunes a Viernes 9am - 6pm"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-1">Email de Contacto</label>
                    <input 
                      type="email"
                      value={catalog.settings.footer?.email || ''}
                      onChange={e => setCatalog({ ...catalog, settings: { ...catalog.settings, footer: { ...catalog.settings.footer, email: e.target.value } } })}
                      className="w-full px-4 py-2 rounded-xl border-2 border-orange-100 focus:border-orange-500 outline-none"
                      placeholder="contacto@ejemplo.com"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-1">Teléfono</label>
                    <input 
                      type="tel"
                      value={catalog.settings.footer?.phone || ''}
                      onChange={e => setCatalog({ ...catalog, settings: { ...catalog.settings, footer: { ...catalog.settings.footer, phone: e.target.value } } })}
                      className="w-full px-4 py-2 rounded-xl border-2 border-orange-100 focus:border-orange-500 outline-none"
                      placeholder="+53 55555555"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-1">WhatsApp</label>
                    <input 
                      type="text"
                      value={catalog.settings.footer?.whatsapp || ''}
                      onChange={e => setCatalog({ ...catalog, settings: { ...catalog.settings, footer: { ...catalog.settings.footer, whatsapp: e.target.value } } })}
                      className="w-full px-4 py-2 rounded-xl border-2 border-orange-100 focus:border-orange-500 outline-none"
                      placeholder="5355555555"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-1">Dirección</label>
                    <input 
                      type="text"
                      value={catalog.settings.footer?.address || ''}
                      onChange={e => setCatalog({ ...catalog, settings: { ...catalog.settings, footer: { ...catalog.settings.footer, address: e.target.value } } })}
                      className="w-full px-4 py-2 rounded-xl border-2 border-orange-100 focus:border-orange-500 outline-none"
                      placeholder="Calle 123 # 45-67"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-1">URL de Ubicación (Google Maps)</label>
                    <input 
                      type="text"
                      value={catalog.settings.footer?.map_url || ''}
                      onChange={e => setCatalog({ ...catalog, settings: { ...catalog.settings, footer: { ...catalog.settings.footer, map_url: e.target.value } } })}
                      className="w-full px-4 py-2 rounded-xl border-2 border-orange-100 focus:border-orange-500 outline-none"
                      placeholder="https://goo.gl/maps/..."
                    />
                  </div>
                </div>
                <div className="pt-4">
                  <button 
                    onClick={() => updateSettings({ footer: catalog.settings.footer })}
                    className="px-8 py-3 bg-orange-600 text-white rounded-xl font-bold hover:bg-orange-700 transition-colors shadow-lg shadow-orange-100"
                  >
                    Guardar Cambios del Pie de Página
                  </button>
                </div>
              </div>

              <hr className="my-8 border-gray-200" />

              <div>
                <h3 className="text-xl font-bold">Datos del Proveedor (Para Facturas)</h3>
                <p className="text-xs text-gray-500 mt-1">
                  Configura la información fiscal y comercial que aparecerá en las facturas generadas.
                  Si no completas estos campos, se utilizarán automáticamente los datos predeterminados del catálogo.
                </p>
              </div>

              <div className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium mb-1">Nombre / Razón Social del Proveedor</label>
                    <input 
                      type="text"
                      value={catalog.settings.provider?.name || ''}
                      onChange={e => setCatalog({ ...catalog, settings: { ...catalog.settings, provider: { ...catalog.settings.provider, name: e.target.value } } })}
                      className="w-full px-4 py-2 rounded-xl border-2 border-orange-100 focus:border-orange-500 outline-none"
                      placeholder={catalog.name || "Ej. Distribuidora S.A."}
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-1">DNI / NIT del Proveedor</label>
                    <input 
                      type="text"
                      value={catalog.settings.provider?.dni_nit || ''}
                      onChange={e => setCatalog({ ...catalog, settings: { ...catalog.settings, provider: { ...catalog.settings.provider, dni_nit: e.target.value } } })}
                      className="w-full px-4 py-2 rounded-xl border-2 border-orange-100 focus:border-orange-500 outline-none"
                      placeholder="Ej. 123456789-0"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-1">Ciudad</label>
                    <input 
                      type="text"
                      value={catalog.settings.provider?.city || ''}
                      onChange={e => setCatalog({ ...catalog, settings: { ...catalog.settings, provider: { ...catalog.settings.provider, city: e.target.value } } })}
                      className="w-full px-4 py-2 rounded-xl border-2 border-orange-100 focus:border-orange-500 outline-none"
                      placeholder="Ej. La Habana"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-1">Dirección del Proveedor</label>
                    <input 
                      type="text"
                      value={catalog.settings.provider?.address || ''}
                      onChange={e => setCatalog({ ...catalog, settings: { ...catalog.settings, provider: { ...catalog.settings.provider, address: e.target.value } } })}
                      className="w-full px-4 py-2 rounded-xl border-2 border-orange-100 focus:border-orange-500 outline-none"
                      placeholder={catalog.settings.footer?.address || "Calle 123..."}
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-1">Contacto / Email</label>
                    <input 
                      type="text"
                      value={catalog.settings.provider?.contact || ''}
                      onChange={e => setCatalog({ ...catalog, settings: { ...catalog.settings, provider: { ...catalog.settings.provider, contact: e.target.value } } })}
                      className="w-full px-4 py-2 rounded-xl border-2 border-orange-100 focus:border-orange-500 outline-none"
                      placeholder={catalog.settings.footer?.email || "contacto@proveedor.com"}
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-1">Teléfono</label>
                    <input 
                      type="tel"
                      value={catalog.settings.provider?.phone || ''}
                      onChange={e => setCatalog({ ...catalog, settings: { ...catalog.settings, provider: { ...catalog.settings.provider, phone: e.target.value } } })}
                      className="w-full px-4 py-2 rounded-xl border-2 border-orange-100 focus:border-orange-500 outline-none"
                      placeholder={catalog.settings.footer?.phone || "+53 55555555"}
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className="block text-sm font-medium mb-1">Siglas / Prefijo para la Factura</label>
                    <input 
                      type="text"
                      value={catalog.settings.provider?.invoice_prefix || ''}
                      onChange={e => setCatalog({ ...catalog, settings: { ...catalog.settings, provider: { ...catalog.settings.provider, invoice_prefix: e.target.value.toUpperCase() } } })}
                      className="w-full px-4 py-2 rounded-xl border-2 border-orange-100 focus:border-orange-500 outline-none uppercase font-mono"
                      placeholder={catalog.name ? catalog.name.trim().slice(0, 3).toUpperCase() : "ESP"}
                      maxLength={10}
                    />
                    <p className="text-[11px] text-gray-500 mt-1">
                      Ejemplo — Pedido: <span className="font-mono font-bold text-gray-800">{new Date().getFullYear().toString().slice(-2) + '000001'}</span> | Factura: <span className="font-mono font-bold text-orange-600">{(catalog.settings.provider?.invoice_prefix?.trim() || catalog.name?.trim().slice(0, 3).toUpperCase() || 'ESP') + new Date().getFullYear().toString().slice(-2) + '000001'}</span>
                    </p>
                  </div>
                </div>
                <div className="pt-4">
                  <button 
                    onClick={() => updateSettings({ provider: catalog.settings.provider })}
                    className="px-8 py-3 bg-orange-600 text-white rounded-xl font-bold hover:bg-orange-700 transition-colors shadow-lg shadow-orange-100"
                  >
                    Guardar Datos del Proveedor
                  </button>
                </div>
              </div>

              {/* Módulo de API Keys y Acceso Externo */}
              <CatalogApiKeysSettings 
                catalog={catalog} 
                onCatalogUpdated={(updated) => setCatalog(updated)} 
              />

              {/* Zona de Peligro: Eliminar Catálogo */}
              <div className="bg-red-50/60 border border-red-200 rounded-3xl p-6 sm:p-8 space-y-4">
                <div className="flex items-start gap-4">
                  <div className="w-12 h-12 rounded-2xl bg-red-100 text-red-600 flex items-center justify-center shrink-0">
                    <Trash2 className="w-6 h-6" />
                  </div>
                  <div className="flex-1">
                    <h3 className="text-lg font-bold text-red-950">Eliminar Catálogo</h3>
                    <p className="text-sm text-red-800/80 mt-1 leading-relaxed">
                      Al solicitar la eliminación, el catálogo se desactivará de inmediato impidiendo el acceso a visitantes, clientes y administradores. La eliminación definitiva se completará cuando el SúperAdministrador lo confirme.
                    </p>
                  </div>
                </div>

                <div className="pt-2 flex justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      setCatalogDeletionReason('');
                      setShowDeleteCatalogModal(true);
                    }}
                    className="flex items-center gap-2 px-6 py-2.5 bg-red-600 hover:bg-red-700 text-white rounded-xl font-bold transition shadow-md shadow-red-200"
                  >
                    <Trash2 className="w-4 h-4" />
                    Eliminar este Catálogo
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      <AnimatePresence>
        {currencyOptionInfo && (
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-[120] p-4"
            onClick={() => setCurrencyOptionInfo(null)}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-white rounded-3xl p-6 w-full max-w-md shadow-2xl border border-gray-100 space-y-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-orange-100 text-orange-600 rounded-2xl flex items-center justify-center shrink-0">
                    <Info className="w-5 h-5" />
                  </div>
                  <h3 className="text-lg font-bold text-gray-900">{currencyOptionInfo.title}</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setCurrencyOptionInfo(null)}
                  className="p-1.5 text-gray-400 hover:text-gray-700 hover:bg-gray-100 rounded-xl transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <p className="text-sm text-gray-600 leading-relaxed">
                {currencyOptionInfo.description}
              </p>

              <button
                type="button"
                onClick={() => setCurrencyOptionInfo(null)}
                className="w-full py-2.5 px-4 bg-orange-600 text-white font-bold rounded-xl hover:bg-orange-700 transition-colors text-sm shadow-sm"
              >
                Entendido
              </button>
            </motion.div>
          </div>
        )}

        {showDeleteCatalogModal && (
          <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-[120] p-4">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white rounded-3xl p-6 sm:p-8 w-full max-w-lg shadow-2xl border border-red-100 space-y-5"
            >
              <div className="flex items-center gap-3 text-red-600">
                <div className="w-12 h-12 bg-red-100 rounded-2xl flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-xl font-black text-gray-900">¿Estás seguro de eliminar este catálogo?</h3>
                  <p className="text-xs text-red-600 font-bold uppercase tracking-wider">Acción crítica y restrictiva</p>
                </div>
              </div>

              <div className="p-4 bg-amber-50 rounded-2xl border border-amber-200 text-xs text-amber-900 leading-relaxed">
                <strong>Advertencia:</strong> Al confirmar, este catálogo se <strong>desactivará de inmediato</strong>. Dejará de ser visible en la página principal y tanto administradores como editores y el súperadministrador perderán el acceso a su administración. Se eliminará completamente una vez que el <strong>SúperAdministrador</strong> lo confirme.
              </div>

              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-1.5">
                  Motivo de eliminación <span className="text-gray-400 font-normal">(Opcional)</span>
                </label>
                <textarea
                  rows={3}
                  value={catalogDeletionReason}
                  onChange={(e) => setCatalogDeletionReason(e.target.value)}
                  placeholder="Explica brevemente por qué deseas eliminar este catálogo..."
                  className="w-full px-4 py-2.5 rounded-xl border border-gray-200 focus:border-red-500 focus:ring-2 focus:ring-red-100 outline-none text-sm resize-none"
                />
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  disabled={isSubmittingDeletion}
                  onClick={() => setShowDeleteCatalogModal(false)}
                  className="flex-1 py-3 px-4 border border-gray-200 text-gray-700 font-bold rounded-xl hover:bg-gray-50 transition"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={isSubmittingDeletion}
                  onClick={async () => {
                    if (!catalog) return;
                    setIsSubmittingDeletion(true);
                    try {
                      const now = new Date().toISOString();
                      const updatedSettings = {
                        ...catalog.settings,
                        is_deleted: true,
                        deleted_at: now,
                        deletion_reason: catalogDeletionReason.trim() || undefined,
                        deleted_by: authUser?.username || authUser?.email || 'admin'
                      };
                      await dbService.updateCatalog(catalog.id, {
                        settings: updatedSettings
                      });
                      toast.success('Catálogo desactivado y enviado a eliminación');
                      setShowDeleteCatalogModal(false);
                      navigate('/');
                    } catch (err) {
                      toast.error('Error al solicitar la eliminación');
                    } finally {
                      setIsSubmittingDeletion(false);
                    }
                  }}
                  className="flex-1 py-3 px-4 bg-red-600 hover:bg-red-700 text-white font-bold rounded-xl transition shadow-lg shadow-red-200 flex items-center justify-center gap-2"
                >
                  {isSubmittingDeletion ? (
                    'Procesando...'
                  ) : (
                    <>
                      <Trash2 className="w-4 h-4" />
                      Confirmar y Desactivar
                    </>
                  )}
                </button>
              </div>
            </motion.div>
          </div>
        )}

        {deletingId && deletingType && (
          <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-[110] p-4">
            <motion.div 
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="bg-white p-8 rounded-3xl w-full max-w-sm shadow-2xl text-center"
            >
              <div className="w-16 h-16 bg-red-100 text-red-600 rounded-full flex items-center justify-center mx-auto mb-4">
                <Trash2 className="w-8 h-8" />
              </div>
              <h3 className="text-xl font-bold mb-2">
                ¿Eliminar {deletingType === 'product' ? 'producto' : deletingType === 'user' ? 'usuario' : 'pedido'}?
              </h3>
              <p className="text-gray-500 mb-6">Esta acción no se puede deshacer.</p>
              <div className="flex gap-3">
                <button 
                  onClick={() => {
                    if (deletingType === 'product') deleteProduct(deletingId);
                    else if (deletingType === 'user') deleteUser(deletingId);
                    else if (deletingType === 'order') deleteOrder(deletingId);
                  }}
                  className="flex-1 bg-red-600 text-white py-3 rounded-xl font-bold hover:bg-red-700"
                >
                  Eliminar
                </button>
                <button 
                  onClick={() => {
                    setDeletingId(null);
                    setDeletingType(null);
                  }}
                  className="flex-1 bg-gray-100 text-gray-600 py-3 rounded-xl font-bold hover:bg-gray-200"
                >
                  Cancelar
                </button>
              </div>
            </motion.div>
          </div>
        )}
        {editingProduct && (
          <ProductModal 
            catalog={catalog}
            product={editingProduct === 'new' ? null : editingProduct}
            allProducts={products}
            onClose={() => setEditingProduct(null)}
            onSave={refreshData}
          />
        )}
        {editingUser && (
          <UserModal 
            catalog={catalog}
            user={editingUser === 'new' ? null : editingUser}
            initialRole={editingUserInitialRole}
            onClose={() => {
              setEditingUser(null);
              setEditingUserInitialRole(undefined);
            }}
            onSave={refreshData}
          />
        )}
        {convertingClient && (
          <ConvertClientToUserModal
            client={convertingClient}
            onClose={() => setConvertingClient(null)}
            onSave={refreshData}
          />
        )}
        {showExpiredCatalogModal && (
          <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[140] flex items-center justify-center p-4">
            <motion.div
              initial={{ scale: 0.92, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.92, opacity: 0 }}
              className="bg-white rounded-3xl p-6 sm:p-7 max-w-md w-full shadow-2xl space-y-5 border border-red-100"
            >
              <div className="flex items-start gap-3">
                <div className="w-12 h-12 rounded-2xl bg-red-100 text-red-600 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-lg font-black text-gray-900">
                    Tiempo de Activación Expirado
                  </h3>
                  <p className="text-xs font-bold text-red-600 uppercase tracking-wider mt-0.5">
                    {catalog.name}
                  </p>
                </div>
              </div>

              <div className="bg-red-50/70 border border-red-200 rounded-2xl p-4 text-sm text-gray-700 space-y-1.5">
                <p>
                  El tiempo de activación del catálogo <span className="font-bold text-gray-900">"{catalog.name}"</span> ha expirado.
                </p>
                <p className="text-xs text-red-700 font-semibold">
                  {catalogActivation.timeLabel}
                  {catalogActivation.expiryDateLabel ? ` (Venció el ${catalogActivation.expiryDateLabel})` : ''}.
                </p>
                <p className="text-xs text-gray-600 pt-1">
                  Para poder crear nuevos productos, debes reactivarlo solicitando un plan para este catálogo.
                </p>
              </div>

              <div className="flex gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => setShowExpiredCatalogModal(false)}
                  className="flex-1 bg-gray-100 text-gray-700 py-3 rounded-xl font-bold text-sm hover:bg-gray-200 transition-colors"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowExpiredCatalogModal(false);
                    setPlansInitialCatalog(catalog);
                    setShowCatalogPlansModal(true);
                  }}
                  className="flex-1 bg-orange-600 text-white py-3 rounded-xl font-bold text-sm hover:bg-orange-700 transition-colors shadow-md shadow-orange-100"
                >
                  Aceptar
                </button>
              </div>
            </motion.div>
          </div>
        )}
        {showCatalogPlansModal && authUser && (
          <UserPlansModal
            user={authUser}
            currentCatalog={catalog}
            initialCatalogToRenew={plansInitialCatalog}
            onCatalogUpdated={(updated) => {
              setCatalog(updated);
              setCurrentCatalog(updated);
            }}
            onClose={() => {
              setShowCatalogPlansModal(false);
              setPlansInitialCatalog(null);
            }}
          />
        )}
      </AnimatePresence>

      <QRGeneratorModal
        isOpen={showQRGeneratorModal}
        onClose={() => setShowQRGeneratorModal(false)}
        products={products}
        onProductsUpdated={refreshData}
        catalogName={catalog?.name}
      />
    </div>
  );
};

const SuperAdminDashboard = () => {
  const { user: authUser } = useAuthStore();
  const [users, setUsers] = useState<User[]>([]);
  const [catalogs, setCatalogs] = useState<Catalog[]>([]);
  const [productTypes, setProductTypes] = useState<ProductType[]>([]);
  const [globalSettings, setGlobalSettings] = useState<GlobalSettings | null>(null);
  const [activeTab, setActiveTab] = useState<'users' | 'payments' | 'plans' | 'types' | 'settings'>('users');
  const [editingUser, setEditingUser] = useState<User | null | 'new'>(null);
  const [editingUserInitialRole, setEditingUserInitialRole] = useState<Role | undefined>(undefined);
  const [convertingClient, setConvertingClient] = useState<User | null>(null);
  const [changingPasswordUser, setChangingPasswordUser] = useState<User | null>(null);
  const [editingType, setEditingType] = useState<ProductType | null | 'new'>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deletingType, setDeletingType] = useState<'user' | 'type' | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [userSearchTerm, setUserSearchTerm] = useState('');
  const [showMaintenancePreview, setShowMaintenancePreview] = useState(false);
  const [isTogglingMaintenance, setIsTogglingMaintenance] = useState(false);
  const navigate = useNavigate();

  const handleToggleMaintenance = async (forcedState?: boolean) => {
    if (!globalSettings) return;
    const nextState = forcedState !== undefined ? forcedState : !globalSettings.maintenance_mode;
    setIsTogglingMaintenance(true);
    try {
      const updated: GlobalSettings = {
        ...globalSettings,
        maintenance_mode: nextState
      };
      await dbService.updateGlobalSettings(updated);
      setGlobalSettings(updated);
      if (nextState) {
        toast.warning('Modo Mantenimiento ACTIVADO. Los visitantes externos verán la pantalla de mantenimiento.', { duration: 5000 });
      } else {
        toast.success('Modo Mantenimiento DESACTIVADO. La plataforma está pública y accesible para todos.', { duration: 5000 });
      }
    } catch (err) {
      toast.error('Error al cambiar el modo de mantenimiento');
    } finally {
      setIsTogglingMaintenance(false);
    }
  };

  const userMatchesSearch = (u: User) => {
    if (!userSearchTerm.trim()) return true;
    const term = userSearchTerm.toLowerCase().trim();
    const username = (u.username || '').toLowerCase();
    const fullName = (u.full_name || '').toLowerCase();
    const phone = (u.phone || '').toLowerCase();
    const email = (u.email || '').toLowerCase();
    const carnet = (u.ci_number || '').toLowerCase();
    return (
      username.includes(term) ||
      fullName.includes(term) ||
      phone.includes(term) ||
      email.includes(term) ||
      carnet.includes(term)
    );
  };

  const refreshData = async () => {
    try {
      const [usersData, catalogsData, typesData, settingsData] = await Promise.all([
        dbService.getUsers(),
        dbService.getCatalogs(),
        dbService.getProductTypes(),
        dbService.getGlobalSettings()
      ]);
      setUsers(usersData);
      setCatalogs(catalogsData);
      setProductTypes(typesData);
      setGlobalSettings(settingsData || {
        footer: { about: '', schedule: '', email: '', phone: '', whatsapp: '', address: '', map_url: '' },
        logo: null,
        top_bar_color: '#ffffff',
        top_bar_text_color: '#000000',
        bottom_bar_color: '#ffffff',
        bottom_bar_text_color: '#000000',
        bg_color: '#f9fafb',
        font_family: 'Inter'
      });
    } catch (error) {
      console.error('Error refreshing data:', error);
      toast.error('Error al cargar datos');
    }
  };

  useEffect(() => {
    if (!authUser || authUser.role !== 'superadmin') {
      navigate('/');
      return;
    }
    refreshData();
  }, [authUser]);

  const deleteUser = async (id: string) => {
    try {
      // Note: Supabase Auth users need to be deleted via admin API or manually
      // For now we just delete the profile
      await dbService.deleteUser(id);
      setUsers(users.filter(u => u.id !== id));
      toast.success('Usuario eliminado');
      setDeletingId(null);
      setDeletingType(null);
    } catch (error) {
      toast.error('Error al eliminar usuario');
    }
  };

  const deleteType = async (id: string) => {
    try {
      await dbService.deleteProductType(id);
      setProductTypes(productTypes.filter(t => t.id !== id));
      toast.success('Tipo eliminado');
      setDeletingId(null);
      setDeletingType(null);
    } catch (error) {
      toast.error('Error al eliminar tipo');
    }
  };

  const saveGlobalSettings = async () => {
    if (!globalSettings) return;
    setIsSaving(true);
    try {
      await dbService.updateGlobalSettings(globalSettings);
      toast.success('Configuración guardada');
    } catch (error) {
      toast.error('Error al guardar configuración');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50">
      <Navbar />
      <div className="max-w-7xl mx-auto p-4 sm:p-8">
        <h2 className="text-2xl sm:text-3xl font-bold mb-6">Panel de Super Administrador</h2>
        
        {globalSettings?.maintenance_mode && (
          <div className="mb-6 p-4 sm:p-5 bg-gradient-to-r from-amber-500/15 via-orange-500/10 to-amber-500/15 border-2 border-amber-400 rounded-3xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-sm animate-pulse">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-amber-500 text-white flex items-center justify-center shrink-0 shadow-sm">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h4 className="font-black text-amber-950 text-sm flex items-center gap-2">
                  <span>Modo Mantenimiento está ACTIVO</span>
                  <span className="text-[10px] bg-amber-200 text-amber-900 px-2 py-0.5 rounded-full uppercase font-bold tracking-wider">Público Bloqueado</span>
                </h4>
                <p className="text-xs text-amber-900/80 mt-0.5">
                  Los usuarios externos ven la ventana de mantenimiento. Como superadministrador puedes seguir gestionando la plataforma.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 w-full sm:w-auto">
              <button
                type="button"
                onClick={() => setShowMaintenancePreview(true)}
                className="flex-1 sm:flex-none px-4 py-2 bg-white/90 hover:bg-white text-amber-900 font-bold rounded-xl text-xs transition border border-amber-300 cursor-pointer"
              >
                Ver ventana
              </button>
              <button
                type="button"
                disabled={isTogglingMaintenance}
                onClick={() => handleToggleMaintenance(false)}
                className="flex-1 sm:flex-none px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-xl text-xs transition shadow-sm cursor-pointer disabled:opacity-50"
              >
                {isTogglingMaintenance ? 'Desactivando...' : 'Desactivar Ahora'}
              </button>
            </div>
          </div>
        )}

        {(() => {
          const pendingPaymentsCount = catalogs.filter(c => c.settings?.plan?.plan_status === 'pending').length;
          return (
            <div className="flex gap-3 mb-8 overflow-x-auto pb-2 no-scrollbar">
              <button 
                onClick={() => setActiveTab('users')}
                className={cn("px-6 py-3 rounded-2xl font-bold transition-all whitespace-nowrap", activeTab === 'users' ? "bg-orange-600 text-white" : "bg-white text-gray-600")}
              >
                Usuarios
              </button>
              <button 
                onClick={() => setActiveTab('payments')}
                className={cn("px-6 py-3 rounded-2xl font-bold transition-all whitespace-nowrap flex items-center gap-2", activeTab === 'payments' ? "bg-orange-600 text-white" : "bg-white text-gray-600")}
              >
                <span>Aprobar Pagos</span>
                {pendingPaymentsCount > 0 && (
                  <span className="px-2 py-0.5 bg-amber-500 text-white font-black text-xs rounded-full">
                    {pendingPaymentsCount}
                  </span>
                )}
              </button>
              <button 
                onClick={() => setActiveTab('plans')}
                className={cn("px-6 py-3 rounded-2xl font-bold transition-all whitespace-nowrap", activeTab === 'plans' ? "bg-orange-600 text-white" : "bg-white text-gray-600")}
              >
                Planes y Catálogos
              </button>
              <button 
                onClick={() => setActiveTab('types')}
                className={cn("px-6 py-3 rounded-2xl font-bold transition-all whitespace-nowrap", activeTab === 'types' ? "bg-orange-600 text-white" : "bg-white text-gray-600")}
              >
                Tipos de Producto
              </button>
              <button 
                onClick={() => setActiveTab('settings')}
                className={cn("px-6 py-3 rounded-2xl font-bold transition-all whitespace-nowrap", activeTab === 'settings' ? "bg-orange-600 text-white" : "bg-white text-gray-600")}
              >
                Configuración
              </button>
            </div>
          );
        })()}

        <div className="bg-white rounded-[2rem] sm:rounded-3xl shadow-sm p-4 sm:p-8">
          {activeTab === 'users' ? (
            <>
              <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-4 mb-6">
                <div>
                  <h3 className="text-xl font-bold">Gestión Global de Usuarios</h3>
                  <p className="text-xs text-gray-500">Usuarios del sistema con roles administrativos y de acceso</p>
                </div>
                <button 
                  onClick={() => {
                    setEditingUserInitialRole('editor');
                    setEditingUser('new');
                  }}
                  className="bg-orange-600 text-white px-4 py-2 rounded-xl font-bold flex items-center gap-2 self-start sm:self-auto"
                >
                  <Plus className="w-4 h-4" /> Nuevo Usuario
                </button>
              </div>

              {/* Buscador de usuarios y clientes */}
              <div className="relative mb-6">
                <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                <input
                  type="text"
                  value={userSearchTerm}
                  onChange={(e) => setUserSearchTerm(e.target.value)}
                  placeholder="Buscar por usuario, nombre, teléfono, correo, carnet..."
                  className="w-full pl-12 pr-10 py-3 bg-gray-50 hover:bg-gray-100/80 focus:bg-white border border-gray-200 focus:border-orange-500 rounded-2xl outline-none text-sm transition-all focus:ring-4 focus:ring-orange-100 font-medium"
                />
                {userSearchTerm && (
                  <button 
                    type="button"
                    onClick={() => setUserSearchTerm('')}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 p-1 text-gray-400 hover:text-gray-600 rounded-full hover:bg-gray-200 transition"
                    title="Limpiar búsqueda"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              <div className="grid gap-3 mb-10">
                {users.filter(u => !isClientUser(u) && userMatchesSearch(u)).length === 0 ? (
                  <p className="text-sm text-gray-400 py-6 text-center bg-gray-50 rounded-2xl border border-dashed">
                    {userSearchTerm ? 'No se encontraron usuarios de sistema que coincidan con la búsqueda' : 'No hay usuarios de sistema registrados'}
                  </p>
                ) : (
                  users.filter(u => !isClientUser(u) && userMatchesSearch(u)).map(u => (
                    <div key={u.id} className="flex flex-col sm:flex-row sm:items-center justify-between p-4 sm:p-5 border rounded-3xl hover:bg-gray-50 transition-all shadow-sm gap-4 min-w-0">
                      <div className="flex items-center gap-4 min-w-0 flex-1">
                        <div className="w-12 h-12 bg-orange-100 rounded-2xl flex items-center justify-center text-orange-600 font-bold text-xl shrink-0">
                          {(u.full_name || u.username || u.email)?.[0]?.toUpperCase() || '?'}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2 min-w-0">
                            <p className="font-bold text-gray-900 truncate max-w-full">{u.full_name || u.username || 'Sin nombre'}</p>
                            <span className="px-2 py-0.5 bg-orange-50 text-orange-700 border border-orange-100 rounded-lg text-[10px] font-extrabold uppercase shrink-0">
                              {u.role}
                            </span>
                          </div>
                          <p className="text-sm text-gray-500 truncate max-w-full">{u.email && !u.email.endsWith('@catalogo.local') ? u.email : `@${u.username}`}</p>
                          <div className="flex flex-wrap items-center gap-3 text-xs text-gray-500 mt-1 min-w-0">
                            {u.phone && <span className="truncate max-w-full">📞 {u.phone}</span>}
                            {u.ci_number && (
                              <span className="px-2 py-0.5 bg-gray-100 text-gray-700 rounded-md font-mono text-[11px] font-medium shrink-0">
                                🆔 Carnet: {u.ci_number}
                              </span>
                            )}
                            {u.catalog_id && (
                              <span className="text-orange-600 font-medium truncate max-w-full">
                                Catálogo: {catalogs.find(c => c.id === u.catalog_id)?.name || u.catalog_id}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0 justify-end self-end sm:self-auto">
                        <button 
                          onClick={() => setChangingPasswordUser(u)}
                          className="p-3 text-amber-600 hover:bg-amber-50 rounded-2xl transition-colors"
                          title="Cambiar Contraseña"
                        >
                          <Key className="w-5 h-5" />
                        </button>
                        <button 
                          onClick={() => setEditingUser(u)}
                          className="p-3 text-blue-600 hover:bg-blue-50 rounded-2xl transition-colors"
                          title="Editar Usuario"
                        >
                          <Edit className="w-5 h-5" />
                        </button>
                        <button 
                          onClick={() => {
                            setDeletingId(u.id);
                            setDeletingType('user');
                          }}
                          className="p-3 text-red-600 hover:bg-red-50 rounded-2xl transition-colors"
                          title="Eliminar Usuario"
                        >
                          <Trash2 className="w-5 h-5" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>

              {/* Categoría Clientes en SuperAdmin */}
              <div className="border-t border-gray-200 pt-8 mt-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
                  <div>
                    <div className="flex items-center gap-2">
                      <div className="w-8 h-8 bg-blue-100 text-blue-600 rounded-xl flex items-center justify-center font-bold">
                        <Users className="w-4 h-4" />
                      </div>
                      <h3 className="text-xl font-bold text-gray-900">Clientes Globales</h3>
                    </div>
                    <p className="text-xs text-gray-500 mt-1">Clientes de compras registrados en el sistema</p>
                  </div>
                  <button 
                    onClick={() => {
                      setEditingUserInitialRole('client');
                      setEditingUser('new');
                    }}
                    className="bg-blue-600 text-white px-4 py-2 rounded-xl font-bold flex items-center gap-2 text-sm hover:bg-blue-700 transition-colors shadow-sm self-start sm:self-auto"
                  >
                    <Plus className="w-4 h-4" /> Nuevo Cliente
                  </button>
                </div>

                <div className="grid gap-3">
                  {users.filter(u => isClientUser(u) && userMatchesSearch(u)).length === 0 ? (
                    <div className="text-center py-8 bg-gray-50 rounded-2xl border border-dashed border-gray-200">
                      <p className="text-sm text-gray-400">
                        {userSearchTerm ? 'No se encontraron clientes que coincidan con la búsqueda.' : 'No hay clientes registrados en esta categoría aún.'}
                      </p>
                    </div>
                  ) : (
                    users.filter(u => isClientUser(u) && userMatchesSearch(u)).map(client => (
                      <div key={client.id} className="flex flex-col sm:flex-row sm:items-center justify-between p-4 bg-blue-50/30 border border-blue-100 rounded-3xl hover:bg-blue-50/60 transition-colors gap-4 min-w-0">
                        <div className="flex items-center gap-4 min-w-0 flex-1">
                          <div className="w-11 h-11 rounded-2xl bg-blue-100 text-blue-700 font-bold flex items-center justify-center shrink-0 text-base shadow-sm">
                            {(client.full_name || client.username)?.[0]?.toUpperCase() || '?'}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2 flex-wrap min-w-0">
                              <p className="font-bold text-sm text-gray-900 truncate max-w-full">{client.full_name || 'Sin nombre'}</p>
                              <span className="px-2 py-0.5 bg-blue-100 text-blue-800 text-[10px] font-bold rounded-md shrink-0">
                                CLIENTE
                              </span>
                            </div>
                            <div className="flex items-center gap-3 text-xs text-gray-500 flex-wrap mt-0.5 min-w-0">
                              {client.phone && <span className="truncate max-w-full">📞 {client.phone}</span>}
                              {client.ci_number && (
                                <span className="px-2 py-0.5 bg-blue-100/70 text-blue-900 rounded-md font-mono text-[11px] font-medium shrink-0">
                                  🆔 Carnet: {client.ci_number}
                                </span>
                              )}
                              {client.email && !client.email.endsWith('@catalogo.local') && <span className="truncate max-w-full">✉️ {client.email}</span>}
                              {(client.province || client.municipality) && (
                                <span className="flex items-center gap-1 text-gray-600 truncate max-w-full">
                                  <MapPin className="w-3.5 h-3.5 text-orange-500 shrink-0" />
                                  {client.municipality ? `${client.municipality}, ` : ''}{client.province}
                                </span>
                              )}
                              {client.catalog_id && (
                                <span className="text-orange-600 font-medium truncate max-w-full">
                                  Catálogo: {catalogs.find(c => c.id === client.catalog_id)?.name || client.catalog_id}
                                </span>
                              )}
                              {client.gestor && (
                                <span className="px-2 py-0.5 bg-emerald-100 text-emerald-800 text-[10px] font-bold rounded-md shrink-0">
                                  GESTOR: {client.gestor}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0 flex-wrap justify-end self-end sm:self-auto">
                          <button 
                            onClick={() => setConvertingClient(client)}
                            className="px-3 py-1.5 bg-orange-600 hover:bg-orange-700 text-white rounded-xl text-xs font-bold transition-colors flex items-center gap-1 shadow-sm whitespace-nowrap"
                            title="Cambiar rol a Usuario"
                          >
                            <UserCheck className="w-3.5 h-3.5" />
                            <span>Cambiar rol a Usuario</span>
                          </button>
                          <button 
                            onClick={() => setChangingPasswordUser(client)}
                            className="p-2 text-amber-600 hover:bg-amber-100/60 rounded-xl transition-colors"
                            title="Cambiar contraseña"
                          >
                            <Key className="w-4 h-4" />
                          </button>
                          <button 
                            onClick={() => setEditingUser(client)}
                            className="p-2 text-blue-600 hover:bg-blue-100/60 rounded-xl transition-colors"
                            title="Editar cliente"
                          >
                            <Edit className="w-4 h-4" />
                          </button>
                          <button 
                            onClick={() => {
                              setDeletingId(client.id);
                              setDeletingType('user');
                            }}
                            className="p-2 text-red-600 hover:bg-red-100/60 rounded-xl transition-colors"
                            title="Eliminar cliente"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </>
          ) : activeTab === 'payments' ? (
            <PaymentsApprovalTab catalogs={catalogs} users={users} onRefresh={refreshData} />
          ) : activeTab === 'plans' ? (
            <PlansManagementTab globalSettings={globalSettings} catalogs={catalogs} onRefresh={refreshData} />
          ) : activeTab === 'types' ? (
            <>
              <div className="flex justify-between items-center mb-6">
                <h3 className="text-xl font-bold">Tipos de Producto</h3>
                <button 
                  onClick={() => setEditingType('new')}
                  className="bg-orange-600 text-white px-4 py-2 rounded-xl font-bold flex items-center gap-2"
                >
                  <Plus className="w-4 h-4" /> Nuevo Tipo
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {productTypes.map(t => (
                  <div key={t.id} className="p-4 border rounded-2xl flex items-center justify-between hover:bg-gray-50">
                    <div className="flex items-center gap-3">
                      <span className="text-2xl">{t.emoji}</span>
                      <span className="font-bold">{t.name}</span>
                    </div>
                    <div className="flex gap-2">
                      <button onClick={() => setEditingType(t)} className="p-2 text-blue-600 hover:bg-blue-50 rounded-lg"><Edit className="w-4 h-4" /></button>
                      <button 
                        onClick={() => {
                          setDeletingId(t.id);
                          setDeletingType('type');
                        }}
                        className="p-2 text-red-600 hover:bg-red-50 rounded-lg"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <div className="max-w-4xl space-y-12">
              <section className="space-y-6">
                <h3 className="text-xl font-bold flex items-center gap-2">
                  <Palette className="w-5 h-5 text-orange-600" />
                  Personalización Visual
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 bg-gray-50 p-6 rounded-3xl border border-gray-100">
                  <div>
                    <label className="block text-sm font-bold text-gray-500 uppercase mb-2">Logo de la App</label>
                    <div className="flex items-center gap-4">
                      <div className="w-20 h-20 bg-white rounded-2xl border-2 border-dashed border-gray-200 flex items-center justify-center overflow-hidden">
                        {globalSettings?.logo ? (
                          <img src={getImageUrl(globalSettings.logo, 'logos')} className="w-full h-full object-contain" />
                        ) : (
                          <Cat className="w-8 h-8 text-gray-300" />
                        )}
                      </div>
                      <input 
                        type="file" accept="image/*" className="hidden" id="global-logo"
                        onChange={async e => {
                          const file = e.target.files?.[0];
                          if (file && globalSettings) {
                            try {
                              const fileName = `global-logo-${Date.now()}-${file.name}`;
                              const publicUrl = await storageService.uploadFile('logos', file, fileName);
                              setGlobalSettings({ ...globalSettings, logo: publicUrl });
                              toast.success('Logo subido (recuerda guardar)');
                            } catch (error) {
                              toast.error('Error al subir logo');
                            }
                          }
                        }}
                      />
                      <label htmlFor="global-logo" className="px-4 py-2 bg-white border rounded-xl font-bold text-sm cursor-pointer hover:bg-gray-50 transition-colors">
                        Cambiar Logo
                      </label>
                    </div>
                  </div>
                  <div>
                    <label className="block text-sm font-bold text-gray-500 uppercase mb-2">Tipografía</label>
                    <select 
                      value={globalSettings?.font_family || 'Inter'}
                      onChange={e => setGlobalSettings(prev => prev ? { ...prev, font_family: e.target.value } : null)}
                      className="w-full px-4 py-2 rounded-xl border-2 border-white focus:border-orange-500 outline-none bg-white font-bold"
                    >
                      <option value="Inter">Inter (Sans)</option>
                      <option value="Roboto">Roboto</option>
                      <option value="Montserrat">Montserrat</option>
                      <option value="Poppins">Poppins</option>
                      <option value="Playfair Display">Playfair Display (Serif)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-bold text-gray-500 uppercase mb-2">Color de Fondo</label>
                    <div className="flex gap-3">
                      <input 
                        type="color"
                        value={globalSettings?.bg_color || '#f9fafb'}
                        onChange={e => setGlobalSettings(prev => prev ? { ...prev, bg_color: e.target.value } : null)}
                        className="w-12 h-12 rounded-xl border-none cursor-pointer"
                      />
                      <input 
                        type="text"
                        value={globalSettings?.bg_color || '#f9fafb'}
                        onChange={e => setGlobalSettings(prev => prev ? { ...prev, bg_color: e.target.value } : null)}
                        className="flex-1 px-4 py-2 rounded-xl border bg-white font-mono text-sm"
                      />
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="bg-gray-50 p-6 rounded-3xl border border-gray-100 space-y-4">
                    <h4 className="font-bold text-sm text-gray-400 uppercase tracking-widest">Barra Superior</h4>
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-bold mb-1">Fondo</label>
                        <input 
                          type="color"
                          value={globalSettings?.top_bar_color || '#ffffff'}
                          onChange={e => setGlobalSettings(prev => prev ? { ...prev, top_bar_color: e.target.value } : null)}
                          className="w-full h-10 rounded-lg cursor-pointer"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold mb-1">Texto</label>
                        <input 
                          type="color"
                          value={globalSettings?.top_bar_text_color || '#000000'}
                          onChange={e => setGlobalSettings(prev => prev ? { ...prev, top_bar_text_color: e.target.value } : null)}
                          className="w-full h-10 rounded-lg cursor-pointer"
                        />
                      </div>
                      <div className="col-span-2">
                        <label className="block text-xs font-bold mb-1">Fuente</label>
                        <select 
                          value={globalSettings?.top_bar_font || 'Inter'}
                          onChange={e => setGlobalSettings(prev => prev ? { ...prev, top_bar_font: e.target.value } : null)}
                          className="w-full px-3 py-2 rounded-lg border border-gray-200 outline-none text-sm font-bold"
                        >
                          {FONTS.map(font => (
                            <option key={font} value={font}>{font}</option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>
                  <div className="bg-gray-50 p-6 rounded-3xl border border-gray-100 space-y-4">
                    <h4 className="font-bold text-sm text-gray-400 uppercase tracking-widest">Barra Inferior</h4>
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-bold mb-1">Fondo</label>
                        <input 
                          type="color"
                          value={globalSettings?.bottom_bar_color || '#ffffff'}
                          onChange={e => setGlobalSettings(prev => prev ? { ...prev, bottom_bar_color: e.target.value } : null)}
                          className="w-full h-10 rounded-lg cursor-pointer"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold mb-1">Texto</label>
                        <input 
                          type="color"
                          value={globalSettings?.bottom_bar_text_color || '#000000'}
                          onChange={e => setGlobalSettings(prev => prev ? { ...prev, bottom_bar_text_color: e.target.value } : null)}
                          className="w-full h-10 rounded-lg cursor-pointer"
                        />
                      </div>
                      <div className="col-span-2">
                        <label className="block text-xs font-bold mb-1">Fuente</label>
                        <select 
                          value={globalSettings?.bottom_bar_font || 'Inter'}
                          onChange={e => setGlobalSettings(prev => prev ? { ...prev, bottom_bar_font: e.target.value } : null)}
                          className="w-full px-3 py-2 rounded-lg border border-gray-200 outline-none text-sm font-bold"
                        >
                          {FONTS.map(font => (
                            <option key={font} value={font}>{font}</option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>
                </div>
              </section>

              <section className="space-y-6">
                <h3 className="text-xl font-bold flex items-center gap-2">
                  <Settings className="w-5 h-5 text-orange-600" />
                  Pie de Página Global
                </h3>
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium mb-1">Acerca de</label>
                  <textarea 
                    value={globalSettings?.footer?.about || ''}
                    onChange={e => setGlobalSettings(prev => prev ? { ...prev, footer: { ...prev.footer, about: e.target.value } } : null)}
                    className="w-full px-4 py-2 rounded-xl border-2 border-orange-100 focus:border-orange-500 outline-none h-32"
                    placeholder="Información sobre la plataforma..."
                  />
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium mb-1">Horario</label>
                    <input 
                      type="text"
                      value={globalSettings?.footer?.schedule || ''}
                      onChange={e => setGlobalSettings(prev => prev ? { ...prev, footer: { ...prev.footer, schedule: e.target.value } } : null)}
                      className="w-full px-4 py-2 rounded-xl border-2 border-orange-100 focus:border-orange-500 outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-1">Email</label>
                    <input 
                      type="email"
                      value={globalSettings?.footer?.email || ''}
                      onChange={e => setGlobalSettings(prev => prev ? { ...prev, footer: { ...prev.footer, email: e.target.value } } : null)}
                      className="w-full px-4 py-2 rounded-xl border-2 border-orange-100 focus:border-orange-500 outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-1">Teléfono</label>
                    <input 
                      type="tel"
                      value={globalSettings?.footer?.phone || ''}
                      onChange={e => setGlobalSettings(prev => prev ? { ...prev, footer: { ...prev.footer, phone: e.target.value } } : null)}
                      className="w-full px-4 py-2 rounded-xl border-2 border-orange-100 focus:border-orange-500 outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-1">WhatsApp</label>
                    <input 
                      type="text"
                      value={globalSettings?.footer?.whatsapp || ''}
                      onChange={e => setGlobalSettings(prev => prev ? { ...prev, footer: { ...prev.footer, whatsapp: e.target.value } } : null)}
                      className="w-full px-4 py-2 rounded-xl border-2 border-orange-100 focus:border-orange-500 outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-1">Dirección</label>
                    <input 
                      type="text"
                      value={globalSettings?.footer?.address || ''}
                      onChange={e => setGlobalSettings(prev => prev ? { ...prev, footer: { ...prev.footer, address: e.target.value } } : null)}
                      className="w-full px-4 py-2 rounded-xl border-2 border-orange-100 focus:border-orange-500 outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-1">URL de Ubicación (Google Maps)</label>
                    <input 
                      type="text"
                      value={globalSettings?.footer?.map_url || ''}
                      onChange={e => setGlobalSettings(prev => prev ? { ...prev, footer: { ...prev.footer, map_url: e.target.value } } : null)}
                      className="w-full px-4 py-2 rounded-xl border-2 border-orange-100 focus:border-orange-500 outline-none"
                    />
                  </div>
                </div>
              </div>
            </section>

              <div className="pt-8 border-t">
                <button 
                  onClick={saveGlobalSettings}
                  disabled={isSaving}
                  className="w-full sm:w-auto px-12 py-4 bg-orange-600 text-white rounded-2xl font-bold hover:bg-orange-700 transition-all shadow-xl shadow-orange-100 disabled:opacity-50"
                >
                  {isSaving ? 'Guardando...' : 'Guardar Todos los Cambios'}
                </button>
              </div>

              {/* SECCIÓN MODO MANTENIMIENTO (Al fondo por debajo del botón guardar cambios) */}
              <div className="pt-8 border-t-2 border-dashed border-gray-200">
                <section className="bg-gradient-to-br from-amber-50 via-orange-50/40 to-amber-100/50 p-6 sm:p-8 rounded-3xl border-2 border-amber-200/90 shadow-sm space-y-6">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-6">
                    <div className="flex items-start gap-4">
                      <div className={cn(
                        "w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 shadow-sm transition-all",
                        globalSettings?.maintenance_mode 
                          ? "bg-amber-500 text-white shadow-amber-200" 
                          : "bg-emerald-500 text-white shadow-emerald-200"
                      )}>
                        {globalSettings?.maintenance_mode ? (
                          <AlertTriangle className="w-6 h-6 animate-pulse" />
                        ) : (
                          <CheckCircle2 className="w-6 h-6" />
                        )}
                      </div>
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="text-xl font-black text-gray-900">Modo Mantenimiento de la Plataforma</h3>
                          <span className={cn(
                            "text-xs px-2.5 py-1 rounded-full font-bold uppercase tracking-wider",
                            globalSettings?.maintenance_mode 
                              ? "bg-amber-200 text-amber-900 border border-amber-300" 
                              : "bg-emerald-100 text-emerald-800 border border-emerald-200"
                          )}>
                            {globalSettings?.maintenance_mode ? '🔴 En Mantenimiento' : '🟢 En Línea (Normal)'}
                          </span>
                        </div>
                        <p className="text-xs sm:text-sm text-gray-600 mt-1 max-w-xl">
                          Al activarlo, cualquier usuario que entre en Cloudflare Pages verá una ventana llamativa que dice que la plataforma está en mantenimiento y mejoras breves. Tú como superadministrador conservas acceso completo.
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-col items-stretch sm:items-end gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={isTogglingMaintenance}
                        onClick={() => handleToggleMaintenance()}
                        className={cn(
                          "px-6 py-3.5 rounded-2xl font-bold text-sm shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-95 disabled:opacity-50",
                          globalSettings?.maintenance_mode
                            ? "bg-amber-600 hover:bg-amber-700 text-white shadow-amber-200"
                            : "bg-gray-900 hover:bg-black text-white"
                        )}
                      >
                        <Power className={cn("w-4 h-4", isTogglingMaintenance && "animate-spin")} />
                        <span>
                          {isTogglingMaintenance 
                            ? 'Cambiando...' 
                            : globalSettings?.maintenance_mode 
                              ? 'Desactivar Mantenimiento' 
                              : 'Activar Modo Mantenimiento'}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setShowMaintenancePreview(true)}
                        className="text-xs font-bold text-orange-600 hover:text-orange-700 underline flex items-center justify-center gap-1 cursor-pointer py-1"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        Previsualizar ventana de mantenimiento
                      </button>
                    </div>
                  </div>

                  <div className="pt-4 border-t border-amber-200/80 space-y-2">
                    <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider">
                      Mensaje Personalizado para los Usuarios
                    </label>
                    <textarea
                      value={globalSettings?.maintenance_message || ''}
                      onChange={(e) => setGlobalSettings(prev => prev ? { ...prev, maintenance_message: e.target.value } : null)}
                      placeholder="Estamos realizando mejoras y actualizaciones que necesitan una pausa del servicio por poco tiempo. Nos disculpamos por las molestias ocasionadas y estamos tratando de estar en línea de nuevo en el menor tiempo posible."
                      rows={3}
                      className="w-full px-4 py-3 rounded-2xl border border-amber-200 bg-white focus:border-orange-500 focus:ring-4 focus:ring-orange-100 outline-none text-sm text-gray-800 transition"
                    />
                    <div className="flex justify-between items-center text-[11px] text-gray-500">
                      <span>Si se deja en blanco, se mostrará el mensaje oficial por defecto.</span>
                      <button
                        type="button"
                        onClick={saveGlobalSettings}
                        disabled={isSaving}
                        className="text-orange-600 hover:text-orange-700 font-bold underline cursor-pointer"
                      >
                        {isSaving ? 'Guardando...' : 'Guardar mensaje ahora'}
                      </button>
                    </div>
                  </div>
                </section>
              </div>
            </div>
          )}
        </div>
      </div>

      <AnimatePresence>
        {deletingId && deletingType && (
          <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-[110] p-4">
            <motion.div 
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="bg-white p-8 rounded-3xl w-full max-w-sm shadow-2xl text-center"
            >
              <div className="w-16 h-16 bg-red-100 text-red-600 rounded-full flex items-center justify-center mx-auto mb-4">
                <Trash2 className="w-8 h-8" />
              </div>
              <h3 className="text-xl font-bold mb-2">
                ¿Eliminar {deletingType === 'user' ? 'usuario' : 'tipo de producto'}?
              </h3>
              <p className="text-gray-500 mb-6">Esta acción no se puede deshacer.</p>
              <div className="flex gap-3">
                <button 
                  onClick={() => {
                    if (deletingType === 'user') deleteUser(deletingId);
                    else if (deletingType === 'type') deleteType(deletingId);
                  }}
                  className="flex-1 bg-red-600 text-white py-3 rounded-xl font-bold hover:bg-red-700"
                >
                  Eliminar
                </button>
                <button 
                  onClick={() => {
                    setDeletingId(null);
                    setDeletingType(null);
                  }}
                  className="flex-1 bg-gray-100 text-gray-600 py-3 rounded-xl font-bold hover:bg-gray-200"
                >
                  Cancelar
                </button>
              </div>
            </motion.div>
          </div>
        )}
        {editingUser && (
          <UserModal 
            user={editingUser === 'new' ? null : editingUser}
            initialRole={editingUserInitialRole}
            onClose={() => {
              setEditingUser(null);
              setEditingUserInitialRole(undefined);
            }}
            onSave={refreshData}
          />
        )}
        {convertingClient && (
          <ConvertClientToUserModal
            client={convertingClient}
            onClose={() => setConvertingClient(null)}
            onSave={refreshData}
          />
        )}
        {changingPasswordUser && (
          <ChangePasswordModal
            targetUser={changingPasswordUser}
            onClose={() => setChangingPasswordUser(null)}
            onSuccess={refreshData}
          />
        )}
        {editingType && (
          <ProductTypeModal 
            type={editingType === 'new' ? null : editingType}
            onClose={() => setEditingType(null)}
            onSave={refreshData}
          />
        )}
        {showMaintenancePreview && (
          <div className="fixed inset-0 z-[120] overflow-y-auto bg-black/90">
            <button
              onClick={() => setShowMaintenancePreview(false)}
              className="fixed top-4 right-4 z-[130] px-4 py-2 bg-white hover:bg-gray-100 text-gray-900 font-bold rounded-2xl shadow-2xl flex items-center gap-2 cursor-pointer transition text-xs sm:text-sm"
            >
              <X className="w-4 h-4" />
              <span>Cerrar Vista Previa</span>
            </button>
            <MaintenanceScreen
              settings={globalSettings}
              onCheckStatus={() => setShowMaintenancePreview(false)}
              onAdminLoginClick={() => setShowMaintenancePreview(false)}
            />
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};

const ProductTypeModal = ({ 
  type, 
  onClose, 
  onSave 
}: { 
  type?: ProductType | null, 
  onClose: () => void, 
  onSave: () => void 
}) => {
  const [formData, setFormData] = useState<Partial<ProductType>>({
    name: type?.name || '',
    emoji: type?.emoji || '📦'
  });

  useEffect(() => {
    setFormData({
      name: type?.name || '',
      emoji: type?.emoji || '📦'
    });
  }, [type]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (type?.id) {
        await dbService.updateProductType(type.id, {
          name: formData.name || '',
          emoji: formData.emoji || '📦'
        });
      } else {
        await dbService.createProductType({
          name: formData.name || '',
          emoji: formData.emoji || '📦'
        });
      }
      toast.success('Tipo de producto guardado');
      onSave();
      onClose();
    } catch (error) {
      toast.error('Error al guardar el tipo');
    }
  };

  const quickEmojis = ['📦', '🥤', '🍰', '🍕', '🥩', '🍏', '🧴', '📱', '👕', '👟', '🏠', '💊', '🚗', '🎒'];

  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-start justify-center pt-3 sm:pt-6 z-[100] p-2 sm:p-4">
      <motion.div 
        initial={{ scale: 0.9, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        className="bg-white p-4 sm:p-6 rounded-3xl w-full max-w-md shadow-2xl space-y-4"
      >
        <div className="flex items-center justify-between border-b pb-3">
          <h2 className="text-lg font-bold text-gray-900">{type ? 'Editar Tipo de Producto' : 'Nuevo Tipo de Producto'}</h2>
          <button onClick={onClose} className="p-1.5 hover:bg-gray-100 rounded-full text-gray-500">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-2">Nombre del Tipo</label>
            <input 
              type="text" required
              placeholder="Ej: Bebidas, Lácteos, Electrónica..."
              className="w-full px-4 py-3 rounded-2xl border border-gray-200 focus:border-orange-500 outline-none text-sm font-medium"
              value={formData.name || ''}
              onChange={e => setFormData({ ...formData, name: e.target.value })}
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-2">Emoji del Tipo</label>
            <div className="flex items-center gap-3">
              <input 
                type="text" required
                className="w-20 px-3 py-3 rounded-2xl border border-gray-200 focus:border-orange-500 outline-none text-center text-2xl font-bold"
                value={formData.emoji || ''}
                onChange={e => setFormData({ ...formData, emoji: e.target.value })}
              />
              <span className="text-xs text-gray-500 font-medium leading-tight">Escribe un emoji o selecciona uno de los sugeridos</span>
            </div>

            <div className="flex flex-wrap gap-2 mt-3 p-3 bg-gray-50 rounded-2xl border border-gray-100">
              {quickEmojis.map(emoji => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => setFormData({ ...formData, emoji })}
                  className={cn(
                    "w-9 h-9 rounded-xl flex items-center justify-center text-lg hover:bg-orange-100 transition-all cursor-pointer",
                    formData.emoji === emoji ? "bg-orange-200 scale-110 border border-orange-400 shadow-sm" : "bg-white border border-gray-200"
                  )}
                >
                  {emoji}
                </button>
              ))}
            </div>
          </div>

          <div className="flex gap-3 pt-2">
            <button type="submit" className="flex-1 bg-orange-600 text-white py-3 rounded-2xl font-bold hover:bg-orange-700 transition-colors shadow-md">
              Guardar
            </button>
            <button type="button" onClick={onClose} className="flex-1 bg-gray-100 text-gray-700 py-3 rounded-2xl font-bold hover:bg-gray-200 transition-colors">
              Cancelar
            </button>
          </div>
        </form>
      </motion.div>
    </div>
  );
};

const AuthPage = ({ type }: { type: 'login' | 'register' }) => {
  const [identifier, setIdentifier] = useState('');
  const [username, setUsername] = useState('');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [repeatPassword, setRepeatPassword] = useState('');
  const [keepLoggedIn, setKeepLoggedIn] = useState(true);
  const [loading, setLoading] = useState(false);
  const { setAuth } = useAuthStore();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const redirectTarget = searchParams.get('redirect');
  const planTarget = searchParams.get('plan');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;

    if (type === 'register' && password !== repeatPassword) {
      toast.error('Las contraseñas no coinciden');
      return;
    }

    setLoading(true);
    try {
      if (type === 'login') {
        const data = await authService.login(identifier, password);
        if (data && data.user) {
          let profile = await authService.getProfile(data.user.id);
          
          if (!profile) {
            profile = {
              id: data.user.id,
              email: data.user.email || '',
              role: data.user.email?.toLowerCase() === 'frandyj91@gmail.com' ? 'superadmin' : 'editor',
              username: identifier,
              full_name: identifier
            };
          }

          // Bootstrap Super Admin if email matches
          if (data.user.email?.toLowerCase() === 'frandyj91@gmail.com' && profile.role !== 'superadmin') {
            try {
              profile = await dbService.updateProfile(profile.id, { role: 'superadmin' });
            } catch (e) {
              console.warn('Could not auto-promote to superadmin via frontend. Please run SQL command in Supabase dashboard.');
            }
          }

          // Persist user session based on keepLoggedIn checkbox
          try {
            if (keepLoggedIn) {
              localStorage.setItem('app_active_user', JSON.stringify(profile));
              sessionStorage.removeItem('app_active_user');
            } else {
              sessionStorage.setItem('app_active_user', JSON.stringify(profile));
              localStorage.removeItem('app_active_user');
            }
          } catch (e) {
            console.warn('Could not save user session to storage:', e);
          }

          setAuth(profile, data.session);
          toast.success('Bienvenido');

          const destination = (redirectTarget && redirectTarget !== '/crear-catalogo') 
            ? redirectTarget 
            : '/';
          navigate(destination);
        } else {
          toast.error('Usuario o contraseña incorrectos');
        }
      } else {
        const cleanEmail = email.trim();
        const cleanUsername = username.trim();
        const cleanFullName = fullName.trim();
        const cleanPhone = phone.trim();
        const isSuperAdmin = cleanEmail.toLowerCase() === 'frandyj91@gmail.com';
        const regRes = await authService.register(cleanEmail, password, {
          username: cleanUsername,
          full_name: cleanFullName,
          phone: cleanPhone,
          role: isSuperAdmin ? 'superadmin' : 'user'
        });

        const serverUser = (regRes as any)?.session?.user;
        const registeredUser: User = {
          id: serverUser?.id || regRes?.user?.id || `usr_${Date.now()}`,
          email: serverUser?.email || cleanEmail,
          username: serverUser?.username || cleanUsername,
          full_name: serverUser?.full_name || cleanFullName || cleanUsername,
          phone: serverUser?.phone ?? cleanPhone,
          role: serverUser?.role || (isSuperAdmin ? 'superadmin' : 'user'),
          catalog_id: serverUser?.catalog_id ?? null
        };

        try {
          localStorage.setItem('app_active_user', JSON.stringify(registeredUser));
        } catch (e) {}

        setAuth(registeredUser, (regRes as any)?.session || { user: registeredUser });
        toast.success('¡Registro completado con éxito!');

        // Never automatically redirect to choose a plan on registration
        const destination = (redirectTarget && redirectTarget !== '/crear-catalogo') 
          ? redirectTarget 
          : '/';

        navigate(destination);
      }
    } catch (error: any) {
      toast.error(error?.message || 'Error al registrar usuario');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-orange-50 flex items-center justify-center p-4">
      <motion.div 
        initial={{ y: 20, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        className="bg-white p-6 sm:p-8 rounded-3xl w-full max-w-md shadow-2xl relative max-h-[95vh] overflow-y-auto"
      >
        <button 
          onClick={() => navigate('/')}
          className="absolute top-4 right-4 sm:top-6 sm:right-6 p-2 hover:bg-gray-100 rounded-full transition-colors text-gray-400 hover:text-gray-600"
        >
          <X className="w-5 h-5 sm:w-6 h-6" />
        </button>
        <Link to="/" className="flex items-center justify-center gap-2 mb-6 sm:mb-8 text-orange-600 font-bold text-xl sm:text-2xl">
          <Cat className="w-8 h-8 sm:w-10 h-10" />
          TuCATalogo
        </Link>
        <PWAInstallNotice />
        <h2 className="text-2xl font-bold text-center mb-6">{type === 'login' ? 'Iniciar Sesión' : 'Crear Cuenta'}</h2>
        <form onSubmit={handleSubmit} className="space-y-4">
          {type === 'login' ? (
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Email o Usuario</label>
              <input 
                type="text" 
                required
                className="w-full px-4 py-2 rounded-xl border focus:ring-2 focus:ring-orange-500 outline-none"
                value={identifier || ''}
                onChange={e => setIdentifier(e.target.value)}
              />
            </div>
          ) : (
            <>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Nombre Completo</label>
                <input 
                  type="text" 
                  required
                  className="w-full px-4 py-2 rounded-xl border focus:ring-2 focus:ring-orange-500 outline-none"
                  value={fullName || ''}
                  onChange={e => setFullName(e.target.value)}
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Usuario</label>
                <input 
                  type="text" 
                  required
                  className="w-full px-4 py-2 rounded-xl border focus:ring-2 focus:ring-orange-500 outline-none"
                  value={username || ''}
                  onChange={e => setUsername(e.target.value)}
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Email</label>
                <input 
                  type="email" 
                  required
                  className="w-full px-4 py-2 rounded-xl border focus:ring-2 focus:ring-orange-500 outline-none"
                  value={email || ''}
                  onChange={e => setEmail(e.target.value)}
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Teléfono</label>
                <input 
                  type="tel" 
                  required
                  className="w-full px-4 py-2 rounded-xl border focus:ring-2 focus:ring-orange-500 outline-none"
                  value={phone || ''}
                  onChange={e => setPhone(e.target.value)}
                />
              </div>
            </>
          )}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Contraseña</label>
            <input 
              type="password" 
              required
              className="w-full px-4 py-2 rounded-xl border focus:ring-2 focus:ring-orange-500 outline-none"
              value={password || ''}
              onChange={e => setPassword(e.target.value)}
            />
          </div>
          {type === 'login' && (
            <div className="flex items-center gap-2">
              <input 
                type="checkbox" 
                id="keepLoggedIn"
                className="w-4 h-4 text-orange-600 border-gray-300 rounded focus:ring-orange-500"
                checked={keepLoggedIn}
                onChange={e => setKeepLoggedIn(e.target.checked)}
              />
              <label htmlFor="keepLoggedIn" className="text-sm text-gray-600 cursor-pointer">Mantener conectado</label>
            </div>
          )}
          {type === 'register' && (
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Repetir Contraseña</label>
              <input 
                type="password" 
                required
                className="w-full px-4 py-2 rounded-xl border focus:ring-2 focus:ring-orange-500 outline-none"
                value={repeatPassword || ''}
                onChange={e => setRepeatPassword(e.target.value)}
              />
            </div>
          )}
          <button 
            type="submit" 
            disabled={loading}
            className="w-full bg-orange-600 text-white py-3 rounded-xl font-bold hover:bg-orange-700 transition-all shadow-lg shadow-orange-100 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {loading ? 'Procesando...' : (type === 'login' ? 'Entrar' : 'Registrarse')}
          </button>
        </form>
        <p className="mt-6 text-center text-sm text-gray-500">
          {type === 'login' ? '¿No tienes cuenta?' : '¿Ya tienes cuenta?'}
          <Link 
            to={type === 'login' ? `/register${searchParams.toString() ? `?${searchParams.toString()}` : ''}` : `/login${searchParams.toString() ? `?${searchParams.toString()}` : ''}`} 
            className="ml-1 text-orange-600 font-bold"
          >
            {type === 'login' ? 'Regístrate' : 'Entra'}
          </Link>
        </p>
      </motion.div>
    </div>
  );
};

// --- SELECT PRODUCT MODAL ---

const SelectProductModal = ({
  products,
  catalog,
  onClose,
  onSelectProduct
}: {
  products: Product[],
  catalog: Catalog,
  onClose: () => void,
  onSelectProduct: (product: Product, quantity: number, price: number) => void
}) => {
  const [search, setSearch] = useState('');
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [quantity, setQuantity] = useState<number | ''>(1);

  const effectiveRate = catalog.exchange_rate + (catalog.settings?.exchange_rate_margin || 0);
  const isWholesaleActive = catalog.settings?.sale_type_wholesale !== false;
  const isRetailOnly = !isWholesaleActive && catalog.settings?.sale_type_retail !== false;

  const getProductPrice = (p: Product) => {
    if (isRetailOnly) {
      return (p.classification === 'sale' && p.sale_price) ? p.sale_price : (p.cup_price || 0);
    }
    const wholesalePrice = p.custom_wholesale_price_mn || roundPrice(p.ref_price * effectiveRate);
    if (catalog.settings?.sale_type_retail === false) {
      return wholesalePrice;
    }
    return p.cup_price || wholesalePrice || 0;
  };

  const filtered = products.filter(p => {
    if (p.is_active === false || p.classification === 'out') return false;
    const q = (search || '').toLowerCase();
    return (
      (p.name || '').toLowerCase().includes(q) ||
      (p.code ? String(p.code).toLowerCase().includes(q) : false)
    );
  });

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[130] flex items-start justify-center pt-2 sm:pt-4 p-2 sm:p-4">
      <motion.div 
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.95 }}
        className="bg-white rounded-3xl p-3.5 sm:p-4 max-w-lg w-full shadow-2xl max-h-[92vh] flex flex-col"
      >
        <div className="flex justify-between items-center pb-2.5 mb-2.5 border-b">
          <h3 className="font-bold text-base sm:text-lg text-gray-900">Seleccionar Producto</h3>
          <button onClick={onClose} className="p-1.5 hover:bg-gray-100 rounded-full transition-colors"><X className="w-5 h-5" /></button>
        </div>

        {!selectedProduct ? (
          <>
            <div className="relative mb-4">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              <input 
                type="text" 
                placeholder="Buscar por nombre o código..."
                value={search}
                onChange={e => setSearch(e.target.value)}
                className="w-full pl-9 pr-4 py-2.5 rounded-xl bg-gray-50 border border-gray-200 outline-none text-sm font-medium"
              />
            </div>

            <div className="flex-1 overflow-y-auto space-y-2 pr-1">
              {filtered.length === 0 ? (
                <p className="text-center text-sm text-gray-400 py-8">No se encontraron productos</p>
              ) : (
                filtered.map(p => {
                  const price = getProductPrice(p);
                  return (
                    <div 
                      key={p.id}
                      onClick={() => {
                        setSelectedProduct(p);
                        setQuantity(isRetailOnly ? 1 : (p.min_wholesale_qty || 1));
                      }}
                      className="flex items-center gap-3 p-3 rounded-2xl hover:bg-orange-50/60 border border-gray-100 cursor-pointer transition-all"
                    >
                      <div className="w-12 h-12 rounded-xl bg-gray-100 overflow-hidden shrink-0">
                        {p.photos?.[0] && <img src={getImageUrl(p.photos[0], 'products')} className="w-full h-full object-cover" />}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="font-bold text-sm truncate">{p.name}</p>
                        {p.code && <span className="text-[10px] font-extrabold text-gray-400 uppercase">[{p.code}]</span>}
                      </div>
                      <div className="text-right shrink-0">
                        <span className="font-black text-orange-600 text-sm">{formatPrice(price)}</span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </>
        ) : (
          <div className="space-y-6 my-auto py-4">
            <div className="flex items-center gap-4 bg-orange-50 p-4 rounded-2xl border border-orange-100">
              <div className="w-16 h-16 rounded-xl bg-white overflow-hidden shrink-0">
                {selectedProduct.photos?.[0] && <img src={getImageUrl(selectedProduct.photos[0], 'products')} className="w-full h-full object-cover" />}
              </div>
              <div>
                <p className="font-bold text-gray-900">{selectedProduct.name}</p>
                <p className="text-sm font-black text-orange-600">{formatPrice(getProductPrice(selectedProduct))} / ud.</p>
              </div>
            </div>

            {(() => {
              const minQty = isRetailOnly ? 1 : (selectedProduct.min_wholesale_qty || 1);
              const numericQty = typeof quantity === 'number' ? quantity : 0;
              const isValidQty = typeof quantity === 'number' && quantity >= minQty;

              return (
                <>
                  <div>
                    <label className="block text-xs font-bold text-gray-500 uppercase mb-2">Cantidad a Añadir</label>
                    <div className="flex items-center justify-center gap-4 bg-gray-50 p-3 rounded-2xl border border-gray-200">
                      <button 
                        type="button"
                        onClick={() => {
                          setQuantity(prev => {
                            const curr = typeof prev === 'number' ? prev : minQty;
                            return Math.max(minQty, curr - 1);
                          });
                        }}
                        className="w-10 h-10 bg-white rounded-xl font-bold shadow-sm hover:bg-gray-100 text-lg cursor-pointer"
                      >
                        -
                      </button>
                      <input 
                        type="number"
                        min={minQty}
                        value={quantity}
                        onChange={e => {
                          const val = e.target.value;
                          if (val === '') {
                            setQuantity('');
                          } else {
                            const parsed = parseInt(val, 10);
                            setQuantity(isNaN(parsed) ? '' : Math.max(0, parsed));
                          }
                        }}
                        placeholder={String(minQty)}
                        className={cn(
                          "w-20 text-center font-black text-xl bg-transparent outline-none transition-colors",
                          !isValidQty && quantity !== '' ? "text-red-600" : "text-gray-900"
                        )}
                      />
                      <button 
                        type="button"
                        onClick={() => {
                          setQuantity(prev => {
                            const curr = typeof prev === 'number' ? prev : 0;
                            return curr + 1;
                          });
                        }}
                        className="w-10 h-10 bg-white rounded-xl font-bold shadow-sm hover:bg-gray-100 text-lg cursor-pointer"
                      >
                        +
                      </button>
                    </div>

                    {!isValidQty && (
                      <p className="text-xs text-red-500 font-bold text-center mt-2">
                        {quantity === '' ? 'Por favor escribe una cantidad' : `Cantidad mínima requerida: ${minQty} unidades`}
                      </p>
                    )}
                  </div>

                  <div className="flex gap-3">
                    <button 
                      type="button"
                      disabled={!isValidQty}
                      onClick={() => {
                        if (!isValidQty || typeof quantity !== 'number') return;
                        const price = getProductPrice(selectedProduct);
                        onSelectProduct(selectedProduct, quantity, price);
                        onClose();
                      }}
                      className={cn(
                        "flex-1 py-3 rounded-2xl font-bold transition-all shadow-lg",
                        isValidQty
                          ? "bg-orange-600 text-white hover:bg-orange-700 shadow-orange-100 cursor-pointer"
                          : "bg-gray-200 text-gray-400 cursor-not-allowed shadow-none"
                      )}
                    >
                      Añadir al Pedido {isValidQty ? `(${formatPrice(getProductPrice(selectedProduct) * numericQty)})` : `(Mín: ${minQty} un.)`}
                    </button>
                    <button 
                      type="button"
                      onClick={() => setSelectedProduct(null)}
                      className="px-4 bg-gray-100 text-gray-700 py-3 rounded-2xl font-bold hover:bg-gray-200 transition-colors cursor-pointer"
                    >
                      Volver
                    </button>
                  </div>
                </>
              );
            })()}
          </div>
        )}
      </motion.div>
    </div>
  );
};

// --- EDIT ORDER MODAL ---

const EditOrderModal = ({
  order,
  catalog,
  products,
  onClose,
  onSave
}: {
  order: Order,
  catalog: Catalog,
  products: Product[],
  onClose: () => void,
  onSave: () => void
}) => {
  const { user } = useAuthStore();
  const isWholesaleActive = catalog?.settings?.sale_type_wholesale !== false;
  const isRetailActive = catalog?.settings?.sale_type_retail !== false;
  const isRetailOnly = !isWholesaleActive && isRetailActive;
  const canBypassMinQty = isRetailOnly || ['admin', 'editor', 'superadmin', 'super_admin', 'administrador_de_catalogo'].includes(user?.role || '');
  const showRefAsUsd = catalog?.settings?.show_ref_as_usd === true;
  const refExtension = showRefAsUsd ? 'USD' : 'REF';
  const [productTypes, setProductTypes] = useState<ProductType[]>([]);
  const [clientName, setClientName] = useState<string>('Cliente');

  // Cart / Items State initialized from order.items
  const [cart, setCart] = useState<Array<{ product: Product; qty: number; pay_currency?: 'REF' | 'MN' }>>(() => {
    return (order.items || []).map(item => {
      const foundProduct = products.find(p => p.id === item.product_id);
      const productObj: Product = foundProduct || {
        id: item.product_id,
        catalog_id: catalog.id,
        name: item.name,
        description: '',
        photos: [],
        ref_price: item.price,
        cup_price: item.price,
        classification: 'stock',
        min_wholesale_qty: 1,
        created_at: new Date().toISOString(),
        code: item.product_code,
        is_active: true
      };
      return {
        product: productObj,
        qty: item.quantity,
        pay_currency: item.pay_currency || 'MN'
      };
    });
  });

  const [isSaving, setIsSaving] = useState(false);
  const [usersList, setUsersList] = useState<any[]>([]);
  const [clientObj, setClientObj] = useState<any | null>(null);
  const [showClientDetailModal, setShowClientDetailModal] = useState(false);

  // Product Selection Modal
  const [showProductPicker, setShowProductPicker] = useState(false);
  const [showScanner, setShowScanner] = useState(false);
  const [selectedProductForDetail, setSelectedProductForDetail] = useState<Product | null>(null);
  const [productSearch, setProductSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [showCategoryDropdown, setShowCategoryDropdown] = useState(false);

  useEffect(() => {
    dbService.getProductTypes().then(data => setProductTypes(data || [])).catch(() => {});
    dbService.getUsers().then(users => {
      setUsersList(users || []);
      if (order.user_id) {
        const u = users?.find((user: any) => user.id === order.user_id);
        if (u) {
          setClientObj(u);
          const isEmpresa = u.client_type === 'empresa' || !!u.company_name;
          setClientName(isEmpresa ? (u.company_name || u.full_name) : (u.full_name || u.username || 'Cliente'));
        }
      }
    }).catch(() => {});
  }, [catalog?.id, order.user_id]);

  // Cart operations
  const updateUnits = (index: number, delta: number) => {
    setCart(prev => prev.map((item, i) => {
      if (i === index) {
        const minQty = isRetailOnly ? 1 : (Number(item.product.min_wholesale_qty) || 1);
        const floorQty = canBypassMinQty ? 1 : minQty;
        const current = typeof item.qty === 'number' ? item.qty : minQty;
        const newQty = Math.max(floorQty, current + delta);
        return { ...item, qty: newQty };
      }
      return item;
    }));
  };

  const updateBoxes = (index: number, deltaBoxes: number) => {
    setCart(prev => prev.map((item, i) => {
      if (i === index) {
        const minQty = isRetailOnly ? 1 : (Number(item.product.min_wholesale_qty) || 1);
        const floorQty = canBypassMinQty ? 1 : minQty;
        const boxUnitsNum = Number(item.product.units_per_box);
        const hasBoxes = !isRetailOnly && !isNaN(boxUnitsNum) && boxUnitsNum > 0;
        const boxUnits = hasBoxes ? boxUnitsNum : minQty;
        const current = typeof item.qty === 'number' ? item.qty : minQty;
        const newQty = Math.max(floorQty, current + (deltaBoxes * boxUnits));
        return { ...item, qty: newQty };
      }
      return item;
    }));
  };

  const setExactUnits = (index: number, rawVal: string) => {
    setCart(prev => prev.map((item, i) => {
      if (i === index) {
        if (rawVal === '') {
          return { ...item, qty: '' };
        }
        const parsed = parseInt(rawVal, 10);
        return { ...item, qty: isNaN(parsed) ? '' : Math.max(0, parsed) };
      }
      return item;
    }));
  };

  const togglePayCurrency = (index: number, currency: 'REF' | 'MN') => {
    setCart(prev => prev.map((item, i) => i === index ? { ...item, pay_currency: currency } : item));
  };

  const removeItem = (index: number) => {
    setCart(prev => prev.filter((_, i) => i !== index));
  };

  const handleAddProductToCart = (product: Product, quantity: number, payCurrency: 'MN' | 'REF' = 'MN') => {
    setCart(prev => {
      const existingIndex = prev.findIndex(i => i.product.id === product.id && (i.pay_currency || 'MN') === payCurrency);
      if (existingIndex !== -1) {
        const currentQty = typeof prev[existingIndex].qty === 'number' ? (prev[existingIndex].qty as number) : 0;
        return prev.map((i, idx) => idx === existingIndex ? { ...i, qty: currentQty + quantity } : i);
      }
      return [...prev, { product, qty: quantity, pay_currency: payCurrency }];
    });
  };

  const baseExchangeRate = catalog.exchange_rate;
  const effectiveRate = catalog.exchange_rate + (catalog.settings?.exchange_rate_margin || 0);

  let totalRefSum = 0;
  let totalCupSum = 0;

  cart.forEach(item => {
    let itemMnPrice: number;
    let itemRefPrice: number;

    if (isRetailOnly) {
      itemMnPrice = item.product.classification === 'sale' && item.product.sale_price 
        ? item.product.sale_price 
        : (item.product.cup_price || 0);
      const prodRef = (item.product.classification === 'sale' && item.product.sale_wholesale_price_ref)
        ? item.product.sale_wholesale_price_ref
        : (item.product.ref_price || 0);
      itemRefPrice = prodRef > 0 ? prodRef : (baseExchangeRate > 0 ? itemMnPrice / baseExchangeRate : 0);
    } else {
      const prodRefPrice = item.product.classification === 'sale' && item.product.sale_wholesale_price_ref 
        ? item.product.sale_wholesale_price_ref 
        : (item.product.ref_price || 0);
      itemMnPrice = item.product.custom_wholesale_price_mn || roundPrice(prodRefPrice * effectiveRate);
      itemRefPrice = prodRefPrice;
      if (itemRefPrice <= 0 && itemMnPrice > 0 && baseExchangeRate > 0) {
        itemRefPrice = itemMnPrice / baseExchangeRate;
      }
    }

    const payCurrency = item.pay_currency || 'MN';
    const numQty = typeof item.qty === 'number' ? item.qty : 0;

    if (payCurrency === 'REF') {
      totalRefSum += itemRefPrice * numQty;
    } else {
      totalCupSum += itemMnPrice * numQty;
    }
  });

  const totalAPagarCUP = Number((totalCupSum + (totalRefSum * baseExchangeRate)).toFixed(2));

  const hasInvalidCartItem = cart.some(item => {
    const minQty = isRetailOnly ? 1 : (Number(item.product.min_wholesale_qty) || 1);
    if (typeof item.qty !== 'number' || item.qty <= 0) return true;
    if (!canBypassMinQty && !isRetailOnly && item.qty < minQty) return true;
    return false;
  });

  const handleSave = async () => {
    if (cart.length === 0) {
      toast.error('El pedido debe tener al menos un producto');
      return;
    }
    if (hasInvalidCartItem) {
      if (!canBypassMinQty && !isRetailOnly) {
        toast.error('Corrige las cantidades mínimas antes de guardar');
      } else {
        toast.error('Ingresa cantidades válidas para todos los productos');
      }
      return;
    }
    setIsSaving(true);
    try {
      const orderItems = cart.map(item => {
        let itemRefPrice: number;
        let itemMnPrice: number;

        if (isRetailOnly) {
          itemMnPrice = item.product.classification === 'sale' && item.product.sale_price 
            ? item.product.sale_price 
            : (item.product.cup_price || 0);
          itemRefPrice = (item.product.classification === 'sale' && item.product.sale_wholesale_price_ref)
            ? item.product.sale_wholesale_price_ref
            : (item.product.ref_price || (effectiveRate > 0 ? itemMnPrice / effectiveRate : 0));
        } else {
          itemRefPrice = item.product.classification === 'sale' && item.product.sale_wholesale_price_ref 
            ? item.product.sale_wholesale_price_ref 
            : item.product.ref_price;
          itemMnPrice = item.product.custom_wholesale_price_mn || roundPrice(itemRefPrice * effectiveRate);
        }

        const payCurrency = item.pay_currency || 'MN';
        const price = payCurrency === 'REF' ? itemRefPrice : itemMnPrice;

        return {
          product_id: item.product.id,
          product_code: item.product.code,
          name: item.product.name,
          quantity: Number(item.qty) || 1,
          price: price,
          ref_price: itemRefPrice,
          custom_wholesale_price_mn: isRetailOnly ? null : item.product.custom_wholesale_price_mn,
          pay_currency: payCurrency
        };
      });

      await dbService.updateOrder(order.id, { 
        items: orderItems,
        exchange_rate: order.exchange_rate && order.exchange_rate > 1 ? order.exchange_rate : (baseExchangeRate || catalog.exchange_rate || 1)
      });
      toast.success('Pedido modificado con éxito');
      onSave();
      onClose();
    } catch (error) {
      toast.error('Error al guardar cambios en el pedido');
    } finally {
      setIsSaving(false);
    }
  };

  // Filtered products for picker (excludes out of stock products)
  const filteredProducts = products.filter(p => {
    if (p.is_active === false || p.classification === 'out') return false;
    const q = (productSearch || '').toLowerCase();
    const matchesSearch = (p.name || '').toLowerCase().includes(q) ||
      (p.code ? String(p.code).toLowerCase().includes(q) : false);
    const matchesCat = selectedCategory === 'all' || p.type_id === selectedCategory;
    return matchesSearch && matchesCat;
  });

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[110] flex items-start justify-center pt-2 sm:pt-4 p-2 sm:p-4">
      <motion.div 
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.95 }}
        className="bg-white rounded-3xl w-full max-w-xl shadow-2xl flex flex-col max-h-[94vh] overflow-hidden"
      >
        {/* Header */}
        <div className="px-4 py-3 sm:px-5 sm:py-3.5 border-b flex justify-between items-center bg-gray-50/50">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="w-5 h-5 text-orange-600" />
            <h2 className="text-base sm:text-lg font-bold text-gray-900">
              Editar Pedido #{getCleanOrderNumber(order)}
            </h2>
          </div>
          <button onClick={onClose} className="p-1.5 hover:bg-gray-100 rounded-full transition-colors">
            <X className="w-5 h-5 text-gray-500" />
          </button>
        </div>

        {/* Client Banner */}
        <div className="bg-orange-50/80 px-4 py-2.5 border-b border-orange-100/80 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <UserIcon className="w-4 h-4 text-orange-600 shrink-0" />
            <span className="text-xs text-gray-600 font-medium shrink-0">Cliente:</span>
            <span className="text-xs font-extrabold text-gray-900 truncate">{clientName || 'Sin cliente asignado'}</span>
          </div>
          <button
            type="button"
            onClick={() => setShowClientDetailModal(true)}
            className="px-2.5 py-1 bg-white hover:bg-orange-100 text-orange-800 border border-orange-200 rounded-xl font-bold text-xs flex items-center gap-1 transition-all shadow-2xs cursor-pointer shrink-0"
          >
            <ExternalLink className="w-3.5 h-3.5 text-orange-600" />
            <span>Ver / Editar / Cambiar Cliente</span>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-3.5 sm:p-4 space-y-3">
          <div className="flex justify-between items-center mb-2">
            <span className="text-xs font-bold text-gray-500 uppercase tracking-wider">Productos del Pedido</span>
            <div className="flex items-center gap-2">
              <button 
                type="button"
                onClick={() => setShowScanner(true)}
                title="Escáner QR"
                className="p-2 bg-gray-800 text-white rounded-xl hover:bg-gray-900 transition-colors flex items-center justify-center shadow-sm cursor-pointer"
              >
                <QrCode className="w-4 h-4" />
              </button>
              <button 
                type="button"
                onClick={() => setShowProductPicker(true)}
                className="px-3.5 py-2 bg-orange-600 text-white rounded-xl text-xs font-bold hover:bg-orange-700 transition-colors flex items-center gap-1.5 shadow-sm cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Agregar producto</span>
              </button>
            </div>
          </div>

          {cart.length === 0 ? (
            <div className="text-center py-12 bg-gray-50/50 rounded-2xl border border-dashed border-gray-200 space-y-3">
              <ShoppingBag className="w-12 h-12 text-gray-300 mx-auto" />
              <p className="text-gray-500 font-medium text-sm">No hay productos en el pedido</p>
            </div>
          ) : (
            cart.map((item, idx) => {
              const minQty = isRetailOnly ? 1 : (Number(item.product.min_wholesale_qty) || 1);
              const boxUnitsNum = Number(item.product.units_per_box);
              const hasBoxes = !isRetailOnly && !isNaN(boxUnitsNum) && boxUnitsNum > 0;
              const boxUnits = hasBoxes ? boxUnitsNum : minQty;
              
              let itemMnPrice: number;
              let itemRefPrice: number;

              if (isRetailOnly) {
                itemMnPrice = item.product.classification === 'sale' && item.product.sale_price 
                  ? item.product.sale_price 
                  : (item.product.cup_price || 0);
                const prodRef = (item.product.classification === 'sale' && item.product.sale_wholesale_price_ref)
                  ? item.product.sale_wholesale_price_ref
                  : (item.product.ref_price || 0);
                itemRefPrice = prodRef > 0 ? prodRef : (baseExchangeRate > 0 ? itemMnPrice / baseExchangeRate : 0);
              } else {
                const prodRefPrice = item.product.classification === 'sale' && item.product.sale_wholesale_price_ref 
                  ? item.product.sale_wholesale_price_ref 
                  : (item.product.ref_price || 0);
                itemMnPrice = item.product.custom_wholesale_price_mn || roundPrice(prodRefPrice * effectiveRate);
                itemRefPrice = prodRefPrice;
                if (itemRefPrice <= 0 && itemMnPrice > 0 && baseExchangeRate > 0) {
                  itemRefPrice = itemMnPrice / baseExchangeRate;
                }
              }

              const payCurrency = item.pay_currency || 'MN';
              const numQty = typeof item.qty === 'number' ? item.qty : 0;
              const isBelowMin = !isRetailOnly && typeof item.qty === 'number' && item.qty > 0 && item.qty < minQty;
              const isMissingQty = item.qty === '' || typeof item.qty !== 'number' || item.qty <= 0;
              const isValidQty = (canBypassMinQty || isRetailOnly) ? !isMissingQty : (!isMissingQty && !isBelowMin);
              const boxes = Math.floor(numQty / boxUnits);
              const remUnits = numQty % boxUnits;

              return (
                <div key={`${item.product.id}-${payCurrency}-${idx}`} className="flex flex-col gap-3 bg-gray-50 p-3.5 rounded-2xl border border-gray-100">
                  <div className="flex items-start gap-3">
                    <div className="w-14 h-14 rounded-xl overflow-hidden bg-white shrink-0 border border-gray-200">
                      {item.product.photos?.[0] ? (
                        <img src={getImageUrl(item.product.photos?.[0], 'products')} className="w-full h-full object-cover" />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center bg-gray-100">
                          <Package className="w-5 h-5 text-gray-300" />
                        </div>
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-bold truncate text-xs sm:text-sm text-gray-900 leading-tight">{item.product.name}</p>
                      {item.product.code && (
                        <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">
                          [{item.product.code}]
                        </span>
                      )}
                      <p className="text-xs text-orange-600 font-bold mt-0.5">
                        {payCurrency === 'REF' 
                          ? `${itemRefPrice.toFixed(2)} ${refExtension} / un.` 
                          : `${formatPrice(itemMnPrice)} / un.`}
                        <span className="text-[10px] text-gray-400 font-normal ml-1">
                          ({payCurrency === 'REF' ? formatPrice(itemRefPrice * baseExchangeRate) : `${itemRefPrice.toFixed(2)} ${refExtension}`})
                        </span>
                      </p>
                    </div>
                    <button 
                      onClick={() => removeItem(idx)}
                      className="p-1.5 text-red-500 hover:bg-red-50 rounded-xl shrink-0 transition-colors"
                      title="Eliminar producto"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Quantity & Payment Currency Controls */}
                  <div className="bg-white p-2.5 rounded-xl border border-gray-200/80 space-y-2">
                    {hasBoxes ? (
                      <div className="flex flex-col sm:flex-row items-center justify-between gap-2">
                        {/* Box Controls */}
                        <div className="flex items-center gap-1.5 w-full sm:w-auto justify-between sm:justify-start">
                          <span className="text-[10px] font-bold text-gray-500 uppercase">Cajas:</span>
                          <div className="flex items-center gap-1">
                            <button 
                              onClick={() => updateBoxes(idx, -1)}
                              className="w-7 h-7 flex items-center justify-center bg-gray-100 hover:bg-gray-200 rounded-lg text-gray-700 transition-colors shrink-0"
                              title="Restar 1 caja"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <span className={cn("text-xs font-bold px-2 min-w-[2.5rem] text-center", isBelowMin ? "text-red-600 font-black" : "text-orange-600")}>
                              {boxes} {boxes === 1 ? 'cj' : 'cjs'}{remUnits > 0 ? ` +${remUnits}un` : ''}
                            </span>
                            <button 
                              onClick={() => updateBoxes(idx, 1)}
                              className="w-7 h-7 flex items-center justify-center bg-orange-100 hover:bg-orange-200 text-orange-700 rounded-lg transition-colors shrink-0"
                              title="Sumar 1 caja"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        {/* Unit Controls */}
                        <div className="flex items-center gap-1.5 w-full sm:w-auto justify-between sm:justify-start">
                          <span className="text-[10px] font-bold text-gray-500 uppercase">Unidades:</span>
                          <div className="flex items-center gap-1">
                            <button 
                              onClick={() => updateUnits(idx, -1)}
                              className="w-7 h-7 flex items-center justify-center bg-gray-100 hover:bg-gray-200 rounded-lg text-gray-700 transition-colors shrink-0"
                              title="Restar 1 unidad"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <input 
                              type="number"
                              min={canBypassMinQty ? 1 : minQty}
                              value={item.qty}
                              onChange={(e) => setExactUnits(idx, e.target.value)}
                              placeholder={String(minQty)}
                              className={cn(
                                "w-12 text-center font-bold text-xs bg-gray-50 border rounded-lg py-0.5 outline-none transition-colors",
                                isBelowMin ? "border-red-400 text-red-600 bg-red-50/50 font-extrabold" : (isMissingQty ? "border-amber-400 text-amber-700 bg-amber-50/40" : "border-gray-200 focus:ring-1 focus:ring-orange-500")
                              )}
                            />
                            <button 
                              onClick={() => updateUnits(idx, 1)}
                              className="w-7 h-7 flex items-center justify-center bg-orange-100 hover:bg-orange-200 text-orange-700 rounded-lg transition-colors shrink-0"
                              title="Sumar 1 unidad"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-bold text-gray-500 uppercase">Cantidad:</span>
                        <div className="flex items-center gap-1">
                          <button 
                            onClick={() => updateUnits(idx, -1)}
                            className="w-7 h-7 flex items-center justify-center bg-gray-100 hover:bg-gray-200 rounded-lg text-gray-700 transition-colors shrink-0"
                            title="Restar 1 unidad"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <input 
                            type="number"
                            min={canBypassMinQty ? 1 : minQty}
                            value={item.qty}
                            onChange={(e) => setExactUnits(idx, e.target.value)}
                            placeholder={String(minQty)}
                            className={cn(
                              "w-14 text-center font-bold text-xs bg-gray-50 border rounded-lg py-0.5 outline-none transition-colors",
                              isBelowMin ? "border-red-400 text-red-600 bg-red-50/50 font-extrabold" : (isMissingQty ? "border-amber-400 text-amber-700 bg-amber-50/40" : "border-gray-200 focus:ring-1 focus:ring-orange-500")
                            )}
                          />
                          <button 
                            onClick={() => updateUnits(idx, 1)}
                            className="w-7 h-7 flex items-center justify-center bg-orange-100 hover:bg-orange-200 text-orange-700 rounded-lg transition-colors shrink-0"
                            title="Sumar 1 unidad"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    )}

                    {isMissingQty ? (
                      <div className="flex items-center gap-1.5 text-[11px] font-bold text-amber-700 bg-amber-50 px-2 py-1 rounded-lg border border-amber-200">
                        <span>⚠️</span>
                        <span>Ingresa una cantidad válida</span>
                      </div>
                    ) : isBelowMin ? (
                      <div className="flex items-center gap-1.5 text-[11px] font-bold text-red-600 bg-red-50 px-2 py-1 rounded-lg border border-red-200">
                        <span>⚠️</span>
                        <span>
                          {canBypassMinQty 
                            ? `Cantidad menor al mínimo (${minQty} un.) - Permitido para administrador` 
                            : `Mínimo requerido: ${minQty} ${minQty === 1 ? 'unidad' : 'unidades'}`}
                        </span>
                      </div>
                    ) : null}

                    {/* Currency toggle & Subtotal */}
                    <div className="flex flex-col sm:flex-row items-center justify-between gap-2 pt-1.5 border-t border-gray-100 text-xs">
                      <div className="flex items-center gap-1.5 w-full sm:w-auto">
                        <span className="text-[10px] font-bold text-gray-500 uppercase">Pagar en:</span>
                        <div className="flex items-center bg-gray-100 p-0.5 rounded-lg text-[10px] font-bold">
                          <button
                            type="button"
                            onClick={() => togglePayCurrency(idx, 'REF')}
                            className={`px-2 py-0.5 rounded-md transition-all ${
                              payCurrency === 'REF'
                                ? 'bg-orange-600 text-white shadow-sm'
                                : 'text-gray-600 hover:text-gray-900'
                            }`}
                          >
                            {refExtension}
                          </button>
                          <button
                            type="button"
                            onClick={() => togglePayCurrency(idx, 'MN')}
                            className={`px-2 py-0.5 rounded-md transition-all ${
                              payCurrency === 'MN'
                                ? 'bg-orange-600 text-white shadow-sm'
                                : 'text-gray-600 hover:text-gray-900'
                            }`}
                          >
                            CUP
                          </button>
                        </div>
                      </div>

                      <div className="text-right w-full sm:w-auto">
                        <span className="text-[10px] text-gray-400 font-medium mr-1">Subtotal:</span>
                        <span className={cn("font-extrabold text-xs", isBelowMin ? "text-red-600" : "text-gray-900")}>
                          {isValidQty
                            ? (payCurrency === 'REF' 
                                ? `${(itemRefPrice * numQty).toFixed(2)} ${refExtension}` 
                                : formatPrice(itemMnPrice * numQty))
                            : '---'}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Totals & Confirm button */}
        <div className="p-2 sm:p-3 border-t bg-gray-50 rounded-b-3xl shrink-0 space-y-1.5">
          <div className="bg-white px-3 py-2 rounded-xl border border-gray-200/80 text-xs flex flex-wrap items-center justify-between shadow-sm gap-2">
            <div className="flex items-center gap-2 sm:gap-3 text-gray-600 font-medium text-[11px] min-w-0">
              <span className="truncate">{refExtension}: <strong className="text-gray-900">${totalRefSum.toFixed(2)}</strong></span>
              <span className="text-gray-300">|</span>
              <span className="truncate">MN: <strong className="text-gray-900">{formatPrice(totalCupSum)}</strong></span>
            </div>
            <div className="flex items-center gap-1.5 font-black text-orange-600 shrink-0">
              <span className="uppercase text-[10px] text-gray-500 tracking-wider font-semibold">Total:</span>
              <span className="text-base sm:text-lg">{formatPrice(totalAPagarCUP)}</span>
            </div>
          </div>

          <button 
            disabled={cart.length === 0 || isSaving || hasInvalidCartItem}
            onClick={handleSave}
            className={cn(
              "w-full py-2.5 rounded-xl font-bold text-sm transition-all shadow-sm",
              cart.length > 0 && !isSaving && !hasInvalidCartItem
                ? "bg-orange-600 text-white hover:bg-orange-700 cursor-pointer shadow-orange-100 active:scale-[0.99]"
                : "bg-gray-200 text-gray-400 cursor-not-allowed shadow-none"
            )}
          >
            {isSaving ? 'Guardando...' : hasInvalidCartItem ? (!canBypassMinQty ? 'Corrige las cantidades mínimas' : 'Ingresa cantidades válidas') : 'Aceptar'}
          </button>
        </div>

        {/* Product Picker Dialog */}
        {showProductPicker && (
          <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[130] flex items-start justify-center pt-2 sm:pt-4 p-2 sm:p-4">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-3xl p-3.5 sm:p-4 max-w-xl w-full shadow-2xl max-h-[92vh] flex flex-col"
            >
              <div className="flex justify-between items-center pb-2.5 mb-2.5 border-b">
                <h3 className="font-bold text-base sm:text-lg text-gray-900">Seleccionar Producto</h3>
                <button onClick={() => setShowProductPicker(false)} className="p-1.5 hover:bg-gray-100 rounded-full transition-colors">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="flex items-center gap-2 mb-3 relative">
                <div className="relative flex-1 min-w-0">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                  <input 
                    type="text" 
                    placeholder="Buscar por nombre o código..."
                    value={productSearch}
                    onChange={e => setProductSearch(e.target.value)}
                    className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-gray-50 border border-gray-200 outline-none text-xs font-medium truncate"
                  />
                </div>

                {productTypes.length > 0 && (
                  <div className="relative shrink-0">
                    <button
                      type="button"
                      onClick={() => setShowCategoryDropdown(prev => !prev)}
                      title={selectedCategory === 'all' ? 'Filtrar por tipo' : productTypes.find(t => t.id === selectedCategory)?.name || 'Filtrar'}
                      className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-2.5 rounded-xl text-xs font-bold transition-all border ${
                        selectedCategory !== 'all'
                          ? 'bg-orange-600 text-white border-orange-600 shadow-sm'
                          : 'bg-gray-50 text-gray-700 border-gray-200 hover:bg-gray-100'
                      }`}
                    >
                      <Filter className="w-4 h-4 shrink-0" />
                      <span className="hidden sm:inline-block max-w-[120px] truncate">
                        {selectedCategory === 'all'
                          ? 'Todos los tipos'
                          : (() => {
                              const activeType = productTypes.find(t => t.id === selectedCategory);
                              return activeType ? `${activeType.emoji ? activeType.emoji + ' ' : ''}${activeType.name}` : 'Filtrar';
                            })()
                        }
                      </span>
                      {selectedCategory !== 'all' && (
                        <span className="sm:hidden text-xs">
                          {productTypes.find(t => t.id === selectedCategory)?.emoji || '•'}
                        </span>
                      )}
                      <ChevronDown className={`w-3.5 h-3.5 shrink-0 transition-transform ${showCategoryDropdown ? 'rotate-180' : ''}`} />
                    </button>

                    {showCategoryDropdown && (
                      <>
                        <div 
                          className="fixed inset-0 z-20" 
                          onClick={() => setShowCategoryDropdown(false)} 
                        />
                        <div className="absolute right-0 top-full mt-1.5 z-30 w-52 max-h-60 overflow-y-auto bg-white rounded-2xl shadow-xl border border-gray-100 p-1.5 text-xs space-y-0.5">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedCategory('all');
                              setShowCategoryDropdown(false);
                            }}
                            className={`w-full text-left px-3 py-2 rounded-xl font-bold flex items-center justify-between transition-colors ${
                              selectedCategory === 'all'
                                ? 'bg-orange-50 text-orange-600'
                                : 'text-gray-700 hover:bg-gray-50'
                            }`}
                          >
                            <span>Todos los tipos</span>
                            {selectedCategory === 'all' && <span className="w-1.5 h-1.5 rounded-full bg-orange-600" />}
                          </button>
                          {productTypes.map(pt => (
                            <button
                              key={pt.id}
                              type="button"
                              onClick={() => {
                                setSelectedCategory(pt.id);
                                setShowCategoryDropdown(false);
                              }}
                              className={`w-full text-left px-3 py-2 rounded-xl font-medium flex items-center gap-2 transition-colors ${
                                selectedCategory === pt.id
                                  ? 'bg-orange-50 text-orange-600 font-bold'
                                  : 'text-gray-700 hover:bg-gray-50'
                              }`}
                            >
                              <span>{pt.emoji || '📦'}</span>
                              <span className="truncate flex-1">{pt.name}</span>
                              {selectedCategory === pt.id && <span className="w-1.5 h-1.5 rounded-full bg-orange-600" />}
                            </button>
                          ))}
                        </div>
                      </>
                    )}
                  </div>
                )}
              </div>

              <div className="flex-1 overflow-y-auto space-y-2 pr-1">
                {filteredProducts.length === 0 ? (
                  <p className="text-center text-sm text-gray-400 py-8">No se encontraron productos</p>
                ) : (
                  filteredProducts.map(p => {
                    let itemRefPrice: number;
                    let priceMn: number;

                    if (isRetailOnly) {
                      priceMn = p.classification === 'sale' && p.sale_price ? p.sale_price : (p.cup_price || 0);
                      itemRefPrice = (p.classification === 'sale' && p.sale_wholesale_price_ref)
                        ? p.sale_wholesale_price_ref
                        : (p.ref_price || (effectiveRate > 0 ? priceMn / effectiveRate : 0));
                    } else {
                      itemRefPrice = p.classification === 'sale' && p.sale_wholesale_price_ref 
                        ? p.sale_wholesale_price_ref 
                        : (p.ref_price || 0);
                      priceMn = p.custom_wholesale_price_mn || roundPrice(itemRefPrice * effectiveRate);
                    }

                    return (
                      <div 
                        key={p.id}
                        onClick={() => setSelectedProductForDetail(p)}
                        className="flex items-center gap-3 p-3 rounded-2xl hover:bg-orange-50/80 border border-gray-100 cursor-pointer transition-all"
                      >
                        <div className="w-12 h-12 rounded-xl bg-gray-100 overflow-hidden shrink-0 border border-gray-200">
                          {p.photos?.[0] ? (
                            <img src={getImageUrl(p.photos[0], 'products')} className="w-full h-full object-cover" />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center bg-gray-100">
                              <Package className="w-5 h-5 text-gray-300" />
                            </div>
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="font-bold text-sm text-gray-900 truncate">{p.name}</p>
                          <div className="flex items-center gap-2 mt-0.5">
                            {p.code && <span className="text-[10px] font-extrabold text-gray-400 uppercase">[{p.code}]</span>}
                            {p.classification === 'new' && <span className="text-[9px] font-bold text-green-700 bg-green-100 px-1.5 py-0.5 rounded">Nuevo</span>}
                            {p.classification === 'sale' && <span className="text-[9px] font-bold text-red-700 bg-red-100 px-1.5 py-0.5 rounded">Oferta</span>}
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <span className="font-black text-orange-600 text-sm block">{formatPrice(priceMn)}</span>
                          <span className="text-[10px] font-bold text-gray-400">{itemRefPrice.toFixed(2)} REF</span>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </motion.div>
          </div>
        )}

        {/* Product Detail Modal (Vista Grande) */}
        {selectedProductForDetail && (
          <ProductDetailModal 
            product={selectedProductForDetail}
            catalog={catalog}
            productTypes={productTypes}
            buttonText="Añadir"
            onClose={() => setSelectedProductForDetail(null)}
            onAddToCart={(prod, qty, payCurrency) => {
              handleAddProductToCart(prod, qty || 1, payCurrency || 'MN');
              setSelectedProductForDetail(null);
              setShowProductPicker(false);
            }}
          />
        )}

        {/* QR Scanner Modal */}
        {showScanner && (
          <QRScannerModal 
            catalog={catalog}
            products={products}
            productTypes={productTypes}
            onClose={() => setShowScanner(false)}
            onAddToCart={(prod, qty, payCurrency) => {
              handleAddProductToCart(prod, qty || 1, payCurrency);
              setShowScanner(false);
            }}
            userLoggedIn={true}
            onNavigateLogin={() => {}}
          />
        )}

        {/* Client Detail / Edit / Change Modal */}
        {showClientDetailModal && catalog && (
          <ClientDetailModal
            order={order}
            client={clientObj}
            users={usersList}
            catalogId={catalog.id}
            workWithManagers={catalog.settings?.work_with_managers}
            onClose={() => setShowClientDetailModal(false)}
            onClientUpdated={(updated) => {
              setClientObj(updated);
              setUsersList(prev => prev.map(u => u.id === updated.id ? updated : u));
              const isEmpresa = updated.client_type === 'empresa' || !!updated.company_name;
              setClientName(isEmpresa ? (updated.company_name || updated.full_name) : (updated.full_name || updated.username || 'Cliente'));
            }}
            onChangeClientForOrder={async (orderId, newClientId) => {
              await dbService.updateOrder(orderId, { user_id: newClientId });
              const newU = usersList.find(u => u.id === newClientId);
              setClientObj(newU || null);
              if (newU) {
                const isEmpresa = newU.client_type === 'empresa' || !!newU.company_name;
                setClientName(isEmpresa ? (newU.company_name || newU.full_name) : (newU.full_name || newU.username || 'Cliente'));
              } else {
                setClientName('Cliente');
              }
              onSave();
            }}
          />
        )}
      </motion.div>
    </div>
  );
};

// --- NEW ORDER MODAL ---

const NewOrderModal = ({
  catalog,
  products,
  existingClients,
  existingOrders,
  onClose,
  onSave
}: {
  catalog: Catalog,
  products: Product[],
  existingClients?: any[],
  existingOrders?: any[],
  onClose: () => void,
  onSave: () => void
}) => {
  const { user } = useAuthStore();
  const isWholesaleActive = catalog?.settings?.sale_type_wholesale !== false;
  const isRetailActive = catalog?.settings?.sale_type_retail !== false;
  const isRetailOnly = !isWholesaleActive && isRetailActive;
  const canBypassMinQty = isRetailOnly || ['admin', 'editor', 'superadmin', 'super_admin', 'administrador_de_catalogo'].includes(user?.role || '');
  const showRefAsUsd = catalog?.settings?.show_ref_as_usd === true;
  const refExtension = showRefAsUsd ? 'USD' : 'REF';
  const [step, setStep] = useState<'select_client' | 'create_client' | 'items'>('select_client');
  const [clients, setClients] = useState<any[]>(() => {
    if (existingClients && existingClients.length > 0) return existingClients;
    return dbService.getCachedUsers(catalog?.id);
  });
  const [catalogOrders, setCatalogOrders] = useState<any[]>(() => existingOrders || []);
  const [loadingClients, setLoadingClients] = useState(false);
  const [clientSearch, setClientSearch] = useState('');
  const [selectedClient, setSelectedClient] = useState<{ id: string; name: string } | null>(null);

  const [productTypes, setProductTypes] = useState<ProductType[]>([]);

  // New Client Form State
  const [newClient, setNewClient] = useState({
    client_type: 'persona' as 'persona' | 'empresa',
    full_name: '',
    company_name: '',
    nit: '',
    ci_number: '',
    username: '',
    email: '',
    phone: '',
    province: '',
    municipality: '',
    address_detail: ''
  });
  const [submittingClient, setSubmittingClient] = useState(false);

  // Cart / Items State
  const [cart, setCart] = useState<Array<{ product: Product; qty: number; pay_currency?: 'REF' | 'MN' }>>([]);
  const [isSaving, setIsSaving] = useState(false);

  // Product Selection Modal
  const [showProductPicker, setShowProductPicker] = useState(false);
  const [showScanner, setShowScanner] = useState(false);
  const [selectedProductForDetail, setSelectedProductForDetail] = useState<Product | null>(null);
  const [productSearch, setProductSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [showCategoryDropdown, setShowCategoryDropdown] = useState(false);

  useEffect(() => {
    if (catalog?.id) {
      if (clients.length === 0) {
        setLoadingClients(true);
      }
      Promise.all([
        existingClients && existingClients.length > 0 ? Promise.resolve(existingClients) : dbService.getUsers(catalog.id),
        existingOrders && existingOrders.length > 0 ? Promise.resolve([]) : dbService.getPurchasingUserIds(catalog.id)
      ])
        .then(([usersData, userIdsData]) => {
          if (usersData && usersData.length > 0) {
            setClients(usersData);
          }
          if (userIdsData && userIdsData.length > 0) {
            setCatalogOrders(userIdsData.map((id: string) => ({ user_id: id })));
          }
        })
        .catch(err => {
          console.error('Error fetching clients or orders:', err);
          if (clients.length === 0) {
            toast.error('Error al cargar la lista de clientes');
          }
        })
        .finally(() => setLoadingClients(false));

      dbService.getProductTypes().then(data => setProductTypes(data || [])).catch(() => {});
    }
  }, [catalog?.id]);

  const filteredClients = filterAndSortClients(clients, clientSearch, catalog?.id, catalogOrders);

  const handleSelectClient = (client: any) => {
    const isEmpresa = client.client_type === 'empresa' || !!client.company_name;
    const displayName = isEmpresa ? (client.company_name || client.full_name) : (client.full_name || client.username || 'Cliente');
    setSelectedClient({ id: client.id, name: displayName });
    setStep('items');
  };

  const handleCreateClientSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newClient.client_type === 'empresa') {
      if (!newClient.company_name.trim()) {
        toast.error('El Nombre de la Empresa es obligatorio');
        return;
      }
      if (!newClient.nit.trim()) {
        toast.error('El NIT de la empresa es obligatorio');
        return;
      }
    } else {
      if (!newClient.full_name.trim()) {
        toast.error('El Nombre y Apellidos es obligatorio');
        return;
      }
    }

    setSubmittingClient(true);
    try {
      const createdId = crypto.randomUUID();
      const displayName = newClient.client_type === 'empresa' ? newClient.company_name : newClient.full_name;
      const cleanUsername = newClient.username.trim() || `user_${Date.now().toString().slice(-6)}`;
      const cleanEmail = newClient.email.trim() || `${cleanUsername}@catalogo.local`;

      const createdProfile = await dbService.updateProfile(createdId, {
        id: createdId,
        catalog_id: catalog.id,
        client_type: newClient.client_type,
        full_name: newClient.full_name,
        company_name: newClient.company_name,
        nit: newClient.nit,
        ci_number: newClient.ci_number,
        username: cleanUsername,
        email: cleanEmail,
        phone: newClient.phone,
        province: newClient.province,
        municipality: newClient.municipality,
        address_detail: newClient.address_detail,
        role: 'client'
      });

      toast.success(`Cliente ${displayName} registrado con éxito`);
      setSelectedClient({ id: createdProfile.id || createdId, name: displayName });
      setStep('items');
    } catch (err: any) {
      toast.error(err?.message || 'Error al crear el cliente');
    } finally {
      setSubmittingClient(false);
    }
  };

  // Cart operations
  const updateUnits = (index: number, delta: number) => {
    setCart(prev => prev.map((item, i) => {
      if (i === index) {
        const minQty = isRetailOnly ? 1 : (Number(item.product.min_wholesale_qty) || 1);
        const floorQty = canBypassMinQty ? 1 : minQty;
        const current = typeof item.qty === 'number' ? item.qty : minQty;
        const newQty = Math.max(floorQty, current + delta);
        return { ...item, qty: newQty };
      }
      return item;
    }));
  };

  const updateBoxes = (index: number, deltaBoxes: number) => {
    setCart(prev => prev.map((item, i) => {
      if (i === index) {
        const minQty = isRetailOnly ? 1 : (Number(item.product.min_wholesale_qty) || 1);
        const floorQty = canBypassMinQty ? 1 : minQty;
        const boxUnitsNum = Number(item.product.units_per_box);
        const hasBoxes = !isRetailOnly && !isNaN(boxUnitsNum) && boxUnitsNum > 0;
        const boxUnits = hasBoxes ? boxUnitsNum : minQty;
        const current = typeof item.qty === 'number' ? item.qty : minQty;
        const newQty = Math.max(floorQty, current + (deltaBoxes * boxUnits));
        return { ...item, qty: newQty };
      }
      return item;
    }));
  };

  const setExactUnits = (index: number, rawVal: string) => {
    setCart(prev => prev.map((item, i) => {
      if (i === index) {
        if (rawVal === '') {
          return { ...item, qty: '' };
        }
        const parsed = parseInt(rawVal, 10);
        return { ...item, qty: isNaN(parsed) ? '' : Math.max(0, parsed) };
      }
      return item;
    }));
  };

  const togglePayCurrency = (index: number, currency: 'REF' | 'MN') => {
    setCart(prev => prev.map((item, i) => i === index ? { ...item, pay_currency: currency } : item));
  };

  const removeItem = (index: number) => {
    setCart(prev => prev.filter((_, i) => i !== index));
  };

  const handleAddProductToCart = (product: Product, quantity: number, payCurrency: 'MN' | 'REF' = 'MN') => {
    setCart(prev => {
      const existingIndex = prev.findIndex(i => i.product.id === product.id && (i.pay_currency || 'MN') === payCurrency);
      if (existingIndex !== -1) {
        const currentQty = typeof prev[existingIndex].qty === 'number' ? (prev[existingIndex].qty as number) : 0;
        return prev.map((i, idx) => idx === existingIndex ? { ...i, qty: currentQty + quantity } : i);
      }
      return [...prev, { product, qty: quantity, pay_currency: payCurrency }];
    });
  };

  const baseExchangeRate = catalog.exchange_rate;
  const effectiveRate = catalog.exchange_rate + (catalog.settings?.exchange_rate_margin || 0);

  let totalRefSum = 0;
  let totalCupSum = 0;

  cart.forEach(item => {
    let itemMnPrice: number;
    let itemRefPrice: number;

    if (isRetailOnly) {
      itemMnPrice = item.product.classification === 'sale' && item.product.sale_price 
        ? item.product.sale_price 
        : (item.product.cup_price || 0);
      const prodRef = (item.product.classification === 'sale' && item.product.sale_wholesale_price_ref)
        ? item.product.sale_wholesale_price_ref
        : (item.product.ref_price || 0);
      itemRefPrice = prodRef > 0 ? prodRef : (baseExchangeRate > 0 ? itemMnPrice / baseExchangeRate : 0);
    } else {
      const prodRefPrice = item.product.classification === 'sale' && item.product.sale_wholesale_price_ref 
        ? item.product.sale_wholesale_price_ref 
        : (item.product.ref_price || 0);
      itemMnPrice = item.product.custom_wholesale_price_mn || roundPrice(prodRefPrice * effectiveRate);
      itemRefPrice = prodRefPrice;
      if (itemRefPrice <= 0 && itemMnPrice > 0 && baseExchangeRate > 0) {
        itemRefPrice = itemMnPrice / baseExchangeRate;
      }
    }

    const payCurrency = item.pay_currency || 'MN';
    const numQty = typeof item.qty === 'number' ? item.qty : 0;

    if (payCurrency === 'REF') {
      totalRefSum += itemRefPrice * numQty;
    } else {
      totalCupSum += itemMnPrice * numQty;
    }
  });

  const totalAPagarCUP = Number((totalCupSum + (totalRefSum * baseExchangeRate)).toFixed(2));

  const hasInvalidCartItem = cart.some(item => {
    const minQty = isRetailOnly ? 1 : (Number(item.product.min_wholesale_qty) || 1);
    if (typeof item.qty !== 'number' || item.qty <= 0) return true;
    if (!canBypassMinQty && !isRetailOnly && item.qty < minQty) return true;
    return false;
  });

  const handleCreateOrder = async () => {
    if (cart.length === 0) {
      toast.error('Añade al menos un producto al pedido');
      return;
    }
    if (!selectedClient?.id) {
      toast.error('Selecciona un cliente para el pedido');
      return;
    }
    if (hasInvalidCartItem) {
      if (!canBypassMinQty && !isRetailOnly) {
        toast.error('Corrige las cantidades mínimas antes de crear el pedido');
      } else {
        toast.error('Ingresa cantidades válidas para todos los productos');
      }
      return;
    }

    setIsSaving(true);
    try {
      const orderItems = cart.map(item => {
        let itemRefPrice: number;
        let itemMnPrice: number;

        if (isRetailOnly) {
          itemMnPrice = item.product.classification === 'sale' && item.product.sale_price 
            ? item.product.sale_price 
            : (item.product.cup_price || 0);
          itemRefPrice = (item.product.classification === 'sale' && item.product.sale_wholesale_price_ref)
            ? item.product.sale_wholesale_price_ref
            : (item.product.ref_price || (effectiveRate > 0 ? itemMnPrice / effectiveRate : 0));
        } else {
          itemRefPrice = item.product.classification === 'sale' && item.product.sale_wholesale_price_ref 
            ? item.product.sale_wholesale_price_ref 
            : item.product.ref_price;
          itemMnPrice = item.product.custom_wholesale_price_mn || roundPrice(itemRefPrice * effectiveRate);
        }

        const payCurrency = item.pay_currency || 'MN';
        const price = payCurrency === 'REF' ? itemRefPrice : itemMnPrice;

        return {
          product_id: item.product.id,
          product_code: item.product.code,
          name: item.product.name,
          quantity: Number(item.qty) || 1,
          price: price,
          ref_price: itemRefPrice,
          custom_wholesale_price_mn: isRetailOnly ? null : item.product.custom_wholesale_price_mn,
          pay_currency: payCurrency
        };
      });

      const { newIndex, generatedOrderNumber } = await getNextConsecutiveOrderInfo(catalog.id);

      await dbService.createOrder({
        catalog_id: catalog.id,
        user_id: selectedClient.id,
        client_info: {
          full_name: selectedClient.full_name || '',
          username: selectedClient.username || '',
          company_name: selectedClient.company_name || '',
          ci_number: selectedClient.ci_number || '',
          nit: selectedClient.nit || '',
          phone: selectedClient.phone || '',
          email: selectedClient.email || '',
          address_detail: selectedClient.address_detail || '',
          gestor: selectedClient.gestor || ''
        },
        items: orderItems,
        status: 'pending',
        order_number: generatedOrderNumber,
        order_index: newIndex,
        deal_type: 'Factura de Mercancía',
        exchange_rate: baseExchangeRate || catalog.exchange_rate || 1
      });

      toast.success('Nuevo pedido registrado con éxito');
      onSave();
      onClose();
    } catch (error) {
      console.error('Error creating order:', error);
      toast.error('Error al registrar el pedido');
    } finally {
      setIsSaving(false);
    }
  };

  // Filtered products for picker
  const filteredProducts = products.filter(p => {
    if (p.is_active === false || p.classification === 'out') return false;
    const q = (productSearch || '').toLowerCase();
    const matchesSearch = (p.name || '').toLowerCase().includes(q) ||
      (p.code ? String(p.code).toLowerCase().includes(q) : false);
    const matchesCat = selectedCategory === 'all' || p.type_id === selectedCategory;
    return matchesSearch && matchesCat;
  });

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[110] flex items-start justify-center pt-2 sm:pt-4 p-2 sm:p-4">
      <motion.div 
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.95 }}
        className="bg-white rounded-3xl w-full max-w-xl shadow-2xl flex flex-col max-h-[94vh] overflow-hidden"
      >
        {/* Header */}
        <div className="px-4 py-3 sm:px-5 sm:py-3.5 border-b flex justify-between items-center bg-gray-50/50">
          <div className="flex items-center gap-2.5">
            {step !== 'select_client' && (
              <button 
                onClick={() => {
                  if (step === 'create_client') setStep('select_client');
                  else if (step === 'items') setStep('select_client');
                }}
                className="p-1.5 hover:bg-gray-200 rounded-xl transition-colors text-gray-600"
                title="Volver"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
            )}
            <ShoppingBag className="w-5 h-5 text-orange-600" />
            <h2 className="text-base sm:text-lg font-bold text-gray-900">
              {step === 'select_client' && 'Seleccionar Cliente'}
              {step === 'create_client' && 'Crear Nuevo Cliente'}
              {step === 'items' && 'Productos de Pedido'}
            </h2>
          </div>
          <button onClick={onClose} className="p-1.5 hover:bg-gray-100 rounded-full transition-colors">
            <X className="w-5 h-5 text-gray-500" />
          </button>
        </div>

        {/* Step 1: Select Client */}
        {step === 'select_client' && (
          <div className="p-6 space-y-4 flex flex-col max-h-[75vh]">
            <div className="flex items-center justify-between gap-3">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                <input 
                  type="text"
                  placeholder="Buscar cliente por nombre, usuario, email o teléfono..."
                  value={clientSearch}
                  onChange={e => setClientSearch(e.target.value)}
                  className="w-full pl-9 pr-4 py-2.5 rounded-xl border border-gray-200 focus:border-orange-500 outline-none text-xs font-medium"
                />
              </div>
              <button 
                onClick={() => setStep('create_client')}
                className="bg-orange-600 text-white px-3 py-2.5 rounded-xl font-bold text-xs flex items-center gap-1.5 hover:bg-orange-700 transition-colors shrink-0 shadow-sm"
              >
                <UserPlus className="w-4 h-4" />
                <span>Nuevo Cliente</span>
              </button>
            </div>

            <div className="flex-1 overflow-y-auto space-y-2 pr-1">
              {loadingClients && clients.length === 0 ? (
                <div className="text-center py-12 text-sm text-gray-500">Cargando lista de clientes...</div>
              ) : filteredClients.length === 0 ? (
                <div className="text-center py-12 bg-gray-50 rounded-2xl border border-dashed border-gray-200 space-y-3">
                  <Users className="w-10 h-10 text-gray-300 mx-auto" />
                  <p className="text-sm text-gray-500">No se encontraron clientes</p>
                  <button 
                    onClick={() => setStep('create_client')}
                    className="px-4 py-2 bg-orange-100 text-orange-700 rounded-xl font-bold text-xs hover:bg-orange-200 transition-colors"
                  >
                    + Crear Nuevo Cliente
                  </button>
                </div>
              ) : (
                filteredClients.map(client => {
                  const roleLower = (client.role || '').toLowerCase();
                  const isClienteRole = roleLower === 'cliente' || roleLower === 'client' || isClientUser(client);
                  const isEmpresa = client.client_type === 'empresa' || !!client.company_name;
                  const displayName = isEmpresa ? (client.company_name || client.full_name) : (client.full_name || client.username || 'Sin Nombre');

                  const isCreatedForCatalog = catalog?.id ? (client.catalog_id === catalog.id || (!client.catalog_id && isClienteRole)) : isClienteRole;
                  const isCreatedClient = isClienteRole && isCreatedForCatalog;
                  const hasPurchased = catalogOrders.some((o: any) => o.user_id === client.id);

                  return (
                    <div key={client.id} className="flex items-center justify-between p-3.5 bg-gray-50 hover:bg-orange-50/50 rounded-2xl border border-gray-100 transition-colors">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-full bg-orange-100 text-orange-700 font-bold flex items-center justify-center shrink-0 text-sm">
                          {displayName?.[0]?.toUpperCase() || '?'}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <p className="font-bold text-sm text-gray-900 truncate">{displayName}</p>
                            {isCreatedClient ? (
                              <span className="px-1.5 py-0.5 bg-emerald-100 text-emerald-800 text-[10px] font-extrabold rounded">
                                CLIENTE
                              </span>
                            ) : hasPurchased ? (
                              <span className="px-1.5 py-0.5 bg-blue-100 text-blue-800 text-[10px] font-extrabold rounded">
                                COMPRADOR
                              </span>
                            ) : null}
                            {isEmpresa ? (
                              <span className="px-1.5 py-0.5 bg-purple-100 text-purple-800 text-[10px] font-extrabold rounded">
                                EMPRESA {client.nit ? `• NIT: ${client.nit}` : ''}
                              </span>
                            ) : (
                              client.ci_number && (
                                <span className="px-1.5 py-0.5 bg-blue-100 text-blue-800 text-[10px] font-extrabold rounded">
                                  CI: {client.ci_number}
                                </span>
                              )
                            )}
                          </div>
                          {isEmpresa && client.full_name && client.full_name !== client.company_name && (
                            <p className="text-xs text-gray-600 truncate">Contacto: {client.full_name}</p>
                          )}
                          <p className="text-xs text-gray-500 truncate">
                            {client.username ? `@${client.username} ` : ''}
                            {client.phone ? `• 📞 ${client.phone}` : ''} 
                            {client.email && !client.email.endsWith('@catalogo.local') ? ` • ✉️ ${client.email}` : ''}
                          </p>
                        </div>
                      </div>
                      <button 
                        onClick={() => handleSelectClient(client)}
                        className="px-4 py-2 bg-orange-600 text-white rounded-xl text-xs font-bold hover:bg-orange-700 transition-colors shrink-0 shadow-sm"
                      >
                        Seleccionar
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* Step 2: Create Client */}
        {step === 'create_client' && (
          <form onSubmit={handleCreateClientSubmit} className="p-6 space-y-4 max-h-[75vh] overflow-y-auto">
            <div>
              <label className="block text-xs font-bold text-gray-700 uppercase mb-1.5">Tipo de Cliente *</label>
              <div className="grid grid-cols-2 gap-2 bg-gray-100 p-1.5 rounded-2xl">
                <button
                  type="button"
                  onClick={() => setNewClient({ ...newClient, client_type: 'persona' })}
                  className={`py-2 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 ${
                    newClient.client_type === 'persona'
                      ? 'bg-white text-orange-600 shadow-sm'
                      : 'text-gray-500 hover:text-gray-900'
                  }`}
                >
                  <UserIcon className="w-4 h-4" />
                  <span>Cliente Particular</span>
                </button>
                <button
                  type="button"
                  onClick={() => setNewClient({ ...newClient, client_type: 'empresa' })}
                  className={`py-2 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 ${
                    newClient.client_type === 'empresa'
                      ? 'bg-white text-orange-600 shadow-sm'
                      : 'text-gray-500 hover:text-gray-900'
                  }`}
                >
                  <Building2 className="w-4 h-4" />
                  <span>Empresa</span>
                </button>
              </div>
            </div>

            {newClient.client_type === 'empresa' ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-gray-700 mb-1">Nombre de la Empresa *</label>
                  <input
                    type="text"
                    required
                    placeholder="Ej. Comercializadora S.A."
                    value={newClient.company_name}
                    onChange={e => setNewClient({ ...newClient, company_name: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 outline-none focus:border-orange-500 text-xs font-medium"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">NIT de la Empresa *</label>
                  <input
                    type="text"
                    required
                    placeholder="Ej. 102938475"
                    value={newClient.nit}
                    onChange={e => setNewClient({ ...newClient, nit: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 outline-none focus:border-orange-500 text-xs font-medium"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">Persona de Contacto</label>
                  <input
                    type="text"
                    placeholder="Nombre del representante"
                    value={newClient.full_name}
                    onChange={e => setNewClient({ ...newClient, full_name: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 outline-none focus:border-orange-500 text-xs font-medium"
                  />
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">Nombre y Apellidos *</label>
                  <input
                    type="text"
                    required
                    placeholder="Ej. Juan Pérez"
                    value={newClient.full_name}
                    onChange={e => setNewClient({ ...newClient, full_name: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 outline-none focus:border-orange-500 text-xs font-medium"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">Carnet de Identidad (CI)</label>
                  <input
                    type="text"
                    placeholder="Ej. 90010112345"
                    value={newClient.ci_number}
                    onChange={e => setNewClient({ ...newClient, ci_number: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 outline-none focus:border-orange-500 text-xs font-medium"
                  />
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-gray-100">
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Teléfono</label>
                <input
                  type="tel"
                  placeholder="+53 51234567"
                  value={newClient.phone}
                  onChange={e => setNewClient({ ...newClient, phone: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 outline-none focus:border-orange-500 text-xs font-medium"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Correo Electrónico</label>
                <input
                  type="email"
                  placeholder="cliente@ejemplo.com"
                  value={newClient.email}
                  onChange={e => setNewClient({ ...newClient, email: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 outline-none focus:border-orange-500 text-xs font-medium"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-gray-100">
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Provincia</label>
                <select
                  value={newClient.province}
                  onChange={e => setNewClient({ ...newClient, province: e.target.value, municipality: '' })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 outline-none focus:border-orange-500 text-xs font-medium bg-white"
                >
                  <option value="">Seleccionar Provincia...</option>
                  {CUBA_PROVINCES.map(p => (
                    <option key={p.province} value={p.province}>{p.province}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Municipio</label>
                <select
                  value={newClient.municipality}
                  disabled={!newClient.province}
                  onChange={e => setNewClient({ ...newClient, municipality: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 outline-none focus:border-orange-500 text-xs font-medium bg-white disabled:bg-gray-100 disabled:text-gray-400"
                >
                  <option value="">Seleccionar Municipio...</option>
                  {CUBA_PROVINCES.find(p => p.province === newClient.province)?.municipalities.map(m => (
                    <option key={m} value={m}>{m}</option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-700 mb-1">Dirección Detallada (Opcional)</label>
              <input
                type="text"
                placeholder="Calle, número, entre calles..."
                value={newClient.address_detail}
                onChange={e => setNewClient({ ...newClient, address_detail: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 outline-none focus:border-orange-500 text-xs font-medium"
              />
            </div>

            <div className="flex gap-3 pt-4 border-t border-gray-100">
              <button
                type="submit"
                disabled={submittingClient}
                className="flex-1 py-3 bg-orange-600 text-white rounded-xl font-bold text-xs hover:bg-orange-700 transition-colors disabled:opacity-50"
              >
                {submittingClient ? 'Guardando...' : 'Guardar y Seleccionar'}
              </button>
              <button
                type="button"
                onClick={() => setStep('select_client')}
                className="px-4 py-3 bg-gray-100 text-gray-700 rounded-xl font-bold text-xs hover:bg-gray-200 transition-colors"
              >
                Cancelar
              </button>
            </div>
          </form>
        )}

        {/* Step 3: Productos de Pedido (Exact Bag Modal layout) */}
        {step === 'items' && (
          <>
            <div className="flex-1 overflow-y-auto p-3.5 sm:p-4 space-y-3">
              <div className="flex justify-between items-center mb-2">
                <span className="text-xs font-bold text-gray-500 uppercase tracking-wider">Productos del Pedido</span>
                <div className="flex items-center gap-2">
                  <button 
                    type="button"
                    onClick={() => setShowScanner(true)}
                    title="Escáner QR"
                    className="p-2 bg-gray-800 text-white rounded-xl hover:bg-gray-900 transition-colors flex items-center justify-center shadow-sm cursor-pointer"
                  >
                    <QrCode className="w-4 h-4" />
                  </button>
                  <button 
                    type="button"
                    onClick={() => setShowProductPicker(true)}
                    className="px-3.5 py-2 bg-orange-600 text-white rounded-xl text-xs font-bold hover:bg-orange-700 transition-colors flex items-center gap-1.5 shadow-sm cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Agregar producto</span>
                  </button>
                </div>
              </div>

              {cart.length === 0 ? (
                <div className="text-center py-12 bg-gray-50/50 rounded-2xl border border-dashed border-gray-200 space-y-3">
                  <ShoppingBag className="w-12 h-12 text-gray-300 mx-auto" />
                  <p className="text-gray-500 font-medium text-sm">No hay productos en el pedido</p>
                </div>
              ) : (
                cart.map((item, idx) => {
                  const minQty = isRetailOnly ? 1 : (Number(item.product.min_wholesale_qty) || 1);
                  const boxUnitsNum = Number(item.product.units_per_box);
                  const hasBoxes = !isRetailOnly && !isNaN(boxUnitsNum) && boxUnitsNum > 0;
                  const boxUnits = hasBoxes ? boxUnitsNum : minQty;
                  
                  let itemMnPrice: number;
                  let itemRefPrice: number;

                  if (isRetailOnly) {
                    itemMnPrice = item.product.classification === 'sale' && item.product.sale_price 
                      ? item.product.sale_price 
                      : (item.product.cup_price || 0);
                    const prodRef = (item.product.classification === 'sale' && item.product.sale_wholesale_price_ref)
                      ? item.product.sale_wholesale_price_ref
                      : (item.product.ref_price || 0);
                    itemRefPrice = prodRef > 0 ? prodRef : (baseExchangeRate > 0 ? itemMnPrice / baseExchangeRate : 0);
                  } else {
                    const prodRefPrice = item.product.classification === 'sale' && item.product.sale_wholesale_price_ref 
                      ? item.product.sale_wholesale_price_ref 
                      : (item.product.ref_price || 0);
                    itemMnPrice = item.product.custom_wholesale_price_mn || roundPrice(prodRefPrice * effectiveRate);
                    itemRefPrice = prodRefPrice;
                    if (itemRefPrice <= 0 && itemMnPrice > 0 && baseExchangeRate > 0) {
                      itemRefPrice = itemMnPrice / baseExchangeRate;
                    }
                  }

                  const payCurrency = item.pay_currency || 'MN';
                  const numQty = typeof item.qty === 'number' ? item.qty : 0;
                  const isBelowMin = !isRetailOnly && typeof item.qty === 'number' && item.qty > 0 && item.qty < minQty;
                  const isMissingQty = item.qty === '' || typeof item.qty !== 'number' || item.qty <= 0;
                  const isValidQty = (canBypassMinQty || isRetailOnly) ? !isMissingQty : (!isMissingQty && !isBelowMin);
                  const boxes = Math.floor(numQty / boxUnits);
                  const remUnits = numQty % boxUnits;

                  return (
                    <div key={`${item.product.id}-${payCurrency}-${idx}`} className="flex flex-col gap-3 bg-gray-50 p-3.5 rounded-2xl border border-gray-100">
                      <div className="flex items-start gap-3">
                        <div className="w-14 h-14 rounded-xl overflow-hidden bg-white shrink-0 border border-gray-200">
                          {item.product.photos?.[0] ? (
                            <img src={getImageUrl(item.product.photos?.[0], 'products')} className="w-full h-full object-cover" />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center bg-gray-100">
                              <Package className="w-5 h-5 text-gray-300" />
                            </div>
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="font-bold truncate text-xs sm:text-sm text-gray-900 leading-tight">{item.product.name}</p>
                          {item.product.code && (
                            <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">
                              [{item.product.code}]
                            </span>
                          )}
                          <p className="text-xs text-orange-600 font-bold mt-0.5">
                            {payCurrency === 'REF' 
                              ? `${itemRefPrice.toFixed(2)} ${refExtension} / un.` 
                              : `${formatPrice(itemMnPrice)} / un.`}
                            <span className="text-[10px] text-gray-400 font-normal ml-1">
                              ({payCurrency === 'REF' ? formatPrice(itemRefPrice * baseExchangeRate) : `${itemRefPrice.toFixed(2)} ${refExtension}`})
                            </span>
                          </p>
                        </div>
                        <button 
                          onClick={() => removeItem(idx)}
                          className="p-1.5 text-red-500 hover:bg-red-50 rounded-xl shrink-0 transition-colors"
                          title="Eliminar producto"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      {/* Quantity & Payment Currency Controls */}
                      <div className="bg-white p-2.5 rounded-xl border border-gray-200/80 space-y-2">
                        {hasBoxes ? (
                          <div className="flex flex-col sm:flex-row items-center justify-between gap-2">
                            {/* Box Controls */}
                            <div className="flex items-center gap-1.5 w-full sm:w-auto justify-between sm:justify-start">
                              <span className="text-[10px] font-bold text-gray-500 uppercase">Cajas:</span>
                              <div className="flex items-center gap-1">
                                <button 
                                  onClick={() => updateBoxes(idx, -1)}
                                  className="w-7 h-7 flex items-center justify-center bg-gray-100 hover:bg-gray-200 rounded-lg text-gray-700 transition-colors shrink-0"
                                  title="Restar 1 caja"
                                >
                                  <Minus className="w-3.5 h-3.5" />
                                </button>
                                <span className={cn("text-xs font-bold px-2 min-w-[2.5rem] text-center", isBelowMin ? "text-red-600 font-black" : "text-orange-600")}>
                                  {boxes} {boxes === 1 ? 'cj' : 'cjs'}{remUnits > 0 ? ` +${remUnits}un` : ''}
                                </span>
                                <button 
                                  onClick={() => updateBoxes(idx, 1)}
                                  className="w-7 h-7 flex items-center justify-center bg-orange-100 hover:bg-orange-200 text-orange-700 rounded-lg transition-colors shrink-0"
                                  title="Sumar 1 caja"
                                >
                                  <Plus className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>

                            {/* Unit Controls */}
                            <div className="flex items-center gap-1.5 w-full sm:w-auto justify-between sm:justify-start">
                              <span className="text-[10px] font-bold text-gray-500 uppercase">Unidades:</span>
                              <div className="flex items-center gap-1">
                                <button 
                                  onClick={() => updateUnits(idx, -1)}
                                  className="w-7 h-7 flex items-center justify-center bg-gray-100 hover:bg-gray-200 rounded-lg text-gray-700 transition-colors shrink-0"
                                  title="Restar 1 unidad"
                                >
                                  <Minus className="w-3.5 h-3.5" />
                                </button>
                                <input 
                                  type="number"
                                  min={canBypassMinQty ? 1 : minQty}
                                  value={item.qty}
                                  onChange={(e) => setExactUnits(idx, e.target.value)}
                                  placeholder={String(minQty)}
                                  className={cn(
                                    "w-12 text-center font-bold text-xs bg-gray-50 border rounded-lg py-0.5 outline-none transition-colors",
                                    isBelowMin ? "border-red-400 text-red-600 bg-red-50/50 font-extrabold" : (isMissingQty ? "border-amber-400 text-amber-700 bg-amber-50/40" : "border-gray-200 focus:ring-1 focus:ring-orange-500")
                                  )}
                                />
                                <button 
                                  onClick={() => updateUnits(idx, 1)}
                                  className="w-7 h-7 flex items-center justify-center bg-orange-100 hover:bg-orange-200 text-orange-700 rounded-lg transition-colors shrink-0"
                                  title="Sumar 1 unidad"
                                >
                                  <Plus className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          </div>
                        ) : (
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[10px] font-bold text-gray-500 uppercase">Cantidad:</span>
                            <div className="flex items-center gap-1">
                              <button 
                                onClick={() => updateUnits(idx, -1)}
                                className="w-7 h-7 flex items-center justify-center bg-gray-100 hover:bg-gray-200 rounded-lg text-gray-700 transition-colors shrink-0"
                                title="Restar 1 unidad"
                              >
                                <Minus className="w-3.5 h-3.5" />
                              </button>
                              <input 
                                type="number"
                                min={canBypassMinQty ? 1 : minQty}
                                value={item.qty}
                                onChange={(e) => setExactUnits(idx, e.target.value)}
                                placeholder={String(minQty)}
                                className={cn(
                                  "w-14 text-center font-bold text-xs bg-gray-50 border rounded-lg py-0.5 outline-none transition-colors",
                                  isBelowMin ? "border-red-400 text-red-600 bg-red-50/50 font-extrabold" : (isMissingQty ? "border-amber-400 text-amber-700 bg-amber-50/40" : "border-gray-200 focus:ring-1 focus:ring-orange-500")
                                )}
                              />
                              <button 
                                onClick={() => updateUnits(idx, 1)}
                                className="w-7 h-7 flex items-center justify-center bg-orange-100 hover:bg-orange-200 text-orange-700 rounded-lg transition-colors shrink-0"
                                title="Sumar 1 unidad"
                              >
                                <Plus className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        )}

                        {isMissingQty ? (
                          <div className="flex items-center gap-1.5 text-[11px] font-bold text-amber-700 bg-amber-50 px-2 py-1 rounded-lg border border-amber-200">
                            <span>⚠️</span>
                            <span>Ingresa una cantidad válida</span>
                          </div>
                        ) : isBelowMin ? (
                          <div className="flex items-center gap-1.5 text-[11px] font-bold text-red-600 bg-red-50 px-2 py-1 rounded-lg border border-red-200">
                            <span>⚠️</span>
                            <span>
                              {canBypassMinQty 
                                ? `Cantidad menor al mínimo (${minQty} un.) - Permitido para administrador` 
                                : `Mínimo requerido: ${minQty} ${minQty === 1 ? 'unidad' : 'unidades'}`}
                            </span>
                          </div>
                        ) : null}

                        {/* Currency toggle & Subtotal */}
                        <div className="flex flex-col sm:flex-row items-center justify-between gap-2 pt-1.5 border-t border-gray-100 text-xs">
                          <div className="flex items-center gap-1.5 w-full sm:w-auto">
                            <span className="text-[10px] font-bold text-gray-500 uppercase">Pagar en:</span>
                            <div className="flex items-center bg-gray-100 p-0.5 rounded-lg text-[10px] font-bold">
                              <button
                                type="button"
                                onClick={() => togglePayCurrency(idx, 'REF')}
                                className={`px-2 py-0.5 rounded-md transition-all ${
                                  payCurrency === 'REF'
                                    ? 'bg-orange-600 text-white shadow-sm'
                                    : 'text-gray-600 hover:text-gray-900'
                                }`}
                              >
                                {refExtension}
                              </button>
                              <button
                                type="button"
                                onClick={() => togglePayCurrency(idx, 'MN')}
                                className={`px-2 py-0.5 rounded-md transition-all ${
                                  payCurrency === 'MN'
                                    ? 'bg-orange-600 text-white shadow-sm'
                                    : 'text-gray-600 hover:text-gray-900'
                                }`}
                              >
                                CUP
                              </button>
                            </div>
                          </div>

                          <div className="text-right w-full sm:w-auto">
                            <span className="text-[10px] text-gray-400 font-medium mr-1">Subtotal:</span>
                            <span className={cn("font-extrabold text-xs", isBelowMin ? "text-red-600" : "text-gray-900")}>
                              {isValidQty
                                ? (payCurrency === 'REF' 
                                    ? `${(itemRefPrice * numQty).toFixed(2)} ${refExtension}` 
                                    : formatPrice(itemMnPrice * numQty))
                                : '---'}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Totals & Confirm button */}
            <div className="p-2 sm:p-3 border-t bg-gray-50 rounded-b-3xl shrink-0 space-y-1.5">
              <div className="bg-white px-3 py-2 rounded-xl border border-gray-200/80 text-xs flex flex-wrap items-center justify-between shadow-sm gap-2">
                <div className="flex items-center gap-2 sm:gap-3 text-gray-600 font-medium text-[11px] min-w-0">
                  <span className="truncate">{refExtension}: <strong className="text-gray-900">${totalRefSum.toFixed(2)}</strong></span>
                  <span className="text-gray-300">|</span>
                  <span className="truncate">MN: <strong className="text-gray-900">{formatPrice(totalCupSum)}</strong></span>
                </div>
                <div className="flex items-center gap-1.5 font-black text-orange-600 shrink-0">
                  <span className="uppercase text-[10px] text-gray-500 tracking-wider font-semibold">Total:</span>
                  <span className="text-base sm:text-lg">{formatPrice(totalAPagarCUP)}</span>
                </div>
              </div>

              <button 
                disabled={cart.length === 0 || isSaving || hasInvalidCartItem}
                onClick={handleCreateOrder}
                className={cn(
                  "w-full py-2.5 rounded-xl font-bold text-sm transition-all shadow-sm",
                  cart.length > 0 && !isSaving && !hasInvalidCartItem
                    ? "bg-orange-600 text-white hover:bg-orange-700 cursor-pointer shadow-orange-100 active:scale-[0.99]"
                    : "bg-gray-200 text-gray-400 cursor-not-allowed shadow-none"
                )}
              >
                {isSaving ? 'Creando Pedido...' : hasInvalidCartItem ? (!canBypassMinQty ? 'Corrige las cantidades mínimas' : 'Ingresa cantidades válidas') : 'Crear Pedido'}
              </button>
            </div>
          </>
        )}

        {/* Product Picker Dialog */}
        {showProductPicker && (
          <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[130] flex items-start justify-center pt-2 sm:pt-4 p-2 sm:p-4">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-3xl p-3.5 sm:p-4 max-w-xl w-full shadow-2xl max-h-[92vh] flex flex-col"
            >
              <div className="flex justify-between items-center pb-2.5 mb-2.5 border-b">
                <h3 className="font-bold text-base sm:text-lg text-gray-900">Seleccionar Producto</h3>
                <button onClick={() => setShowProductPicker(false)} className="p-1.5 hover:bg-gray-100 rounded-full transition-colors">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="flex items-center gap-2 mb-3 relative">
                <div className="relative flex-1 min-w-0">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                  <input 
                    type="text" 
                    placeholder="Buscar por nombre o código..."
                    value={productSearch}
                    onChange={e => setProductSearch(e.target.value)}
                    className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-gray-50 border border-gray-200 outline-none text-xs font-medium truncate"
                  />
                </div>

                {productTypes.length > 0 && (
                  <div className="relative shrink-0">
                    <button
                      type="button"
                      onClick={() => setShowCategoryDropdown(prev => !prev)}
                      title={selectedCategory === 'all' ? 'Filtrar por tipo' : productTypes.find(t => t.id === selectedCategory)?.name || 'Filtrar'}
                      className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-2.5 rounded-xl text-xs font-bold transition-all border ${
                        selectedCategory !== 'all'
                          ? 'bg-orange-600 text-white border-orange-600 shadow-sm'
                          : 'bg-gray-50 text-gray-700 border-gray-200 hover:bg-gray-100'
                      }`}
                    >
                      <Filter className="w-4 h-4 shrink-0" />
                      <span className="hidden sm:inline-block max-w-[120px] truncate">
                        {selectedCategory === 'all'
                          ? 'Todos los tipos'
                          : (() => {
                              const activeType = productTypes.find(t => t.id === selectedCategory);
                              return activeType ? `${activeType.emoji ? activeType.emoji + ' ' : ''}${activeType.name}` : 'Filtrar';
                            })()
                        }
                      </span>
                      {selectedCategory !== 'all' && (
                        <span className="sm:hidden text-xs">
                          {productTypes.find(t => t.id === selectedCategory)?.emoji || '•'}
                        </span>
                      )}
                      <ChevronDown className={`w-3.5 h-3.5 shrink-0 transition-transform ${showCategoryDropdown ? 'rotate-180' : ''}`} />
                    </button>

                    {showCategoryDropdown && (
                      <>
                        <div 
                          className="fixed inset-0 z-20" 
                          onClick={() => setShowCategoryDropdown(false)} 
                        />
                        <div className="absolute right-0 top-full mt-1.5 z-30 w-52 max-h-60 overflow-y-auto bg-white rounded-2xl shadow-xl border border-gray-100 p-1.5 text-xs space-y-0.5">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedCategory('all');
                              setShowCategoryDropdown(false);
                            }}
                            className={`w-full text-left px-3 py-2 rounded-xl font-bold flex items-center justify-between transition-colors ${
                              selectedCategory === 'all'
                                ? 'bg-orange-50 text-orange-600'
                                : 'text-gray-700 hover:bg-gray-50'
                            }`}
                          >
                            <span>Todos los tipos</span>
                            {selectedCategory === 'all' && <span className="w-1.5 h-1.5 rounded-full bg-orange-600" />}
                          </button>
                          {productTypes.map(pt => (
                            <button
                              key={pt.id}
                              type="button"
                              onClick={() => {
                                setSelectedCategory(pt.id);
                                setShowCategoryDropdown(false);
                              }}
                              className={`w-full text-left px-3 py-2 rounded-xl font-medium flex items-center gap-2 transition-colors ${
                                selectedCategory === pt.id
                                  ? 'bg-orange-50 text-orange-600 font-bold'
                                  : 'text-gray-700 hover:bg-gray-50'
                              }`}
                            >
                              <span>{pt.emoji || '📦'}</span>
                              <span className="truncate flex-1">{pt.name}</span>
                              {selectedCategory === pt.id && <span className="w-1.5 h-1.5 rounded-full bg-orange-600" />}
                            </button>
                          ))}
                        </div>
                      </>
                    )}
                  </div>
                )}
              </div>

              <div className="flex-1 overflow-y-auto space-y-2 pr-1">
                {filteredProducts.length === 0 ? (
                  <p className="text-center text-sm text-gray-400 py-8">No se encontraron productos</p>
                ) : (
                  filteredProducts.map(p => {
                    let itemRefPrice: number;
                    let priceMn: number;

                    if (isRetailOnly) {
                      priceMn = p.classification === 'sale' && p.sale_price ? p.sale_price : (p.cup_price || 0);
                      itemRefPrice = (p.classification === 'sale' && p.sale_wholesale_price_ref)
                        ? p.sale_wholesale_price_ref
                        : (p.ref_price || (effectiveRate > 0 ? priceMn / effectiveRate : 0));
                    } else {
                      itemRefPrice = p.classification === 'sale' && p.sale_wholesale_price_ref 
                        ? p.sale_wholesale_price_ref 
                        : (p.ref_price || 0);
                      priceMn = p.custom_wholesale_price_mn || roundPrice(itemRefPrice * effectiveRate);
                    }

                    return (
                      <div 
                        key={p.id}
                        onClick={() => setSelectedProductForDetail(p)}
                        className="flex items-center gap-3 p-3 rounded-2xl hover:bg-orange-50/80 border border-gray-100 cursor-pointer transition-all"
                      >
                        <div className="w-12 h-12 rounded-xl bg-gray-100 overflow-hidden shrink-0 border border-gray-200">
                          {p.photos?.[0] ? (
                            <img src={getImageUrl(p.photos[0], 'products')} className="w-full h-full object-cover" />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center bg-gray-100">
                              <Package className="w-5 h-5 text-gray-300" />
                            </div>
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="font-bold text-sm text-gray-900 truncate">{p.name}</p>
                          <div className="flex items-center gap-2 mt-0.5">
                            {p.code && <span className="text-[10px] font-extrabold text-gray-400 uppercase">[{p.code}]</span>}
                            {p.classification === 'new' && <span className="text-[9px] font-bold text-green-700 bg-green-100 px-1.5 py-0.5 rounded">Nuevo</span>}
                            {p.classification === 'sale' && <span className="text-[9px] font-bold text-red-700 bg-red-100 px-1.5 py-0.5 rounded">Oferta</span>}
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <span className="font-black text-orange-600 text-sm block">{formatPrice(priceMn)}</span>
                          <span className="text-[10px] font-bold text-gray-400">{itemRefPrice.toFixed(2)} REF</span>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </motion.div>
          </div>
        )}

        {/* Product Detail Modal (Vista Grande) */}
        {selectedProductForDetail && (
          <ProductDetailModal 
            product={selectedProductForDetail}
            catalog={catalog}
            productTypes={productTypes}
            buttonText="Añadir"
            onClose={() => setSelectedProductForDetail(null)}
            onAddToCart={(prod, qty, payCurrency) => {
              handleAddProductToCart(prod, qty || 1, payCurrency || 'MN');
              setSelectedProductForDetail(null);
              setShowProductPicker(false);
            }}
          />
        )}

        {/* QR Scanner Modal */}
        {showScanner && (
          <QRScannerModal 
            catalog={catalog}
            products={products}
            productTypes={productTypes}
            onClose={() => setShowScanner(false)}
            onAddToCart={(prod, qty, payCurrency) => {
              handleAddProductToCart(prod, qty || 1, payCurrency);
              setShowScanner(false);
            }}
            userLoggedIn={true}
            onNavigateLogin={() => {}}
          />
        )}
      </motion.div>
    </div>
  );
};

// --- EXPORT & AXISPOS HELPERS ---

const formatAxisPosProductCode = (rawCode?: string): string => {
  if (!rawCode) return '';
  const trimmed = rawCode.trim();
  // Remove leading zeros after hyphen e.g. C10-03 -> C10-3
  return trimmed.replace(/-0+(\d+)/g, '-$1');
};

const handleExportAxisPos = (order: Order, products?: Product[], catalog?: Catalog) => {
  try {
    const currentCat = catalog || useCatalogStore.getState().currentCatalog;
    const calc = getOrderCalculations(order, currentCat as Catalog, products);
    const isInvoicesOnlyUsd = currentCat?.settings?.show_ref_as_usd === true && currentCat?.settings?.invoices_only_usd === true;

    const headers = ['Cantidad', 'Nombre', 'Precio'];
    const rows: string[] = [];
    calc.itemCalculations.forEach(({ item, qty, cupPrice, refPrice }) => {
      // Find matching product if available to retrieve invoice_name, code, or combo extra_codes
      const matchingProduct = products?.find(
        p => (p.id && p.id === item.product_id) || (p.code && item.product_code && p.code === item.product_code)
      ) || (item as any).product;

      const codeEntries = getExpandedProductCodes(matchingProduct, item);
      const count = codeEntries.length;

      // Si facturas sólo en USD está activo, exportar el precio exacto en USD sin redondear
      const baseUnitPrice = isInvoicesOnlyUsd ? Number(refPrice || 0) : cupPrice;
      const splitUnitPrices = splitAmountIntoEqualParts(baseUnitPrice, count);

      codeEntries.forEach((entry, entryIdx) => {
        const formattedCode = formatAxisPosProductCode(entry.code);
        const codeName = entry.invoice_name || matchingProduct?.name || item.name || '';

        let fullDisplayName = '';
        if (formattedCode && codeName) {
          fullDisplayName = `${formattedCode} ${codeName}`;
        } else if (formattedCode) {
          fullDisplayName = formattedCode;
        } else {
          fullDisplayName = codeName;
        }

        const cleanName = fullDisplayName.replace(/;/g, ' ').replace(/[\r\n]+/g, ' ').trim();
        const finalPrice = splitUnitPrices[entryIdx].toFixed(2);
        rows.push(`${qty};${cleanName};${finalPrice}`);
      });
    });

    const csvContent = [headers.join(';'), ...rows].join('\r\n');
    
    // Add UTF-8 BOM byte order mark
    const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const cleanNum = getCleanOrderNumber(order);
    link.setAttribute('href', url);
    link.setAttribute('download', `AxisPos_Pedido_${cleanNum}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    toast.success(`Pedido #${cleanNum} exportado en formato AxisPos (CSV)`);
  } catch (err) {
    console.error('Error al exportar AxisPos:', err);
    toast.error('Error al exportar archivo AxisPos');
  }
};

const ExportDropdown = ({ order, products, catalog }: { order: Order; products?: Product[]; catalog?: Catalog }) => {
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = React.useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  return (
    <div className="relative inline-block text-left" ref={dropdownRef}>
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="text-xs font-bold px-3.5 py-2 bg-blue-50 text-blue-700 hover:bg-blue-100 border border-blue-200 rounded-xl transition-all flex items-center gap-1.5 shadow-sm"
        title="Exportar Pedido"
      >
        <Download className="w-3.5 h-3.5" />
        <span>Exportar</span>
        <ChevronDown className={cn("w-3.5 h-3.5 transition-transform", isOpen && "rotate-180")} />
      </button>

      {isOpen && (
        <div className="absolute right-0 mt-2 w-52 bg-white rounded-2xl shadow-xl border border-gray-100 py-1.5 z-50 animate-in fade-in zoom-in-95 duration-100">
          <button
            type="button"
            onClick={() => {
              setIsOpen(false);
              handleExportAxisPos(order, products, catalog);
            }}
            className="w-full text-left px-4 py-2.5 text-xs font-bold text-gray-800 hover:bg-blue-50 hover:text-blue-700 flex items-center gap-2.5 transition-colors"
          >
            <FileSpreadsheet className="w-4 h-4 text-blue-600 shrink-0" />
            <div>
              <p className="font-bold text-gray-900">AxisPos</p>
              <p className="text-[10px] text-gray-400 font-normal">Formato CSV (Cantidad;Nombre;Precio)</p>
            </div>
          </button>

          <div className="border-t border-gray-100 my-1" />

          <button
            type="button"
            onClick={() => {
              setIsOpen(false);
              toast.info('La opción de Archivo CSV no está disponible por el momento.');
            }}
            className="w-full text-left px-4 py-2.5 text-xs font-medium text-gray-400 hover:bg-gray-50 flex items-center justify-between transition-colors opacity-80"
          >
            <div className="flex items-center gap-2.5">
              <FileText className="w-4 h-4 text-gray-400 shrink-0" />
              <span>Archivo CSV</span>
            </div>
            <span className="text-[9px] bg-gray-100 text-gray-500 px-1.5 py-0.5 rounded font-semibold">
              No disponible
            </span>
          </button>
        </div>
      )}
    </div>
  );
};

const GenerateInvoiceButton = ({
  order,
  catalog,
  onSelectInvoice,
  size = 'md'
}: {
  order: Order;
  catalog?: Catalog | null;
  onSelectInvoice: (order: Order, forceCurrency?: 'MN' | 'USD') => void;
  size?: 'sm' | 'md';
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = React.useRef<HTMLDivElement>(null);

  const showAltCupDropdown =
    catalog?.settings?.show_ref_as_usd === true &&
    catalog?.settings?.invoices_only_usd === true &&
    catalog?.settings?.allow_alternative_cup_invoice === true;

  useEffect(() => {
    if (!isOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen]);

  const btnClasses = size === 'sm'
    ? 'px-3 py-1.5 bg-orange-50 text-orange-600 hover:bg-orange-100 border border-orange-200 rounded-xl font-bold text-xs flex items-center gap-1.5 transition-colors shadow-sm'
    : 'text-xs font-bold px-3 py-2 bg-orange-50 text-orange-700 hover:bg-orange-100 border border-orange-200 rounded-xl transition-all flex items-center gap-1.5 shadow-sm';

  if (!showAltCupDropdown) {
    return (
      <button
        type="button"
        onClick={() => onSelectInvoice(order)}
        className={btnClasses}
        title="Generar Factura"
      >
        <FileText className="w-3.5 h-3.5" />
        <span>Generar Factura</span>
      </button>
    );
  }

  return (
    <div className="relative inline-block" ref={dropdownRef}>
      <button
        type="button"
        onClick={() => setIsOpen(prev => !prev)}
        className={btnClasses}
        title="Generar Factura"
      >
        <FileText className="w-3.5 h-3.5" />
        <span>Generar Factura</span>
        <ChevronDown className={cn('w-3.5 h-3.5 transition-transform', isOpen && 'rotate-180')} />
      </button>

      {isOpen && (
        <div className="absolute right-0 mt-2 w-56 bg-white rounded-2xl shadow-xl border border-gray-100 py-1.5 z-50 animate-in fade-in zoom-in-95 duration-100">
          <button
            type="button"
            onClick={() => {
              setIsOpen(false);
              onSelectInvoice(order, 'USD');
            }}
            className="w-full text-left px-4 py-2.5 text-xs font-bold text-gray-800 hover:bg-orange-50 hover:text-orange-700 flex items-center gap-2.5 transition-colors"
          >
            <DollarSign className="w-4 h-4 text-orange-600 shrink-0" />
            <div>
              <p className="font-bold text-gray-900">Generar Factura (USD)</p>
              <p className="text-[10px] text-gray-400 font-normal">Factura estándar en USD</p>
            </div>
          </button>

          <div className="border-t border-gray-100 my-1" />

          <button
            type="button"
            onClick={() => {
              setIsOpen(false);
              onSelectInvoice(order, 'MN');
            }}
            className="w-full text-left px-4 py-2.5 text-xs font-bold text-gray-800 hover:bg-blue-50 hover:text-blue-700 flex items-center gap-2.5 transition-colors"
          >
            <FileText className="w-4 h-4 text-blue-600 shrink-0" />
            <div>
              <p className="font-bold text-gray-900">Generar Factura en MN</p>
              <p className="text-[10px] text-gray-400 font-normal">En CUP con redondeo aplicado</p>
            </div>
          </button>
        </div>
      )}
    </div>
  );
};

// --- CATALOG ORDER HISTORY PAGE ---

const CatalogOrderHistoryPage = () => {
  const { slug } = useParams();
  const { setCurrentCatalog } = useCatalogStore();
  const [catalog, setCatalog] = useState<Catalog | null>(() => {
    const current = useCatalogStore.getState().currentCatalog;
    if (current && current.slug === slug) return current;
    return null;
  });
  const [orders, setOrders] = useState<Order[]>(() => {
    const current = useCatalogStore.getState().currentCatalog;
    const catId = (current && current.slug === slug) ? current.id : undefined;
    return dbService.getCachedOrders(catId);
  });
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(() => {
    const current = useCatalogStore.getState().currentCatalog;
    if (current && current.slug === slug) {
      const cached = dbService.getCachedOrders(current.id);
      return cached.length === 0;
    }
    return true;
  });
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedDate, setSelectedDate] = useState<string>(() => {
    const today = new Date();
    const yyyy = today.getFullYear();
    const mm = String(today.getMonth() + 1).padStart(2, '0');
    const dd = String(today.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  });
  const [invoiceOrder, setInvoiceOrder] = useState<{ order: Order; forceCurrency?: 'MN' | 'USD' } | null>(null);
  const [editingOrder, setEditingOrder] = useState<Order | null>(null);
  const [users, setUsers] = useState<User[]>(() => dbService.getCachedUsers());
  const [selectedClientModal, setSelectedClientModal] = useState<{ order: Order; client: any | null } | null>(null);
  const { user: authUser } = useAuthStore();
  const navigate = useNavigate();

  const refreshOrders = async () => {
    if (catalog) {
      try {
        const [ordersData, usersData] = await Promise.all([
          dbService.getOrders(catalog.id),
          dbService.getUsers(catalog.id)
        ]);
        setOrders(ordersData || []);
        setUsers(usersData || []);
      } catch (error) {
        toast.error('Error al cargar historial de pedidos');
      } finally {
        setLoading(false);
      }
    }
  };

  useEffect(() => {
    if (catalog?.id) {
      dbService.getProducts(catalog.id).then(data => setProducts(data || []));
    }
  }, [catalog?.id]);

  useEffect(() => {
    dbService.getCatalogs().then(data => {
      const found = data.find((c: any) => c.slug === slug);
      if (found) {
        setCatalog(found);
        setCurrentCatalog(found);
      } else {
        setLoading(false);
      }
    });
  }, [slug, setCurrentCatalog]);

  useEffect(() => {
    if (catalog) {
      refreshOrders();
      const unsubscribe = dbService.subscribeToOrders(refreshOrders);
      const interval = setInterval(refreshOrders, 8000);
      return () => {
        unsubscribe();
        clearInterval(interval);
      };
    }
  }, [catalog?.id]);

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <p className="text-gray-500 font-bold">Cargando historial de pedidos...</p>
      </div>
    );
  }

  if (!catalog) {
    return (
      <div className="min-h-screen bg-gray-50 flex flex-col items-center justify-center p-4">
        <p className="text-gray-700 font-bold mb-4">Catálogo no encontrado</p>
        <button onClick={() => navigate('/')} className="px-4 py-2 bg-orange-600 text-white rounded-xl font-bold">
          Ir al Inicio
        </button>
      </div>
    );
  }

  if (catalog.is_deleted || catalog.settings?.is_deleted) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white rounded-3xl p-8 text-center shadow-lg border border-red-200 space-y-4">
          <p className="text-lg font-bold text-gray-900">Catálogo desactivado / en eliminación</p>
          <p className="text-sm text-gray-500">Este catálogo está en proceso de eliminación y su administración se encuentra bloqueada.</p>
          <button onClick={() => navigate('/')} className="w-full py-2.5 bg-orange-600 text-white rounded-xl font-bold">
            Volver al Inicio
          </button>
        </div>
      </div>
    );
  }

  const isCatalogAdmin = authUser && (authUser.role === 'superadmin' || (authUser.catalog_id === catalog.id && (authUser.role === 'admin' || authUser.role === 'editor')));

  if (!isCatalogAdmin) {
    return (
      <div className="min-h-screen bg-gray-50">
        <Navbar catalog={catalog} />
        <div className="max-w-md mx-auto my-12 p-8 bg-white rounded-3xl text-center shadow-sm border border-gray-100">
          <p className="text-lg font-bold text-gray-900 mb-2">Acceso Denegado</p>
          <p className="text-sm text-gray-500 mb-6">No tienes permisos para ver el historial de pedidos de este catálogo.</p>
          <button onClick={() => navigate(`/${catalog.slug}`)} className="px-6 py-2.5 bg-orange-600 text-white rounded-xl font-bold">
            Volver al Catálogo
          </button>
        </div>
      </div>
    );
  }

  const deliveredOrders = orders.filter(o => o.status === 'completed' || o.status === 'entregado');

  const getOrderDateKey = (dateStr: string) => {
    if (!dateStr) return '';
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return '';
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  };

  const filteredDeliveredOrders = deliveredOrders.filter(o => {
    if (selectedDate) {
      const orderDateKey = getOrderDateKey(o.created_at);
      if (orderDateKey !== selectedDate) return false;
    }

    if (searchTerm.trim()) {
      const term = (searchTerm || '').toLowerCase();
      const cleanNum = (getCleanOrderNumber(o) || '').toLowerCase();
      const matchId = (o.id || '').toLowerCase().includes(term) || cleanNum.includes(term);
      const matchItems = (o.items || []).some(i =>
        (i.name || '').toLowerCase().includes(term) || (i.product_code ? String(i.product_code).toLowerCase().includes(term) : false)
      );
      return matchId || matchItems;
    }
    return true;
  });

  const totalMoneyRealized = filteredDeliveredOrders.reduce((sum, order) => {
    const calc = getOrderCalculations(order, catalog, products);
    return sum + calc.totalAPagarCUP;
  }, 0);

  const handleSetToday = () => {
    const today = new Date();
    const yyyy = today.getFullYear();
    const mm = String(today.getMonth() + 1).padStart(2, '0');
    const dd = String(today.getDate()).padStart(2, '0');
    setSelectedDate(`${yyyy}-${mm}-${dd}`);
  };

  return (
    <div className="min-h-screen bg-gray-50 pb-12">
      <Navbar catalog={catalog} />
      <div className="max-w-7xl mx-auto p-4 sm:p-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between mb-6 gap-4">
          <div>
            <div className="flex items-center gap-2 text-sm text-gray-500 mb-1">
              <Link to={`/${catalog.slug}`} className="hover:text-orange-600 font-medium">Catálogo</Link>
              <span>/</span>
              <Link to={`/${catalog.slug}/orders`} className="hover:text-orange-600 font-medium">Gestión de Pedidos</Link>
              <span>/</span>
              <span className="font-bold text-gray-800">Historial de Pedidos</span>
            </div>
            <div className="flex items-center gap-3">
              <button
                onClick={() => navigate(`/${catalog.slug}/orders`)}
                className="p-2 bg-white hover:bg-gray-100 rounded-xl border border-gray-200 transition-colors"
                title="Volver a Pedidos"
              >
                <ArrowLeft className="w-5 h-5 text-gray-700" />
              </button>
              <h1 className="text-2xl sm:text-3xl font-bold text-gray-900">Historial de Pedidos Entregados</h1>
            </div>
          </div>

          <Link
            to={`/${catalog.slug}/orders`}
            className="px-4 py-2 bg-orange-600 text-white rounded-xl font-bold text-sm hover:bg-orange-700 transition-colors flex items-center gap-2 shadow-sm self-start sm:self-auto"
          >
            <List className="w-4 h-4" />
            <span>Volver a Pedidos Activos</span>
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
          <div className="bg-gradient-to-br from-emerald-500 to-teal-700 text-white p-6 rounded-3xl shadow-md flex flex-col justify-between">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-bold uppercase tracking-wider text-emerald-100">
                {selectedDate ? `Monto Realizado (${selectedDate})` : 'Monto Total Realizado'}
              </span>
              <div className="p-2 bg-white/20 rounded-xl">
                <DollarSign className="w-5 h-5 text-white" />
              </div>
            </div>
            <p className="text-3xl sm:text-4xl font-black">{formatPrice(totalMoneyRealized)}</p>
            <p className="text-xs text-emerald-100 font-medium mt-2">
              {filteredDeliveredOrders.length} {filteredDeliveredOrders.length === 1 ? 'pedido entregado' : 'pedidos entregados'}
            </p>
          </div>

          <div className="bg-white p-6 rounded-3xl border border-gray-100 shadow-sm flex flex-col justify-between">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-bold uppercase tracking-wider text-gray-400">Total Histórico Entregados</span>
              <div className="p-2 bg-emerald-50 text-emerald-600 rounded-xl">
                <CheckCircle2 className="w-5 h-5" />
              </div>
            </div>
            <p className="text-3xl sm:text-4xl font-black text-gray-900">{deliveredOrders.length}</p>
            <p className="text-xs text-gray-400 font-medium mt-2">
              Pedidos completados en total
            </p>
          </div>

          <div className="bg-white p-6 rounded-3xl border border-gray-100 shadow-sm flex flex-col justify-between space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold uppercase tracking-wider text-gray-500 flex items-center gap-1.5">
                <Calendar className="w-4 h-4 text-orange-600" />
                <span>Filtrar por Fecha</span>
              </label>
              {selectedDate && (
                <button
                  onClick={() => setSelectedDate('')}
                  className="text-xs font-bold text-orange-600 hover:underline"
                >
                  Ver Todos
                </button>
              )}
            </div>

            <input
              type="date"
              value={selectedDate}
              onChange={e => setSelectedDate(e.target.value)}
              className="w-full px-4 py-2.5 rounded-xl bg-gray-50 border border-gray-200 text-sm font-bold text-gray-800 outline-none focus:border-orange-500"
            />

            <div className="flex gap-2">
              <button
                onClick={handleSetToday}
                className="flex-1 py-1.5 bg-orange-50 text-orange-700 hover:bg-orange-100 rounded-lg text-xs font-bold transition-colors"
              >
                Hoy
              </button>
              <button
                onClick={() => setSelectedDate('')}
                className={cn(
                  "flex-1 py-1.5 rounded-lg text-xs font-bold transition-colors border",
                  !selectedDate ? "bg-gray-800 text-white border-gray-800" : "bg-gray-50 text-gray-700 hover:bg-gray-100 border-gray-200"
                )}
              >
                Todas las fechas
              </button>
            </div>
          </div>
        </div>

        <div className="mb-6 relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input 
            type="text"
            placeholder="Buscar en el historial por código, ítem, número de pedido..."
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-4 py-2.5 rounded-2xl bg-white border border-gray-200 focus:border-orange-500 outline-none text-sm shadow-sm"
          />
        </div>

        <div className="space-y-4">
          {filteredDeliveredOrders.length === 0 ? (
            <div className="bg-white rounded-3xl p-12 text-center border border-gray-100 shadow-sm">
              <ShoppingBag className="w-12 h-12 text-gray-300 mx-auto mb-3" />
              <p className="text-gray-500 font-bold">No hay pedidos entregados en el criterio seleccionado</p>
              <p className="text-xs text-gray-400 mt-1">
                {selectedDate ? `No se registraron entregas para el día ${selectedDate}.` : 'Los pedidos marcados como "Entregados" aparecerán aquí.'}
              </p>
              {selectedDate && (
                <button
                  onClick={() => setSelectedDate('')}
                  className="mt-4 px-4 py-2 bg-orange-600 text-white rounded-xl font-bold text-xs"
                >
                  Ver Todos los Entregados
                </button>
              )}
            </div>
          ) : (
            filteredDeliveredOrders.map(o => {
              const calc = getOrderCalculations(o, catalog, products);
              return (
                <div key={o.id} className="bg-white p-6 rounded-3xl border border-gray-100 shadow-sm hover:shadow-md transition-all">
                  <div className="flex flex-wrap justify-between items-start mb-4 gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-extrabold text-base text-gray-900">
                          Pedido #{getCleanOrderNumber(o)}
                        </p>
                        <span className="px-3 py-0.5 rounded-full text-xs font-bold uppercase border bg-gray-100 text-gray-700 border-gray-200 flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                          <span>Entregado</span>
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-3 text-xs mt-1">
                        <span className="text-gray-400">{new Date(o.created_at).toLocaleString()}</span>
                        <span className="px-2 py-0.5 bg-orange-50 text-orange-800 font-bold rounded-lg border border-orange-100">
                          Trato: {o.deal_type || 'Factura de Mercancía'}
                        </span>
                      </div>

                      {(() => {
                        const clientObj = users.find(u => u.id === o.user_id);
                        const isEmpresa = clientObj?.client_type === 'empresa' || !!clientObj?.company_name;
                        const clientDisplayName = clientObj 
                          ? (isEmpresa ? (clientObj.company_name || clientObj.full_name) : (clientObj.full_name || clientObj.username || 'Cliente'))
                          : 'Sin Cliente Asignado';

                        return (
                          <div className="flex flex-wrap items-center gap-2 mt-2">
                            <button
                              type="button"
                              onClick={() => setSelectedClientModal({ order: o, client: clientObj || null })}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-orange-50 hover:bg-orange-100 text-orange-950 border border-orange-200/80 rounded-xl text-xs font-bold transition-all shadow-2xs group cursor-pointer"
                              title="Ver y copiar datos del cliente"
                            >
                              <UserIcon className="w-3.5 h-3.5 text-orange-600 group-hover:scale-110 transition-transform shrink-0" />
                              <span>Cliente: <strong className="text-gray-900 font-extrabold">{clientDisplayName}</strong></span>
                              <ExternalLink className="w-3 h-3 text-orange-500 shrink-0 ml-0.5" />
                            </button>

                            {clientObj?.phone && (
                              <a
                                href={`https://wa.me/${clientObj.phone.replace(/\D/g, '')}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-xl text-xs font-semibold transition-all cursor-pointer"
                                title="Contactar por WhatsApp"
                              >
                                <Phone className="w-3 h-3 text-emerald-600" />
                                <span>{clientObj.phone}</span>
                              </a>
                            )}
                          </div>
                        );
                      })()}
                    </div>

                    <div className="flex items-center gap-2">
                      {isCatalogAdmin && (
                        <button 
                          onClick={() => setEditingOrder(o)}
                          className="text-xs font-bold px-3 py-2 bg-orange-50 text-orange-600 hover:bg-orange-100 border border-orange-200 rounded-xl transition-all flex items-center gap-1.5 shadow-sm"
                          title="Editar Pedido"
                        >
                          <Edit className="w-3.5 h-3.5" />
                          <span>Editar</span>
                        </button>
                      )}
                      <ExportDropdown order={o} products={products} catalog={catalog} />
                      <GenerateInvoiceButton
                        order={o}
                        catalog={catalog}
                        onSelectInvoice={(ord, fc) => setInvoiceOrder({ order: ord, forceCurrency: fc })}
                      />
                    </div>
                  </div>

                  <div className="bg-gray-50 rounded-2xl p-4 space-y-2 mb-4 border border-gray-100">
                    {calc.itemCalculations.map(({ item, isRef, subtotalRef, subtotalCup }, idx) => (
                      <div key={idx} className="flex justify-between items-center text-sm">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-orange-600 bg-orange-50 px-2 py-0.5 rounded-md text-xs">{item.quantity}x</span>
                          <span className="text-gray-800 font-medium">
                            {item.product_code && <span className="font-bold text-gray-900 mr-1.5">[{item.product_code}]</span>}
                            {item.name}
                          </span>
                        </div>
                        <span className="font-bold text-gray-900">
                          {isRef ? `${subtotalRef.toFixed(2)} REF` : formatPrice(subtotalCup)}
                        </span>
                      </div>
                    ))}
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-gray-100">
                    <span className="text-xs text-gray-400 font-bold uppercase tracking-wider block">Total del Pedido</span>
                    <div className="text-right">
                      <p className="text-xl font-black text-emerald-600">
                        {formatPrice(calc.totalAPagarCUP)}
                      </p>
                      {calc.totalRefSum > 0 && (
                        <span className="text-xs text-gray-400 font-bold">
                          (${calc.totalRefSum.toFixed(2)} REF + {formatPrice(calc.totalCupSum)})
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {editingOrder && catalog && (
        <EditOrderModal
          order={editingOrder}
          catalog={catalog}
          products={products}
          onClose={() => setEditingOrder(null)}
          onSave={() => refreshOrders()}
        />
      )}

      {invoiceOrder?.order && catalog && (
        <InvoiceModal
          order={invoiceOrder.order}
          catalog={catalog}
          products={products}
          currentUser={authUser}
          forceCurrency={invoiceOrder.forceCurrency}
          onClose={() => setInvoiceOrder(null)}
        />
      )}

      {selectedClientModal && catalog && (
        <ClientDetailModal
          order={selectedClientModal.order}
          client={selectedClientModal.client}
          users={users}
          catalogId={catalog.id}
          workWithManagers={catalog.settings?.work_with_managers}
          onClose={() => setSelectedClientModal(null)}
          onClientUpdated={(updatedClient) => {
            setUsers(prev => prev.map(u => u.id === updatedClient.id ? updatedClient : u));
            setSelectedClientModal(prev => prev ? { ...prev, client: updatedClient } : null);
          }}
          onChangeClientForOrder={async (orderId, newClientId) => {
            await dbService.updateOrder(orderId, { user_id: newClientId });
            setOrders(prev => prev.map(o => o.id === orderId ? { ...o, user_id: newClientId } : o));
            const newClientObj = users.find(u => u.id === newClientId) || null;
            setSelectedClientModal(prev => prev ? { order: { ...prev.order, user_id: newClientId }, client: newClientObj } : null);
            refreshOrders();
          }}
        />
      )}
    </div>
  );
};

// --- CATALOG ORDERS PAGE ---

const CatalogOrdersPage = () => {
  const { slug } = useParams();
  const { setCurrentCatalog } = useCatalogStore();
  const [catalog, setCatalog] = useState<Catalog | null>(() => {
    const current = useCatalogStore.getState().currentCatalog;
    if (current && current.slug === slug) return current;
    return null;
  });
  const [orders, setOrders] = useState<Order[]>(() => {
    const current = useCatalogStore.getState().currentCatalog;
    const catId = (current && current.slug === slug) ? current.id : undefined;
    return dbService.getCachedOrders(catId);
  });
  const [products, setProducts] = useState<Product[]>([]);
  const [users, setUsers] = useState<User[]>(() => dbService.getCachedUsers());
  const [selectedClientModal, setSelectedClientModal] = useState<{ order: Order; client: any | null } | null>(null);
  const [loading, setLoading] = useState<boolean>(() => {
    const current = useCatalogStore.getState().currentCatalog;
    if (current && current.slug === slug) {
      const cached = dbService.getCachedOrders(current.id);
      return cached.length === 0;
    }
    return true;
  });
  const [filterStatus, setFilterStatus] = useState<'all' | 'pending' | 'processing' | 'ready'>('pending');
  const [searchTerm, setSearchTerm] = useState('');
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [editingOrder, setEditingOrder] = useState<Order | null>(null);
  const [showNewOrderModal, setShowNewOrderModal] = useState(false);
  const [invoiceOrder, setInvoiceOrder] = useState<{ order: Order; forceCurrency?: 'MN' | 'USD' } | null>(null);
  const { user: authUser } = useAuthStore();
  const navigate = useNavigate();

  const isRefreshingRef = useRef(false);

  const refreshOrders = useCallback(async (targetCatId?: string) => {
    const catId = targetCatId || catalog?.id;
    if (!catId || isRefreshingRef.current) return;
    isRefreshingRef.current = true;

    try {
      // Siempre obtener la tasa de cambio más reciente del servidor en la nube
      if (slug) {
        dbService.getCatalogBySlug(slug).then(freshCatalog => {
          if (freshCatalog) {
            setCatalog(freshCatalog);
            setCurrentCatalog(freshCatalog);
          }
        }).catch(() => {});
      }

      // Prioridad de carga: Solicitados -> Tramitados -> Otros (con actualización en segundo plano)
      await dbService.getOrdersPrioritized(catId, (stagedOrders) => {
        setOrders(stagedOrders);
        setLoading(false);
      });

      // Actualizar clientes en segundo plano sin interrumpir la vista
      dbService.getUsers(catId).then(usersData => {
        if (usersData && usersData.length > 0) setUsers(usersData);
      }).catch(() => {});
    } catch (error) {
      console.warn('Notice in refreshOrders:', error);
    } finally {
      setLoading(false);
      isRefreshingRef.current = false;
    }
  }, [catalog?.id, slug, setCurrentCatalog]);

  useEffect(() => {
    if (catalog?.id) {
      dbService.getProducts(catalog.id).then(data => setProducts(data || []));
    }
  }, [catalog?.id]);

  useEffect(() => {
    let isMounted = true;
    if (slug) {
      // Cargar siempre la tasa de cambio oficial del servidor en la nube
      dbService.getCatalogBySlug(slug).then(found => {
        if (!isMounted) return;
        if (found) {
          setCatalog(found);
          setCurrentCatalog(found);
          const cached = dbService.getCachedOrders(found.id);
          if (cached && cached.length > 0) {
            setOrders(cached);
            setLoading(false);
          }
          refreshOrders(found.id);
        } else {
          setLoading(false);
        }
      }).catch(() => {
        if (!isMounted) return;
        setLoading(false);
      });
    }
    return () => {
      isMounted = false;
    };
  }, [slug, setCurrentCatalog, refreshOrders]);

  useEffect(() => {
    if (!catalog?.id) return;
    refreshOrders(catalog.id);
    const unsubscribe = dbService.subscribeToOrders(() => {
      refreshOrders(catalog.id);
    });
    const interval = setInterval(() => {
      refreshOrders(catalog.id);
    }, 12000);
    return () => {
      unsubscribe();
      clearInterval(interval);
    };
  }, [catalog?.id, refreshOrders]);

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <RefreshCw className="w-8 h-8 text-orange-600 animate-spin" />
          <p className="text-gray-600 font-bold text-sm">Cargando pedidos con prioridad...</p>
        </div>
      </div>
    );
  }

  if (!catalog) {
    return (
      <div className="min-h-screen bg-gray-50 flex flex-col items-center justify-center p-4">
        <p className="text-gray-700 font-bold mb-4">Catálogo no encontrado</p>
        <button onClick={() => navigate('/')} className="px-4 py-2 bg-orange-600 text-white rounded-xl font-bold">
          Ir al Inicio
        </button>
      </div>
    );
  }

  if (catalog.is_deleted || catalog.settings?.is_deleted) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white rounded-3xl p-8 text-center shadow-lg border border-red-200 space-y-4">
          <p className="text-lg font-bold text-gray-900">Catálogo desactivado / en eliminación</p>
          <p className="text-sm text-gray-500">Este catálogo está en proceso de eliminación y su administración se encuentra bloqueada.</p>
          <button onClick={() => navigate('/')} className="w-full py-2.5 bg-orange-600 text-white rounded-xl font-bold">
            Volver al Inicio
          </button>
        </div>
      </div>
    );
  }

  const isCatalogAdmin = authUser && (authUser.role === 'superadmin' || (authUser.catalog_id === catalog.id && (authUser.role === 'admin' || authUser.role === 'editor')));

  if (!isCatalogAdmin) {
    return (
      <div className="min-h-screen bg-gray-50">
        <Navbar catalog={catalog} />
        <div className="max-w-md mx-auto my-12 p-8 bg-white rounded-3xl text-center shadow-sm border border-gray-100">
          <p className="text-lg font-bold text-gray-900 mb-2">Acceso Denegado</p>
          <p className="text-sm text-gray-500 mb-6">No tienes permisos de administración para ver los pedidos de este catálogo.</p>
          <button onClick={() => navigate(`/${catalog.slug}`)} className="px-6 py-2.5 bg-orange-600 text-white rounded-xl font-bold">
            Volver al Catálogo
          </button>
        </div>
      </div>
    );
  }

  // Filter groups
  const pendingOrders = orders.filter(o => o.status === 'pending');
  const processingOrders = orders.filter(o => o.status === 'processing');
  const readyOrders = orders.filter(o => o.status === 'ready' || o.status === 'completed');

  const filteredOrders = orders.filter(o => {
    if (filterStatus === 'pending' && o.status !== 'pending') return false;
    if (filterStatus === 'processing' && o.status !== 'processing') return false;
    if (filterStatus === 'ready' && (o.status !== 'ready' && o.status !== 'completed')) return false;

    if (searchTerm.trim()) {
      const term = (searchTerm || '').toLowerCase();
      const matchId = (o.id || '').toLowerCase().includes(term) || (getCleanOrderNumber(o) || '').toLowerCase().includes(term);
      const matchItems = (o.items || []).some(i =>
        (i.name || '').toLowerCase().includes(term) || (i.product_code ? String(i.product_code).toLowerCase().includes(term) : false)
      );
      const clientObj = users.find(u => u.id === o.user_id);
      const matchClient = clientObj ? (
        (clientObj.full_name || '').toLowerCase().includes(term) ||
        (clientObj.company_name || '').toLowerCase().includes(term) ||
        (clientObj.username || '').toLowerCase().includes(term) ||
        (clientObj.phone || '').includes(term) ||
        (clientObj.ci_number || '').includes(term)
      ) : false;

      return matchId || matchItems || matchClient;
    }
    return true;
  });

  const handleDeleteOrder = async (id: string) => {
    try {
      setOrders(prev => prev.filter(o => o.id !== id));
      toast.success('Pedido eliminado');
      setDeletingId(null);
      await dbService.deleteOrder(id);
      refreshOrders();
    } catch (error) {
      console.error('Error in handleDeleteOrder:', error);
      toast.error('Error al eliminar pedido');
    }
  };

  const handleUpdateDealType = async (id: string, dealType: string) => {
    try {
      setOrders(prev => prev.map(o => o.id === id ? { ...o, deal_type: dealType } : o));
      toast.success(`Trato de factura actualizado a: ${dealType}`);
      await dbService.updateOrder(id, { deal_type: dealType });
    } catch (error) {
      toast.error('Error al actualizar trato del pedido');
    }
  };

  const handleUpdateStatus = async (id: string, newStatus: string) => {
    try {
      const updates: any = { status: newStatus };
      const targetOrder = orders.find(o => o.id === id);
      if (newStatus === 'ready' && targetOrder && !targetOrder.exchange_rate) {
        let liveRate = catalog?.exchange_rate;
        if (catalog?.slug) {
          try {
            const freshCat = await dbService.getCatalogBySlug(catalog.slug);
            if (freshCat && freshCat.exchange_rate) {
              liveRate = freshCat.exchange_rate;
              setCatalog(freshCat);
            }
          } catch {}
        }
        updates.exchange_rate = liveRate;
      }
      setOrders(prev => {
        const updated = prev.map(o => o.id === id ? { ...o, ...updates } : o);
        return dbService.sortOrdersByPriority(updated);
      });
      toast.success(`Pedido actualizado a: ${
        newStatus === 'processing' ? 'Tramitado' : 
        newStatus === 'ready' ? 'Listo' : 'Entregado'
      }`);
      if (newStatus === 'processing') {
        if (targetOrder) {
          setInvoiceOrder({ order: { ...targetOrder, ...updates, status: 'processing' } });
        }
      }
      await dbService.updateOrder(id, updates);
      refreshOrders();
    } catch (error) {
      toast.error('Error al actualizar estado del pedido');
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 pb-12">
      <Navbar catalog={catalog} />
      <div className="max-w-7xl mx-auto p-4 sm:p-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between mb-6 gap-4">
          <div>
            <div className="flex items-center gap-2 text-sm text-gray-500 mb-1">
              <Link to={`/${catalog.slug}`} className="hover:text-orange-600 font-medium">Catálogo</Link>
              <span>/</span>
              <span className="font-bold text-gray-800">Gestión de Pedidos</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold text-gray-900">Pedidos de {catalog.name}</h1>
          </div>
          
          <div className="flex items-center gap-2">
            <Link
              to={`/${catalog.slug}/orders/history`}
              className="px-4 py-2 bg-gray-800 text-white rounded-xl font-bold text-sm hover:bg-gray-900 transition-colors flex items-center gap-2 shadow-sm"
            >
              <History className="w-4 h-4" />
              <span>Historial de Pedidos</span>
            </Link>

            <button
              onClick={() => setShowNewOrderModal(true)}
              className="px-4 py-2 bg-orange-600 text-white rounded-xl font-bold text-sm hover:bg-orange-700 transition-colors flex items-center gap-2 shadow-sm"
            >
              <Plus className="w-4 h-4" />
              <span>Nuevo Pedido</span>
            </button>
          </div>
        </div>

        {/* Filter Tabs */}
        <div className="flex flex-col sm:flex-row gap-4 justify-between items-stretch sm:items-center mb-6">
          <div className="flex items-center gap-2 overflow-x-auto pb-2 sm:pb-0">
            <button
              onClick={() => setFilterStatus('pending')}
              className={cn(
                "px-4 py-2.5 rounded-xl font-bold text-xs sm:text-sm transition-all whitespace-nowrap flex items-center gap-2",
                filterStatus === 'pending' ? "bg-amber-500 text-white shadow-md shadow-amber-200" : "bg-white text-gray-600 hover:bg-gray-100 border border-gray-100"
              )}
            >
              <span>Solicitados</span>
              <span className={cn("px-2 py-0.5 rounded-full text-[10px]", filterStatus === 'pending' ? "bg-white/20 text-white" : "bg-amber-100 text-amber-700")}>
                {pendingOrders.length}
              </span>
            </button>

            <button
              onClick={() => setFilterStatus('processing')}
              className={cn(
                "px-4 py-2.5 rounded-xl font-bold text-xs sm:text-sm transition-all whitespace-nowrap flex items-center gap-2",
                filterStatus === 'processing' ? "bg-blue-600 text-white shadow-md shadow-blue-200" : "bg-white text-gray-600 hover:bg-gray-100 border border-gray-100"
              )}
            >
              <span>Tramitados</span>
              <span className={cn("px-2 py-0.5 rounded-full text-[10px]", filterStatus === 'processing' ? "bg-white/20 text-white" : "bg-blue-100 text-blue-700")}>
                {processingOrders.length}
              </span>
            </button>

            <button
              onClick={() => setFilterStatus('ready')}
              className={cn(
                "px-4 py-2.5 rounded-xl font-bold text-xs sm:text-sm transition-all whitespace-nowrap flex items-center gap-2",
                filterStatus === 'ready' ? "bg-emerald-600 text-white shadow-md shadow-emerald-200" : "bg-white text-gray-600 hover:bg-gray-100 border border-gray-100"
              )}
            >
              <span>Listos / Entregados</span>
              <span className={cn("px-2 py-0.5 rounded-full text-[10px]", filterStatus === 'ready' ? "bg-white/20 text-white" : "bg-emerald-100 text-emerald-700")}>
                {readyOrders.length}
              </span>
            </button>

            <button
              onClick={() => setFilterStatus('all')}
              className={cn(
                "px-4 py-2.5 rounded-xl font-bold text-xs sm:text-sm transition-all whitespace-nowrap flex items-center gap-2",
                filterStatus === 'all' ? "bg-orange-600 text-white shadow-md shadow-orange-200" : "bg-white text-gray-600 hover:bg-gray-100 border border-gray-100"
              )}
            >
              <span>Todos</span>
              <span className={cn("px-2 py-0.5 rounded-full text-[10px]", filterStatus === 'all' ? "bg-white/20 text-white" : "bg-gray-100 text-gray-600")}>
                {orders.length}
              </span>
            </button>
          </div>

          <div className="relative min-w-[240px]">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input 
              type="text"
              placeholder="Buscar por código, ítem, ID..."
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-4 py-2 rounded-xl bg-white border border-gray-200 focus:border-orange-500 outline-none text-sm"
            />
          </div>
        </div>

        {/* Orders List */}
        <div className="space-y-4">
          {filteredOrders.length === 0 ? (
            <div className="bg-white rounded-3xl p-12 text-center border border-gray-100 shadow-sm">
              <ShoppingBag className="w-12 h-12 text-gray-300 mx-auto mb-3" />
              <p className="text-gray-500 font-bold">No hay pedidos en esta sección</p>
              <p className="text-xs text-gray-400 mt-1">
                {searchTerm ? 'Intenta con otra búsqueda' : 'Los nuevos pedidos aparecerán aquí cuando los clientes realicen un encargo.'}
              </p>
            </div>
          ) : (
            filteredOrders.map(o => {
              const statusMap: Record<string, { label: string, color: string }> = {
                pending: { label: 'Solicitado', color: 'bg-amber-100 text-amber-800 border-amber-200' },
                processing: { label: 'Tramitado', color: 'bg-blue-100 text-blue-800 border-blue-200' },
                ready: { label: 'Listo', color: 'bg-emerald-100 text-emerald-800 border-emerald-200' },
                completed: { label: 'Entregado', color: 'bg-gray-100 text-gray-700 border-gray-200' }
              };
              const status = statusMap[o.status] || { label: o.status, color: 'bg-gray-100 text-gray-700' };
              const calc = getOrderCalculations(o, catalog, products);

              return (
                <div key={o.id} className="bg-white p-6 rounded-3xl border border-gray-100 shadow-sm hover:shadow-md transition-all">
                  <div className="flex flex-wrap justify-between items-start mb-4 gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-extrabold text-base text-gray-900">
                          Pedido #{getCleanOrderNumber(o)}
                        </p>
                        <span className={cn("px-3 py-0.5 rounded-full text-xs font-bold uppercase border", status.color)}>
                          {status.label}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-3 text-xs mt-1">
                        <span className="text-gray-400">{new Date(o.created_at).toLocaleString()}</span>
                        <div className="flex items-center gap-1 bg-orange-50 px-2 py-0.5 rounded-lg border border-orange-100">
                          <span className="text-[11px] font-bold text-orange-800">Trato:</span>
                          <select
                            value={o.deal_type || 'Factura de Mercancía'}
                            onChange={(e) => handleUpdateDealType(o.id, e.target.value)}
                            className="bg-transparent text-[11px] font-bold text-orange-900 outline-none cursor-pointer"
                          >
                            <option value="Factura de Mercancía">Factura de Mercancía</option>
                            <option value="Factura en Consignación">Factura en Consignación</option>
                          </select>
                        </div>
                      </div>

                      {(() => {
                        const clientObj = users.find(u => u.id === o.user_id);
                        const isEmpresa = clientObj?.client_type === 'empresa' || !!clientObj?.company_name;
                        const clientDisplayName = clientObj 
                          ? (isEmpresa ? (clientObj.company_name || clientObj.full_name) : (clientObj.full_name || clientObj.username || 'Cliente'))
                          : 'Sin Cliente Asignado';

                        return (
                          <div className="flex flex-wrap items-center gap-2 mt-2">
                            <button
                              type="button"
                              onClick={() => setSelectedClientModal({ order: o, client: clientObj || null })}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-orange-50 hover:bg-orange-100 text-orange-950 border border-orange-200/80 rounded-xl text-xs font-bold transition-all shadow-2xs group cursor-pointer"
                              title="Ver y copiar datos del cliente"
                            >
                              <UserIcon className="w-3.5 h-3.5 text-orange-600 group-hover:scale-110 transition-transform shrink-0" />
                              <span>Cliente: <strong className="text-gray-900 font-extrabold">{clientDisplayName}</strong></span>
                              <ExternalLink className="w-3 h-3 text-orange-500 shrink-0 ml-0.5" />
                            </button>

                            {clientObj?.phone && (
                              <a
                                href={`https://wa.me/${clientObj.phone.replace(/\D/g, '')}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-xl text-xs font-semibold transition-all cursor-pointer"
                                title="Contactar por WhatsApp"
                              >
                                <Phone className="w-3 h-3 text-emerald-600" />
                                <span>{clientObj.phone}</span>
                              </a>
                            )}
                          </div>
                        );
                      })()}
                    </div>

                    <div className="flex items-center gap-1">
                      <button 
                        onClick={() => setEditingOrder(o)}
                        className="px-3 py-1.5 bg-orange-50 text-orange-600 hover:bg-orange-100 rounded-xl transition-colors font-bold text-xs flex items-center gap-1"
                        title="Editar Pedido"
                      >
                        <Edit className="w-3.5 h-3.5" />
                        <span>Editar</span>
                      </button>
                      <button 
                        onClick={() => setDeletingId(o.id)}
                        className="p-2 text-red-500 hover:bg-red-50 rounded-xl transition-colors"
                        title="Eliminar Pedido"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div className="bg-gray-50 rounded-2xl p-4 space-y-2 mb-4 border border-gray-100">
                    {calc.itemCalculations.map(({ item, isRef, subtotalRef, subtotalCup }, idx) => (
                      <div key={idx} className="flex justify-between items-center text-sm">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-orange-600 bg-orange-50 px-2 py-0.5 rounded-md text-xs">{item.quantity}x</span>
                          <span className="text-gray-800 font-medium">
                            {item.product_code && <span className="font-bold text-gray-900 mr-1.5">[{item.product_code}]</span>}
                            {item.name}
                          </span>
                        </div>
                        <span className="font-bold text-gray-900">
                          {isRef ? `${subtotalRef.toFixed(2)} REF` : formatPrice(subtotalCup)}
                        </span>
                      </div>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-gray-100">
                    <div>
                      <span className="text-xs text-gray-400 font-bold uppercase tracking-wider block">Total del Pedido</span>
                      <p className="text-xl font-black text-gray-900">
                        {formatPrice(calc.totalAPagarCUP)}
                      </p>
                      {calc.totalRefSum > 0 && (
                        <span className="text-xs text-gray-400 font-bold">
                          (${calc.totalRefSum.toFixed(2)} REF + {formatPrice(calc.totalCupSum)})
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {o.status !== 'pending' && (
                        <>
                          <ExportDropdown order={o} products={products} catalog={catalog} />
                          <GenerateInvoiceButton
                            order={o}
                            catalog={catalog}
                            onSelectInvoice={(ord, fc) => setInvoiceOrder({ order: ord, forceCurrency: fc })}
                          />
                        </>
                      )}
                      {o.status === 'pending' && (
                        <button 
                          onClick={() => handleUpdateStatus(o.id, 'processing')}
                          className="text-xs font-bold px-4 py-2 bg-blue-600 text-white rounded-xl hover:bg-blue-700 shadow-sm transition-all"
                        >
                          Tramitar Pedido
                        </button>
                      )}
                      {o.status === 'processing' && (
                        <button 
                          onClick={() => handleUpdateStatus(o.id, 'ready')}
                          className="text-xs font-bold px-4 py-2 bg-emerald-600 text-white rounded-xl hover:bg-emerald-700 shadow-sm transition-all"
                        >
                          Marcar como Listo
                        </button>
                      )}
                      {o.status === 'ready' && (
                        <button 
                          onClick={() => handleUpdateStatus(o.id, 'completed')}
                          className="text-xs font-bold px-4 py-2 bg-gray-800 text-white rounded-xl hover:bg-gray-900 shadow-sm transition-all"
                        >
                          Marcar como Entregado
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Delete Confirmation Modal */}
      {deletingId && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-[100] flex items-center justify-center p-4">
          <motion.div 
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-white p-6 rounded-3xl max-w-sm w-full shadow-2xl text-center"
          >
            <h3 className="font-bold text-lg mb-2">¿Eliminar pedido?</h3>
            <p className="text-sm text-gray-500 mb-6">Esta acción no se puede deshacer.</p>
            <div className="flex gap-3">
              <button 
                onClick={() => handleDeleteOrder(deletingId)}
                className="flex-1 bg-red-600 text-white py-2.5 rounded-xl font-bold hover:bg-red-700 transition-colors"
              >
                Eliminar
              </button>
              <button 
                onClick={() => setDeletingId(null)}
                className="flex-1 bg-gray-100 text-gray-700 py-2.5 rounded-xl font-bold hover:bg-gray-200 transition-colors"
              >
                Cancelar
              </button>
            </div>
          </motion.div>
        </div>
      )}

      {/* Edit Order Modal */}
      {editingOrder && (
        <EditOrderModal 
          order={editingOrder}
          catalog={catalog}
          products={products}
          onClose={() => setEditingOrder(null)}
          onSave={refreshOrders}
        />
      )}

      {/* New Order Modal */}
      {showNewOrderModal && (
        <NewOrderModal 
          catalog={catalog}
          products={products}
          existingClients={users}
          existingOrders={orders}
          onClose={() => setShowNewOrderModal(false)}
          onSave={refreshOrders}
        />
      )}

      {/* Invoice Modal */}
      {invoiceOrder?.order && catalog && (
        <InvoiceModal
          order={invoiceOrder.order}
          catalog={catalog}
          products={products}
          currentUser={authUser}
          forceCurrency={invoiceOrder.forceCurrency}
          onClose={() => setInvoiceOrder(null)}
        />
      )}

      {/* Client Detail / Edit / Change Modal */}
      {selectedClientModal && catalog && (
        <ClientDetailModal
          order={selectedClientModal.order}
          client={selectedClientModal.client}
          users={users}
          catalogId={catalog.id}
          workWithManagers={catalog.settings?.work_with_managers}
          onClose={() => setSelectedClientModal(null)}
          onClientUpdated={(updatedClient) => {
            setUsers(prev => prev.map(u => u.id === updatedClient.id ? updatedClient : u));
            setSelectedClientModal(prev => prev ? { ...prev, client: updatedClient } : null);
          }}
          onChangeClientForOrder={async (orderId, newClientId) => {
            await dbService.updateOrder(orderId, { user_id: newClientId });
            setOrders(prev => prev.map(o => o.id === orderId ? { ...o, user_id: newClientId } : o));
            const newClientObj = users.find(u => u.id === newClientId) || null;
            setSelectedClientModal(prev => prev ? { order: { ...prev.order, user_id: newClientId }, client: newClientObj } : null);
            refreshOrders();
          }}
        />
      )}
    </div>
  );
};

// --- SCROLL TO TOP HANDLER ---

const ScrollToTop = () => {
  const { pathname, search } = useLocation();

  useEffect(() => {
    // Al navegar entre rutas, resetear la posición del scroll siempre al inicio
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
    document.documentElement.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
    if (document.body) {
      document.body.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
    }
  }, [pathname, search]);

  return null;
};

// --- FAVICON HANDLER ---

const FaviconHandler = () => {
  const { currentCatalog } = useCatalogStore();
  const [globalSettings, setGlobalSettings] = useState<GlobalSettings | null>(null);

  useEffect(() => {
    dbService.getGlobalSettings().then(setGlobalSettings);
  }, []);

  useEffect(() => {
    const logo = currentCatalog?.settings?.logo || globalSettings?.logo;
    const rawLogoUrl = logo ? getImageUrl(logo, 'logos') : null;
    const faviconUrl = getCloudinaryIconUrl(rawLogoUrl, 64);
    const appleTouchUrl = getCloudinaryIconUrl(rawLogoUrl, 180);
    
    // Update favicon link
    let link: HTMLLinkElement | null = document.querySelector("link[rel~='icon']");
    if (!link) {
      link = document.createElement('link');
      link.rel = 'icon';
      document.getElementsByTagName('head')[0].appendChild(link);
    }
    link.href = faviconUrl;

    // Update apple-touch-icon link
    let appleLink: HTMLLinkElement | null = document.querySelector("link[rel='apple-touch-icon']");
    if (!appleLink) {
      appleLink = document.createElement('link');
      appleLink.rel = 'apple-touch-icon';
      document.getElementsByTagName('head')[0].appendChild(appleLink);
    }
    appleLink.href = appleTouchUrl;

    // Ensure manifest always points to the valid static /manifest.json (never a blob: URL which breaks WebAPK minting)
    let manifestLink: HTMLLinkElement | null = document.querySelector("link[rel='manifest']");
    if (!manifestLink) {
      manifestLink = document.createElement('link');
      manifestLink.rel = 'manifest';
      document.getElementsByTagName('head')[0].appendChild(manifestLink);
    }
    if (manifestLink.href.startsWith('blob:') || !manifestLink.getAttribute('href')) {
      if (manifestLink.href.startsWith('blob:')) {
        URL.revokeObjectURL(manifestLink.href);
      }
      manifestLink.href = '/manifest.json';
    }
  }, [currentCatalog, globalSettings]);

  return null;
};

// --- APP ---



function MaintenanceModeBanner({ onDisable }: { onDisable: () => void }) {
  return (
    <div className="bg-gradient-to-r from-amber-500 via-orange-500 to-amber-500 text-slate-950 px-4 py-2 font-black text-xs sm:text-sm flex items-center justify-between shadow-lg z-[999] sticky top-0 border-b border-amber-600">
      <div className="flex items-center gap-2.5">
        <span className="relative flex h-2.5 w-2.5">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-600 opacity-75"></span>
          <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-red-700"></span>
        </span>
        <span>MODO MANTENIMIENTO ACTIVO — Los visitantes externos ven la ventana de mantenimiento temporal.</span>
      </div>
      <button 
        onClick={onDisable}
        className="px-3 py-1 bg-slate-950 text-white rounded-lg hover:bg-black transition text-xs font-bold shrink-0 cursor-pointer ml-3 shadow-sm"
      >
        Desactivar
      </button>
    </div>
  );
}

function AppRoutes({ 
  globalSettings, 
  onRefreshSettings 
}: { 
  globalSettings: GlobalSettings | null; 
  onRefreshSettings: () => Promise<boolean> | void; 
}) {
  const { user } = useAuthStore();
  const location = useLocation();

  const isSuperAdmin = user?.role === 'superadmin';
  const isMaintenanceActive = Boolean(globalSettings?.maintenance_mode);
  const isAuthRoute = location.pathname === '/login' || location.pathname === '/superadmin';

  // If maintenance is active, visitors and non-superadmin users see the striking MaintenanceScreen
  if (isMaintenanceActive && !isSuperAdmin && !isAuthRoute) {
    return (
      <MaintenanceScreen 
        settings={globalSettings} 
        onCheckStatus={onRefreshSettings}
      />
    );
  }

  const handleDisableMaintenance = async () => {
    if (!globalSettings) return;
    try {
      const updated: GlobalSettings = { ...globalSettings, maintenance_mode: false };
      await dbService.updateGlobalSettings(updated);
      toast.success('Modo mantenimiento desactivado');
      if (onRefreshSettings) onRefreshSettings();
    } catch (err) {
      toast.error('Error al desactivar mantenimiento');
    }
  };

  return (
    <>
      {isMaintenanceActive && isSuperAdmin && (
        <MaintenanceModeBanner onDisable={handleDisableMaintenance} />
      )}
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/ayuda" element={<HelpPage />} />
        <Route path="/crear-catalogo" element={<CreateCatalogPage />} />
        <Route path="/login" element={<AuthPage type="login" />} />
        <Route path="/register" element={<AuthPage type="register" />} />
        <Route path="/superadmin" element={<SuperAdminDashboard />} />
        <Route path="/:slug" element={<CatalogView />} />
        <Route path="/:slug/admin" element={<CatalogAdmin />} />
        <Route path="/:slug/orders" element={<CatalogOrdersPage />} />
        <Route path="/:slug/orders/history" element={<CatalogOrderHistoryPage />} />
      </Routes>
    </>
  );
}

export default function App() {
  const { setAuth } = useAuthStore();
  const [globalSettings, setGlobalSettings] = useState<GlobalSettings | null>(null);

  const fetchGlobalSettings = useCallback(async (): Promise<boolean> => {
    try {
      const gs = await dbService.getGlobalSettings();
      setGlobalSettings(gs);
      return Boolean(gs?.maintenance_mode);
    } catch (e) {
      console.warn('Notice loading global settings in App:', e);
      return false;
    }
  }, []);

  useEffect(() => {
    fetchGlobalSettings();
    const interval = setInterval(fetchGlobalSettings, 20000);
    return () => clearInterval(interval);
  }, [fetchGlobalSettings]);

  useEffect(() => {
    const restoreActiveSession = async () => {
      try {
        const savedUserLocal = localStorage.getItem('app_active_user');
        const savedUserSession = sessionStorage.getItem('app_active_user');
        const savedUser = savedUserLocal || savedUserSession;

        if (savedUser) {
          const u = JSON.parse(savedUser);
          if (u && u.id) {
            // Restore immediately so app remains logged in on refresh
            setAuth(u, { user: u });

            // Background update to keep profile metadata up to date
            try {
              const freshProfile = await authService.getProfile(u.id);
              if (freshProfile) {
                setAuth(freshProfile, { user: freshProfile });
                if (savedUserLocal) {
                  localStorage.setItem('app_active_user', JSON.stringify(freshProfile));
                } else if (savedUserSession) {
                  sessionStorage.setItem('app_active_user', JSON.stringify(freshProfile));
                }
              }
            } catch (err) {
              console.warn('Notice refreshing profile on load:', err);
            }
          }
        }
      } catch (e) {
        console.warn('Notice restoring active user session:', e);
      }
    };

    restoreActiveSession();
  }, [setAuth]);

  return (
    <BrowserRouter>
      <ScrollToTop />
      <FaviconHandler />
      <AppRoutes 
        globalSettings={globalSettings} 
        onRefreshSettings={fetchGlobalSettings} 
      />
      <Toaster position="top-center" richColors />
    </BrowserRouter>
  );
}

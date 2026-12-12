import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import axios from '@/lib/axios';
import {
  Search,
  X,
  Package,
  Tags,
  ShoppingCart,
  Users,
  Archive,
  Flame,
  ArrowRight,
  CornerDownLeft,
  Boxes,
  BarChart3,
  Settings,
} from 'lucide-react';
import { OrovaSpinner } from '@/components/ui/OrovaLoader';

interface SearchResultItem {
  id: string | number;
  type: 'product' | 'sku' | 'order' | 'customer' | 'raw_material' | 'batch';
  title: string;
  subtitle: string;
  badge: string;
  href: string;
}

interface GlobalSearchPaletteProps {
  isOpen: boolean;
  onClose: () => void;
  initialQuery?: string;
}

type FilterGroup = 'all' | 'products' | 'skus' | 'orders' | 'customers' | 'raw_materials' | 'batches';

const QUICK_LINKS = [
  { label: 'Inventory & Product Stock', subtitle: 'View pouch stock & quick adjust', href: '/admin/inventory', icon: Boxes },
  { label: 'Orders & Invoices', subtitle: 'Verify payments, print slips & A4 invoices', href: '/admin/orders', icon: ShoppingCart },
  { label: 'Product Catalog', subtitle: 'Products, variants & SKUs', href: '/admin/products', icon: Package },
  { label: 'Dehydration Batches', subtitle: 'Batch runs, shrinkage & pouch packing', href: '/admin/inventory/batches', icon: Flame },
  { label: 'Raw Materials', subtitle: 'Farm procurement & supplier inward stock', href: '/admin/inventory/raw-materials', icon: Archive },
  { label: 'Customers & CRM', subtitle: 'Customer directory & B2B inquiries', href: '/admin/customers', icon: Users },
  { label: 'Business Reports', subtitle: 'Sales, Profit & Loss, GST & Stock statements', href: '/admin/reports', icon: BarChart3 },
  { label: 'Brand & Tax Settings', subtitle: 'Logo, GSTIN, FSSAI & Invoice config', href: '/admin/settings', icon: Settings },
];

export function GlobalSearchPalette({ isOpen, onClose, initialQuery = '' }: GlobalSearchPaletteProps) {
  const navigate = useNavigate();
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState(initialQuery);
  const [debouncedQuery, setDebouncedQuery] = useState(initialQuery);
  const [groupFilter, setGroupFilter] = useState<FilterGroup>('all');
  const [activeIndex, setActiveIndex] = useState(0);

  // Sync initialQuery whenever palette opens
  useEffect(() => {
    if (isOpen) {
      if (initialQuery) {
        setQuery(initialQuery);
        setDebouncedQuery(initialQuery);
      }
      setGroupFilter('all');
      setActiveIndex(0);
      setTimeout(() => {
        inputRef.current?.focus();
      }, 30);
    }
  }, [isOpen, initialQuery]);

  // Debounce live search query
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(query.trim());
      setActiveIndex(0);
    }, 180);
    return () => clearTimeout(timer);
  }, [query]);

  const { data, isFetching } = useQuery({
    queryKey: ['admin-global-search', debouncedQuery],
    queryFn: async () => {
      const res = await axios.get('/api/admin/search', {
        params: { q: debouncedQuery },
      });
      return res.data;
    },
    enabled: isOpen && debouncedQuery.length > 0,
    staleTime: 10000,
  });

  const results = data?.results || {
    products: [],
    skus: [],
    orders: [],
    customers: [],
    raw_materials: [],
    batches: [],
  };

  const groups: Array<{
    key: Exclude<FilterGroup, 'all'>;
    label: string;
    icon: any;
    items: SearchResultItem[];
  }> = useMemo(
    () => [
      { key: 'orders', label: 'Orders & Invoices', icon: ShoppingCart, items: results.orders || [] },
      { key: 'products', label: 'Products', icon: Package, items: results.products || [] },
      { key: 'skus', label: 'SKUs & Variants', icon: Tags, items: results.skus || [] },
      { key: 'customers', label: 'Customers (Name / Phone)', icon: Users, items: results.customers || [] },
      { key: 'raw_materials', label: 'Raw Materials', icon: Archive, items: results.raw_materials || [] },
      { key: 'batches', label: 'Dehydration Batches', icon: Flame, items: results.batches || [] },
    ],
    [results]
  );

  const visibleGroups = useMemo(() => {
    if (groupFilter === 'all') {
      return groups.filter((g) => g.items.length > 0);
    }
    return groups.filter((g) => g.key === groupFilter && g.items.length > 0);
  }, [groups, groupFilter]);

  const flatItems: SearchResultItem[] = useMemo(() => {
    return visibleGroups.flatMap((g) => g.items);
  }, [visibleGroups]);

  const goToHref = (href: string) => {
    onClose();
    setQuery('');
    navigate({ to: href as any });
  };

  // Keyboard navigation (Up, Down, Enter, Escape)
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }

      const listLen = debouncedQuery ? flatItems.length : QUICK_LINKS.length;
      if (listLen === 0) return;

      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((prev) => (prev + 1) % listLen);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((prev) => (prev - 1 + listLen) % listLen);
      } else if (e.key === 'Enter') {
        e.preventDefault();
        const target = debouncedQuery ? flatItems[activeIndex] : QUICK_LINKS[activeIndex];
        if (target?.href) {
          goToHref(target.href);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, debouncedQuery, flatItems, activeIndex]);

  if (!isOpen) return null;

  let runningFlatIdx = 0;

  return (
    <div className="fixed inset-0 z-[100] flex items-start justify-center pt-12 sm:pt-20 px-4">
      {/* Backdrop */}
      <div
        onClick={onClose}
        className="fixed inset-0 bg-black/45 backdrop-blur-xs transition-opacity"
      />

      {/* Palette Modal */}
      <div className="relative w-full max-w-2xl bg-white rounded-3xl border border-[#E2D9CC] shadow-2xl overflow-hidden flex flex-col max-h-[82vh] animate-in fade-in zoom-in-95 duration-150">
        {/* Search Input Header */}
        <div className="flex items-center gap-3 px-5 py-4 border-b border-gray-100 bg-white">
          <Search className="w-5 h-5 text-[#541B2B] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search Product, SKU, Invoice No, Order ID, Customer / Phone, Raw Material, Batch No..."
            className="flex-1 bg-transparent text-sm text-[#292929] placeholder-gray-400 focus:outline-none"
          />

          {isFetching && <OrovaSpinner size="sm" />}

          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setDebouncedQuery('');
                inputRef.current?.focus();
              }}
              className="p-1 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100"
              title="Clear search"
            >
              <X className="w-4 h-4" />
            </button>
          )}

          <button
            type="button"
            onClick={onClose}
            className="px-2 py-1 rounded-lg border border-gray-200 text-[10px] font-mono text-gray-500 hover:bg-gray-50"
          >
            ESC
          </button>
        </div>

        {/* Category Filter Chips when searching */}
        {debouncedQuery.length > 0 && (
          <div className="px-4 py-2.5 border-b border-gray-100 bg-[#F5EFE5]/45 flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setGroupFilter('all');
                setActiveIndex(0);
              }}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors ${
                groupFilter === 'all'
                  ? 'bg-[#541B2B] text-white'
                  : 'bg-white text-gray-600 border border-[#E2D9CC] hover:text-[#541B2B]'
              }`}
            >
              All ({data?.total ?? 0})
            </button>

            {groups.map((g) => (
              <button
                key={g.key}
                type="button"
                onClick={() => {
                  setGroupFilter(g.key);
                  setActiveIndex(0);
                }}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors ${
                  groupFilter === g.key
                    ? 'bg-[#541B2B] text-white'
                    : 'bg-white text-gray-600 border border-[#E2D9CC] hover:text-[#541B2B]'
                }`}
              >
                {g.label.split(' ')[0]} ({g.items.length})
              </button>
            ))}
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-3 space-y-4">
          {/* Quick Links when input is empty */}
          {debouncedQuery.length === 0 ? (
            <div className="space-y-2 p-1">
              <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400 px-2">
                Quick Navigation &amp; Search Tips
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {QUICK_LINKS.map((item, idx) => {
                  const Icon = item.icon;
                  const isActive = activeIndex === idx;
                  return (
                    <button
                      key={item.href}
                      type="button"
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={() => goToHref(item.href)}
                      className={`flex items-center gap-3 p-3 rounded-2xl text-left transition-all border ${
                        isActive
                          ? 'bg-[#F5EFE5] border-[#541B2B]/40'
                          : 'bg-white border-gray-100 hover:bg-gray-50'
                      }`}
                    >
                      <div className="w-9 h-9 rounded-xl bg-[#F5EFE5] text-[#541B2B] flex items-center justify-center shrink-0">
                        <Icon className="w-4 h-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold text-[#292929] truncate">{item.label}</p>
                        <p className="text-[11px] text-gray-500 truncate">{item.subtitle}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : isFetching && flatItems.length === 0 ? (
            <div className="py-12 flex flex-col items-center justify-center gap-3 text-gray-500">
              <OrovaSpinner size="md" />
              <span className="text-xs font-medium">Searching OROVA records for &ldquo;{debouncedQuery}&rdquo;...</span>
            </div>
          ) : visibleGroups.length === 0 ? (
            <div className="py-12 text-center space-y-2">
              <Search className="w-8 h-8 text-gray-300 mx-auto" />
              <p className="text-sm font-bold text-gray-800">No matches found for &ldquo;{debouncedQuery}&rdquo;</p>
              <p className="text-xs text-gray-500">
                Try searching by Product name, SKU (`ORO-PT-100G`), Order ID (`ORO-ORD-`), Invoice (`ORO-INV-`), Customer name/phone, Raw Material, or Batch code (`BATCH-`).
              </p>
            </div>
          ) : (
            visibleGroups.map((group) => {
              const Icon = group.icon;
              return (
                <div key={group.key} className="space-y-1">
                  <div className="flex items-center gap-1.5 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-[#541B2B]">
                    <Icon className="w-3.5 h-3.5" />
                    <span>{group.label}</span>
                  </div>

                  <div className="space-y-1">
                    {group.items.map((item) => {
                      const currentIdx = runningFlatIdx++;
                      const isActive = activeIndex === currentIdx;
                      return (
                        <button
                          key={`${item.type}-${item.id}`}
                          type="button"
                          onMouseEnter={() => setActiveIndex(currentIdx)}
                          onClick={() => goToHref(item.href)}
                          className={`w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-2xl text-left transition-all border ${
                            isActive
                              ? 'bg-[#F5EFE5] border-[#541B2B]/40 shadow-2xs'
                              : 'bg-white border-transparent hover:bg-gray-50'
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div
                              className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                                isActive ? 'bg-[#541B2B] text-white' : 'bg-stone-100 text-gray-600'
                              }`}
                            >
                              <Icon className="w-4 h-4" />
                            </div>
                            <div className="min-w-0">
                              <p className="text-xs font-bold text-[#292929] truncate font-mono">
                                {item.title}
                              </p>
                              <p className="text-[11px] text-gray-500 truncate">{item.subtitle}</p>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-white border border-[#E2D9CC] text-[#292929]">
                              {item.badge}
                            </span>
                            <ArrowRight
                              className={`w-3.5 h-3.5 transition-transform ${
                                isActive ? 'text-[#541B2B] translate-x-0.5' : 'text-gray-300'
                              }`}
                            />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer Hints */}
        <div className="px-5 py-2.5 border-t border-gray-100 bg-gray-50/70 flex flex-wrap items-center justify-between gap-2 text-[10px] text-gray-500">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1">
              <kbd className="px-1.5 py-0.5 rounded bg-white border border-gray-200 font-mono">↑↓</kbd> Navigate
            </span>
            <span className="inline-flex items-center gap-1">
              <kbd className="px-1.5 py-0.5 rounded bg-white border border-gray-200 font-mono inline-flex items-center gap-0.5">
                <CornerDownLeft className="w-2.5 h-2.5" /> Enter
              </kbd>{' '}
              Open
            </span>
          </div>
          <span className="font-mono text-[#541B2B] font-semibold">
            Products • SKUs • Invoices • Orders • Customers • Raw Materials • Batches
          </span>
        </div>
      </div>
    </div>
  );
}

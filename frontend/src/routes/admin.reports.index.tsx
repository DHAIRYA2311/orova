import { createFileRoute } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import axios from '@/lib/axios';
import { settingsApi } from '@/api/settings';
import { useState, useMemo, useRef } from 'react';
import {
  BarChart3,
  TrendingUp,
  Download,
  Flame,
  FileText,
  Package,
  RefreshCw,
  Search,
  Printer,
  FileSpreadsheet,
  ShoppingCart,
  Boxes,
  RotateCcw,
  Truck,
  Percent,
  Wallet,
  X,
  Eye,
  Calendar,
  Store
} from 'lucide-react';
import { toast } from 'sonner';
import {
  ReportPrintDocument,
  ReportSummaryCard,
} from '@/components/print/ReportPrintDocument';
import {
  printDocumentElement,
  exportTableToCsv,
  exportTableToExcel,
} from '@/lib/printDocument';

export const Route = createFileRoute('/admin/reports/')({
  component: AdminReportsPage,
});

type ReportTab =
  | 'sales'
  | 'channels'
  | 'orders'
  | 'inventory'
  | 'profit_loss'
  | 'products'
  | 'returns'
  | 'shipping'
  | 'gst_tax'
  | 'dehydration';

type PeriodOption =
  | 'all_time'
  | 'today'
  | 'this_week'
  | 'this_month'
  | 'last_30_days'
  | 'this_year'
  | 'custom';

interface ActiveReportDescriptor {
  code: string;
  title: string;
  subtitle: string;
  summaryCards: ReportSummaryCard[];
  headers: string[];
  rows: Array<Array<string | number>>;
  rightAlignCols: number[];
  footerTotalsRow?: Array<string | number>;
}

function AdminReportsPage() {
  const [activeTab, setActiveTab] = useState<ReportTab>('sales');
  const [period, setPeriod] = useState<PeriodOption>('all_time');
  const [customStart, setCustomStart] = useState(
    new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]
  );
  const [customEnd, setCustomEnd] = useState(new Date().toISOString().split('T')[0]);
  const [searchTerm, setSearchTerm] = useState('');
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const printRef = useRef<HTMLDivElement>(null);

  const dateParams = useMemo(() => {
    const sp = new URLSearchParams({ period });
    if (period === 'custom') {
      sp.set('start_date', customStart);
      sp.set('end_date', customEnd);
    }
    return sp.toString();
  }, [period, customStart, customEnd]);

  // Brand settings for A4 PDF headers
  const { data: brandSettings } = useQuery({
    queryKey: ['admin-settings'],
    queryFn: settingsApi.getAdminSettings,
  });
  const brand = brandSettings?.settings || {};

  // Query 1: Executive Financial Summary
  const {
    data: summaryResponse,
    isLoading: isLoadingSummary,
    refetch: refetchSummary,
  } = useQuery({
    queryKey: ['admin-reports-summary', dateParams],
    queryFn: async () => {
      const res = await axios.get(`/api/admin/reports/summary?${dateParams}`);
      return res.data;
    },
  });

  // Query 2: Unified Suite (Sales, Orders, Product Performance, Returns, Shipping, Expenses)
  const {
    data: suiteResponse,
    isLoading: isLoadingSuite,
    refetch: refetchSuite,
  } = useQuery({
    queryKey: ['admin-reports-suite', dateParams],
    queryFn: async () => {
      const res = await axios.get(`/api/admin/reports/suite?${dateParams}`);
      return res.data;
    },
  });

  // Query 3: Inventory & Profit Margins Matrix
  const {
    data: marginsResponse,
    isLoading: isLoadingMargins,
    refetch: refetchMargins,
  } = useQuery({
    queryKey: ['admin-reports-margins', dateParams],
    queryFn: async () => {
      const res = await axios.get(`/api/admin/reports/profit-margins?${dateParams}`);
      return res.data;
    },
  });

  // Query 4: GST Tax Report
  const {
    data: taxResponse,
    isLoading: isLoadingTax,
    refetch: refetchTax,
  } = useQuery({
    queryKey: ['admin-reports-tax', dateParams],
    queryFn: async () => {
      const res = await axios.get(`/api/admin/reports/tax?${dateParams}`);
      return res.data;
    },
  });

  // Query 5: Dehydration Yield Report
  const {
    data: dehydrationResponse,
    isLoading: isLoadingDehydration,
    refetch: refetchDehydration,
  } = useQuery({
    queryKey: ['admin-reports-dehydration', dateParams],
    queryFn: async () => {
      const res = await axios.get(`/api/admin/reports/dehydration-yield?${dateParams}`);
      return res.data;
    },
  });

  const handleRefreshAll = () => {
    refetchSummary();
    refetchSuite();
    refetchMargins();
    refetchTax();
    refetchDehydration();
    toast.success('Reports refreshed with latest live data');
  };

  const financials = summaryResponse?.financials || {
    gross_sales: 0,
    total_discounts: 0,
    total_shipping: 0,
    total_tax: 0,
    net_revenue: 0,
    estimated_cogs: 0,
    marketplace_fees: 0,
    gross_profit: 0,
    margin_percentage: 0,
    average_order_value: 0,
    total_orders: 0,
    valid_orders: 0,
  };

  const inventorySummary = summaryResponse?.inventory || {
    raw_stock_kg: 0,
    raw_valuation: 0,
    shelf_cost_valuation: 0,
    shelf_retail_valuation: 0,
    potential_pouch_profit: 0,
    total_inventory_assets: 0,
  };

  const salesSummary = suiteResponse?.sales_report?.summary || {
    total_orders: 0,
    units_sold: 0,
    gross_sales: 0,
    total_discounts: 0,
    total_shipping: 0,
    total_tax: 0,
    net_revenue: 0,
    average_order_value: 0,
  };
  const salesDaily = suiteResponse?.sales_report?.daily || [];
  const orderRows = suiteResponse?.order_report?.rows || [];
  const returnSummary = suiteResponse?.return_report?.summary || {
    cancelled_count: 0,
    refunded_count: 0,
    cancelled_value: 0,
    cancellation_rate_pct: 0,
  };
  const returnRows = suiteResponse?.return_report?.rows || [];
  const shippingSummary = suiteResponse?.shipping_report?.summary || {
    pending_dispatch_count: 0,
    dispatched_count: 0,
    delivered_count: 0,
    total_shipping_charged: 0,
  };
  const shippingRows = suiteResponse?.shipping_report?.rows || [];
  const productRows = suiteResponse?.product_report?.rows || [];
  const channelRows = suiteResponse?.channel_report?.rows || [];
  const expenses = suiteResponse?.expenses || {
    raw_material_purchases: 0,
    dehydration_overheads: 0,
    marketplace_fees: 0,
  };

  const inventoryRows = marginsResponse?.data || [];
  const taxSummary = taxResponse?.summary || {
    invoice_count: 0,
    total_taxable_value: 0,
    total_cgst: 0,
    total_sgst: 0,
    total_igst: 0,
    total_gst_liability: 0,
  };
  const taxInvoices = taxResponse?.invoices || [];
  const dehydrationFleet = dehydrationResponse?.fleet_summary || {
    total_batches: 0,
    fleet_raw_kg: 0,
    fleet_dried_kg: 0,
    fleet_yield_pct: 0,
    fleet_shrinkage_pct: 0,
    fleet_raw_expense: 0,
    fleet_total_production_cost: 0,
  };
  const commoditiesList = dehydrationResponse?.commodities || [];

  const q = searchTerm.trim().toLowerCase();

  // Build unified report descriptor for the current tab (drives both UI table, PDF Preview, CSV, & Excel!)
  const activeDescriptor: ActiveReportDescriptor = useMemo(() => {
    const inr = (n: number) => `₹${Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

    switch (activeTab) {
      case 'sales': {
        const rows = salesDaily
          .filter((d: any) => !q || String(d.date).toLowerCase().includes(q))
          .map((d: any) => [
            d.date,
            d.orders_count,
            d.units_sold,
            inr(d.gross_sales),
            inr(d.discounts),
            inr(d.tax_amount),
            inr(d.net_revenue),
          ]);
        return {
          code: 'SAL',
          title: 'Sales Performance Report',
          subtitle: 'Total orders, daily sales volume, units sold, discounts & net realized revenue',
          summaryCards: [
            { label: 'Total Orders', value: String(salesSummary.total_orders), sublabel: 'Confirmed & valid orders' },
            { label: 'Units Sold', value: `${salesSummary.units_sold} pcs`, sublabel: 'Retail pouches dispatched' },
            { label: 'Net Revenue', value: inr(salesSummary.net_revenue), sublabel: `AOV: ${inr(salesSummary.average_order_value)}` },
            { label: 'GST & Discounts', value: inr(salesSummary.total_tax), sublabel: `Discounts: ${inr(salesSummary.total_discounts)}` },
          ],
          headers: ['Date', 'Orders', 'Units Sold', 'Gross Sales', 'Discounts', 'GST Tax', 'Net Revenue'],
          rows,
          rightAlignCols: [1, 2, 3, 4, 5, 6],
          footerTotalsRow: [
            'Total',
            salesSummary.total_orders,
            salesSummary.units_sold,
            inr(salesSummary.gross_sales),
            inr(salesSummary.total_discounts),
            inr(salesSummary.total_tax),
            inr(salesSummary.net_revenue),
          ],
        };
      }

      case 'channels': {
        const filtered = channelRows.filter(
          (c: any) =>
            !q ||
            String(c.channel_label || '').toLowerCase().includes(q) ||
            String(c.source || '').toLowerCase().includes(q)
        );
        const totOrders = filtered.reduce((s: number, c: any) => s + Number(c.orders_count || 0), 0);
        const totUnits = filtered.reduce((s: number, c: any) => s + Number(c.units_sold || 0), 0);
        const totGross = filtered.reduce((s: number, c: any) => s + Number(c.gross_revenue || 0), 0);
        const totFees = filtered.reduce((s: number, c: any) => s + Number(c.marketplace_fees || 0), 0);
        const totNet = filtered.reduce((s: number, c: any) => s + Number(c.net_payout || 0), 0);
        return {
          code: 'CHN',
          title: 'Sales by Channel Report',
          subtitle: 'Website Storefront vs Flipkart Marketplace vs B2B / Manual revenue, fees & net payouts',
          summaryCards: [
            { label: 'Active Channels', value: String(filtered.length), sublabel: `${totOrders} total orders` },
            { label: 'Gross Channel Sales', value: inr(totGross), sublabel: `${totUnits} pouch units sold` },
            { label: 'Marketplace Fees', value: inr(totFees), sublabel: 'Flipkart commissions & fees' },
            { label: 'Net Channel Payout', value: inr(totNet), sublabel: 'Gross sales minus fees' },
          ],
          headers: ['Channel', 'Orders', 'Units Sold', 'Gross Sales', 'Marketplace Fees', 'Net Payout', 'Share %'],
          rows: filtered.map((c: any) => [
            c.channel_label,
            c.orders_count,
            c.units_sold,
            inr(c.gross_revenue),
            inr(c.marketplace_fees),
            inr(c.net_payout),
            `${c.share_pct}%`,
          ]),
          rightAlignCols: [1, 2, 3, 4, 5, 6],
          footerTotalsRow: ['Total', totOrders, totUnits, inr(totGross), inr(totFees), inr(totNet), '100%'],
        };
      }

      case 'orders': {
        const filtered = orderRows.filter(
          (o: any) =>
            !q ||
            o.order_number.toLowerCase().includes(q) ||
            o.customer_name.toLowerCase().includes(q) ||
            o.status.toLowerCase().includes(q) ||
            o.destination.toLowerCase().includes(q)
        );
        const totalAmt = filtered.reduce((s: number, o: any) => s + Number(o.total_amount || 0), 0);
        const totalUnits = filtered.reduce((s: number, o: any) => s + Number(o.units_count || 0), 0);
        return {
          code: 'ORD',
          title: 'Order Register Report',
          subtitle: 'Order-wise fulfillment status, customer destination, payment mode & invoice value',
          summaryCards: [
            { label: 'Total Orders Listed', value: String(filtered.length), sublabel: 'In selected date window' },
            { label: 'Total Units', value: `${totalUnits} pcs`, sublabel: 'Across listed orders' },
            { label: 'Delivered', value: String(filtered.filter((o: any) => o.status === 'delivered').length), sublabel: 'Completed deliveries' },
            { label: 'Order Value', value: inr(totalAmt), sublabel: 'Combined gross total' },
          ],
          headers: ['Order #', 'Date', 'Customer', 'Destination', 'Units', 'Payment', 'Status', 'Total (₹)'],
          rows: filtered.map((o: any) => [
            o.order_number,
            o.date,
            o.customer_name,
            o.destination || '—',
            o.units_count,
            `${o.payment_method} (${o.payment_status})`,
            o.status.replace('_', ' ').toUpperCase(),
            inr(o.total_amount),
          ]),
          rightAlignCols: [4, 7],
          footerTotalsRow: ['Total', '', `${filtered.length} Orders`, '', totalUnits, '', '', inr(totalAmt)],
        };
      }

      case 'inventory': {
        const filtered = inventoryRows.filter(
          (m: any) =>
            !q ||
            m.product_name.toLowerCase().includes(q) ||
            m.variant_name.toLowerCase().includes(q) ||
            (m.sku || '').toLowerCase().includes(q)
        );
        const availUnits = filtered.reduce((s: number, m: any) => s + Number(m.stock_quantity || 0), 0);
        const soldUnits = filtered.reduce((s: number, m: any) => s + Number(m.units_sold || 0), 0);
        const lowCount = filtered.filter((m: any) => Number(m.stock_quantity) <= 10).length;
        const shelfVal = filtered.reduce((s: number, m: any) => s + Number(m.stock_retail_value || 0), 0);
        return {
          code: 'INV',
          title: 'Inventory Valuation & Stock Report',
          subtitle: 'Available shelf stock, units sold in period, low-stock alerts & retail valuation per SKU',
          summaryCards: [
            { label: 'Available Stock', value: `${availUnits} pcs`, sublabel: `${filtered.length} active SKUs` },
            { label: 'Sold Stock (Period)', value: `${soldUnits} pcs`, sublabel: 'Units ordered in range' },
            { label: 'Low Stock SKUs (<=10)', value: String(lowCount), sublabel: 'Requires batch packaging' },
            { label: 'Shelf Retail Value', value: inr(shelfVal), sublabel: `Raw Stock: ${inventorySummary.raw_stock_kg} kg` },
          ],
          headers: ['SKU', 'Product & Pack', 'Selling Price', 'Available', 'Sold', 'Stock Status', 'Cost Value', 'Retail Value'],
          rows: filtered.map((m: any) => {
            const qty = Number(m.stock_quantity || 0);
            const st = qty === 0 ? 'OUT OF STOCK' : qty <= 10 ? 'LOW STOCK' : 'IN STOCK';
            return [
              m.sku || '—',
              `${m.product_name} (${m.variant_name})`,
              inr(m.selling_price),
              qty,
              m.units_sold,
              st,
              inr(m.stock_cost_value),
              inr(m.stock_retail_value),
            ];
          }),
          rightAlignCols: [2, 3, 4, 6, 7],
          footerTotalsRow: [
            'Total',
            `${filtered.length} SKUs`,
            '',
            availUnits,
            soldUnits,
            `${lowCount} Low/Out`,
            inr(filtered.reduce((s: number, m: any) => s + Number(m.stock_cost_value || 0), 0)),
            inr(shelfVal),
          ],
        };
      }

      case 'profit_loss': {
        const grossRev = Number(financials.gross_sales || 0);
        const discounts = Number(financials.total_discounts || 0);
        const cogs = Number(financials.estimated_cogs || 0);
        const mktFees = Number(financials.marketplace_fees ?? expenses.marketplace_fees ?? 0);
        const netProfit = Math.max(0, grossRev - discounts - cogs - mktFees);
        const pnlRows: Array<Array<string | number>> = [
          ['Gross Product Sales', 'Revenue', 'Total invoiced sales value before discounts', inr(grossRev)],
          ['Shipping Collected', 'Revenue', 'Delivery charges billed to customers', inr(financials.total_shipping)],
          ['Coupon & Promo Discounts', 'Deduction', 'Promotional discounts granted at checkout', `-${inr(discounts)}`],
          ['Marketplace Commissions & Fees', 'Deduction', 'Flipkart / marketplace commissions & shipping fees deducted from payout', `-${inr(mktFees)}`],
          ['GST Output Liability', 'Tax', '5% GST included across retail orders (HSN 07129090)', inr(financials.total_tax)],
          ['Product COGS (Pouch Unit Cost)', 'Expense', 'Allocated dried yield + packaging unit cost for sold units', `-${inr(cogs)}`],
          ['Raw Produce Purchases (Period)', 'Cash Outflow', 'Mandi / farm procurement inward logged in period', inr(expenses.raw_material_purchases)],
          ['Dehydration Machine Overheads', 'Operational Cost', 'Electricity, labor & batch overhead allocations', inr(expenses.dehydration_overheads)],
          ['Realized Gross Profit', 'Net Operating', `${financials.margin_percentage}% gross margin on net product sales`, inr(netProfit)],
        ];
        return {
          code: 'PNL',
          title: 'Profit & Loss Statement',
          subtitle: 'Period revenue, COGS, procurement expenditure & realized gross profit margin',
          summaryCards: [
            { label: 'Net Revenue', value: inr(financials.net_revenue), sublabel: `${financials.valid_orders} valid orders` },
            { label: 'Estimated COGS', value: inr(cogs), sublabel: `Discounts: ${inr(discounts)}` },
            { label: 'Gross Profit', value: inr(netProfit), sublabel: `Gross Margin: ${financials.margin_percentage}%` },
            { label: 'Inventory Capital', value: inr(inventorySummary.total_inventory_assets), sublabel: 'Raw + Finished @ Cost' },
          ],
          headers: ['Line Item', 'Category', 'Accounting Description', 'Amount (₹)'],
          rows: pnlRows,
          rightAlignCols: [3],
          footerTotalsRow: ['Net Realized Gross Profit', `${financials.margin_percentage}% Margin`, '', inr(netProfit)],
        };
      }

      case 'products': {
        const filtered = productRows.filter(
          (p: any) =>
            !q ||
            p.product_name.toLowerCase().includes(q) ||
            (p.product_code || '').toLowerCase().includes(q) ||
            (p.category_name || '').toLowerCase().includes(q)
        );
        const totUnits = filtered.reduce((s: number, p: any) => s + Number(p.units_sold || 0), 0);
        const totRev = filtered.reduce((s: number, p: any) => s + Number(p.revenue || 0), 0);
        const totProfit = filtered.reduce((s: number, p: any) => s + Number(p.gross_profit || 0), 0);
        return {
          code: 'PRD',
          title: 'Product Performance Report',
          subtitle: 'Product-level sales velocity, revenue contribution, gross margin & shelf availability',
          summaryCards: [
            { label: 'Active Products', value: String(filtered.length), sublabel: 'Catalog products analyzed' },
            { label: 'Total Pouches Sold', value: `${totUnits} pcs`, sublabel: 'Across all pack sizes' },
            { label: 'Product Revenue', value: inr(totRev), sublabel: 'Gross item revenue' },
            { label: 'Product Profit', value: inr(totProfit), sublabel: 'After unit COGS' },
          ],
          headers: ['Product', 'Code', 'Category', 'Units Sold', 'Revenue', 'COGS', 'Gross Profit', 'Margin %', 'Shelf Stock'],
          rows: filtered.map((p: any) => [
            p.product_name,
            p.product_code,
            p.category_name,
            p.units_sold,
            inr(p.revenue),
            inr(p.estimated_cogs),
            inr(p.gross_profit),
            `${p.margin_pct}%`,
            `${p.available_stock} pcs`,
          ]),
          rightAlignCols: [3, 4, 5, 6, 7, 8],
          footerTotalsRow: ['Total', '', '', totUnits, inr(totRev), '', inr(totProfit), '', ''],
        };
      }

      case 'returns': {
        const filtered = returnRows.filter(
          (r: any) =>
            !q ||
            r.order_number.toLowerCase().includes(q) ||
            r.customer_name.toLowerCase().includes(q) ||
            r.reason.toLowerCase().includes(q)
        );
        return {
          code: 'RET',
          title: 'Returns, Cancellations & Refunds Report',
          subtitle: 'Cancelled, returned and refunded orders with reversal reasons & payment status',
          summaryCards: [
            { label: 'Cancelled / Returned', value: String(returnSummary.cancelled_count), sublabel: 'Total reversed orders' },
            { label: 'Refunded Orders', value: String(returnSummary.refunded_count), sublabel: 'Marked refunded' },
            { label: 'Reversed Value', value: inr(returnSummary.cancelled_value), sublabel: 'Gross cancelled amount' },
            { label: 'Cancellation Rate', value: `${returnSummary.cancellation_rate_pct}%`, sublabel: 'Share of period orders' },
          ],
          headers: ['Order #', 'Order Date', 'Cancelled Date', 'Customer', 'Payment', 'Status', 'Reason', 'Amount (₹)'],
          rows: filtered.map((r: any) => [
            r.order_number,
            r.order_date,
            r.cancelled_date,
            r.customer_name,
            `${r.payment_method} (${r.payment_status})`,
            r.status.toUpperCase(),
            r.reason,
            inr(r.total_amount),
          ]),
          rightAlignCols: [7],
          footerTotalsRow: ['Total', '', '', `${filtered.length} Orders`, '', '', '', inr(returnSummary.cancelled_value)],
        };
      }

      case 'shipping': {
        const filtered = shippingRows.filter(
          (s: any) =>
            !q ||
            s.order_number.toLowerCase().includes(q) ||
            s.customer_name.toLowerCase().includes(q) ||
            s.tracking_number.toLowerCase().includes(q) ||
            s.courier_partner.toLowerCase().includes(q) ||
            s.shipment_stage.toLowerCase().includes(q)
        );
        return {
          code: 'SHP',
          title: 'Shipping & Dispatch Report',
          subtitle: 'Dispatched, delivered & pending shipments with courier partners & AWB tracking',
          summaryCards: [
            { label: 'Pending Dispatch', value: String(shippingSummary.pending_dispatch_count), sublabel: 'Verification / Confirmed / Packed' },
            { label: 'In Transit (Dispatched)', value: String(shippingSummary.dispatched_count), sublabel: 'Shipped with courier' },
            { label: 'Delivered', value: String(shippingSummary.delivered_count), sublabel: 'Completed handovers' },
            { label: 'Shipping Collected', value: inr(shippingSummary.total_shipping_charged), sublabel: 'Across active shipments' },
          ],
          headers: ['Order #', 'Order Date', 'Customer & Destination', 'Courier', 'AWB / Tracking', 'Stage', 'Dispatched', 'Shipping Fee'],
          rows: filtered.map((s: any) => [
            s.order_number,
            s.order_date,
            `${s.customer_name} (${s.destination})`,
            s.courier_partner,
            s.tracking_number,
            s.shipment_stage,
            s.shipped_at,
            inr(s.shipping_charge),
          ]),
          rightAlignCols: [7],
          footerTotalsRow: ['Total', '', `${filtered.length} Shipments`, '', '', '', '', inr(shippingSummary.total_shipping_charged)],
        };
      }

      case 'gst_tax': {
        const filtered = taxInvoices.filter(
          (t: any) =>
            !q ||
            t.order_number.toLowerCase().includes(q) ||
            t.customer_name.toLowerCase().includes(q) ||
            t.state.toLowerCase().includes(q)
        );
        return {
          code: 'GST',
          title: 'GST Tax Liability Report (HSN 07129090)',
          subtitle: 'Taxable sales & 5% GST split (Intra-state CGST 2.5% + SGST 2.5% / Inter-state IGST 5%)',
          summaryCards: [
            { label: 'Taxable Sales', value: inr(taxSummary.total_taxable_value), sublabel: `${taxSummary.invoice_count} taxable invoices` },
            { label: 'CGST (2.5%)', value: inr(taxSummary.total_cgst), sublabel: 'Intra-state Central GST' },
            { label: 'SGST (2.5%)', value: inr(taxSummary.total_sgst), sublabel: 'Intra-state State GST' },
            { label: 'IGST (5.0%)', value: inr(taxSummary.total_igst), sublabel: `Total Tax: ${inr(taxSummary.total_gst_liability)}` },
          ],
          headers: ['Invoice / Order', 'Date', 'Customer (State)', 'HSN', 'Taxable Value', 'CGST', 'SGST', 'IGST', 'Invoice Total'],
          rows: filtered.map((t: any) => [
            t.order_number,
            t.date,
            `${t.customer_name} (${t.state})`,
            t.hsn_code,
            inr(t.taxable_base),
            t.cgst > 0 ? inr(t.cgst) : '—',
            t.sgst > 0 ? inr(t.sgst) : '—',
            t.igst > 0 ? inr(t.igst) : '—',
            inr(t.invoice_total),
          ]),
          rightAlignCols: [4, 5, 6, 7, 8],
          footerTotalsRow: [
            'Total',
            '',
            `${filtered.length} Invoices`,
            '07129090',
            inr(taxSummary.total_taxable_value),
            inr(taxSummary.total_cgst),
            inr(taxSummary.total_sgst),
            inr(taxSummary.total_igst),
            inr(taxSummary.total_gst_liability),
          ],
        };
      }

      case 'dehydration':
      default: {
        const filtered = commoditiesList.filter(
          (c: any) => !q || c.commodity_name.toLowerCase().includes(q)
        );
        return {
          code: 'DRY',
          title: 'Dehydration Yield & Shrinkage Report',
          subtitle: 'Raw farm produce input vs. dried output kg, moisture shrinkage % & dried cost/kg',
          summaryCards: [
            { label: 'Batches Run', value: String(dehydrationFleet.total_batches), sublabel: 'Completed runs' },
            { label: 'Raw Input', value: `${dehydrationFleet.fleet_raw_kg} kg`, sublabel: 'Fresh commodities' },
            { label: 'Dried Yield', value: `${dehydrationFleet.fleet_dried_kg} kg`, sublabel: `Yield: ${dehydrationFleet.fleet_yield_pct}%` },
            { label: 'Avg Shrinkage', value: `${dehydrationFleet.fleet_shrinkage_pct}%`, sublabel: `Cost: ${inr(dehydrationFleet.fleet_total_production_cost)}` },
          ],
          headers: ['Commodity', 'Batches', 'Raw In (kg)', 'Dried Out (kg)', 'Yield %', 'Shrinkage %', 'Ratio', 'Dried Cost/kg'],
          rows: filtered.map((c: any) => [
            c.commodity_name,
            c.batches_count,
            `${c.total_raw_kg} kg`,
            `${c.total_dried_kg} kg`,
            `${c.yield_percentage}%`,
            `${c.shrinkage_percentage}%`,
            c.concentration_ratio,
            inr(c.avg_dried_cost_per_kg),
          ]),
          rightAlignCols: [1, 2, 3, 4, 5, 6, 7],
          footerTotalsRow: [
            'Fleet Totals',
            dehydrationFleet.total_batches,
            `${dehydrationFleet.fleet_raw_kg} kg`,
            `${dehydrationFleet.fleet_dried_kg} kg`,
            `${dehydrationFleet.fleet_yield_pct}%`,
            `${dehydrationFleet.fleet_shrinkage_pct}%`,
            '',
            inr(dehydrationFleet.fleet_total_production_cost),
          ],
        };
      }
    }
  }, [
    activeTab,
    q,
    salesDaily,
    salesSummary,
    orderRows,
    inventoryRows,
    inventorySummary,
    financials,
    expenses,
    productRows,
    returnRows,
    returnSummary,
    shippingRows,
    shippingSummary,
    taxInvoices,
    taxSummary,
    commoditiesList,
    dehydrationFleet,
    channelRows,
  ]);

  const periodLabels: Record<PeriodOption, string> = {
    all_time: 'All Time',
    today: 'Today',
    this_week: 'This Week',
    this_month: 'This Month',
    last_30_days: 'Last 30 Days',
    this_quarter: 'This Quarter',
    this_year: 'This Year',
    custom: `${customStart} to ${customEnd}`,
  };

  const autoReportNumber = `ORO-RPT-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${activeDescriptor.code}`;

  const handleExportCsv = () => {
    exportTableToCsv(
      `${autoReportNumber.toLowerCase()}`,
      activeDescriptor.headers,
      activeDescriptor.rows
    );
    toast.success(`${activeDescriptor.title} exported to CSV`);
  };

  const handleExportExcel = () => {
    exportTableToExcel(
      `${autoReportNumber.toLowerCase()}`,
      activeDescriptor.title,
      activeDescriptor.headers,
      activeDescriptor.rows,
      [
        `Report ID: ${autoReportNumber}`,
        `Period: ${periodLabels[period]} (${suiteResponse?.start_date || summaryResponse?.start_date || ''} to ${suiteResponse?.end_date || summaryResponse?.end_date || ''})`,
      ]
    );
    toast.success(`${activeDescriptor.title} downloaded for Excel (.xls)`);
  };

  const isLoadingCurrent =
    isLoadingSummary || isLoadingSuite || isLoadingMargins || isLoadingTax || isLoadingDehydration;

  const tabs: Array<{ id: ReportTab; label: string; icon: any }> = [
    { id: 'sales', label: 'Sales Report', icon: TrendingUp },
    { id: 'channels', label: 'Sales by Channel', icon: Store },
    { id: 'orders', label: 'Order Report', icon: ShoppingCart },
    { id: 'inventory', label: 'Inventory Report', icon: Boxes },
    { id: 'profit_loss', label: 'Profit & Loss', icon: Wallet },
    { id: 'products', label: 'Product Report', icon: Package },
    { id: 'returns', label: 'Return Report', icon: RotateCcw },
    { id: 'shipping', label: 'Shipping Report', icon: Truck },
    { id: 'gst_tax', label: 'GST Report', icon: Percent },
    { id: 'dehydration', label: 'Dehydration Yield', icon: Flame },
  ];

  return (
    <div className="space-y-6 pb-20">
      {/* 1. Header & Global Export Actions */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold text-[#292929] tracking-tight font-display">
              Business Reports &amp; Statements
            </h1>
            <span className="bg-[#F5EFE5] text-[#541B2B] border border-[#541B2B]/20 text-[11px] px-2.5 py-0.5 rounded-full font-semibold flex items-center gap-1">
              <BarChart3 className="w-3 h-3" />
              Live Analytics
            </span>
          </div>
          <p className="text-xs text-gray-500 mt-1">
            Dynamic Sales, Order, Inventory, Profit &amp; Loss, Product, Return, Shipping &amp; GST reports with A4 PDF preview &amp; Excel/CSV export.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handleRefreshAll}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-xs font-semibold text-gray-700 shadow-2xs"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoadingCurrent ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>

          <button
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-xs font-semibold text-gray-700 shadow-2xs"
          >
            <Download className="w-3.5 h-3.5 text-gray-500" />
            <span>CSV</span>
          </button>

          <button
            onClick={handleExportExcel}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-xs font-semibold text-emerald-800 shadow-2xs"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>Excel</span>
          </button>

          <button
            onClick={() => setIsPreviewOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#541B2B] text-white hover:bg-[#3f1420] text-xs font-bold shadow-sm transition-colors"
          >
            <Eye className="w-3.5 h-3.5" />
            <span>Preview &amp; Download A4 PDF</span>
          </button>
        </div>
      </div>

      {/* 2. Date Filter Bar & Search */}
      <div className="bg-white rounded-2xl border border-gray-200/80 p-3.5 shadow-2xs flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { key: 'all_time', label: 'All Time' },
            { key: 'today', label: 'Today' },
            { key: 'this_week', label: 'This Week' },
            { key: 'this_month', label: 'This Month' },
            { key: 'last_30_days', label: 'Last 30D' },
            { key: 'this_year', label: 'This Year' },
            { key: 'custom', label: 'Custom Dates' },
          ].map((p) => (
            <button
              key={p.key}
              onClick={() => setPeriod(p.key as PeriodOption)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all ${
                period === p.key
                  ? 'bg-[#541B2B] text-white shadow-2xs'
                  : 'bg-gray-50 text-gray-600 hover:bg-gray-100 border border-gray-200/70'
              }`}
            >
              {p.label}
            </button>
          ))}

          {period === 'custom' && (
            <div className="flex items-center gap-2 pl-2 border-l border-gray-200 ml-1">
              <Calendar className="w-3.5 h-3.5 text-[#541B2B]" />
              <input
                type="date"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                className="px-2.5 py-1 rounded-lg border border-gray-200 text-xs font-mono"
              />
              <span className="text-xs text-gray-400">to</span>
              <input
                type="date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                className="px-2.5 py-1 rounded-lg border border-gray-200 text-xs font-mono"
              />
            </div>
          )}
        </div>

        <div className="relative">
          <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Filter report rows..."
            className="pl-8 pr-4 py-1.5 rounded-xl border border-gray-200 bg-white text-xs text-gray-900 placeholder-gray-400 focus:outline-none focus:border-[#541B2B] w-56 sm:w-64"
          />
        </div>
      </div>

      {/* 3. Report Type Selector Tabs */}
      <div className="flex flex-wrap gap-2">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition-all border ${
                isActive
                  ? 'bg-[#F5EFE5] text-[#541B2B] border-[#541B2B] shadow-2xs'
                  : 'bg-white text-gray-600 border-gray-200/80 hover:border-gray-300 hover:text-gray-900'
              }`}
            >
              <Icon className={`w-3.5 h-3.5 ${isActive ? 'text-[#541B2B]' : 'text-gray-400'}`} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* 4. Active Report Summary KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {activeDescriptor.summaryCards.map((card, i) => (
          <div
            key={i}
            className="bg-white rounded-2xl border border-gray-200/80 p-5 shadow-2xs hover:border-[#541B2B]/30 transition-colors"
          >
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#541B2B] block">
              {card.label}
            </span>
            <div className="text-2xl font-bold text-[#292929] font-mono mt-1.5">{card.value}</div>
            {card.sublabel && (
              <p className="text-[11px] text-gray-500 mt-1 font-medium">{card.sublabel}</p>
            )}
          </div>
        ))}
      </div>

      {/* 5. Active Report Data Table */}
      <div className="bg-white rounded-2xl border border-gray-200/80 shadow-2xs overflow-hidden">
        <div className="p-5 border-b border-gray-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <FileText className="w-4 h-4 text-[#541B2B]" />
              <h2 className="font-bold text-base text-[#292929]">{activeDescriptor.title}</h2>
              <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-[#F5EFE5] text-[#541B2B] font-bold">
                {autoReportNumber}
              </span>
            </div>
            <p className="text-xs text-gray-500 mt-0.5">{activeDescriptor.subtitle}</p>
          </div>

          <span className="text-xs font-mono text-gray-500">
            {activeDescriptor.rows.length} rows • {periodLabels[period]}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-[#541B2B] text-white text-[11px] uppercase tracking-wider">
                {activeDescriptor.headers.map((h, i) => (
                  <th
                    key={i}
                    className={`py-3 px-4 font-bold ${
                      activeDescriptor.rightAlignCols.includes(i) ? 'text-right' : 'text-left'
                    }`}
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {isLoadingCurrent ? (
                <tr>
                  <td colSpan={activeDescriptor.headers.length} className="py-12 text-center text-gray-400">
                    <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-[#541B2B]" />
                    Loading live report metrics...
                  </td>
                </tr>
              ) : activeDescriptor.rows.length === 0 ? (
                <tr>
                  <td colSpan={activeDescriptor.headers.length} className="py-12 text-center text-gray-400">
                    No records found for the selected filter and date range.
                  </td>
                </tr>
              ) : (
                activeDescriptor.rows.map((row, rIdx) => (
                  <tr key={rIdx} className={rIdx % 2 === 1 ? 'bg-[#F5EFE5]/35 hover:bg-[#F5EFE5]/60' : 'hover:bg-gray-50/70'}>
                    {row.map((cell, cIdx) => (
                      <td
                        key={cIdx}
                        className={`py-3 px-4 text-[#292929] ${
                          activeDescriptor.rightAlignCols.includes(cIdx) ? 'text-right font-mono' : 'text-left'
                        } ${cIdx === 0 ? 'font-semibold' : ''}`}
                      >
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))
              )}
            </tbody>
            {activeDescriptor.footerTotalsRow && activeDescriptor.rows.length > 0 && (
              <tfoot>
                <tr className="bg-[#F5EFE5] border-t-2 border-[#541B2B] font-bold text-[#541B2B]">
                  {activeDescriptor.footerTotalsRow.map((cell, cIdx) => (
                    <td
                      key={cIdx}
                      className={`py-3 px-4 ${
                        activeDescriptor.rightAlignCols.includes(cIdx) ? 'text-right font-mono' : 'text-left'
                      }`}
                    >
                      {cell}
                    </td>
                  ))}
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>

      {/* 6. A4 Portrait Report Preview & Print / PDF Modal */}
      {isPreviewOpen && (
        <div className="fixed inset-0 z-60 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 max-w-4xl w-full max-h-[92vh] flex flex-col gap-4 shadow-2xl">
            <div className="flex justify-between items-center border-b border-gray-100 pb-3">
              <div>
                <h3 className="font-bold text-sm text-[#541B2B]">
                  A4 Portrait Report Preview — {activeDescriptor.title}
                </h3>
                <p className="text-[11px] text-gray-500">
                  Document {autoReportNumber} • Print-ready A4 layout with OROVA branding &amp; verification QR
                </p>
              </div>
              <button
                onClick={() => setIsPreviewOpen(false)}
                className="p-1.5 rounded-lg text-gray-400 hover:text-black hover:bg-gray-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto bg-[#F5EFE5]/60 rounded-2xl p-4 sm:p-6">
              <div ref={printRef}>
                <ReportPrintDocument
                  reportNumber={autoReportNumber}
                  reportTitle={activeDescriptor.title}
                  reportSubtitle={activeDescriptor.subtitle}
                  periodLabel={periodLabels[period]}
                  startDate={suiteResponse?.start_date || summaryResponse?.start_date}
                  endDate={suiteResponse?.end_date || summaryResponse?.end_date}
                  brand={brand}
                  summaryCards={activeDescriptor.summaryCards}
                  headers={activeDescriptor.headers}
                  rows={activeDescriptor.rows}
                  rightAlignCols={activeDescriptor.rightAlignCols}
                  footerTotalsRow={activeDescriptor.footerTotalsRow}
                />
              </div>
            </div>

            <div className="flex flex-wrap justify-between items-center gap-2 pt-2 border-t border-gray-100">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-gray-200 text-xs font-semibold text-gray-700 hover:bg-gray-50"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export CSV</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportExcel}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-emerald-200 bg-emerald-50 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  <span>Export Excel</span>
                </button>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsPreviewOpen(false)}
                  className="px-4 py-2 rounded-xl border border-gray-200 text-xs font-semibold text-gray-600 hover:bg-gray-50"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={() =>
                    printDocumentElement(printRef.current, {
                      title: autoReportNumber,
                      format: 'a4',
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#541B2B] text-white text-xs font-bold hover:bg-[#3f1420]"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print / Download A4 PDF</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

import { Flame, ShieldCheck, Mail, Phone } from "lucide-react";
import { Link } from "@tanstack/react-router";

interface MaintenanceScreenProps {
  title?: string;
  message?: string;
  supportEmail?: string;
  supportPhone?: string;
  brandName?: string;
}

export function MaintenanceScreen({
  title = "Scheduled Dehydration Facility Maintenance",
  message = "Our online store is briefly offline for scheduled system upgrades and batch packaging synchronization. Please check back shortly!",
  supportEmail = "",
  supportPhone = "",
  brandName = "OROVA",
}: MaintenanceScreenProps) {
  return (
    <div className="min-h-screen bg-[#FAF8F4] flex flex-col items-center justify-center p-6 text-center select-none">
      <div className="max-w-lg w-full bg-white rounded-3xl p-8 md:p-12 border border-gray-200/80 shadow-xl space-y-6">
        {/* Animated Oven/Flame Icon */}
        <div className="w-16 h-16 rounded-2xl bg-orange-50 border border-orange-200/60 mx-auto flex items-center justify-center text-[#EA580C] shadow-inner">
          <Flame className="w-8 h-8 animate-pulse" />
        </div>

        {/* Brand Header */}
        <div className="space-y-2">
          <span className="px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-widest bg-stone-100 text-stone-600">
            {brandName} • Fresh Batch In Progress
          </span>
          <h1 className="text-2xl md:text-3xl font-black text-gray-900 tracking-tight">
            {title}
          </h1>
          <p className="text-sm text-gray-600 leading-relaxed max-w-md mx-auto">
            {message}
          </p>
        </div>

        {/* Quality Seal */}
        <div className="p-4 rounded-2xl bg-stone-50 border border-stone-200/60 flex items-center justify-center gap-2 text-xs font-semibold text-stone-700">
          <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>FSSAI Certified Dehydration Facility • Zero Preservatives</span>
        </div>

        {/* Support Outreach */}
        <div className="pt-4 border-t border-gray-100 flex flex-col sm:flex-row items-center justify-center gap-4 text-xs text-gray-500">
          {supportEmail && (
            <a href={`mailto:${supportEmail}`} className="flex items-center gap-1.5 hover:text-[#EA580C] transition-colors">
              <Mail className="w-3.5 h-3.5" />
              <span>{supportEmail}</span>
            </a>
          )}
          {supportPhone && (
            <a href={`tel:${supportPhone}`} className="flex items-center gap-1.5 hover:text-[#EA580C] transition-colors">
              <Phone className="w-3.5 h-3.5" />
              <span>{supportPhone}</span>
            </a>
          )}
        </div>

        {/* Admin Backdoor Link */}
        <div className="pt-2">
          <Link
            to="/login"
            className="text-[11px] text-gray-400 hover:text-gray-700 underline underline-offset-4 transition-colors"
          >
            Staff &amp; Admin Sign In →
          </Link>
        </div>
      </div>
    </div>
  );
}

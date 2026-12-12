import { useState } from "react";
import { X, Loader2, Mail, Phone, User, AlertCircle } from "lucide-react";
import axios from "@/lib/axios";
import { toast } from "sonner";
import { useMutation } from "@tanstack/react-query";

interface WaitlistModalProps {
  isOpen: boolean;
  onClose: () => void;
  pincode: string;
}

export function WaitlistModal({ isOpen, onClose, pincode }: WaitlistModalProps) {
  const [formData, setFormData] = useState({
    first_name: "",
    last_name: "",
    email: "",
    phone: "",
  });

  const submitMutation = useMutation({
    mutationFn: async (data: any) => {
      const payload = {
        first_name: data.first_name,
        last_name: data.last_name,
        email: data.email,
        subject: `Delivery Waitlist: ${pincode}`,
        message: `Customer requested to be notified when delivery becomes available.\n\nPIN CODE: ${pincode}\nPhone Number: ${data.phone}`,
        status: "new",
      };
      const res = await axios.post("/api/enquiries", payload);
      return res.data;
    },
    onSuccess: () => {
      toast.success("You've been added to our waitlist! We'll let you know once we deliver to your area.");
      onClose();
    },
    onError: () => {
      toast.error("Failed to join waitlist. Please try again later.");
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    submitMutation.mutate(formData);
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop */}
      <div 
        className="absolute inset-0 bg-black/60 backdrop-blur-sm transition-opacity" 
        onClick={onClose}
      />
      
      {/* Modal */}
      <div className="relative w-full max-w-md overflow-hidden rounded-2xl bg-cream shadow-2xl animate-in zoom-in-95 duration-200">
        <div className="flex items-center justify-between border-b border-border bg-white/50 p-4">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-5 w-5 text-forest" />
            <h2 className="text-lg font-display text-foreground">Join Delivery Waitlist</h2>
          </div>
          <button 
            onClick={onClose} 
            className="rounded-full p-2 text-muted-foreground hover:bg-background hover:text-foreground transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        
        <div className="p-6">
          <p className="text-sm text-muted-foreground mb-6">
            We currently don't deliver to <span className="font-semibold text-foreground">{pincode}</span>, but we're expanding! Leave your details and we'll notify you when we reach your area.
          </p>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">First Name *</label>
                <div className="relative">
                  <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3">
                    <User className="h-4 w-4 text-muted-foreground" />
                  </div>
                  <input
                    type="text"
                    name="first_name"
                    required
                    value={formData.first_name}
                    onChange={handleChange}
                    className="w-full rounded-lg border border-border bg-white py-2.5 pl-10 pr-3 text-sm focus:border-gold focus:outline-none focus:ring-1 focus:ring-gold"
                    placeholder="Jane"
                  />
                </div>
              </div>
              <div className="space-y-2">
                <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Last Name</label>
                <input
                  type="text"
                  name="last_name"
                  value={formData.last_name}
                  onChange={handleChange}
                  className="w-full rounded-lg border border-border bg-white py-2.5 px-3 text-sm focus:border-gold focus:outline-none focus:ring-1 focus:ring-gold"
                  placeholder="Doe"
                />
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Email Address *</label>
              <div className="relative">
                <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3">
                  <Mail className="h-4 w-4 text-muted-foreground" />
                </div>
                <input
                  type="email"
                  name="email"
                  required
                  value={formData.email}
                  onChange={handleChange}
                  className="w-full rounded-lg border border-border bg-white py-2.5 pl-10 pr-3 text-sm focus:border-gold focus:outline-none focus:ring-1 focus:ring-gold"
                  placeholder="jane@example.com"
                />
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Phone Number *</label>
              <div className="relative">
                <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3">
                  <Phone className="h-4 w-4 text-muted-foreground" />
                </div>
                <input
                  type="tel"
                  name="phone"
                  required
                  value={formData.phone}
                  onChange={handleChange}
                  className="w-full rounded-lg border border-border bg-white py-2.5 pl-10 pr-3 text-sm focus:border-gold focus:outline-none focus:ring-1 focus:ring-gold"
                  placeholder="+1 (555) 000-0000"
                />
              </div>
            </div>

            <div className="pt-4">
              <button
                type="submit"
                disabled={submitMutation.isPending}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-forest px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-forest-deep disabled:opacity-70 disabled:cursor-not-allowed"
              >
                {submitMutation.isPending ? (
                  <><Loader2 className="h-4 w-4 animate-spin" /> Submitting...</>
                ) : (
                  "Join Waitlist"
                )}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}

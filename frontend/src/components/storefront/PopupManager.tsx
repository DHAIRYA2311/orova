import { useState, useEffect, useCallback } from "react";
import { useLocation } from "@tanstack/react-router";
import axios from "@/lib/axios";
import { X } from "lucide-react";
import { createPortal } from "react-dom";

export function PopupManager() {
  const [popups, setPopups] = useState<any[]>([]);
  const [activePopup, setActivePopup] = useState<any | null>(null);
  const [isVisible, setIsVisible] = useState(false);
  const location = useLocation();

  useEffect(() => {
    // Storefront promo popups endpoint not enabled; skip failing network request on page load
    setPopups([]);
  }, []);

  const shouldShowPopup = useCallback((popup: any) => {
    // 1. Check Display Rules (Paths)
    const target = popup.display_rules?.target || 'all';
    const paths = popup.display_rules?.paths || '';
    
    if (target === 'home' && location.pathname !== '/') return false;
    
    if (target === 'custom') {
      const allowedPaths = paths.split(',').map((p: string) => p.trim());
      // Simple path matching
      const matches = allowedPaths.some((p: string) => {
        if (p.endsWith('/*')) {
          return location.pathname.startsWith(p.replace('/*', ''));
        }
        return location.pathname === p;
      });
      if (!matches) return false;
    }

    // 2. Check Frequency
    const frequency = popup.frequency || 'every_visit';
    const storageKey = `popup_${popup.id}_closed`;
    const lastClosed = localStorage.getItem(storageKey);
    
    if (lastClosed) {
      if (frequency === 'show_only_once' || frequency === 'once_until_closed') return false;
      
      const lastClosedDate = new Date(lastClosed);
      const now = new Date();
      
      if (frequency === 'once_per_session') {
        const sessionKey = `popup_${popup.id}_session`;
        if (sessionStorage.getItem(sessionKey)) return false;
      }
      
      if (frequency === 'once_per_day') {
        if (now.toDateString() === lastClosedDate.toDateString()) return false;
      }
      
      if (frequency === 'once_per_week') {
        const diffTime = Math.abs(now.getTime() - lastClosedDate.getTime());
        const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
        if (diffDays < 7) return false;
      }
    }

    return true;
  }, [location.pathname]);

  // Evaluate popups on route change
  useEffect(() => {
    if (!popups.length || activePopup) return;
    
    // Find the first popup that matches the rules
    const popupToShow = popups.find(p => shouldShowPopup(p));
    
    if (popupToShow) {
      const trigger = popupToShow.trigger_rules?.type || 'on_load';
      
      const show = () => {
        setActivePopup(popupToShow);
        // Small delay for entrance animation class to apply after mount
        setTimeout(() => setIsVisible(true), 50);
        // Record view event
        axios.post(`/api/popups/${popupToShow.id}/events`, { event: 'view' }).catch(() => {});
        
        // Auto close timer
        if (popupToShow.close_options?.auto_close_timer > 0) {
          setTimeout(() => {
            closePopup(popupToShow, false);
          }, popupToShow.close_options.auto_close_timer * 1000);
        }
      };

      if (trigger === 'on_load') {
        show();
      } else if (trigger === 'delay') {
        const delayMs = (popupToShow.trigger_rules?.delay || 0) * 1000;
        setTimeout(show, delayMs);
      } else if (trigger === 'scroll') {
        const handleScroll = () => {
          const scrollPercent = (window.scrollY / (document.documentElement.scrollHeight - window.innerHeight)) * 100;
          if (scrollPercent >= (popupToShow.trigger_rules?.scroll_percent || 50)) {
            show();
            window.removeEventListener('scroll', handleScroll);
          }
        };
        window.addEventListener('scroll', handleScroll);
        return () => window.removeEventListener('scroll', handleScroll);
      } else if (trigger === 'exit_intent') {
        const handleMouseLeave = (e: MouseEvent) => {
          if (e.clientY <= 0) {
            show();
            document.removeEventListener('mouseleave', handleMouseLeave);
          }
        };
        document.addEventListener('mouseleave', handleMouseLeave);
        return () => document.removeEventListener('mouseleave', handleMouseLeave);
      }
    }
  }, [popups, location.pathname, activePopup, shouldShowPopup]);

  const closePopup = (popup: any, userInitiated: boolean = true) => {
    setIsVisible(false);
    
    if (userInitiated) {
      axios.post(`/api/popups/${popup.id}/events`, { event: 'close' }).catch(() => {});
      localStorage.setItem(`popup_${popup.id}_closed`, new Date().toISOString());
      if (popup.frequency === 'once_per_session') {
        sessionStorage.setItem(`popup_${popup.id}_session`, 'closed');
      }
    }

    setTimeout(() => setActivePopup(null), 300); // Wait for exit animation
  };

  const handleButtonClick = (popup: any, btn: any) => {
    axios.post(`/api/popups/${popup.id}/events`, { event: 'click' }).catch(() => {});
    if (btn.url) {
      if (btn.new_tab) window.open(btn.url, '_blank');
      else window.location.href = btn.url;
    }
    closePopup(popup);
  };

  if (!activePopup) return null;

  const style = activePopup.styling || {};
  const closeOpts = activePopup.close_options || {};
  
  // Animation classes
  const getAnimationClass = () => {
    if (!isVisible) {
      return activePopup.exit_animation === 'scale-down' ? 'scale-95 opacity-0' : 'opacity-0';
    }
    switch (activePopup.entrance_animation) {
      case 'fade': return 'opacity-100';
      case 'scale': return 'scale-100 opacity-100';
      case 'slide-up': return 'translate-y-0 opacity-100';
      case 'slide-down': return 'translate-y-0 opacity-100';
      default: return 'opacity-100';
    }
  };

  const getInitialClass = () => {
    switch (activePopup.entrance_animation) {
      case 'scale': return 'scale-95 opacity-0';
      case 'slide-up': return 'translate-y-10 opacity-0';
      case 'slide-down': return '-translate-y-10 opacity-0';
      default: return 'opacity-0';
    }
  };

  const popupContent = (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
      {/* Overlay */}
      <div 
        className={`absolute inset-0 bg-black transition-opacity duration-300 ${isVisible ? 'opacity-100' : 'opacity-0'}`}
        style={{ opacity: isVisible ? (style.overlay_opacity || 50) / 100 : 0 }}
        onClick={() => closeOpts.outside_click && closePopup(activePopup)}
      />
      
      {/* Popup Container */}
      <div 
        className={`relative z-10 shadow-2xl overflow-hidden transition-all duration-300 ${getInitialClass()} ${getAnimationClass()}`}
        style={{
          width: style.width || "600px",
          maxWidth: "100%",
          backgroundColor: style.bg_color || "#ffffff",
          color: style.text_color || "#000000",
          borderRadius: style.border_radius || "12px",
          display: "flex",
          flexDirection: "column",
        }}
      >
        {closeOpts.show_close && (
          <button 
            onClick={() => closePopup(activePopup)}
            className="absolute top-3 right-3 p-1.5 rounded-full bg-black/10 hover:bg-black/20 z-20 transition-colors"
            style={{ color: style.text_color }}
          >
            <X className="h-4 w-4" />
          </button>
        )}
        
        {activePopup.image_url && (
          <div className="w-full">
            <img src={activePopup.image_url} alt="Popup Graphic" className="w-full h-auto object-cover max-h-[40vh]" />
          </div>
        )}
        
        {(activePopup.heading || activePopup.description) && (
          <div className="p-8 text-center space-y-4">
            {activePopup.heading && <h2 className="text-3xl font-display font-bold leading-tight">{activePopup.heading}</h2>}
            {activePopup.subheading && <h3 className="text-xl font-medium opacity-80">{activePopup.subheading}</h3>}
            {activePopup.description && <p className="opacity-90 text-base whitespace-pre-wrap">{activePopup.description}</p>}
            
            {(activePopup.button_1?.text || activePopup.button_2?.text) && (
              <div className="flex flex-col sm:flex-row justify-center gap-3 pt-6">
                {activePopup.button_1?.text && (
                  <button 
                    onClick={() => handleButtonClick(activePopup, activePopup.button_1)}
                    className="px-8 py-3 rounded-md text-sm font-medium transition-opacity hover:opacity-90"
                    style={{ backgroundColor: style.text_color, color: style.bg_color }}
                  >
                    {activePopup.button_1.text}
                  </button>
                )}
                {activePopup.button_2?.text && (
                  <button 
                    onClick={() => handleButtonClick(activePopup, activePopup.button_2)}
                    className="px-8 py-3 rounded-md text-sm font-medium border transition-colors hover:bg-black/5"
                    style={{ borderColor: style.text_color, color: style.text_color }}
                  >
                    {activePopup.button_2.text}
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );

  return createPortal(popupContent, document.body);
}

import { useEffect, useRef, useState } from 'react';
import { Camera, Keyboard, X, AlertCircle } from 'lucide-react';

interface BarcodeScanModalProps {
  isOpen: boolean;
  title?: string;
  subtitle?: string;
  onClose: () => void;
  onDetected: (value: string) => void;
}

export function BarcodeScanModal({
  isOpen,
  title = 'Scan Barcode / QR Code',
  subtitle = 'Point parcel tracking barcode or Packing Slip QR at your webcam, or type/scan with a USB scanner below.',
  onClose,
  onDetected,
}: BarcodeScanModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<number | null>(null);
  const lockedRef = useRef(false);

  const [cameraError, setCameraError] = useState('');
  const [detectorSupported, setDetectorSupported] = useState(true);
  const [manualInput, setManualInput] = useState('');

  useEffect(() => {
    if (!isOpen) {
      lockedRef.current = false;
      setManualInput('');
      setCameraError('');
      return;
    }

    let cancelled = false;
    const BarcodeDetectorCtor = (window as any).BarcodeDetector;
    if (!BarcodeDetectorCtor) {
      setDetectorSupported(false);
    } else {
      setDetectorSupported(true);
    }

    const startCamera = async () => {
      if (!navigator.mediaDevices?.getUserMedia || !BarcodeDetectorCtor) {
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment' },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }

        const detector = new BarcodeDetectorCtor({
          formats: ['code_128', 'code_39', 'ean_13', 'ean_8', 'itf', 'codabar', 'upc_a', 'upc_e', 'qr_code'],
        });

        const tick = async () => {
          if (cancelled || lockedRef.current) return;
          const video = videoRef.current;
          if (video && video.readyState >= 2) {
            try {
              const codes = await detector.detect(video);
              const hit = codes?.find((c: any) => String(c?.rawValue || '').trim());
              if (hit?.rawValue) {
                lockedRef.current = true;
                onDetected(String(hit.rawValue).trim());
                return;
              }
            } catch {
              // Ignore single-frame detection glitches
            }
          }
          timerRef.current = window.setTimeout(tick, 220);
        };

        timerRef.current = window.setTimeout(tick, 350);
      } catch (err: any) {
        if (!cancelled) {
          setCameraError(err?.message || 'Camera permission unavailable. Use a USB scanner or type below.');
        }
      }
    };

    startCamera();

    return () => {
      cancelled = true;
      if (timerRef.current) window.clearTimeout(timerRef.current);
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };
  }, [isOpen, onDetected]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl border border-gray-200 shadow-2xl w-full max-w-md overflow-hidden">
        <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Camera className="w-4 h-4 text-[#541B2B]" />
            <h3 className="text-sm font-bold text-gray-900">{title}</h3>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg hover:bg-gray-100">
            <X className="w-4 h-4 text-gray-500" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <p className="text-xs text-gray-500">{subtitle}</p>

          {detectorSupported && !cameraError ? (
            <div className="relative rounded-2xl overflow-hidden bg-black aspect-video border border-gray-200">
              <video ref={videoRef} playsInline muted className="w-full h-full object-cover" />
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <div className="w-56 h-28 border-2 border-[#EA580C] rounded-xl bg-white/5" />
              </div>
            </div>
          ) : (
            <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 flex items-start gap-2.5 text-xs text-amber-900">
              <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <span>
                {cameraError ||
                  'Live webcam barcode detection requires Chrome or Edge. You can still use any USB/Bluetooth barcode scanner or type the code below.'}
              </span>
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!manualInput.trim()) return;
              onDetected(manualInput.trim());
            }}
            className="space-y-2"
          >
            <label className="text-[11px] font-bold uppercase tracking-wider text-gray-500 flex items-center gap-1.5">
              <Keyboard className="w-3.5 h-3.5" />
              <span>USB Scanner / Manual Fallback</span>
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                autoFocus={!detectorSupported || Boolean(cameraError)}
                value={manualInput}
                onChange={(e) => setManualInput(e.target.value)}
                placeholder="Scan or enter Tracking / Order #..."
                className="flex-1 px-3 py-2 rounded-xl border border-gray-200 font-mono text-xs focus:outline-none focus:border-black"
              />
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-[#541B2B] text-white text-xs font-bold hover:bg-[#3f1420]"
              >
                Use
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}

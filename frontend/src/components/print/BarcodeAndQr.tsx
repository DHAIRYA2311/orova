import { useMemo } from 'react';
import QRCode from 'qrcode';

interface DynamicQrCodeProps {
  value: string;
  size?: number;
  fgColor?: string;
  bgColor?: string;
  className?: string;
}

export function DynamicQrCode({
  value,
  size = 84,
  fgColor = '#292929',
  bgColor = '#FFFFFF',
  className = '',
}: DynamicQrCodeProps) {
  const qrData = useMemo(() => {
    try {
      const safeVal = (value || 'OROVA').trim() || 'OROVA';
      const qr = QRCode.create(safeVal, { errorCorrectionLevel: 'M' });
      const modSize = qr.modules.size;
      const rects: Array<{ x: number; y: number }> = [];
      for (let r = 0; r < modSize; r++) {
        for (let c = 0; c < modSize; c++) {
          if (qr.modules.get(r, c)) {
            rects.push({ x: c, y: r });
          }
        }
      }
      return { modSize, rects };
    } catch {
      return null;
    }
  }, [value]);

  if (!qrData) {
    return (
      <div
        style={{ width: size, height: size }}
        className={`border border-gray-300 flex items-center justify-center text-[9px] font-mono text-gray-500 ${className}`}
      >
        QR
      </div>
    );
  }

  const quiet = 2;
  const total = qrData.modSize + quiet * 2;

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox={`0 0 ${total} ${total}`}
      shapeRendering="crispEdges"
      className={className}
      aria-label={`QR code for ${value}`}
    >
      <rect x={0} y={0} width={total} height={total} fill={bgColor} />
      {qrData.rects.map((pt, idx) => (
        <rect
          key={idx}
          x={pt.x + quiet}
          y={pt.y + quiet}
          width={1}
          height={1}
          fill={fgColor}
        />
      ))}
    </svg>
  );
}

// Standard ISO/IEC 16388 Code 39 encoding table (9 elements: bar, space, bar, space, bar, space, bar, space, bar; n=1, w=3)
const CODE39_MAP: Record<string, string> = {
  '0': 'nnnwwnwnn',
  '1': 'wnnwnnnnw',
  '2': 'nnwwnnnnw',
  '3': 'wnwwnnnnn',
  '4': 'nnnwwnnnw',
  '5': 'wnnwwnnnn',
  '6': 'nnwwwnnnn',
  '7': 'nnnwnnwnw',
  '8': 'wnnwnnwnn',
  '9': 'nnwwnnwnn',
  A: 'wnnnnwnnw',
  B: 'nnwnnwnnw',
  C: 'wnwnnwnnn',
  D: 'nnnnwwnnw',
  E: 'wnnnwwnnn',
  F: 'nnwnwwnnn',
  G: 'nnnnnwwnw',
  H: 'wnnnnwwnn',
  I: 'nnwnnwwnn',
  J: 'nnnnwwwnn',
  K: 'wnnnnnnww',
  L: 'nnwnnnnww',
  M: 'wnwnnnnwn',
  N: 'nnnnwnnww',
  O: 'wnnnwnnwn',
  P: 'nnwnwnnwn',
  Q: 'nnnnnnwww',
  R: 'wnnnnnwwn',
  S: 'nnwnnnwwn',
  T: 'nnnnwnwwn',
  U: 'wwnnnnnnw',
  V: 'nwwnnnnnw',
  W: 'wwwnnnnnn',
  X: 'nwnnwnnnw',
  Y: 'wwnnwnnnn',
  Z: 'nwwnwnnnn',
  '-': 'nwnnnnwnw',
  '.': 'wwnnnnwnn',
  ' ': 'nwwnnnwnn',
  $: 'nwnwnwnnn',
  '/': 'nwnwnnnwn',
  '+': 'nwnnnwnwn',
  '%': 'nnnwnwnwn',
  '*': 'nwnnwnwnn',
};

interface DynamicBarcodeProps {
  value: string;
  height?: number;
  barColor?: string;
  showText?: boolean;
  className?: string;
}

export function DynamicBarcode({
  value,
  height = 38,
  barColor = '#000000',
  showText = true,
  className = '',
}: DynamicBarcodeProps) {
  const sanitized = useMemo(() => {
    const upper = (value || 'OROVA').toUpperCase();
    return upper
      .split('')
      .map((ch) => (CODE39_MAP[ch] && ch !== '*' ? ch : '-'))
      .join('');
  }, [value]);

  const { bars, totalWidth } = useMemo(() => {
    const full = `*${sanitized}*`;
    const narrow = 1.5;
    const wide = 3.8;
    const interCharGap = 1.5;
    const rects: Array<{ x: number; w: number }> = [];
    let cursor = 6; // quiet zone

    for (let i = 0; i < full.length; i++) {
      const pattern = CODE39_MAP[full[i]] || CODE39_MAP['-'];
      for (let j = 0; j < pattern.length; j++) {
        const w = pattern[j] === 'w' ? wide : narrow;
        if (j % 2 === 0) {
          rects.push({ x: cursor, w });
        }
        cursor += w;
      }
      if (i < full.length - 1) {
        cursor += interCharGap;
      }
    }

    cursor += 6; // trailing quiet zone
    return { bars: rects, totalWidth: cursor };
  }, [sanitized]);

  return (
    <div className={`inline-flex flex-col items-center ${className}`}>
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox={`0 0 ${totalWidth} ${height}`}
        className="w-full max-w-full"
        style={{ height }}
        preserveAspectRatio="none"
        shapeRendering="crispEdges"
        aria-label={`Barcode for ${sanitized}`}
      >
        <rect x={0} y={0} width={totalWidth} height={height} fill="#FFFFFF" />
        {bars.map((b, idx) => (
          <rect key={idx} x={b.x} y={0} width={b.w} height={height} fill={barColor} />
        ))}
      </svg>
      {showText && (
        <span className="mt-1 font-mono text-[10px] tracking-[0.18em] text-black font-semibold select-all">
          {sanitized}
        </span>
      )}
    </div>
  );
}

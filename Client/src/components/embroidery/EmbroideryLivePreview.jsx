import React, { useId, useState, useEffect } from 'react';
import { findFont } from './embroideryCatalog';

/* ---------- colour helpers ---------- */
const toRgb = (hex) => {
  let h = String(hex || '').replace('#', '').trim();
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  if (!/^[0-9a-f]{6}$/i.test(h)) h = '1A175A';
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
};
const toHex = (rgb) => `#${rgb.map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('')}`;
const mix = (hex, target, amount) => {
  const a = toRgb(hex);
  const b = toRgb(target);
  return toHex(a.map((v, i) => v + (b[i] - v) * amount));
};
const luminance = (hex) => {
  const [r, g, b] = toRgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

/* Shrinks the type until the line fits the stitching area */
const fitSize = (text, maxSize, maxWidth, factor) => {
  const len = Math.max(1, String(text || '').length);
  return Math.max(9, Math.min(maxSize, maxWidth / (len * factor)));
};

const StitchedText = ({ x, y, text, font, maxSize, maxWidth, colour, filterId, fixedSize = false }) => {
  if (!text) return null;
  const shown = font.uppercase ? text.toUpperCase() : text;
  const size = fixedSize ? maxSize : fitSize(shown, maxSize, maxWidth, font.uppercase ? 0.7 : 0.52);
  return (
    <text
      x={x}
      y={y}
      textAnchor="middle"
      fontFamily={font.family}
      fontWeight={font.weight}
      fontStyle={font.italic ? 'italic' : 'normal'}
      fontSize={size}
      letterSpacing={font.uppercase ? size * 0.06 : 0}
      fill={colour}
      stroke="rgba(0,0,0,0.28)"
      strokeWidth="0.7"
      paintOrder="stroke"
      filter={`url(#${filterId})`}
    >
      {shown}
    </text>
  );
};

export const DEFAULT_TOP_MOCKUP_IMAGE = '/uploads/embroidery/scrub-top-mockup.jpg';
export const DEFAULT_BOTTOM_MOCKUP_IMAGE = '/uploads/embroidery/scrub-pant-mockup.jpg';

// Calibrated 600x600 SVG coordinates for 1:1 close-up ANR chest & pant mockups
export const EMBROIDERY_ZONES = {
  topIcon: { x: 396, y: 174, w: 108, h: 86, imgX: 408, imgY: 175, imgSize: 84, svgScale: 1.75 },
  topText: { x: 450, boxX: 360, boxY: 272, boxW: 180, boxH: 62, line1Y: 292, line2Y: 319, singleY: 307, line1Max: 19, line2Max: 19, maxWidth: 172 },
  pantText: { x: 440, y: 369, boxX: 350, boxY: 330, boxW: 180, boxH: 62, maxSize: 26, maxWidth: 172 },
};

const Guide = ({ x, y, w, h, label, stroke }) => (
  <g opacity="0.85">
    <rect x={x} y={y} width={w} height={h} rx="8" fill="none" stroke={stroke} strokeWidth="1.5" strokeDasharray="5 5" />
    <text x={x + w / 2} y={y + h / 2 + 4.5} textAnchor="middle" fontFamily='"Inter", Arial, sans-serif' fontSize="12" fontWeight="600" fill={stroke}>
      {label}
    </text>
  </g>
);

const AnrLabel = ({ x, y, w, h, big = false }) => (
  <g>
    <rect x={x} y={y} width={w} height={h} rx={big ? 3 : 1.5} fill="#FFFFFF" stroke="rgba(15,23,42,0.18)" strokeWidth="0.8" />
    <text
      x={x + w / 2}
      y={y + (big ? h * 0.56 : h * 0.74)}
      textAnchor="middle"
      fontFamily='"Inter", Arial, sans-serif'
      fontWeight="800"
      fontSize={big ? 19 : 9}
      letterSpacing={big ? 3 : 1}
      fill="#1A175A"
    >
      ANR
    </text>
    {big && (
      <text x={x + w / 2} y={y + h * 0.84} textAnchor="middle" fontFamily='"Inter", Arial, sans-serif' fontWeight="700" fontSize="5.4" letterSpacing="1" fill="#64748B">
        HOSPITAL GARMENTS
      </text>
    )}
  </g>
);

/**
 * Original vector mock-up of an ANR scrub top (chest) or scrub pant (waist and thigh),
 * drawn in the garment colour with the customer's embroidery stitched on.
 *
 * `icon`: { svg } for catalogue artwork, or { src } for an uploaded icon / logo.
 */
export const GarmentMockup = ({
  view = 'top',
  garmentHex = '#1A175A',
  mockupImage = '',
  bottomMockupImage = '',
  line1 = '',
  line2 = '',
  pantText = '',
  fontId = 'block',
  threadHex = '#FFFFFF',
  icon = null,
  showGuides = true,
  showNameZone = true,
  showIconZone = true,
  title = 'Embroidery preview',
  className = '',
}) => {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const resolvedTopImage = mockupImage || DEFAULT_TOP_MOCKUP_IMAGE;
  const resolvedBottomImage = bottomMockupImage || DEFAULT_BOTTOM_MOCKUP_IMAGE;
  const [topImgError, setTopImgError] = useState(false);
  const [bottomImgError, setBottomImgError] = useState(false);
  useEffect(() => { setTopImgError(false); }, [resolvedTopImage]);
  useEffect(() => { setBottomImgError(false); }, [resolvedBottomImage]);
  const font = findFont(fontId);
  const light = luminance(garmentHex) > 0.55;

  const band = light ? mix(garmentHex, '#000000', 0.05) : mix(garmentHex, '#FFFFFF', 0.07);
  const cord = light ? mix(garmentHex, '#000000', 0.14) : mix(garmentHex, '#FFFFFF', 0.24);
  const inner = mix(garmentHex, '#000000', light ? 0.16 : 0.42);
  const seam = light ? 'rgba(15,23,42,0.30)' : 'rgba(0,0,0,0.42)';
  const stitch = light ? 'rgba(15,23,42,0.28)' : 'rgba(255,255,255,0.30)';
  const showingPhoto = view === 'bottom' ? Boolean(resolvedBottomImage && !bottomImgError) : Boolean(resolvedTopImage && !topImgError);
  const guide = showingPhoto || !light ? 'rgba(255,255,255,0.72)' : 'rgba(15,23,42,0.45)';

  const ids = { side: `s${uid}`, glow: `g${uid}`, sew: `w${uid}`, neck: `n${uid}` };
  const hasName = Boolean(line1.trim() || line2.trim());

  return (
    <svg viewBox="0 0 600 600" role="img" aria-label={title} className={className} preserveAspectRatio="xMidYMid meet">
      <defs>
        <linearGradient id={ids.side} x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor="#000" stopOpacity={light ? 0.1 : 0.26} />
          <stop offset="0.24" stopColor="#000" stopOpacity="0" />
          <stop offset="0.76" stopColor="#000" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity={light ? 0.1 : 0.26} />
        </linearGradient>
        <radialGradient id={ids.glow} cx="0.5" cy="0.62" r="0.62">
          <stop offset="0" stopColor="#FFF" stopOpacity={light ? 0.35 : 0.1} />
          <stop offset="1" stopColor="#FFF" stopOpacity="0" />
        </radialGradient>
        <filter id={ids.sew} x="-20%" y="-30%" width="140%" height="170%">
          <feDropShadow dx="0" dy="1.2" stdDeviation="0.9" floodColor="#000" floodOpacity={light ? 0.28 : 0.55} />
        </filter>
        <clipPath id={ids.neck}>
          <path d="M212 0L300 232L388 0Z" />
        </clipPath>
      </defs>

      <rect width="600" height="600" fill={garmentHex} />

      {view === 'bottom' ? (
        <g>
          {resolvedBottomImage && !bottomImgError ? (
            <image
              href={resolvedBottomImage}
              width="600"
              height="600"
              preserveAspectRatio="xMidYMid meet"
              onError={() => setBottomImgError(true)}
            />
          ) : (
            <g>
              <rect width="600" height="600" fill={`url(#${ids.glow})`} />
              {/* waistband */}
              <rect width="600" height="96" fill={band} />
              {Array.from({ length: 37 }).map((_, i) => (
                <line key={i} x1={8 + i * 16} y1="22" x2={8 + i * 16} y2="74" stroke={seam} strokeWidth="1.4" opacity="0.28" />
              ))}
              <path d="M0 14H600M0 82H600" stroke={stitch} strokeWidth="1.6" strokeDasharray="7 5" fill="none" />
              <path d="M0 96H600" stroke={seam} strokeWidth="2" />
              {/* drawstring */}
              <circle cx="286" cy="52" r="6" fill={inner} stroke={stitch} strokeWidth="1.5" />
              <circle cx="314" cy="52" r="6" fill={inner} stroke={stitch} strokeWidth="1.5" />
              <path d="M286 54C280 110 270 166 262 212" stroke={cord} strokeWidth="7" strokeLinecap="round" fill="none" />
              <path d="M314 54C321 114 327 170 336 224" stroke={cord} strokeWidth="7" strokeLinecap="round" fill="none" />
              <path d="M286 54C280 110 270 166 262 212M314 54C321 114 327 170 336 224" stroke={seam} strokeWidth="1" strokeDasharray="3 4" fill="none" opacity="0.6" />
              {/* centre seam and pockets */}
              <path d="M300 96V600" stroke={seam} strokeWidth="2" />
              <path d="M60 96C80 172 130 232 196 252" stroke={seam} strokeWidth="2" fill="none" />
              <path d="M72 96C92 164 136 220 196 240" stroke={stitch} strokeWidth="1.5" strokeDasharray="6 5" fill="none" />
              <path d="M540 96C520 172 470 232 404 252" stroke={seam} strokeWidth="2" fill="none" />
              <path d="M528 96C508 164 464 220 404 240" stroke={stitch} strokeWidth="1.5" strokeDasharray="6 5" fill="none" />
              <AnrLabel x={92} y={40} w={38} h={16} />
              <rect width="600" height="600" fill={`url(#${ids.side})`} />
            </g>
          )}

          {pantText.trim() ? (
            <StitchedText
              x={EMBROIDERY_ZONES.pantText.x}
              y={EMBROIDERY_ZONES.pantText.y}
              text={pantText.trim()}
              font={font}
              maxSize={EMBROIDERY_ZONES.pantText.maxSize}
              maxWidth={EMBROIDERY_ZONES.pantText.maxWidth}
              colour={threadHex}
              filterId={ids.sew}
              fixedSize
            />
          ) : (
            showGuides && (
              <Guide
                x={EMBROIDERY_ZONES.pantText.boxX}
                y={EMBROIDERY_ZONES.pantText.boxY}
                w={EMBROIDERY_ZONES.pantText.boxW}
                h={EMBROIDERY_ZONES.pantText.boxH}
                label="Pant text"
                stroke={guide}
              />
            )
          )}
        </g>
      ) : (
        <g>
          {resolvedTopImage && !topImgError ? (
            <image
              href={resolvedTopImage}
              width="600"
              height="600"
              preserveAspectRatio="xMidYMid meet"
              onError={() => setTopImgError(true)}
            />
          ) : (
            <g>
              <rect width="600" height="600" fill={`url(#${ids.glow})`} />
              {/* shoulder seams and armholes */}
              <path d="M178 0L0 64M422 0L600 64" stroke={seam} strokeWidth="2" fill="none" />
              <path d="M172 10L0 74M428 10L600 74" stroke={stitch} strokeWidth="1.4" strokeDasharray="6 5" fill="none" />
              <path d="M0 196C58 306 80 452 70 600M600 196C542 306 520 452 530 600" stroke={seam} strokeWidth="1.6" fill="none" opacity="0.5" />

              {/* inside of the neck with the brand label */}
              <path d="M212 0L300 232L388 0Z" fill={inner} />
              <g clipPath={`url(#${ids.neck})`}>
                <path d="M200 -4C250 46 350 46 400 -4" stroke={band} strokeWidth="24" fill="none" />
                <path d="M200 8C252 56 348 56 400 8" stroke={stitch} strokeWidth="1.3" strokeDasharray="5 4" fill="none" />
                <AnrLabel x={262} y={48} w={76} h={42} big />
              </g>

              {/* V-neck band */}
              <path d="M178 0L300 300L422 0L388 0L300 232L212 0Z" fill={band} />
              <path d="M178 0L300 300L422 0" stroke={seam} strokeWidth="1.6" fill="none" />
              <path d="M212 0L300 232L388 0" stroke={seam} strokeWidth="1.6" fill="none" />
              <path d="M190 0L300 278L410 0" stroke={stitch} strokeWidth="1.4" strokeDasharray="6 5" fill="none" />

              {/* chest pocket on the wearer's left */}
              <rect x="368" y="356" width="176" height="186" rx="10" fill={light ? 'rgba(15,23,42,0.03)' : 'rgba(255,255,255,0.045)'} stroke={seam} strokeWidth="2" />
              <path d="M368 386H544" stroke={seam} strokeWidth="1.4" opacity="0.7" />
              <rect x="377" y="365" width="158" height="168" rx="6" fill="none" stroke={stitch} strokeWidth="1.3" strokeDasharray="6 5" />
              <AnrLabel x={386} y={343} w={36} h={15} />

              <rect width="600" height="600" fill={`url(#${ids.side})`} />
            </g>
          )}

          {/* icon or logo centered above the name on the wearer's left chest */}
          {icon?.src && (
            <image
              href={icon.src}
              x={EMBROIDERY_ZONES.topIcon.imgX}
              y={EMBROIDERY_ZONES.topIcon.imgY}
              width={EMBROIDERY_ZONES.topIcon.imgSize}
              height={EMBROIDERY_ZONES.topIcon.imgSize}
              preserveAspectRatio="xMidYMid meet"
              filter={`url(#${ids.sew})`}
            />
          )}
          {!icon?.src && icon?.svg && (
            <g
              transform={`translate(${EMBROIDERY_ZONES.topIcon.imgX}, ${EMBROIDERY_ZONES.topIcon.imgY}) scale(${EMBROIDERY_ZONES.topIcon.svgScale})`}
              style={{ color: !showingPhoto && light ? '#1A175A' : '#FFFFFF' }}
              filter={`url(#${ids.sew})`}
              dangerouslySetInnerHTML={{ __html: icon.svg }}
            />
          )}
          {!icon && showGuides && showIconZone && (
            <Guide
              x={EMBROIDERY_ZONES.topIcon.x}
              y={EMBROIDERY_ZONES.topIcon.y}
              w={EMBROIDERY_ZONES.topIcon.w}
              h={EMBROIDERY_ZONES.topIcon.h}
              label="Icon"
              stroke={guide}
            />
          )}

          {/* name, wearer's left chest (viewer's right) */}
          {hasName ? (
            <g>
              <StitchedText
                x={EMBROIDERY_ZONES.topText.x}
                y={line2.trim() ? EMBROIDERY_ZONES.topText.line1Y : EMBROIDERY_ZONES.topText.singleY}
                text={line1.trim()}
                font={font}
                maxSize={EMBROIDERY_ZONES.topText.line1Max}
                maxWidth={EMBROIDERY_ZONES.topText.maxWidth}
                colour={threadHex}
                filterId={ids.sew}
                fixedSize
              />
              <StitchedText
                x={EMBROIDERY_ZONES.topText.x}
                y={line1.trim() ? EMBROIDERY_ZONES.topText.line2Y : EMBROIDERY_ZONES.topText.singleY}
                text={line2.trim()}
                font={font}
                maxSize={EMBROIDERY_ZONES.topText.line2Max}
                maxWidth={EMBROIDERY_ZONES.topText.maxWidth}
                colour={threadHex}
                filterId={ids.sew}
                fixedSize
              />
            </g>
          ) : (
            showGuides && showNameZone && (
              <Guide
                x={EMBROIDERY_ZONES.topText.boxX}
                y={EMBROIDERY_ZONES.topText.boxY}
                w={EMBROIDERY_ZONES.topText.boxW}
                h={EMBROIDERY_ZONES.topText.boxH}
                label="Your text goes here"
                stroke={guide}
              />
            )
          )}
        </g>
      )}
    </svg>
  );
};

/**
 * Preview pane: the mock-up plus a Top / Pant switch when both are being embroidered.
 */
export const EmbroideryLivePreview = ({
  view = 'top',
  onViewChange,
  showViewToggle = false,
  garmentName = '',
  threadName = '',
  threadHex = '#FFFFFF',
  className = '',
  ...mockup
}) => {
  const tab = (id, label) => (
    <button
      type="button"
      onClick={() => onViewChange?.(id)}
      aria-pressed={view === id}
      className={`min-h-9 px-4 rounded-full text-xs font-semibold cursor-pointer transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1A175A] ${
        view === id ? 'bg-[#1A175A] text-white' : 'text-slate-600 hover:text-slate-900'
      }`}
    >
      {label}
    </button>
  );

  return (
    <div className={`flex h-full min-h-0 w-full flex-col items-center gap-2 ${className}`}>
      {/* Phones size the square mock-up from the pane height, wider screens from its width */}
      <div className="flex min-h-0 w-full flex-1 items-center justify-center">
        <GarmentMockup
          {...mockup}
          view={view}
          threadHex={threadHex}
          className="aspect-square h-full max-w-full rounded-2xl shadow-sm ring-1 ring-slate-900/10 md:h-auto md:w-full md:max-w-[440px]"
        />
      </div>

      <div className="flex w-full shrink-0 flex-wrap items-center justify-center gap-x-3 gap-y-1.5">
        {showViewToggle && (
          <div role="group" aria-label="Preview" className="inline-flex rounded-full border border-slate-200 bg-white p-0.5">
            {tab('top', 'Top')}
            {tab('bottom', 'Pant')}
          </div>
        )}
        <p className="flex items-center gap-1.5 text-xs text-slate-600">
          {garmentName && <span className="capitalize">{garmentName}</span>}
          {garmentName && threadName && <span aria-hidden="true">·</span>}
          {threadName && (
            <>
              <span className="h-3 w-3 rounded-full ring-1 ring-slate-300" style={{ backgroundColor: threadHex }} />
              <span>{threadName} thread</span>
            </>
          )}
        </p>
      </div>
    </div>
  );
};

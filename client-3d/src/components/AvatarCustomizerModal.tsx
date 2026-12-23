import { Suspense } from 'react';
import { Canvas } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { RotateCcw, X } from 'lucide-react';
import { Avatar3D } from '../world/Avatar3D';
import { AnarkaliDesign, AvatarConfig, AvatarGender, DEFAULT_ANARKALI_AVATAR, DEFAULT_MALE_AVATAR, DEFAULT_SAREE_AVATAR, SareeDesign } from '../world/types';

interface AvatarCustomizerModalProps {
  config: AvatarConfig;
  onChange: (next: AvatarConfig) => void;
  onClose: () => void;
}

const SKIN_TONES = ['#F0CBB4', '#EAC2A4', '#F7DEC9', '#D9A782', '#B57B54', '#7D5137'];
const HAIR_COLORS = ['#4A352A', '#1E1A18', '#6F4A2D', '#B07D42', '#8B3B2E', '#404E5F', '#C7B8A1'];
const JACKET_UPPER_COLORS = ['#4B8E99', '#355170', '#3B6E8C', '#C96F4B', '#5D8A66', '#D4A847', '#A44D4D', '#4A4F55'];
const PANTS_COLORS = ['#46484A', '#4A4D48', '#2B2E31', '#545B63', '#5E5346', '#3A4A43', '#4B3E44'];
const SHOE_ACCENT_COLORS = ['#4B8E99', '#31485F', '#3B6E8C', '#D98245', '#5D8A66', '#C44E48', '#2C302E'];
const SAREE_COLORS = [
  { hex: '#E6A398', label: 'Blush Pink' },
  { hex: '#8A2B38', label: 'Royal Maroon' },
  { hex: '#2D6E5E', label: 'Emerald Silk' },
  { hex: '#2E4E8A', label: 'Royal Blue' },
  { hex: '#C99A3B', label: 'Mustard Gold' },
  { hex: '#8B74A6', label: 'Lavender' },
  { hex: '#D9785F', label: 'Coral Peach' },
  { hex: '#2E6E78', label: 'Deep Teal' },
  { hex: '#EDE5D8', label: 'Ivory Cream' },
];
const BLOUSE_COLORS = [
  { hex: '#1D1D1D', label: 'Matte Black' },
  { hex: '#C8A24A', label: 'Gold Silk' },
  { hex: '#6D222D', label: 'Maroon' },
  { hex: '#23574A', label: 'Emerald' },
  { hex: '#243854', label: 'Navy' },
  { hex: '#F0E9DD', label: 'Ivory' },
];
const SAREE_DESIGNS: { id: SareeDesign; label: string }[] = [
  { id: 'solid', label: 'Solid Silk' },
  { id: 'brocade', label: 'Floral Brocade' },
  { id: 'zari_border', label: 'Zari Border' },
  { id: 'butta', label: 'Gold Butta' },
  { id: 'ombre', label: 'Ombré Silk' },
];
const ANARKALI_DESIGNS: { id: AnarkaliDesign; label: string }[] = [
  { id: 'solid', label: 'Classic Solid' },
  { id: 'zari_border', label: 'Gold Border' },
  { id: 'butta', label: 'Floral Butta' },
  { id: 'kali_stripes', label: 'Kali Zari' },
  { id: 'ombre', label: 'Ombré Silk' },
];
const ANARKALI_COLORS = [
  { hex: '#1E1E20', label: 'Classic Black' },
  { hex: '#6E1E2B', label: 'Royal Maroon' },
  { hex: '#1F4B43', label: 'Emerald' },
  { hex: '#233554', label: 'Midnight Navy' },
  { hex: '#52345C', label: 'Royal Plum' },
  { hex: '#7C4B32', label: 'Rust Gold' },
  { hex: '#8A5D4D', label: 'Dusty Rose' },
  { hex: '#2B5B64', label: 'Peacock Teal' },
];

export function AvatarCustomizerModal({
  config,
  onChange,
  onClose,
}: AvatarCustomizerModalProps) {
  const update = <K extends keyof AvatarConfig>(key: K, val: AvatarConfig[K]) => {
    onChange({ ...config, [key]: val });
  };
  const isMale = config.gender === 'male';
  const isAnarkali = config.gender === 'anarkali';
  const isSaree = !isMale && !isAnarkali;
  const getPreset = (g: AvatarGender) =>
    g === 'male'
      ? DEFAULT_MALE_AVATAR
      : g === 'anarkali'
        ? DEFAULT_ANARKALI_AVATAR
        : DEFAULT_SAREE_AVATAR;
  const selectGender = (g: AvatarGender) => {
    const preset = getPreset(g);
    onChange({ ...preset, displayName: config.displayName || preset.displayName });
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(30, 33, 31, 0.38)',
        backdropFilter: 'blur(4px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 55,
        padding: 12,
      }}
    >
      <div
        className="avatar-customizer-modal"
        style={{
          width: 'min(820px, 100%)',
          maxHeight: 'min(640px, 90dvh)',
          background:
            'radial-gradient(115% 65% at 12% 0%, #f1e6b8 0%, rgba(241,230,184,0) 60%), radial-gradient(105% 70% at 92% 4%, #dceadf 0%, rgba(220,234,223,0) 58%), linear-gradient(180deg, #f4f1e6 0%, #eceee8 52%, #e6ebe3 100%)',
          border: '1px solid rgba(44, 48, 46, 0.08)',
          borderRadius: 24,
          padding: 18,
          display: 'flex',
          flexDirection: 'column',
          gap: 14,
          overflow: 'hidden',
          boxShadow: '0 20px 50px rgba(30, 33, 31, 0.18)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <h2 style={{ fontSize: 18, fontWeight: 800, color: '#1E211F', letterSpacing: '-0.02em' }}>Avatar</h2>
          <button
            title="Reset defaults"
            onClick={() => {
              const preset = getPreset(config.gender ?? 'female_saree');
              onChange({ ...preset, displayName: config.displayName || preset.displayName });
            }}
            style={{
              marginLeft: 'auto',
              border: '1px solid rgba(44, 48, 46, 0.08)',
              background: '#fff',
              borderRadius: 999,
              width: 34,
              height: 34,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#6F726A',
              boxShadow: '0 2px 8px rgba(44,48,46,0.05)',
            }}
          >
            <RotateCcw size={15} />
          </button>
          <button
            onClick={onClose}
            style={{
              border: '1px solid rgba(44, 48, 46, 0.08)',
              background: '#fff',
              borderRadius: 999,
              width: 34,
              height: 34,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: '0 2px 8px rgba(44,48,46,0.05)',
            }}
          >
            <X size={17} color="#1E211F" />
          </button>
        </div>

        <div className="avatar-customizer-grid">
          {/* Live 3D Avatar Preview Stage */}
          <div className="avatar-preview-stage">
            <Canvas shadows camera={{ position: [0, 1.05, 3.15], fov: 38 }}>
              <color attach="background" args={['#efe6d6']} />
              <hemisphereLight args={['#fffdf8', '#c6aa88', 0.95]} />
              <directionalLight position={[3, 5, 4]} intensity={1.35} castShadow />
              <directionalLight position={[-3, 2, -2]} intensity={0.5} color="#cce1f2" />
              <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
                <circleGeometry args={[1.1, 32]} />
                <meshStandardMaterial color="#e0d3be" roughness={0.85} />
              </mesh>
              <Suspense fallback={null}>
                <Avatar3D config={config} previewSpin />
              </Suspense>
              <OrbitControls
                enablePan={false}
                enableZoom={false}
                target={[0, 0.85, 0]}
                minPolarAngle={0.75}
                maxPolarAngle={1.68}
              />
            </Canvas>
            <div
              style={{
                position: 'absolute',
                bottom: 10,
                left: 0,
                right: 0,
                textAlign: 'center',
                fontSize: 12,
                fontWeight: 700,
                color: 'var(--ink)',
                pointerEvents: 'none',
              }}
            >
              {config.displayName || 'Study Learner'}
            </div>
          </div>

          {/* Visual Garment & Hair Icon Pickers */}
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: 12,
              overflowY: 'auto',
              paddingRight: 4,
            }}
          >
            <div>
              <label style={{ fontSize: 11.5, fontWeight: 700, display: 'block', marginBottom: 4 }}>
                Model
              </label>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(3, 1fr)',
                  gap: 4,
                  background: 'rgba(255, 255, 255, 0.72)',
                  padding: 4,
                  borderRadius: 999,
                  border: '1px solid rgba(44, 48, 46, 0.06)',
                }}
              >
                {([
                  { id: 'female_saree', label: 'Saree' },
                  { id: 'anarkali', label: 'Anarkali' },
                  { id: 'male', label: 'Male' },
                ] as { id: AvatarGender; label: string }[]).map((opt) => {
                  const active = (config.gender ?? 'female_saree') === opt.id;
                  return (
                    <button
                      key={opt.id}
                      onClick={() => selectGender(opt.id)}
                      style={{
                        padding: '8px 10px',
                        borderRadius: 999,
                        border: 'none',
                        background: active
                          ? 'linear-gradient(180deg, #FFC424 0%, #F5AA08 100%)'
                          : 'transparent',
                        fontWeight: 700,
                        fontSize: 12.5,
                        color: active ? '#1E211F' : '#6F726A',
                        boxShadow: active ? '0 4px 10px rgba(245,170,8,0.22)' : 'none',
                      }}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label style={{ fontSize: 11.5, fontWeight: 600, color: '#73766E', display: 'block', marginBottom: 4, paddingLeft: 4 }}>
                Name
              </label>
              <input
                value={config.displayName}
                onChange={(e) => update('displayName', e.target.value)}
                maxLength={24}
                style={{
                  width: '100%',
                  border: '1px solid rgba(44, 48, 46, 0.08)',
                  borderRadius: 999,
                  padding: '9px 14px',
                  background: '#fff',
                  fontWeight: 600,
                  outline: 'none',
                  boxShadow: '0 3px 10px rgba(44,48,46,0.04)',
                }}
              />
            </div>

            {/* Colored Hair Icons */}
            <IconPickerRow label="Hair Color">
              {HAIR_COLORS.map((c) => (
                <IconTile
                  key={c}
                  selected={config.hairColor.toLowerCase() === c.toLowerCase()}
                  onClick={() => update('hairColor', c)}
                  title={c}
                >
                  <HairIcon color={c} />
                </IconTile>
              ))}
            </IconPickerRow>

            {isSaree && (
              <>
                <IconPickerRow label="Saree Design">
                  {SAREE_DESIGNS.map((d) => {
                    const active = (config.sareeDesign ?? 'solid') === d.id;
                    return (
                      <button
                        key={d.id}
                        onClick={() => update('sareeDesign', d.id)}
                        style={{
                          padding: '6px 10px',
                          borderRadius: 9,
                          fontSize: 11.5,
                          fontWeight: active ? 700 : 600,
                          border: active ? '2px solid var(--slate)' : '1.5px solid var(--border)',
                          background: active ? 'rgba(59,110,140,0.14)' : 'var(--card-elevated)',
                          color: 'var(--ink)',
                        }}
                      >
                        {d.label}
                      </button>
                    );
                  })}
                </IconPickerRow>

                <IconPickerRow label="Saree Color">
                  {SAREE_COLORS.map((c) => (
                    <IconTile
                      key={c.hex}
                      selected={config.outfitColor.toLowerCase() === c.hex.toLowerCase()}
                      onClick={() => update('outfitColor', c.hex)}
                      title={c.label}
                    >
                      <SareeIcon
                        color={c.hex}
                        blouse={config.jacketLowerColor || '#1D1D1D'}
                        design={config.sareeDesign ?? 'solid'}
                      />
                    </IconTile>
                  ))}
                </IconPickerRow>

                <IconPickerRow label="Blouse Color">
                  {BLOUSE_COLORS.map((c) => (
                    <button
                      key={c.hex}
                      onClick={() => update('jacketLowerColor', c.hex)}
                      title={c.label}
                      style={{
                        width: 34,
                        height: 34,
                        borderRadius: 10,
                        background: c.hex,
                        border:
                          (config.jacketLowerColor || '#1D1D1D').toLowerCase() === c.hex.toLowerCase()
                            ? '2.5px solid var(--slate)'
                            : '1.5px solid var(--border)',
                        boxShadow:
                          (config.jacketLowerColor || '#1D1D1D').toLowerCase() === c.hex.toLowerCase()
                            ? '0 0 0 2px rgba(59,110,140,0.22)'
                            : 'none',
                      }}
                    />
                  ))}
                </IconPickerRow>
              </>
            )}

            {isAnarkali && (
              <>
                <IconPickerRow label="Anarkali Design">
                  {ANARKALI_DESIGNS.map((d) => {
                    const active = (config.anarkaliDesign ?? 'solid') === d.id;
                    return (
                      <button
                        key={d.id}
                        onClick={() => update('anarkaliDesign', d.id)}
                        style={{
                          padding: '6px 10px',
                          borderRadius: 9,
                          fontSize: 11.5,
                          fontWeight: active ? 700 : 600,
                          border: active ? '2px solid var(--slate)' : '1.5px solid var(--border)',
                          background: active ? 'rgba(59,110,140,0.14)' : 'var(--card-elevated)',
                          color: 'var(--ink)',
                        }}
                      >
                        {d.label}
                      </button>
                    );
                  })}
                </IconPickerRow>

                <IconPickerRow label="Anarkali Gown Color">
                  {ANARKALI_COLORS.map((c) => (
                    <IconTile
                      key={c.hex}
                      selected={(config.outfitColor || '#1E1E20').toLowerCase() === c.hex.toLowerCase()}
                      onClick={() => update('outfitColor', c.hex)}
                      title={c.label}
                    >
                      <AnarkaliIcon color={c.hex} design={config.anarkaliDesign ?? 'solid'} />
                    </IconTile>
                  ))}
                </IconPickerRow>
              </>
            )}

            {isMale && (
              <>
                {/* Colored Top / Jacket Icons */}
                <IconPickerRow label={isMale ? 'Jacket Color' : 'Top / Shirt Color'}>
                  {JACKET_UPPER_COLORS.map((c) => (
                    <IconTile
                      key={c}
                      selected={config.outfitColor.toLowerCase() === c.toLowerCase()}
                      onClick={() => update('outfitColor', c)}
                      title={c}
                    >
                      <JacketIcon upper={c} lower={config.outfitColor} />
                    </IconTile>
                  ))}
                </IconPickerRow>

                {/* Colored Skirt / Cargo Pants Icons */}
                <IconPickerRow label={isMale ? 'Cargo Pants Color' : 'Skirt / Bottom Color'}>
                  {PANTS_COLORS.map((c) => (
                    <IconTile
                      key={c}
                      selected={config.pantsColor.toLowerCase() === c.toLowerCase()}
                      onClick={() => update('pantsColor', c)}
                      title={c}
                    >
                      <PantsIcon color={c} />
                    </IconTile>
                  ))}
                </IconPickerRow>

                {/* Colored Sneakers / Boots Accent Icons */}
                <IconPickerRow label={isMale ? 'Sneakers Color' : 'Boots / Shoe Color'}>
                  {SHOE_ACCENT_COLORS.map((c) => (
                    <IconTile
                      key={c}
                      selected={config.shoeAccentColor.toLowerCase() === c.toLowerCase()}
                      onClick={() => update('shoeAccentColor', c)}
                      title={c}
                    >
                      <SneakerIcon accent={c} />
                    </IconTile>
                  ))}
                </IconPickerRow>
              </>
            )}

            {/* Skin Tone */}
            <IconPickerRow label="Skin Tone">
              {SKIN_TONES.map((c) => (
                <button
                  key={c}
                  onClick={() => update('skinTone', c)}
                  title={c}
                  style={{
                    width: 34,
                    height: 34,
                    borderRadius: 10,
                    background: c,
                    border:
                      config.skinTone.toLowerCase() === c.toLowerCase()
                        ? '2.5px solid var(--slate)'
                        : '1.5px solid var(--border)',
                    boxShadow:
                      config.skinTone.toLowerCase() === c.toLowerCase()
                        ? '0 0 0 2px rgba(59,110,140,0.22)'
                        : 'none',
                  }}
                />
              ))}
            </IconPickerRow>

            <button
              onClick={onClose}
              style={{
                marginTop: 'auto',
                background: 'linear-gradient(180deg, #FFC424 0%, #F5AA08 100%)',
                color: '#1E211F',
                border: 'none',
                borderRadius: 999,
                height: 44,
                padding: '0 18px',
                fontWeight: 700,
                fontSize: 14,
                boxShadow: '0 6px 16px rgba(245,170,8,0.24)',
              }}
            >
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function IconPickerRow({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label style={{ fontSize: 12, fontWeight: 700, display: 'block', marginBottom: 6 }}>
        {label}
      </label>
      <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap' }}>{children}</div>
    </div>
  );
}

function IconTile({
  selected,
  onClick,
  title,
  children,
}: {
  selected: boolean;
  onClick: () => void;
  title?: string;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      title={title}
      style={{
        width: 46,
        height: 46,
        borderRadius: 11,
        background: selected ? 'rgba(59,110,140,0.12)' : 'var(--card-elevated)',
        border: selected ? '2.5px solid var(--slate)' : '1.5px solid var(--border)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 4,
        transition: 'transform 120ms ease, border-color 120ms ease',
        transform: selected ? 'scale(1.06)' : 'scale(1)',
      }}
    >
      {children}
    </button>
  );
}

function HairIcon({ color }: { color: string }) {
  return (
    <svg width="34" height="34" viewBox="0 0 36 36" fill="none">
      {/* Layered shoulder-length bob silhouette tinted in chosen hair color */}
      <path
        d="M18 4C11.5 4 7.5 8.5 7 15.5C6.6 20.8 5.2 24.5 6.8 29.2C7.4 30.8 10.2 31.4 11.4 29.8L12.6 23.2C12.2 19.6 12.6 15.4 14.5 13.5C15.8 12.2 17.5 11.2 18 10.2C18.5 11.2 20.2 12.2 21.5 13.5C23.4 15.4 23.8 19.6 23.4 23.2L24.6 29.8C25.8 31.4 28.6 30.8 29.2 29.2C30.8 24.5 29.4 20.8 29 15.5C28.5 8.5 24.5 4 18 4Z"
        fill={color}
        stroke="#2C302E"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      {/* Parted shine highlight */}
      <path d="M12.5 10.5C14 8.2 15.8 7.5 17.2 7.2" stroke="rgba(255,255,255,0.38)" strokeWidth="1.4" strokeLinecap="round" />
      <path d="M23.5 10.5C22 8.2 20.2 7.5 18.8 7.2" stroke="rgba(255,255,255,0.28)" strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  );
}

function JacketIcon({ upper, lower }: { upper: string; lower: string }) {
  return (
    <svg width="34" height="34" viewBox="0 0 36 36" fill="none">
      {/* Sleeves (upper color) */}
      <path
        d="M11 8L5.2 13L3.5 25L7.6 25.8L10.2 16.5"
        fill={upper}
        stroke="#2C302E"
        strokeWidth="1.3"
        strokeLinejoin="round"
      />
      <path
        d="M25 8L30.8 13L32.5 25L28.4 25.8L25.8 16.5"
        fill={upper}
        stroke="#2C302E"
        strokeWidth="1.3"
        strokeLinejoin="round"
      />
      {/* Cuffs (lower color) */}
      <rect x="3.4" y="24.5" width="4.5" height="3.2" rx="1" fill={lower} stroke="#2C302E" strokeWidth="1.1" />
      <rect x="28.1" y="24.5" width="4.5" height="3.2" rx="1" fill={lower} stroke="#2C302E" strokeWidth="1.1" />
      {/* Upper yoke */}
      <path
        d="M10.5 8.2L15 6H21L25.5 8.2L26.2 15H9.8L10.5 8.2Z"
        fill={upper}
        stroke="#2C302E"
        strokeWidth="1.3"
        strokeLinejoin="round"
      />
      {/* Lower body */}
      <path
        d="M9.8 15H26.2L25.8 28.5H10.2L9.8 15Z"
        fill={lower}
        stroke="#2C302E"
        strokeWidth="1.3"
        strokeLinejoin="round"
      />
      {/* White tee strip down open center */}
      <rect x="16" y="7" width="4" height="21.5" fill="#F5F5F5" />
      {/* Brass front zippers */}
      <line x1="15.8" y1="8.2" x2="15.8" y2="28.5" stroke="#C8A24A" strokeWidth="1.5" />
      <line x1="20.2" y1="8.2" x2="20.2" y2="28.5" stroke="#C8A24A" strokeWidth="1.5" />
    </svg>
  );
}

function PantsIcon({ color }: { color: string }) {
  return (
    <svg width="32" height="32" viewBox="0 0 36 36" fill="none">
      <path
        d="M10 5H26L27.5 30H21.2L18 15.5L14.8 30H8.5L10 5Z"
        fill={color}
        stroke="#2C302E"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      {/* Cargo side pockets */}
      <rect x="7.4" y="15.5" width="3.2" height="6.8" rx="0.8" fill={color} stroke="#2C302E" strokeWidth="1.2" />
      <rect x="25.4" y="15.5" width="3.2" height="6.8" rx="0.8" fill={color} stroke="#2C302E" strokeWidth="1.2" />
      {/* Waistband seam */}
      <line x1="10" y1="8.5" x2="26" y2="8.5" stroke="rgba(255,255,255,0.22)" strokeWidth="1.2" />
    </svg>
  );
}

function SneakerIcon({ accent }: { accent: string }) {
  return (
    <svg width="34" height="34" viewBox="0 0 36 36" fill="none">
      {/* White upper */}
      <path
        d="M6 25V12L13 10.5L19 18L30 20.5V25H6Z"
        fill="#F5F5F5"
        stroke="#2C302E"
        strokeWidth="1.3"
        strokeLinejoin="round"
      />
      {/* Accent collar & heel */}
      <path d="M6 12L13 10.5L15 16H6V12Z" fill={accent} />
      <path d="M6 18H11.5V25H6V18Z" fill={accent} />
      <path d="M23.5 19.2L30 20.5V25H23.5V19.2Z" fill={accent} />
      {/* Gum sole */}
      <rect x="5.5" y="25" width="25" height="3.2" rx="1.2" fill="#B88B58" stroke="#2C302E" strokeWidth="1.2" />
    </svg>
  );
}

function SareeIcon({
  color,
  blouse,
  design,
}: {
  color: string;
  blouse: string;
  design: SareeDesign;
}) {
  const showZari = design === 'zari_border' || design === 'brocade';
  const showButta = design === 'butta';
  return (
    <svg width="34" height="34" viewBox="0 0 36 36" fill="none">
      {/* Fitted blouse */}
      <path d="M11 6H25L27 14H9L11 6Z" fill={blouse} stroke="#2C302E" strokeWidth="1.2" />
      {/* Pleated saree skirt + diagonal pallu drape */}
      <path
        d="M11 14H25L26.5 32H9.5L11 14Z"
        fill={color}
        stroke="#2C302E"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <path d="M12 6L24.5 16L13 24L9.5 19L12 6Z" fill={color} stroke="#2C302E" strokeWidth="1.1" opacity="0.96" />
      {/* Ombre subtle lower darkening */}
      {design === 'ombre' && (
        <rect x="9.6" y="24" width="16.8" height="7.8" fill="rgba(30,10,20,0.38)" />
      )}
      {/* Zari border / gold hem */}
      {showZari && (
        <>
          <rect x="9.5" y="29" width="17" height="2.6" fill="#E0B85A" />
          <line x1="12" y1="6.5" x2="23.5" y2="15.5" stroke="#E0B85A" strokeWidth="1.5" />
        </>
      )}
      {/* Gold butta dots */}
      {showButta && (
        <>
          <circle cx="15" cy="20" r="1.2" fill="#E8C66D" />
          <circle cx="21" cy="21" r="1.2" fill="#E8C66D" />
          <circle cx="14" cy="26" r="1.2" fill="#E8C66D" />
          <circle cx="20" cy="27" r="1.2" fill="#E8C66D" />
          <circle cx="17" cy="17" r="1.1" fill="#E8C66D" />
        </>
      )}
      {/* Subtle vertical front pleats */}
      <line x1="15.5" y1="18" x2="15" y2="31.5" stroke="rgba(0,0,0,0.16)" strokeWidth="0.9" />
      <line x1="18.5" y1="18" x2="18.5" y2="31.5" stroke="rgba(0,0,0,0.14)" strokeWidth="0.9" />
      <line x1="21.5" y1="18" x2="22" y2="31.5" stroke="rgba(0,0,0,0.16)" strokeWidth="0.9" />
    </svg>
  );
}

function AnarkaliIcon({ color, design }: { color: string; design: AnarkaliDesign }) {
  return (
    <svg width="34" height="34" viewBox="0 0 36 36" fill="none">
      {/* Fitted bodice + sleeves */}
      <path d="M12.5 5H23.5L27 12.5L25 14L22.5 10V14.5H13.5V10L11 14L9 12.5L12.5 5Z" fill={color} stroke="#2C302E" strokeWidth="1.2" strokeLinejoin="round" />
      {/* Gold cuffs */}
      <rect x="8.8" y="12" width="2.4" height="1.6" fill="#E0B85A" />
      <rect x="24.8" y="12" width="2.4" height="1.6" fill="#E0B85A" />
      {/* Flared Anarkali skirt */}
      <path d="M13.5 14.5H22.5L29 31.5H7L13.5 14.5Z" fill={color} stroke="#2C302E" strokeWidth="1.2" strokeLinejoin="round" />
      {design === 'ombre' && (
        <path d="M10.2 23.2H25.8L29 31.5H7L10.2 23.2Z" fill="rgba(18,12,24,0.42)" />
      )}
      {(design === 'zari_border' || design === 'ombre' || design === 'kali_stripes') && (
        <>
          <rect x="7.5" y="28.6" width="21" height="2.6" fill="#E0B85A" />
          <line x1="13.5" y1="14.7" x2="22.5" y2="14.7" stroke="#E0B85A" strokeWidth="1.4" />
        </>
      )}
      {design === 'kali_stripes' && (
        <>
          <line x1="16" y1="15" x2="12" y2="28.6" stroke="#E0B85A" strokeWidth="1.1" />
          <line x1="18" y1="15" x2="18" y2="28.6" stroke="#E0B85A" strokeWidth="1.1" />
          <line x1="20" y1="15" x2="24" y2="28.6" stroke="#E0B85A" strokeWidth="1.1" />
        </>
      )}
      {design === 'butta' && (
        <>
          <circle cx="15" cy="20" r="1.2" fill="#E8C66D" />
          <circle cx="21" cy="20.5" r="1.2" fill="#E8C66D" />
          <circle cx="13" cy="25.5" r="1.2" fill="#E8C66D" />
          <circle cx="18" cy="24" r="1.2" fill="#E8C66D" />
          <circle cx="23" cy="26" r="1.2" fill="#E8C66D" />
          <rect x="7.5" y="30" width="21" height="1.4" fill="#E0B85A" />
        </>
      )}
    </svg>
  );
}

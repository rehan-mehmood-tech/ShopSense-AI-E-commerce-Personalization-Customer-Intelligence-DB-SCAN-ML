interface LogoProps {
  compact?: boolean;
  light?: boolean;
}

export default function Logo({ compact = false, light = false }: LogoProps) {
  const ink = light ? "#FAFAF8" : "#202420";
  return (
    <div className="brand-lockup" aria-label="ShopSense AI">
      <svg className="brand-symbol" viewBox="0 0 40 40" role="img" aria-hidden="true">
        <rect width="40" height="40" rx="12" fill={light ? "#FAFAF8" : "#356B58"} />
        <path d="M12 13.5h10.5c3.4 0 5.5 1.8 5.5 4.5s-2.1 4.5-5.5 4.5h-5c-3.4 0-5.5 1.8-5.5 4.5s2.1 4.5 5.5 4.5H28" fill="none" stroke={light ? "#356B58" : "#fff"} strokeWidth="2.2" strokeLinecap="round"/>
        <circle cx="12" cy="13.5" r="2.3" fill={light ? "#356B58" : "#C9A86A"} />
        <circle cx="28" cy="31.5" r="2.3" fill={light ? "#356B58" : "#C9A86A"} />
        <circle cx="27.6" cy="18" r="1.8" fill={light ? "#356B58" : "#fff"} />
      </svg>
      {!compact && <div><strong style={{ color: ink }}>ShopSense AI</strong><span style={{ color: light ? "#C8D2CC" : "#737A74" }}>Retail Intelligence</span></div>}
    </div>
  );
}

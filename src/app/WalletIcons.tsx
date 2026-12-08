"use client";
import React from "react";

export type WalletBrandId = "bitget" | "rabby" | "phantom" | "metamask" | "okx" | "coinbase" | "generic";

export function WalletBrandIcon({ id, customIcon, size = 38 }: { id: WalletBrandId; customIcon?: string; size?: number }) {
  // If EIP-6963 provided the actual official extension data-URI icon (for Rabby, MetaMask, Phantom, Bitget, etc.), render it directly
  if (customIcon && customIcon.startsWith("data:image/")) {
    return (
      <span
        style={{
          width: size,
          height: size,
          borderRadius: 10,
          overflow: "hidden",
          display: "inline-grid",
          placeItems: "center",
          background: "#141c19",
          border: "1px solid rgba(255,255,255,0.1)",
          flexShrink: 0,
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={customIcon} alt={id} width={size - 8} height={size - 8} style={{ objectFit: "contain", borderRadius: 6 }} />
      </span>
    );
  }

  if (id === "bitget") {
    return (
      <span
        style={{
          width: size,
          height: size,
          borderRadius: 10,
          overflow: "hidden",
          display: "inline-grid",
          placeItems: "center",
          background: "#00F0FF",
          flexShrink: 0,
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="https://web3.bitget.com/bgwactivity-static/_next/static/media/Bitget-Wallet-Logomark.42hdnd634ggll.png"
          alt="Bitget Wallet"
          width={size}
          height={size}
          style={{ objectFit: "cover", borderRadius: 10 }}
        />
      </span>
    );
  }

  if (id === "rabby") {
    // Official Rabby Wallet emblem: indigo-blue (#7084FF) rounded square with white rabbit silhouette
    return (
      <svg width={size} height={size} viewBox="0 0 40 40" fill="none" style={{ borderRadius: 10, flexShrink: 0 }}>
        <rect width="40" height="40" rx="10" fill="url(#rabby_grad)" />
        <defs>
          <linearGradient id="rabby_grad" x1="0" y1="0" x2="40" y2="40" gradientUnits="userSpaceOnUse">
            <stop stopColor="#8697FF" />
            <stop offset="1" stopColor="#5C6FFF" />
          </linearGradient>
        </defs>
        <path
          d="M16.2 9.5C14.7 9.5 13.6 10.8 13.9 12.3L15.1 18.1C12.3 19.3 10.5 21.9 10.5 25C10.5 28.6 13.6 31 18.5 31H24.2C27.9 31 30.5 28.5 30.5 25.1C30.5 22.2 28.4 19.8 25.5 19.1L23.1 11.4C22.6 9.9 20.9 9.3 19.6 10.2C18.8 10.7 18.5 11.7 18.7 12.6L19.8 17.3H18.4L17.6 11.2C17.4 10.2 16.9 9.5 16.2 9.5Z"
          fill="white"
        />
        <circle cx="24.2" cy="24.2" r="1.6" fill="#5C6FFF" />
      </svg>
    );
  }

  if (id === "phantom") {
    // Official Phantom Wallet emblem: #AB9FF2 purple square with white ghost & two eyes
    return (
      <svg width={size} height={size} viewBox="0 0 40 40" fill="none" style={{ borderRadius: 10, flexShrink: 0 }}>
        <rect width="40" height="40" rx="10" fill="#AB9FF2" />
        <path
          d="M29.8 20.4C29.8 14.9 25.2 10.5 19.5 10.5C13.3 10.5 8.5 15.8 8.5 22.2C8.5 26.8 11.5 29.5 14.6 29.5C16.5 29.5 18.2 28.2 19.2 26.7C19.6 28.1 20.8 29.1 22.4 29.1C24.2 29.1 25.7 27.7 26.2 26.1C26.7 27.1 27.7 27.7 28.8 27.7C30.4 27.7 31.5 26.2 31.5 24.2C31.5 22.5 30.8 21.1 29.8 20.4Z"
          fill="#FFFDF8"
        />
        <ellipse cx="16.3" cy="19.3" rx="1.6" ry="2.1" fill="#1C1833" />
        <ellipse cx="21.7" cy="19.3" rx="1.6" ry="2.1" fill="#1C1833" />
      </svg>
    );
  }

  if (id === "metamask") {
    // Official MetaMask Fox geometric polygon emblem
    return (
      <svg width={size} height={size} viewBox="0 0 40 40" fill="none" style={{ borderRadius: 10, flexShrink: 0 }}>
        <rect width="40" height="40" rx="10" fill="#1E1610" stroke="rgba(246,133,27,0.35)" />
        <path d="M29.8 10L21.5 16.2L23.1 12.4L29.8 10Z" fill="#E2761B" />
        <path d="M10.2 10L18.4 16.3L16.9 12.4L10.2 10Z" fill="#E4761B" />
        <path d="M26.8 24.8L24.5 28.4L29.4 29.8L30.8 24.9L26.8 24.8Z" fill="#E4761B" />
        <path d="M9.2 24.9L10.6 29.8L15.5 28.4L13.2 24.8L9.2 24.9Z" fill="#E4761B" />
        <path d="M15.3 18.6L13.9 20.7L18.8 20.9L18.6 15.6L15.3 18.6Z" fill="#E4761B" />
        <path d="M24.7 18.6L21.3 15.5L21.2 20.9L26.1 20.7L24.7 18.6Z" fill="#E4761B" />
        <path d="M15.5 28.4L18.5 26.9L15.9 24.9L15.5 28.4Z" fill="#E4761B" />
        <path d="M21.5 26.9L24.5 28.4L24.1 24.9L21.5 26.9Z" fill="#E4761B" />
        <path d="M24.5 28.4L21.5 26.9L21.8 29.1L21.7 30.1L24.5 28.4Z" fill="#D7C1B3" />
        <path d="M15.5 28.4L18.3 30.1L18.2 29.1L18.5 26.9L15.5 28.4Z" fill="#D7C1B3" />
        <path d="M18.4 23.6L15.8 22.8L17.6 21.9L18.4 23.6Z" fill="#233447" />
        <path d="M21.6 23.6L22.4 21.9L24.2 22.8L21.6 23.6Z" fill="#233447" />
        <path d="M13.9 20.7L13.2 24.8L15.9 24.9L18.5 26.9L18.4 23.6L15.8 22.8L17.6 21.9L18.8 20.9L13.9 20.7Z" fill="#F6851B" />
        <path d="M26.1 20.7L21.2 20.9L22.4 21.9L24.2 22.8L21.6 23.6L21.5 26.9L24.1 24.9L26.8 24.8L26.1 20.7Z" fill="#F6851B" />
        <path d="M29.8 10L23.1 12.4L21.5 16.2L21.3 15.5L24.7 18.6L26.1 20.7L30.8 24.9L32 18.7L29.8 10Z" fill="#F6851B" />
        <path d="M10.2 10L8 18.7L9.2 24.9L13.9 20.7L15.3 18.6L18.6 15.6L18.4 16.3L16.9 12.4L10.2 10Z" fill="#F6851B" />
      </svg>
    );
  }

  if (id === "okx") {
    // Official OKX 5-square checkerboard emblem
    return (
      <svg width={size} height={size} viewBox="0 0 40 40" fill="none" style={{ borderRadius: 10, flexShrink: 0 }}>
        <rect width="40" height="40" rx="10" fill="#111514" stroke="rgba(255,255,255,0.16)" />
        <rect x="11" y="11" width="6" height="6" rx="1" fill="white" />
        <rect x="23" y="11" width="6" height="6" rx="1" fill="white" />
        <rect x="17" y="17" width="6" height="6" rx="1" fill="white" />
        <rect x="11" y="23" width="6" height="6" rx="1" fill="white" />
        <rect x="23" y="23" width="6" height="6" rx="1" fill="white" />
      </svg>
    );
  }

  if (id === "coinbase") {
    return (
      <svg width={size} height={size} viewBox="0 0 40 40" fill="none" style={{ borderRadius: 10, flexShrink: 0 }}>
        <rect width="40" height="40" rx="10" fill="#0052FF" />
        <circle cx="20" cy="20" r="10.5" fill="white" />
        <rect x="16.5" y="16.5" width="7" height="7" rx="1.5" fill="#0052FF" />
      </svg>
    );
  }

  return (
    <svg width={size} height={size} viewBox="0 0 40 40" fill="none" style={{ borderRadius: 10, flexShrink: 0 }}>
      <rect width="40" height="40" rx="10" fill="#141C19" stroke="rgba(201,242,122,0.35)" />
      <rect x="11" y="13" width="18" height="14" rx="2" stroke="#C9F27A" strokeWidth="1.6" />
      <path d="M11 17.5H29M23 22H25.5" stroke="#C9F27A" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

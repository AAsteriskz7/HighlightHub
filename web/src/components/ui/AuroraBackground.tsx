"use client";

import React, { ReactNode } from "react";

export function AuroraBackground({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`relative flex flex-col h-[100vh] w-full overflow-hidden bg-[var(--bg)] ${className}`}
    >
      <div className="absolute inset-0 z-0 overflow-hidden pointer-events-none">
        <div
          className="absolute -inset-[20%] opacity-80"
          style={{
            background: `
              radial-gradient(1200px 700px at 8% -12%, var(--aurora-a) 0%, transparent 62%),
              radial-gradient(1050px 680px at 88% -18%, var(--aurora-b) 0%, transparent 64%),
              radial-gradient(940px 620px at 52% 110%, var(--aurora-c) 0%, transparent 68%),
              radial-gradient(44% 38% at 18% 28%, rgba(74, 222, 128, 0.12) 0%, transparent 68%),
              radial-gradient(42% 36% at 82% 32%, rgba(110, 231, 183, 0.1) 0%, transparent 70%),
              radial-gradient(48% 40% at 50% 84%, var(--aurora-d) 0%, transparent 72%)
            `,
            filter: "blur(26px) saturate(145%)",
            animation: "aurora-float 20s ease-in-out infinite alternate",
          }}
        />
        <div
          className="absolute inset-0"
          style={{
            background: `
              linear-gradient(180deg, rgba(8, 14, 10, 0.2) 0%, rgba(4, 7, 5, 0.28) 100%),
              linear-gradient(135deg, rgba(255, 255, 255, 0.02) 0%, transparent 42%),
              radial-gradient(125% 70% at 50% -20%, rgba(255, 255, 255, 0.07) 0%, transparent 55%)
            `,
          }}
        />
      </div>
      <div className="relative z-10 w-full h-full flex flex-col">
        {children}
      </div>
    </div>
  );
}

"use client";

import { useRef } from "react";

type HeroCardProps = {
  children: React.ReactNode;
  className?: string;
};

export default function HeroCard({ children, className = "" }: HeroCardProps) {
  const ref = useRef<HTMLElement>(null);

  const handleMove = (event: React.PointerEvent<HTMLElement>) => {
    const node = ref.current;
    if (!node) {
      return;
    }

    const rect = node.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * 100;
    const y = ((event.clientY - rect.top) / rect.height) * 100;
    node.style.setProperty("--glow-x", `${x}%`);
    node.style.setProperty("--glow-y", `${y}%`);
    node.style.setProperty("--glow-opacity", "1");
  };

  const handleLeave = () => {
    if (ref.current) {
      ref.current.style.setProperty("--glow-opacity", "0.65");
    }
  };

  return (
    <section
      ref={ref}
      className={`glow-track ${className}`}
      onPointerMove={handleMove}
      onPointerLeave={handleLeave}
    >
      {children}
    </section>
  );
}

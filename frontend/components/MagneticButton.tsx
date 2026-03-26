"use client";

import { useRef } from "react";

type MagneticButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  className?: string;
};

export default function MagneticButton({ className = "", onMouseMove, onMouseLeave, ...props }: MagneticButtonProps) {
  const ref = useRef<HTMLButtonElement>(null);

  const handleMove = (event: React.MouseEvent<HTMLButtonElement>) => {
    const node = ref.current;
    if (node) {
      const rect = node.getBoundingClientRect();
      const x = (event.clientX - rect.left - rect.width / 2) / rect.width;
      const y = (event.clientY - rect.top - rect.height / 2) / rect.height;
      const strength = 10;
      node.style.transform = `translate(${x * strength}px, ${y * strength}px)`;
    }

    onMouseMove?.(event);
  };

  const reset = (event: React.MouseEvent<HTMLButtonElement>) => {
    if (ref.current) {
      ref.current.style.transform = "translate(0px, 0px)";
    }

    onMouseLeave?.(event);
  };

  return (
    <button
      ref={ref}
      className={`magnetic ${className}`}
      onMouseMove={handleMove}
      onMouseLeave={reset}
      onBlur={() => {
        if (ref.current) {
          ref.current.style.transform = "translate(0px, 0px)";
        }
      }}
      {...props}
    />
  );
}

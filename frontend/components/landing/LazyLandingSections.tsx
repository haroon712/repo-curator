"use client";

import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";

const FeaturesSection = dynamic(() => import("@/components/landing/FeaturesSection"), {
  loading: () => <div className="card mt-12 h-64 animate-pulse bg-white/5" />
});

const TestimonialsSection = dynamic(() => import("@/components/landing/TestimonialsSection"), {
  loading: () => <div className="card mt-12 h-52 animate-pulse bg-white/5" />
});

export default function LazyLandingSections() {
  const [ready, setReady] = useState(false);
  const sentinelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const node = sentinelRef.current;
    if (!node) {
      return;
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setReady(true);
          observer.disconnect();
        }
      },
      { rootMargin: "200px" }
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={sentinelRef}>
      {ready ? (
        <>
          <FeaturesSection />
          <TestimonialsSection />
        </>
      ) : (
        <>
          <div className="card mt-12 h-64 animate-pulse bg-white/5" />
          <div className="card mt-12 h-52 animate-pulse bg-white/5" />
        </>
      )}
    </div>
  );
}

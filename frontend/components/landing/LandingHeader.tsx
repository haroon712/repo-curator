"use client";

import Image from "next/image";
import Link from "next/link";
import MagneticLink from "@/components/landing/MagneticLink";

export default function LandingHeader() {
  return (
    <header className="card flex flex-wrap items-center justify-between gap-4 p-4 sm:p-5">
      <div className="flex items-center gap-3">
        <Image src="/favicon.png" alt="RepoCurator" width={32} height={32} priority />
        <div>
          <p className="text-xs uppercase tracking-[0.22em] muted">RepoCurator</p>
          <h1 className="mt-1 text-lg font-semibold">Research Dataset Operations</h1>
        </div>
      </div>
      <div className="flex items-center gap-2">
        <Link href="/login" prefetch className="btn btn-soft">
          Sign in
        </Link>
        <Link href="/signup" prefetch className="btn btn-soft">
          Sign up
        </Link>
        <MagneticLink href="/dashboard" prefetch className="btn btn-primary">
          Open dashboard
        </MagneticLink>
      </div>
    </header>
  );
}

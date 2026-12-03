"use client";

/*
 * State lab: on the design screens and on demo data in `pnpm dev`, `?lab=offline,empty` in the URL switches a
 * screen into its edge cases. The states are exposed as flags through `useStateLab`; the screen reads the flags
 * and decides what each state looks like. Mounted by `src/app/design/layout.tsx` and `src/app/admin/layout.tsx`.
 */
import * as React from "react";
import { useSearchParams } from "next/navigation";
import { Context } from "./context";

const PARAM = "lab";

function parse(value: string | null): string[] {
  return value ? value.split(",").filter(Boolean) : [];
}

function Lab({ children }: { children: React.ReactNode }) {
  const fromUrl = useSearchParams().get(PARAM);
  const value = React.useMemo(() => ({ active: new Set(parse(fromUrl)) }), [fromUrl]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

/** `useSearchParams` needs a Suspense boundary; this is dev only, so there is no static shell to protect. */
export function StateLabProvider({ children }: { children: React.ReactNode }) {
  return (
    <React.Suspense fallback={null}>
      <Lab>{children}</Lab>
    </React.Suspense>
  );
}

const OFF = { active: new Set<string>() };

/** Production: every flag stays off, whatever `?lab=` says. */
export function StateLabOff({ children }: { children: React.ReactNode }) {
  return <Context.Provider value={OFF}>{children}</Context.Provider>;
}

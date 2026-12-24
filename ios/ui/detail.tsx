import { useEffect, useRef, type ReactNode } from 'react';
import { useOverlays } from './overlays';
import { Pressable } from './Pressable';
import './detail.css';

/** One of the two cards on top of a course or an activity (the app's EmphasisCard). */
export function EmphasisCard({ label, value, spoken, changed }: { label: string; value: string; spoken?: string; changed?: boolean }) {
  return (
    <span className="card detail-card" data-changed={changed ? '' : undefined}>
      <span className="caption secondary">{label}</span>
      <span className="detail-card-value"><span className="one-line" aria-label={spoken}>{value}</span></span>
    </span>
  );
}

/** The app's DetailInfoRow. */
export function Fact({ label, value }: { label: string; value: string }) {
  return (
    <span className="detail-fact">
      <span className="secondary">{label}</span>
      <span>{value}</span>
    </span>
  );
}

const HOLD_MS = 450;

/** A value that a tap copies, and with `holds` a press held for a moment; `hint` says so to who does not see it. Nothing here writes to the visitor's clipboard. */
export function CopyValue({ label, value, toast, hint, holds, children }: { label: string; value: string; toast: string; hint: string; holds?: boolean; children: ReactNode }) {
  const overlays = useOverlays();
  const timer = useRef(0);
  const held = useRef(false);
  const letGo = () => clearTimeout(timer.current);
  useEffect(() => letGo, []);
  if (!value) return children;
  return (
    <Pressable
      press={holds ? 'none' : 'fade'}
      alone
      className={holds ? 'detail-copy detail-copy-holds' : 'detail-copy'}
      aria-label={`${label}, ${value}`}
      aria-description={hint}
      onPointerDown={() => {
        held.current = false;
        letGo();
        if (!holds) return;
        timer.current = window.setTimeout(() => {
          held.current = true;
          overlays.toast(toast);
        }, HOLD_MS);
      }}
      onPointerUp={letGo}
      onPointerCancel={letGo}
      // A mouse may lift anywhere; a finger leaves only as it lifts.
      onPointerLeave={letGo}
      onClick={() => {
        letGo();
        if (!held.current) overlays.toast(toast);
        held.current = false;
      }}
    >
      {children}
    </Pressable>
  );
}

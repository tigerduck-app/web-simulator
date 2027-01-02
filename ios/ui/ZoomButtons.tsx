import type { ComponentProps } from 'react';
import { Icon, sf } from './Icon';
import { Pressable } from './Pressable';
import './zoombuttons.css';

/** The app's ZoomButtons: a step down, back to 100%, a step up. Its page gives it a ground and room around it. */
export function ZoomButtons({ percent, steps, smaller, larger, reset, className = '', onChange, ...props }: {
  percent: number;
  steps: readonly number[];
  /** What VoiceOver calls the buttons. */
  smaller: string;
  larger: string;
  reset?: string;
  onChange: (percent: number) => void;
} & Omit<ComponentProps<'div'>, 'onChange'>) {
  const down = steps.findLast((step) => step < percent);
  const up = steps.find((step) => step > percent);
  return (
    <div {...props} className={`zoom-buttons ${className}`}>
      <Pressable aria-label={smaller} disabled={!down} onClick={() => onChange(down!)}><Icon name={sf('textformat.size.smaller', 'medium')} size={17} /></Pressable>
      <span><Pressable className="digits" aria-label={reset && `${reset}, ${percent}%`} onClick={() => onChange(100)}>{percent}%</Pressable></span>
      <Pressable aria-label={larger} disabled={!up} onClick={() => onChange(up!)}><Icon name={sf('textformat.size.larger', 'medium')} size={17} /></Pressable>
    </div>
  );
}

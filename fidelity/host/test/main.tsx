// A page with one of everything the steps act on. Its screens in steps.json check themselves with waitFor.
import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { install } from '../../../ios/steps';

function Swipe({ done }: { done: (text: string) => void }) {
  const from = useRef<number | null>(null);
  return (
    <button
      style={{ touchAction: 'pan-y' }}
      onPointerDown={(event) => { from.current = event.clientX; event.currentTarget.setPointerCapture(event.pointerId); }}
      onPointerUp={(event) => { if (from.current !== null) done(`swiped ${event.clientX - from.current}`); }}
    >Row</button>
  );
}

function Page() {
  const [log, setLog] = useState('nothing');
  const [tab, setTab] = useState('課表');
  const [text, setText] = useState('');
  const [over, setOver] = useState(false);
  const [on, setOn] = useState(false);
  const held = useRef(0);
  const back = useRef(false);
  const [ran, setRan] = useState(false);

  useEffect(() => {
    const drop = (event: PointerEvent) => { if (back.current && event.clientX > 200) setLog('went back'); back.current = false; };
    window.addEventListener('pointerup', drop);
    const timer = setTimeout(() => setRan(true), 100);
    return () => { window.removeEventListener('pointerup', drop); clearTimeout(timer); };
  }, []);

  return (
    <div style={{ height: '100%' }} onPointerDown={(event) => { back.current = event.clientX < 10; }}>
      <div style={{ position: 'absolute', top: 70, left: 16 }}>{new Date().toISOString()}, {ran ? 'timers run' : 'timers stand'}</div>
      <p style={{ position: 'absolute', top: 100, left: 16 }}>{log}</p>
      <div style={{ position: 'absolute', top: 130, left: 16, display: 'flex', gap: 8 }}>
        <button aria-label="更多" onClick={() => setLog('tapped')}>...</button>
        <button onPointerDown={() => { held.current = window.setTimeout(() => setLog('held'), 500); }} onPointerUp={() => clearTimeout(held.current)}>Hold</button>
        <Swipe done={setLog} />
        <button onClick={() => setLog('combined')}><span>09:10</span><b>資料<i>結構</i></b><span aria-hidden="true">x</span></button>
        <button disabled>Off</button>
      </div>
      <div style={{ position: 'absolute', top: 184, left: 16, display: 'flex', gap: 8 }}>
        <input aria-label="Search" value={text} onChange={(event) => { setText(event.target.value); setLog(`typed ${event.target.value}`); }} style={{ font: 'inherit', height: 44, width: 160 }} />
        <button role="switch" aria-label="Alerts" aria-checked={on} onClick={() => setOn(!on)}>{on ? 'on' : 'off'}</button>
      </div>
      <div style={{ position: 'absolute', top: 232, left: 16 }}>
        <button>Covered</button>
        <div style={{ position: 'absolute', inset: 0, background: '#fc8' }} />
      </div>
      <div inert style={{ position: 'absolute', top: 232, left: 140 }}><button>Inert</button></div>
      <button className={over ? 'card over' : 'card'} onClick={() => setOver(!over)} onTransitionEnd={() => setLog('moved')}>Card</button>
      <div className="spinner" />
      <div className="pages"><button>Page 1</button><button>Page 2</button></div>
      <div className="list">{Array.from({ length: 30 }, (_, n) => <div key={n} className="row" style={{ '--n': n } as object}>Item {n}</div>)}</div>
      <div role="tablist">{['首頁', '課表', '更多'].map((name) => <button key={name} role="tab" aria-selected={tab === name} onClick={() => { setTab(name); setLog(`tab ${name}`); }}>{name}</button>)}</div>
    </div>
  );
}

createRoot(document.getElementById('app')!).render(<Page />);
install();

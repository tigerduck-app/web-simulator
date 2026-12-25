import './spinner.css';

/** How strong each spoke is, from the leading one back. */
const SPOKES = [1, 0.8, 0.64, 0.51, 0.4, 0.32, 0.26, 0.22];

/** SwiftUI's ProgressView, which UIKit draws as a wheel of eight spokes. */
export const Spinner = () => (
  <svg className="spinner" viewBox="0 0 20 20" aria-hidden="true">
    {SPOKES.map((opacity, back) => <path key={back} d="M10 1.6v3.6" opacity={opacity} transform={`rotate(${-45 * back} 10 10)`} />)}
  </svg>
);

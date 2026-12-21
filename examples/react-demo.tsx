/**
 * Liquid Glass — React 18 / 19 Integration Starter
 * Uses zero-dependency ref-cleanup callbacks and the createLiquidGlassHooks(React) factory.
 */
import * as React from 'react';
import '@kennejunior/liquidglass/styles.css';
import {
  liquidGlassCardRef,
  liquidGlassButtonRef,
  createLiquidGlassHooks,
} from '@kennejunior/liquidglass/react';

const { useLiquidGlassSlider } = createLiquidGlassHooks(React);

export function OpticalDemoPanel() {
  const [refraction, setRefraction] = React.useState(62);
  const sliderRef = useLiquidGlassSlider({
    value: refraction,
    trackWidth: 300,
    labelPosition: 'top',
    labelSticky: true,
    onChange: (val) => setRefraction(Math.round(val)),
  });

  return (
    <section
      ref={liquidGlassCardRef({
        refractiveIndex: 1.5 + refraction * 0.008,
        aberration: 0.35,
        backdrop: { blur: 8, saturation: 1.45, brightness: 1 },
      })}
      className="lg-card lg-refract-rim"
    >
      <h2>Refraction: {refraction}%</h2>
      <div ref={sliderRef} />
      <button
        type="button"
        ref={liquidGlassButtonRef({
          label: 'Reset',
          variant: 'primary',
          pill: true,
          onClick: () => setRefraction(50),
        })}
      />
    </section>
  );
}
